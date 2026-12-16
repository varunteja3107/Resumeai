import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileUp,
  Linkedin,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  verifyAndAnalyzeLinkedInWithAI,
  type LinkedInVerificationInfo,
  type ParsedProfilePayload,
} from '../lib/aiClient';
import { extractUploadInput } from '../lib/exportUtils';
import { getReadableError } from '../lib/safeUtils';

interface LinkedInSyncCardProps {
  initialLinkedinUrl?: string;
  candidateNameHint?: string;
  onApplyVerifiedProfile: (
    parsed: ParsedProfilePayload,
    verification: LinkedInVerificationInfo
  ) => Promise<void> | void;
  actionLabel?: string;
}

export const LinkedInSyncCard: React.FC<LinkedInSyncCardProps> = ({
  initialLinkedinUrl = '',
  candidateNameHint = '',
  onApplyVerifiedProfile,
  actionLabel = 'Verify & Auto-Fill Profile',
}) => {
  const [linkedinUrl, setLinkedinUrl] = useState(initialLinkedinUrl);
  const [pastedText, setPastedText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileRawText, setFileRawText] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');
  const [fileReading, setFileReading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verification, setVerification] = useState<LinkedInVerificationInfo | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setFileReading(true);
    try {
      const extracted = await extractUploadInput(file);
      setFileName(file.name);
      setFileRawText(extracted.rawText);
      setFileBase64(extracted.fileBase64);
      setFileMimeType(extracted.mimeType);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Unable to read LinkedIn PDF or file.'));
    } finally {
      setFileReading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkedinUrl.trim()) {
      setErrorMsg('Please enter your LinkedIn profile URL.');
      return;
    }
    setVerifying(true);
    setErrorMsg('');
    try {
      const combinedText = [
        pastedText.trim() ? `Pasted LinkedIn Profile Text:\n${pastedText.trim()}` : '',
        fileRawText.trim() ? `Uploaded LinkedIn PDF / Export:\n${fileRawText.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const result = await verifyAndAnalyzeLinkedInWithAI({
        linkedinUrl: linkedinUrl.trim(),
        rawText: combinedText,
        fileBase64,
        mimeType: fileMimeType,
        candidateNameHint,
      });

      setLinkedinUrl(result.verification.canonicalUrl);
      setVerification(result.verification);
      await onApplyVerifiedProfile(result.profile, result.verification);
    } catch (err) {
      setErrorMsg(getReadableError(err, 'Failed to verify LinkedIn profile.'));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E5E7EB] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-[#111827] dark:text-white flex items-center gap-2">
            <Linkedin className="w-4 h-4 text-[#635BFF]" />
            <span>Verify &amp; Sync LinkedIn Profile</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Enter your LinkedIn link to verify your profile and auto-fill certifications, projects, internships, work experience, education, and skills.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#14B8A6]">
          <ShieldCheck className="w-4 h-4" />
          No Fabricated Data
        </span>
      </div>

      <form onSubmit={(e) => void handleVerify(e)} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            required
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="https://www.linkedin.com/in/your-profile"
            className="flex-1 rounded-xl border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#635BFF]"
          />
          <button
            type="submit"
            disabled={verifying || fileReading || !linkedinUrl.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-60 min-h-[44px] whitespace-nowrap"
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing LinkedIn...</span>
              </>
            ) : (
              <>
                <Linkedin className="w-4 h-4" />
                <span>{actionLabel}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="font-medium text-[#635BFF] hover:underline"
          >
            {showAdvanced
              ? 'Hide LinkedIn PDF / Section Paste Options'
              : 'Optional: Attach LinkedIn PDF export or paste private sections'}
          </button>
          {fileName && (
            <span className="text-[#14B8A6] font-medium truncate max-w-[260px]">
              Attached: {fileName}
            </span>
          )}
        </div>

        {showAdvanced && (
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E5E7EB] dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="cursor-pointer inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#635BFF]">
                <FileUp className="w-3.5 h-3.5 text-[#635BFF]" />
                <span>{fileReading ? 'Reading PDF...' : 'Upload LinkedIn PDF / Resume'}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                />
              </label>
              {fileName && (
                <button
                  type="button"
                  onClick={() => {
                    setFileName('');
                    setFileRawText('');
                    setFileBase64('');
                    setFileMimeType('');
                  }}
                  className="text-xs text-slate-500 underline"
                >
                  Clear file
                </button>
              )}
            </div>
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste any private LinkedIn certifications, projects, internships, or about text if LinkedIn hides them behind sign-in..."
              className="w-full rounded-lg border border-[#E5E7EB] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
        )}
      </form>

      {errorMsg && (
        <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {verification && (
        <div className="rounded-xl border border-[#E5E7EB] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 ${
                  verification.reachabilityStatus === 'verified_public' ||
                  verification.reachabilityStatus === 'verified_from_export'
                    ? 'text-[#14B8A6]'
                    : 'text-amber-500'
                }`}
              />
              <span className="text-sm font-semibold text-[#111827] dark:text-white">
                {verification.reachabilityStatus === 'verified_public'
                  ? 'Public LinkedIn Profile Verified'
                  : verification.reachabilityStatus === 'verified_from_export'
                    ? 'LinkedIn Profile Verified & Merged'
                    : verification.reachabilityStatus === 'partial_public'
                      ? 'Partial Public LinkedIn Data Verified'
                      : 'LinkedIn URL Verified (Private / Auth-Gated)'}
              </span>
            </div>
            <a
              href={verification.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#635BFF] hover:underline"
            >
              <span>@{verification.slug}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {verification.statusSummary}
          </p>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {[
              { label: 'Experience', value: verification.counts.experience },
              { label: 'Internships', value: verification.counts.internships },
              { label: 'Projects', value: verification.counts.projects },
              { label: 'Certifications', value: verification.counts.certifications },
              { label: 'Education', value: verification.counts.education },
              { label: 'Skills', value: verification.counts.skills },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-slate-800 px-2 py-1.5 text-center"
              >
                <div className="font-mono text-sm font-bold text-[#111827] dark:text-white tabular-nums">
                  {item.value}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{item.label}</div>
              </div>
            ))}
          </div>

          {verification.sources.length > 0 && (
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium">Sources:</span>
              {verification.sources.slice(0, 4).map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#635BFF] hover:underline truncate max-w-[210px]"
                >
                  {src.title || src.url}
                </a>
              ))}
            </div>
          )}

          {verification.missingSections.length > 0 && !showAdvanced && (
            <button
              type="button"
              onClick={() => setShowAdvanced(true)}
              className="text-xs font-medium text-[#635BFF] hover:underline"
            >
              Missing {verification.missingSections.join(', ')}? Attach your LinkedIn PDF or paste sections to fill them →
            </button>
          )}
        </div>
      )}
    </div>
  );
};
