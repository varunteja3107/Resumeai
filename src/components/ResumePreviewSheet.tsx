import React from 'react';
import { Globe, Linkedin, Mail, MapPin, Phone } from 'lucide-react';
import { RESUME_TEMPLATES } from '../data/templates';
import type { ResumeContent, ResumeSectionKey } from '../types/resume';

interface ResumePreviewSheetProps {
  content: ResumeContent;
  templateId: string;
  compactScale?: boolean;
  id?: string;
}

export const ResumePreviewSheet: React.FC<ResumePreviewSheetProps> = ({
  content,
  templateId,
  compactScale = false,
  id = 'resume-print-sheet',
}) => {
  const template =
    RESUME_TEMPLATES.find((t) => t.template_id === templateId) || RESUME_TEMPLATES[0];

  const accent = content.styleConfig?.accentColor || template.defaultAccent || '#635BFF';
  const fontChoice = content.styleConfig?.fontFamily || template.defaultFont || 'sans';
  const layout = content.styleConfig?.layout || template.layout || 'single-column';
  const density = content.styleConfig?.density || 'balanced';

  const fontClass =
    fontChoice === 'serif'
      ? 'font-serif-classic'
      : fontChoice === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const padClass =
    density === 'compact'
      ? 'p-6 text-[11px] leading-[1.42]'
      : density === 'spacious'
        ? 'p-10 text-[12px] leading-[1.6]'
        : 'p-8 text-[11.5px] leading-[1.5]';

  const gapClass =
    density === 'compact' ? 'space-y-3' : density === 'spacious' ? 'space-y-5' : 'space-y-4';

  const hidden = new Set(content.hiddenSections || []);
  const order: ResumeSectionKey[] =
    content.sectionOrder?.length
      ? content.sectionOrder
      : ['summary', 'experience', 'projects', 'skills', 'education', 'certifications', 'achievements'];

  const { personalInfo } = content;
  const contacts = [
    personalInfo.email ? { icon: Mail, text: personalInfo.email } : null,
    personalInfo.phone ? { icon: Phone, text: personalInfo.phone } : null,
    personalInfo.location ? { icon: MapPin, text: personalInfo.location } : null,
    personalInfo.website ? { icon: Globe, text: personalInfo.website } : null,
    personalInfo.linkedinUrl ? { icon: Linkedin, text: personalInfo.linkedinUrl.replace(/^https?:\/\/(www\.)?/, '') } : null,
  ].filter(Boolean) as Array<{ icon: React.ComponentType<{ className?: string }>; text: string }>;

  const renderSectionHeading = (title: string) => (
    <div className="mb-2 border-b pb-1" style={{ borderColor: `${accent}30` }}>
      <h3
        className="text-[10.5px] font-bold tracking-[0.08em] uppercase"
        style={{ color: accent }}
      >
        {title}
      </h3>
    </div>
  );

  const renderSection = (key: ResumeSectionKey, isSidebar = false) => {
    if (hidden.has(key)) return null;

    if (key === 'summary' && content.summary?.trim()) {
      return (
        <section key="summary">
          {renderSectionHeading('Summary')}
          <p className="text-slate-700 whitespace-pre-line">{content.summary}</p>
        </section>
      );
    }

    if (key === 'experience' && content.experience?.length > 0) {
      return (
        <section key="experience">
          {renderSectionHeading('Experience')}
          <div className="space-y-3">
            {content.experience.map((exp) => (
              <div key={exp.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {exp.role || 'Role'}
                    {exp.company ? <span className="font-normal text-slate-600"> · {exp.company}</span> : null}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                    {[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}
                  </div>
                </div>
                {exp.location && (
                  <div className="text-[10px] text-slate-500 mb-1">{exp.location}</div>
                )}
                {exp.bullets?.length > 0 && (
                  <ul className="mt-1 space-y-1 list-disc pl-4 text-slate-700">
                    {exp.bullets
                      .filter((b) => b.trim())
                      .map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'projects' && content.projects?.length > 0) {
      return (
        <section key="projects">
          {renderSectionHeading('Projects')}
          <div className="space-y-2.5">
            {content.projects.map((proj) => (
              <div key={proj.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {proj.name}
                    {proj.role ? <span className="font-normal text-slate-600"> · {proj.role}</span> : null}
                  </div>
                  {proj.link && (
                    <span className="text-[10px] truncate max-w-[180px]" style={{ color: accent }}>
                      {proj.link}
                    </span>
                  )}
                </div>
                {proj.technologies && (
                  <div className="text-[10px] text-slate-500 mb-1">{proj.technologies}</div>
                )}
                {proj.bullets?.length > 0 && (
                  <ul className="mt-1 space-y-1 list-disc pl-4 text-slate-700">
                    {proj.bullets
                      .filter((b) => b.trim())
                      .map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'education' && content.education?.length > 0) {
      return (
        <section key="education">
          {renderSectionHeading('Education')}
          <div className="space-y-2">
            {content.education.map((edu) => (
              <div key={edu.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {edu.degree}
                    {edu.field ? ` in ${edu.field}` : ''}
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                    {[edu.startDate, edu.endDate].filter(Boolean).join(' – ')}
                  </div>
                </div>
                <div className="text-slate-600">
                  {[edu.institution, edu.gpa ? `GPA: ${edu.gpa}` : ''].filter(Boolean).join(' · ')}
                </div>
                {edu.highlights && <div className="text-[10.5px] text-slate-500 mt-0.5">{edu.highlights}</div>}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (key === 'skills' && content.skills?.length > 0) {
      return (
        <section key="skills">
          {renderSectionHeading('Skills')}
          {isSidebar ? (
            <ul className="space-y-1 text-slate-700">
              {content.skills.map((skill, idx) => (
                <li key={idx} className="flex items-center gap-1.5">
                  <span className="w-1 h-1 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                  <span>{skill}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-700 leading-relaxed">{content.skills.join('  ·  ')}</p>
          )}
        </section>
      );
    }

    if (key === 'certifications' && content.certifications?.length > 0) {
      return (
        <section key="certifications">
          {renderSectionHeading('Certifications')}
          <ul className="space-y-1 text-slate-700">
            {content.certifications.map((cert) => (
              <li key={cert.id}>
                <span className="font-medium text-slate-900">{cert.name}</span>
                {cert.issuer || cert.date ? (
                  <span className="text-slate-500">
                    {' '}
                    — {[cert.issuer, cert.date].filter(Boolean).join(' · ')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      );
    }

    if (key === 'achievements' && content.achievements?.length > 0) {
      return (
        <section key="achievements">
          {renderSectionHeading('Achievements')}
          <ul className="space-y-1 list-disc pl-4 text-slate-700">
            {content.achievements
              .filter((a) => a.trim())
              .map((ach, idx) => (
                <li key={idx}>{ach}</li>
              ))}
          </ul>
        </section>
      );
    }

    return null;
  };

  const renderCustomSections = () =>
    (content.customSections || []).map((sec) => {
      if (!sec.title || sec.items.length === 0) return null;
      return (
        <section key={sec.id}>
          {renderSectionHeading(sec.title)}
          <ul className="space-y-1 list-disc pl-4 text-slate-700">
            {sec.items
              .filter((item) => item.trim())
              .map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
          </ul>
        </section>
      );
    });

  const sidebarKeys = new Set<ResumeSectionKey>(['skills', 'education', 'certifications']);
  const isSidebarLayout = layout === 'sidebar-left' || layout === 'sidebar-right';
  const mainOrder = order.filter((k) => !isSidebarLayout || !sidebarKeys.has(k));
  const sideOrder = order.filter((k) => isSidebarLayout && sidebarKeys.has(k));

  const renderHeader = () => {
    if (template.headerStyle === 'band' || layout === 'executive-band') {
      return (
        <header
          className="-mx-8 -mt-8 mb-6 px-8 py-6 text-white"
          style={{ backgroundColor: accent }}
        >
          <h1 className="text-2xl font-bold tracking-tight">
            {personalInfo.fullName || 'Your Name'}
          </h1>
          {personalInfo.headline && (
            <p className="mt-1 text-sm text-white/90 font-medium">{personalInfo.headline}</p>
          )}
          {contacts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-white/85">
              {contacts.map((c, idx) => (
                <span key={idx} className="inline-flex items-center gap-1">
                  <c.icon className="w-3 h-3" />
                  <span>{c.text}</span>
                </span>
              ))}
            </div>
          )}
        </header>
      );
    }

    if (template.headerStyle === 'centered') {
      return (
        <header className="mb-5 border-b pb-4 text-center" style={{ borderColor: accent }}>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {personalInfo.fullName || 'Your Name'}
          </h1>
          {personalInfo.headline && (
            <p className="mt-0.5 text-sm font-medium" style={{ color: accent }}>
              {personalInfo.headline}
            </p>
          )}
          {contacts.length > 0 && (
            <div className="mt-2.5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-slate-600">
              {contacts.map((c, idx) => (
                <span key={idx} className="inline-flex items-center gap-1">
                  <c.icon className="w-3 h-3 text-slate-400" />
                  <span>{c.text}</span>
                </span>
              ))}
            </div>
          )}
        </header>
      );
    }

    if (template.headerStyle === 'split' || layout === 'two-column-header') {
      return (
        <header
          className="mb-5 border-b-2 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
          style={{ borderColor: accent }}
        >
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {personalInfo.fullName || 'Your Name'}
            </h1>
            {personalInfo.headline && (
              <p className="mt-0.5 text-sm font-medium" style={{ color: accent }}>
                {personalInfo.headline}
              </p>
            )}
          </div>
          {contacts.length > 0 && (
            <div className="flex flex-col sm:items-end gap-0.5 text-[10px] text-slate-600">
              {contacts.map((c, idx) => (
                <span key={idx} className="inline-flex items-center gap-1.5">
                  <c.icon className="w-3 h-3 text-slate-400" />
                  <span>{c.text}</span>
                </span>
              ))}
            </div>
          )}
        </header>
      );
    }

    return (
      <header className="mb-5 border-b-2 pb-4" style={{ borderColor: accent }}>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          {personalInfo.fullName || 'Your Name'}
        </h1>
        {personalInfo.headline && (
          <p className="mt-0.5 text-sm font-medium" style={{ color: accent }}>
            {personalInfo.headline}
          </p>
        )}
        {contacts.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-600">
            {contacts.map((c, idx) => (
              <span key={idx} className="inline-flex items-center gap-1">
                <c.icon className="w-3 h-3 text-slate-400" />
                <span>{c.text}</span>
              </span>
            ))}
          </div>
        )}
      </header>
    );
  };

  return (
    <div
      id={id}
      className={`print-only-sheet bg-white text-slate-900 shadow-sm border border-[#E5E7EB] mx-auto w-full max-w-[816px] min-h-[1056px] overflow-hidden ${fontClass} ${padClass} ${
        compactScale ? 'text-[10px]' : ''
      }`}
    >
      {renderHeader()}

      {isSidebarLayout ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {layout === 'sidebar-left' && (
            <aside className={`md:col-span-4 bg-slate-50/80 p-4 rounded-lg border border-slate-100 ${gapClass}`}>
              {sideOrder.map((k) => renderSection(k, true))}
            </aside>
          )}

          <div className={`md:col-span-8 ${gapClass}`}>
            {mainOrder.map((k) => renderSection(k, false))}
            {renderCustomSections()}
          </div>

          {layout === 'sidebar-right' && (
            <aside className={`md:col-span-4 bg-slate-50/80 p-4 rounded-lg border border-slate-100 ${gapClass}`}>
              {sideOrder.map((k) => renderSection(k, true))}
            </aside>
          )}
        </div>
      ) : (
        <div className={gapClass}>
          {order.map((k) => renderSection(k, false))}
          {renderCustomSections()}
        </div>
      )}
    </div>
  );
};
