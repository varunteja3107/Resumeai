import type {
  EmploymentType,
  JobExperienceLevel,
  JobListing,
  WorkMode,
} from './src/types/resume.ts';

export interface JobIntegrationStatus {
  id: string;
  name: string;
  status: 'active' | 'not_configured' | 'unavailable';
  description: string;
}

export interface JobSearchFilters {
  q?: string;
  location?: string;
  workMode?: WorkMode | 'all';
  employmentType?: EmploymentType | 'all';
  experienceLevel?: JobExperienceLevel | 'all';
  minSalary?: number;
  limit?: number;
}

export interface RecommendedJobListing extends JobListing {
  recommendationScore: number;
  matchReasons: string[];
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\.\d+\.\d+\.\d+$/.test(lower)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(lower)) return true;
  if (/^169\.254\.\d+\.\d+$/.test(lower)) return true;
  return false;
}

export function sanitizePublicUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (isPrivateOrLocalHostname(parsed.hostname)) return '';
    return parsed.toString().slice(0, 1000);
  } catch {
    return '';
  }
}

export function stripHtmlToText(input: unknown): string {
  if (typeof input !== 'string') return '';
  const withBreaks = input
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ');
  const stripped = withBreaks.replace(/<[^>]+>/g, ' ');
  const decoded = stripped
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    });

  return decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 18000);
}

function extractRequirementsFromText(text: string): string[] {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
    .filter((l) => l.length >= 16 && l.length <= 240);

  const reqLines = lines.filter((l) =>
    /(experience|degree|bachelor|master|proficient|knowledge|familiar|years|skills|ability|build|design|python|react|typescript|sql|aws|security|cloud|data)/i.test(
      l
    )
  );
  const chosen = (reqLines.length >= 3 ? reqLines : lines).slice(0, 10);
  return chosen;
}

function makeStableJobId(sourcePrefix: string, rawKey: string): string {
  const clean = `${sourcePrefix}_${rawKey}`
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 110);
  return clean || `${sourcePrefix}_${Date.now()}`;
}

function inferEmploymentType(rawType: string, title: string): EmploymentType {
  const combined = `${rawType} ${title}`.toLowerCase();
  if (combined.includes('intern')) return 'internship';
  if (combined.includes('part-time') || combined.includes('part_time') || combined.includes('part time')) {
    return 'part-time';
  }
  if (combined.includes('contract') || combined.includes('freelance') || combined.includes('temporary')) {
    return 'contract';
  }
  if (combined.includes('full-time') || combined.includes('full_time') || combined.includes('full time') || combined.includes('permanent')) {
    return 'full-time';
  }
  return 'full-time';
}

function inferExperienceLevel(title: string, description: string, seniorityTags: string[] = []): JobExperienceLevel {
  const combined = `${title} ${seniorityTags.join(' ')} ${description.slice(0, 900)}`.toLowerCase();
  if (/\b(intern|internship|trainee|apprentice|fresher|new grad|graduate program)\b/.test(combined)) {
    return 'fresher';
  }
  if (/\b(junior|entry[- ]level|associate|jr\.?|0-2 years|1\+ years)\b/.test(combined)) {
    return 'entry';
  }
  if (/\b(principal|staff|director|vp|head of|lead|architect)\b/.test(title.toLowerCase())) {
    return 'lead';
  }
  if (/\b(senior|sr\.?|5\+ years|6\+ years|7\+ years)\b/.test(combined)) {
    return 'senior';
  }
  if (/\b(mid[- ]level|intermediate|2-4 years|3\+ years)\b/.test(combined)) {
    return 'mid';
  }
  return 'any';
}

function inferWorkMode(isRemoteFlag: boolean | undefined, location: string, text: string): WorkMode {
  const combined = `${location} ${text.slice(0, 800)}`.toLowerCase();
  if (combined.includes('hybrid')) return 'hybrid';
  if (isRemoteFlag === true || /\b(remote|anywhere|worldwide|distributed|work from home)\b/.test(combined)) {
    return 'remote';
  }
  if (isRemoteFlag === false || /\b(on-site|onsite|in-office|in person)\b/.test(combined)) {
    return 'on-site';
  }
  return location ? 'on-site' : 'unknown';
}

