import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Plus,
  Printer,
  Redo2,
  Save,
  Share2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { RESUME_TEMPLATES } from '../data/templates';
import { exportResumeToDocx, exportResumeToPdf } from '../lib/exportUtils';
import { getReadableError, shareOrCopyUrl } from '../lib/safeUtils';
import type {
  ResumeContent,
  ResumeDocument,
  ResumeSectionKey,
  TemplateLayout,
} from '../types/resume';
import { ResumePreviewSheet } from './ResumePreviewSheet';

interface ResumeEditorProps {
  resume: ResumeDocument;
  onSave: (updates: {
    resume_title: string;
    template_id: string;
    resume_content: ResumeContent;
  }) => Promise<void>;
  onToggleShare: (enable: boolean) => Promise<{ is_public: boolean; share_slug: string }>;
  onBack: () => void;
}

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  projects: 'Projects',
  skills: 'Skills',
  education: 'Education',
  certifications: 'Certifications',
  achievements: 'Achievements',
};

const ACCENT_PRESETS = ['#635BFF', '#14B8A6', '#111827', '#1E3A8A', '#0284C7', '#7C3AED', '#0F766E'];

export const ResumeEditor: React.FC<ResumeEditorProps> = ({
  resume,
  onSave,
  onToggleShare,
  onBack,
}) => {
  const [title, setTitle] = useState(resume.resume_title);
  const [templateId, setTemplateId] = useState(resume.template_id);
  const [content, setContent] = useState<ResumeContent>(resume.resume_content);

  const [history, setHistory] = useState<ResumeContent[]>([resume.resume_content]);
  const [historyIdx, setHistoryIdx] = useState(0);

  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [activePanel, setActivePanel] = useState<'content' | 'design'>('content');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'error'>('saved');
  const [editorError, setEditorError] = useState('');
  const [editorStatus, setEditorStatus] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const lastSavedSnapshot = useRef(
    JSON.stringify({
      title: resume.resume_title,
      templateId: resume.template_id,
      content: resume.resume_content,
    })
  );

  // Reset when switching resume doc
  useEffect(() => {
    setTitle(resume.resume_title);
    setTemplateId(resume.template_id);
    setContent(resume.resume_content);
    setHistory([resume.resume_content]);
    setHistoryIdx(0);
    lastSavedSnapshot.current = JSON.stringify({
      title: resume.resume_title,
      templateId: resume.template_id,
      content: resume.resume_content,
    });
    setSaveState('saved');
    setEditorError('');
  }, [resume.resume_id]);

  // Debounced auto-save (>= 1.5s, skips no-ops)
  useEffect(() => {
    const currentSnapshot = JSON.stringify({ title, templateId, content });
    if (currentSnapshot === lastSavedSnapshot.current) {
      return;
    }
    setSaveState('dirty');
    const timer = window.setTimeout(() => {
      setSaveState('saving');
      setEditorError('');
      void onSave({
        resume_title: title,
        template_id: templateId,
        resume_content: content,
      })
        .then(() => {
          lastSavedSnapshot.current = currentSnapshot;
          setSaveState('saved');
        })
        .catch((err) => {
          setSaveState('error');
          setEditorError(getReadableError(err, 'Auto-save failed. Click Save to retry.'));
        });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [title, templateId, content, onSave]);

  const commitContent = (updater: (prev: ResumeContent) => ResumeContent) => {
    setContent((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(0, historyIdx + 1), next].slice(-30));
      setHistoryIdx((idx) => Math.min(idx + 1, 29));
      return next;
    });
  };

  const handleUndo = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    setContent(history[nextIdx]);
  };

  const handleRedo = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    setContent(history[nextIdx]);
  };

  const moveSection = (key: ResumeSectionKey, dir: -1 | 1) => {
    commitContent((prev) => {
      const order = [...prev.sectionOrder];
      const idx = order.indexOf(key);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= order.length) return prev;
      const tmp = order[idx];
      order[idx] = order[target];
      order[target] = tmp;
      return { ...prev, sectionOrder: order };
    });
  };

  const toggleSectionVisibility = (key: ResumeSectionKey) => {
    commitContent((prev) => {
      const hidden = new Set(prev.hiddenSections || []);
      if (hidden.has(key)) hidden.delete(key);
      else hidden.add(key);
      return { ...prev, hiddenSections: Array.from(hidden) };
    });
  };

  const handleManualSave = async () => {
    setSaveState('saving');
    setEditorError('');
    try {
      await onSave({ resume_title: title, template_id: templateId, resume_content: content });
      lastSavedSnapshot.current = JSON.stringify({ title, templateId, content });
      setSaveState('saved');
      setEditorStatus('Resume changes saved to cloud.');
      window.setTimeout(() => setEditorStatus(''), 2500);
    } catch (err) {
      setSaveState('error');
      setEditorError(getReadableError(err, 'Failed to save resume changes.'));
    }
  };

  const handleCopyShareUrl = async () => {
    setShareBusy(true);
    setEditorError('');
    try {
      let slug = resume.share_slug;
      if (!resume.is_public || !slug) {
        const res = await onToggleShare(true);
        slug = res.share_slug;
      }
      const url = `${window.location.origin}/?share=${slug}`;
      const result = await shareOrCopyUrl({
        title: title || 'Resumify AI Resume',
        text: `View my resume: ${title || 'Resume'}`,
        url,
      });
      if (result === 'shared' || result === 'copied') {
        setCopiedLink(true);
        setEditorStatus(
          result === 'shared'
            ? 'Resume share sheet opened.'
            : 'Public resume link copied to clipboard.'
        );
        window.setTimeout(() => {
          setCopiedLink(false);
          setEditorStatus('');
        }, 2500);
      } else if (result === 'failed') {
        setEditorError(`Link enabled: ${url}`);
      }
    } catch (err) {
      setEditorError(getReadableError(err, 'Could not enable public share link.'));
    } finally {
      setShareBusy(false);
    }
  };

  const handlePdfDownload = () => {
    setEditorError('');
    try {
      exportResumeToPdf(content, title);
      setEditorStatus('PDF downloaded.');
      window.setTimeout(() => setEditorStatus(''), 2500);
    } catch (err) {
      setEditorError(getReadableError(err, 'Failed to export PDF.'));
    }
  };

  const handleDocxDownload = async () => {
    setExportBusy(true);
    setEditorError('');
    try {
      await exportResumeToDocx(content, title);
      setEditorStatus('DOCX downloaded.');
      window.setTimeout(() => setEditorStatus(''), 2500);
    } catch (err) {
      setEditorError(getReadableError(err, 'Failed to export DOCX.'));
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Editor Toolbar */}
      <div className="no-print rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            All Resumes
          </button>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Resume title"
            className="font-display font-semibold text-sm sm:text-base bg-transparent border-b border-transparent focus:border-[#635BFF] focus:outline-none text-[#111827] dark:text-white min-w-0 flex-1 truncate"
          />
          <span
            className={`hidden sm:inline text-xs whitespace-nowrap ${
              saveState === 'error'
                ? 'text-red-500 font-medium'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'dirty'
                ? 'Unsaved edits'
                : saveState === 'error'
                  ? 'Save failed'
                  : 'Saved'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIdx <= 0}
            title="Undo"
            className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIdx >= history.length - 1}
            title="Redo"
            className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleManualSave()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={handlePdfDownload}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#635BFF] text-white text-xs font-semibold hover:bg-[#5249F5] min-h-[40px] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleDocxDownload()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 min-h-[40px] whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#635BFF]" />
            <span>{exportBusy ? '...' : 'DOCX'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Print resume"
            className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <Printer className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={shareBusy}
            onClick={() => void handleCopyShareUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-xs font-medium text-[#111827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-[#14B8A6]" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Link Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {editorError && (
        <div className="no-print rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {editorError}
        </div>
      )}

      {editorStatus && (
        <div className="no-print rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 px-4 py-2.5 text-xs text-teal-800 dark:text-teal-200">
          {editorStatus}
        </div>
      )}

      {/* Mobile Edit / Preview Switch */}
      <div className="no-print flex lg:hidden rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
        <button
          type="button"
          onClick={() => setMobileTab('edit')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
            mobileTab === 'edit'
              ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Edit Sections
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
            mobileTab === 'preview'
              ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Live Preview
        </button>
      </div>

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div
          className={`no-print lg:col-span-5 space-y-4 ${
            mobileTab === 'preview' ? 'hidden lg:block' : ''
          }`}
        >
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActivePanel('content')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activePanel === 'content'
                  ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Content & Sections
            </button>
            <button
              type="button"
              onClick={() => setActivePanel('design')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activePanel === 'design'
                  ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Template & Styling
            </button>
          </div>

          {activePanel === 'design' ? (
            <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Template Preset
                </label>
                <select
                  value={templateId}
                  onChange={(e) => {
                    const tpl = RESUME_TEMPLATES.find((t) => t.template_id === e.target.value);
                    setTemplateId(e.target.value);
                    if (tpl) {
                      commitContent((prev) => ({
                        ...prev,
                        styleConfig: {
                          ...prev.styleConfig,
                          accentColor: tpl.defaultAccent,
                          fontFamily: tpl.defaultFont,
                          layout: tpl.layout,
                        },
                      }));
                    }
                  }}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {RESUME_TEMPLATES.map((t) => (
                    <option key={t.template_id} value={t.template_id}>
                      {t.template_name} ({t.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Layout Structure
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'single-column', label: 'Single Column (ATS)' },
                      { id: 'sidebar-left', label: 'Left Sidebar' },
                      { id: 'sidebar-right', label: 'Right Sidebar' },
                      { id: 'two-column-header', label: 'Split Header' },
                      { id: 'executive-band', label: 'Executive Band' },
                    ] as Array<{ id: TemplateLayout; label: string }>
                  ).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() =>
                        commitContent((prev) => ({
                          ...prev,
                          styleConfig: { ...prev.styleConfig, layout: l.id },
                        }))
                      }
                      className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                        content.styleConfig.layout === l.id
                          ? 'border-[#635BFF] bg-[#635BFF]/10 text-[#635BFF]'
                          : 'border-[#E5E7EB] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Accent Color
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        commitContent((prev) => ({
                          ...prev,
                          styleConfig: { ...prev.styleConfig, accentColor: hex },
                        }))
                      }
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${
                        content.styleConfig.accentColor === hex
                          ? 'border-[#111827] dark:border-white scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Accent ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={content.styleConfig.accentColor}
                    onChange={(e) =>
                      commitContent((prev) => ({
                        ...prev,
                        styleConfig: { ...prev.styleConfig, accentColor: e.target.value },
                      }))
                    }
                    className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Typography
                  </label>
                  <select
                    value={content.styleConfig.fontFamily}
                    onChange={(e) =>
                      commitContent((prev) => ({
                        ...prev,
                        styleConfig: {
                          ...prev.styleConfig,
                          fontFamily: e.target.value as 'sans' | 'serif' | 'mono',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="sans">Modern Sans</option>
                    <option value="serif">Editorial Serif</option>
                    <option value="mono">Technical Mono</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Spacing Density
                  </label>
                  <select
                    value={content.styleConfig.density}
                    onChange={(e) =>
                      commitContent((prev) => ({
                        ...prev,
                        styleConfig: {
                          ...prev.styleConfig,
                          density: e.target.value as 'compact' | 'balanced' | 'spacious',
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="compact">Compact</option>
                    <option value="balanced">Balanced</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </div>
              </div>

              {/* Section Ordering & Visibility */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Rearrange & Toggle Sections
                </label>
                <div className="space-y-1.5">
                  {content.sectionOrder.map((secKey, idx) => {
                    const isHidden = (content.hiddenSections || []).includes(secKey);
                    return (
                      <div
                        key={secKey}
                        className="flex items-center justify-between px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 text-xs"
                      >
                        <span className={`font-medium ${isHidden ? 'line-through text-slate-400' : 'text-[#111827] dark:text-white'}`}>
                          {SECTION_LABELS[secKey]}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSection(secKey, -1)}
                            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Move section up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === content.sectionOrder.length - 1}
                            onClick={() => moveSection(secKey, 1)}
                            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Move section down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSectionVisibility(secKey)}
                            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            aria-label={isHidden ? 'Show section' : 'Hide section'}
                          >
                            {isHidden ? <EyeOff className="w-3.5 h-3.5 text-slate-400" /> : <Eye className="w-3.5 h-3.5 text-[#14B8A6]" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Public Link Toggle */}
              <div className="pt-3 border-t border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#635BFF]" />
                  <div>
                    <div className="text-xs font-semibold text-[#111827] dark:text-white">
                      Public Share Link
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {resume.is_public ? 'Anyone with the link can view' : 'Private to your account'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={shareBusy}
                  onClick={() => {
                    setShareBusy(true);
                    void onToggleShare(!resume.is_public).finally(() => setShareBusy(false));
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    resume.is_public
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-[#14B8A6] border border-[#14B8A6]/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {resume.is_public ? 'Enabled' : 'Enable'}
                </button>
              </div>
              {resume.is_public && resume.share_slug && (
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 px-3 py-2 text-xs">
                  <span className="truncate flex-1 font-mono text-slate-600 dark:text-slate-300">
                    {`${window.location.origin}/?share=${resume.share_slug}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareUrl()}
                    className="p-1 text-[#635BFF] hover:opacity-80"
                    aria-label="Copy link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Personal Info */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Personal Header</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={content.personalInfo.fullName}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, fullName: e.target.value },
                      }))
                    }
                    placeholder="Full Name"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={content.personalInfo.headline}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, headline: e.target.value },
                      }))
                    }
                    placeholder="Headline / Role"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    value={content.personalInfo.email}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, email: e.target.value },
                      }))
                    }
                    placeholder="Email"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={content.personalInfo.phone}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, phone: e.target.value },
                      }))
                    }
                    placeholder="Phone"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={content.personalInfo.location}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, location: e.target.value },
                      }))
                    }
                    placeholder="Location"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={content.personalInfo.linkedinUrl}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, linkedinUrl: e.target.value },
                      }))
                    }
                    placeholder="LinkedIn URL"
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={content.personalInfo.website}
                    onChange={(e) =>
                      commitContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, website: e.target.value },
                      }))
                    }
                    placeholder="Portfolio / Website / GitHub"
                    className="sm:col-span-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Summary */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Summary</h3>
                <textarea
                  rows={4}
                  value={content.summary}
                  onChange={(e) => commitContent((p) => ({ ...p, summary: e.target.value }))}
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              {/* Experience */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Experience</h3>
                  <button
                    type="button"
                    onClick={() =>
                      commitContent((p) => ({
                        ...p,
                        experience: [
                          ...p.experience,
                          { id: `exp-${Date.now()}`, company: '', role: '', location: '', startDate: '', endDate: '', bullets: [''] },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Role
                  </button>
                </div>
                {content.experience.map((exp, idx) => (
                  <div key={exp.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={exp.role}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.experience];
                            next[idx] = { ...exp, role: e.target.value };
                            return { ...p, experience: next };
                          })
                        }
                        placeholder="Role"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.experience];
                            next[idx] = { ...exp, company: e.target.value };
                            return { ...p, experience: next };
                          })
                        }
                        placeholder="Company"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitContent((p) => ({
                            ...p,
                            experience: p.experience.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Delete role"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={exp.startDate}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.experience];
                            next[idx] = { ...exp, startDate: e.target.value };
                            return { ...p, experience: next };
                          })
                        }
                        placeholder="Start"
                        className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={exp.endDate}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.experience];
                            next[idx] = { ...exp, endDate: e.target.value };
                            return { ...p, experience: next };
                          })
                        }
                        placeholder="End"
                        className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={exp.location}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.experience];
                            next[idx] = { ...exp, location: e.target.value };
                            return { ...p, experience: next };
                          })
                        }
                        placeholder="Location"
                        className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <textarea
                      rows={3}
                      value={exp.bullets.join('\n')}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...p.experience];
                          next[idx] = { ...exp, bullets: e.target.value.split('\n') };
                          return { ...p, experience: next };
                        })
                      }
                      placeholder="Bullet points (one per line)"
                      className="w-full rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Projects */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Projects</h3>
                  <button
                    type="button"
                    onClick={() =>
                      commitContent((p) => ({
                        ...p,
                        projects: [
                          ...p.projects,
                          { id: `proj-${Date.now()}`, name: '', role: '', technologies: '', link: '', bullets: [''] },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Project
                  </button>
                </div>
                {content.projects.map((pr, idx) => (
                  <div key={pr.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={pr.name}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.projects];
                            next[idx] = { ...pr, name: e.target.value };
                            return { ...p, projects: next };
                          })
                        }
                        placeholder="Project Name"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={pr.technologies}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.projects];
                            next[idx] = { ...pr, technologies: e.target.value };
                            return { ...p, projects: next };
                          })
                        }
                        placeholder="Stack"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitContent((p) => ({
                            ...p,
                            projects: p.projects.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={pr.bullets.join('\n')}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...p.projects];
                          next[idx] = { ...pr, bullets: e.target.value.split('\n') };
                          return { ...p, projects: next };
                        })
                      }
                      placeholder="Project highlights"
                      className="w-full rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Skills & Education */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Skills (comma-separated)</h3>
                <textarea
                  rows={2}
                  value={content.skills.join(', ')}
                  onChange={(e) =>
                    commitContent((p) => ({
                      ...p,
                      skills: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }))
                  }
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Education</h3>
                  <button
                    type="button"
                    onClick={() =>
                      commitContent((p) => ({
                        ...p,
                        education: [
                          ...p.education,
                          { id: `edu-${Date.now()}`, institution: '', degree: '', field: '', startDate: '', endDate: '', gpa: '', highlights: '' },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Education
                  </button>
                </div>
                {content.education.map((ed, idx) => (
                  <div key={ed.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={ed.institution}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...p.education];
                          next[idx] = { ...ed, institution: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      placeholder="Institution"
                      className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ed.degree}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...p.education];
                          next[idx] = { ...ed, degree: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      placeholder="Degree"
                      className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={ed.endDate}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...p.education];
                          next[idx] = { ...ed, endDate: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      placeholder="Year"
                      className="rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={ed.gpa}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...p.education];
                            next[idx] = { ...ed, gpa: e.target.value };
                            return { ...p, education: next };
                          })
                        }
                        placeholder="GPA"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitContent((p) => ({
                            ...p,
                            education: p.education.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Delete education"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Certifications */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Certifications</h3>
                  <button
                    type="button"
                    onClick={() =>
                      commitContent((p) => ({
                        ...p,
                        certifications: [
                          ...(p.certifications || []),
                          { id: `cert-${Date.now()}`, name: '', issuer: '', date: '' },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Certification
                  </button>
                </div>
                {(content.certifications || []).map((cert, idx) => (
                  <div key={cert.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={cert.name}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...(p.certifications || [])];
                          next[idx] = { ...cert, name: e.target.value };
                          return { ...p, certifications: next };
                        })
                      }
                      placeholder="Certification Name"
                      className="sm:col-span-5 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={cert.issuer}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...(p.certifications || [])];
                          next[idx] = { ...cert, issuer: e.target.value };
                          return { ...p, certifications: next };
                        })
                      }
                      placeholder="Issuer"
                      className="sm:col-span-4 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={cert.date}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...(p.certifications || [])];
                          next[idx] = { ...cert, date: e.target.value };
                          return { ...p, certifications: next };
                        })
                      }
                      placeholder="Year"
                      className="sm:col-span-2 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        commitContent((p) => ({
                          ...p,
                          certifications: (p.certifications || []).filter((_, i) => i !== idx),
                        }))
                      }
                      className="sm:col-span-1 justify-self-end p-1 text-slate-400 hover:text-red-600"
                      aria-label="Delete certification"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Achievements */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Achievements (one per line)</h3>
                <textarea
                  rows={3}
                  value={(content.achievements || []).join('\n')}
                  onChange={(e) =>
                    commitContent((p) => ({
                      ...p,
                      achievements: e.target.value.split('\n'),
                    }))
                  }
                  placeholder="Awards, honors, or measurable wins..."
                  className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              {/* Custom Sections */}
              <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827] dark:text-white">Custom Sections</h3>
                  <button
                    type="button"
                    onClick={() =>
                      commitContent((p) => ({
                        ...p,
                        customSections: [
                          ...(p.customSections || []),
                          { id: `cust-${Date.now()}`, title: 'Publications', items: [''] },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Section
                  </button>
                </div>
                {(content.customSections || []).map((sec, idx) => (
                  <div key={sec.id} className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          commitContent((p) => {
                            const next = [...(p.customSections || [])];
                            next[idx] = { ...sec, title: e.target.value };
                            return { ...p, customSections: next };
                          })
                        }
                        placeholder="Section Heading"
                        className="flex-1 rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          commitContent((p) => ({
                            ...p,
                            customSections: (p.customSections || []).filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Delete custom section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={sec.items.join('\n')}
                      onChange={(e) =>
                        commitContent((p) => {
                          const next = [...(p.customSections || [])];
                          next[idx] = { ...sec, items: e.target.value.split('\n') };
                          return { ...p, customSections: next };
                        })
                      }
                      placeholder="Entries (one per line)"
                      className="w-full rounded border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Live Preview */}
        <div
          className={`lg:col-span-7 rounded-2xl bg-slate-100 dark:bg-slate-950/70 border border-[#E5E7EB] dark:border-slate-800 p-3 sm:p-6 overflow-x-auto ${
            mobileTab === 'edit' ? 'hidden lg:block' : ''
          }`}
        >
          <ResumePreviewSheet content={content} templateId={templateId} />
        </div>
      </div>
    </div>
  );
};
