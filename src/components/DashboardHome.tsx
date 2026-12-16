import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Calendar,
  Copy,
  Download,
  FileText,
  Layers,
  Linkedin,
  Loader2,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import { RESUME_TEMPLATES } from '../data/templates';
import { exportResumeToDocx, exportResumeToPdf } from '../lib/exportUtils';
import { getReadableError } from '../lib/safeUtils';
import type {
  ActivityLogDocument,
  ApplicationStage,
  AppView,
  CoverLetterDocument,
  InterviewScheduleDocument,
  JobApplicationDocument,
  JobMatchDocument,
  ResumeDocument,
  SavedJobDocument,
} from '../types/resume';

interface DashboardHomeProps {
  userName: string;
  resumes: ResumeDocument[];
  savedTemplateIds: string[];
  activities: ActivityLogDocument[];
  jobMatches: JobMatchDocument[];
  coverLetters: CoverLetterDocument[];
  savedJobs?: SavedJobDocument[];
  applications?: JobApplicationDocument[];
  interviews?: InterviewScheduleDocument[];
  onNavigate: (view: AppView) => void;
  onOpenResume: (resumeId: string) => void;
  onDuplicateResume: (resume: ResumeDocument) => Promise<void>;
  onDeleteResume: (resumeId: string) => Promise<void>;
  onCreateSampleResume: () => Promise<void>;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  userName,
  resumes,
  savedTemplateIds,
  activities,
  jobMatches,
  coverLetters,
  savedJobs = [],
  applications = [],
  interviews = [],
  onNavigate,
  onOpenResume,
  onDuplicateResume,
  onDeleteResume,
  onCreateSampleResume,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const latestScore = resumes[0]?.ats_score ?? 0;
  const submittedCount = applications.filter((a) => a.status !== 'Saved').length;
  const upcomingInterviews = interviews.filter((i) => i.status === 'Scheduled').length;
  const avgMatchScore =
    jobMatches.length > 0
      ? Math.round(jobMatches.reduce((acc, m) => acc + m.match_score, 0) / jobMatches.length)
      : 0;
  const pipelineStages: Array<{ stage: ApplicationStage; color: string }> = [
    { stage: 'Saved', color: 'bg-slate-400' },
    { stage: 'Applied', color: 'bg-[#635BFF]' },
    { stage: 'Assessment', color: 'bg-sky-500' },
    { stage: 'Interview', color: 'bg-amber-500' },
    { stage: 'Shortlisted', color: 'bg-[#14B8A6]' },
    { stage: 'Offer Received', color: 'bg-emerald-500' },
  ];
  const savedTemplates = RESUME_TEMPLATES.filter((t) =>
    savedTemplateIds.includes(t.template_id)
  );

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3000);
  };

  const handleSample = async () => {
    setSampleBusy(true);
    setErrorMsg('');
    try {
      await onCreateSampleResume();
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to create sample resume.'));
    } finally {
      setSampleBusy(false);
    }
  };

  const handleDuplicate = async (r: ResumeDocument) => {
    setBusyId(r.resume_id);
    setErrorMsg('');
    try {
      await onDuplicateResume(r);
      showStatus(`Duplicated "${r.resume_title}".`);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to duplicate resume.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (resumeId: string) => {
    setBusyId(resumeId);
    setErrorMsg('');
    try {
      await onDeleteResume(resumeId);
      setConfirmDeleteId(null);
      showStatus('Resume deleted.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to delete resume.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
            Welcome back, {userName || 'there'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your resume versions, benchmark ATS compatibility, and tailor applications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('onboarding')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Resume</span>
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">My Resumes</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
            {resumes.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Cloud synced versions</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Latest Resume Score</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#14B8A6] tabular-nums">
            {resumes.length > 0 ? `${latestScore}/100` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">ATS readiness rating</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Job Matches</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
            {jobMatches.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Analyzed postings</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Cover Letters</div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
            {coverLetters.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Tailored letters saved</div>
        </div>
      </div>

      {/* Job Discovery & Application Pipeline Progress */}
      <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
              Job Search &amp; Application Progress
            </h2>
            <p className="text-xs text-slate-500">
              Live opportunities bookmarked, applications submitted, and interview pipeline.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5249F5]"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Find Jobs</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('auto-apply')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>AutoApply</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tracker')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>Application Tracker</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Saved Jobs</div>
              <div className="font-mono text-lg font-bold text-[#111827] dark:text-white">
                {savedJobs.length}
              </div>
            </div>
            <Bookmark className="w-4 h-4 text-[#635BFF]" />
          </div>
          <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Submitted</div>
              <div className="font-mono text-lg font-bold text-[#635BFF]">{submittedCount}</div>
            </div>
            <Briefcase className="w-4 h-4 text-[#635BFF]" />
          </div>
          <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Interviews</div>
              <div className="font-mono text-lg font-bold text-[#14B8A6]">
                {upcomingInterviews}
              </div>
            </div>
            <Calendar className="w-4 h-4 text-[#14B8A6]" />
          </div>
          <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500">Avg Job Match</div>
              <div className="font-mono text-lg font-bold text-[#111827] dark:text-white">
                {avgMatchScore > 0 ? `${avgMatchScore}%` : '—'}
              </div>
            </div>
            <Target className="w-4 h-4 text-amber-500" />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
          {pipelineStages.map(({ stage, color }) => {
            const count = applications.filter((a) => a.status === stage).length;
            const total = Math.max(1, applications.length);
            const pct = Math.round((count / total) * 100);
            return (
              <div key={stage} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400 truncate">{stage}</span>
                  <span className="font-mono font-semibold text-[#111827] dark:text-white">
                    {count}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${color}`}
                    style={{ width: `${count === 0 ? 0 : Math.max(12, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: My Resumes */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
              My Resumes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('resumes')}
              className="text-xs font-medium text-[#635BFF] hover:underline"
            >
              View all
            </button>
          </div>

          {resumes.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
              <FileText className="w-8 h-8 text-[#635BFF] mx-auto" />
              <h3 className="mt-3 font-display text-base font-semibold text-[#111827] dark:text-white">
                No resumes created yet
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Start with our guided AI builder using your LinkedIn URL or resume file, or explore a realistic sample resume first.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('onboarding')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Build with AI</span>
                </button>
                <button
                  type="button"
                  disabled={sampleBusy}
                  onClick={() => void handleSample()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[44px]"
                >
                  {sampleBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{sampleBusy ? 'Loading...' : 'Load Sample Resume'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-slate-800 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
              {resumes.map((r) => {
                const tpl = RESUME_TEMPLATES.find((t) => t.template_id === r.template_id);
                const isBusy = busyId === r.resume_id;
                return (
                  <div
                    key={r.resume_id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenResume(r.resume_id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="font-semibold text-sm sm:text-base text-[#111827] dark:text-white truncate">
                        {r.resume_title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{tpl?.template_name || 'Modern'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{r.resume_version_type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#14B8A6] tabular-nums">
                          ATS {r.ats_score}/100
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {new Date(r.updated_at).toLocaleDateString()}</span>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenResume(r.resume_id)}
                        className="px-3 py-2 rounded-lg bg-[#635BFF] text-white text-xs font-semibold hover:bg-[#5249F5] min-h-[38px]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            exportResumeToPdf(r.resume_content, r.resume_title);
                            showStatus('PDF downloaded.');
                          } catch (err) {
                            setErrorMsg(getReadableError(err, 'Failed to export PDF.'));
                          }
                        }}
                        title="Download PDF"
                        aria-label={`Download ${r.resume_title} PDF`}
                        className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void exportResumeToDocx(r.resume_content, r.resume_title)
                            .then(() => showStatus('DOCX downloaded.'))
                            .catch((err) => setErrorMsg(getReadableError(err, 'Failed to export DOCX.')))
                        }
                        title="Download DOCX"
                        className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
                      >
                        DOCX
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDuplicate(r)}
                        title="Duplicate version"
                        aria-label={`Duplicate ${r.resume_title}`}
                        className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      >
                        {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                      </button>
                      {confirmDeleteId === r.resume_id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(r.resume_id)}
                            className="px-2.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 min-h-[38px]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs min-h-[38px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.resume_id)}
                          title="Delete resume"
                          aria-label={`Delete ${r.resume_title}`}
                          className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 min-w-[38px] min-h-[38px] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick AI Career Tools */}
          <div className="pt-2">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white mb-3">
              AI Career Assistant
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { view: 'ai-tools' as AppView, title: 'AI Resume Score & Audit', desc: 'Evaluate ATS readiness and upgrade weak bullets', icon: Sparkles },
                  { view: 'job-match' as AppView, title: 'Job Description Analyzer', desc: 'Compare your resume against any job posting', icon: Target },
                  { view: 'cover-letter' as AppView, title: 'Cover Letter Generator', desc: 'Draft tailored letters grounded in your CV', icon: FileText },
                  { view: 'linkedin' as AppView, title: 'LinkedIn Optimizer', desc: 'Generate headlines, About copy, and skill tags', icon: Linkedin },
                ]
              ).map((tool) => (
                <button
                  key={tool.view}
                  type="button"
                  onClick={() => onNavigate(tool.view)}
                  className="p-4 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#635BFF] text-left transition-colors flex items-start justify-between gap-3"
                >
                  <div>
                    <tool.icon className="w-4 h-4 text-[#635BFF]" />
                    <div className="mt-2 text-sm font-semibold text-[#111827] dark:text-white">
                      {tool.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {tool.desc}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Saved Templates + Recent Activity */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                Saved Templates
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="text-xs font-medium text-[#635BFF] hover:underline"
              >
                Browse 16
              </button>
            </div>
            {savedTemplates.length === 0 ? (
              <p className="text-xs text-slate-500">Bookmark templates in the Template Library for quick access.</p>
            ) : (
              <div className="space-y-2">
                {savedTemplates.slice(0, 4).map((t) => (
                  <button
                    key={t.template_id}
                    type="button"
                    onClick={() => onNavigate('templates')}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 text-left hover:border-[#635BFF] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Layers className="w-4 h-4 text-[#635BFF] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#111827] dark:text-white truncate">
                          {t.template_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{t.category}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
              Recent Activity
            </h3>
            {activities.length === 0 ? (
              <p className="text-xs text-slate-500">
                Your resume creations, ATS audits, and exports will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {activities.slice(0, 6).map((act) => (
                  <div
                    key={act.activity_id}
                    className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0"
                  >
                    <div className="text-xs font-medium text-[#111827] dark:text-slate-100">
                      {act.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {act.detail ? `${act.detail} · ` : ''}
                      {new Date(act.created_at).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