function parseSalaryNumbers(text: string): { min: number | null; max: number | null; currency: string } {
  if (!text) return { min: null, max: null, currency: 'USD' };
  const currency = text.includes('€') || /EUR/i.test(text)
    ? 'EUR'
    : text.includes('£') || /GBP/i.test(text)
      ? 'GBP'
      : text.includes('₹') || /INR/i.test(text)
        ? 'INR'
        : 'USD';

  const matches = [...text.matchAll(/(\d{2,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kK])/g)].map((m) => {
    const raw = m[1].replace(/,/g, '').trim().toLowerCase();
    return raw.endsWith('k') ? Math.round(parseFloat(raw) * 1000) : Math.round(parseFloat(raw));
  });
  const valid = matches.filter((n) => Number.isFinite(n) && n >= 5000 && n <= 1000000);
  if (valid.length === 0) return { min: null, max: null, currency };
  if (valid.length === 1) return { min: valid[0], max: valid[0], currency };
  return { min: Math.min(valid[0], valid[1]), max: Math.max(valid[0], valid[1]), currency };
}

function extractSkillTags(title: string, description: string, rawTags: string[] = []): string[] {
  const known = [
    'React', 'TypeScript', 'JavaScript', 'Node.js', 'Python', 'Java', 'Go', 'Rust', 'C++',
    'SQL', 'PostgreSQL', 'MongoDB', 'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes',
    'Machine Learning', 'AI', 'PyTorch', 'TensorFlow', 'Cybersecurity', 'Next.js',
    'GraphQL', 'REST API', 'Tailwind CSS', 'Data Analysis', 'Pandas', 'Linux', 'Git',
  ];
  const set = new Set<string>();
  for (const tag of rawTags) {
    const clean = String(tag || '').trim();
    if (clean && clean.length <= 32) set.add(clean);
  }
  const haystack = `${title}\n${description.slice(0, 2500)}`.toLowerCase();
  for (const skill of known) {
    if (haystack.includes(skill.toLowerCase())) set.add(skill);
  }
  return Array.from(set).slice(0, 14);
}

export function getJobIntegrationsStatus(): JobIntegrationStatus[] {
  const hasAdzuna = Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
  return [
    {
      id: 'remotive',
      name: 'Remotive API',
      status: 'active',
      description: 'Authorized public JSON API for global remote software, product, AI, and design roles.',
    },
    {
      id: 'arbeitnow',
      name: 'Arbeitnow Job Board API',
      status: 'active',
      description: 'Authorized public JSON API covering remote, hybrid, and on-site engineering & tech positions.',
    },
    {
      id: 'himalayas',
      name: 'Himalayas API',
      status: 'active',
      description: 'Authorized public JSON API with structured salary bands, seniority levels, and apply links.',
    },
    {
      id: 'jobicy',
      name: 'Jobicy API',
      status: 'active',
      description: 'Authorized public JSON API for remote engineering, cybersecurity, and data roles.',
    },
    {
      id: 'adzuna',
      name: 'Adzuna Jobs API',
      status: hasAdzuna ? 'active' : 'not_configured',
      description: hasAdzuna
        ? 'Active optional partner API configured via ADZUNA_APP_ID and ADZUNA_APP_KEY.'
        : 'Optional partner feed (not required — free public feeds above are active). Add ADZUNA_APP_ID and ADZUNA_APP_KEY only if you want extra coverage.',
    },
    {
      id: 'partner-restricted',
      name: 'LinkedIn & Indeed Feeds',
      status: 'unavailable',
      description: 'Unauthorized scraping is disabled. You can import specific postings via URL/text or open external application pages directly.',
    },
  ];
}

