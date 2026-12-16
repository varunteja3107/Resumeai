import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { Loader2, LogOut, Moon, Plus, Save, Sun, Trash2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { LinkedInVerificationInfo, ParsedProfilePayload } from '../lib/aiClient';
import { getReadableError } from '../lib/safeUtils';
import type {
  CareerProfileData,
  CertificationItem,
  EducationItem,
  ExperienceItem,
  ProjectItem,
  UserProfile,
} from '../types/resume';
import { LinkedInSyncCard } from './LinkedInSyncCard';
import { PWAInstallButton } from './PWAInstallButton';

interface UserProfileViewProps {
  userProfile: UserProfile | null;
  careerProfile: CareerProfileData | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onUpdateProfile: (name: string) => Promise<void>;
  onSaveCareerProfile: (
    profile: Omit<CareerProfileData, 'profile_id' | 'user_id' | 'created_at' | 'updated_at'>
  ) => Promise<void>;
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  userProfile,
  careerProfile,
  darkMode,
  onToggleDarkMode,
  onUpdateProfile,
  onSaveCareerProfile,
}) => {
  const [name, setName] = useState(userProfile?.name || auth.currentUser?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Full career profile state (auto-fillable from LinkedIn)
  const [linkedinUrl, setLinkedinUrl] = useState(careerProfile?.linkedin_url || '');
  const [fullName, setFullName] = useState(careerProfile?.full_name || userProfile?.name || '');
  const [headline, setHeadline] = useState(careerProfile?.headline || '');
  const [targetRole, setTargetRole] = useState(careerProfile?.target_role || '');
  const [summary, setSummary] = useState(careerProfile?.summary || '');
  const [experience, setExperience] = useState<ExperienceItem[]>(careerProfile?.experience || []);
  const [education, setEducation] = useState<EducationItem[]>(careerProfile?.education || []);
  const [projects, setProjects] = useState<ProjectItem[]>(careerProfile?.projects || []);
  const [certifications, setCertifications] = useState<CertificationItem[]>(
    careerProfile?.certifications || []
  );
  const [skillsText, setSkillsText] = useState((careerProfile?.skills || []).join(', '));
  const [achievementsText, setAchievementsText] = useState(
    (careerProfile?.achievements || []).join('\n')
  );
  const [savingCareer, setSavingCareer] = useState(false);
  const [careerMsg, setCareerMsg] = useState('');
  const [careerErr, setCareerErr] = useState('');

  useEffect(() => {
    if (!careerProfile) return;
    setLinkedinUrl(careerProfile.linkedin_url || '');
    setFullName(careerProfile.full_name || userProfile?.name || '');
    setHeadline(careerProfile.headline || '');
    setTargetRole(careerProfile.target_role || '');
    setSummary(careerProfile.summary || '');
    setExperience(careerProfile.experience || []);
    setEducation(careerProfile.education || []);
    setProjects(careerProfile.projects || []);
    setCertifications(careerProfile.certifications || []);
    setSkillsText((careerProfile.skills || []).join(', '));
    setAchievementsText((careerProfile.achievements || []).join('\n'));
  }, [careerProfile, userProfile?.name]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setMsg('');
    try {
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: name.trim() });
      }
      await onUpdateProfile(name.trim());
      setMsg('Profile updated.');
      window.setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    const email = auth.currentUser?.email;
    if (!email) {
      setErrorMsg('No email address is associated with this account.');
      return;
    }
    setResetSending(true);
    setErrorMsg('');
    setMsg('');
    try {
      await sendPasswordResetEmail(auth, email);
      setMsg(`Password reset link sent to ${email}.`);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not send password reset email.'));
    } finally {
      setResetSending(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setErrorMsg('');
    try {
      await signOut(auth);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Could not sign out.'));
      setSigningOut(false);
    }
  };

  const handleApplyVerifiedLinkedIn = async (
    parsed: ParsedProfilePayload,
    verification: LinkedInVerificationInfo
  ) => {
    const nextLinkedin = verification.canonicalUrl || parsed.linkedinUrl || linkedinUrl;
    const nextName = parsed.fullName || fullName;
    const nextHeadline = parsed.headline || headline;
    const nextSummary = parsed.summary || summary;
    const nextExp: ExperienceItem[] = parsed.experience?.length
      ? parsed.experience.map((ex, i) => ({
          id: `exp-${Date.now()}-${i}`,
          company: ex.company || '',
          role: ex.role || '',
          location: ex.location || '',
          startDate: ex.startDate || '',
          endDate: ex.endDate || '',
          bullets: ex.bullets?.length ? ex.bullets : [''],
        }))
      : experience;
    const nextEdu: EducationItem[] = parsed.education?.length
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
      : education;
    const nextProj: ProjectItem[] = parsed.projects?.length
      ? parsed.projects.map((p, i) => ({
          id: `proj-${Date.now()}-${i}`,
          name: p.name || '',
          role: p.role || '',
          technologies: p.technologies || '',
          link: p.link || '',
          bullets: p.bullets?.length ? p.bullets : [''],
        }))
      : projects;
    const nextCerts: CertificationItem[] = parsed.certifications?.length
      ? parsed.certifications.map((c, i) => ({
          id: `cert-${Date.now()}-${i}`,
          name: c.name || '',
          issuer: c.issuer || '',
          date: c.date || '',
        }))
      : certifications;
    const nextSkills = parsed.skills?.length
      ? parsed.skills
      : skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const nextAchievements = parsed.achievements?.length
      ? parsed.achievements
      : achievementsText
          .split('\n')
          .map((a) => a.trim())
          .filter(Boolean);

    setLinkedinUrl(nextLinkedin);
    setFullName(nextName);
    setHeadline(nextHeadline);
    setSummary(nextSummary);
    setExperience(nextExp);
    setEducation(nextEdu);
    setProjects(nextProj);
    setCertifications(nextCerts);
    setSkillsText(nextSkills.join(', '));
    setAchievementsText(nextAchievements.join('\n'));

    setCareerErr('');
    try {
      await onSaveCareerProfile({
        linkedin_url: nextLinkedin,
        full_name: nextName,
        headline: nextHeadline,
        summary: nextSummary,
        career_preference: careerProfile?.career_preference || 'Software Developer',
        experience_level: careerProfile?.experience_level || 'Entry Level / Student (0-1 yrs)',
        target_role: targetRole || nextHeadline || careerProfile?.target_role || '',
        education: nextEdu,
        experience: nextExp,
        skills: nextSkills,
        projects: nextProj,
        certifications: nextCerts,
        achievements: nextAchievements,
      });
      setCareerMsg('Verified LinkedIn details have been auto-filled and saved to your Career Profile.');
      window.setTimeout(() => setCareerMsg(''), 4000);
    } catch (err) {
      setCareerErr(getReadableError(err, 'Verified details filled below, but saving failed.'));
    }
  };

  const handleSaveCareerDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCareer(true);
    setCareerErr('');
    setCareerMsg('');
    try {
      const skillsArray = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const achievementsArray = achievementsText
        .split('\n')
        .map((a) => a.trim())
        .filter(Boolean);

      await onSaveCareerProfile({
        linkedin_url: linkedinUrl.trim(),
        full_name: fullName.trim() || name.trim(),
        headline: headline.trim(),
        summary: summary.trim(),
        career_preference: careerProfile?.career_preference || 'Software Developer',
        experience_level: careerProfile?.experience_level || 'Entry Level / Student (0-1 yrs)',
        target_role: targetRole.trim() || headline.trim(),
        education,
        experience,
        skills: skillsArray,
        projects,
        certifications,
        achievements: achievementsArray,
      });
      setCareerMsg('Career profile saved and synced across resumes & job matching.');
      window.setTimeout(() => setCareerMsg(''), 3500);
    } catch (err) {
      setCareerErr(getReadableError(err, 'Failed to save career profile.'));
    } finally {
      setSavingCareer(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
          Account &amp; Career Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Sync your LinkedIn profile details, manage certifications/projects/internships, and configure account preferences.
        </p>
      </div>

      {/* LinkedIn Verification & Auto-Fill */}
      <LinkedInSyncCard
        initialLinkedinUrl={linkedinUrl}
        candidateNameHint={fullName || name}
        onApplyVerifiedProfile={handleApplyVerifiedLinkedIn}
        actionLabel="Verify & Auto-Fill Profile"
      />

      {/* Structured Career Profile Editor */}
      <form
        onSubmit={(e) => void handleSaveCareerDetails(e)}
        className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white">
              Saved Career Profile Details
            </h2>
            <p className="text-xs text-slate-500">
              Used to build new resumes, power AI Job Matches, AutoApply answers, and Career Assistant advice.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingCareer}
            className="inline-flex items-center gap-2 rounded-xl bg-[#14B8A6] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 min-h-[40px]"
          >
            {savingCareer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{savingCareer ? 'Saving...' : 'Save Career Details'}</span>
          </button>
        </div>

        {careerErr && (
          <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
            {careerErr}
          </div>
        )}

        {careerMsg && (
          <div className="rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
            {careerMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Headline / Current Title</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Software Engineering Intern | Full-Stack Developer"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Target Job Role</label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Software Engineer"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Verified LinkedIn URL</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/your-handle"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">About / Summary</label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Your professional summary from LinkedIn or background..."
            className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
          />
        </div>

        {/* Experience & Internships */}
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Experience &amp; Internships ({experience.length})
            </h3>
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
            <div key={exp.id || idx} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-3.5 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={exp.role}
                  onChange={(e) => {
                    const next = [...experience];
                    next[idx] = { ...exp, role: e.target.value };
                    setExperience(next);
                  }}
                  placeholder="Role (e.g. Software Intern)"
                  className="sm:col-span-4 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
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
                  className="sm:col-span-3 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={exp.startDate}
                  onChange={(e) => {
                    const next = [...experience];
                    next[idx] = { ...exp, startDate: e.target.value };
                    setExperience(next);
                  }}
                  placeholder="Start"
                  className="sm:col-span-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
                <div className="sm:col-span-3 flex gap-1.5">
                  <input
                    type="text"
                    value={exp.endDate}
                    onChange={(e) => {
                      const next = [...experience];
                      next[idx] = { ...exp, endDate: e.target.value };
                      setExperience(next);
                    }}
                    placeholder="End"
                    className="flex-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setExperience((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Remove experience"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={(exp.bullets || []).join('\n')}
                onChange={(e) => {
                  const next = [...experience];
                  next[idx] = { ...exp, bullets: e.target.value.split('\n') };
                  setExperience(next);
                }}
                placeholder="Responsibilities & achievements..."
                className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        {/* Projects */}
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Projects ({projects.length})
            </h3>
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
            <div key={pr.id || idx} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-3.5 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={pr.name}
                  onChange={(e) => {
                    const next = [...projects];
                    next[idx] = { ...pr, name: e.target.value };
                    setProjects(next);
                  }}
                  placeholder="Project Name"
                  className="sm:col-span-5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={pr.technologies}
                  onChange={(e) => {
                    const next = [...projects];
                    next[idx] = { ...pr, technologies: e.target.value };
                    setProjects(next);
                  }}
                  placeholder="Technologies"
                  className="sm:col-span-6 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setProjects((prev) => prev.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 justify-self-end p-1.5 text-slate-400 hover:text-red-600"
                  aria-label="Remove project"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={(pr.bullets || []).join('\n')}
                onChange={(e) => {
                  const next = [...projects];
                  next[idx] = { ...pr, bullets: e.target.value.split('\n') };
                  setProjects(next);
                }}
                placeholder="Project outcomes & architecture..."
                className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        {/* Certifications */}
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Certifications ({certifications.length})
            </h3>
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
            <div key={cert.id || idx} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-3 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={cert.name}
                onChange={(e) => {
                  const next = [...certifications];
                  next[idx] = { ...cert, name: e.target.value };
                  setCertifications(next);
                }}
                placeholder="Certification Name"
                className="sm:col-span-5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={cert.issuer}
                onChange={(e) => {
                  const next = [...certifications];
                  next[idx] = { ...cert, issuer: e.target.value };
                  setCertifications(next);
                }}
                placeholder="Issuer"
                className="sm:col-span-4 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={cert.date}
                onChange={(e) => {
                  const next = [...certifications];
                  next[idx] = { ...cert, date: e.target.value };
                  setCertifications(next);
                }}
                placeholder="Date"
                className="sm:col-span-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setCertifications((prev) => prev.filter((_, i) => i !== idx))}
                className="sm:col-span-1 justify-self-end p-1.5 text-slate-400 hover:text-red-600"
                aria-label="Remove certification"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Education */}
        <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Education ({education.length})
            </h3>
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
            <div key={edu.id || idx} className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 p-3 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={edu.institution}
                onChange={(e) => {
                  const next = [...education];
                  next[idx] = { ...edu, institution: e.target.value };
                  setEducation(next);
                }}
                placeholder="Institution"
                className="sm:col-span-4 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={edu.degree}
                onChange={(e) => {
                  const next = [...education];
                  next[idx] = { ...edu, degree: e.target.value };
                  setEducation(next);
                }}
                placeholder="Degree"
                className="sm:col-span-4 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={edu.endDate}
                onChange={(e) => {
                  const next = [...education];
                  next[idx] = { ...edu, endDate: e.target.value };
                  setEducation(next);
                }}
                placeholder="Grad Year"
                className="sm:col-span-3 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setEducation((prev) => prev.filter((_, i) => i !== idx))}
                className="sm:col-span-1 justify-self-end p-1.5 text-slate-400 hover:text-red-600"
                aria-label="Remove education"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E7EB] dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Skills (comma-separated)
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="React, TypeScript, Python, SQL"
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Achievements (one per line)
            </label>
            <textarea
              rows={2}
              value={achievementsText}
              onChange={(e) => setAchievementsText(e.target.value)}
              placeholder="Hackathon winner, Dean's List..."
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs"
            />
          </div>
        </div>
      </form>

      {/* Account Settings */}
      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex items-center gap-4">
          <img
            src={
              userProfile?.profile_image ||
              auth.currentUser?.photoURL ||
              '/src/assets/images/avatar_career_profile_1797428901245.jpg'
            }
            alt="Profile avatar"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-[#E5E7EB] dark:border-slate-700"
          />
          <div className="min-w-0">
            <div className="font-semibold text-base text-[#111827] dark:text-white truncate">
              {userProfile?.name || auth.currentUser?.displayName || 'Resumify Member'}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              {userProfile?.email || auth.currentUser?.email}
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Display Name
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {msg && (
            <div className="rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
              {msg}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px]"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : 'Save Account Name'}</span>
            </button>
            <button
              type="button"
              disabled={resetSending}
              onClick={() => void handleResetPassword()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[44px]"
            >
              {resetSending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{resetSending ? 'Sending...' : 'Send Password Reset Email'}</span>
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#111827] dark:text-white">
            Appearance &amp; Mobile App
          </h2>
          <p className="text-xs text-slate-500">
            Switch between light and dark mode or install Resumify AI on iOS / Android.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3.5 py-2 text-xs font-medium min-h-[40px]"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <PWAInstallButton />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 min-h-[44px]"
        >
          {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
          <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );
};
