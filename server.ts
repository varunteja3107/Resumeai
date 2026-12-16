import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(res: express.Response, err: unknown, fallbackMsg: string) {
  console.error('[Resumify AI Error]', err);
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    return res.status(403).json({ error: 'Gemini API key is missing or invalid. Please check Settings > Secrets.' });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({ error: 'AI rate limit reached. Please try again in a moment.' });
  }
  return res.status(500).json({ error: message || fallbackMsg });
}

const STRICT_FACTUAL_SYSTEM_INSTRUCTION = `You are Resumify AI, an executive career strategist and ATS resume architect.
CRITICAL INTEGRITY RULES:
1. NEVER invent, fabricate, or extrapolate qualifications, job titles, employers, employment dates, degrees, institutions, certifications, awards, or statistics/metrics that were not provided by the user.
2. Only polish, restructure, clarify, and optimize the user's real provided information using strong action verbs and ATS-friendly phrasing.
3. If measurable outcomes are present in user input, highlight them clearly. If no metrics were provided, improve clarity and impact without fabricating numbers.
4. Always return strictly valid JSON matching the requested schema.`;

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'resumify-ai' });
});

app.post('/api/ai/parse-profile', async (req, res) => {
  try {
    const {
      rawText = '',
      fileBase64 = '',
      mimeType = '',
      linkedinUrl = '',
      careerPreference = '',
      experienceLevel = '',
      targetRole = '',
    } = req.body ?? {};

    if (!rawText && !fileBase64 && !linkedinUrl) {
      return res.status(400).json({ error: 'Please provide background text, a resume file, or a LinkedIn URL.' });
    }

    const ai = getAiClient();

    const promptText = `Analyze the user's career materials and extract a clean, structured career profile.
Context provided by user:
- LinkedIn URL: ${linkedinUrl || 'Not provided'}
- Career Preference: ${careerPreference || 'Not specified'}
- Experience Level: ${experienceLevel || 'Not specified'}
- Target Job Role: ${targetRole || 'Not specified'}

User-provided background text / resume content:
${rawText || '(See attached document/image)'}

Extract ONLY factual information explicitly stated in the user's input or attached document. Leave fields empty arrays or empty strings if not present. Do not invent employers, degrees, dates, or metrics.`;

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
          mime_type: mimeType,
          data: fileBase64,
        });
      }
    }
    inputParts.push({ type: 'text', text: promptText });

    const interaction = await ai.interactions.create({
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
          },
          required: ['fullName', 'headline', 'summary', 'education', 'experience', 'skills', 'projects', 'certifications', 'achievements'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ profile: parsed });
  } catch (err) {
    return handleAiError(res, err, 'Failed to parse career profile.');
  }
});

app.post('/api/ai/generate-resume', async (req, res) => {
  try {
    const { profile, versionType = 'modern', targetRole = '', jobDescription = '' } = req.body ?? {};
    if (!profile) {
      return res.status(400).json({ error: 'Career profile data is required.' });
    }

    const ai = getAiClient();

    const prompt = `Transform the user's verified career profile into a polished, publication-ready ${versionType} resume tailored for: "${targetRole || profile.targetRole || profile.headline || 'Professional Role'}".

${jobDescription ? `Target Job Description to align keywords with (only using truthful skills/experience the user possesses):\n${jobDescription}\n` : ''}

User's Verified Career Profile (DO NOT invent any new jobs, degrees, dates, certifications, or metrics):
${JSON.stringify(profile, null, 2)}

Instructions:
- Rewrite bullet points using strong action verbs and crisp professional phrasing.
- Highlight measurable impact ONLY if numbers/results exist in the user's input.
- Fix any grammar or spelling errors.
- Prioritize relevant technical and soft skills for "${targetRole || profile.targetRole || 'the target role'}".
- Provide an honest ATS score breakdown (0-100) and concrete improvement suggestions.`;

    const interaction = await ai.interactions.create({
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

    const generated = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ generated });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate resume.');
  }
});