async function fetchRemotiveJobs(query: string): Promise<JobListing[]> {
  const url = `https://remotive.com/api/remote-jobs?limit=35${query ? `&search=${encodeURIComponent(query)}` : ''}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Remotive HTTP ${resp.status}`);
  const data = (await resp.json()) as { jobs?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.jobs) ? data.jobs : [];
  return rows.map((row): JobListing => {
    const title = String(row.title || 'Untitled Role').trim();
    const company = String(row.company_name || 'Company').trim();
    const desc = stripHtmlToText(row.description);
    const salaryText = String(row.salary || '').trim();
    const salaryParsed = parseSalaryNumbers(salaryText);
    const rawTags = Array.isArray(row.tags) ? row.tags.map(String) : [];
    const location = String(row.candidate_required_location || 'Remote').trim();
    return {
      job_id: makeStableJobId('remotive', String(row.id || `${company}_${title}`)),
      title: title.slice(0, 200),
      company_name: company.slice(0, 160),
      company_logo: sanitizePublicUrl(row.company_logo),
      location: location.slice(0, 160),
      work_mode: 'remote',
      employment_type: inferEmploymentType(String(row.job_type || ''), title),
      experience_level: inferExperienceLevel(title, desc),
      salary_min: salaryParsed.min,
      salary_max: salaryParsed.max,
      salary_currency: salaryParsed.currency,
      salary_text: salaryText.slice(0, 120),
      skills: extractSkillTags(title, desc, rawTags),
      description: desc,
      requirements: extractRequirementsFromText(desc),
      apply_url: sanitizePublicUrl(row.url),
      source: 'Remotive',
      posted_at: String(row.publication_date || ''),
      is_remote: true,
    };
  }).filter((j) => Boolean(j.apply_url));
}

async function fetchArbeitnowJobs(): Promise<JobListing[]> {
  const url = 'https://www.arbeitnow.com/api/job-board-api';
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Arbeitnow HTTP ${resp.status}`);
  const data = (await resp.json()) as { data?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.data) ? data.data : [];
  return rows.slice(0, 45).map((row): JobListing => {
    const title = String(row.title || 'Untitled Role').trim();
    const company = String(row.company_name || 'Company').trim();
    const desc = stripHtmlToText(row.description);
    const rawTypes = Array.isArray(row.job_types) ? row.job_types.map(String).join(' ') : '';
    const rawTags = Array.isArray(row.tags) ? row.tags.map(String) : [];
    const location = String(row.location || (row.remote ? 'Remote' : 'Europe')).trim();
    const isRemote = Boolean(row.remote);
    const workMode = inferWorkMode(isRemote, location, desc);
    return {
      job_id: makeStableJobId('arbeitnow', String(row.slug || `${company}_${title}`)),
      title: title.slice(0, 200),
      company_name: company.slice(0, 160),
      company_logo: '',
      location: location.slice(0, 160),
      work_mode: workMode,
      employment_type: inferEmploymentType(rawTypes, title),
      experience_level: inferExperienceLevel(title, desc, rawTags),
      salary_min: null,
      salary_max: null,
      salary_currency: 'EUR',
      salary_text: '',
      skills: extractSkillTags(title, desc, rawTags),
      description: desc,
      requirements: extractRequirementsFromText(desc),
      apply_url: sanitizePublicUrl(row.url),
      source: 'Arbeitnow',
      posted_at: typeof row.created_at === 'number'
        ? new Date(row.created_at * 1000).toISOString()
        : String(row.created_at || ''),
      is_remote: workMode === 'remote',
    };
  }).filter((j) => Boolean(j.apply_url));
}

async function fetchHimalayasJobs(): Promise<JobListing[]> {
  const url = 'https://himalayas.app/jobs/api?limit=35';
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Himalayas HTTP ${resp.status}`);
  const data = (await resp.json()) as { jobs?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.jobs) ? data.jobs : [];
  return rows.map((row): JobListing => {
    const title = String(row.title || 'Untitled Role').trim();
    const company = String(row.companyName || 'Company').trim();
    const desc = stripHtmlToText(row.description);
    const minSal = typeof row.minSalary === 'number' && row.minSalary > 0 ? row.minSalary : null;
    const maxSal = typeof row.maxSalary === 'number' && row.maxSalary > 0 ? row.maxSalary : null;
    const curr = String(row.currency || 'USD').slice(0, 8);
    const salaryText =
      minSal && maxSal
        ? `${curr} ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
        : minSal
          ? `${curr} ${minSal.toLocaleString()}+`
          : '';
    const locs = Array.isArray(row.locationRestrictions) && row.locationRestrictions.length > 0
      ? row.locationRestrictions.map(String).join(', ')
      : 'Remote Worldwide';
    const seniority = Array.isArray(row.seniority) ? row.seniority.map(String) : [];
    const categories = Array.isArray(row.categories) ? row.categories.map(String) : [];
    return {
      job_id: makeStableJobId('himalayas', String(row.guid || `${company}_${title}`)),
      title: title.slice(0, 200),
      company_name: company.slice(0, 160),
      company_logo: sanitizePublicUrl(row.companyLogo),
      location: locs.slice(0, 160),
      work_mode: 'remote',
      employment_type: inferEmploymentType(String(row.employmentType || ''), title),
      experience_level: inferExperienceLevel(title, desc, seniority),
      salary_min: minSal,
      salary_max: maxSal,
      salary_currency: curr,
      salary_text: salaryText.slice(0, 120),
      skills: extractSkillTags(title, desc, categories),
      description: desc,
      requirements: extractRequirementsFromText(desc),
      apply_url: sanitizePublicUrl(row.applicationLink || row.guid),
      source: 'Himalayas',
      posted_at: typeof row.pubDate === 'number'
        ? new Date(row.pubDate * 1000).toISOString()
        : String(row.pubDate || ''),
      is_remote: true,
    };
  }).filter((j) => Boolean(j.apply_url));
}

async function fetchJobicyJobs(query: string): Promise<JobListing[]> {
  const firstToken = query.trim().split(/\s+/)[0] || '';
  const url = `https://jobicy.com/api/v2/remote-jobs?count=35${
    firstToken && /^[a-z0-9-]+$/i.test(firstToken) ? `&tag=${encodeURIComponent(firstToken)}` : ''
  }`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Jobicy HTTP ${resp.status}`);
  const data = (await resp.json()) as { jobs?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.jobs) ? data.jobs : [];
  return rows.map((row): JobListing => {
    const title = String(row.jobTitle || 'Untitled Role').trim();
    const company = String(row.companyName || 'Company').trim();
    const desc = stripHtmlToText(row.jobDescription || row.jobExcerpt);
    const minSal = typeof row.salaryMin === 'number' && row.salaryMin > 0 ? row.salaryMin : null;
    const maxSal = typeof row.salaryMax === 'number' && row.salaryMax > 0 ? row.salaryMax : null;
    const curr = String(row.salaryCurrency || 'USD').slice(0, 8);
    const salaryText =
      minSal && maxSal
        ? `${curr} ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}`
        : minSal
          ? `${curr} ${minSal.toLocaleString()}+`
          : '';
    const jobType = Array.isArray(row.jobType) ? row.jobType.map(String).join(' ') : String(row.jobType || '');
    const industry = Array.isArray(row.jobIndustry) ? row.jobIndustry.map(String) : [];
    const level = String(row.jobLevel || '');
    return {
      job_id: makeStableJobId('jobicy', String(row.id || `${company}_${title}`)),
      title: title.slice(0, 200),
      company_name: company.slice(0, 160),
      company_logo: sanitizePublicUrl(row.companyLogo),
      location: String(row.jobGeo || 'Remote').slice(0, 160),
      work_mode: 'remote',
      employment_type: inferEmploymentType(jobType, title),
      experience_level: inferExperienceLevel(title, desc, level ? [level] : []),
      salary_min: minSal,
      salary_max: maxSal,
      salary_currency: curr,
      salary_text: salaryText.slice(0, 120),
      skills: extractSkillTags(title, desc, industry),
      description: desc,
      requirements: extractRequirementsFromText(desc),
      apply_url: sanitizePublicUrl(row.url),
      source: 'Jobicy',
      posted_at: String(row.pubDate || ''),
      is_remote: true,
    };
  }).filter((j) => Boolean(j.apply_url));
}

