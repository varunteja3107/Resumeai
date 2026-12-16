import React from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  FileText,
  Layers,
  Linkedin,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { RESUME_TEMPLATES } from '../data/templates';
import { exportResumeToDocx, exportResumeToPdf } from '../lib/exportUtils';
import type {
  ActivityLogDocument,
  AppView,
  CoverLetterDocument,
  JobMatchDocument,
  ResumeDocument,
} from '../types/resume';

interface DashboardHomeProps {
  userName: string;
  resumes: ResumeDocument[];
  savedTemplateIds: string[];
  activities: ActivityLogDocument[];
  jobMatches: JobMatchDocument[];
  coverLetters: CoverLetterDocument[];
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
  onNavigate,
  onOpenResume,
  onDuplicateResume,
  onDeleteResume,
  onCreateSampleResume,
}) => {
  const latestScore = resumes[0]?.ats_score ?? 0;
  const savedTemplates = RESUME_TEMPLATES.filter((t) =>
    savedTemplateIds.includes(t.template_id)
  );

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
                  onClick={() => void onCreateSampleResume()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
                >
                  <span>Load Sample Resume</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-slate-800 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
              {resumes.map((r) => {
                const tpl = RESUME_TEMPLATES.find((t) => t.template_id === r.template_id);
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

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenResume(r.resume_id)}
                        className="px-3 py-2 rounded-lg bg-[#635BFF] text-white text-xs font-semibold hover:bg-[#5249F5] min-h-[38px]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => exportResumeToPdf(r.resume_content, r.resume_title)}
                        title="Download PDF"
                        className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void exportResumeToDocx(r.resume_content, r.resume_title)}
                        title="Download DOCX"
                        className="px-2.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
                      >
                        DOCX
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDuplicateResume(r)}
                        title="Duplicate version"
                        className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteResume(r.resume_id)}
                        title="Delete resume"
                        className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
