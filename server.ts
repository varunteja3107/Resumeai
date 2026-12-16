import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  getJobIntegrationsStatus,
  recommendJobsForCandidate,
  searchLiveJobs,
} from './serverJobs.ts';
import type { EmploymentType, JobExperienceLevel, WorkMode } from './src/types/resume.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Production security headers (iframe-safe; never set X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
  next();
});

app.use(express.json({ limit: '15mb' }));

// Friendly JSON error for oversized uploads
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    return res.status(413).json({
      error:
        'Uploaded file payload exceeds the 4.5 MB serverless limit. Keep PDF or image uploads under 3 MB, or upload DOCX/TXT.',
    });
  }
  return next(err);
});

// Lightweight in-memory rate limiter for AI endpoints (45 requests / minute / IP)
const rateBuckets = new Map<string, number[]>();
function aiRateLimiter(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const timestamps = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= 45) {
    return res.status(429).json({
      error: 'Too many AI requests in a short period. Please wait a moment and try again.',
    });
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  if (rateBuckets.size > 1000) {
    for (const [ip, list] of rateBuckets.entries()) {
      if (list.every((ts) => now - ts >= windowMs)) rateBuckets.delete(ip);
    }
  }
  return next();
}

app.use('/api/ai', aiRateLimiter);

function getAiClient() {
  const apiKey = (process.env.GOOGLE_GENAI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'GOOGLE_GENAI_API_KEY is not configured on the server. Set GOOGLE_GENAI_API_KEY in Settings > Secrets or your hosting environment variables.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 25000,
    },
  });
}

function parseModelJson<T>(rawText: string | undefined): T {
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    throw new Error('AI returned an empty response. Please try again.');
  }
  const cleaned = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error('AI response could not be parsed cleanly. Please try again.');
  }
}

const PRIMARY_AI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_AI_MODEL = 'gemini-3.5-flash-lite';
const PRIMARY_COOLDOWN_MS = 10 * 60 * 1000;
let primaryModelCooldownUntil = 0;

function extractErrorStatus(err: unknown): number | null {
  if (typeof err === 'object' && err !== null) {
    const record = err as { status?: unknown; statusCode?: unknown; code?: unknown };
    if (typeof record.status === 'number') return record.status;
    if (typeof record.statusCode === 'number') return record.statusCode;
    if (typeof record.code === 'number') return record.code;
  }
  return null;
}

function isQuotaOrModelUnavailableError(err: unknown): boolean {
  const status = extractErrorStatus(err);
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    status === 429 ||
    status === 404 ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('429') ||
    lower.includes('rate limit exceeded') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('quota') ||
    lower.includes('model not found') ||
    lower.includes('not found for api version')
  );
}

async function runSingleModelWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['interactions']['create']>[0],
  maxRetries: number
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.interactions.create({ ...params, stream: false });
    } catch (err) {
      lastErr = err;
      const status = extractErrorStatus(err);
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        status === 503 ||
        status === 502 ||
        status === 504 ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

async function runInteractionWithRetry(
  params: Parameters<GoogleGenAI['interactions']['create']>[0],
  maxRetries = 1
) {
  const ai = getAiClient();
  const hasModel = 'model' in params && typeof params.model === 'string';
  const requestedModel = hasModel ? (params as { model: string }).model : PRIMARY_AI_MODEL;
  const preferFallback =
    requestedModel === PRIMARY_AI_MODEL && Date.now() < primaryModelCooldownUntil;
  const initialModel = preferFallback ? FALLBACK_AI_MODEL : requestedModel;

  try {
    return await runSingleModelWithRetry(
      ai,
      (hasModel
        ? { ...params, model: initialModel }
        : params) as Parameters<GoogleGenAI['interactions']['create']>[0],
      maxRetries
    );
  } catch (err) {
    if (hasModel && initialModel === PRIMARY_AI_MODEL && isQuotaOrModelUnavailableError(err)) {
      primaryModelCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      console.warn(
        `[Resumify AI] ${PRIMARY_AI_MODEL} quota/availability issue; falling back to ${FALLBACK_AI_MODEL}.`
      );
      return await runSingleModelWithRetry(
        ai,
        { ...params, model: FALLBACK_AI_MODEL } as Parameters<GoogleGenAI['interactions']['create']>[0],
        maxRetries
      );
    }
    throw err;
  }
}

function handleAiError(res: express.Response, err: unknown, fallbackMsg: string) {
  console.error('[Resumify AI Error]', err);
  const status = extractErrorStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (message.includes('GOOGLE_GENAI_API_KEY is not configured')) {
    return res.status(500).json({ error: message });
  }
  if (
    status === 401 ||
    message.includes('UNAUTHENTICATED') ||
    lower.includes('invalid authentication credentials')
  ) {
    return res.status(401).json({
      error:
        'Gemini API authentication failed (401). Verify GOOGLE_GENAI_API_KEY in your server environment.',
    });
  }
  if (
    status === 403 ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    lower.includes('api key not valid')
  ) {
    return res.status(403).json({
      error:
        'Gemini API key is invalid or lacks permission (403). Check GOOGLE_GENAI_API_KEY in your environment settings.',
    });
  }
  if (
    status === 404 ||
    message.includes('NOT_FOUND') ||
    lower.includes('model not found') ||
    lower.includes('not found for api version')
  ) {
    return res.status(404).json({
      error: 'Configured Gemini model is unavailable or not found (404).',
    });
  }
  if (
    status === 429 ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('429') ||
    lower.includes('rate limit exceeded') ||
    lower.includes('exceeded your current quota')
  ) {
    return res.status(429).json({
      error:
        'AI rate limit or daily free-tier quota reached for GOOGLE_GENAI_API_KEY (429). Please wait a moment and try again.',
    });
  }
  if (
    status === 400 ||
    message.includes('INVALID_ARGUMENT') ||
    lower.includes('invalid argument')
  ) {
    return res.status(400).json({
      error: message || 'Invalid input sent to Gemini API (400).',
    });
  }
  return res.status(500).json({ error: message || fallbackMsg });
}

const STRICT_FACTUAL_SYSTEM_INSTRUCTION = `You are Resumify AI, an executive career strategist and ATS resume architect.
CRITICAL INTEGRITY RULES:
1. NEVER invent, fabricate, or extrapolate qualifications, job titles, employers, employment dates, degrees, institutions, certifications, awards, or statistics/metrics that were not provided by the user.
2. Only polish, restructure, clarify, and optimize the user's real provided information using strong action verbs and ATS-friendly phrasing.
3. If measurable outcomes are present in user input, highlight them clearly. If no metrics were provided, improve clarity and impact without fabricating numbers.
4. Always return strictly valid JSON matching the requested schema.`;

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'resumify-ai',
    aiConfigured: Boolean((process.env.GOOGLE_GENAI_API_KEY || '').trim()),
  });
});

