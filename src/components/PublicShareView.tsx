import React, { useEffect, useState } from 'react';
import { Check, Download, Loader2, Printer, Share2 } from 'lucide-react';
import { exportResumeToDocx, exportResumeToPdf } from '../lib/exportUtils';
import { getPublicSharedResume } from '../lib/firestoreStore';
import { getReadableError, shareOrCopyUrl } from '../lib/safeUtils';
import type { ResumeContent } from '../types/resume';
import { ResumePreviewSheet } from './ResumePreviewSheet';

export const PublicShareView: React.FC<{ shareId: string }> = ({ shareId }) => {
  const [loading, setLoading] = useState(true);
  const [exportBusy, setExportBusy] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [notice, setNotice] = useState('');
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

  const handleShare = async () => {
    setNotice('');
    const res = await shareOrCopyUrl({
      title: data.resume_title,
      url: window.location.href,
    });
    if (res === 'shared' || res === 'copied') {
      setSharedCopied(true);
      window.setTimeout(() => setSharedCopied(false), 2000);
    } else if (res === 'failed') {
      setNotice('Copy the link from your browser address bar to share.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 pb-12">
      <header className="no-print sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-[#E5E7EB] dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
        <a href="/" className="font-display text-base font-bold text-[#111827] dark:text-white whitespace-nowrap shrink-0">
          Resumify AI
        </a>
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setNotice('');
              try {
                exportResumeToPdf(data.resume_content, data.resume_title);
              } catch (err) {
                setNotice(getReadableError(err, 'Failed to export PDF.'));
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-3 sm:px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={async () => {
              setExportBusy(true);
              setNotice('');
              try {
                await exportResumeToDocx(data.resume_content, data.resume_title);
              } catch (err) {
                setNotice(getReadableError(err, 'Failed to export DOCX.'));
              } finally {
                setExportBusy(false);
              }
            }}
            className="rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-2 text-xs font-medium text-[#111827] dark:text-white whitespace-nowrap min-h-[40px] disabled:opacity-60"
          >
            {exportBusy ? '...' : 'DOCX'}
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] dark:border-slate-700 px-3 py-2 text-xs font-medium text-[#111827] dark:text-white whitespace-nowrap min-h-[40px]"
            aria-label="Share resume link"
          >
            {sharedCopied ? <Check className="w-3.5 h-3.5 text-[#14B8A6]" /> : <Share2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{sharedCopied ? 'Copied' : 'Share'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="p-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 text-slate-600 dark:text-slate-300 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Print"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </header>

      {notice && (
        <div className="no-print max-w-5xl mx-auto px-4 sm:px-8 pt-4">
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {notice}
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto p-4 sm:p-8">
        <ResumePreviewSheet content={data.resume_content} templateId={data.template_id} />
      </div>
    </div>
  );
};
