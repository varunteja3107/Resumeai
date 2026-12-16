import type { ResumeContent, ResumeVersionType, ScoreBreakdown } from '../types/resume';

async function postAi<T>(endpoint: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 75000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 413) {
        throw new Error('Uploaded file exceeds the 4.5 MB serverless limit. Keep PDF or image uploads under 3 MB.');
      }
      throw new Error(
        (data as { error?: string }).error || `AI request failed (${res.status}). Please try again.`
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('The AI request timed out. Please check your connection and try again.');
    }
    if (err instanceof TypeError && err.message.toLowerCase().includes('fetch')) {
      throw new Error('Network error reaching Resumify AI server. Check your internet connection.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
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
  careerPreference?: string;
  experienceLevel?: string;
  targetRole?: string;
  suggestedVersionType?: ResumeVersionType;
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

export interface LinkedInVerificationInfo {
  isValidFormat: boolean;
  canonicalUrl: string;
  slug: string;
  reachabilityStatus: 'verified_public' | 'partial_public' | 'auth_gated' | 'verified_from_export';
  httpStatus: number | null;
  statusSummary: string;
  sources: Array<{ url: string; title?: string }>;
  filledSections: string[];
  missingSections: string[];
  counts: {
    experience: number;
    internships: number;
    education: number;
    projects: number;
    certifications: number;
    skills: number;
    achievements: number;
  };
}

export interface LinkedInVerificationResponse {
  profile: ParsedProfilePayload;
  verification: LinkedInVerificationInfo;
}

export async function verifyAndAnalyzeLinkedInWithAI(params: {
  linkedinUrl: string;
  rawText?: string;
  fileBase64?: string;
  mimeType?: string;
  candidateNameHint?: string;
}): Promise<LinkedInVerificationResponse> {
  return postAi<LinkedInVerificationResponse>('/api/ai/verify-linkedin', params);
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

export interface DetailedJobMatchResult {
  matchScore: number;
  explanation: string;
  matchingSkills: string[];
  missingSkills: string[];
  matchedProjects: string[];
  matchedExperience: string[];
  recommendations: string[];
  tailoredSummary: string;
  tailoredHeadline: string;
}

export async function analyzeDetailedJobMatchWithAI(params: {
  resumeContent: ResumeContent;
  jobDescription: string;
  jobTitle?: string;
  companyName?: string;
}): Promise<DetailedJobMatchResult> {
  const res = await postAi<{ match: DetailedJobMatchResult }>(
    '/api/ai/job-match-detailed',
    params
  );
  return res.match;
}

export interface AutoApplyPacketResult {
  selectedResumeId: string;
  selectionReason: string;
  coverLetterTitle: string;
  coverLetterContent: string;
  qaAnswers: Array<{
    question: string;
    answer: string;
    requiresUserConfirmation: boolean;
  }>;
  autofillNotes: string;
}

export async function prepareAutoApplyPacketWithAI(params: {
  resumes: Array<{
    resume_id: string;
    resume_title: string;
    resume_version_type: ResumeVersionType;
    ats_score: number;
    resume_content: ResumeContent;
  }>;
  job: {
    title: string;
    company_name: string;
    location?: string;
    work_mode?: string;
    description: string;
  };
  targetResumeId?: string;
}): Promise<AutoApplyPacketResult> {
  const res = await postAi<{ packet: AutoApplyPacketResult }>(
    '/api/ai/auto-apply-packet',
    params
  );
  return res.packet;
}

export interface InterviewPrepResult {
  technicalQuestions: Array<{
    question: string;
    focusArea: string;
    starOutline: string;
  }>;
  behavioralQuestions: Array<{
    question: string;
    starOutline: string;
  }>;
  questionsToAsk: string[];
  prepChecklist: string[];
}

export async function generateInterviewPrepWithAI(params: {
  resumeContent: ResumeContent;
  jobTitle: string;
  companyName?: string;
  jobDescription?: string;
  roundName?: string;
}): Promise<InterviewPrepResult> {
  const res = await postAi<{ prep: InterviewPrepResult }>(
    '/api/ai/interview-prep',
    params
  );
  return res.prep;
}

export interface CareerAssistantResult {
  reply: string;
  recommendedSkillsToLearn: string[];
  suggestedCareerPaths: string[];
  resumeImprovements: string[];
  followUpEmailSubject: string;
  followUpEmailBody: string;
}

export async function askCareerAssistantWithAI(params: {
  message: string;
  mode?: 'chat' | 'follow-up-email' | 'skills-roadmap' | 'career-paths';
  careerProfile?: Record<string, unknown> | null;
  resumeContent?: ResumeContent | null;
  applicationsSummary?: Array<{
    company_name: string;
    job_title: string;
    status: string;
    applied_date: string;
  }>;
  targetJob?: Record<string, unknown> | null;
}): Promise<CareerAssistantResult> {
  const res = await postAi<{ response: CareerAssistantResult }>(
    '/api/ai/career-assistant',
    params
  );
  return res.response;
}