app.post('/api/ai/parse-profile', async (req, res) => {
  try {
    const body = req.body ?? {};
    const rawText = typeof body.rawText === 'string' ? body.rawText.slice(0, 60000) : '';
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
    const linkedinUrl = typeof body.linkedinUrl === 'string' ? body.linkedinUrl.slice(0, 300) : '';
    const careerPreference = typeof body.careerPreference === 'string' ? body.careerPreference.slice(0, 100) : '';
    const experienceLevel = typeof body.experienceLevel === 'string' ? body.experienceLevel.slice(0, 80) : '';
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.slice(0, 160) : '';

    if (!rawText && !fileBase64 && !linkedinUrl) {
      return res.status(400).json({ error: 'Please provide background text, a resume file, or a LinkedIn URL.' });
    }

    if (fileBase64 && !ALLOWED_UPLOAD_MIME_TYPES.has(mimeType)) {
      return res.status(400).json({ error: 'Unsupported file type. Please upload PDF, DOCX, TXT, PNG, or JPG.' });
    }

    const promptText = `Analyze the user's career materials and extract a clean, structured career profile.
Context provided by user:
- LinkedIn URL: ${linkedinUrl || 'Not provided'}
- Career Preference: ${careerPreference || 'Not specified'}
- Experience Level: ${experienceLevel || 'Not specified'}
- Target Job Role: ${targetRole || 'Not specified'}

User-provided background text / resume content:
${rawText || '(See attached document/image)'}

Extract ONLY factual information explicitly stated in the user's input or attached document.
Rules:
1. Always populate "summary" with a crisp, factual 2-4 sentence background overview suitable for a candidate's profile background: preserve their written summary/objective if present, or synthesize strictly from their verified roles, degrees, projects, certifications, and skills found in the document.
2. Infer "careerPreference", "experienceLevel", "targetRole", and "suggestedVersionType" strictly from the factual history present in the document.
3. Leave fields empty arrays or empty strings if not present. Do not invent employers, degrees, dates, or metrics.`;

    const inputParts: Array<Record<string, unknown>> = [];
    if (fileBase64 && mimeType) {
      if (mimeType === 'application/pdf') {
        inputParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: fileBase64,
        });
      } else if (mimeType.startsWith('image/')) {
        inputParts.push({
          type: 'image',
          mime_type: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
          data: fileBase64,
        });
      }
    }
    inputParts.push({ type: 'text', text: promptText });

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: inputParts.length === 1 ? promptText : (inputParts as any),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            fullName: { type: 'string' },
            headline: { type: 'string' },
            email: { type: 'string' },
            phone: { type: 'string' },
            location: { type: 'string' },
            website: { type: 'string' },
            linkedinUrl: { type: 'string' },
            summary: { type: 'string' },
            education: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  institution: { type: 'string' },
                  degree: { type: 'string' },
                  field: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  gpa: { type: 'string' },
                  highlights: { type: 'string' },
                },
                required: ['institution', 'degree'],
              },
            },
            experience: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  company: { type: 'string' },
                  role: { type: 'string' },
                  location: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['company', 'role', 'bullets'],
              },
            },
            skills: { type: 'array', items: { type: 'string' } },
            projects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  role: { type: 'string' },
                  technologies: { type: 'string' },
                  link: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['name', 'bullets'],
              },
            },
            certifications: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  issuer: { type: 'string' },
                  date: { type: 'string' },
                },
                required: ['name'],
              },
            },
            achievements: { type: 'array', items: { type: 'string' } },
            careerPreference: {
              type: 'string',
              enum: [
                'Student / Fresher',
                'Software Developer',
                'AI/ML Engineer',
                'Data Analyst',
                'Cybersecurity Engineer',
                'Web Developer',
                'Cloud Engineer',
                'Internship Applicant',
                'Experienced Professional',
              ],
            },
            experienceLevel: {
              type: 'string',
              enum: [
                'Entry Level / Student (0-1 yrs)',
                'Early Career (1-3 yrs)',
                'Mid-Level (3-6 yrs)',
                'Senior / Lead (6-10 yrs)',
                'Staff / Executive (10+ yrs)',
              ],
            },
            targetRole: { type: 'string' },
            suggestedVersionType: {
              type: 'string',
              enum: ['ats', 'modern', 'fresher', 'technical', 'academic', 'internship', 'experienced'],
            },
          },
          required: ['fullName', 'headline', 'summary', 'education', 'experience', 'skills', 'projects', 'certifications', 'achievements', 'careerPreference', 'experienceLevel', 'targetRole', 'suggestedVersionType'],
        },
      },
    });

    const parsed = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ profile: parsed });
  } catch (err) {
    return handleAiError(res, err, 'Failed to parse career profile.');
  }
});

app.post('/api/ai/generate-resume', async (req, res) => {
  try {
    const body = req.body ?? {};
    const profile = body.profile;
    const versionType = typeof body.versionType === 'string' ? body.versionType.slice(0, 60) : 'modern';
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.slice(0, 160) : '';
    const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.slice(0, 15000) : '';

    if (!profile || typeof profile !== 'object') {
      return res.status(400).json({ error: 'Career profile data is required.' });
    }

    const prompt = `Transform the user's verified career profile into a polished, publication-ready ${versionType} resume tailored for: "${targetRole || profile.target_role || profile.headline || 'Professional Role'}".

${jobDescription ? `Target Job Description to align keywords with (only using truthful skills/experience the user possesses):\n${jobDescription}\n` : ''}

User's Verified Career Profile (DO NOT invent any new jobs, degrees, dates, certifications, or metrics):
${JSON.stringify(profile, null, 2)}

Instructions:
- Rewrite bullet points using strong action verbs and crisp professional phrasing.
- Highlight measurable impact ONLY if numbers/results exist in the user's input.
- Fix any grammar or spelling errors.
- Prioritize relevant technical and soft skills for "${targetRole || profile.target_role || 'the target role'}".
- Provide an honest ATS score breakdown (0-100) and concrete improvement suggestions.`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            resumeTitle: { type: 'string' },
            headline: { type: 'string' },
            summary: { type: 'string' },
            experience: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  company: { type: 'string' },
                  role: { type: 'string' },
                  location: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['company', 'role', 'bullets'],
              },
            },
            education: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  institution: { type: 'string' },
                  degree: { type: 'string' },
                  field: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  gpa: { type: 'string' },
                  highlights: { type: 'string' },
                },
                required: ['institution', 'degree'],
              },
            },
            skills: { type: 'array', items: { type: 'string' } },
            projects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  role: { type: 'string' },
                  technologies: { type: 'string' },
                  link: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['name', 'bullets'],
              },
            },
            certifications: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  issuer: { type: 'string' },
                  date: { type: 'string' },
                },
                required: ['name'],
              },
            },
            achievements: { type: 'array', items: { type: 'string' } },
            scoreBreakdown: {
              type: 'object',
              properties: {
                overall: { type: 'number' },
                ats: { type: 'number' },
                keywords: { type: 'number' },
                formatting: { type: 'number' },
                content: { type: 'number' },
                skills: { type: 'number' },
              },
              required: ['overall', 'ats', 'keywords', 'formatting', 'content', 'skills'],
            },
          },
          required: ['resumeTitle', 'headline', 'summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'achievements', 'scoreBreakdown'],
        },
      },
    });

    const generated = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ generated });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate resume.');
  }
});

