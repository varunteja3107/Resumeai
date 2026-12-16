import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Filter,
  Globe,
  Info,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import {
  analyzeDetailedJobMatchWithAI,
  type DetailedJobMatchResult,
} from '../lib/aiClient';
import {
  fetchIntegrationsStatus,
  searchLiveJobs,
  type JobIntegrationStatus,
} from '../lib/jobsClient';
import { getReadableError, sanitizeHttpUrl } from '../lib/safeUtils';
import type {
  EmploymentType,
  JobApplicationDocument,
  JobExperienceLevel,
  JobListing,
  JobMatchDocument,
  ResumeDocument,
  SavedJobDocument,
  WorkMode,
} from '../types/resume';

interface JobDiscoveryViewProps {
  resumes: ResumeDocument[];
  savedJobs: SavedJobDocument[];
  applications: JobApplicationDocument[];
  jobMatches: JobMatchDocument[];
  onToggleSaveJob: (job: JobListing, savedEntry?: SavedJobDocument) => Promise<void>;
  onImportCustomJob: (job: JobListing) => Promise<void>;
  onSaveDetailedMatch: (params: {
    resume_id: string;
    job_id?: string;
    job_title: string;
    company_name: string;
    job_description: string;
    match_score: number;
    matching_skills: string[];
    missing_keywords: string[];
    recommendations: string[];
    explanation: string;
    matched_projects: string[];
    matched_experience: string[];
  }) => Promise<void>;
  onOpenAutoApply: (job: JobListing) => void;
  onSaveToTracker: (job: JobListing) => Promise<void>;
  onStartOnboarding: () => void;
}

