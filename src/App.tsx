import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  FileText,
  Globe,
  Home,
  Layers,
  Linkedin,
  Loader2,
  MailCheck,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Target,
  User as UserIcon,
} from 'lucide-react';
import { AuthAndLanding } from './components/AuthAndLanding';
import { CareerToolsView } from './components/CareerToolsView';
import { DashboardHome } from './components/DashboardHome';
import { OnboardingWizard } from './components/OnboardingWizard';
import { PortfolioGeneratorView } from './components/PortfolioGeneratorView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PublicPortfolioSite } from './components/PublicPortfolioSite';
import { PublicShareView } from './components/PublicShareView';
import { ResumeEditor } from './components/ResumeEditor';
import { TemplateGallery } from './components/TemplateGallery';
import { UserProfileView } from './components/UserProfileView';
import { RESUME_TEMPLATES, SAMPLE_CAREER_PROFILE, SAMPLE_RESUME_CONTENT } from './data/templates';
import { exportResumeToDocx, exportResumeToPdf } from './lib/exportUtils';
import { auth } from './lib/firebase';
import {
  createResumeDoc,
  deleteCoverLetterDoc,
  deleteResumeDoc,
  ensureUserProfile,
  getCareerProfile,
  listActivities,
  listCoverLetters,
  listJobMatches,
  listPortfolioMessages,
  listUserPortfolios,
  listUserResumes,
  logActivity,
  saveCareerProfile,
  saveCoverLetterDoc,
  saveJobMatchDoc,
  toggleResumeShareLink,
  updateResumeDoc,
  updateUserProfileRecord,
} from './lib/firestoreStore';
import type {
  ActivityLogDocument,
  AppView,
  CareerProfileData,
  CoverLetterDocument,
  JobMatchDocument,
  PortfolioMessageDocument,
  PortfolioSiteDocument,
  ResumeContent,
  ResumeDocument,
  ScoreBreakdown,
  TemplateDefinition,
  UserProfile,
} from './types/resume';

