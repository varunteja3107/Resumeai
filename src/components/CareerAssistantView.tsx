import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Bot,
  Briefcase,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Send,
  Settings2,
  Sparkles,
  TrendingUp,
  Wand2,
} from 'lucide-react';
import {
  askCareerAssistantWithAI,
  type CareerAssistantResult,
} from '../lib/aiClient';
import {
  fetchRecommendedJobs,
  type RecommendedJobListing,
} from '../lib/jobsClient';
import { copyToClipboard, getReadableError, sanitizeHttpUrl } from '../lib/safeUtils';
import type {
  CareerProfileData,
  EmploymentType,
  JobApplicationDocument,
  JobExperienceLevel,
  JobListing,
  JobPreferencesDocument,
  ResumeDocument,
  SavedJobDocument,
  WorkMode,
} from '../types/resume';

interface CareerAssistantViewProps {
  resumes: ResumeDocument[];
  careerProfile: CareerProfileData | null;
  preferences: JobPreferencesDocument | null;
  applications: JobApplicationDocument[];
  savedJobs: SavedJobDocument[];
  onSavePreferences: (
    prefs: Omit<JobPreferencesDocument, 'pref_id' | 'user_id' | 'updated_at'>
  ) => Promise<void>;
  onToggleSaveJob: (job: JobListing, savedEntry?: SavedJobDocument) => Promise<void>;
  onOpenAutoApply: (job: JobListing) => void;
}