export const JobDiscoveryView: React.FC<JobDiscoveryViewProps> = ({
  resumes,
  savedJobs,
  applications,
  jobMatches,
  onToggleSaveJob,
  onImportCustomJob,
  onSaveDetailedMatch,
  onOpenAutoApply,
  onSaveToTracker,
  onStartOnboarding,
}) => {
  const [subTab, setSubTab] = useState<'discover' | 'saved'>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [workMode, setWorkMode] = useState<WorkMode | 'all'>('all');
  const [employmentType, setEmploymentType] = useState<EmploymentType | 'all'>('all');
  const [experienceLevel, setExperienceLevel] = useState<JobExperienceLevel | 'all'>('all');
  const [minSalary, setMinSalary] = useState<number>(0);

  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [sourcesUsed, setSourcesUsed] = useState<string[]>([]);
  const [integrations, setIntegrations] = useState<JobIntegrationStatus[]>([]);
  const [showIntegrations, setShowIntegrations] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [selectedJob, setSelectedJob] = useState<JobListing | null>(null);
  const [selectedResumeId, setSelectedResumeId] = useState<string>(resumes[0]?.resume_id || '');
  const [matchBusy, setMatchBusy] = useState(false);
  const [liveMatchResult, setLiveMatchResult] = useState<DetailedJobMatchResult | null>(null);
  const [saveBusyId, setSaveBusyId] = useState('');
  const [trackerBusyId, setTrackerBusyId] = useState('');

  // Custom Import Modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importCompany, setImportCompany] = useState('');
  const [importLocation, setImportLocation] = useState('Remote');
  const [importMode, setImportMode] = useState<WorkMode>('remote');
  const [importType, setImportType] = useState<EmploymentType>('full-time');
  const [importExp, setImportExp] = useState<JobExperienceLevel>('entry');
  const [importSalary, setImportSalary] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importDesc, setImportDesc] = useState('');
  const [importBusy, setImportBusy] = useState(false);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  const loadJobs = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [searchRes, intRes] = await Promise.all([
        searchLiveJobs({
          q: searchQuery,
          location: locationFilter,
          workMode,
          employmentType,
          experienceLevel,
          minSalary,
          limit: 45,
        }),
        integrations.length === 0 ? fetchIntegrationsStatus() : Promise.resolve(integrations),
      ]);
      setJobs(searchRes.jobs);
      setSourcesUsed(searchRes.sources);
      if (integrations.length === 0) setIntegrations(intRes);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Unable to load live jobs right now.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workMode, employmentType, experienceLevel, minSalary]);

  useEffect(() => {
    if (!selectedResumeId && resumes[0]?.resume_id) {
      setSelectedResumeId(resumes[0].resume_id);
    }
  }, [resumes, selectedResumeId]);

  const savedByKey = useMemo(() => {
    const map = new Map<string, SavedJobDocument>();
    for (const s of savedJobs) {
      map.set(s.job_id, s);
      map.set(`${s.company_name.toLowerCase()}::${s.job_title.toLowerCase()}`, s);
    }
    return map;
  }, [savedJobs]);

  const appliedByKey = useMemo(() => {
    const set = new Set<string>();
    for (const a of applications) {
      if (a.job_id) set.add(a.job_id);
      set.add(`${a.company_name.toLowerCase()}::${a.job_title.toLowerCase()}`);
    }
    return set;
  }, [applications]);

  const matchByKey = useMemo(() => {
    const map = new Map<string, JobMatchDocument>();
    for (const m of jobMatches) {
      if (m.job_id) map.set(m.job_id, m);
      map.set(`${m.company_name.toLowerCase()}::${m.job_title.toLowerCase()}`, m);
    }
    return map;
  }, [jobMatches]);

  const findSavedEntry = (job: JobListing) =>
    savedByKey.get(job.job_id) ||
    savedByKey.get(`${job.company_name.toLowerCase()}::${job.title.toLowerCase()}`);

  const findMatchEntry = (job: JobListing) =>
    matchByKey.get(job.job_id) ||
    matchByKey.get(`${job.company_name.toLowerCase()}::${job.title.toLowerCase()}`);

  const isJobApplied = (job: JobListing) =>
    appliedByKey.has(job.job_id) ||
    appliedByKey.has(`${job.company_name.toLowerCase()}::${job.title.toLowerCase()}`);

  const displayedJobs: JobListing[] =
    subTab === 'saved' ? savedJobs.map((s) => s.job_snapshot) : jobs;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubTab('discover');
    void loadJobs();
  };

  const handleAnalyzeSelectedJob = async () => {
    if (!selectedJob) return;
    const resume = resumes.find((r) => r.resume_id === selectedResumeId) || resumes[0];
    if (!resume) {
      setErrorMsg('Please create a resume first to calculate job compatibility.');
      return;
    }
    setMatchBusy(true);
    setErrorMsg('');
    try {
      const result = await analyzeDetailedJobMatchWithAI({
        resumeContent: resume.resume_content,
        jobDescription: selectedJob.description || selectedJob.title,
        jobTitle: selectedJob.title,
        companyName: selectedJob.company_name,
      });
      setLiveMatchResult(result);
      await onSaveDetailedMatch({
        resume_id: resume.resume_id,
        job_id: selectedJob.job_id,
        job_title: selectedJob.title,
        company_name: selectedJob.company_name,
        job_description: selectedJob.description || selectedJob.title,
        match_score: result.matchScore,
        matching_skills: result.matchingSkills,
        missing_keywords: result.missingSkills,
        recommendations: result.recommendations,
        explanation: result.explanation,
        matched_projects: result.matchedProjects,
        matched_experience: result.matchedExperience,
      });
      showToast(`Compatibility score ${Math.round(result.matchScore)}% saved.`);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to analyze job compatibility.'));
    } finally {
      setMatchBusy(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importTitle.trim() || !importCompany.trim() || !importDesc.trim()) {
      setErrorMsg('Please enter job title, company name, and description.');
      return;
    }
    const cleanUrl = sanitizeHttpUrl(importUrl);
    if (importUrl.trim() && !cleanUrl) {
      setErrorMsg('Please enter a valid http:// or https:// application URL.');
      return;
    }
    setImportBusy(true);
    setErrorMsg('');
    try {
      const newJob: JobListing = {
        job_id: `manual_${Date.now()}`,
        title: importTitle.trim().slice(0, 200),
        company_name: importCompany.trim().slice(0, 160),
        company_logo: '',
        location: importLocation.trim() || 'Remote',
        work_mode: importMode,
        employment_type: importType,
        experience_level: importExp,
        salary_min: null,
        salary_max: null,
        salary_currency: 'USD',
        salary_text: importSalary.trim(),
        skills: [],
        description: importDesc.trim().slice(0, 18000),
        requirements: importDesc
          .split('\n')
          .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
          .filter((l) => l.length > 15)
          .slice(0, 10),
        apply_url: cleanUrl,
        source: 'Manual Import',
        posted_at: new Date().toISOString(),
        is_remote: importMode === 'remote',
      };
      await onImportCustomJob(newJob);
      setShowImportModal(false);
      setImportTitle('');
      setImportCompany('');
      setImportUrl('');
      setImportDesc('');
      setImportSalary('');
      setSubTab('saved');
      setSelectedJob(newJob);
      setLiveMatchResult(null);
      showToast('External job imported and saved to your workspace.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not import job posting.'));
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            Find Jobs
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search verified live job feeds, check AI resume compatibility, and launch guided AutoApply packets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowIntegrations((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Info className="w-3.5 h-3.5 text-[#635BFF]" />
            <span>Feed Sources ({sourcesUsed.length || 4} Active)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Import External Job</span>
          </button>
        </div>
      </div>

      {/* Authorized Integrations Transparency Panel */}
      {showIntegrations && (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
              Authorized Job API Integrations
            </h2>
            <button
              type="button"
              onClick={() => setShowIntegrations(false)}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {integrations.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111827] dark:text-white">
                    {item.name}
                  </span>
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded ${
                      item.status === 'active'
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                        : item.status === 'not_configured'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Title, company, or skill (e.g. React, Python, Intern)"
              className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="md:col-span-4 relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              placeholder="Location (e.g. USA, Europe, Remote)"
              className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="md:col-span-3 flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[42px]"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Search Jobs</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" /> Filters:
          </span>

          <select
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value as WorkMode | 'all')}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[36px]"
            aria-label="Work mode filter"
          >
            <option value="all">All Work Modes</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="on-site">On-site</option>
          </select>

          <select
            value={employmentType}
            onChange={(e) => setEmploymentType(e.target.value as EmploymentType | 'all')}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[36px]"
            aria-label="Employment type filter"
          >
            <option value="all">All Employment Types</option>
            <option value="full-time">Full-Time</option>
            <option value="part-time">Part-Time</option>
            <option value="internship">Internship</option>
            <option value="contract">Contract</option>
          </select>

          <select
            value={experienceLevel}
            onChange={(e) => setExperienceLevel(e.target.value as JobExperienceLevel | 'all')}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[36px]"
            aria-label="Experience level filter"
          >
            <option value="all">All Experience Levels</option>
            <option value="fresher">Fresher / New Grad / Intern</option>
            <option value="entry">Entry Level (0-2 yrs)</option>
            <option value="mid">Mid-Level</option>
            <option value="senior">Senior</option>
            <option value="lead">Lead / Staff</option>
          </select>

          <select
            value={minSalary}
            onChange={(e) => setMinSalary(Number(e.target.value))}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs min-h-[36px]"
            aria-label="Minimum salary filter"
          >
            <option value={0}>Any Salary</option>
            <option value={40000}>40k+ listed salary</option>
            <option value={70000}>70k+ listed salary</option>
            <option value={100000}>100k+ listed salary</option>
            <option value={140000}>140k+ listed salary</option>
          </select>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('discover')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                subTab === 'discover'
                  ? 'bg-[#635BFF] text-white'
                  : 'border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Live Feed ({jobs.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('saved')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                subTab === 'saved'
                  ? 'bg-[#635BFF] text-white'
                  : 'border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Saved ({savedJobs.length})
            </button>
          </div>
        </div>
      </form>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
          {statusMsg}
        </div>
      )}

      {/* Results & Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className={`${selectedJob ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
          {loading && subTab === 'discover' ? (
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#635BFF] mx-auto" />
              <p className="mt-3 text-sm text-slate-500">Fetching live job openings from authorized APIs...</p>
            </div>
          ) : displayedJobs.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <Briefcase className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
              <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                {subTab === 'saved' ? 'No saved jobs yet' : 'No matching live jobs found'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                {subTab === 'saved'
                  ? 'Bookmark roles from the Live Feed or import an external posting to keep them here.'
                  : 'Try broadening your keywords, clearing salary/location filters, or importing an external job posting.'}
              </p>
            </div>
          ) : (
            <div className={`grid grid-cols-1 ${selectedJob ? '' : 'md:grid-cols-2'} gap-4`}>
              {displayedJobs.map((job) => {
                const savedEntry = findSavedEntry(job);
                const matchEntry = findMatchEntry(job);
                const applied = isJobApplied(job);
                const logoUrl = sanitizeHttpUrl(job.company_logo);
                const isSelected = selectedJob?.job_id === job.job_id;
                const applyHref = sanitizeHttpUrl(job.apply_url);

                return (
                  <div
                    key={job.job_id}
                    className={`rounded-xl border bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isSelected
                        ? 'border-[#635BFF] ring-1 ring-[#635BFF]/30'
                        : 'border-[#E5E7EB] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt={job.company_name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-lg object-contain border border-[#E5E7EB] dark:border-slate-800 bg-white p-1 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#635BFF]/10 text-[#635BFF] font-display font-bold flex items-center justify-center shrink-0">
                              {job.company_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedJob(job);
                                setLiveMatchResult(null);
                              }}
                              className="text-left font-display text-base font-semibold text-[#111827] dark:text-white hover:text-[#635BFF] line-clamp-2"
                            >
                              {job.title}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 font-medium">
                                <Building2 className="w-3.5 h-3.5" />
                                {job.company_name}
                              </span>
                              <span>·</span>
                              <span className="truncate max-w-[180px]">{job.location || 'Remote'}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={saveBusyId === job.job_id}
                          onClick={async () => {
                            setSaveBusyId(job.job_id);
                            try {
                              await onToggleSaveJob(job, savedEntry);
                              showToast(savedEntry ? 'Removed from saved jobs.' : 'Job saved to bookmarks.');
                            } catch (err) {
                              setErrorMsg(getReadableError(err, 'Could not update saved job.'));
                            } finally {
                              setSaveBusyId('');
                            }
                          }}
                          className={`p-2 rounded-lg border min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0 ${
                            savedEntry
                              ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                              : 'border-[#E5E7EB] dark:border-slate-700 text-slate-400 hover:text-[#635BFF]'
                          }`}
                          aria-label={savedEntry ? 'Unsave job' : 'Save job'}
                        >
                          {saveBusyId === job.job_id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Bookmark className={`w-4 h-4 ${savedEntry ? 'fill-current' : ''}`} />
                          )}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                          {job.work_mode}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                          {job.employment_type}
                        </span>
                        {job.experience_level !== 'any' && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 capitalize">
                            {job.experience_level}
                          </span>
                        )}
                        {job.salary_text && (
                          <span className="px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-medium">
                            {job.salary_text}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded border border-[#E5E7EB] dark:border-slate-700 text-slate-500">
                          {job.source}
                        </span>
                        {matchEntry && (
                          <span className="px-2 py-0.5 rounded bg-[#635BFF]/10 text-[#635BFF] font-mono font-semibold">
                            {matchEntry.match_score}% Match
                          </span>
                        )}
                        {applied && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium">
                            <CheckCircle2 className="w-3 h-3" /> Tracked
                          </span>
                        )}
                      </div>

                      {job.skills.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Skills: {job.skills.slice(0, 6).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5E7EB] dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJob(job);
                          setLiveMatchResult(null);
                        }}
                        className="flex-1 rounded-lg bg-[#635BFF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] min-h-[38px]"
                      >
                        Details &amp; AI Match
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAutoApply(job)}
                        className="rounded-lg border border-[#14B8A6] text-[#0F766E] dark:text-[#14B8A6] px-3 py-2 text-xs font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40 min-h-[38px]"
                      >
                        AutoApply
                      </button>
                      {applyHref && (
                        <a
                          href={applyHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                        >
                          <span>Apply</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Job Detail & Live AI Match Inspector */}
        {selectedJob && (
          <aside className="lg:col-span-5 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 lg:sticky lg:top-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111827] dark:text-white">
                  {selectedJob.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {selectedJob.company_name} · {selectedJob.location || 'Remote'}
                </p>
                {selectedJob.salary_text && (
                  <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-300">
                    Compensation: {selectedJob.salary_text}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close job detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* AI Compatibility Trigger */}
            <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-white">
                  <Target className="w-4 h-4 text-[#635BFF]" />
                  AI Job Compatibility
                </span>
                {resumes.length > 0 && (
                  <select
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs max-w-[180px]"
                  >
                    {resumes.map((r) => (
                      <option key={r.resume_id} value={r.resume_id}>
                        {r.resume_title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {resumes.length === 0 ? (
                <div className="text-xs text-slate-500 flex items-center justify-between gap-2">
                  <span>Create a resume to calculate compatibility.</span>
                  <button
                    type="button"
                    onClick={onStartOnboarding}
                    className="font-semibold text-[#635BFF] underline"
                  >
                    Build Resume
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={matchBusy}
                  onClick={() => void handleAnalyzeSelectedJob()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[38px]"
                >
                  {matchBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing Resume Match...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Calculate AI Match Score</span>
                    </>
                  )}
                </button>
              )}

              {(liveMatchResult || findMatchEntry(selectedJob)) && (() => {
                const savedM = findMatchEntry(selectedJob);
                const score = liveMatchResult ? liveMatchResult.matchScore : savedM?.match_score || 0;
                const explanation = liveMatchResult ? liveMatchResult.explanation : savedM?.explanation || '';
                const matching = liveMatchResult ? liveMatchResult.matchingSkills : savedM?.matching_skills || [];
                const missing = liveMatchResult ? liveMatchResult.missingSkills : savedM?.missing_keywords || [];
                const projects = liveMatchResult ? liveMatchResult.matchedProjects : savedM?.matched_projects || [];
                const experience = liveMatchResult ? liveMatchResult.matchedExperience : savedM?.matched_experience || [];
                const recs = liveMatchResult ? liveMatchResult.recommendations : savedM?.recommendations || [];

                return (
                  <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-600 dark:text-slate-400">Compatibility Score</span>
                      <span className="font-mono text-xl font-bold text-[#635BFF] tabular-nums">
                        {Math.round(score)}%
                      </span>
                    </div>
                    {explanation && (
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{explanation}</p>
                    )}
                    {matching.length > 0 && (
                      <div>
                        <span className="font-semibold text-teal-700 dark:text-teal-300">Matching Skills: </span>
                        <span className="text-slate-700 dark:text-slate-300">{matching.join(' · ')}</span>
                      </div>
                    )}
                    {missing.length > 0 && (
                      <div>
                        <span className="font-semibold text-amber-700 dark:text-amber-300">Missing Skills: </span>
                        <span className="text-slate-700 dark:text-slate-300">{missing.join(' · ')}</span>
                      </div>
                    )}
                    {projects.length > 0 && (
                      <div>
                        <span className="font-semibold text-[#111827] dark:text-white">Relevant Projects: </span>
                        <span className="text-slate-600 dark:text-slate-300">{projects.join(' · ')}</span>
                      </div>
                    )}
                    {experience.length > 0 && (
                      <div>
                        <span className="font-semibold text-[#111827] dark:text-white">Relevant Experience: </span>
                        <span className="text-slate-600 dark:text-slate-300">{experience.join(' · ')}</span>
                      </div>
                    )}
                    {recs.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                        {recs.slice(0, 3).map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenAutoApply(selectedJob)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14B8A6] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 min-h-[42px]"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Prepare AutoApply</span>
              </button>
              <button
                type="button"
                disabled={trackerBusyId === selectedJob.job_id}
                onClick={async () => {
                  setTrackerBusyId(selectedJob.job_id);
                  try {
                    await onSaveToTracker(selectedJob);
                    showToast('Added to Application Tracker (Saved).');
                  } catch (err) {
                    setErrorMsg(getReadableError(err, 'Could not add to tracker.'));
                  } finally {
                    setTrackerBusyId('');
                  }
                }}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] disabled:opacity-50"
              >
                {trackerBusyId === selectedJob.job_id ? 'Saving...' : 'Track as Saved'}
              </button>
              {sanitizeHttpUrl(selectedJob.apply_url) && (
                <a
                  href={sanitizeHttpUrl(selectedJob.apply_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  <Globe className="w-3.5 h-3.5 text-[#635BFF]" />
                  <span>Open Original Application Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* Requirements & Description */}
            {selectedJob.requirements.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Key Requirements
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {selectedJob.requirements.map((req, idx) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Full Description
              </h3>
              <div className="max-h-72 overflow-y-auto pr-1 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {selectedJob.description || 'No description details supplied by source.'}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Import External Job Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleImportSubmit}
            className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#111827] dark:text-white">
                Import External Job Posting
              </h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Paste a job posting from any company career portal, LinkedIn, or Indeed to run AI matching, AutoApply preparation, and tracking cleanly.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={importTitle}
                onChange={(e) => setImportTitle(e.target.value)}
                placeholder="Job Title *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={importCompany}
                onChange={(e) => setImportCompany(e.target.value)}
                placeholder="Company Name *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={importLocation}
                onChange={(e) => setImportLocation(e.target.value)}
                placeholder="Location"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={importSalary}
                onChange={(e) => setImportSalary(e.target.value)}
                placeholder="Salary Range (optional)"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as WorkMode)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="on-site">On-site</option>
              </select>
              <select
                value={importType}
                onChange={(e) => setImportType(e.target.value as EmploymentType)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="full-time">Full-Time</option>
                <option value="part-time">Part-Time</option>
                <option value="internship">Internship</option>
                <option value="contract">Contract</option>
              </select>
              <select
                value={importExp}
                onChange={(e) => setImportExp(e.target.value as JobExperienceLevel)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="fresher">Fresher</option>
                <option value="entry">Entry</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
              </select>
            </div>
            <input
              type="url"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="Original Application URL (https://...)"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <textarea
              rows={5}
              required
              value={importDesc}
              onChange={(e) => setImportDesc(e.target.value)}
              placeholder="Paste job description & requirements *"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importBusy}
                className="rounded-xl bg-[#635BFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60"
              >
                {importBusy ? 'Importing...' : 'Save Job Posting'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
