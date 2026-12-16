import React, { useEffect, useState } from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import { exportResumeToDocx, exportResumeToPdf } from '../lib/exportUtils';
import { getPublicSharedResume } from '../lib/firestoreStore';
import type { ResumeContent } from '../types/resume';
import { ResumePreviewSheet } from './ResumePreviewSheet';

export const PublicShareView: React.FC<{ shareId: string }> = ({ shareId }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    resume_title: string;
    template_id: string;
    resume_content: ResumeContent;
  } | null>(null);

  useEffect(() => {
    void getPublicSharedResume(shareId)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [shareId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950">
        <Loader2 className="w-6 h-6 animate-spin text-[#635BFF]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 p-8 text-center">
          <h1 className="font-display text-xl font-bold text-[#111827] dark:text-white">
            Shared resume not found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            This public link may have been disabled by its owner.
          </p>
          <a
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to Resumify AI
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-12">
      <header className="no-print sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-[#E5E7EB] dark:border-slate-800 px-6 h-16 flex items-center justify-between gap-4">
        <a href="/" className="font-display text-base font-bold text-[#111827] dark:text-white">
          Resumify AI
        </a>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportResumeToPdf(data.resume_content, data.resume_title)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => void exportResumeToDocx(data.resume_content, data.resume_title)}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-2 text-xs font-medium text-[#111827] dark:text-white"
          >
            DOCX
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300"
            aria-label="Print"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 sm:p-8">
        <ResumePreviewSheet content={data.resume_content} templateId={data.template_id} />
      </div>
    </div>
  );
};
