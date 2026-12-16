import type { ResumeContent, ResumeVersionType, ScoreBreakdown } from '../types/resume';

async function postAi<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export interface ParsedProfilePayload {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedinUrl: string;
  summary: string;
  education: Array<{
    institution: string;
    degree: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    gpa?: string;
    highlights?: string;
  }>;
  experience: Array<{
    company: string;
    role: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    bullets: string[];
  }>;
  skills: string[];
  projects: Array<{
    name: string;
    role?: string;
    technologies?: string;
    link?: string;
    bullets: string[];
  }>;
  certifications: Array<{
    name: string;
    issuer?: string;
    date?: string;
  }>;
  achievements: string[];
}

export async function parseCareerProfileWithAI(params: {
  rawText: string;
  fileBase64?: string;
  mimeType?: string;
  linkedinUrl?: string;
  careerPreference?: string;
  experienceLevel?: string;
  targetRole?: string;
}): Promise<ParsedProfilePayload> {
  const res = await postAi<{ profile: ParsedProfilePayload }>('/api/ai/parse-profile', params);
  return res.profile;
}

export interface GeneratedResumePayload {
  resumeTitle: string;
  headline: string;
  summary: string;
  experience: Array<{
    company: string;
    role: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    bullets: string[];
  }>;
  education: Array<{
    institution: string;
    degree: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    gpa?: string;
    highlights?: string;
  }>;
  skills: string[];
  projects: Array<{
    name: string;
    role?: string;
    technologies?: string;
    link?: string;
    bullets: string[];
  }>;
  certifications: Array<{
    name: string;
    issuer?: string;
    date?: string;
  }>;
  achievements: string[];
  scoreBreakdown: ScoreBreakdown;
}

export async function generateResumeWithAI(params: {
  profile: Record<string, unknown>;
  versionType: ResumeVersionType;
  targetRole: string;
  jobDescription?: string;
}): Promise<GeneratedResumePayload> {
  const res = await postAi<{ generated: GeneratedResumePayload }>('/api/ai/generate-resume', params);
  return res.generated;
}

export interface ResumeAuditResult {
  scoreBreakdown: ScoreBreakdown;
  weakSentences: Array<{
    section: string;
    original: string;
    improved: string;
    reason: string;
  }>;
  missingSections: string[];
  suggestedKeywords: string[];
  recommendations: string[];
}

export async function scoreAndImproveResumeWithAI(params: {
  resumeContent: ResumeContent;
  targetRole?: string;
}): Promise<ResumeAuditResult> {
  const res = await postAi<{ audit: ResumeAuditResult }>('/api/ai/score-and-improve', params);
  return res.audit;
}

export interface JobMatchResult {
  matchScore: number;
  matchingSkills: string[];
  missingKeywords: string[];
  recommendations: string[];
  tailoredSummary: string;
  tailoredHeadline: string;
}

export async function analyzeJobMatchWithAI(params: {
  resumeContent: ResumeContent;
  jobDescription: string;
  jobTitle?: string;
  companyName?: string;
}): Promise<JobMatchResult> {
  const res = await postAi<{ match: JobMatchResult }>('/api/ai/job-match', params);
  return res.match;
}

export async function generateCoverLetterWithAI(params: {
  resumeContent: ResumeContent;
  targetRole: string;
  companyName?: string;
  jobDescription?: string;
  tone?: string;
}): Promise<{ title: string; content: string }> {
  const res = await postAi<{ coverLetter: { title: string; content: string } }>(
    '/api/ai/cover-letter',
    params
  );
  return res.coverLetter;
}

export interface LinkedInOptimizationResult {
  headlines: string[];
  aboutSection: string;
  suggestedSkills: string[];
  projectDescriptions: Array<{
    name: string;
    improvedDescription: string;
  }>;
}

export async function optimizeLinkedInWithAI(params: {
  resumeContent: ResumeContent;
  targetRole?: string;
}): Promise<LinkedInOptimizationResult> {
  const res = await postAi<{ optimization: LinkedInOptimizationResult }>(
    '/api/ai/linkedin-optimize',
    params
  );
  return res.optimization;
}

export interface PortfolioCopyResult {
  headline: string;
  bio: string;
  projectHighlights: Array<{ name: string; showcaseText: string }>;
}

export async function enhancePortfolioWithAI(
  resumeContent: ResumeContent
): Promise<PortfolioCopyResult> {
  const res = await postAi<{ portfolioCopy: PortfolioCopyResult }>(
    '/api/ai/portfolio-enhance',
    { resumeContent }
  );
  return res.portfolioCopy;
}

