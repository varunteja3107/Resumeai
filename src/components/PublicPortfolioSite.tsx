import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  Send,
} from 'lucide-react';
import { exportResumeToPdf } from '../lib/exportUtils';
import { getPublicPortfolioSite, submitPortfolioMessage } from '../lib/firestoreStore';
import { sanitizeHttpUrl } from '../lib/safeUtils';
import type { PortfolioSiteDocument, PortfolioTheme } from '../types/resume';

export const PORTFOLIO_THEME_META: Record<
  PortfolioTheme,
  {
    name: string;
    isDark: boolean;
    bgClass: string;
    surfaceClass: string;
    headerClass: string;
    borderClass: string;
    textClass: string;
    mutedClass: string;
    defaultAccent: string;
  }
> = {
  'indigo-editorial': {
    name: 'Indigo Editorial',
    isDark: false,
    bgClass: 'bg-[#F8FAFC]',
    surfaceClass: 'bg-white',
    headerClass: 'bg-white/90',
    borderClass: 'border-[#E5E7EB]',
    textClass: 'text-[#111827]',
    mutedClass: 'text-slate-600',
    defaultAccent: '#635BFF',
  },
  'teal-minimal': {
    name: 'Teal Minimal',
    isDark: false,
    bgClass: 'bg-[#F9FBFA]',
    surfaceClass: 'bg-white',
    headerClass: 'bg-white/90',
    borderClass: 'border-slate-200',
    textClass: 'text-slate-900',
    mutedClass: 'text-slate-600',
    defaultAccent: '#0D9488',
  },
  'slate-executive': {
    name: 'Slate Executive',
    isDark: false,
    bgClass: 'bg-[#F3F4F6]',
    surfaceClass: 'bg-white',
    headerClass: 'bg-white/90',
    borderClass: 'border-slate-300',
    textClass: 'text-slate-900',
    mutedClass: 'text-slate-600',
    defaultAccent: '#1E3A8A',
  },
  'emerald-studio': {
    name: 'Emerald Studio',
    isDark: false,
    bgClass: 'bg-[#FAFBF9]',
    surfaceClass: 'bg-white',
    headerClass: 'bg-white/90',
    borderClass: 'border-slate-200',
    textClass: 'text-slate-900',
    mutedClass: 'text-slate-600',
    defaultAccent: '#059669',
  },
  'obsidian-dark': {
    name: 'Obsidian Dark',
    isDark: true,
    bgClass: 'bg-[#090D16]',
    surfaceClass: 'bg-[#111827]',
    headerClass: 'bg-[#111827]/90',
    borderClass: 'border-slate-800',
    textClass: 'text-slate-100',
    mutedClass: 'text-slate-400',
    defaultAccent: '#14B8A6',
  },
};

interface PublicPortfolioSiteProps {
  slug?: string;
  previewPortfolio?: PortfolioSiteDocument;
}

