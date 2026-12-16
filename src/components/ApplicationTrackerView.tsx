import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Columns,
  Copy,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Mail,
  Plus,
  Table as TableIcon,
  Trash2,
  X,
} from 'lucide-react';
import { askCareerAssistantWithAI } from '../lib/aiClient';
import { copyToClipboard, getReadableError, sanitizeHttpUrl } from '../lib/safeUtils';
import type {
  ApplicationDocumentRecord,
  ApplicationHistoryDocument,
  ApplicationStage,
  CareerProfileData,
  JobApplicationDocument,
  ResumeDocument,
} from '../types/resume';

export const APPLICATION_STAGES: ApplicationStage[] = [
  'Saved',
  'Applied',
  'Assessment',
  'Interview',
  'Shortlisted',
  'Rejected',
  'Offer Received',
];

const STAGE_COLORS: Record<ApplicationStage, string> = {
  Saved: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Applied: 'bg-indigo-50 text-[#635BFF] dark:bg-indigo-950/50 dark:text-indigo-300',
  Assessment: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  Interview: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  Shortlisted: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
  Rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
  'Offer Received': 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
};

const BAR_COLORS: Record<ApplicationStage, string> = {
  Saved: 'bg-slate-400',
  Applied: 'bg-[#635BFF]',
  Assessment: 'bg-sky-500',
  Interview: 'bg-amber-500',
  Shortlisted: 'bg-[#14B8A6]',
  Rejected: 'bg-rose-400',
  'Offer Received': 'bg-emerald-500',
};

