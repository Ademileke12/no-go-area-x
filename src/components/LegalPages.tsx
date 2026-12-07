import React, { useState } from 'react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { submitTakedownRequest } from '../services/dataService.ts';
import { BackIcon, CheckIcon } from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

interface LegalPageProps {
  lang: Language;
  onBack: () => void;
}

interface TakedownPageProps extends LegalPageProps {
  initialPostRef?: string;
}

export const TermsPage: React.FC<LegalPageProps> = ({ lang, onBack }) => {
  const dict = getDictionary(lang);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark font-bold text-sm"
      >
        <BackIcon size={18} />
        <span>{dict.nav.back}</span>
      </button>

      <div className="card-notice p-6 sm:p-8 space-y-5">
        <h1 className="font-signage text-2xl sm:text-3xl text-nigeria-green dark:text-danfo">
          {dict.legal.termsTitle}
        </h1>
        <p className="text-sm font-bold border-2 border-ink dark:border-paper/70 bg-danfo/30 p-3.5 rounded-[4px]">
          {dict.legal.persistentNotice}
        </p>

        <NigerianDivider variant="adire" />

        <div className="space-y-4 text-sm sm:text-base leading-relaxed">
          <div>
            <h2 className="font-signage text-base mb-1">1. Anonymous Firsthand Accounts Only</h2>
            <p>
              No Go Area X is a public notice board for workers in Nigeria to share firsthand
              experiences regarding unpaid salaries, wage deductions, and unsafe working conditions.
              Do not post rumors, fabricated claims, or secondhand gossip.
            </p>
          </div>
          <div>
            <h2 className="font-signage text-base mb-1">2. No Naming Private Individuals or Doxxing</h2>
            <p>
              Describe the workplace, location, job role, and pay/safety conditions. Never include
              personal phone numbers, private home addresses, bank details, or target private
              individuals by full name.
            </p>
          </div>
          <div>
            <h2 className="font-signage text-base mb-1">3. Privacy &amp; Data Minimization</h2>
            <p>
              We do not require accounts, emails, or real names to read or post. We store no
              tracking analytics or device fingerprints. Images are compressed and stripped of
              EXIF/GPS metadata on your device, and voice notes are pitch- and formant-disguised
              before upload.
            </p>
          </div>
          <div>
            <h2 className="font-signage text-base mb-1">4. Community Reporting &amp; Moderation</h2>
            <p>
              Any post or comment receiving 5 community reports is automatically hidden pending
              human review. Employers or affected parties may also file a formal review or takedown
              request at any time.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export const TakedownPage: React.FC<TakedownPageProps> = ({
  lang,
  onBack,
  initialPostRef = '',
}) => {
  const dict = getDictionary(lang);
  const [postRef, setPostRef] = useState(initialPostRef);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || !email.includes('@') || reason.trim().length < 20) {
      setError('Please enter your name, a valid email, and at least 20 characters explaining your request.');
      return;
    }

    setSubmitting(true);
    try {
      await submitTakedownRequest({
        post_reference: postRef,
        requester_name: name,
        contact_email: email,
        reason,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark font-bold text-sm"
      >
        <BackIcon size={18} />
        <span>{dict.nav.back}</span>
      </button>

      <div className="card-notice p-6 sm:p-8 space-y-5">
        <h1 className="font-signage text-2xl sm:text-3xl text-warning-red">
          {dict.legal.takedownTitle}
        </h1>
        <p className="text-sm sm:text-base text-ink-muted dark:text-ink-dark-muted">
          {dict.legal.takedownIntro}
        </p>

        {submitted ? (
          <div className="border-2 border-nigeria-green bg-nigeria-green/10 p-5 rounded-[4px] flex items-start gap-3">
            <CheckIcon size={22} className="text-nigeria-green shrink-0 mt-0.5" />
            <p className="font-bold text-sm sm:text-base">{dict.legal.takedownSuccess}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <p role="alert" className="text-sm font-bold text-warning-red">
                {error}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="td-ref" className="block text-sm font-bold">
                {dict.legal.takedownPostRef}
              </label>
              <input
                id="td-ref"
                type="text"
                value={postRef}
                onChange={(e) => setPostRef(e.target.value)}
                placeholder="Paste Post ID (e.g. #A1B2C3D4 or full UUID) or workplace name"
                className="w-full min-h-[48px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised font-mono text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="td-name" className="block text-sm font-bold">
                  {dict.legal.takedownName}
                </label>
                <input
                  id="td-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="td-email" className="block text-sm font-bold">
                  {dict.legal.takedownEmail}
                </label>
                <input
                  id="td-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="td-reason" className="block text-sm font-bold">
                {dict.legal.takedownReason}
              </label>
              <textarea
                id="td-reason"
                rows={5}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full p-3.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-signage bg-ink text-danfo px-6 py-3 text-sm sm:text-base"
            >
              {submitting ? '...' : dict.legal.takedownSubmit}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};