async function fetchAdzunaJobs(query: string, location: string): Promise<JobListing[]> {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) return [];
  const params = new URLSearchParams({
    app_id: appId,
    app_key: appKey,
    results_per_page: '25',
    what: query || 'software developer',
  });
  if (location) params.set('where', location);
  const url = `https://api.adzuna.com/v1/api/jobs/us/search/1?${params.toString()}`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) throw new Error(`Adzuna HTTP ${resp.status}`);
  const data = (await resp.json()) as { results?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.results) ? data.results : [];
  return rows.map((row): JobListing => {
    const title = String(row.title || 'Untitled Role').trim();
    const companyObj = (row.company as Record<string, unknown>) || {};
    const locationObj = (row.location as Record<string, unknown>) || {};
    const company = String(companyObj.display_name || 'Company').trim();
    const loc = String(locationObj.display_name || 'United States').trim();
    const desc = stripHtmlToText(row.description);
    const minSal = typeof row.salary_min === 'number' ? Math.round(row.salary_min) : null;
    const maxSal = typeof row.salary_max === 'number' ? Math.round(row.salary_max) : null;
    const salaryText = minSal && maxSal ? `USD ${minSal.toLocaleString()} - ${maxSal.toLocaleString()}` : '';
    const workMode = inferWorkMode(undefined, loc, `${title} ${desc}`);
    return {
      job_id: makeStableJobId('adzuna', String(row.id || `${company}_${title}`)),
      title: title.slice(0, 200),
      company_name: company.slice(0, 160),
      company_logo: '',
      location: loc.slice(0, 160),
      work_mode: workMode,
      employment_type: inferEmploymentType(String(row.contract_time || row.contract_type || ''), title),
      experience_level: inferExperienceLevel(title, desc),
      salary_min: minSal,
      salary_max: maxSal,
      salary_currency: 'USD',
      salary_text: salaryText.slice(0, 120),
      skills: extractSkillTags(title, desc),
      description: desc,
      requirements: extractRequirementsFromText(desc),
      apply_url: sanitizePublicUrl(row.redirect_url),
      source: 'Adzuna',
      posted_at: String(row.created || ''),
      is_remote: workMode === 'remote',
    };
  }).filter((j) => Boolean(j.apply_url));
}

