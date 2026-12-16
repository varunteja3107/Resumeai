import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Inbox,
  Loader2,
  Trash2,
  Wand2,
} from 'lucide-react';
import { enhancePortfolioWithAI } from '../lib/aiClient';
import {
  checkPortfolioSlugAvailable,
  deletePortfolioMessage,
  deletePortfolioSite,
  savePortfolioSite,
} from '../lib/firestoreStore';
import { copyToClipboard, getReadableError } from '../lib/safeUtils';
import type {
  PortfolioMessageDocument,
  PortfolioSiteDocument,
  PortfolioTheme,
  ResumeDocument,
} from '../types/resume';
import { PORTFOLIO_THEME_META, PublicPortfolioSite } from './PublicPortfolioSite';

interface PortfolioGeneratorViewProps {
  userId: string;
  resumes: ResumeDocument[];
  portfolios: PortfolioSiteDocument[];
  messages: PortfolioMessageDocument[];
  onPortfolioSaved: (site: PortfolioSiteDocument) => void;
  onPortfolioDeleted: (slug: string) => void;
  onMessageDeleted: (messageId: string) => void;
  onStartOnboarding: () => void;
}

const ACCENT_SWATCHES = ['#635BFF', '#0D9488', '#1E3A8A', '#059669', '#14B8A6', '#7C3AED'];

