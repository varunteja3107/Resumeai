import type {
  CareerProfileData,
  EmploymentType,
  JobExperienceLevel,
  JobListing,
  JobPreferencesDocument,
  ResumeContent,
  WorkMode,
} from '../types/resume';

export interface JobIntegrationStatus {
  id: string;
  name: string;
  status: 'active' | 'not_configured' | 'unavailable';
  description: string;
}

export interface RecommendedJobListing extends JobListing {
  recommendationScore: number;
  matchReasons: string[];
}

export interface JobSearchParams {
  q?: string;
  location?: string;
  workMode?: WorkMode | 'all';
  employmentType?: EmploymentType | 'all';
  experienceLevel?: JobExperienceLevel | 'all';
  minSalary?: number;
  limit?: number;
}

export async function fetchIntegrationsStatus(): Promise<JobIntegrationStatus[]> {
  const res = await fetch('/api/jobs/integrations');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Could not check job feed integrations.');
  }
  return Array.isArray((data as { integrations?: JobIntegrationStatus[] }).integrations)
    ? (data as { integrations: JobIntegrationStatus[] }).integrations
    : [];
}

export async function searchLiveJobs(params: JobSearchParams): Promise<{
  jobs: JobListing[];
  total: number;
  sources: string[];
}> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.location?.trim()) qs.set('location', params.location.trim());
  if (params.workMode && params.workMode !== 'all') qs.set('workMode', params.workMode);
  if (params.employmentType && params.employmentType !== 'all') qs.set('employmentType', params.employmentType);
  if (params.experienceLevel && params.experienceLevel !== 'all') qs.set('experienceLevel', params.experienceLevel);
  if (params.minSalary && params.minSalary > 0) qs.set('minSalary', String(params.minSalary));
  if (params.limit) qs.set('limit', String(params.limit));

  const res = await fetch(`/api/jobs/search?${qs.toString()}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Failed to search live job feeds.');
  }
  return data as { jobs: JobListing[]; total: number; sources: string[] };
}

export async function fetchRecommendedJobs(params: {
  careerProfile: CareerProfileData | null;
  resumeContent: ResumeContent | null;
  preferences: JobPreferencesDocument | null;
}): Promise<{ recommendations: RecommendedJobListing[]; sources: string[] }> {
  const res = await fetch('/api/jobs/recommend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || 'Failed to compute job recommendations.');
  }
  return data as { recommendations: RecommendedJobListing[]; sources: string[] };
}