interface ApplicationTrackerViewProps {
  applications: JobApplicationDocument[];
  history: ApplicationHistoryDocument[];
  documents: ApplicationDocumentRecord[];
  resumes: ResumeDocument[];
  careerProfile: CareerProfileData | null;
  onCreateApplication: (params: {
    company_name: string;
    job_title: string;
    location: string;
    apply_url: string;
    resume_id: string;
    resume_title: string;
    status: ApplicationStage;
    applied_date: string;
    follow_up_date: string;
    notes: string;
  }) => Promise<void>;
  onUpdateApplication: (
    applicationId: string,
    updates: {
      status?: ApplicationStage;
      resume_id?: string;
      resume_title?: string;
      applied_date?: string;
      next_interview_date?: string;
      follow_up_date?: string;
      notes?: string;
    },
    previousStage?: ApplicationStage,
    historyNote?: string
  ) => Promise<void>;
  onDeleteApplication: (applicationId: string) => Promise<void>;
  onSaveFollowUpDocument: (params: {
    application_id: string;
    job_id: string;
    title: string;
    content: string;
  }) => Promise<void>;
  onScheduleInterviewForApp: (app: JobApplicationDocument) => void;
}

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  applications,
  history,
  documents,
  resumes,
  careerProfile,
  onCreateApplication,
  onUpdateApplication,
  onDeleteApplication,
  onSaveFollowUpDocument,
  onScheduleInterviewForApp,
}) => {
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [stageFilter, setStageFilter] = useState<ApplicationStage | 'All'>('All');
  const [selectedApp, setSelectedApp] = useState<JobApplicationDocument | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Modal state
  const [newCompany, setNewCompany] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newLocation, setNewLocation] = useState('Remote');
  const [newUrl, setNewUrl] = useState('');
  const [newStatus, setNewStatus] = useState<ApplicationStage>('Applied');
  const [newResumeId, setNewResumeId] = useState(resumes[0]?.resume_id || '');
  const [newFollowUp, setNewFollowUp] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  // Detail Drawer editable fields
  const [editNotes, setEditNotes] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editInterviewDate, setEditInterviewDate] = useState('');
  const [detailBusy, setDetailBusy] = useState('');
  const [followUpEmail, setFollowUpEmail] = useState<{ subject: string; body: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  const openDetail = (app: JobApplicationDocument) => {
    setSelectedApp(app);
    setEditNotes(app.notes || '');
    setEditFollowUp(app.follow_up_date || '');
    setEditInterviewDate(app.next_interview_date || '');
    setFollowUpEmail(null);
  };

  const stageCounts = useMemo(() => {
    const counts: Record<ApplicationStage, number> = {
      Saved: 0,
      Applied: 0,
      Assessment: 0,
      Interview: 0,
      Shortlisted: 0,
      Rejected: 0,
      'Offer Received': 0,
    };
    for (const app of applications) {
      counts[app.status] = (counts[app.status] || 0) + 1;
    }
    return counts;
  }, [applications]);

  const maxStageCount = Math.max(1, ...Object.values(stageCounts));
  const filteredApps =
    stageFilter === 'All'
      ? applications
      : applications.filter((a) => a.status === stageFilter);

  const activeInterviewsAndOffers =
    stageCounts.Interview + stageCounts.Shortlisted + stageCounts['Offer Received'];
  const appliedTotal = applications.filter((a) => a.status !== 'Saved').length;
  const responseRate =
    appliedTotal > 0
      ? Math.round(
          ((stageCounts.Assessment +
            stageCounts.Interview +
            stageCounts.Shortlisted +
            stageCounts['Offer Received']) /
            appliedTotal) *
            100
        )
      : 0;

  const selectedHistory = selectedApp
    ? history.filter((h) => h.application_id === selectedApp.application_id)
    : [];
  const selectedDocs = selectedApp
    ? documents.filter((d) => d.application_id === selectedApp.application_id)
    : [];

  const handleStageChange = async (app: JobApplicationDocument, nextStage: ApplicationStage) => {
    if (app.status === nextStage) return;
    setDetailBusy(`stage-${app.application_id}`);
    setErrorMsg('');
    try {
      await onUpdateApplication(
        app.application_id,
        {
          status: nextStage,
          applied_date:
            nextStage === 'Applied' && !app.applied_date
              ? new Date().toISOString().slice(0, 10)
              : app.applied_date,
        },
        app.status
      );
      if (selectedApp?.application_id === app.application_id) {
        setSelectedApp((prev) => (prev ? { ...prev, status: nextStage } : null));
      }
      showToast(`Moved to ${nextStage}.`);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not update application stage.'));
    } finally {
      setDetailBusy('');
    }
  };

  const handleSaveDetailNotes = async () => {
    if (!selectedApp) return;
    setDetailBusy('save-details');
    setErrorMsg('');
    try {
      await onUpdateApplication(selectedApp.application_id, {
        notes: editNotes,
        follow_up_date: editFollowUp,
        next_interview_date: editInterviewDate,
      });
      setSelectedApp((prev) =>
        prev
          ? {
              ...prev,
              notes: editNotes,
              follow_up_date: editFollowUp,
              next_interview_date: editInterviewDate,
            }
          : null
      );
      showToast('Application notes and reminders saved.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to save application notes.'));
    } finally {
      setDetailBusy('');
    }
  };

  const handleGenerateFollowUp = async () => {
    if (!selectedApp) return;
    setDetailBusy('follow-up');
    setErrorMsg('');
    try {
      const usedResume = resumes.find((r) => r.resume_id === selectedApp.resume_id) || resumes[0];
      const res = await askCareerAssistantWithAI({
        mode: 'follow-up-email',
        message: `Write a polite, concise professional follow-up email for the ${selectedApp.job_title} role at ${selectedApp.company_name} (current stage: ${selectedApp.status}, applied: ${selectedApp.applied_date || 'recently'}).`,
        careerProfile: careerProfile as unknown as Record<string, unknown>,
        resumeContent: usedResume?.resume_content || null,
        targetJob: {
          title: selectedApp.job_title,
          company_name: selectedApp.company_name,
          status: selectedApp.status,
        },
      });
      const subject = res.followUpEmailSubject || `Following up: ${selectedApp.job_title} Application`;
      const body = res.followUpEmailBody || res.reply;
      setFollowUpEmail({ subject, body });
      await onSaveFollowUpDocument({
        application_id: selectedApp.application_id,
        job_id: selectedApp.job_id,
        title: subject,
        content: `Subject: ${subject}\n\n${body}`,
      });
      showToast('Follow-up email drafted and saved to application documents.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not draft follow-up email.'));
    } finally {
      setDetailBusy('');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newTitle.trim()) {
      setErrorMsg('Company name and job title are required.');
      return;
    }
    const cleanUrl = sanitizeHttpUrl(newUrl);
    if (newUrl.trim() && !cleanUrl) {
      setErrorMsg('Please provide a valid http:// or https:// URL.');
      return;
    }
    setAddBusy(true);
    setErrorMsg('');
    try {
      const chosenResume = resumes.find((r) => r.resume_id === newResumeId) || resumes[0];
      await onCreateApplication({
        company_name: newCompany.trim(),
        job_title: newTitle.trim(),
        location: newLocation.trim(),
        apply_url: cleanUrl,
        resume_id: chosenResume?.resume_id || '',
        resume_title: chosenResume?.resume_title || '',
        status: newStatus,
        applied_date: newStatus !== 'Saved' ? new Date().toISOString().slice(0, 10) : '',
        follow_up_date: newFollowUp,
        notes: newNotes.trim(),
      });
      setShowAddModal(false);
      setNewCompany('');
      setNewTitle('');
      setNewUrl('');
      setNewFollowUp('');
      setNewNotes('');
      showToast('Application added to tracker.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to add application.'));
    } finally {
      setAddBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            Application Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track every stage from Saved to Offer Received across Kanban and Table views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'kanban'
                  ? 'bg-[#635BFF] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'table'
                  ? 'bg-[#635BFF] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Application</span>
          </button>
        </div>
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

      {/* Pipeline Summary & Visual Progress Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-slate-500">Total Tracked</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
              {applications.length}
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-slate-500">Submitted</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#635BFF] tabular-nums">
              {appliedTotal}
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-slate-500">Interviews / Offers</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#14B8A6] tabular-nums">
              {activeInterviewsAndOffers}
            </div>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-slate-500">Response Rate</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
              {responseRate}%
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
              Application Funnel by Stage
            </h2>
            {viewMode === 'table' && (
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as ApplicationStage | 'All')}
                className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
              >
                <option value="All">All Stages</option>
                {APPLICATION_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            {APPLICATION_STAGES.map((stage) => {
              const count = stageCounts[stage];
              const pct = Math.round((count / maxStageCount) * 100);
              return (
                <div key={stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">{stage}</span>
                    <span className="font-mono font-semibold text-[#111827] dark:text-white tabular-nums">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${BAR_COLORS[stage]}`}
                      style={{ width: `${count === 0 ? 0 : Math.max(8, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Kanban or Table View */}
      {applications.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
            No tracked applications yet
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Save roles from Find Jobs, approve an AutoApply packet, or click &ldquo;Add Application&rdquo; above.
          </p>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {APPLICATION_STAGES.map((stage) => {
            const items = applications.filter((a) => a.status === stage);
            return (
              <div
                key={stage}
                className="w-72 shrink-0 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col max-h-[620px]"
              >
                <div className="px-4 py-3 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${STAGE_COLORS[stage]}`}>
                    {stage}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{items.length}</span>
                </div>

                <div className="p-3 space-y-3 overflow-y-auto flex-1">
                  {items.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">No applications</div>
                  ) : (
                    items.map((app) => (
                      <div
                        key={app.application_id}
                        className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3.5 space-y-2.5"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => openDetail(app)}
                            className="text-left font-display text-sm font-semibold text-[#111827] dark:text-white hover:text-[#635BFF] line-clamp-2"
                          >
                            {app.job_title}
                          </button>
                          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            {app.company_name}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          {app.resume_title && <div className="truncate">Resume: {app.resume_title}</div>}
                          {app.applied_date && <div>Applied: {app.applied_date}</div>}
                          {app.next_interview_date && (
                            <div className="text-amber-700 dark:text-amber-300 font-medium">
                              Interview: {app.next_interview_date}
                            </div>
                          )}
                          {app.follow_up_date && (
                            <div className="text-[#635BFF]">Follow-up: {app.follow_up_date}</div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
                          <select
                            value={app.status}
                            disabled={detailBusy === `stage-${app.application_id}`}
                            onChange={(e) =>
                              void handleStageChange(app, e.target.value as ApplicationStage)
                            }
                            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] flex-1"
                            aria-label={`Stage for ${app.job_title}`}
                          >
                            {APPLICATION_STAGES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openDetail(app)}
                            className="text-[11px] font-semibold text-[#635BFF] hover:underline shrink-0"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4">Role &amp; Company</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">Resume Used</th>
                <th className="py-3 px-4">Applied</th>
                <th className="py-3 px-4">Interview / Follow-Up</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-slate-800 text-xs">
              {filteredApps.map((app) => (
                <tr key={app.application_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => openDetail(app)}
                      className="font-semibold text-[#111827] dark:text-white hover:text-[#635BFF] text-left"
                    >
                      {app.job_title}
                    </button>
                    <div className="text-slate-500">{app.company_name}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={app.status}
                      onChange={(e) => void handleStageChange(app, e.target.value as ApplicationStage)}
                      className={`rounded-lg px-2 py-1 text-xs font-semibold border border-transparent ${STAGE_COLORS[app.status]}`}
                    >
                      {APPLICATION_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                    {app.resume_title || '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-500">{app.applied_date || 'Not yet'}</td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {app.next_interview_date ? (
                      <div className="text-amber-700 dark:text-amber-300">Int: {app.next_interview_date}</div>
                    ) : null}
                    {app.follow_up_date ? (
                      <div className="text-[#635BFF]">F/U: {app.follow_up_date}</div>
                    ) : !app.next_interview_date ? (
                      '—'
                    ) : null}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openDetail(app)}
                      className="text-xs font-semibold text-[#635BFF] hover:underline mr-3"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteApplication(app.application_id)}
                      className="text-slate-400 hover:text-red-600 align-middle"
                      aria-label="Delete application"
                    >
                      <Trash2 className="w-4 h-4 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Application Detail Drawer / Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-end">
          <div className="w-full max-w-xl h-full bg-white dark:bg-slate-900 border-l border-[#E5E7EB] dark:border-slate-800 p-6 overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#111827] dark:text-white">
                  {selectedApp.job_title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {selectedApp.company_name} {selectedApp.location ? `· ${selectedApp.location}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Close application drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500">Current Stage</label>
                <select
                  value={selectedApp.status}
                  onChange={(e) =>
                    void handleStageChange(selectedApp, e.target.value as ApplicationStage)
                  }
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3 py-2 text-sm font-medium"
                >
                  {APPLICATION_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500">Resume Version Used</label>
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 px-3 py-2 text-sm truncate">
                  {selectedApp.resume_title || 'Not specified'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500">Next Interview Date</label>
                <input
                  type="date"
                  value={editInterviewDate}
                  onChange={(e) => setEditInterviewDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500">Follow-Up Reminder Date</label>
                <input
                  type="date"
                  value={editFollowUp}
                  onChange={(e) => setEditFollowUp(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Notes &amp; Contacts</label>
              <textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Recruiter name, compensation notes, interview topics..."
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={detailBusy === 'save-details'}
                  onClick={() => void handleSaveDetailNotes()}
                  className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50"
                >
                  {detailBusy === 'save-details' ? 'Saving...' : 'Save Notes & Dates'}
                </button>
                <button
                  type="button"
                  onClick={() => onScheduleInterviewForApp(selectedApp)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#14B8A6]" />
                  <span>Schedule &amp; Prep Interview</span>
                </button>
                <button
                  type="button"
                  disabled={detailBusy === 'follow-up'}
                  onClick={() => void handleGenerateFollowUp()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {detailBusy === 'follow-up' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mail className="w-3.5 h-3.5 text-[#635BFF]" />
                  )}
                  <span>AI Follow-Up Email</span>
                </button>
                {sanitizeHttpUrl(selectedApp.apply_url) && (
                  <a
                    href={sanitizeHttpUrl(selectedApp.apply_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
                  >
                    <span>Job Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {followUpEmail && (
              <div className="rounded-xl border border-[#635BFF]/30 bg-[#635BFF]/5 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827] dark:text-white">
                    Drafted Follow-Up Email
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(
                        `Subject: ${followUpEmail.subject}\n\n${followUpEmail.body}`
                      );
                      if (ok) {
                        setCopiedEmail(true);
                        window.setTimeout(() => setCopiedEmail(false), 1800);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF]"
                  >
                    {copiedEmail ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedEmail ? 'Copied' : 'Copy Email'}</span>
                  </button>
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Subject: {followUpEmail.subject}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                  {followUpEmail.body}
                </p>
              </div>
            )}

            {/* Attached Documents */}
            {selectedDocs.length > 0 && (
              <div className="space-y-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <FileText className="w-3.5 h-3.5" /> Application Documents ({selectedDocs.length})
                </h3>
                <div className="space-y-2">
                  {selectedDocs.map((docItem) => (
                    <div
                      key={docItem.doc_id}
                      className="rounded-lg border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-3 space-y-1"
                    >
                      <div className="text-xs font-semibold text-[#111827] dark:text-white">
                        {docItem.title}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-line max-h-28 overflow-y-auto">
                        {docItem.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Stage History Timeline */}
            <div className="space-y-2">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <History className="w-3.5 h-3.5" /> Stage History
              </h3>
              {selectedHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No stage transitions recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {selectedHistory.map((item) => (
                    <div
                      key={item.history_id}
                      className="flex items-start justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <div>
                        <span className="font-semibold text-[#111827] dark:text-white">
                          {item.from_stage ? `${item.from_stage} → ${item.to_stage}` : item.to_stage}
                        </span>
                        {item.note && <div className="text-[11px] text-slate-500">{item.note}</div>}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  const id = selectedApp.application_id;
                  setSelectedApp(null);
                  await onDeleteApplication(id);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Application</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Application Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#111827] dark:text-white">
                Add Tracked Application
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Job Title *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company Name *"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="Location"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as ApplicationStage)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              >
                {APPLICATION_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={newResumeId}
                onChange={(e) => setNewResumeId(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              >
                <option value="">No resume linked</option>
                {resumes.map((r) => (
                  <option key={r.resume_id} value={r.resume_id}>
                    {r.resume_title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newFollowUp}
                onChange={(e) => setNewFollowUp(e.target.value)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="Job Posting URL (optional)"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Notes..."
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addBusy}
                className="rounded-xl bg-[#635BFF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60"
              >
                {addBusy ? 'Saving...' : 'Add Application'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
