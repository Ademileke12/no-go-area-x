import React, { useState } from 'react';
import type { Language, ReportReason } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { submitReport } from '../services/dataService.ts';
import { CloseIcon, ReportIcon } from './icons/CustomIcons.tsx';

interface ReportModalProps {
  lang: Language;
  uid: string;
  targetType: 'post' | 'comment';
  targetId: string;
  onClose: () => void;
  onReported: (autoHidden: boolean) => void;
}

const REASONS: ReportReason[] = [
  'personal_info',
  'defamation',
  'hate_or_abuse',
  'spam',
  'false_report',
  'other',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  lang,
  uid,
  targetType,
  targetId,
  onClose,
  onReported,
}) => {
  const dict = getDictionary(lang);
  const [reason, setReason] = useState<ReportReason>('personal_info');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitReport(
        { target_type: targetType, target_id: targetId, reason, details },
        uid,
        lang
      );
      onReported(res.autoHidden);
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.report.submitError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/70 p-3 sm:p-4"
    >
      <div className="card-notice w-full max-w-md max-h-[90dvh] overflow-y-auto">
        <div className="bg-warning-red text-paper px-4 py-3.5 border-b-2 border-ink flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ReportIcon size={20} />
            <h2 id="report-modal-title" className="font-signage text-lg">
              {targetType === 'post' ? dict.report.modalTitle : dict.report.commentModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.report.cancelBtn}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center border-2 border-paper/80 rounded-[4px] hover:bg-ink"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          {error && (
            <p role="alert" className="text-sm font-bold text-warning-red">
              {error}
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-bold mb-1.5">{dict.report.reasonLabel}</legend>
            {REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-start gap-2.5 p-2.5 border-2 rounded-[4px] cursor-pointer text-sm ${
                  reason === r
                    ? 'border-ink bg-danfo/25 dark:border-paper'
                    : 'border-ink/25 dark:border-paper/25'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="mt-0.5 h-4 w-4 accent-warning-red"
                />
                <span>{dict.report.reasons[r]}</span>
              </label>
            ))}
          </fieldset>

          <div>
            <textarea
              rows={2}
              maxLength={400}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={dict.report.detailsPlaceholder}
              className="w-full p-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 border-2 border-ink dark:border-paper/70 rounded-[4px] text-sm font-bold"
            >
              {dict.report.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-signage bg-warning-red text-paper px-5 py-2 text-sm"
            >
              {submitting ? '...' : dict.report.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
