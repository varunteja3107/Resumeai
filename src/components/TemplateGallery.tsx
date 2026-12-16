import React, { useState } from 'react';
import { Bookmark, Check, Eye, X } from 'lucide-react';
import { RESUME_TEMPLATES, SAMPLE_RESUME_CONTENT, TEMPLATE_CATEGORIES } from '../data/templates';
import type { ResumeContent, TemplateDefinition } from '../types/resume';
import { ResumePreviewSheet } from './ResumePreviewSheet';

interface TemplateGalleryProps {
  savedTemplateIds: string[];
  activeResumeContent?: ResumeContent;
  onToggleSaveTemplate: (templateId: string) => void;
  onUseTemplate: (template: TemplateDefinition) => void;
}

export const TemplateGallery: React.FC<TemplateGalleryProps> = ({
  savedTemplateIds,
  activeResumeContent,
  onToggleSaveTemplate,
  onUseTemplate,
}) => {
  const [category, setCategory] = useState<string>('All');
  const [previewTemplate, setPreviewTemplate] = useState<TemplateDefinition | null>(null);

  const filtered =
    category === 'All'
      ? RESUME_TEMPLATES
      : RESUME_TEMPLATES.filter((t) => t.category === category);

  const previewData = activeResumeContent || SAMPLE_RESUME_CONTENT;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-white">
            Template Library
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            16 professionally structured resume layouts across 8 career categories. Preview any layout before applying.
          </p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {filtered.length} templates shown · {savedTemplateIds.length} saved
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              category === cat
                ? 'bg-[#635BFF] text-white'
                : 'bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Template Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filtered.map((tpl) => {
          const isSaved = savedTemplateIds.includes(tpl.template_id);
          return (
            <div
              key={tpl.template_id}
              className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
            >
              {/* Miniature Live Typographic Preview */}
              <div className="relative h-64 bg-slate-100 dark:bg-slate-950 p-4 overflow-hidden border-b border-[#E5E7EB] dark:border-slate-800">
                <div className="origin-top-left scale-[0.38] w-[263%] pointer-events-none select-none">
                  <ResumePreviewSheet
                    id={`preview-card-${tpl.template_id}`}
                    templateId={tpl.template_id}
                    content={{
                      ...previewData,
                      styleConfig: {
                        ...previewData.styleConfig,
                        accentColor: tpl.defaultAccent,
                        fontFamily: tpl.defaultFont,
                        layout: tpl.layout,
                      },
                    }}
                  />
                </div>
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-100 dark:from-slate-950 to-transparent" />
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(tpl)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-[#111827] dark:text-white shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#111827] dark:text-white truncate">
                      {tpl.template_name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onToggleSaveTemplate(tpl.template_id)}
                      aria-label={isSaved ? 'Remove bookmark' : 'Save template'}
                      className={`p-2 rounded-lg transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center ${
                        isSaved
                          ? 'text-[#635BFF] bg-[#635BFF]/10'
                          : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{tpl.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.atsCompatible ? 'ATS Compatible' : 'Visual Portfolio'}</span>
                  </div>

                  <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <div className="mt-4 pt-4 border-t border-[#E5E7EB] dark:border-slate-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] transition-colors min-h-[40px]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Use Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(tpl)}
                    className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
                  >
                    Full View
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Scale Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111827] dark:text-white">
                  {previewTemplate.template_name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {previewTemplate.category} · {previewTemplate.atsCompatible ? 'ATS Compatible' : 'Creative Layout'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUseTemplate(previewTemplate);
                    setPreviewTemplate(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#635BFF] text-white text-xs font-semibold hover:bg-[#5249F5] transition-colors min-h-[40px]"
                >
                  Select This Template
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-6">
              <ResumePreviewSheet
                id="template-modal-preview"
                templateId={previewTemplate.template_id}
                content={{
                  ...previewData,
                  styleConfig: {
                    ...previewData.styleConfig,
                    accentColor: previewTemplate.defaultAccent,
                    fontFamily: previewTemplate.defaultFont,
                    layout: previewTemplate.layout,
                  },
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
