import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  prepareAutoApplyPacketWithAI,
  type AutoApplyPacketResult,
} from '../lib/aiClient';
import {
  exportCoverLetterToPdf,
  exportResumeToDocx,
  exportResumeToPdf,
} from '../lib/exportUtils';
import { copyToClipboard, getReadableError, sanitizeHttpUrl } from '../lib/safeUtils';
import type {
  AppView,
  AutoApplyQuestionAnswer,
  CareerProfileData,
  JobDocument,
  JobListing,
  ResumeDocument,
  SavedJobDocument,
} from '../types/resume';

interface AutoApplyViewProps {
  resumes: ResumeDocument[];
  savedJobs: SavedJobDocument[];
  userJobs: JobDocument[];
  careerProfile: CareerProfileData | null;
  initialJob: JobListing | null;
  onApproveApplication: (params: {
    job: JobListing;
    resume: ResumeDocument;
    coverLetterTitle: string;
    coverLetterContent: string;
    qaAnswers: AutoApplyQuestionAnswer[];
    matchScore: number;
    notes: string;
    markAsApplied: boolean;
  }) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onStartOnboarding: () => void;
}

export const AutoApplyView: React.FC<AutoApplyViewProps> = ({
  resumes,
  savedJobs,
  userJobs,
  careerProfile,
  initialJob,
  onApproveApplication,
  onNavigate,
  onStartOnboarding,
}) => {
  const availableJobs: JobListing[] = React.useMemo(() => {
    const map = new Map<string, JobListing>();
    if (initialJob) map.set(initialJob.job_id, initialJob);
    for (const s of savedJobs) map.set(s.job_id, s.job_snapshot);
    for (const j of userJobs) map.set(j.job_id, j);
    return Array.from(map.values());
  }, [initialJob, savedJobs, userJobs]);

  const [selectedJobId, setSelectedJobId] = useState<string>(
    initialJob?.job_id || availableJobs[0]?.job_id || 'custom'
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customCompany, setCustomCompany] = useState('');
  const [customLocation, setCustomLocation] = useState('Remote');
  const [customUrl, setCustomUrl] = useState('');
  const [customDesc, setCustomDesc] = useState('');

  const [selectedResumeId, setSelectedResumeId] = useState<string>(resumes[0]?.resume_id || '');
  const [prepLoading, setPrepLoading] = useState(false);
  const [packet, setPacket] = useState<AutoApplyPacketResult | null>(null);
  const [clTitle, setClTitle] = useState('');
  const [clContent, setClContent] = useState('');
  const [qaList, setQaList] = useState<AutoApplyQuestionAnswer[]>([]);
  const [notes, setNotes] = useState('');

  const [markAsApplied, setMarkAsApplied] = useState(true);
  const [explicitConsent, setExplicitConsent] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submittedJobUrl, setSubmittedJobUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (initialJob) {
      setSelectedJobId(initialJob.job_id);
      setPacket(null);
      setExplicitConsent(false);
      setSubmittedJobUrl('');
    }
  }, [initialJob]);

  useEffect(() => {
    if (!selectedResumeId && resumes[0]?.resume_id) {
      setSelectedResumeId(resumes[0].resume_id);
    }
  }, [resumes, selectedResumeId]);

  const activeJob: JobListing | null =
    selectedJobId === 'custom'
      ? customTitle.trim() && customCompany.trim()
        ? {
            job_id: `custom_${Date.now()}`,
            title: customTitle.trim(),
            company_name: customCompany.trim(),
            company_logo: '',
            location: customLocation.trim() || 'Remote',
            work_mode: 'remote',
            employment_type: 'full-time',
            experience_level: 'any',
            salary_min: null,
            salary_max: null,
            salary_currency: 'USD',
            salary_text: '',
            skills: [],
            description: customDesc.trim() || `${customTitle.trim()} at ${customCompany.trim()}`,
            requirements: [],
            apply_url: sanitizeHttpUrl(customUrl),
            source: 'Manual Import',
            posted_at: new Date().toISOString(),
            is_remote: true,
          }
        : null
      : availableJobs.find((j) => j.job_id === selectedJobId) || null;

  const activeResume = resumes.find((r) => r.resume_id === selectedResumeId) || resumes[0] || null;

  if (!activeResume) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-xl mx-auto">
        <h2 className="font-display text-xl font-bold text-[#111827] dark:text-white">
          Create a resume to activate AutoApply Assistant
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          AutoApply selects your best-matching resume version, prepares tailored cover letters, and drafts verified application answers from your saved profile.
        </p>
        <button
          type="button"
          onClick={onStartOnboarding}
          className="mt-6 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
        >
          Build Your Resume
        </button>
      </div>
    );
  }

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    }
  };

  const handlePreparePacket = async () => {
    if (!activeJob) {
      setErrorMsg('Select a saved job or fill in the custom job role and company.');
      return;
    }
    setPrepLoading(true);
    setErrorMsg('');
    setSubmittedJobUrl('');
    setExplicitConsent(false);
    try {
      const res = await prepareAutoApplyPacketWithAI({
        resumes: resumes.map((r) => ({
          resume_id: r.resume_id,
          resume_title: r.resume_title,
          resume_version_type: r.resume_version_type,
          ats_score: r.ats_score,
          resume_content: r.resume_content,
        })),
        job: {
          title: activeJob.title,
          company_name: activeJob.company_name,
          location: activeJob.location,
          work_mode: activeJob.work_mode,
          description: activeJob.description || activeJob.title,
        },
        targetResumeId: selectedResumeId,
      });

      setPacket(res);
      if (resumes.some((r) => r.resume_id === res.selectedResumeId)) {
        setSelectedResumeId(res.selectedResumeId);
      }
      setClTitle(res.coverLetterTitle || `${activeJob.title} Cover Letter`);
      setClContent(res.coverLetterContent || '');
      setQaList(
        (res.qaAnswers || []).map((q) => ({
          question: q.question,
          answer: q.answer,
          requires_user_confirmation: Boolean(q.requiresUserConfirmation),
        }))
      );
      setNotes(res.autofillNotes || '');
      setStatusMsg('Application packet prepared. Review every detail below before approving.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not prepare AutoApply packet.'));
    } finally {
      setPrepLoading(false);
    }
  };

  const handleApproveAndRecord = async () => {
    if (!activeJob) {
      setErrorMsg('Please select or enter a target job.');
      return;
    }
    if (!explicitConsent) {
      setErrorMsg('Please confirm the review & consent checkbox before recording your application.');
      return;
    }
    setSubmitBusy(true);
    setErrorMsg('');
    try {
      await onApproveApplication({
        job: activeJob,
        resume: activeResume,
        coverLetterTitle: clTitle.trim() || `${activeJob.title} - ${activeJob.company_name}`,
        coverLetterContent: clContent.trim() || 'Application packet recorded without separate cover letter.',
        qaAnswers: qaList,
        matchScore: activeResume.ats_score,
        notes: notes.trim(),
        markAsApplied,
      });
      setSubmittedJobUrl(sanitizeHttpUrl(activeJob.apply_url));
      setStatusMsg(
        markAsApplied
          ? `Approved and recorded application for ${activeJob.title} at ${activeJob.company_name}.`
          : `Saved reviewed packet for ${activeJob.title} in your Application Tracker.`
      );
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not save approved application.'));
    } finally {
      setSubmitBusy(false);
    }
  };

  const pInfo = activeResume.resume_content.personalInfo;
  const autofillFields = [
    { key: 'name', label: 'Full Name', value: pInfo.fullName || careerProfile?.full_name || '' },
    { key: 'email', label: 'Email', value: pInfo.email },
    { key: 'phone', label: 'Phone', value: pInfo.phone },
    { key: 'location', label: 'Location', value: pInfo.location },
    { key: 'linkedin', label: 'LinkedIn URL', value: pInfo.linkedinUrl || careerProfile?.linkedin_url || '' },
    { key: 'website', label: 'Portfolio / Website', value: pInfo.website },
  ].filter((f) => f.value);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            AutoApply Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Selects your best resume version, drafts a tailored cover letter &amp; truthful screening answers, and awaits your explicit approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('jobs')}
          className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
        >
          Browse More Jobs
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-3 text-sm text-teal-800 dark:text-teal-200 flex flex-wrap items-center justify-between gap-3">
          <span>{statusMsg}</span>
          <div className="flex items-center gap-2">
            {submittedJobUrl && (
              <a
                href={submittedJobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#635BFF] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <span>Finish on Employer Portal</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigate('tracker')}
              className="rounded-lg border border-teal-300 dark:border-teal-700 px-3 py-1.5 text-xs font-semibold"
            >
              View Tracker
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Target Job & Quick Autofill Sheet */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
              1. Target Role &amp; Best Resume
            </h2>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Choose Saved / Discovered Job
              </label>
              <select
                value={selectedJobId}
                onChange={(e) => {
                  setSelectedJobId(e.target.value);
                  setPacket(null);
                  setExplicitConsent(false);
                }}
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                {availableJobs.map((j) => (
                  <option key={j.job_id} value={j.job_id}>
                    {j.title} — {j.company_name}
                  </option>
                ))}
                <option value="custom">+ Enter Custom Job Details</option>
              </select>
            </div>

            {selectedJobId === 'custom' && (
              <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Job Title *"
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
                />
                <input
                  type="text"
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                  placeholder="Company Name *"
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customLocation}
                    onChange={(e) => setCustomLocation(e.target.value)}
                    placeholder="Location"
                    className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
                  />
                  <input
                    type="url"
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="Apply URL (https://...)"
                    className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
                  />
                </div>
                <textarea
                  rows={4}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Paste job description for AI tailoring..."
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Resume Version ({resumes.length} available)
              </label>
              <select
                value={activeResume.resume_id}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                {resumes.map((r) => (
                  <option key={r.resume_id} value={r.resume_id}>
                    {r.resume_title} (ATS {r.ats_score}/100)
                  </option>
                ))}
              </select>
              {packet?.selectionReason && (
                <p className="text-xs text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 rounded-lg p-2.5">
                  AI Pick: {packet.selectionReason}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={prepLoading || !activeJob}
              onClick={() => void handlePreparePacket()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px]"
            >
              {prepLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing Packet...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>Prepare Application Packet</span>
                </>
              )}
            </button>
          </div>

          {/* Verified Profile Autofill Sheet */}
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                One-Click Autofill Profile Data
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      exportResumeToPdf(activeResume.resume_content, activeResume.resume_title);
                      setStatusMsg('Selected resume PDF downloaded.');
                    } catch (err) {
                      setErrorMsg(getReadableError(err, 'Failed to download PDF.'));
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                >
                  <Download className="w-3 h-3" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => void exportResumeToDocx(activeResume.resume_content, activeResume.resume_title)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                >
                  DOCX
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {autofillFields.map((field) => (
                <div
                  key={field.key}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">{field.label}</div>
                    <div className="text-xs font-medium text-[#111827] dark:text-slate-100 truncate">
                      {field.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(field.key, field.value)}
                    className="p-1.5 text-slate-400 hover:text-[#635BFF] shrink-0"
                    aria-label={`Copy ${field.label}`}
                  >
                    {copiedKey === field.key ? (
                      <Check className="w-3.5 h-3.5 text-[#14B8A6]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Review Cover Letter, Q&A & Explicit Consent Gate */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                  2. Review Cover Letter &amp; Screening Answers
                </h2>
                <p className="text-xs text-slate-500">
                  Edit any generated answer before approving. Items flagged for confirmation need your real details.
                </p>
              </div>
              {clContent && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      exportCoverLetterToPdf(clTitle || 'cover-letter', clContent);
                      setStatusMsg('Cover letter PDF downloaded.');
                    } catch (err) {
                      setErrorMsg(getReadableError(err, 'Failed to download cover letter PDF.'));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                >
                  <FileText className="w-3.5 h-3.5" /> Export Cover Letter PDF
                </button>
              )}
            </div>

            {!packet && !clContent ? (
              <div className="rounded-xl border border-dashed border-[#E5E7EB] dark:border-slate-800 p-10 text-center space-y-2 text-slate-500">
                <Sparkles className="w-7 h-7 text-[#635BFF] mx-auto" />
                <p className="text-sm font-medium text-[#111827] dark:text-white">
                  Click &ldquo;Prepare Application Packet&rdquo; to begin
                </p>
                <p className="text-xs max-w-md mx-auto">
                  Resumify AI will match your best resume version, draft a custom cover letter, and prepare honest answers to common application questions.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Customized Cover Letter
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleCopy('cl', clContent)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                    >
                      {copiedKey === 'cl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'cl' ? 'Copied' : 'Copy Letter'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={clTitle}
                    onChange={(e) => setClTitle(e.target.value)}
                    placeholder="Cover letter title"
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm font-medium"
                  />
                  <textarea
                    rows={8}
                    value={clContent}
                    onChange={(e) => setClContent(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-3.5 text-sm leading-relaxed"
                  />
                </div>

                {/* Common Screening Q&A */}
                {qaList.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Prepared Screening Questions ({qaList.length})
                    </h3>
                    {qaList.map((qa, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-[#111827] dark:text-white">
                            {qa.question}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {qa.requires_user_confirmation && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Verify Detail
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleCopy(`qa-${idx}`, qa.answer)}
                              className="text-slate-400 hover:text-[#635BFF]"
                              aria-label="Copy answer"
                            >
                              {copiedKey === `qa-${idx}` ? (
                                <Check className="w-3.5 h-3.5 text-[#14B8A6]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={qa.answer}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQaList((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, answer: val } : item))
                            );
                          }}
                          className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Application Notes / Follow-Up Reminder
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Personal notes about this application..."
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-3 text-xs"
                  />
                </div>

                {/* Mandatory Consent & Submission Gate */}
                <div className="rounded-xl border border-[#635BFF]/30 bg-[#635BFF]/5 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-[#635BFF] shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong>Human-in-the-Loop Guarantee:</strong> Resumify AI never submits external applications automatically without your review, and never invents credentials or answers.
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="applyStage"
                        checked={markAsApplied}
                        onChange={() => setMarkAsApplied(true)}
                      />
                      <span>Record as <strong>Applied</strong> (opening portal / submitting now)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="applyStage"
                        checked={!markAsApplied}
                        onChange={() => setMarkAsApplied(false)}
                      />
                      <span>Save packet as <strong>Saved</strong> for later</span>
                    </label>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-[#111827] dark:text-white cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={explicitConsent}
                      onChange={(e) => setExplicitConsent(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I have reviewed the selected resume, cover letter, and all screening answers, and confirm everything is accurate and approved by me.
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={!explicitConsent || submitBusy || !activeJob}
                      onClick={() => void handleApproveAndRecord()}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50 min-h-[44px]"
                    >
                      {submitBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ClipboardCheck className="w-4 h-4" />
                      )}
                      <span>
                        {submitBusy
                          ? 'Recording...'
                          : markAsApplied
                            ? 'Approve & Record Application'
                            : 'Approve & Save Packet'}
                      </span>
                    </button>

                    {activeJob && sanitizeHttpUrl(activeJob.apply_url) && (
                      <a
                        href={sanitizeHttpUrl(activeJob.apply_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                        <span>Open Application Portal</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
