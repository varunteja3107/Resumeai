import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Linkedin,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Wand2,
} from 'lucide-react';
import { RESUME_TEMPLATES } from '../data/templates';
import {
  generateResumeWithAI,
  parseCareerProfileWithAI,
  verifyAndAnalyzeLinkedInWithAI,
  type LinkedInVerificationInfo,
  type ParsedProfilePayload,
} from '../lib/aiClient';
import { extractUploadInput } from '../lib/exportUtils';
import { getReadableError } from '../lib/safeUtils';
import type {
  CareerPreference,
  CareerProfileData,
  CertificationItem,
  EducationItem,
  ExperienceItem,
  ExperienceLevel,
  ProjectItem,
  ResumeContent,
  ResumeVersionType,
  ScoreBreakdown,
} from '../types/resume';

interface OnboardingWizardProps {
  userId: string;
  userEmail: string;
  userName: string;
  existingProfile: CareerProfileData | null;
  onComplete: (params: {
    profile: Omit<CareerProfileData, 'profile_id' | 'user_id' | 'created_at' | 'updated_at'>;
    resumeTitle: string;
    versionType: ResumeVersionType;
    templateId: string;
    content: ResumeContent;
    scoreBreakdown: ScoreBreakdown;
  }) => Promise<void>;
  onCancel: () => void;
}

const CAREER_PREFERENCES: CareerPreference[] = [
  'Student / Fresher',
  'Software Developer',
  'AI/ML Engineer',
  'Data Analyst',
  'Cybersecurity Engineer',
  'Web Developer',
  'Cloud Engineer',
  'Internship Applicant',
  'Experienced Professional',
];

const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  'Entry Level / Student (0-1 yrs)',
  'Early Career (1-3 yrs)',
  'Mid-Level (3-6 yrs)',
  'Senior / Lead (6-10 yrs)',
  'Staff / Executive (10+ yrs)',
];