app.post('/api/ai/score-and-improve', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.slice(0, 160) : '';
    if (!resumeContent || typeof resumeContent !== 'object') {
      return res.status(400).json({ error: 'Resume content is required.' });
    }

    const prompt = `Audit the following resume for ATS compatibility, keyword strength, formatting completeness, content quality, and skills relevance${targetRole ? ` for the target role "${targetRole}"` : ''}.
Identify weak sentences directly from the resume and provide stronger rewrites without fabricating facts or numbers. Detect missing sections and suggest relevant ATS keywords.

Resume JSON:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            scoreBreakdown: {
              type: 'object',
              properties: {
                overall: { type: 'number' },
                ats: { type: 'number' },
                keywords: { type: 'number' },
                formatting: { type: 'number' },
                content: { type: 'number' },
                skills: { type: 'number' },
              },
              required: ['overall', 'ats', 'keywords', 'formatting', 'content', 'skills'],
            },
            weakSentences: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  section: { type: 'string' },
                  original: { type: 'string' },
                  improved: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['section', 'original', 'improved', 'reason'],
              },
            },
            missingSections: { type: 'array', items: { type: 'string' } },
            suggestedKeywords: { type: 'array', items: { type: 'string' } },
            recommendations: { type: 'array', items: { type: 'string' } },
          },
          required: ['scoreBreakdown', 'weakSentences', 'missingSections', 'suggestedKeywords', 'recommendations'],
        },
      },
    });

    const audit = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ audit });
  } catch (err) {
    return handleAiError(res, err, 'Failed to evaluate resume.');
  }
});

app.post('/api/ai/job-match', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.slice(0, 15000) : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.slice(0, 160) : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.slice(0, 160) : '';
    if (!resumeContent || typeof resumeContent !== 'object' || !jobDescription.trim()) {
      return res.status(400).json({ error: 'Both resume content and job description are required.' });
    }

    const prompt = `Compare this resume against the target job description (${jobTitle || 'Role'} at ${companyName || 'Company'}).
1. Calculate an accurate matchScore (0-100).
2. List matchingSkills present in both.
3. List missingKeywords from the job description absent from the resume.
4. Provide actionable recommendations.
5. Generate a tailored professional summary and suggested role-aligned bullet improvements using ONLY truthful skills/projects already present in the user's resume.

Resume:
${JSON.stringify(resumeContent, null, 2)}

Job Description:
${jobDescription}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            matchScore: { type: 'number' },
            matchingSkills: { type: 'array', items: { type: 'string' } },
            missingKeywords: { type: 'array', items: { type: 'string' } },
            recommendations: { type: 'array', items: { type: 'string' } },
            tailoredSummary: { type: 'string' },
            tailoredHeadline: { type: 'string' },
          },
          required: ['matchScore', 'matchingSkills', 'missingKeywords', 'recommendations', 'tailoredSummary', 'tailoredHeadline'],
        },
      },
    });

    const match = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ match });
  } catch (err) {
    return handleAiError(res, err, 'Failed to analyze job match.');
  }
});

app.post('/api/ai/cover-letter', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.slice(0, 160) : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.slice(0, 160) : '';
    const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.slice(0, 15000) : '';
    const tone = typeof body.tone === 'string' ? body.tone.slice(0, 40) : 'Professional';

    if (!resumeContent || typeof resumeContent !== 'object' || !targetRole.trim()) {
      return res.status(400).json({ error: 'Resume content and target role are required.' });
    }

    const prompt = `Write a customized, crisp, high-impact cover letter in a "${tone}" tone for the role "${targetRole}"${companyName ? ` at "${companyName}"` : ''}.
Use ONLY verified experience, skills, projects, and achievements from the candidate's resume below. Do not fabricate metrics or credentials.

Candidate Resume:
${JSON.stringify(resumeContent, null, 2)}

${jobDescription ? `Job Description:\n${jobDescription}` : ''}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
          },
          required: ['title', 'content'],
        },
      },
    });

    const result = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ coverLetter: result });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate cover letter.');
  }
});

app.post('/api/ai/linkedin-optimize', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const targetRole = typeof body.targetRole === 'string' ? body.targetRole.slice(0, 160) : '';
    if (!resumeContent || typeof resumeContent !== 'object') {
      return res.status(400).json({ error: 'Resume or profile data is required.' });
    }

    const prompt = `Optimize the candidate's LinkedIn profile${targetRole ? ` for "${targetRole}"` : ''} using ONLY facts from their resume/profile:
1. Generate 3 compelling LinkedIn headline variations.
2. Write an engaging, authentic LinkedIn About section (first-person).
3. Suggest relevant LinkedIn skills aligned with their real background.
4. Provide polished project descriptions for LinkedIn's Projects section.

Candidate Data:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headlines: { type: 'array', items: { type: 'string' } },
            aboutSection: { type: 'string' },
            suggestedSkills: { type: 'array', items: { type: 'string' } },
            projectDescriptions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  improvedDescription: { type: 'string' },
                },
                required: ['name', 'improvedDescription'],
              },
            },
          },
          required: ['headlines', 'aboutSection', 'suggestedSkills', 'projectDescriptions'],
        },
      },
    });

    const optimization = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ optimization });
  } catch (err) {
    return handleAiError(res, err, 'Failed to optimize LinkedIn profile.');
  }
});

