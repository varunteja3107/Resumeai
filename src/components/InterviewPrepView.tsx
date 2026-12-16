import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  generateInterviewPrepWithAI,
  type InterviewPrepResult,
} from '../lib/aiClient';
import { getReadableError, sanitizeHttpUrl } from '../lib/safeUtils';
import type {
  InterviewScheduleDocument,
  JobApplicationDocument,
  ResumeDocument,
} from '../types/resume';

interface InterviewPrepViewProps {
  resumes: ResumeDocument[];
  applications: JobApplicationDocument[];
  interviews: InterviewScheduleDocument[];
  initialApplication?: JobApplicationDocument | null;
  onCreateInterview: (
    params: Omit<InterviewScheduleDocument, 'interview_id' | 'user_id' | 'created_at' | 'updated_at'>
  ) => Promise<void>;
  onUpdateInterview: (
    interviewId: string,
    updates: Partial<Pick<InterviewScheduleDocument, 'status' | 'scheduled_at' | 'notes'>>
  ) => Promise<void>;
  onDeleteInterview: (interviewId: string) => Promise<void>;
  onStartOnboarding: () => void;
}

export const InterviewPrepView: React.FC<InterviewPrepViewProps> = ({
  resumes,
  applications,
  interviews,
  initialApplication,
  onCreateInterview,
  onUpdateInterview,
  onDeleteInterview,
  onStartOnboarding,
}) => {
  const [selectedResumeId, setSelectedResumeId] = useState(resumes[0]?.resume_id || '');
  const [selectedAppId, setSelectedAppId] = useState(initialApplication?.application_id || '');
  const [companyName, setCompanyName] = useState(initialApplication?.company_name || '');
  const [jobTitle, setJobTitle] = useState(initialApplication?.job_title || '');
  const [roundName, setRoundName] = useState('Technical & Behavioral Screen');
  const [jobDescription, setJobDescription] = useState('');

  // Schedule form state
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 16)
  );
  const [mode, setMode] = useState<InterviewScheduleDocument['mode']>('Video');
  const [meetingLink, setMeetingLink] = useState('');
  const [interviewer, setInterviewer] = useState('');
  const [schedBusy, setSchedBusy] = useState(false);

  // Coach state
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepResult, setPrepResult] = useState<InterviewPrepResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (initialApplication) {
      setSelectedAppId(initialApplication.application_id);
      setCompanyName(initialApplication.company_name);
      setJobTitle(initialApplication.job_title);
    }
  }, [initialApplication]);

  useEffect(() => {
    if (!selectedResumeId && resumes[0]?.resume_id) {
      setSelectedResumeId(resumes[0].resume_id);
    }
  }, [resumes, selectedResumeId]);

  const activeResume = resumes.find((r) => r.resume_id === selectedResumeId) || resumes[0] || null;

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !jobTitle.trim()) {
      setErrorMsg('Company name and job title are required to schedule an interview.');
      return;
    }
    const cleanLink = sanitizeHttpUrl(meetingLink);
    if (meetingLink.trim() && !cleanLink) {
      setErrorMsg('Please enter a valid http:// or https:// meeting link.');
      return;
    }
    setSchedBusy(true);
    setErrorMsg('');
    try {
      await onCreateInterview({
        application_id: selectedAppId,
        company_name: companyName.trim(),
        job_title: jobTitle.trim(),
        round_name: roundName.trim() || 'Interview Round',
        scheduled_at: scheduledDate || new Date().toISOString().slice(0, 16),
        mode,
        meeting_link: cleanLink,
        interviewer: interviewer.trim(),
        notes: '',
        status: 'Scheduled',
      });
      setMeetingLink('');
      setInterviewer('');
      showToast('Interview added to your schedule.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not schedule interview.'));
    } finally {
      setSchedBusy(false);
    }
  };

  const handleGeneratePrep = async () => {
    if (!activeResume) {
      setErrorMsg('Create a resume first so AI can tailor STAR answers to your real projects and roles.');
      return;
    }
    if (!jobTitle.trim()) {
      setErrorMsg('Enter a job title to generate interview questions.');
      return;
    }
    setPrepLoading(true);
    setErrorMsg('');
    try {
      const res = await generateInterviewPrepWithAI({
        resumeContent: activeResume.resume_content,
        jobTitle: jobTitle.trim(),
        companyName: companyName.trim(),
        jobDescription: jobDescription.trim(),
        roundName: roundName.trim(),
      });
      setPrepResult(res);
      showToast('Personalized interview guide ready.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to generate interview guide.'));
    } finally {
      setPrepLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
          Interview Preparation
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage upcoming interview rounds and practice role-specific STAR answers grounded in your real experience.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scheduler + Upcoming List */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleScheduleSubmit}
            className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
              Schedule &amp; Target Role
            </h2>

            {applications.length > 0 && (
              <select
                value={selectedAppId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedAppId(id);
                  const found = applications.find((a) => a.application_id === id);
                  if (found) {
                    setCompanyName(found.company_name);
                    setJobTitle(found.job_title);
                  }
                }}
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-xs"
              >
                <option value="">-- Optional: Link tracked application --</option>
                {applications.map((a) => (
                  <option key={a.application_id} value={a.application_id}>
                    {a.job_title} — {a.company_name} ({a.status})
                  </option>
                ))}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Job Title *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company Name *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                placeholder="Round (e.g. System Design)"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as InterviewScheduleDocument['mode'])}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              >
                <option value="Video">Video Call</option>
                <option value="Phone">Phone Screen</option>
                <option value="Technical Assessment">Technical Assessment</option>
                <option value="On-site">On-site</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="datetime-local"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-xs"
              />
              <input
                type="text"
                value={interviewer}
                onChange={(e) => setInterviewer(e.target.value)}
                placeholder="Interviewer (optional)"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>

            <input
              type="url"
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="Meeting Link (https://..., optional)"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
            />

            <button
              type="submit"
              disabled={schedBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-4 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#635BFF]" />
              <span>{schedBusy ? 'Saving...' : 'Save Interview Schedule'}</span>
            </button>
          </form>

          {/* Upcoming Interviews */}
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
              Scheduled Interviews ({interviews.length})
            </h3>
            {interviews.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming interviews scheduled yet.</p>
            ) : (
              <div className="space-y-3">
                {interviews.map((item) => {
                  const link = sanitizeHttpUrl(item.meeting_link);
                  return (
                    <div
                      key={item.interview_id}
                      className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#111827] dark:text-white">
                            {item.job_title} · {item.company_name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.round_name} ({item.mode})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onDeleteInterview(item.interview_id)}
                          className="text-slate-400 hover:text-red-600"
                          aria-label="Delete interview"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#635BFF]" />
                          {new Date(item.scheduled_at).toLocaleString()}
                        </span>
                        <select
                          value={item.status}
                          onChange={(e) =>
                            void onUpdateInterview(item.interview_id, {
                              status: e.target.value as InterviewScheduleDocument['status'],
                            })
                          }
                          className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px]"
                        >
                          <option value="Scheduled">Scheduled</option>
                          <option value="Completed">Completed</option>
                          <option value="Rescheduled">Rescheduled</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCompanyName(item.company_name);
                            setJobTitle(item.job_title);
                            setRoundName(item.round_name);
                          }}
                          className="text-[11px] font-semibold text-[#635BFF] hover:underline"
                        >
                          Load into AI Coach
                        </button>
                        {link && (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14B8A6] hover:underline"
                          >
                            <span>Join Link</span>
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

        {/* Right: AI Interview Coach */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                  AI Interview Coach (STAR Grounded in Your Resume)
                </h2>
                <p className="text-xs text-slate-500">
                  Generates technical &amp; behavioral questions plus answer outlines strictly referencing your real background.
                </p>
              </div>
              {resumes.length > 0 && (
                <select
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3 py-1.5 text-xs max-w-[200px]"
                >
                  {resumes.map((r) => (
                    <option key={r.resume_id} value={r.resume_id}>
                      {r.resume_title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!activeResume ? (
              <div className="rounded-xl border border-dashed border-[#E5E7EB] dark:border-slate-800 p-6 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Create a resume first so interview answers reference your actual experience and projects.
                </p>
                <button
                  type="button"
                  onClick={onStartOnboarding}
                  className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white"
                >
                  Build Resume
                </button>
              </div>
            ) : (
              <>
                <textarea
                  rows={3}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Optional: Paste job description or focus topics to tailor questions..."
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
                <button
                  type="button"
                  disabled={prepLoading}
                  onClick={() => void handleGeneratePrep()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-3 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px]"
                >
                  {prepLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating Role-Specific Questions...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate Interview Questions &amp; STAR Answers</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {prepResult && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                  Technical &amp; Role Questions
                </h3>
                <div className="space-y-3">
                  {prepResult.technicalQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#635BFF]">
                          {q.focusArea}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-[#111827] dark:text-white">
                        {q.question}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <strong>Suggested Outline:</strong> {q.starOutline}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                  Behavioral STAR Prompts
                </h3>
                <div className="space-y-3">
                  {prepResult.behavioralQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-4 space-y-1.5"
                    >
                      <p className="text-sm font-semibold text-[#111827] dark:text-white">
                        {q.question}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {q.starOutline}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <MessageSquare className="w-3.5 h-3.5 text-[#635BFF]" /> Smart Questions to Ask
                  </h4>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {prepResult.questionsToAsk.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                  <h4 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" /> Pre-Interview Checklist
                  </h4>
                  <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {prepResult.prepChecklist.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