export const PublicPortfolioSite: React.FC<PublicPortfolioSiteProps> = ({
  slug,
  previewPortfolio,
}) => {
  const [site, setSite] = useState<PortfolioSiteDocument | null>(previewPortfolio || null);
  const [loading, setLoading] = useState(!previewPortfolio && Boolean(slug));

  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [sendError, setSendError] = useState('');

  useEffect(() => {
    if (previewPortfolio) {
      setSite(previewPortfolio);
      setLoading(false);
      return;
    }
    if (!slug) return;
    setLoading(true);
    void getPublicPortfolioSite(slug)
      .then((res) => setSite(res))
      .catch(() => setSite(null))
      .finally(() => setLoading(false));
  }, [slug, previewPortfolio]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950">
        <Loader2 className="w-6 h-6 animate-spin text-[#635BFF]" />
      </div>
    );
  }

  if (!site) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-[#E5E7EB] p-8 text-center">
          <h1 className="font-display text-xl font-bold text-[#111827]">
            Portfolio site unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            This personal portfolio does not exist or has been unpublished by its owner.
          </p>
          <a
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Build Yours on Resumify AI
          </a>
        </div>
      </div>
    );
  }

  const themeMeta = PORTFOLIO_THEME_META[site.theme] || PORTFOLIO_THEME_META['indigo-editorial'];
  const accent = site.accent_color || themeMeta.defaultAccent;
  const data = site.portfolio_data;
  const { personalInfo } = data;
  const headline = site.custom_headline || personalInfo.headline || 'Professional Portfolio';
  const bio = site.custom_bio || data.summary || '';

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!site.is_published) {
      setSendError('Publish your portfolio site first so visitors can submit contact inquiries.');
      return;
    }
    if (!senderName.trim() || !senderEmail.trim() || !message.trim()) {
      setSendError('Please fill in your name, email, and message.');
      return;
    }
    setSending(true);
    setSendError('');
    try {
      await submitPortfolioMessage({
        portfolio_slug: site.slug,
        owner_uid: site.user_id,
        sender_name: senderName,
        sender_email: senderEmail,
        subject: subject || `Portfolio inquiry from ${senderName}`,
        message,
      });
      setSentSuccess(true);
      setSenderName('');
      setSenderEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`${previewPortfolio ? 'rounded-2xl border overflow-hidden' : 'min-h-screen'} ${themeMeta.bgClass} ${themeMeta.textClass} ${themeMeta.borderClass}`}>
      {/* Sticky Top Bar (3-zone contract) */}
      <header className={`sticky top-0 z-30 border-b ${themeMeta.borderClass} ${themeMeta.headerClass} backdrop-blur-md`}>
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#hero"
            className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            {personalInfo.fullName || 'Portfolio'}
          </a>

          <nav className={`hidden md:flex items-center gap-6 text-xs font-medium ${themeMeta.mutedClass}`}>
            {site.show_projects && data.projects.length > 0 && (
              <a href="#projects" className="hover:opacity-75 whitespace-nowrap shrink-0">Projects</a>
            )}
            {site.show_experience && data.experience.length > 0 && (
              <a href="#experience" className="hover:opacity-75 whitespace-nowrap shrink-0">Experience</a>
            )}
            {site.show_skills && data.skills.length > 0 && (
              <a href="#skills" className="hover:opacity-75 whitespace-nowrap shrink-0">Skills</a>
            )}
            {site.show_contact_form && (
              <a href="#contact" className="hover:opacity-75 whitespace-nowrap shrink-0">Contact</a>
            )}
          </nav>

          <button
            type="button"
            onClick={() => exportResumeToPdf(data, personalInfo.fullName || 'resume')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
            style={{ backgroundColor: accent }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Resume PDF</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 sm:py-16 space-y-16">
        {/* Hero */}
        <section id="hero" className="space-y-5 max-w-3xl">
          {personalInfo.location && (
            <div className={`inline-flex items-center gap-1.5 text-xs ${themeMeta.mutedClass}`}>
              <MapPin className="w-3.5 h-3.5" />
              <span>{personalInfo.location}</span>
            </div>
          )}

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] [text-wrap:balance]">
            {personalInfo.fullName || 'Your Name'}
          </h1>

          <p className="text-lg sm:text-xl font-medium" style={{ color: accent }}>
            {headline}
          </p>

          {bio && (
            <p className={`text-base leading-relaxed ${themeMeta.mutedClass}`}>
              {bio}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {site.show_contact_form && (
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
                style={{ backgroundColor: accent }}
              >
                <Mail className="w-4 h-4" />
                <span>Get in Touch</span>
              </a>
            )}
            {sanitizeHttpUrl(personalInfo.linkedinUrl) && (
              <a
                href={sanitizeHttpUrl(personalInfo.linkedinUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} px-4 py-2.5 text-sm font-medium min-h-[44px]`}
              >
                <Linkedin className="w-4 h-4" />
                <span>LinkedIn</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
              </a>
            )}
            {sanitizeHttpUrl(personalInfo.website) && (
              <a
                href={sanitizeHttpUrl(personalInfo.website)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} px-4 py-2.5 text-sm font-medium min-h-[44px]`}
              >
                <Globe className="w-4 h-4" />
                <span>Website</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
              </a>
            )}
          </div>
        </section>

        {/* Projects Showcase */}
        {site.show_projects && data.projects.length > 0 && (
          <section id="projects" className={`pt-12 border-t ${themeMeta.borderClass} space-y-6`}>
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                Featured Projects
              </h2>
              <p className={`mt-1 text-sm ${themeMeta.mutedClass}`}>
                Selected engineering, product, and creative work.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.projects.map((proj) => {
                const safeLink = sanitizeHttpUrl(proj.link);
                return (
                <div
                  key={proj.id}
                  className={`rounded-2xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} p-6 flex flex-col justify-between`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display text-lg font-semibold">
                        {proj.name}
                      </h3>
                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg hover:opacity-75 shrink-0"
                          style={{ color: accent }}
                          aria-label={`Open ${proj.name}`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    {proj.technologies && (
                      <div className={`mt-1 text-xs font-mono ${themeMeta.mutedClass}`}>
                        {proj.technologies}
                      </div>
                    )}
                    <ul className={`mt-4 space-y-2 text-sm leading-relaxed ${themeMeta.mutedClass}`}>
                      {proj.bullets
                        .filter((b) => b.trim())
                        .map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                    </ul>
                  </div>

                  {safeLink && (
                    <div className={`mt-5 pt-4 border-t ${themeMeta.borderClass}`}>
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold"
                        style={{ color: accent }}
                      >
                        <span>View Project</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Experience */}
        {site.show_experience && data.experience.length > 0 && (
          <section id="experience" className={`pt-12 border-t ${themeMeta.borderClass} space-y-6`}>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Experience
            </h2>
            <div className="space-y-6">
              {data.experience.map((exp) => (
                <div
                  key={exp.id}
                  className={`rounded-2xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} p-6`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold">
                        {exp.role}
                      </h3>
                      <div className="text-sm font-medium" style={{ color: accent }}>
                        {exp.company}
                        {exp.location ? <span className={themeMeta.mutedClass}> · {exp.location}</span> : null}
                      </div>
                    </div>
                    <div className={`text-xs font-mono tabular-nums ${themeMeta.mutedClass}`}>
                      {[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}
                    </div>
                  </div>
                  <ul className={`mt-4 space-y-2 text-sm list-disc pl-5 ${themeMeta.mutedClass}`}>
                    {exp.bullets
                      .filter((b) => b.trim())
                      .map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Skills & Education */}
        {(site.show_skills || site.show_education) && (
          <section id="skills" className={`pt-12 border-t ${themeMeta.borderClass} grid grid-cols-1 md:grid-cols-12 gap-8`}>
            {site.show_skills && data.skills.length > 0 && (
              <div className={site.show_education && data.education.length > 0 ? 'md:col-span-6 space-y-4' : 'md:col-span-12 space-y-4'}>
                <h2 className="font-display text-xl font-bold tracking-tight">
                  Core Skills
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.skills.map((skill, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} px-3.5 py-2.5 text-xs font-medium`}
                    >
                      {skill}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {site.show_education && data.education.length > 0 && (
              <div className={site.show_skills && data.skills.length > 0 ? 'md:col-span-6 space-y-4' : 'md:col-span-12 space-y-4'}>
                <h2 className="font-display text-xl font-bold tracking-tight">
                  Education & Credentials
                </h2>
                <div className="space-y-3">
                  {data.education.map((edu) => (
                    <div
                      key={edu.id}
                      className={`rounded-xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} p-4`}
                    >
                      <div className="font-semibold text-sm">
                        {edu.degree}{edu.field ? ` in ${edu.field}` : ''}
                      </div>
                      <div className={`text-xs mt-0.5 ${themeMeta.mutedClass}`}>
                        {edu.institution} · {[edu.startDate, edu.endDate].filter(Boolean).join(' – ')}
                      </div>
                    </div>
                  ))}
                  {data.certifications.map((cert) => (
                    <div
                      key={cert.id}
                      className={`rounded-xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} p-4`}
                    >
                      <div className="font-semibold text-sm">{cert.name}</div>
                      <div className={`text-xs mt-0.5 ${themeMeta.mutedClass}`}>
                        {[cert.issuer, cert.date].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Contact Form */}
        {site.show_contact_form && (
          <section id="contact" className={`pt-12 border-t ${themeMeta.borderClass}`}>
            <div className={`rounded-2xl border ${themeMeta.borderClass} ${themeMeta.surfaceClass} p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8`}>
              <div className="lg:col-span-5 space-y-3">
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Let&apos;s connect
                </h2>
                <p className={`text-sm leading-relaxed ${themeMeta.mutedClass}`}>
                  Send a message directly regarding roles, collaborations, or project inquiries.
                </p>
                {personalInfo.email && (
                  <div className="pt-2 text-xs font-mono" style={{ color: accent }}>
                    {personalInfo.email}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                {sentSuccess ? (
                  <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-6 space-y-2">
                    <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-semibold text-sm">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Message delivered</span>
                    </div>
                    <p className={`text-xs ${themeMeta.mutedClass}`}>
                      Thank you for reaching out. Your inquiry has been saved to {personalInfo.fullName}&apos;s inbox.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSentSuccess(false)}
                      className="mt-2 text-xs font-semibold underline"
                      style={{ color: accent }}
                    >
                      Send another message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Your Name"
                        className={`rounded-xl border ${themeMeta.borderClass} ${themeMeta.bgClass} px-3.5 py-2.5 text-sm`}
                      />
                      <input
                        type="email"
                        required
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        placeholder="Your Email"
                        className={`rounded-xl border ${themeMeta.borderClass} ${themeMeta.bgClass} px-3.5 py-2.5 text-sm`}
                      />
                    </div>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Subject (Optional)"
                      className={`w-full rounded-xl border ${themeMeta.borderClass} ${themeMeta.bgClass} px-3.5 py-2.5 text-sm`}
                    />
                    <textarea
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write your message..."
                      className={`w-full rounded-xl border ${themeMeta.borderClass} ${themeMeta.bgClass} px-3.5 py-2.5 text-sm`}
                    />
                    {sendError && (
                      <div className="text-xs text-red-500">{sendError}</div>
                    )}
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold text-white min-h-[44px]"
                      style={{ backgroundColor: accent }}
                    >
                      <Send className="w-4 h-4" />
                      <span>{sending ? 'Sending...' : 'Send Message'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className={`border-t ${themeMeta.borderClass} py-6 px-6`}>
        <div className={`max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs ${themeMeta.mutedClass}`}>
          <span>© {new Date().getFullYear()} {personalInfo.fullName}</span>
          <a href="/" className="hover:underline">Built with Resumify AI</a>
        </div>
      </footer>
    </div>
  );
};