app.post('/api/ai/portfolio-enhance', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    if (!resumeContent || typeof resumeContent !== 'object') {
      return res.status(400).json({ error: 'Resume content is required.' });
    }

    const prompt = `Using ONLY the verified facts in the user's resume below, craft crisp personal portfolio website copy:
1. headline: A punchy 1-line personal website hero headline.
2. bio: A warm, authoritative first-person About narrative (2-3 sentences).
3. projectHighlights: Rewrite each existing project's bullet summary into a sleek 1-2 sentence portfolio showcase blurb (keep exact project names).

Resume Data:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            bio: { type: 'string' },
            projectHighlights: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  showcaseText: { type: 'string' },
                },
                required: ['name', 'showcaseText'],
              },
            },
          },
          required: ['headline', 'bio', 'projectHighlights'],
        },
      },
    });

    const portfolioCopy = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ portfolioCopy });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate portfolio website copy.');
  }
});

// Live Authorized Job Discovery & Recommendations
app.get('/api/jobs/integrations', (_req, res) => {
  res.json({ integrations: getJobIntegrationsStatus() });
});

app.get('/api/jobs/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const location = typeof req.query.location === 'string' ? req.query.location.slice(0, 100) : '';
    const workMode = (typeof req.query.workMode === 'string' ? req.query.workMode : 'all') as WorkMode | 'all';
    const employmentType = (typeof req.query.employmentType === 'string' ? req.query.employmentType : 'all') as EmploymentType | 'all';
    const experienceLevel = (typeof req.query.experienceLevel === 'string' ? req.query.experienceLevel : 'all') as JobExperienceLevel | 'all';
    const minSalary = typeof req.query.minSalary === 'string' ? Number(req.query.minSalary) || 0 : 0;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) || 45 : 45;

    const result = await searchLiveJobs({
      q,
      location,
      workMode,
      employmentType,
      experienceLevel,
      minSalary,
      limit,
    });
    return res.json(result);
  } catch (err) {
    console.error('[Jobs Search Error]', err);
    return res.status(500).json({ error: 'Unable to fetch live job feeds right now. Please try again.' });
  }
});

app.post('/api/jobs/recommend', async (req, res) => {
  try {
    const body = req.body ?? {};
    const careerProfile = (body.careerProfile && typeof body.careerProfile === 'object' ? body.careerProfile : {}) as Record<string, unknown>;
    const resumeContent = (body.resumeContent && typeof body.resumeContent === 'object' ? body.resumeContent : {}) as Record<string, unknown>;
    const preferences = (body.preferences && typeof body.preferences === 'object' ? body.preferences : {}) as Record<string, unknown>;

    const profileSkills = Array.isArray(careerProfile.skills) ? careerProfile.skills.map(String) : [];
    const resumeSkills = Array.isArray(resumeContent.skills) ? resumeContent.skills.map(String) : [];
    const education = Array.isArray(careerProfile.education) ? careerProfile.education : Array.isArray(resumeContent.education) ? resumeContent.education : [];
    const certifications = Array.isArray(careerProfile.certifications) ? careerProfile.certifications : Array.isArray(resumeContent.certifications) ? resumeContent.certifications : [];
    const projects = Array.isArray(careerProfile.projects) ? careerProfile.projects : Array.isArray(resumeContent.projects) ? resumeContent.projects : [];

    const expLevelStr = String(careerProfile.experience_level || preferences.experience_level || '');
    const isFresher =
      typeof preferences.is_fresher === 'boolean'
        ? preferences.is_fresher
        : /entry|student|fresher|intern|0-1/i.test(`${expLevelStr} ${String(careerProfile.career_preference || '')}`);

    const result = await recommendJobsForCandidate({
      skills: Array.from(new Set([...profileSkills, ...resumeSkills])),
      targetRole: String(careerProfile.target_role || ''),
      careerPreference: String(careerProfile.career_preference || ''),
      experienceLevel: expLevelStr,
      educationFields: education.map((e: any) => String(e?.field || e?.degree || '')).filter(Boolean),
      certifications: certifications.map((c: any) => String(c?.name || '')).filter(Boolean),
      projectTechnologies: projects.map((p: any) => String(p?.technologies || '')).filter(Boolean),
      preferredRoles: Array.isArray(preferences.preferred_roles) ? preferences.preferred_roles.map(String) : [],
      preferredLocations: Array.isArray(preferences.preferred_locations) ? preferences.preferred_locations.map(String) : [],
      workModes: Array.isArray(preferences.work_modes) ? (preferences.work_modes as WorkMode[]) : [],
      employmentTypes: Array.isArray(preferences.employment_types) ? (preferences.employment_types as EmploymentType[]) : [],
      isFresher,
    });

    return res.json(result);
  } catch (err) {
    console.error('[Jobs Recommend Error]', err);
    return res.status(500).json({ error: 'Unable to compute job recommendations right now.' });
  }
});

app.post('/api/ai/job-match-detailed', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.slice(0, 15000) : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.slice(0, 160) : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.slice(0, 160) : '';

    if (!resumeContent || typeof resumeContent !== 'object' || !jobDescription.trim()) {
      return res.status(400).json({ error: 'Both resume content and job description are required.' });
    }

    const prompt = `Analyze compatibility between the candidate's verified resume and the target role ("${jobTitle || 'Role'}" at "${companyName || 'Company'}").
Rules:
- Only cite projects, roles, skills, and achievements actually present in the candidate's resume.
- Calculate an honest matchScore (0-100).
- Provide a concise 2-3 sentence explanation of why the score fits.
- List matchingSkills, missingSkills (skills requested by the job not found in the resume), matchedProjects (exact project names from the resume that fit this role), matchedExperience (exact company/role pairs from the resume that fit), actionable recommendations, plus a tailoredHeadline and tailoredSummary.

Candidate Resume:
${JSON.stringify(resumeContent, null, 2)}

Job Description:
${jobDescription}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            matchScore: { type: 'number' },
            explanation: { type: 'string' },
            matchingSkills: { type: 'array', items: { type: 'string' } },
            missingSkills: { type: 'array', items: { type: 'string' } },
            matchedProjects: { type: 'array', items: { type: 'string' } },
            matchedExperience: { type: 'array', items: { type: 'string' } },
            recommendations: { type: 'array', items: { type: 'string' } },
            tailoredSummary: { type: 'string' },
            tailoredHeadline: { type: 'string' },
          },
          required: [
            'matchScore',
            'explanation',
            'matchingSkills',
            'missingSkills',
            'matchedProjects',
            'matchedExperience',
            'recommendations',
            'tailoredSummary',
            'tailoredHeadline',
          ],
        },
      },
    });

    const match = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ match });
  } catch (err) {
    return handleAiError(res, err, 'Failed to run detailed job compatibility analysis.');
  }
});