export default function App() {
  const searchParams = new URLSearchParams(window.location.search);
  const shareParam = searchParams.get('share');
  const portfolioParam = searchParams.get('portfolio');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const stored = localStorage.getItem('resumify_theme');
    return stored === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('resumify_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('resumify_theme', 'light');
    }
  }, [darkMode]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [careerProfile, setCareerProfile] = useState<CareerProfileData | null>(null);
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [jobMatches, setJobMatches] = useState<JobMatchDocument[]>([]);
  const [coverLetters, setCoverLetters] = useState<CoverLetterDocument[]>([]);
  const [activities, setActivities] = useState<ActivityLogDocument[]>([]);
  const [portfolios, setPortfolios] = useState<PortfolioSiteDocument[]>([]);
  const [portfolioMessages, setPortfolioMessages] = useState<PortfolioMessageDocument[]>([]);

  const [view, setView] = useState<AppView>('dashboard');
  const [activeResumeId, setActiveResumeId] = useState<string>('');
  const [verifyNotice, setVerifyNotice] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async (user: User) => {
    if (!user.emailVerified) return;
    setDataLoading(true);
    try {
      const [uProf, cProf, resList, matchList, clList, actList, portList, msgList] =
        await Promise.all([
          ensureUserProfile(
            user.uid,
            user.displayName || user.email?.split('@')[0] || 'Resumify Member',
            user.email || '',
            user.photoURL || ''
          ),
          getCareerProfile(user.uid),
          listUserResumes(user.uid),
          listJobMatches(user.uid),
          listCoverLetters(user.uid),
          listActivities(user.uid),
          listUserPortfolios(user.uid),
          listPortfolioMessages(user.uid),
        ]);

      setUserProfile(uProf);
      setCareerProfile(cProf);
      setResumes(resList);
      setJobMatches(matchList);
      setCoverLetters(clList);
      setActivities(actList);
      setPortfolios(portList);
      setPortfolioMessages(msgList);
      if (resList.length > 0 && !activeResumeId) {
        setActiveResumeId(resList[0].resume_id);
      }
    } finally {
      setDataLoading(false);
    }
  }, [activeResumeId]);

  useEffect(() => {
    if (authReady && firebaseUser && firebaseUser.emailVerified) {
      void loadWorkspaceData(firebaseUser);
    }
  }, [authReady, firebaseUser, loadWorkspaceData]);

  // Public standalone routes (shared resume or hosted personal portfolio)
  if (portfolioParam) {
    return <PublicPortfolioSite slug={portfolioParam} />;
  }
  if (shareParam) {
    return <PublicShareView shareId={shareParam} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950">
        <Loader2 className="w-7 h-7 animate-spin text-[#635BFF]" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AuthAndLanding
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />
    );
  }

  // Email verification gate for unverified email/password signups
  if (!firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 p-8 text-center space-y-4">
          <MailCheck className="w-10 h-10 text-[#635BFF] mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#111827] dark:text-white">
            Verify your email address
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            We sent a verification link to <strong>{firebaseUser.email}</strong>. Click the link in your inbox, then refresh below to enter your private workspace.
          </p>
          {verifyNotice && (
            <div className="rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-2.5 text-xs text-teal-800 dark:text-teal-200">
              {verifyNotice}
            </div>
          )}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={async () => {
                await firebaseUser.reload();
                if (auth.currentUser?.emailVerified) {
                  setFirebaseUser({ ...auth.currentUser } as User);
                  void loadWorkspaceData(auth.currentUser);
                } else {
                  setVerifyNotice('Email not verified yet. Check your spam folder or resend below.');
                }
              }}
              className="w-full rounded-xl bg-[#635BFF] py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] min-h-[44px]"
            >
              I Verified My Email — Continue
            </button>
            <button
              type="button"
              onClick={async () => {
                await sendEmailVerification(firebaseUser);
                setVerifyNotice('Verification email resent.');
              }}
              className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 py-2.5 text-sm font-medium min-h-[44px]"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="text-xs text-slate-500 hover:underline pt-1"
            >
              Sign out or switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const uid = firebaseUser.uid;
  const activeResume =
    resumes.find((r) => r.resume_id === activeResumeId) || resumes[0] || null;
  const savedTemplateIds = userProfile?.saved_templates || [];

  const handleToggleSaveTemplate = async (templateId: string) => {
    const exists = savedTemplateIds.includes(templateId);
    const next = exists
      ? savedTemplateIds.filter((id) => id !== templateId)
      : [...savedTemplateIds, templateId];
    setUserProfile((prev) => (prev ? { ...prev, saved_templates: next } : prev));
    await updateUserProfileRecord(uid, { saved_templates: next });
  };

  const handleUseTemplate = async (template: TemplateDefinition) => {
    if (activeResume) {
      const updatedContent: ResumeContent = {
        ...activeResume.resume_content,
        styleConfig: {
          ...activeResume.resume_content.styleConfig,
          accentColor: template.defaultAccent,
          fontFamily: template.defaultFont,
          layout: template.layout,
        },
      };
      await updateResumeDoc(activeResume.resume_id, {
        template_id: template.template_id,
        resume_content: updatedContent,
      });
      setResumes((prev) =>
        prev.map((r) =>
          r.resume_id === activeResume.resume_id
            ? {
                ...r,
                template_id: template.template_id,
                resume_content: updatedContent,
                updated_at: new Date().toISOString(),
              }
            : r
        )
      );
      setView('editor');
    } else {
      const created = await createResumeDoc(uid, {
        resume_title: `${template.template_name} Resume`,
        resume_version_type: 'modern',
        template_id: template.template_id,
        resume_content: {
          ...SAMPLE_RESUME_CONTENT,
          personalInfo: {
            ...SAMPLE_RESUME_CONTENT.personalInfo,
            fullName: userProfile?.name || firebaseUser.displayName || 'Your Name',
            email: firebaseUser.email || '',
          },
          styleConfig: {
            accentColor: template.defaultAccent,
            fontFamily: template.defaultFont,
            density: 'balanced',
            layout: template.layout,
          },
        },
        ats_score: 85,
        score_breakdown: {
          overall: 85,
          ats: 87,
          keywords: 82,
          formatting: 90,
          content: 84,
          skills: 84,
        },
      });
      setResumes((prev) => [created, ...prev]);
      setActiveResumeId(created.resume_id);
      setView('editor');
    }
  };

  const handleCreateSampleResume = async () => {
    const savedProf = await saveCareerProfile(uid, {
      ...SAMPLE_CAREER_PROFILE,
      full_name: userProfile?.name || SAMPLE_CAREER_PROFILE.full_name,
    });
    setCareerProfile(savedProf);

    const created = await createResumeDoc(uid, {
      resume_title: 'Senior Software Engineer (Sample)',
      resume_version_type: 'modern',
      template_id: 'modern-indigo',
      resume_content: {
        ...SAMPLE_RESUME_CONTENT,
        personalInfo: {
          ...SAMPLE_RESUME_CONTENT.personalInfo,
          fullName: userProfile?.name || SAMPLE_RESUME_CONTENT.personalInfo.fullName,
          email: firebaseUser.email || SAMPLE_RESUME_CONTENT.personalInfo.email,
        },
      },
      ats_score: 89,
      score_breakdown: {
        overall: 89,
        ats: 91,
        keywords: 88,
        formatting: 92,
        content: 87,
        skills: 88,
      },
    });
    setResumes((prev) => [created, ...prev]);
    setActiveResumeId(created.resume_id);
    const act = await logActivity(uid, 'resume_created', 'Loaded Sample Resume', created.resume_title);
    if (act) setActivities((prev) => [act, ...prev]);
    setView('editor');
  };

  const handleDuplicateResume = async (source: ResumeDocument) => {
    const dup = await createResumeDoc(uid, {
      resume_title: `${source.resume_title} (Copy)`,
      resume_version_type: source.resume_version_type,
      template_id: source.template_id,
      resume_content: source.resume_content,
      ats_score: source.ats_score,
      score_breakdown: source.score_breakdown,
    });
    setResumes((prev) => [dup, ...prev]);
    setActiveResumeId(dup.resume_id);
    const act = await logActivity(uid, 'resume_duplicated', 'Duplicated resume version', dup.resume_title);
    if (act) setActivities((prev) => [act, ...prev]);
  };

  const handleDeleteResume = async (resumeId: string) => {
    await deleteResumeDoc(resumeId);
    setResumes((prev) => prev.filter((r) => r.resume_id !== resumeId));
    if (activeResumeId === resumeId) {
      setActiveResumeId('');
    }
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'resumes', label: 'My Resumes', icon: FileText },
    { id: 'templates', label: 'Templates', icon: Layers },
    { id: 'portfolio', label: 'Portfolio Site', icon: Globe },
    { id: 'ai-tools', label: 'ATS Score', icon: Sparkles },
    { id: 'job-match', label: 'Job Match', icon: Target },
    { id: 'cover-letter', label: 'Cover Letters', icon: FileText },
    { id: 'linkedin', label: 'LinkedIn', icon: Linkedin },
    { id: 'profile', label: 'Account', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-[#111827] dark:text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-6 flex items-center justify-between border-b border-[#E5E7EB] dark:border-slate-800">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-[#111827] dark:text-white whitespace-nowrap"
          >
            Resumify AI
          </button>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => setView('onboarding')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>New AI Resume</span>
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active =
              view === item.id || (item.id === 'resumes' && view === 'editor');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[42px] ${
                  active
                    ? 'bg-[#635BFF]/10 text-[#635BFF] font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E7EB] dark:border-slate-800 space-y-3">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setView('profile')}
            className="w-full flex items-center gap-3 text-left p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <img
              src={
                userProfile?.profile_image ||
                firebaseUser.photoURL ||
                '/src/assets/images/avatar_career_profile_1797428901245.jpg'
              }
              alt="User avatar"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E5E7EB] dark:border-slate-700"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#111827] dark:text-white truncate">
                {userProfile?.name || firebaseUser.displayName || 'Member'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{firebaseUser.email}</div>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Top App Bar (compact 52px) */}
      <header className="no-print md:hidden sticky top-0 z-30 h-13 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#E5E7EB] dark:border-slate-800 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView('dashboard')}
          className="font-display text-base font-bold text-[#111827] dark:text-white"
        >
          Resumify AI
        </button>
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300"
            aria-label="Toggle theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setView('profile')}
            className="p-1"
            aria-label="Account"
          >
            <img
              src={
                userProfile?.profile_image ||
                firebaseUser.photoURL ||
                '/src/assets/images/avatar_career_profile_1797428901245.jpg'
              }
              alt="Avatar"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-full object-cover"
            />
          </button>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-12">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {dataLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#635BFF]" />
              <span className="text-sm">Syncing your Resumify workspace...</span>
            </div>
          ) : view === 'dashboard' ? (
            <DashboardHome
              userName={userProfile?.name || firebaseUser.displayName || ''}
              resumes={resumes}
              savedTemplateIds={savedTemplateIds}
              activities={activities}
              jobMatches={jobMatches}
              coverLetters={coverLetters}
              onNavigate={setView}
              onOpenResume={(id) => {
                setActiveResumeId(id);
                setView('editor');
              }}
              onDuplicateResume={handleDuplicateResume}
              onDeleteResume={handleDeleteResume}
              onCreateSampleResume={handleCreateSampleResume}
            />
          ) : view === 'onboarding' ? (
            <OnboardingWizard
              userId={uid}
              userEmail={firebaseUser.email || ''}
              userName={userProfile?.name || firebaseUser.displayName || ''}
              existingProfile={careerProfile}
              onCancel={() => setView('dashboard')}
              onComplete={async ({
                profile,
                resumeTitle,
                versionType,
                templateId,
                content,
                scoreBreakdown,
              }) => {
                const savedProf = await saveCareerProfile(uid, profile);
                setCareerProfile(savedProf);

                const created = await createResumeDoc(uid, {
                  resume_title: resumeTitle,
                  resume_version_type: versionType,
                  template_id: templateId,
                  resume_content: content,
                  ats_score: scoreBreakdown.overall,
                  score_breakdown: scoreBreakdown,
                });
                setResumes((prev) => [created, ...prev]);
                setActiveResumeId(created.resume_id);
                const act = await logActivity(
                  uid,
                  'resume_generated',
                  `Generated ${resumeTitle}`,
                  `ATS Score ${scoreBreakdown.overall}/100`
                );
                if (act) setActivities((prev) => [act, ...prev]);
                setView('editor');
              }}
            />
          ) : view === 'resumes' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#111827] dark:text-white">
                    My Resumes
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    All saved resume versions in your private workspace.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('onboarding')}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create New Resume</span>
                </button>
              </div>

              {resumes.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    You have no saved resumes yet.
                  </p>
                  <div className="mt-4 flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setView('onboarding')}
                      className="rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      Start Guided Builder
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateSampleResume()}
                      className="rounded-xl border border-[#E5E7EB] dark:border-slate-700 px-4 py-2.5 text-sm font-medium"
                    >
                      Load Sample Resume
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {resumes.map((r) => {
                    const tpl = RESUME_TEMPLATES.find((t) => t.template_id === r.template_id);
                    return (
                      <div
                        key={r.resume_id}
                        className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white truncate">
                            {r.resume_title}
                          </h3>
                          <div className="mt-1 text-xs text-slate-500">
                            {tpl?.template_name || 'Modern'} · ATS {r.ats_score}/100
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            Updated {new Date(r.updated_at).toLocaleDateString()}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5E7EB] dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveResumeId(r.resume_id);
                              setView('editor');
                            }}
                            className="flex-1 rounded-lg bg-[#635BFF] py-2 text-xs font-semibold text-white min-h-[38px]"
                          >
                            Open Editor
                          </button>
                          <button
                            type="button"
                            onClick={() => exportResumeToPdf(r.resume_content, r.resume_title)}
                            className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium min-h-[38px]"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => void exportResumeToDocx(r.resume_content, r.resume_title)}
                            className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium min-h-[38px]"
                          >
                            DOCX
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : view === 'templates' ? (
            <TemplateGallery
              savedTemplateIds={savedTemplateIds}
              activeResumeContent={activeResume?.resume_content}
              onToggleSaveTemplate={(id) => void handleToggleSaveTemplate(id)}
              onUseTemplate={(tpl) => void handleUseTemplate(tpl)}
            />
          ) : view === 'editor' && activeResume ? (
            <ResumeEditor
              resume={activeResume}
              onBack={() => setView('resumes')}
              onSave={async (updates) => {
                await updateResumeDoc(activeResume.resume_id, updates);
                setResumes((prev) =>
                  prev.map((r) =>
                    r.resume_id === activeResume.resume_id
                      ? { ...r, ...updates, updated_at: new Date().toISOString() }
                      : r
                  )
                );
              }}
              onToggleShare={async (enable) => {
                const res = await toggleResumeShareLink(uid, activeResume, enable);
                setResumes((prev) =>
                  prev.map((r) =>
                    r.resume_id === activeResume.resume_id ? { ...r, ...res } : r
                  )
                );
                return res;
              }}
            />
          ) : view === 'portfolio' ? (
            <PortfolioGeneratorView
              userId={uid}
              resumes={resumes}
              portfolios={portfolios}
              messages={portfolioMessages}
              onStartOnboarding={() => setView('onboarding')}
              onPortfolioSaved={(site) => {
                setPortfolios((prev) => {
                  const rest = prev.filter((p) => p.slug !== site.slug);
                  return [site, ...rest];
                });
                void logActivity(uid, 'portfolio_published', `Published portfolio /?portfolio=${site.slug}`, site.theme).then(
                  (act) => act && setActivities((prev) => [act, ...prev])
                );
              }}
              onPortfolioDeleted={(slug) =>
                setPortfolios((prev) => prev.filter((p) => p.slug !== slug))
              }
              onMessageDeleted={(msgId) =>
                setPortfolioMessages((prev) => prev.filter((m) => m.message_id !== msgId))
              }
            />
          ) : view === 'ai-tools' ||
            view === 'job-match' ||
            view === 'cover-letter' ||
            view === 'linkedin' ? (
            <CareerToolsView
              key={view}
              initialTab={
                view === 'job-match'
                  ? 'job-match'
                  : view === 'cover-letter'
                    ? 'cover-letter'
                    : view === 'linkedin'
                      ? 'linkedin'
                      : 'score'
              }
              resumes={resumes}
              jobMatches={jobMatches}
              coverLetters={coverLetters}
              onStartOnboarding={() => setView('onboarding')}
              onApplyResumePatch={async (resumeId, updates) => {
                await updateResumeDoc(resumeId, updates);
                setResumes((prev) =>
                  prev.map((r) =>
                    r.resume_id === resumeId
                      ? {
                          ...r,
                          ...updates,
                          ats_score: updates.ats_score ?? r.ats_score,
                          updated_at: new Date().toISOString(),
                        }
                      : r
                  )
                );
              }}
              onCreateTailoredResume={async (source, headline, summary, roleTitle) => {
                const tailoredContent: ResumeContent = {
                  ...source.resume_content,
                  personalInfo: {
                    ...source.resume_content.personalInfo,
                    headline: headline || source.resume_content.personalInfo.headline,
                  },
                  summary: summary || source.resume_content.summary,
                };
                const created = await createResumeDoc(uid, {
                  resume_title: `${roleTitle} (Tailored)`,
                  resume_version_type: source.resume_version_type,
                  template_id: source.template_id,
                  resume_content: tailoredContent,
                  ats_score: Math.min(98, source.ats_score + 4),
                  score_breakdown: source.score_breakdown,
                });
                setResumes((prev) => [created, ...prev]);
                setActiveResumeId(created.resume_id);
                setView('editor');
              }}
              onSaveJobMatch={async (params) => {
                const saved = await saveJobMatchDoc(uid, params);
                setJobMatches((prev) => [saved, ...prev]);
                const act = await logActivity(
                  uid,
                  'job_matched',
                  `Analyzed ${params.job_title}`,
                  `Match ${params.match_score}%`
                );
                if (act) setActivities((prev) => [act, ...prev]);
              }}
              onSaveCoverLetter={async (params) => {
                const saved = await saveCoverLetterDoc(uid, params);
                setCoverLetters((prev) => [
                  saved,
                  ...prev.filter((c) => c.letter_id !== saved.letter_id),
                ]);
              }}
              onDeleteCoverLetter={async (letterId) => {
                await deleteCoverLetterDoc(letterId);
                setCoverLetters((prev) => prev.filter((c) => c.letter_id !== letterId));
              }}
            />
          ) : view === 'profile' ? (
            <UserProfileView
              userProfile={userProfile}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onUpdateProfile={async (newName) => {
                await updateUserProfileRecord(uid, { name: newName });
                setUserProfile((prev) => (prev ? { ...prev, name: newName } : prev));
              }}
            />
          ) : null}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (iOS + Android ergonomic thumb zone) */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-slate-800 pb-safe">
        <div className="grid grid-cols-5 h-16 items-center">
          {(
            [
              { id: 'dashboard' as AppView, label: 'Home', icon: Home },
              { id: 'resumes' as AppView, label: 'Resumes', icon: FileText },
              { id: 'templates' as AppView, label: 'Templates', icon: Layers },
              { id: 'portfolio' as AppView, label: 'Portfolio', icon: Globe },
              { id: 'ai-tools' as AppView, label: 'AI Tools', icon: Sparkles },
            ]
          ).map((tab) => {
            const active =
              view === tab.id ||
              (tab.id === 'resumes' && view === 'editor') ||
              (tab.id === 'ai-tools' &&
                (view === 'job-match' || view === 'cover-letter' || view === 'linkedin'));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${
                  active ? 'text-[#635BFF]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <tab.icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