const feedCache = new Map<string, { ts: number; jobs: JobListing[]; activeSources: string[] }>();

async function fetchUnfilteredFeedPool(query: string, location: string): Promise<{ jobs: JobListing[]; activeSources: string[] }> {
  const cacheKey = `${query.trim().toLowerCase()}|${location.trim().toLowerCase()}`;
  const cached = feedCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 120_000) {
    return { jobs: cached.jobs, activeSources: cached.activeSources };
  }

  const tasks: Array<{ name: string; promise: Promise<JobListing[]> }> = [
    { name: 'Remotive', promise: fetchRemotiveJobs(query) },
    { name: 'Arbeitnow', promise: fetchArbeitnowJobs() },
    { name: 'Himalayas', promise: fetchHimalayasJobs() },
    { name: 'Jobicy', promise: fetchJobicyJobs(query) },
  ];
  if (process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY) {
    tasks.push({ name: 'Adzuna', promise: fetchAdzunaJobs(query, location) });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const combined: JobListing[] = [];
  const activeSources: string[] = [];

  settled.forEach((result, idx) => {
    if (result.status === 'fulfilled' && result.value.length > 0) {
      activeSources.push(tasks[idx].name);
      combined.push(...result.value);
    }
  });

  // Deduplicate by normalized company + title
  const seen = new Set<string>();
  const deduped: JobListing[] = [];
  for (const job of combined) {
    const key = `${job.company_name.toLowerCase()}::${job.title.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(job);
    }
  }

  if (feedCache.size > 40) {
    const firstKey = feedCache.keys().next().value;
    if (firstKey) feedCache.delete(firstKey);
  }
  feedCache.set(cacheKey, { ts: Date.now(), jobs: deduped, activeSources });
  return { jobs: deduped, activeSources };
}

export async function searchLiveJobs(filters: JobSearchFilters): Promise<{
  jobs: JobListing[];
  total: number;
  sources: string[];
}> {
  const q = (filters.q || '').trim();
  const location = (filters.location || '').trim();
  const { jobs: pool, activeSources } = await fetchUnfilteredFeedPool(q, location);

  const tokens = q.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  const locLower = location.toLowerCase();

  const filtered = pool.filter((job) => {
    if (tokens.length > 0) {
      const hay = `${job.title} ${job.company_name} ${job.skills.join(' ')} ${job.description.slice(0, 1500)}`.toLowerCase();
      const matchesAll = tokens.every((tok) => hay.includes(tok));
      if (!matchesAll) return false;
    }

    if (locLower) {
      const jobLoc = `${job.location} ${job.work_mode}`.toLowerCase();
      if (!jobLoc.includes(locLower)) return false;
    }

    if (filters.workMode && filters.workMode !== 'all') {
      if (job.work_mode !== filters.workMode) return false;
    }

    if (filters.employmentType && filters.employmentType !== 'all') {
      if (job.employment_type !== filters.employmentType) return false;
    }

    if (filters.experienceLevel && filters.experienceLevel !== 'all') {
      if (filters.experienceLevel === 'fresher') {
        const fresherMatch =
          job.experience_level === 'fresher' ||
          job.experience_level === 'entry' ||
          job.employment_type === 'internship';
        if (!fresherMatch) return false;
      } else if (job.experience_level !== filters.experienceLevel && job.experience_level !== 'any') {
        return false;
      }
    }

    if (filters.minSalary && filters.minSalary > 0) {
      const topSalary = job.salary_max ?? job.salary_min;
      if (topSalary === null || topSalary < filters.minSalary) return false;
    }

    return true;
  });

  const maxLimit = Math.min(80, Math.max(1, filters.limit || 45));
  return {
    jobs: filtered.slice(0, maxLimit),
    total: filtered.length,
    sources: activeSources,
  };
}

export async function recommendJobsForCandidate(params: {
  skills: string[];
  targetRole: string;
  careerPreference: string;
  experienceLevel: string;
  educationFields: string[];
  certifications: string[];
  projectTechnologies: string[];
  preferredRoles: string[];
  preferredLocations: string[];
  workModes: WorkMode[];
  employmentTypes: EmploymentType[];
  isFresher: boolean;
}): Promise<{ recommendations: RecommendedJobListing[]; sources: string[] }> {
  const seedRole =
    params.preferredRoles[0] ||
    params.targetRole ||
    params.careerPreference ||
    '';

  const { jobs: pool, activeSources } = await fetchUnfilteredFeedPool('', '');

  const candidateSkillTokens = Array.from(
    new Set(
      [
        ...params.skills,
        ...params.certifications,
        ...params.projectTechnologies.flatMap((t) => t.split(/[,/|]/)),
      ]
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 2)
    )
  );

  const roleTokens = Array.from(
    new Set(
      [seedRole, params.targetRole, params.careerPreference, ...params.preferredRoles, ...params.educationFields]
        .join(' ')
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !['and', 'the', 'for', 'with', 'engineer'].includes(t))
    )
  );

  const scored: RecommendedJobListing[] = pool.map((job) => {
    let score = 42;
    const reasons: string[] = [];
    const jobText = `${job.title} ${job.skills.join(' ')} ${job.description.slice(0, 1800)}`.toLowerCase();

    const matchedSkills: string[] = [];
    for (const sk of candidateSkillTokens) {
      if (jobText.includes(sk) && matchedSkills.length < 6) {
        matchedSkills.push(sk);
      }
    }
    if (matchedSkills.length > 0) {
      score += Math.min(30, matchedSkills.length * 7);
      reasons.push(`Matches ${matchedSkills.length} profile skill${matchedSkills.length > 1 ? 's' : ''}`);
    }

    const titleLower = job.title.toLowerCase();
    const matchedRoles = roleTokens.filter((rt) => titleLower.includes(rt));
    if (matchedRoles.length > 0) {
      score += Math.min(18, matchedRoles.length * 9);
      reasons.push(`Aligned with target role (${matchedRoles.slice(0, 2).join(', ')})`);
    }

    if (params.isFresher) {
      if (
        job.employment_type === 'internship' ||
        job.experience_level === 'fresher' ||
        job.experience_level === 'entry'
      ) {
        score += 18;
        reasons.push('Entry-level / internship friendly');
      } else if (job.experience_level === 'senior' || job.experience_level === 'lead') {
        score -= 18;
      }
    } else if (params.experienceLevel.toLowerCase().includes('senior') && job.experience_level === 'senior') {
      score += 10;
      reasons.push('Matches senior experience level');
    }

    if (params.preferredLocations.length > 0) {
      const locMatches = params.preferredLocations.some((pl) =>
        `${job.location} ${job.work_mode}`.toLowerCase().includes(pl.toLowerCase())
      );
      if (locMatches) {
        score += 8;
        reasons.push('Matches preferred location');
      }
    }

    if (params.workModes.length > 0 && params.workModes.includes(job.work_mode)) {
      score += 6;
      reasons.push(`Matches ${job.work_mode} preference`);
    }

    if (params.employmentTypes.length > 0 && params.employmentTypes.includes(job.employment_type)) {
      score += 5;
    }

    return {
      ...job,
      recommendationScore: Math.max(15, Math.min(99, Math.round(score))),
      matchReasons: reasons.length > 0 ? reasons.slice(0, 3) : ['Live verified listing in your domain'],
    };
  });

  scored.sort((a, b) => b.recommendationScore - a.recommendationScore);
  return {
    recommendations: scored.slice(0, 18),
    sources: activeSources,
  };
}