app.post('/api/ai/auto-apply-packet', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumes = Array.isArray(body.resumes) ? body.resumes : [];
    const job = body.job;
    const targetResumeId = typeof body.targetResumeId === 'string' ? body.targetResumeId : '';

    if (!resumes.length || !job || typeof job !== 'object') {
      return res.status(400).json({ error: 'At least one resume and a target job are required.' });
    }

    const compactResumes = resumes.slice(0, 12).map((r: any) => ({
      resume_id: r.resume_id,
      resume_title: r.resume_title,
      version: r.resume_version_type,
      ats_score: r.ats_score,
      headline: r.resume_content?.personalInfo?.headline || '',
      summary: r.resume_content?.summary || '',
      skills: Array.isArray(r.resume_content?.skills) ? r.resume_content.skills.slice(0, 35) : [],
      experience: Array.isArray(r.resume_content?.experience)
        ? r.resume_content.experience.slice(0, 6).map((e: any) => ({
            company: e.company,
            role: e.role,
            startDate: e.startDate,
            endDate: e.endDate,
            bullets: Array.isArray(e.bullets) ? e.bullets.slice(0, 3) : [],
          }))
        : [],
      projects: Array.isArray(r.resume_content?.projects)
        ? r.resume_content.projects.slice(0, 6).map((p: any) => ({
            name: p.name,
            technologies: p.technologies,
            bullets: Array.isArray(p.bullets) ? p.bullets.slice(0, 2) : [],
          }))
        : [],
      education: Array.isArray(r.resume_content?.education) ? r.resume_content.education.slice(0, 3) : [],
    }));

    const prompt = `Prepare an honest, user-reviewable AutoApply application packet for:
Job Title: ${String(job.title || '')}
Company: ${String(job.company_name || '')}
Location / Mode: ${String(job.location || '')} (${String(job.work_mode || '')})
Description:
${String(job.description || '').slice(0, 10000)}

Available Candidate Resumes:
${JSON.stringify(compactResumes, null, 2)}

${targetResumeId ? `The user currently highlighted resume_id "${targetResumeId}", though you should confirm or recommend the best-matching resume_id.` : 'Select the best-matching resume_id from the list above.'}

CRITICAL RULES:
1. Never fabricate qualifications, visa/work authorization, salary expectations, start dates, or years of experience not in the resume.
2. For common screening questions (e.g., "Why do you want to work here?", "Relevant project/experience?", "Work authorization / availability / salary expectations"), write factual answers based ONLY on the resume, and set requiresUserConfirmation=true for any logistics/personal-detail question the user must verify.
3. Draft a concise, high-impact cover letter grounded strictly in the selected resume.`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            selectedResumeId: { type: 'string' },
            selectionReason: { type: 'string' },
            coverLetterTitle: { type: 'string' },
            coverLetterContent: { type: 'string' },
            qaAnswers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  answer: { type: 'string' },
                  requiresUserConfirmation: { type: 'boolean' },
                },
                required: ['question', 'answer', 'requiresUserConfirmation'],
              },
            },
            autofillNotes: { type: 'string' },
          },
          required: [
            'selectedResumeId',
            'selectionReason',
            'coverLetterTitle',
            'coverLetterContent',
            'qaAnswers',
            'autofillNotes',
          ],
        },
      },
    });

    const packet = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ packet });
  } catch (err) {
    return handleAiError(res, err, 'Failed to prepare AutoApply application packet.');
  }
});

app.post('/api/ai/interview-prep', async (req, res) => {
  try {
    const body = req.body ?? {};
    const resumeContent = body.resumeContent;
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.slice(0, 160) : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.slice(0, 160) : '';
    const jobDescription = typeof body.jobDescription === 'string' ? body.jobDescription.slice(0, 12000) : '';
    const roundName = typeof body.roundName === 'string' ? body.roundName.slice(0, 100) : 'Technical & Behavioral';

    if (!resumeContent || typeof resumeContent !== 'object' || !jobTitle.trim()) {
      return res.status(400).json({ error: 'Resume content and target job title are required.' });
    }

    const prompt = `Create personalized interview preparation for "${jobTitle}"${companyName ? ` at "${companyName}"` : ''} (Round: ${roundName}).
Ground every suggested STAR answer outline strictly in real projects, roles, skills, and education from the candidate's resume below—never invent employers, metrics, or stories.

Candidate Resume:
${JSON.stringify(resumeContent, null, 2)}

${jobDescription ? `Role Context:\n${jobDescription}` : ''}`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            technicalQuestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  focusArea: { type: 'string' },
                  starOutline: { type: 'string' },
                },
                required: ['question', 'focusArea', 'starOutline'],
              },
            },
            behavioralQuestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  starOutline: { type: 'string' },
                },
                required: ['question', 'starOutline'],
              },
            },
            questionsToAsk: { type: 'array', items: { type: 'string' } },
            prepChecklist: { type: 'array', items: { type: 'string' } },
          },
          required: ['technicalQuestions', 'behavioralQuestions', 'questionsToAsk', 'prepChecklist'],
        },
      },
    });

    const prep = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ prep });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate interview preparation guide.');
  }
});

app.post('/api/ai/career-assistant', async (req, res) => {
  try {
    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.slice(0, 4000) : '';
    const mode = typeof body.mode === 'string' ? body.mode.slice(0, 40) : 'chat';
    const resumeContent = body.resumeContent || null;
    const careerProfile = body.careerProfile || null;
    const applicationsSummary = Array.isArray(body.applicationsSummary) ? body.applicationsSummary.slice(0, 20) : [];
    const targetJob = body.targetJob && typeof body.targetJob === 'object' ? body.targetJob : null;

    if (!message.trim()) {
      return res.status(400).json({ error: 'Please enter a career question or prompt.' });
    }

    const prompt = `You are Resumify AI Career Strategist. Mode: "${mode}".
User Request:
${message}

Candidate Career Profile:
${JSON.stringify(careerProfile || {}, null, 2)}

Primary Resume:
${JSON.stringify(resumeContent || {}, null, 2)}

Recent Tracked Applications:
${JSON.stringify(applicationsSummary, null, 2)}

${targetJob ? `Focused Role:\n${JSON.stringify(targetJob, null, 2)}` : ''}

Instructions:
- Answer clearly and practically based ONLY on the user's factual skills, education, projects, and experience.
- If mode is "follow-up-email" or user asks for a follow-up email, populate followUpEmailSubject and followUpEmailBody cleanly. Otherwise leave them empty strings if not relevant.
- Populate recommendedSkillsToLearn, suggestedCareerPaths, and resumeImprovements when helpful.`;

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            recommendedSkillsToLearn: { type: 'array', items: { type: 'string' } },
            suggestedCareerPaths: { type: 'array', items: { type: 'string' } },
            resumeImprovements: { type: 'array', items: { type: 'string' } },
            followUpEmailSubject: { type: 'string' },
            followUpEmailBody: { type: 'string' },
          },
          required: [
            'reply',
            'recommendedSkillsToLearn',
            'suggestedCareerPaths',
            'resumeImprovements',
            'followUpEmailSubject',
            'followUpEmailBody',
          ],
        },
      },
    });

    const response = parseModelJson<Record<string, unknown>>(interaction.output_text);
    return res.json({ response });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate career assistant guidance.');
  }
});