export const CareerAssistantView: React.FC<CareerAssistantViewProps> = ({
  resumes,
  careerProfile,
  preferences,
  applications,
  savedJobs,
  onSavePreferences,
  onToggleSaveJob,
  onOpenAutoApply,
}) => {
  const primaryResume = resumes[0] || null;

  // Recommendations state
  const [recsLoading, setRecsLoading] = useState(true);
  const [recommendations, setRecommendations] = useState<RecommendedJobListing[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [showPrefs, setShowPrefs] = useState(false);

  // Preferences form
  const [prefRoles, setPrefRoles] = useState(
    (preferences?.preferred_roles || (careerProfile?.target_role ? [careerProfile.target_role] : [])).join(', ')
  );
  const [prefLocations, setPrefLocations] = useState(
    (preferences?.preferred_locations || ['Remote']).join(', ')
  );
  const [prefInterests, setPrefInterests] = useState(
    (preferences?.career_interests || []).join(', ')
  );
  const [isFresher, setIsFresher] = useState<boolean>(
    preferences?.is_fresher ??
      /entry|student|fresher|intern|0-1/i.test(
        `${careerProfile?.experience_level || ''} ${careerProfile?.career_preference || ''}`
      )
  );
  const [prefWorkModes, setPrefWorkModes] = useState<WorkMode[]>(
    preferences?.work_modes || ['remote', 'hybrid']
  );
  const [prefEmpTypes, setPrefEmpTypes] = useState<EmploymentType[]>(
    preferences?.employment_types || ['full-time', 'internship']
  );
  const [prefsBusy, setPrefsBusy] = useState(false);

  // AI Career Assistant state
  const [promptInput, setPromptInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [assistantResult, setAssistantResult] = useState<CareerAssistantResult | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  const loadRecommendations = async (overridePrefs?: JobPreferencesDocument | null) => {
    setRecsLoading(true);
    try {
      const res = await fetchRecommendedJobs({
        careerProfile,
        resumeContent: primaryResume?.resume_content || null,
        preferences: overridePrefs !== undefined ? overridePrefs : preferences,
      });
      setRecommendations(res.recommendations);
      setSources(res.sources);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not load job recommendations.'));
    } finally {
      setRecsLoading(false);
    }
  };

  useEffect(() => {
    void loadRecommendations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefsBusy(true);
    setErrorMsg('');
    try {
      const nextPrefs: Omit<JobPreferencesDocument, 'pref_id' | 'user_id' | 'updated_at'> = {
        preferred_roles: prefRoles
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        preferred_locations: prefLocations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        work_modes: prefWorkModes.length > 0 ? prefWorkModes : ['remote'],
        employment_types: prefEmpTypes.length > 0 ? prefEmpTypes : ['full-time'],
        experience_level: (isFresher ? 'fresher' : 'any') as JobExperienceLevel,
        min_salary: preferences?.min_salary || 0,
        currency: preferences?.currency || 'USD',
        career_interests: prefInterests
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        is_fresher: isFresher,
        require_explicit_approval: true,
      };
      await onSavePreferences(nextPrefs);
      setShowPrefs(false);
      showToast('Career preferences saved. Refreshing recommendations...');
      await loadRecommendations({
        pref_id: 'preview',
        user_id: 'preview',
        ...nextPrefs,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to save preferences.'));
    } finally {
      setPrefsBusy(false);
    }
  };

  const runAssistant = async (
    message: string,
    mode: 'chat' | 'follow-up-email' | 'skills-roadmap' | 'career-paths' = 'chat'
  ) => {
    if (!message.trim()) return;
    setChatLoading(true);
    setErrorMsg('');
    try {
      const res = await askCareerAssistantWithAI({
        message: message.trim(),
        mode,
        careerProfile: careerProfile as unknown as Record<string, unknown>,
        resumeContent: primaryResume?.resume_content || null,
        applicationsSummary: applications.slice(0, 12).map((a) => ({
          company_name: a.company_name,
          job_title: a.job_title,
          status: a.status,
          applied_date: a.applied_date,
        })),
      });
      setAssistantResult(res);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Career Assistant request failed.'));
    } finally {
      setChatLoading(false);
    }
  };

  const toggleWorkMode = (mode: WorkMode) => {
    setPrefWorkModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const toggleEmpType = (type: EmploymentType) => {
    setPrefEmpTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            AI Career Assistant &amp; Recommendations
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live job matches ranked by your skills, education, projects, certifications, and fresher/experience preferences.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPrefs((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
        >
          <Settings2 className="w-3.5 h-3.5 text-[#635BFF]" />
          <span>{showPrefs ? 'Hide Preferences' : 'Job Preferences'}</span>
        </button>
      </div>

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

      {/* Editable Preferences Panel */}
      {showPrefs && (
        <form
          onSubmit={handleSavePrefs}
          className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
            Personalize Recommendation Engine
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500">Target Roles (comma-separated)</label>
              <input
                type="text"
                value={prefRoles}
                onChange={(e) => setPrefRoles(e.target.value)}
                placeholder="Software Engineer, Frontend Developer"
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500">Preferred Locations</label>
              <input
                type="text"
                value={prefLocations}
                onChange={(e) => setPrefLocations(e.target.value)}
                placeholder="Remote, USA, Germany"
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-500">Career Interests</label>
              <input
                type="text"
                value={prefInterests}
                onChange={(e) => setPrefInterests(e.target.value)}
                placeholder="AI/ML, Cloud, Cybersecurity"
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isFresher}
                onChange={(e) => setIsFresher(e.target.checked)}
              />
              <span>Fresher / Student (prioritize internships &amp; entry-level roles)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Work Mode:</span>
              {(['remote', 'hybrid', 'on-site'] as WorkMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleWorkMode(m)}
                  className={`px-2.5 py-1 rounded-lg border capitalize ${
                    prefWorkModes.includes(m)
                      ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF] font-semibold'
                      : 'border-[#E5E7EB] dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Type:</span>
              {(['full-time', 'internship', 'part-time', 'contract'] as EmploymentType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleEmpType(t)}
                  className={`px-2.5 py-1 rounded-lg border capitalize ${
                    prefEmpTypes.includes(t)
                      ? 'border-[#14B8A6] bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold'
                      : 'border-[#E5E7EB] dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={prefsBusy}
              className="rounded-xl bg-[#635BFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60"
            >
              {prefsBusy ? 'Saving...' : 'Save & Refresh Recommendations'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: AI Career Strategist */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-[#635BFF]" />
              <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                AI Career Strategist
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={chatLoading}
                onClick={() =>
                  void runAssistant(
                    'Based on my resume and current tech market roles, what high-ROI skills should I learn next and why?',
                    'skills-roadmap'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 p-2.5 text-xs font-medium hover:border-[#635BFF] text-left"
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#635BFF] shrink-0" />
                <span>Skills to Learn</span>
              </button>
              <button
                type="button"
                disabled={chatLoading}
                onClick={() =>
                  void runAssistant(
                    'Suggest realistic career paths and job titles that match my education, projects, and experience.',
                    'career-paths'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 p-2.5 text-xs font-medium hover:border-[#635BFF] text-left"
              >
                <Compass className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" />
                <span>Career Paths</span>
              </button>
              <button
                type="button"
                disabled={chatLoading}
                onClick={() =>
                  void runAssistant(
                    'Review my primary resume and recommend concrete improvements to stand out for my target roles without fabricating facts.',
                    'chat'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 p-2.5 text-xs font-medium hover:border-[#635BFF] text-left"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Resume Tips</span>
              </button>
              <button
                type="button"
                disabled={chatLoading}
                onClick={() =>
                  void runAssistant(
                    'Write a crisp, polite follow-up email template I can send 5 days after submitting an application.',
                    'follow-up-email'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 p-2.5 text-xs font-medium hover:border-[#635BFF] text-left"
              >
                <Mail className="w-3.5 h-3.5 text-[#635BFF] shrink-0" />
                <span>Follow-Up Email</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAssistant(promptInput, 'chat');
              }}
              className="space-y-2.5"
            >
              <textarea
                rows={3}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Ask about role fit, transition advice, interview strategy, or follow-up emails..."
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-3 text-sm"
              />
              <button
                type="submit"
                disabled={chatLoading || !promptInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[42px]"
              >
                {chatLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Thinking...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask Career Assistant</span>
                  </>
                )}
              </button>
            </form>

            {assistantResult && (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-4">
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  {assistantResult.reply}
                </p>

                {assistantResult.recommendedSkillsToLearn.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Skills to Learn Next
                    </div>
                    <p className="text-xs text-[#635BFF] font-medium">
                      {assistantResult.recommendedSkillsToLearn.join(' · ')}
                    </p>
                  </div>
                )}

                {assistantResult.suggestedCareerPaths.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Suggested Career Paths
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {assistantResult.suggestedCareerPaths.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {assistantResult.resumeImprovements.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Resume Improvements
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {assistantResult.resumeImprovements.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {assistantResult.followUpEmailBody && (
                  <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#111827] dark:text-white">
                        Follow-Up Email Draft
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(
                            `Subject: ${assistantResult.followUpEmailSubject}\n\n${assistantResult.followUpEmailBody}`
                          );
                          if (ok) {
                            setCopiedEmail(true);
                            window.setTimeout(() => setCopiedEmail(false), 1800);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF]"
                      >
                        {copiedEmail ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    {assistantResult.followUpEmailSubject && (
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        Subject: {assistantResult.followUpEmailSubject}
                      </div>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                      {assistantResult.followUpEmailBody}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Ranked Job Recommendation Engine */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                Recommended Jobs For Your Profile
              </h2>
              <p className="text-xs text-slate-500">
                {isFresher
                  ? 'Prioritizing internships, fresher, and entry-level roles from live feeds.'
                  : `Ranked using ${sources.join(', ') || 'live authorized APIs'}.`}
              </p>
            </div>
            <button
              type="button"
              disabled={recsLoading}
              onClick={() => void loadRecommendations()}
              className="text-xs font-semibold text-[#635BFF] hover:underline disabled:opacity-50"
            >
              {recsLoading ? 'Refreshing...' : 'Refresh Matches'}
            </button>
          </div>

          {recsLoading ? (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#635BFF] mx-auto" />
              <p className="mt-2 text-xs text-slate-500">Ranking live roles against your skills &amp; projects...</p>
            </div>
          ) : recommendations.length === 0 ? (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Briefcase className="w-7 h-7 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm text-slate-500">
                No recommendations found right now. Adjust your Job Preferences above or refresh.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recommendations.map((job) => {
                const savedEntry = savedJobs.find((s) => s.job_id.endsWith(job.job_id) || s.job_id === job.job_id);
                const applyHref = sanitizeHttpUrl(job.apply_url);
                return (
                  <div
                    key={job.job_id}
                    className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                            {job.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded bg-[#635BFF]/10 text-[#635BFF] font-mono text-xs font-semibold">
                            {job.recommendationScore}% Fit
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {job.company_name} · {job.location || 'Remote'} ·{' '}
                          <span className="capitalize">{job.employment_type}</span> ({job.source})
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          await onToggleSaveJob(job, savedEntry);
                          showToast(savedEntry ? 'Removed bookmark.' : 'Job saved.');
                        }}
                        className={`p-2 rounded-lg border shrink-0 ${
                          savedEntry
                            ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                            : 'border-[#E5E7EB] dark:border-slate-700 text-slate-400 hover:text-[#635BFF]'
                        }`}
                        aria-label={savedEntry ? 'Unsave job' : 'Save job'}
                      >
                        <Bookmark className={`w-4 h-4 ${savedEntry ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {job.matchReasons.map((reason, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                        >
                          {reason}
                        </span>
                      ))}
                      {job.salary_text && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {job.salary_text}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onOpenAutoApply(job)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Prepare AutoApply</span>
                      </button>
                      {applyHref && (
                        <a
                          href={applyHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <span>Original Posting</span>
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
      </div>
    </div>
  );
};