export const PortfolioGeneratorView: React.FC<PortfolioGeneratorViewProps> = ({
  userId,
  resumes,
  portfolios,
  messages,
  onPortfolioSaved,
  onPortfolioDeleted,
  onMessageDeleted,
  onStartOnboarding,
}) => {
  const existingSite = portfolios[0] || null;
  const defaultResume =
    resumes.find((r) => r.resume_id === existingSite?.resume_id) || resumes[0] || null;

  const [selectedResumeId, setSelectedResumeId] = useState(defaultResume?.resume_id || '');
  const [slug, setSlug] = useState(() => {
    if (existingSite?.slug) return existingSite.slug;
    const base = (defaultResume?.resume_content.personalInfo.fullName || 'my-portfolio')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `${base || 'portfolio'}-${userId.slice(0, 4).toLowerCase()}`;
  });
  const [theme, setTheme] = useState<PortfolioTheme>(existingSite?.theme || 'indigo-editorial');
  const [accentColor, setAccentColor] = useState(existingSite?.accent_color || '#635BFF');
  const [customHeadline, setCustomHeadline] = useState(
    existingSite?.custom_headline || defaultResume?.resume_content.personalInfo.headline || ''
  );
  const [customBio, setCustomBio] = useState(
    existingSite?.custom_bio || defaultResume?.resume_content.summary || ''
  );
  const [showExperience, setShowExperience] = useState(existingSite?.show_experience ?? true);
  const [showProjects, setShowProjects] = useState(existingSite?.show_projects ?? true);
  const [showSkills, setShowSkills] = useState(existingSite?.show_skills ?? true);
  const [showEducation, setShowEducation] = useState(existingSite?.show_education ?? true);
  const [showContactForm, setShowContactForm] = useState(existingSite?.show_contact_form ?? true);
  const [isPublished, setIsPublished] = useState(existingSite?.is_published ?? true);

  const [slugStatus, setSlugStatus] = useState<'checking' | 'available' | 'taken' | 'invalid'>('available');
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'builder' | 'preview' | 'inbox'>('builder');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteSite, setConfirmDeleteSite] = useState(false);
  const [deletingSite, setDeletingSite] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState('');

  const activeResume =
    resumes.find((r) => r.resume_id === selectedResumeId) || resumes[0] || null;

  const [enhancedContent, setEnhancedContent] = useState(
    existingSite?.portfolio_data || activeResume?.resume_content || null
  );

  useEffect(() => {
    if (!activeResume) return;
    if (!existingSite || existingSite.resume_id !== activeResume.resume_id) {
      setEnhancedContent(activeResume.resume_content);
      if (!customHeadline) setCustomHeadline(activeResume.resume_content.personalInfo.headline || '');
      if (!customBio) setCustomBio(activeResume.resume_content.summary || '');
    }
  }, [activeResume?.resume_id]);

  useEffect(() => {
    const clean = slug.trim().toLowerCase();
    if (!/^[a-z0-9-]{2,64}$/.test(clean)) {
      setSlugStatus('invalid');
      return;
    }
    setSlugStatus('checking');
    const timer = window.setTimeout(() => {
      void checkPortfolioSlugAvailable(clean, userId).then((res) => {
        setSlugStatus(res.available ? 'available' : 'taken');
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [slug, userId]);

  if (!activeResume || !enhancedContent) {
    return (
      <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center max-w-xl mx-auto">
        <Globe className="w-8 h-8 text-[#635BFF] mx-auto" />
        <h2 className="mt-3 font-display text-xl font-bold text-[#111827] dark:text-white">
          Create a resume to generate your portfolio website
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Resumify AI automatically builds a hosted personal website with projects, skills, and a live contact form directly from your resume.
        </p>
        <button
          type="button"
          onClick={onStartOnboarding}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] min-h-[44px]"
        >
          <span>Create Your First Resume</span>
        </button>
      </div>
    );
  }

  const normalizedSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/--+/g, '-');

  const publicUrl = `${window.location.origin}/?portfolio=${normalizedSlug}`;

  const previewDoc: PortfolioSiteDocument = {
    slug: normalizedSlug || 'preview',
    user_id: userId,
    resume_id: activeResume.resume_id,
    theme,
    accent_color: accentColor,
    custom_headline: customHeadline,
    custom_bio: customBio,
    show_experience: showExperience,
    show_education: showEducation,
    show_skills: showSkills,
    show_projects: showProjects,
    show_contact_form: showContactForm,
    portfolio_data: enhancedContent,
    is_published: isPublished,
    created_at: existingSite?.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const handlePolishWithAI = async () => {
    setAiBusy(true);
    setErrorMsg('');
    try {
      const copy = await enhancePortfolioWithAI(activeResume.resume_content);
      if (copy.headline) setCustomHeadline(copy.headline);
      if (copy.bio) setCustomBio(copy.bio);
      if (copy.projectHighlights?.length) {
        setEnhancedContent((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            projects: prev.projects.map((p) => {
              const found = copy.projectHighlights.find(
                (h) => h.name.toLowerCase() === p.name.toLowerCase()
              );
              return found ? { ...p, bullets: [found.showcaseText] } : p;
            }),
          };
        });
      }
      setStatusMsg('Portfolio headline, bio, and project highlights polished with AI.');
      window.setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'AI polish failed.'));
    } finally {
      setAiBusy(false);
    }
  };

  const handlePublishSave = async () => {
    if (slugStatus === 'invalid' || slugStatus === 'taken') {
      setErrorMsg('Please choose a valid, available custom URL slug.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await savePortfolioSite(userId, {
        slug: normalizedSlug,
        resume_id: activeResume.resume_id,
        theme,
        accent_color: accentColor,
        custom_headline: customHeadline,
        custom_bio: customBio,
        show_experience: showExperience,
        show_education: showEducation,
        show_skills: showSkills,
        show_projects: showProjects,
        show_contact_form: showContactForm,
        portfolio_data: enhancedContent,
        is_published: isPublished,
      });
      onPortfolioSaved(saved);
      setStatusMsg(isPublished ? 'Portfolio website published and live.' : 'Portfolio saved as draft.');
      window.setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to save portfolio.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    const ok = await copyToClipboard(publicUrl);
    if (ok) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } else {
      setErrorMsg('Could not copy automatically. Please copy the URL manually.');
    }
  };

  const handleDeleteSite = async () => {
    if (!existingSite) return;
    setDeletingSite(true);
    setErrorMsg('');
    try {
      await deletePortfolioSite(existingSite.slug);
      onPortfolioDeleted(existingSite.slug);
      setConfirmDeleteSite(false);
      setStatusMsg('Portfolio website unpublished and deleted.');
      window.setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to delete portfolio site.'));
    } finally {
      setDeletingSite(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setDeletingMessageId(messageId);
    setErrorMsg('');
    try {
      await deletePortfolioMessage(messageId);
      onMessageDeleted(messageId);
      setStatusMsg('Message deleted.');
      window.setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to delete message.'));
    } finally {
      setDeletingMessageId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            Portfolio Website Generator
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Turn your selected resume into a hosted personal website with custom URL, projects showcase, and contact inbox.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {existingSite && isPublished && (
            <a
              href={`/?portfolio=${existingSite.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#635BFF]" />
              <span>Open Live Site</span>
            </a>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handlePublishSave()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[40px]"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
            <span>{isPublished ? 'Publish & Save Site' : 'Save Draft'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('builder')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 ${
            activeSubTab === 'builder'
              ? 'bg-[#635BFF] text-white'
              : 'bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Configure & Design
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('preview')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 ${
            activeSubTab === 'preview'
              ? 'bg-[#635BFF] text-white'
              : 'bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          Live Site Preview
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('inbox')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] whitespace-nowrap shrink-0 ${
            activeSubTab === 'inbox'
              ? 'bg-[#635BFF] text-white'
              : 'bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Contact Inbox ({messages.length})</span>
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

      {activeSubTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Configuration Left Panel */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Source Resume
                </label>
                <select
                  value={activeResume.resume_id}
                  onChange={(e) => {
                    const found = resumes.find((r) => r.resume_id === e.target.value);
                    setSelectedResumeId(e.target.value);
                    if (found) {
                      setEnhancedContent(found.resume_content);
                      setCustomHeadline(found.resume_content.personalInfo.headline || '');
                      setCustomBio(found.resume_content.summary || '');
                    }
                  }}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {resumes.map((r) => (
                    <option key={r.resume_id} value={r.resume_id}>
                      {r.resume_title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Custom Public URL Slug
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) =>
                      setSlug(
                        e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')
                      )
                    }
                    placeholder="your-name"
                    className="flex-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="p-2.5 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    title="Copy Public URL"
                  >
                    {copiedUrl ? <Check className="w-4 h-4 text-[#14B8A6]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 truncate max-w-[220px]">{publicUrl}</span>
                  <span
                    className={
                      slugStatus === 'available'
                        ? 'text-[#14B8A6] font-medium'
                        : slugStatus === 'checking'
                          ? 'text-slate-400'
                          : 'text-red-500 font-medium'
                    }
                  >
                    {slugStatus === 'available'
                      ? 'Available'
                      : slugStatus === 'checking'
                        ? 'Checking...'
                        : slugStatus === 'taken'
                          ? 'Slug taken'
                          : 'Use 2+ lowercase letters/hyphens'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Color Theme
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(Object.keys(PORTFOLIO_THEME_META) as PortfolioTheme[]).map((key) => {
                    const meta = PORTFOLIO_THEME_META[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setTheme(key);
                          setAccentColor(meta.defaultAccent);
                        }}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                          theme === key
                            ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                            : 'border-[#E5E7EB] dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span>{meta.name}</span>
                        <span
                          className="w-4 h-4 rounded-full border border-slate-200"
                          style={{ backgroundColor: meta.defaultAccent }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Custom Accent Color
                </label>
                <div className="flex items-center gap-2">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      className={`w-7 h-7 rounded-full border-2 ${
                        accentColor === hex ? 'border-[#111827] dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Accent ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">
                  Website Copy & Sections
                </h3>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handlePolishWithAI()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#635BFF] hover:underline disabled:opacity-50"
                >
                  {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  <span>Polish with AI</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Hero Headline
                </label>
                <input
                  type="text"
                  value={customHeadline}
                  onChange={(e) => setCustomHeadline(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  About Bio
                </label>
                <textarea
                  rows={3}
                  value={customBio}
                  onChange={(e) => setCustomBio(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-[#E5E7EB] dark:border-slate-800 text-xs">
                {[
                  { label: 'Projects Showcase', val: showProjects, set: setShowProjects },
                  { label: 'Experience Timeline', val: showExperience, set: setShowExperience },
                  { label: 'Core Skills Grid', val: showSkills, set: setShowSkills },
                  { label: 'Education & Credentials', val: showEducation, set: setShowEducation },
                  { label: 'Contact Form', val: showContactForm, set: setShowContactForm },
                  { label: 'Published (Publicly Accessible)', val: isPublished, set: setIsPublished },
                ].map((tog) => (
                  <label key={tog.label} className="flex items-center justify-between py-1 cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{tog.label}</span>
                    <input
                      type="checkbox"
                      checked={tog.val}
                      onChange={(e) => tog.set(e.target.checked)}
                      className="w-4 h-4 accent-[#635BFF]"
                    />
                  </label>
                ))}
              </div>

              {existingSite && (
                confirmDeleteSite ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deletingSite}
                      onClick={() => void handleDeleteSite()}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingSite && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Confirm Delete Site</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingSite}
                      onClick={() => setConfirmDeleteSite(false)}
                      className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSite(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Unpublish & Delete Site</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Inline Live Preview */}
          <div className="lg:col-span-7">
            <PublicPortfolioSite previewPortfolio={previewDoc} />
          </div>
        </div>
      )}

      {activeSubTab === 'preview' && <PublicPortfolioSite previewPortfolio={previewDoc} />}

      {activeSubTab === 'inbox' && (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white mb-4">
            Contact Form Inquiries
          </h2>
          {messages.length === 0 ? (
            <p className="text-sm text-slate-500">
              No inquiries received yet. When visitors submit the contact form on your hosted portfolio, messages appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#E5E7EB] dark:divide-slate-800">
              {messages.map((m) => (
                <div key={m.message_id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[#111827] dark:text-white">
                      {m.sender_name}{' '}
                      <span className="font-normal text-xs text-slate-500">({m.sender_email})</span>
                    </div>
                    {m.subject && (
                      <div className="text-xs font-medium text-[#635BFF]">{m.subject}</div>
                    )}
                    <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                      {m.message}
                    </p>
                    <div className="text-[11px] text-slate-400">
                      {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deletingMessageId === m.message_id}
                    onClick={() => void handleDeleteMessage(m.message_id)}
                    className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-50"
                    aria-label="Delete message"
                  >
                    {deletingMessageId === m.message_id ? (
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
      )}
    </div>
  );
};