interface LinkedInUrlInfo {
  valid: boolean;
  canonicalUrl: string;
  slug: string;
  error?: string;
}

function validateAndCanonicalizeLinkedInUrl(rawUrl: string): LinkedInUrlInfo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, canonicalUrl: '', slug: '', error: 'Please enter a LinkedIn profile URL.' };
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return {
      valid: false,
      canonicalUrl: '',
      slug: '',
      error: 'Please enter a valid LinkedIn URL (for example, https://www.linkedin.com/in/your-name).',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, canonicalUrl: '', slug: '', error: 'LinkedIn URL must use https://.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isLinkedInHost =
    host === 'linkedin.com' ||
    host === 'www.linkedin.com' ||
    /^[a-z]{2,3}\.linkedin\.com$/.test(host);
  if (!isLinkedInHost) {
    return {
      valid: false,
      canonicalUrl: '',
      slug: '',
      error: 'URL must belong to linkedin.com (e.g. https://www.linkedin.com/in/your-handle).',
    };
  }
  const segments = parsed.pathname.split('/').filter(Boolean);
  const inIndex = segments.findIndex((s) => s.toLowerCase() === 'in' || s.toLowerCase() === 'pub');
  const rawSlug = inIndex >= 0 ? segments[inIndex + 1] || '' : '';
  const cleanSlug = decodeURIComponent(rawSlug).replace(/[^a-zA-Z0-9\-_%]/g, '').slice(0, 120);
  if (!cleanSlug) {
    return {
      valid: false,
      canonicalUrl: '',
      slug: '',
      error: 'Please link directly to your personal profile (linkedin.com/in/your-handle).',
    };
  }
  const canonicalUrl = `https://www.linkedin.com/in/${cleanSlug}`;
  return { valid: true, canonicalUrl, slug: cleanSlug };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaContent(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m1 = html.match(
    new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, 'i')
  );
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);
  const m2 = html.match(
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${escaped}["'][^>]*>`, 'i')
  );
  return m2?.[1] ? decodeHtmlEntities(m2[1]) : '';
}

