import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Moon,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthAndLandingProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

type AuthMode = 'login' | 'signup' | 'forgot';

function formatFirebaseAuthError(err: unknown, fallback: string): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console > Authentication > Settings > Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is disabled in Firebase Console (Authentication > Sign-in method).';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export const AuthAndLanding: React.FC<AuthAndLandingProps> = ({
  darkMode,
  onToggleDarkMode,
}) => {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    let active = true;
    void getRedirectResult(auth).catch((err: unknown) => {
      if (!active) return;
      setAuthModalOpen(true);
      setErrorMsg(formatFirebaseAuthError(err, 'Google sign-in redirect failed.'));
    });
    return () => {
      active = false;
    };
  }, []);

  const openModal = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMsg('');
    setInfoMsg('');
    setAuthModalOpen(true);
  };

  const handleGoogleAuth = async () => {
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          setErrorMsg(formatFirebaseAuthError(redirectErr, 'Google sign-in failed.'));
        }
      } else {
        setErrorMsg(formatFirebaseAuthError(err, 'Google sign-in failed.'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      if (authMode === 'forgot') {
        if (!email.trim()) {
          setErrorMsg('Enter your email address to reset your password.');
          setLoading(false);
          return;
        }
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg('Password reset link sent. Check your inbox.');
        setLoading(false);
        return;
      }

      if (authMode === 'signup') {
        if (!name.trim()) {
          setErrorMsg('Please enter your full name.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user);
        setInfoMsg('Account created! Check your inbox to verify your email.');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setAuthModalOpen(false);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). You can sign in immediately with Google below.'
        );
      } else {
        setErrorMsg(formatFirebaseAuthError(err, 'Authentication failed.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-[#111827] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F8FAFC]/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-[#E5E7EB] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#111827] dark:text-white whitespace-nowrap shrink-0"
          >
            Resumify AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#workflow" className="hover:text-[#111827] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#templates" className="hover:text-[#111827] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Templates
            </a>
            <a href="#career-tools" className="hover:text-[#111827] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Career Tools
            </a>
            <a href="#mobile-pwa" className="hover:text-[#111827] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Mobile App
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openModal('signup')}
              className="px-4 py-2 rounded-lg bg-[#635BFF] text-white text-sm font-medium hover:bg-[#5249F5] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Start Building
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="top" className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Web</span>
              <span aria-hidden="true">·</span>
              <span>iOS</span>
              <span aria-hidden="true">·</span>
              <span>Android</span>
              <span aria-hidden="true">·</span>
              <span>ATS-Ready Export</span>
            </div>

            <h1 className="mt-4 font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] dark:text-white leading-[1.12] [text-wrap:balance]">
              Turn your real career history into an executive-ready resume
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Import your LinkedIn profile, upload an existing CV, or describe your experience in plain language. Resumify AI structures your facts, sharpens every bullet without inventing credentials, and exports clean PDF and DOCX files.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openModal('signup')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#635BFF] text-white text-sm font-semibold hover:bg-[#5249F5] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                <span>Create Your Resume</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => openModal('login')}
                className="inline-flex items-center justify-center px-5 py-3 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-[#111827] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>

              <PWAInstallButton />

              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Toggle color theme"
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E5E7EB] dark:border-slate-800 grid grid-cols-3 gap-4 max-w-lg">
              <div>
                <div className="font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">16</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Curated Templates</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-[#111827] dark:text-white tabular-nums">7</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Role Formats</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-[#14B8A6] tabular-nums">PDF + DOCX</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Direct Export</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
              <img
                src="/src/assets/images/hero_resume_workspace_1797428899200.jpg"
                alt="Resumify AI editorial resume workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Workflow Section */}
      <section id="workflow" className="border-t border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
              From raw notes to tailored applications in minutes
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Every detail stays grounded in your real achievements—no fabricated titles, dates, or statistics.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-6">
              <FileText className="w-5 h-5 text-[#635BFF]" />
              <h3 className="mt-4 text-base font-semibold text-[#111827] dark:text-white">
                01. Guided Intake & Extraction
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Paste your LinkedIn profile, upload a PDF or DOCX resume, or scan a printed CV. Our parser organizes every role, project, and credential.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-6">
              <Layers className="w-5 h-5 text-[#14B8A6]" />
              <h3 className="mt-4 text-base font-semibold text-[#111827] dark:text-white">
                02. 16 Templates & Live Studio
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Switch effortlessly across Minimalist, Corporate, Modern, Technical, Academic, and Fresher layouts with real-time section reordering and undo/redo.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 p-6">
              <Target className="w-5 h-5 text-[#635BFF]" />
              <h3 className="mt-4 text-base font-semibold text-[#111827] dark:text-white">
                03. ATS Audit & Job Matching
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Benchmark your resume against real job descriptions, surface missing keywords, generate tailored cover letters, and optimize your LinkedIn profile.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Templates & Craft Showcase */}
      <section id="templates" className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
              <img
                src="/src/assets/images/editorial_resume_craft_1797428901113.jpg"
                alt="Printed resume layouts across minimalist and executive templates"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div id="career-tools" className="lg:col-span-6 flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
              Precision formatting built for both recruiters and ATS parsers
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Choose single-column ATS classics or clean two-column modern layouts. Customize typography, accent palette, and spacing density with instant visual feedback.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <span>Action-verb rewrites grounded strictly in your provided experience</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <span>Five-dimension ATS score breakdown with one-click sentence upgrades</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] mt-0.5 shrink-0" />
                <span>Direct PDF, DOCX, print, and public share-link exports</span>
              </li>
            </ul>
            <div className="mt-7">
              <button
                type="button"
                onClick={() => openModal('signup')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-semibold hover:opacity-90 transition-opacity min-h-[44px]"
              >
                <span>Explore All 16 Templates</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile PWA Section */}
      <section id="mobile-pwa" className="border-t border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
              Seamless across Desktop, iOS, and Android
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Install Resumify AI directly onto your iPhone, iPad, or Android home screen. Edit resumes on the go, scan paper CVs with your device camera, and export PDFs anywhere.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => openModal('signup')}
                className="px-5 py-2.5 rounded-xl bg-[#635BFF] text-white text-sm font-semibold hover:bg-[#5249F5] transition-colors min-h-[44px]"
              >
                Open Workspace
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900">
              <img
                src="/src/assets/images/ai_career_insight_1797428900493.jpg"
                alt="Resumify AI career intelligence suite"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E5E7EB] dark:border-slate-800 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Resumify AI · Professional Resume & Career Studio</span>
          <span>Private cloud storage · Direct PDF & DOCX export</span>
        </div>
      </footer>

      {/* Auth Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#111827] dark:text-white">
                {authMode === 'signup'
                  ? 'Create your account'
                  : authMode === 'login'
                    ? 'Welcome back'
                    : 'Reset your password'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {authMode !== 'forgot' && (
              <button
                type="button"
                onClick={() => void handleGoogleAuth()}
                disabled={loading}
                className="mt-5 w-full flex items-center justify-center gap-3 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors min-h-[44px]"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            )}

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5E7EB] dark:bg-slate-800" />
              <span className="text-xs text-slate-400">or with email</span>
              <div className="h-px flex-1 bg-[#E5E7EB] dark:bg-slate-800" />
            </div>

            <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3.5">
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                />
              </div>

              {authMode !== 'forgot' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#635BFF] py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] transition-colors disabled:opacity-60 min-h-[44px]"
              >
                {loading
                  ? 'Please wait...'
                  : authMode === 'signup'
                    ? 'Create Account'
                    : authMode === 'login'
                      ? 'Sign In'
                      : 'Send Reset Link'}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              {authMode === 'login' ? (
                <>
                  <button
                    type="button"
                    onClick={() => openModal('forgot')}
                    className="hover:text-[#635BFF] font-medium"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('signup')}
                    className="hover:text-[#635BFF] font-medium"
                  >
                    Need an account? Sign up
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => openModal('login')}
                  className="hover:text-[#635BFF] font-medium"
                >
                  Already have an account? Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