const VERSION_OPTIONS: Array<{ id: ResumeVersionType; label: string; desc: string }> = [
  { id: 'ats', label: 'ATS-Friendly Resume', desc: 'Clean single-column keyword priority for parser accuracy.' },
  { id: 'modern', label: 'Modern Professional', desc: 'Balanced contemporary structure with clear visual hierarchy.' },
  { id: 'fresher', label: 'Fresher Resume', desc: 'Highlights education, coursework, projects, and core skills.' },
  { id: 'technical', label: 'Technical Resume', desc: 'Spotlight on engineering stack, systems, and architecture.' },
  { id: 'academic', label: 'Academic CV', desc: 'Structured for research, teaching, labs, and publications.' },
  { id: 'internship', label: 'Internship Resume', desc: 'Focused on practical projects, hackathons, and rapid learning.' },
  { id: 'experienced', label: 'Experienced Professional', desc: 'Leadership outcomes, strategic scope, and career progression.' },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  userEmail,
  userName,
  existingProfile,
  onComplete,
  onCancel,
}) => {
  const [step, setStep] = useState(1);
  const [linkedinUrl, setLinkedinUrl] = useState(existingProfile?.linkedin_url || '');
  const [linkedinPaste, setLinkedinPaste] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [fileRawText, setFileRawText] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');
  const [aboutText, setAboutText] = useState(existingProfile?.summary || '');

  // Guided structured profile state (Step 4)
  const [fullName, setFullName] = useState(existingProfile?.full_name || userName || '');
  const [headline, setHeadline] = useState(existingProfile?.headline || '');
  const [email, setEmail] = useState(userEmail || '');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [education, setEducation] = useState<EducationItem[]>(
    existingProfile?.education || []
  );
  const [experience, setExperience] = useState<ExperienceItem[]>(
    existingProfile?.experience || []
  );
  const [skillsText, setSkillsText] = useState(
    (existingProfile?.skills || []).join(', ')
  );
  const [projects, setProjects] = useState<ProjectItem[]>(
    existingProfile?.projects || []
  );
  const [certifications, setCertifications] = useState<CertificationItem[]>(
    existingProfile?.certifications || []
  );
  const [achievementsText, setAchievementsText] = useState(
    (existingProfile?.achievements || []).join('\n')
  );

  // Step 5 & 6
  const [careerPreference, setCareerPreference] = useState<string>(
    existingProfile?.career_preference || 'Software Developer'
  );
  const [experienceLevel, setExperienceLevel] = useState<string>(
    existingProfile?.experience_level || 'Mid-Level (3-6 yrs)'
  );
  const [targetRole, setTargetRole] = useState(
    existingProfile?.target_role || ''
  );
  const [targetJobDesc, setTargetJobDesc] = useState('');
  const [versionType, setVersionType] = useState<ResumeVersionType>('modern');
  const [selectedTemplateId, setSelectedTemplateId] = useState('modern-indigo');

  const [fileReading, setFileReading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [verifyingLinkedIn, setVerifyingLinkedIn] = useState(false);
  const [linkedinVerification, setLinkedinVerification] = useState<LinkedInVerificationInfo | null>(null);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [aiNote, setAiNote] = useState('');

  const applyParsedProfileToFields = (parsed: ParsedProfilePayload) => {
    if (parsed.linkedinUrl) setLinkedinUrl(parsed.linkedinUrl);
    if (parsed.fullName) setFullName(parsed.fullName);
    if (parsed.headline) setHeadline(parsed.headline);
    if (parsed.email) setEmail(parsed.email);
    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.location) setLocation(parsed.location);
    if (parsed.website) setWebsite(parsed.website);
    if (parsed.summary) setAboutText(parsed.summary);

    if (parsed.education?.length) {
      setEducation(
        parsed.education.map((ed, i) => ({
          id: `edu-${Date.now()}-${i}`,
          institution: ed.institution || '',
          degree: ed.degree || '',
          field: ed.field || '',
          startDate: ed.startDate || '',
          endDate: ed.endDate || '',
          gpa: ed.gpa || '',
          highlights: ed.highlights || '',
        }))
      );
    }

    if (parsed.experience?.length) {
      setExperience(
        parsed.experience.map((ex, i) => ({
          id: `exp-${Date.now()}-${i}`,
          company: ex.company || '',
          role: ex.role || '',
          location: ex.location || '',
          startDate: ex.startDate || '',
          endDate: ex.endDate || '',
          bullets: ex.bullets?.length ? ex.bullets : [''],
        }))
      );
    }

    if (parsed.skills?.length) {
      setSkillsText(parsed.skills.join(', '));
    }

    if (parsed.projects?.length) {
      setProjects(
        parsed.projects.map((p, i) => ({
          id: `proj-${Date.now()}-${i}`,
          name: p.name || '',
          role: p.role || '',
          technologies: p.technologies || '',
          link: p.link || '',
          bullets: p.bullets?.length ? p.bullets : [''],
        }))
      );
    }

    if (parsed.certifications?.length) {
      setCertifications(
        parsed.certifications.map((c, i) => ({
          id: `cert-${Date.now()}-${i}`,
          name: c.name || '',
          issuer: c.issuer || '',
          date: c.date || '',
        }))
      );
    }

    if (parsed.achievements?.length) {
      setAchievementsText(parsed.achievements.join('\n'));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setFileReading(true);
    try {
      const extracted = await extractUploadInput(file);
      setUploadedFileName(file.name);
      setFileRawText(extracted.rawText);
      setFileBase64(extracted.fileBase64);
      setFileMimeType(extracted.mimeType);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Unable to read uploaded file.'));
    } finally {
      setFileReading(false);
    }
  };

  const handleVerifyLinkedIn = async (autoAdvanceToReview = false) => {
    if (!linkedinUrl.trim()) {
      setErrorMsg('Please enter your LinkedIn profile URL first.');
      return;
    }
    setVerifyingLinkedIn(true);
    setErrorMsg('');
    setAiNote('');
    try {
      const combinedSupplementaryText = [
        linkedinPaste ? `LinkedIn Profile Paste:\n${linkedinPaste}` : '',
        fileRawText ? `Uploaded LinkedIn PDF / Resume:\n${fileRawText}` : '',
        aboutText ? `Background Summary:\n${aboutText}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const result = await verifyAndAnalyzeLinkedInWithAI({
        linkedinUrl: linkedinUrl.trim(),
        rawText: combinedSupplementaryText,
        fileBase64,
        mimeType: fileMimeType,
        candidateNameHint: fullName.trim() || userName || '',
      });

      applyParsedProfileToFields(result.profile);
      setLinkedinVerification(result.verification);
      setAiNote(result.verification.statusSummary);
      if (autoAdvanceToReview) {
        setStep(4);
      }
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to verify LinkedIn profile.'));
    } finally {
      setVerifyingLinkedIn(false);
    }
  };

  const handleAnalyzeWithAI = async () => {
    const combinedText = [
      linkedinPaste ? `LinkedIn Profile Paste:\n${linkedinPaste}` : '',
      fileRawText ? `Uploaded Resume Text:\n${fileRawText}` : '',
      aboutText ? `User Self-Description:\n${aboutText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (!combinedText && !fileBase64 && !linkedinUrl.trim()) {
      setStep(4);
      return;
    }

    setAnalyzing(true);
    setErrorMsg('');
    setAiNote('');
    try {
      if (linkedinUrl.trim()) {
        const result = await verifyAndAnalyzeLinkedInWithAI({
          linkedinUrl: linkedinUrl.trim(),
          rawText: combinedText,
          fileBase64,
          mimeType: fileMimeType,
          candidateNameHint: fullName.trim() || userName || '',
        });
        applyParsedProfileToFields(result.profile);
        setLinkedinVerification(result.verification);
        setAiNote(result.verification.statusSummary);
        setStep(4);
        return;
      }

      const parsed = await parseCareerProfileWithAI({
        rawText: combinedText,
        fileBase64,
        mimeType: fileMimeType,
        linkedinUrl,
        careerPreference,
        experienceLevel,
        targetRole,
      });

      applyParsedProfileToFields(parsed);
      setAiNote('Profile details extracted and organized from your materials. Review or add any missing items below.');
      setStep(4);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'AI analysis failed.'));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateFinalResume = async () => {
    const hasBasicInfo =
      aboutText.trim().length > 0 ||
      linkedinPaste.trim().length > 0 ||
      fileRawText.trim().length > 0 ||
      experience.length > 0 ||
      education.length > 0 ||
      projects.length > 0 ||
      certifications.length > 0 ||
      skillsText.trim().length > 0 ||
      achievementsText.trim().length > 0;

    if (!hasBasicInfo) {
      setErrorMsg('Please provide your background summary or at least one experience, education, project, or skill entry before generating.');
      return;
    }

    setGenerating(true);
    setErrorMsg('');
    try {
      const skillsArray = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const achievementsArray = achievementsText
        .split('\n')
        .map((a) => a.trim())
        .filter(Boolean);

      const profileSnapshot = {
        linkedin_url: linkedinUrl.trim(),
        full_name: fullName.trim() || userName || 'Candidate',
        headline: headline.trim() || targetRole.trim() || careerPreference,
        summary: aboutText.trim(),
        career_preference: careerPreference,
        experience_level: experienceLevel,
        target_role: targetRole.trim() || careerPreference,
        education,
        experience,
        skills: skillsArray,
        projects,
        certifications,
        achievements: achievementsArray,
      };

      const generated = await generateResumeWithAI({
        profile: profileSnapshot,
        versionType,
        targetRole: targetRole.trim() || careerPreference,
        jobDescription: targetJobDesc.trim(),
      });

      const tpl =
        RESUME_TEMPLATES.find((t) => t.template_id === selectedTemplateId) ||
        RESUME_TEMPLATES[0];

      const resumeContent: ResumeContent = {
        personalInfo: {
          fullName: fullName.trim() || userName || 'Candidate',
          headline: generated.headline || headline.trim() || targetRole.trim(),
          email: email.trim() || userEmail,
          phone: phone.trim(),
          location: location.trim(),
          website: website.trim(),
          linkedinUrl: linkedinUrl.trim(),
        },
        summary: generated.summary || aboutText.trim(),
        experience: (generated.experience || []).map((ex, i) => ({
          id: `exp-${Date.now()}-${i}`,
          company: ex.company,
          role: ex.role,
          location: ex.location || '',
          startDate: ex.startDate || '',
          endDate: ex.endDate || '',
          bullets: ex.bullets || [],
        })),
        education: (generated.education || []).map((ed, i) => ({
          id: `edu-${Date.now()}-${i}`,
          institution: ed.institution,
          degree: ed.degree,
          field: ed.field || '',
          startDate: ed.startDate || '',
          endDate: ed.endDate || '',
          gpa: ed.gpa || '',
          highlights: ed.highlights || '',
        })),
        skills: generated.skills || skillsArray,
        projects: (generated.projects || []).map((pr, i) => ({
          id: `proj-${Date.now()}-${i}`,
          name: pr.name,
          role: pr.role || '',
          technologies: pr.technologies || '',
          link: pr.link || '',
          bullets: pr.bullets || [],
        })),
        certifications: (generated.certifications || []).map((ce, i) => ({
          id: `cert-${Date.now()}-${i}`,
          name: ce.name,
          issuer: ce.issuer || '',
          date: ce.date || '',
        })),
        achievements: generated.achievements || achievementsArray,
        customSections: [],
        sectionOrder:
          versionType === 'fresher' || versionType === 'academic' || versionType === 'internship'
            ? ['summary', 'education', 'projects', 'skills', 'experience', 'certifications', 'achievements']
            : ['summary', 'experience', 'projects', 'skills', 'education', 'certifications', 'achievements'],
        hiddenSections: [],
        styleConfig: {
          accentColor: tpl.defaultAccent,
          fontFamily: tpl.defaultFont,
          density: 'balanced',
          layout: tpl.layout,
        },
      };

      await onComplete({
        profile: profileSnapshot,
        resumeTitle: generated.resumeTitle || `${targetRole || careerPreference} Resume`,
        versionType,
        templateId: tpl.template_id,
        content: resumeContent,
        scoreBreakdown: generated.scoreBreakdown || {
          overall: 84,
          ats: 86,
          keywords: 82,
          formatting: 90,
          content: 83,
          skills: 84,
        },
      });
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to generate resume.'));
    } finally {
      setGenerating(false);
    }
  };

  const stepLabels = [
    'LinkedIn',
    'Upload CV',
    'Background',
    'Profile Details',
    'Career Focus',
    'Role & Format',
    'Generate',
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            Guided AI Resume Builder
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Step {step} of 7 · {stepLabels[step - 1]}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
        >
          Back to Dashboard
        </button>
      </div>

      {/* Progress Stepper */}
      <div className="grid grid-cols-7 gap-1.5">
        {stepLabels.map((lbl, idx) => {
          const num = idx + 1;
          const active = num === step;
          const done = num < step;
          return (
            <button
              key={lbl}
              type="button"
              onClick={() => setStep(num)}
              className="text-left group"
            >
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  active
                    ? 'bg-[#635BFF]'
                    : done
                      ? 'bg-[#14B8A6]'
                      : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
              <span
                className={`mt-1.5 hidden sm:block text-[11px] truncate ${
                  active
                    ? 'font-semibold text-[#635BFF]'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {num}. {lbl}
              </span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {aiNote && (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-3 text-sm text-teal-800 dark:text-teal-200">
          {aiNote}
        </div>
      )}

      {/* Step Card */}
      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
                Verify & Import Your LinkedIn Profile
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]">
                <ShieldCheck className="w-4 h-4" />
                Factual Verification Only
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Paste your LinkedIn profile link below and click <strong>Verify &amp; Analyze LinkedIn</strong>. Resumify AI checks publicly accessible profile data and indexed records to auto-fill your experience, internships, projects, certifications, education, and skills.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                LinkedIn Profile URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-profile"
                  className="flex-1 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                />
                <button
                  type="button"
                  disabled={verifyingLinkedIn || !linkedinUrl.trim()}
                  onClick={() => void handleVerifyLinkedIn(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors disabled:opacity-60 min-h-[44px] whitespace-nowrap"
                >
                  {verifyingLinkedIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying Profile...</span>
                    </>
                  ) : (
                    <>
                      <Linkedin className="w-4 h-4" />
                      <span>Verify &amp; Analyze LinkedIn</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {linkedinVerification && (
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        linkedinVerification.reachabilityStatus === 'verified_public' ||
                        linkedinVerification.reachabilityStatus === 'verified_from_export'
                          ? 'text-[#14B8A6]'
                          : 'text-amber-500'
                      }`}
                    />
                    <span className="text-sm font-semibold text-[#111827] dark:text-white">
                      {linkedinVerification.reachabilityStatus === 'verified_public'
                        ? 'Public LinkedIn Profile Verified'
                        : linkedinVerification.reachabilityStatus === 'verified_from_export'
                          ? 'LinkedIn Profile Verified & Merged'
                          : linkedinVerification.reachabilityStatus === 'partial_public'
                            ? 'Partial Public LinkedIn Data Verified'
                            : 'URL Verified (Private / Auth-Gated Profile)'}
                    </span>
                  </div>
                  <a
                    href={linkedinVerification.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                  >
                    <span>@{linkedinVerification.slug}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {linkedinVerification.statusSummary}
                </p>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                  {[
                    { label: 'Experience', value: linkedinVerification.counts.experience },
                    { label: 'Internships', value: linkedinVerification.counts.internships },
                    { label: 'Projects', value: linkedinVerification.counts.projects },
                    { label: 'Certifications', value: linkedinVerification.counts.certifications },
                    { label: 'Education', value: linkedinVerification.counts.education },
                    { label: 'Skills', value: linkedinVerification.counts.skills },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 px-2.5 py-2 text-center"
                    >
                      <div className="font-mono text-sm font-bold text-[#111827] dark:text-white tabular-nums">
                        {stat.value}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{stat.label}</div>
                    </div>
                  ))}
                </div>

                {linkedinVerification.sources.length > 0 && (
                  <div className="pt-1 text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">Verified sources:</span>
                    {linkedinVerification.sources.slice(0, 4).map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#635BFF] hover:underline truncate max-w-[220px]"
                      >
                        {src.title || src.url}
                      </a>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-800">
                  <span className="text-xs text-slate-500">
                    {linkedinVerification.missingSections.length > 0
                      ? `Not publicly exposed: ${linkedinVerification.missingSections.join(', ')}. Paste below or attach LinkedIn PDF to merge.`
                      : 'All primary career sections extracted into Step 4.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <span>Review Auto-Filled Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Paste Additional LinkedIn Sections (Optional — for private certifications, projects, or bullets)
              </label>
              <textarea
                rows={4}
                value={linkedinPaste}
                onChange={(e) => setLinkedinPaste(e.target.value)}
                placeholder="If LinkedIn hides private sections behind login, paste your Experience, Internships, Projects, or Licenses & Certifications here and click Verify & Analyze LinkedIn again..."
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
              Upload an existing resume or LinkedIn PDF (Optional)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Upload a PDF, DOCX, or TXT file—or scan a printed resume with your phone camera. Our AI reads and structures your document without altering your facts.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="cursor-pointer rounded-xl border-2 border-dashed border-[#E5E7EB] dark:border-slate-700 hover:border-[#635BFF] p-6 flex flex-col items-center justify-center text-center transition-colors min-h-[140px]">
                <FileUp className="w-6 h-6 text-[#635BFF]" />
                <span className="mt-2 text-sm font-medium text-[#111827] dark:text-white">
                  Upload PDF or DOCX
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  LinkedIn PDF exports supported
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>

              <label className="cursor-pointer rounded-xl border-2 border-dashed border-[#E5E7EB] dark:border-slate-700 hover:border-[#14B8A6] p-6 flex flex-col items-center justify-center text-center transition-colors min-h-[140px]">
                <Camera className="w-6 h-6 text-[#14B8A6]" />
                <span className="mt-2 text-sm font-medium text-[#111827] dark:text-white">
                  Scan Paper Resume
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Mobile camera or image upload
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>
            </div>

            {fileReading && (
              <div className="flex items-center gap-2 text-xs text-[#635BFF]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Reading uploaded document...</span>
              </div>
            )}

            {uploadedFileName && !fileReading && (
              <div className="flex items-center justify-between rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-3 text-sm text-teal-900 dark:text-teal-200">
                <span className="truncate mr-3">Attached: <strong>{uploadedFileName}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName('');
                    setFileRawText('');
                    setFileBase64('');
                    setFileMimeType('');
                  }}
                  className="text-xs underline shrink-0"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
              Describe your background and career goals
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Write freely in plain language about your roles, projects, education, skills, certifications, and what kind of role you want next. AI will organize and polish it.
            </p>
            <textarea
              rows={7}
              value={aboutText}
              onChange={(e) => setAboutText(e.target.value)}
              placeholder="Example: I graduated in Computer Science in 2024 with a 3.8 GPA. I interned at Acme Corp building React dashboards and cut page load time by 30%. I built a Python ML classifier for spam detection and hold an AWS Cloud Practitioner certificate..."
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Click &ldquo;Analyze with AI&rdquo; to auto-fill Step 4 from Steps 1–3.
              </span>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleAnalyzeWithAI()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors disabled:opacity-60 min-h-[44px]"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing Profile...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    <span>Analyze with AI</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
                Review and complete your career details
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Fill in any missing fields. Only facts listed here will appear on your generated resume.
              </p>
            </div>

            {/* Personal Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Current Headline</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Full-Stack Software Engineer"
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, Country"
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Portfolio / GitHub</label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="github.com/username"
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Experience & Internships */}
            <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Work Experience &amp; Internships</h3>
                <button
                  type="button"
                  onClick={() =>
                    setExperience((prev) => [
                      ...prev,
                      { id: `exp-${Date.now()}`, company: '', role: '', location: '', startDate: '', endDate: '', bullets: [''] },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Role / Internship
                </button>
              </div>
              {experience.map((exp, idx) => (
                <div key={exp.id} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-4 border border-[#E5E7EB] dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={exp.role}
                      onChange={(e) => {
                        const next = [...experience];
                        next[idx] = { ...exp, role: e.target.value };
                        setExperience(next);
                      }}
                      placeholder="Job Title"
                      className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={exp.company}
                      onChange={(e) => {
                        const next = [...experience];
                        next[idx] = { ...exp, company: e.target.value };
                        setExperience(next);
                      }}
                      placeholder="Company"
                      className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={exp.startDate}
                      onChange={(e) => {
                        const next = [...experience];
                        next[idx] = { ...exp, startDate: e.target.value };
                        setExperience(next);
                      }}
                      placeholder="Start Date (e.g. Jan 2022)"
                      className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={exp.endDate}
                        onChange={(e) => {
                          const next = [...experience];
                          next[idx] = { ...exp, endDate: e.target.value };
                          setExperience(next);
                        }}
                        placeholder="End Date (or Present)"
                        className="flex-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setExperience((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-slate-400 hover:text-red-600"
                        aria-label="Remove experience"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={exp.bullets.join('\n')}
                    onChange={(e) => {
                      const next = [...experience];
                      next[idx] = { ...exp, bullets: e.target.value.split('\n') };
                      setExperience(next);
                    }}
                    placeholder="Key responsibilities & outcomes (one per line)"
                    className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              ))}
            </div>

            {/* Education */}
            <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Education</h3>
                <button
                  type="button"
                  onClick={() =>
                    setEducation((prev) => [
                      ...prev,
                      { id: `edu-${Date.now()}`, institution: '', degree: '', field: '', startDate: '', endDate: '', gpa: '', highlights: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </button>
              </div>
              {education.map((edu, idx) => (
                <div key={edu.id} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-4 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={edu.institution}
                    onChange={(e) => {
                      const next = [...education];
                      next[idx] = { ...edu, institution: e.target.value };
                      setEducation(next);
                    }}
                    placeholder="University / School"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={edu.degree}
                    onChange={(e) => {
                      const next = [...education];
                      next[idx] = { ...edu, degree: e.target.value };
                      setEducation(next);
                    }}
                    placeholder="Degree (e.g. B.S. Computer Science)"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={edu.endDate}
                    onChange={(e) => {
                      const next = [...education];
                      next[idx] = { ...edu, endDate: e.target.value };
                      setEducation(next);
                    }}
                    placeholder="Graduation Year (e.g. 2025)"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={edu.gpa}
                      onChange={(e) => {
                        const next = [...education];
                        next[idx] = { ...edu, gpa: e.target.value };
                        setEducation(next);
                      }}
                      placeholder="GPA (Optional)"
                      className="flex-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setEducation((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-slate-400 hover:text-red-600"
                      aria-label="Remove education"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Projects & Skills */}
            <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Projects</h3>
                <button
                  type="button"
                  onClick={() =>
                    setProjects((prev) => [
                      ...prev,
                      { id: `proj-${Date.now()}`, name: '', role: '', technologies: '', link: '', bullets: [''] },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Project
                </button>
              </div>
              {projects.map((pr, idx) => (
                <div key={pr.id} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-4 border border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={pr.name}
                      onChange={(e) => {
                        const next = [...projects];
                        next[idx] = { ...pr, name: e.target.value };
                        setProjects(next);
                      }}
                      placeholder="Project Name"
                      className="sm:col-span-5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={pr.technologies}
                      onChange={(e) => {
                        const next = [...projects];
                        next[idx] = { ...pr, technologies: e.target.value };
                        setProjects(next);
                      }}
                      placeholder="Tech Stack"
                      className="sm:col-span-6 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setProjects((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 justify-self-end p-2 text-slate-400 hover:text-red-600"
                      aria-label="Remove project"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={pr.bullets.join('\n')}
                    onChange={(e) => {
                      const next = [...projects];
                      next[idx] = { ...pr, bullets: e.target.value.split('\n') };
                      setProjects(next);
                    }}
                    placeholder="What you built and results achieved..."
                    className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              ))}

              {/* Certifications */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Certifications</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCertifications((prev) => [
                        ...prev,
                        { id: `cert-${Date.now()}`, name: '', issuer: '', date: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Certification
                  </button>
                </div>
                {certifications.map((cert, idx) => (
                  <div key={cert.id} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-3.5 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={cert.name}
                      onChange={(e) => {
                        const next = [...certifications];
                        next[idx] = { ...cert, name: e.target.value };
                        setCertifications(next);
                      }}
                      placeholder="Certification Name"
                      className="sm:col-span-5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={cert.issuer}
                      onChange={(e) => {
                        const next = [...certifications];
                        next[idx] = { ...cert, issuer: e.target.value };
                        setCertifications(next);
                      }}
                      placeholder="Issuer (e.g. AWS)"
                      className="sm:col-span-4 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={cert.date}
                      onChange={(e) => {
                        const next = [...certifications];
                        next[idx] = { ...cert, date: e.target.value };
                        setCertifications(next);
                      }}
                      placeholder="Year"
                      className="sm:col-span-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setCertifications((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 justify-self-end p-2 text-slate-400 hover:text-red-600"
                      aria-label="Remove certification"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Technical & Soft Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="TypeScript, React, Python, SQL, AWS, System Design"
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Achievements & Awards (one per line)
                </label>
                <textarea
                  rows={2}
                  value={achievementsText}
                  onChange={(e) => setAchievementsText(e.target.value)}
                  placeholder="1st Place University Hackathon 2025..."
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
              Select your career track
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Choose the category that best matches your current career focus.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {CAREER_PREFERENCES.map((pref) => (
                <button
                  key={pref}
                  type="button"
                  onClick={() => setCareerPreference(pref)}
                  className={`p-4 rounded-xl border text-left transition-colors min-h-[56px] ${
                    careerPreference === pref
                      ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF] font-semibold'
                      : 'border-[#E5E7EB] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="text-sm">{pref}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
                Experience level, target role & format
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Tailor the resume format, tone, and template layout to your target opportunity.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Experience Level
                </label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                >
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Target Job Role
                </label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Senior Frontend Engineer"
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                Resume Version Style
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VERSION_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVersionType(v.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      versionType === v.id
                        ? 'border-[#635BFF] bg-[#635BFF]/10'
                        : 'border-[#E5E7EB] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#111827] dark:text-white">{v.label}</div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{v.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                Template Selection
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              >
                {RESUME_TEMPLATES.map((t) => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.template_name} ({t.category} · {t.atsCompatible ? 'ATS Compatible' : 'Visual'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Target Job Description (Optional)
              </label>
              <textarea
                rows={3}
                value={targetJobDesc}
                onChange={(e) => setTargetJobDesc(e.target.value)}
                placeholder="Paste a specific job posting if you want Resumify AI to align keywords..."
                className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-white">
              Ready to generate your resume
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Resumify AI will polish your writing with strong action verbs, align ATS keywords for <strong>{targetRole || careerPreference}</strong>, and save your resume to your private workspace.
            </p>

            <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Candidate</div>
                <div className="font-semibold text-[#111827] dark:text-white">{fullName || userName || 'Candidate'}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Target Role</div>
                <div className="font-semibold text-[#111827] dark:text-white">{targetRole || careerPreference}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Resume Format</div>
                <div className="font-semibold text-[#111827] dark:text-white capitalize">{versionType}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Experience Items / Skills</div>
                <div className="font-semibold text-[#111827] dark:text-white tabular-nums">
                  {experience.length} roles · {skillsText.split(',').filter((s) => s.trim()).length} skills
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateFinalResume()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] py-3.5 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors disabled:opacity-60 min-h-[48px]"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Resume & Calculating ATS Score...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Generate My Professional Resume</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Step Navigation */}
        <div className="pt-4 border-t border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E5E7EB] dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {step < 7 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(7, s + 1))}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