async function fetchPublicLinkedInMetadata(canonicalUrl: string): Promise<{
  httpStatus: number | null;
  authGated: boolean;
  extractedText: string;
}> {
  try {
    const resp = await fetch(canonicalUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; ResumifyBot/1.0; +https://resumify.app)',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    const status = resp.status;
    const location = resp.headers.get('location') || '';
    if (
      status === 999 ||
      status === 401 ||
      status === 403 ||
      location.includes('authwall') ||
      location.includes('/login') ||
      location.includes('checkpoint')
    ) {
      return { httpStatus: status, authGated: true, extractedText: '' };
    }
    if (!resp.ok) {
      return { httpStatus: status, authGated: status >= 300 && status < 400, extractedText: '' };
    }
    const rawHtml = (await resp.text()).slice(0, 260000);
    if (
      rawHtml.includes('authwall') ||
      rawHtml.toLowerCase().includes('sign in to view') ||
      rawHtml.toLowerCase().includes('join linkedin to see')
    ) {
      const title = rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
      const cleanTitle = decodeHtmlEntities(title).replace(/\s*\|\s*LinkedIn.*$/i, '').trim();
      const desc =
        extractMetaContent(rawHtml, 'og:description') ||
        extractMetaContent(rawHtml, 'description');
      const snippets = [
        cleanTitle && !cleanTitle.toLowerCase().includes('sign in') ? `Page Title: ${cleanTitle}` : '',
        desc ? `Meta Description: ${desc}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      return { httpStatus: status, authGated: true, extractedText: snippets };
    }

    const title = decodeHtmlEntities(rawHtml.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '');
    const ogTitle = extractMetaContent(rawHtml, 'og:title');
    const ogDesc = extractMetaContent(rawHtml, 'og:description');
    const metaDesc = extractMetaContent(rawHtml, 'description');
    const jsonLdMatches = Array.from(
      rawHtml.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
    );
    const jsonLdSnippets: string[] = [];
    for (const match of jsonLdMatches.slice(0, 3)) {
      const rawJson = (match[1] || '').trim();
      if (rawJson.includes('Person') || rawJson.includes('ProfilePage')) {
        jsonLdSnippets.push(rawJson.slice(0, 12000));
      }
    }

    const combined = [
      title ? `Title: ${title}` : '',
      ogTitle ? `OG Title: ${ogTitle}` : '',
      ogDesc ? `OG Description: ${ogDesc}` : '',
      metaDesc && metaDesc !== ogDesc ? `Description: ${metaDesc}` : '',
      ...jsonLdSnippets.map((j) => `JSON-LD: ${j}`),
    ]
      .filter(Boolean)
      .join('\n');

    return {
      httpStatus: status,
      authGated: combined.length === 0,
      extractedText: combined,
    };
  } catch {
    return { httpStatus: null, authGated: true, extractedText: '' };
  }
}

async function gatherGroundedLinkedInEvidence(params: {
  canonicalUrl: string;
  slug: string;
  candidateNameHint?: string;
}): Promise<{
  groundedSummary: string;
  sources: Array<{ url: string; title?: string }>;
}> {
  const { canonicalUrl, slug, candidateNameHint } = params;
  const searchPrompt = `Look up and verify publicly indexed details for this exact LinkedIn profile:
- Canonical URL: ${canonicalUrl}
- Profile Handle / Slug: ${slug}
${candidateNameHint ? `- Candidate Name Hint: ${candidateNameHint}` : ''}

Instructions:
1. Search for "${canonicalUrl}" and "linkedin.com/in/${slug}" to verify what is publicly visible for THIS exact person/handle.
2. List ONLY verified, factual details clearly attributed to this profile:
   - Full Name, Headline, Current Location, About/Summary
   - Work Experience AND Internships (company, role title, start/end dates, key responsibilities)
   - Projects (project name, role, technologies, project links, descriptions)
   - Certifications (certification name, issuing organization, date)
   - Education (school/university, degree, field, graduation dates, GPA)
   - Skills and Achievements/Awards
3. CRITICAL: If the profile is private, unindexed, or ambiguous with another person having a different LinkedIn URL, explicitly state that those sections could not be verified publicly. NEVER invent or guess details.`;

  const shouldPropagateLinkedInSearchError = (err: unknown) => {
    const status = extractErrorStatus(err);
    const msg = err instanceof Error ? err.message : String(err);
    return (
      status === 401 ||
      status === 403 ||
      status === 429 ||
      msg.includes('429') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('API_KEY_INVALID') ||
      msg.includes('PERMISSION_DENIED') ||
      msg.includes('UNAUTHENTICATED') ||
      msg.includes('GOOGLE_GENAI_API_KEY is not configured') ||
      msg.toLowerCase().includes('quota')
    );
  };

  let interaction: Awaited<ReturnType<typeof runInteractionWithRetry>> | null = null;
  try {
    interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      input: searchPrompt,
      tools: [{ type: 'google_search' }, { type: 'url_context' }] as any,
      store: false,
    }, 0);
  } catch (err) {
    if (shouldPropagateLinkedInSearchError(err)) {
      throw err;
    }
    try {
      interaction = await runInteractionWithRetry({
        model: 'gemini-4-hydrogen',
        input: searchPrompt,
        tools: [{ type: 'google_search' }] as any,
        store: false,
      }, 0);
    } catch (innerErr) {
      if (shouldPropagateLinkedInSearchError(innerErr)) {
        throw innerErr;
      }
      return { groundedSummary: '', sources: [] };
    }
  }

  const sourcesMap = new Map<string, { url: string; title?: string }>();
  for (const step of interaction?.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && /^https?:\/\//i.test(ann.url)) {
              sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  return {
    groundedSummary: (interaction?.output_text || '').trim().slice(0, 24000),
    sources: Array.from(sourcesMap.values()).slice(0, 12),
  };
}

app.post('/api/ai/verify-linkedin', async (req, res) => {
  try {
    const body = req.body ?? {};
    const rawLinkedinUrl = typeof body.linkedinUrl === 'string' ? body.linkedinUrl.slice(0, 300) : '';
    const rawText = typeof body.rawText === 'string' ? body.rawText.slice(0, 60000) : '';
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
    const candidateNameHint =
      typeof body.candidateNameHint === 'string' ? body.candidateNameHint.slice(0, 120) : '';

    const urlInfo = validateAndCanonicalizeLinkedInUrl(rawLinkedinUrl);
    if (!urlInfo.valid) {
      return res.status(400).json({ error: urlInfo.error || 'Invalid LinkedIn URL.' });
    }

    if (fileBase64 && !ALLOWED_UPLOAD_MIME_TYPES.has(mimeType)) {
      return res.status(400).json({
        error: 'Unsupported file type. Please upload a LinkedIn PDF export, DOCX, TXT, PNG, or JPG.',
      });
    }

    const [publicMeta, grounded] = await Promise.all([
      fetchPublicLinkedInMetadata(urlInfo.canonicalUrl),
      gatherGroundedLinkedInEvidence({
        canonicalUrl: urlInfo.canonicalUrl,
        slug: urlInfo.slug,
        candidateNameHint,
      }),
    ]);

    const extractionPrompt = `Verify and extract the user's complete LinkedIn career profile into structured JSON.

Canonical LinkedIn URL: ${urlInfo.canonicalUrl}
LinkedIn Handle: ${urlInfo.slug}
Direct Public Page Status: ${publicMeta.httpStatus ?? 'unreachable'} (authGated: ${publicMeta.authGated})

--- DIRECT PUBLIC PROFILE METADATA ---
${publicMeta.extractedText || '(No open public HTML metadata returned directly by LinkedIn)'}

--- VERIFIED WEB / SEARCH EVIDENCE ---
${grounded.groundedSummary || '(No publicly indexed profile details found for this LinkedIn URL)'}

--- USER-PROVIDED LINKEDIN TEXT / PDF EXPORT ---
${rawText || (fileBase64 ? '(See attached LinkedIn PDF / resume document)' : '(None provided)')}

STRICT EXTRACTION RULES:
1. Extract ONLY facts verified in the Direct Public Metadata, Verified Web Evidence, or User-Provided Text/PDF above.
2. Put internships inside "experience" and keep "Intern" / "Internship" clearly in the "role" field.
3. Extract ALL verified certifications (with issuer and date if shown), projects (with technologies, link, and bullets), education, skills, and achievements.
4. Set "linkedinUrl" to "${urlInfo.canonicalUrl}".
5. NEVER invent missing companies, internships, projects, certifications, degrees, dates, or metrics. Leave sections empty arrays/strings if not verified above.
6. Set "verificationNotes" to a concise plain-English explanation of which details were verified from the LinkedIn link vs any sections LinkedIn did not publicly expose.`;

    const inputParts: Array<Record<string, unknown>> = [];
    if (fileBase64 && mimeType) {
      if (mimeType === 'application/pdf') {
        inputParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: fileBase64,
        });
      } else if (mimeType.startsWith('image/')) {
        inputParts.push({
          type: 'image',
          mime_type: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
          data: fileBase64,
        });
      }
    }
    inputParts.push({ type: 'text', text: extractionPrompt });

    const interaction = await runInteractionWithRetry({
      model: 'gemini-4-hydrogen',
      system_instruction: STRICT_FACTUAL_SYSTEM_INSTRUCTION,
      input: inputParts.length === 1 ? extractionPrompt : (inputParts as any),
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            fullName: { type: 'string' },
            headline: { type: 'string' },
            email: { type: 'string' },
            phone: { type: 'string' },
            location: { type: 'string' },
            website: { type: 'string' },
            linkedinUrl: { type: 'string' },
            summary: { type: 'string' },
            verificationNotes: { type: 'string' },
            education: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  institution: { type: 'string' },
                  degree: { type: 'string' },
                  field: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  gpa: { type: 'string' },
                  highlights: { type: 'string' },
                },
                required: ['institution', 'degree'],
              },
            },
            experience: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  company: { type: 'string' },
                  role: { type: 'string' },
                  location: { type: 'string' },
                  startDate: { type: 'string' },
                  endDate: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['company', 'role', 'bullets'],
              },
            },
            skills: { type: 'array', items: { type: 'string' } },
            projects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  role: { type: 'string' },
                  technologies: { type: 'string' },
                  link: { type: 'string' },
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['name', 'bullets'],
              },
            },
            certifications: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  issuer: { type: 'string' },
                  date: { type: 'string' },
                },
                required: ['name'],
              },
            },
            achievements: { type: 'array', items: { type: 'string' } },
            careerPreference: {
              type: 'string',
              enum: [
                'Student / Fresher',
                'Software Developer',
                'AI/ML Engineer',
                'Data Analyst',
                'Cybersecurity Engineer',
                'Web Developer',
                'Cloud Engineer',
                'Internship Applicant',
                'Experienced Professional',
              ],
            },
            experienceLevel: {
              type: 'string',
              enum: [
                'Entry Level / Student (0-1 yrs)',
                'Early Career (1-3 yrs)',
                'Mid-Level (3-6 yrs)',
                'Senior / Lead (6-10 yrs)',
                'Staff / Executive (10+ yrs)',
              ],
            },
            targetRole: { type: 'string' },
            suggestedVersionType: {
              type: 'string',
              enum: ['ats', 'modern', 'fresher', 'technical', 'academic', 'internship', 'experienced'],
            },
          },
          required: [
            'fullName',
            'headline',
            'summary',
            'verificationNotes',
            'education',
            'experience',
            'skills',
            'projects',
            'certifications',
            'achievements',
            'careerPreference',
            'experienceLevel',
            'targetRole',
            'suggestedVersionType',
          ],
        },
      },
    });

    const parsed = parseModelJson<Record<string, any>>(interaction.output_text);
    const verificationNotes = typeof parsed.verificationNotes === 'string' ? parsed.verificationNotes : '';
    delete parsed.verificationNotes;
    parsed.linkedinUrl = urlInfo.canonicalUrl;

    const expList = Array.isArray(parsed.experience) ? parsed.experience : [];
    const eduList = Array.isArray(parsed.education) ? parsed.education : [];
    const projList = Array.isArray(parsed.projects) ? parsed.projects : [];
    const certList = Array.isArray(parsed.certifications) ? parsed.certifications : [];
    const skillList = Array.isArray(parsed.skills) ? parsed.skills : [];
    const achList = Array.isArray(parsed.achievements) ? parsed.achievements : [];

    const internshipCount = expList.filter((ex: { role?: string }) =>
      /\bintern/i.test(ex?.role || '')
    ).length;

    const filledSections: string[] = [];
    const missingSections: string[] = [];

    if (parsed.fullName || parsed.headline || parsed.summary) {
      filledSections.push('Profile Header & Summary');
    } else {
      missingSections.push('Profile Header & Summary');
    }
    if (expList.length > 0) filledSections.push('Experience & Internships');
    else missingSections.push('Experience & Internships');

    if (eduList.length > 0) filledSections.push('Education');
    else missingSections.push('Education');

    if (projList.length > 0) filledSections.push('Projects');
    else missingSections.push('Projects');

    if (certList.length > 0) filledSections.push('Certifications');
    else missingSections.push('Certifications');

    if (skillList.length > 0) filledSections.push('Skills');
    else missingSections.push('Skills');

    const hasAttachmentOrPaste = Boolean(rawText.trim() || fileBase64);
    const substantiveSectionsCount =
      (expList.length > 0 ? 1 : 0) +
      (eduList.length > 0 ? 1 : 0) +
      (projList.length > 0 ? 1 : 0) +
      (certList.length > 0 ? 1 : 0) +
      (skillList.length > 0 ? 1 : 0);

    let reachabilityStatus: 'verified_public' | 'partial_public' | 'auth_gated' | 'verified_from_export' =
      'auth_gated';
    if (hasAttachmentOrPaste && substantiveSectionsCount >= 2) {
      reachabilityStatus = 'verified_from_export';
    } else if (substantiveSectionsCount >= 3) {
      reachabilityStatus = 'verified_public';
    } else if (substantiveSectionsCount >= 1 || parsed.fullName || parsed.headline) {
      reachabilityStatus = 'partial_public';
    }

    const defaultSummary =
      reachabilityStatus === 'verified_public'
        ? `Verified public LinkedIn profile (${urlInfo.canonicalUrl}) and auto-filled ${filledSections.length} sections.`
        : reachabilityStatus === 'verified_from_export'
          ? `Verified ${urlInfo.canonicalUrl} and combined your LinkedIn export/text to fill ${filledSections.length} profile sections.`
          : reachabilityStatus === 'partial_public'
            ? `Verified ${urlInfo.canonicalUrl} with partial public data (${filledSections.join(', ')}). Sections not exposed publicly (${missingSections.join(', ')}) can be filled below or by uploading your LinkedIn PDF export.`
            : `Verified LinkedIn URL format (${urlInfo.canonicalUrl}), but LinkedIn restricted full public profile access behind its sign-in wall. Upload your LinkedIn PDF ("More -> Save to PDF") or paste your sections below to auto-fill certifications, projects, internships, and experience without losing accuracy.`;

    return res.json({
      profile: parsed,
      verification: {
        isValidFormat: true,
        canonicalUrl: urlInfo.canonicalUrl,
        slug: urlInfo.slug,
        reachabilityStatus,
        httpStatus: publicMeta.httpStatus,
        statusSummary: verificationNotes || defaultSummary,
        sources: grounded.sources,
        filledSections,
        missingSections,
        counts: {
          experience: expList.length,
          internships: internshipCount,
          education: eduList.length,
          projects: projList.length,
          certifications: certList.length,
          skills: skillList.length,
          achievements: achList.length,
        },
      },
    });
  } catch (err) {
    return handleAiError(res, err, 'Failed to verify and analyze LinkedIn profile.');
  }
});

// Google Play Store Trusted Web Activity (TWA) Digital Asset Links endpoint (optional)
app.get(['/.well-known/assetlinks.json', '/api/assetlinks'], (_req, res) => {
  const packageName = (process.env.ANDROID_PACKAGE_NAME || '').trim();
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
    .split(',')
    .map((fp) => fp.trim())
    .filter(Boolean);

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (!packageName || fingerprints.length === 0) {
    return res.json([]);
  }
  return res.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
});

// Explicit JSON 404 for unknown API endpoints
app.all(['/api', '/api/*'], (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Resumify AI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export { app };
export default app;
