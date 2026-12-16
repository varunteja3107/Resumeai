import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Linkedin,
  Loader2,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  analyzeDetailedJobMatchWithAI,
  generateCoverLetterWithAI,
  optimizeLinkedInWithAI,
  scoreAndImproveResumeWithAI,
  type DetailedJobMatchResult,
  type LinkedInOptimizationResult,
  type LinkedInVerificationInfo,
  type ParsedProfilePayload,
  type ResumeAuditResult,
} from '../lib/aiClient';
import { exportCoverLetterToDocx, exportCoverLetterToPdf } from '../lib/exportUtils';
import { copyToClipboard, getReadableError } from '../lib/safeUtils';
import type {
  CareerProfileData,
  CoverLetterDocument,
  JobListing,
  JobMatchDocument,
  ResumeContent,
  ResumeDocument,
  SavedJobDocument,
  ScoreBreakdown,
} from '../types/resume';
import { LinkedInSyncCard } from './LinkedInSyncCard';

export type CareerToolTab = 'score' | 'job-match' | 'cover-letter' | 'linkedin';

interface CareerToolsViewProps {
  initialTab?: CareerToolTab;
  resumes: ResumeDocument[];
  careerProfile?: CareerProfileData | null;
  jobMatches: JobMatchDocument[];
  coverLetters: CoverLetterDocument[];
  savedJobs?: SavedJobDocument[];
  onSaveCareerProfile?: (
    profile: Omit<CareerProfileData, 'profile_id' | 'user_id' | 'created_at' | 'updated_at'>
  ) => Promise<void>;
  onApplyResumePatch: (
    resumeId: string,
    updates: { resume_content?: ResumeContent; ats_score?: number; score_breakdown?: ScoreBreakdown }
  ) => Promise<void>;
  onCreateTailoredResume: (
    sourceResume: ResumeDocument,
    tailoredHeadline: string,
    tailoredSummary: string,
    jobTitle: string
  ) => Promise<void>;
  onSaveJobMatch: (params: {
    resume_id: string;
    job_id?: string;
    job_title: string;
    company_name: string;
    job_description: string;
    match_score: number;
    matching_skills: string[];
    missing_keywords: string[];
    recommendations: string[];
    explanation?: string;
    matched_projects?: string[];
    matched_experience?: string[];
  }) => Promise<void>;
  onSaveCoverLetter: (params: {
    letter_id?: string;
    resume_id?: string;
    title: string;
    target_role: string;
    company_name: string;
    tone: string;
    content: string;
  }) => Promise<void>;
  onDeleteCoverLetter: (letterId: string) => Promise<void>;
  onOpenAutoApply?: (job: JobListing) => void;
  onStartOnboarding: () => void;
}