app.post('/api/ai/score-and-improve', async (req, res) => {
  try {
    const { resumeContent, targetRole = '' } = req.body ?? {};
    if (!resumeContent) {
      return res.status(400).json({ error: 'Resume content is required.' });
    }

    const ai = getAiClient();

    const prompt = `Audit the following resume for ATS compatibility, keyword strength, formatting completeness, content quality, and skills relevance${targetRole ? ` for the target role "${targetRole}"` : ''}.
Identify weak sentences directly from the resume and provide stronger rewrites without fabricating facts or numbers. Detect missing sections and suggest relevant ATS keywords.

Resume JSON:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await ai.interactions.create({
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

    const audit = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ audit });
  } catch (err) {
    return handleAiError(res, err, 'Failed to evaluate resume.');
  }
});

app.post('/api/ai/job-match', async (req, res) => {
  try {
    const { resumeContent, jobDescription, jobTitle = '', companyName = '' } = req.body ?? {};
    if (!resumeContent || !jobDescription) {
      return res.status(400).json({ error: 'Both resume content and job description are required.' });
    }

    const ai = getAiClient();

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

    const interaction = await ai.interactions.create({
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

    const match = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ match });
  } catch (err) {
    return handleAiError(res, err, 'Failed to analyze job match.');
  }
});

app.post('/api/ai/cover-letter', async (req, res) => {
  try {
    const { resumeContent, targetRole, companyName, jobDescription = '', tone = 'Professional' } = req.body ?? {};
    if (!resumeContent || !targetRole) {
      return res.status(400).json({ error: 'Resume content and target role are required.' });
    }

    const ai = getAiClient();

    const prompt = `Write a customized, crisp, high-impact cover letter in a "${tone}" tone for the role "${targetRole}"${companyName ? ` at "${companyName}"` : ''}.
Use ONLY verified experience, skills, projects, and achievements from the candidate's resume below. Do not fabricate metrics or credentials.

Candidate Resume:
${JSON.stringify(resumeContent, null, 2)}

${jobDescription ? `Job Description:\n${jobDescription}` : ''}`;

    const interaction = await ai.interactions.create({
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

    const result = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ coverLetter: result });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate cover letter.');
  }
});

app.post('/api/ai/linkedin-optimize', async (req, res) => {
  try {
    const { resumeContent, targetRole = '' } = req.body ?? {};
    if (!resumeContent) {
      return res.status(400).json({ error: 'Resume or profile data is required.' });
    }

    const ai = getAiClient();

    const prompt = `Optimize the candidate's LinkedIn profile${targetRole ? ` for "${targetRole}"` : ''} using ONLY facts from their resume/profile:
1. Generate 3 compelling LinkedIn headline variations.
2. Write an engaging, authentic LinkedIn About section (first-person).
3. Suggest relevant LinkedIn skills aligned with their real background.
4. Provide polished project descriptions for LinkedIn's Projects section.

Candidate Data:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await ai.interactions.create({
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

    const optimization = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ optimization });
  } catch (err) {
    return handleAiError(res, err, 'Failed to optimize LinkedIn profile.');
  }
});

app.post('/api/ai/portfolio-enhance', async (req, res) => {
  try {
    const { resumeContent } = req.body ?? {};
    if (!resumeContent) {
      return res.status(400).json({ error: 'Resume content is required.' });
    }

    const ai = getAiClient();

    const prompt = `Using ONLY the verified facts in the user's resume below, craft crisp personal portfolio website copy:
1. headline: A punchy 1-line personal website hero headline.
2. bio: A warm, authoritative first-person About narrative (2-3 sentences).
3. projectHighlights: Rewrite each existing project's bullet summary into a sleek 1-2 sentence portfolio showcase blurb (keep exact project names).

Resume Data:
${JSON.stringify(resumeContent, null, 2)}`;

    const interaction = await ai.interactions.create({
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

    const portfolioCopy = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ portfolioCopy });
  } catch (err) {
    return handleAiError(res, err, 'Failed to generate portfolio website copy.');
  }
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

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