export const CareerToolsView: React.FC<CareerToolsViewProps> = ({
  initialTab = 'score',
  resumes,
  careerProfile = null,
  jobMatches,
  coverLetters,
  savedJobs = [],
  onSaveCareerProfile,
  onApplyResumePatch,
  onCreateTailoredResume,
  onSaveJobMatch,
  onSaveCoverLetter,
  onDeleteCoverLetter,
  onOpenAutoApply,
  onStartOnboarding,
}) => {
  const [tab, setTab] = useState<CareerToolTab>(initialTab);
  const [selectedResumeId, setSelectedResumeId] = useState<string>(
    resumes[0]?.resume_id || ''
  );

  // Audit & Score state
  const [targetRoleInput, setTargetRoleInput] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<ResumeAuditResult | null>(null);
  const [appliedPatches, setAppliedPatches] = useState<Record<string, boolean>>({});

  // Job Match state
  const [selectedSavedJobId, setSelectedSavedJobId] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchResult, setMatchResult] = useState<DetailedJobMatchResult | null>(null);
  const [tailoringBusy, setTailoringBusy] = useState(false);

  // Cover Letter state
  const [clRole, setClRole] = useState('');
  const [clCompany, setClCompany] = useState('');
  const [clTone, setClTone] = useState('Professional');
  const [clJobDesc, setClJobDesc] = useState('');
  const [clTitle, setClTitle] = useState('');
  const [clContent, setClContent] = useState('');
  const [clActiveId, setClActiveId] = useState<string | undefined>(undefined);
  const [clLoading, setClLoading] = useState(false);

  // LinkedIn state
  const [liLoading, setLiLoading] = useState(false);
  const [liResult, setLiResult] = useState<LinkedInOptimizationResult | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const activeResume =
    resumes.find((r) => r.resume_id === selectedResumeId) || resumes[0] || null;

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3200);
  };

  const handleSyncLinkedInToProfile = async (
    parsed: ParsedProfilePayload,
    verification: LinkedInVerificationInfo
  ) => {
    if (!onSaveCareerProfile) return;
    await onSaveCareerProfile({
      linkedin_url: verification.canonicalUrl || parsed.linkedinUrl || careerProfile?.linkedin_url || '',
      full_name: parsed.fullName || careerProfile?.full_name || '',
      headline: parsed.headline || careerProfile?.headline || '',
      summary: parsed.summary || careerProfile?.summary || '',
      career_preference: careerProfile?.career_preference || 'Software Developer',
      experience_level: careerProfile?.experience_level || 'Entry Level / Student (0-1 yrs)',
      target_role: careerProfile?.target_role || parsed.headline || '',
      education: parsed.education?.length
        ? parsed.education.map((ed, i) => ({
            id: `edu-${Date.now()}-${i}`,
            institution: ed.institution || '',
            degree: ed.degree || '',
            field: ed.field || '',
            startDate: ed.startDate || '',
            endDate: ed.endDate || '',
            gpa: ed.gpa || '',
            highlights: ed.highlights || '',
          }))
        : careerProfile?.education || [],
      experience: parsed.experience?.length
        ? parsed.experience.map((ex, i) => ({
            id: `exp-${Date.now()}-${i}`,
            company: ex.company || '',
            role: ex.role || '',
            location: ex.location || '',
            startDate: ex.startDate || '',
            endDate: ex.endDate || '',
            bullets: ex.bullets?.length ? ex.bullets : [''],
          }))
        : careerProfile?.experience || [],
      skills: parsed.skills?.length ? parsed.skills : careerProfile?.skills || [],
      projects: parsed.projects?.length
        ? parsed.projects.map((p, i) => ({
            id: `proj-${Date.now()}-${i}`,
            name: p.name || '',
            role: p.role || '',
            technologies: p.technologies || '',
            link: p.link || '',
            bullets: p.bullets?.length ? p.bullets : [''],
          }))
        : careerProfile?.projects || [],
      certifications: parsed.certifications?.length
        ? parsed.certifications.map((c, i) => ({
            id: `cert-${Date.now()}-${i}`,
            name: c.name || '',
            issuer: c.issuer || '',
            date: c.date || '',
          }))
        : careerProfile?.certifications || [],
      achievements: parsed.achievements?.length ? parsed.achievements : careerProfile?.achievements || [],
    });
    showStatus('Verified LinkedIn details saved to your Career Profile.');
  };

  if (!activeResume) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <LinkedInSyncCard
          initialLinkedinUrl={careerProfile?.linkedin_url || ''}
          candidateNameHint={careerProfile?.full_name || ''}
          onApplyVerifiedProfile={handleSyncLinkedInToProfile}
          actionLabel="Verify & Save Profile"
        />
        {statusMsg && (
          <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
            {statusMsg}
          </div>
        )}
        <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <h2 className="font-display text-lg font-bold text-[#111827] dark:text-white">
            Ready to turn your profile into a resume?
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Verify your LinkedIn link above to auto-fill your profile details, then generate a tailored ATS resume.
          </p>
          <button
            type="button"
            onClick={onStartOnboarding}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] min-h-[44px]"
          >
            <span>Open Guided Resume Builder</span>
          </button>
        </div>
      </div>
    );
  }

  const handleRunAudit = async () => {
    setAuditLoading(true);
    setErrorMsg('');
    try {
      const res = await scoreAndImproveResumeWithAI({
        resumeContent: activeResume.resume_content,
        targetRole: targetRoleInput.trim() || activeResume.resume_content.personalInfo.headline,
      });
      setAuditResult(res);
      setAppliedPatches({});
      await onApplyResumePatch(activeResume.resume_id, {
        ats_score: res.scoreBreakdown.overall,
        score_breakdown: res.scoreBreakdown,
      });
      showStatus('ATS evaluation completed and saved.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to score resume.'));
    } finally {
      setAuditLoading(false);
    }
  };

  const handleApplyWeakSentence = async (idx: number, original: string, improved: string) => {
    setBusyAction(`sent-${idx}`);
    setErrorMsg('');
    try {
      const nextContent: ResumeContent = {
        ...activeResume.resume_content,
        summary:
          activeResume.resume_content.summary === original
            ? improved
            : activeResume.resume_content.summary,
        experience: activeResume.resume_content.experience.map((exp) => ({
          ...exp,
          bullets: exp.bullets.map((b) => (b === original ? improved : b)),
        })),
        projects: activeResume.resume_content.projects.map((pr) => ({
          ...pr,
          bullets: pr.bullets.map((b) => (b === original ? improved : b)),
        })),
      };
      await onApplyResumePatch(activeResume.resume_id, { resume_content: nextContent });
      setAppliedPatches((p) => ({ ...p, [`sent-${idx}`]: true }));
      showStatus('Updated resume bullet with improved phrasing.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not apply sentence upgrade.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleAddSuggestedSkill = async (skill: string) => {
    if (activeResume.resume_content.skills.includes(skill)) return;
    setBusyAction(`skill-${skill}`);
    setErrorMsg('');
    try {
      const nextContent: ResumeContent = {
        ...activeResume.resume_content,
        skills: [...activeResume.resume_content.skills, skill],
      };
      await onApplyResumePatch(activeResume.resume_id, { resume_content: nextContent });
      showStatus(`Added "${skill}" to resume skills.`);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not add suggested skill.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleAnalyzeJobMatch = async () => {
    if (!jobDescription.trim()) {
      setErrorMsg('Please paste a job description to compare.');
      return;
    }
    setMatchLoading(true);
    setErrorMsg('');
    try {
      const result = await analyzeDetailedJobMatchWithAI({
        resumeContent: activeResume.resume_content,
        jobDescription: jobDescription.trim(),
        jobTitle: jobTitle.trim(),
        companyName: companyName.trim(),
      });
      setMatchResult(result);
      await onSaveJobMatch({
        resume_id: activeResume.resume_id,
        job_id: selectedSavedJobId || undefined,
        job_title: jobTitle.trim() || 'Target Role',
        company_name: companyName.trim() || 'Target Company',
        job_description: jobDescription.trim(),
        match_score: result.matchScore,
        matching_skills: result.matchingSkills,
        missing_keywords: result.missingSkills,
        recommendations: result.recommendations,
        explanation: result.explanation,
        matched_projects: result.matchedProjects,
        matched_experience: result.matchedExperience,
      });
      showStatus('Job match analysis saved.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Job match analysis failed.'));
    } finally {
      setMatchLoading(false);
    }
  };

  const handleCreateTailored = async () => {
    if (!matchResult) return;
    setTailoringBusy(true);
    setErrorMsg('');
    try {
      await onCreateTailoredResume(
        activeResume,
        matchResult.tailoredHeadline,
        matchResult.tailoredSummary,
        jobTitle.trim() || 'Target Role'
      );
      showStatus('Created customized resume version and opened in editor.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not create customized resume.'));
    } finally {
      setTailoringBusy(false);
    }
  };

  const handleGenerateCoverLetter = async () => {
    if (!clRole.trim()) {
      setErrorMsg('Enter the target job title for your cover letter.');
      return;
    }
    setClLoading(true);
    setErrorMsg('');
    try {
      const res = await generateCoverLetterWithAI({
        resumeContent: activeResume.resume_content,
        targetRole: clRole.trim(),
        companyName: clCompany.trim(),
        jobDescription: clJobDesc.trim(),
        tone: clTone,
      });
      setClTitle(res.title || `${clRole.trim()} Cover Letter`);
      setClContent(res.content);
      setClActiveId(undefined);
      await onSaveCoverLetter({
        resume_id: activeResume.resume_id,
        title: res.title || `${clRole.trim()} Cover Letter`,
        target_role: clRole.trim(),
        company_name: clCompany.trim(),
        tone: clTone,
        content: res.content,
      });
      showStatus('Cover letter generated and saved.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Cover letter generation failed.'));
    } finally {
      setClLoading(false);
    }
  };

  const handleSaveCoverLetterEdits = async () => {
    if (!clContent.trim()) {
      setErrorMsg('Cover letter content cannot be empty.');
      return;
    }
    setBusyAction('save-cl');
    setErrorMsg('');
    try {
      await onSaveCoverLetter({
        letter_id: clActiveId,
        resume_id: activeResume.resume_id,
        title: clTitle.trim() || 'Cover Letter',
        target_role: clRole.trim() || 'Target Role',
        company_name: clCompany.trim(),
        tone: clTone,
        content: clContent,
      });
      showStatus('Cover letter saved.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to save cover letter edits.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteCoverLetter = async (letterId: string) => {
    setBusyAction(`del-cl-${letterId}`);
    setErrorMsg('');
    try {
      await onDeleteCoverLetter(letterId);
      if (clActiveId === letterId) {
        setClActiveId(undefined);
      }
      showStatus('Cover letter deleted.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to delete cover letter.'));
    } finally {
      setBusyAction('');
    }
  };

  const handleRunLinkedIn = async () => {
    setLiLoading(true);
    setErrorMsg('');
    try {
      const res = await optimizeLinkedInWithAI({
        resumeContent: activeResume.resume_content,
        targetRole: targetRoleInput.trim(),
      });
      setLiResult(res);
      showStatus('LinkedIn profile suggestions generated.');
    } catch (err) {
      setErrorMsg(getReadableError(err, 'LinkedIn optimization failed.'));
    } finally {
      setLiLoading(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 2000);
    } else {
      setErrorMsg('Clipboard access was blocked by your browser. Please select and copy manually.');
    }
  };

  const scoreObj = auditResult?.scoreBreakdown || activeResume.score_breakdown;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            AI Career Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            ATS scoring, job matching, tailored cover letters, and LinkedIn optimization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500 whitespace-nowrap">Active Resume:</label>
          <select
            value={activeResume.resume_id}
            onChange={(e) => setSelectedResumeId(e.target.value)}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium min-h-[40px]"
          >
            {resumes.map((r) => (
              <option key={r.resume_id} value={r.resume_id}>
                {r.resume_title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tool Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'score', label: 'ATS Score & Improve', icon: Sparkles },
            { id: 'job-match', label: 'Job Match Analyzer', icon: Target },
            { id: 'cover-letter', label: 'Cover Letter Studio', icon: FileText },
            { id: 'linkedin', label: 'LinkedIn Optimizer', icon: Linkedin },
          ] as Array<{ id: CareerToolTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setErrorMsg('');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[42px] ${
              tab === item.id
                ? 'bg-[#635BFF] text-white'
                : 'bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <item.icon className="w-3.5 h-3.5" />
            <span>{item.label}</span>
          </button>
        ))}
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

      {/* TAB A: ATS SCORE & IMPROVEMENT */}
      {tab === 'score' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={targetRoleInput}
                onChange={(e) => setTargetRoleInput(e.target.value)}
                placeholder="Optional target role (e.g. Senior Backend Engineer)"
                className="flex-1 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={auditLoading}
                onClick={() => void handleRunAudit()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px] whitespace-nowrap"
              >
                {auditLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Evaluating...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Run Full AI Score & Audit</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
              {[
                { label: 'Overall Score', val: scoreObj.overall },
                { label: 'ATS Parsing', val: scoreObj.ats },
                { label: 'Keywords', val: scoreObj.keywords },
                { label: 'Formatting', val: scoreObj.formatting },
                { label: 'Content Quality', val: scoreObj.content },
                { label: 'Skills Match', val: scoreObj.skills },
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{m.label}</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">
                    {m.val}
                    <span className="text-xs font-normal text-slate-400">/100</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {auditResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                  Sentence-Level Upgrades
                </h3>
                {auditResult.weakSentences.length === 0 ? (
                  <p className="text-sm text-slate-500">No weak sentences flagged—your phrasing is strong.</p>
                ) : (
                  <div className="space-y-4">
                    {auditResult.weakSentences.map((item, idx) => (
                      <div key={idx} className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
                        <div className="text-xs font-medium text-slate-500">{item.section}</div>
                        <div className="text-xs text-slate-500 line-through">{item.original}</div>
                        <div className="text-sm font-medium text-[#111827] dark:text-white">
                          {item.improved}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">{item.reason}</div>
                        <button
                          type="button"
                          disabled={appliedPatches[`sent-${idx}`] || busyAction === `sent-${idx}`}
                          onClick={() => void handleApplyWeakSentence(idx, item.original, item.improved)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {busyAction === `sent-${idx}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {appliedPatches[`sent-${idx}`]
                              ? 'Applied'
                              : busyAction === `sent-${idx}`
                                ? 'Applying...'
                                : 'Apply Improvement'}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                    Suggested ATS Keywords
                  </h3>
                  <p className="text-xs text-slate-500">Click any keyword you genuinely possess to add it to your skills.</p>
                  <div className="flex flex-wrap gap-2">
                    {auditResult.suggestedKeywords.map((kw) => {
                      const already = activeResume.resume_content.skills.includes(kw);
                      return (
                        <button
                          key={kw}
                          type="button"
                          disabled={already || busyAction === `skill-${kw}`}
                          onClick={() => void handleAddSuggestedSkill(kw)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            already
                              ? 'border-teal-200 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                              : 'border-[#E5E7EB] dark:border-slate-700 hover:border-[#635BFF] text-[#111827] dark:text-slate-200'
                          }`}
                        >
                          {already ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          <span>{kw}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                    Recommendations & Missing Sections
                  </h3>
                  {auditResult.missingSections.length > 0 && (
                    <div className="text-xs text-amber-700 dark:text-amber-300">
                      Missing sections: {auditResult.missingSections.join(', ')}
                    </div>
                  )}
                  <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {auditResult.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB B: JOB DESCRIPTION MATCHER */}
      {tab === 'job-match' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
              Compare Resume to Job Description
            </h2>
            {savedJobs.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-500">Load from Saved Jobs</label>
                <select
                  value={selectedSavedJobId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedSavedJobId(id);
                    const found = savedJobs.find((s) => s.job_id === id);
                    if (found) {
                      setJobTitle(found.job_title);
                      setCompanyName(found.company_name);
                      setJobDescription(found.job_snapshot.description || '');
                    }
                  }}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 px-3.5 py-2 text-xs"
                >
                  <option value="">-- Optional: Pick a saved job --</option>
                  {savedJobs.map((s) => (
                    <option key={s.saved_job_id} value={s.job_id}>
                      {s.job_title} — {s.company_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Job Title (e.g. Cloud Engineer)"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company Name"
                className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
            </div>
            <textarea
              rows={8}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job description here..."
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-sm"
            />
            <button
              type="button"
              disabled={matchLoading}
              onClick={() => void handleAnalyzeJobMatch()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] py-3 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px]"
            >
              {matchLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing Match...</span>
                </>
              ) : (
                <>
                  <Target className="w-4 h-4" />
                  <span>Analyze Job Match</span>
                </>
              )}
            </button>

            {jobMatches.length > 0 && (
              <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-500">Recent Analyses</div>
                {jobMatches.slice(0, 4).map((m) => (
                  <button
                    key={m.match_id}
                    type="button"
                    onClick={() => {
                      setJobTitle(m.job_title);
                      setCompanyName(m.company_name);
                      setJobDescription(m.job_description);
                      setMatchResult({
                        matchScore: m.match_score,
                        explanation: m.explanation || '',
                        matchingSkills: m.matching_skills,
                        missingSkills: m.missing_keywords,
                        matchedProjects: m.matched_projects || [],
                        matchedExperience: m.matched_experience || [],
                        recommendations: m.recommendations,
                        tailoredSummary: activeResume.resume_content.summary,
                        tailoredHeadline: activeResume.resume_content.personalInfo.headline,
                      });
                    }}
                    className="w-full flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0 text-left hover:text-[#635BFF]"
                  >
                    <span className="truncate font-medium text-[#111827] dark:text-slate-200">
                      {m.job_title} {m.company_name ? `· ${m.company_name}` : ''}
                    </span>
                    <span className="font-mono font-semibold text-[#635BFF] tabular-nums">
                      {m.match_score}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            {!matchResult ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-slate-500">
                <Target className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                <p className="mt-3 text-sm">
                  Select a saved job or paste a job description to see your compatibility score, matched projects/experience, and improvement plan.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">Role Compatibility</div>
                    <div className="font-mono text-3xl font-bold text-[#635BFF] tabular-nums">
                      {Math.round(matchResult.matchScore)}%
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onOpenAutoApply && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenAutoApply({
                            job_id: selectedSavedJobId || `match_${Date.now()}`,
                            title: jobTitle.trim() || 'Target Role',
                            company_name: companyName.trim() || 'Target Company',
                            company_logo: '',
                            location: 'Remote',
                            work_mode: 'remote',
                            employment_type: 'full-time',
                            experience_level: 'any',
                            salary_min: null,
                            salary_max: null,
                            salary_currency: 'USD',
                            salary_text: '',
                            skills: matchResult.matchingSkills,
                            description: jobDescription.trim(),
                            requirements: [],
                            apply_url: '',
                            source: 'Manual Import',
                            posted_at: new Date().toISOString(),
                            is_remote: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#635BFF] px-3.5 py-2 text-xs font-semibold text-[#635BFF] hover:bg-[#635BFF]/10 min-h-[40px]"
                      >
                        <span>Prepare AutoApply</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={tailoringBusy}
                      onClick={() => void handleCreateTailored()}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 min-h-[40px]"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{tailoringBusy ? 'Creating...' : 'Create Tailored Resume'}</span>
                    </button>
                  </div>
                </div>

                {matchResult.explanation && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-[#F8FAFC] dark:bg-slate-950 p-3 rounded-lg border border-[#E5E7EB] dark:border-slate-800">
                    {matchResult.explanation}
                  </p>
                )}

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Matching Skills Found
                  </h4>
                  <p className="text-sm text-teal-700 dark:text-teal-300">
                    {matchResult.matchingSkills.join(' · ') || 'None detected yet'}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Missing Skills / Keywords
                  </h4>
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    {matchResult.missingSkills.join(' · ') || 'Great keyword alignment'}
                  </p>
                </div>

                {(matchResult.matchedProjects.length > 0 || matchResult.matchedExperience.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3">
                      <h4 className="text-xs font-semibold text-[#111827] dark:text-white mb-1">
                        Highlighted Projects
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {matchResult.matchedProjects.join(' · ') || 'No direct project overlap'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-3">
                      <h4 className="text-xs font-semibold text-[#111827] dark:text-white mb-1">
                        Highlighted Experience
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {matchResult.matchedExperience.join(' · ') || 'No direct role overlap'}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Tailored Summary Proposal
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-[#F8FAFC] dark:bg-slate-950 p-3 rounded-lg border border-[#E5E7EB] dark:border-slate-800">
                    {matchResult.tailoredSummary}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Actionable Recommendations
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                    {matchResult.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB C: COVER LETTER STUDIO */}
      {tab === 'cover-letter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5">
              <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                Generate Tailored Cover Letter
              </h2>
              <input
                type="text"
                value={clRole}
                onChange={(e) => setClRole(e.target.value)}
                placeholder="Target Role (required)"
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={clCompany}
                  onChange={(e) => setClCompany(e.target.value)}
                  placeholder="Company Name"
                  className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
                />
                <select
                  value={clTone}
                  onChange={(e) => setClTone(e.target.value)}
                  className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="Professional">Professional</option>
                  <option value="Executive">Executive</option>
                  <option value="Enthusiastic">Enthusiastic</option>
                  <option value="Technical">Technical</option>
                </select>
              </div>
              <textarea
                rows={4}
                value={clJobDesc}
                onChange={(e) => setClJobDesc(e.target.value)}
                placeholder="Paste job description (optional)..."
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              />
              <button
                type="button"
                disabled={clLoading}
                onClick={() => void handleGenerateCoverLetter()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px]"
              >
                {clLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Drafting Cover Letter...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Generate Cover Letter</span>
                  </>
                )}
              </button>
            </div>

            {coverLetters.length > 0 && (
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500">Saved Cover Letters</h3>
                {coverLetters.map((cl) => (
                  <div
                    key={cl.letter_id}
                    className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setClActiveId(cl.letter_id);
                        setClTitle(cl.title);
                        setClRole(cl.target_role);
                        setClCompany(cl.company_name);
                        setClTone(cl.tone);
                        setClContent(cl.content);
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-sm font-medium text-[#111827] dark:text-white truncate">
                        {cl.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {cl.company_name || cl.target_role} · {cl.tone}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction === `del-cl-${cl.letter_id}`}
                      onClick={() => void handleDeleteCoverLetter(cl.letter_id)}
                      className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-50"
                      aria-label="Delete cover letter"
                    >
                      {busyAction === `del-cl-${cl.letter_id}` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                value={clTitle}
                onChange={(e) => setClTitle(e.target.value)}
                placeholder="Cover Letter Title"
                className="font-display font-semibold text-base bg-transparent border-b border-transparent focus:border-[#635BFF] focus:outline-none flex-1 min-w-[180px]"
              />
              {clContent && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction === 'save-cl'}
                    onClick={() => void handleSaveCoverLetterEdits()}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium disabled:opacity-50"
                  >
                    {busyAction === 'save-cl' ? 'Saving...' : 'Save Edits'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        exportCoverLetterToPdf(clTitle || 'cover-letter', clContent);
                        showStatus('Cover letter PDF downloaded.');
                      } catch (err) {
                        setErrorMsg(getReadableError(err, 'Failed to export cover letter PDF.'));
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#635BFF] text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    type="button"
                    disabled={busyAction === 'docx-cl'}
                    onClick={async () => {
                      setBusyAction('docx-cl');
                      try {
                        await exportCoverLetterToDocx(clTitle || 'cover-letter', clContent);
                        showStatus('Cover letter DOCX downloaded.');
                      } catch (err) {
                        setErrorMsg(getReadableError(err, 'Failed to export cover letter DOCX.'));
                      } finally {
                        setBusyAction('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium disabled:opacity-50"
                  >
                    {busyAction === 'docx-cl' ? '...' : 'DOCX'}
                  </button>
                </div>
              )}
            </div>

            <textarea
              rows={16}
              value={clContent}
              onChange={(e) => setClContent(e.target.value)}
              placeholder="Your generated cover letter will appear here for editing and export..."
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-4 text-sm leading-relaxed"
            />
          </div>
        </div>
      )}

      {/* TAB D: LINKEDIN PROFILE VERIFIER & OPTIMIZER */}
      {tab === 'linkedin' && (
        <div className="space-y-6">
          <LinkedInSyncCard
            initialLinkedinUrl={
              careerProfile?.linkedin_url || activeResume.resume_content.personalInfo.linkedinUrl || ''
            }
            candidateNameHint={
              careerProfile?.full_name || activeResume.resume_content.personalInfo.fullName || ''
            }
            onApplyVerifiedProfile={handleSyncLinkedInToProfile}
            actionLabel="Verify & Auto-Fill Profile"
          />

          <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
                Optimize Your LinkedIn Profile from &ldquo;{activeResume.resume_title}&rdquo;
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Generates headline ideas, a first-person About section, skill tags, and polished project summaries.
              </p>
            </div>
            <button
              type="button"
              disabled={liLoading}
              onClick={() => void handleRunLinkedIn()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px] whitespace-nowrap"
            >
              {liLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Optimizing...</span>
                </>
              ) : (
                <>
                  <Linkedin className="w-4 h-4" />
                  <span>Generate LinkedIn Copy</span>
                </>
              )}
            </button>
          </div>

          {liResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                    Headline Options
                  </h3>
                  {liResult.headlines.map((hl, i) => (
                    <div key={i} className="flex items-start justify-between gap-2 p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800">
                      <span className="text-sm text-[#111827] dark:text-slate-100">{hl}</span>
                      <button
                        type="button"
                        onClick={() => void copyText(`hl-${i}`, hl)}
                        className="p-1.5 text-slate-400 hover:text-[#635BFF] shrink-0"
                        aria-label="Copy headline"
                      >
                        {copiedKey === `hl-${i}` ? <Check className="w-4 h-4 text-[#14B8A6]" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                    Recommended LinkedIn Skills
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {liResult.suggestedSkills.join(' · ')}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                      Optimized About Section
                    </h3>
                    <button
                      type="button"
                      onClick={() => void copyText('about', liResult.aboutSection)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                    >
                      {copiedKey === 'about' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'about' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                    {liResult.aboutSection}
                  </p>
                </div>

                {liResult.projectDescriptions.length > 0 && (
                  <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                    <h3 className="font-display text-sm font-semibold text-[#111827] dark:text-white">
                      Enhanced Project Descriptions
                    </h3>
                    {liResult.projectDescriptions.map((proj, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800">
                        <div className="text-xs font-semibold text-[#111827] dark:text-white">{proj.name}</div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{proj.improvedDescription}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
