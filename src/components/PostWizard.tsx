import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Language, Post, PostDraft, SalaryStatus } from '../types/index.ts';
import { formatTemplate, getDictionary } from '../i18n/index.ts';
import { getLgasForState, NIGERIAN_STATES } from '../data/nigeriaLocations.ts';
import { compressAndStripExif } from '../lib/imageProcessor.ts';
import { moderateContent } from '../lib/moderation.ts';
import { createPost } from '../services/dataService.ts';
import { SalaryStamp } from './SalaryStamp.tsx';
import { VoiceRecorder } from './VoiceRecorder.tsx';
import {
  BackIcon,
  CheckIcon,
  MicIcon,
  NairaIcon,
  PenNoticeIcon,
  PhotoIcon,
  TrashIcon,
} from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

const DRAFT_STORAGE_KEY = 'ngax_post_wizard_draft_v1';

const EMPTY_DRAFT: PostDraft = {
  step: 1,
  company_name: '',
  location_address: '',
  state: '',
  lga: '',
  job_role: '',
  salary_status: '',
  monthly_salary_ngn: '',
  story_type: 'text',
  story_text: '',
  consent_checked: false,
};

interface PostWizardProps {
  lang: Language;
  nickname: string;
  uid: string;
  onRequireNickname: () => void;
  onCancel: () => void;
  onPublished: (post: Post) => void;
}

const SALARY_OPTIONS: SalaryStatus[] = ['not_paid', 'paid_late', 'paid_less', 'paid'];

export const PostWizard: React.FC<PostWizardProps> = ({
  lang,
  nickname,
  uid,
  onRequireNickname,
  onCancel,
  onPublished,
}) => {
  const dict = getDictionary(lang);

  const [draft, setDraft] = useState<PostDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) return { ...EMPTY_DRAFT, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return EMPTY_DRAFT;
  });

  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ origKb: number; nextKb: number } | null>(null);
  const [imageProcessing, setImageProcessing] = useState(false);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioDurationSec, setAudioDurationSec] = useState<number | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Autosave draft whenever any field changes
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
  }, [imagePreviewUrl, audioPreviewUrl]);

  const lgas = getLgasForState(draft.state);

  const updateDraft = <K extends keyof PostDraft>(key: K, value: PostDraft[K]) => {
    setFormError(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleStateChange = (nextState: string) => {
    setFormError(null);
    setDraft((prev) => ({ ...prev, state: nextState, lga: '' }));
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setImageProcessing(true);
    try {
      const processed = await compressAndStripExif(file, lang);
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      setImageBlob(processed.blob);
      setImagePreviewUrl(processed.previewUrl);
      setImageMeta({
        origKb: Math.max(1, Math.round(processed.originalBytes / 1024)),
        nextKb: Math.max(1, Math.round(processed.compressedBytes / 1024)),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : dict.wizard.imageProcessError);
    } finally {
      setImageProcessing(false);
    }
  };

  const removeImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageBlob(null);
    setImagePreviewUrl(null);
    setImageMeta(null);
  };

  const clearAudio = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioBlob(null);
    setAudioPreviewUrl(null);
    setAudioDurationSec(null);
  };

  const validateStep1 = (): boolean => {
    if (draft.location_address.trim().length < 3) {
      setFormError(dict.wizard.errors.locationRequired);
      return false;
    }
    if (!draft.state || !draft.lga) {
      setFormError(dict.wizard.errors.stateLgaRequired);
      return false;
    }
    if (draft.job_role.trim().length < 2) {
      setFormError(dict.wizard.errors.roleRequired);
      return false;
    }
    const modErr = moderateContent(
      `${draft.company_name}\n${draft.location_address}\n${draft.job_role}`
    );
    if (modErr) {
      setFormError(
        modErr === 'named_person'
          ? dict.wizard.errors.namedPersonStep1
          : dict.wizard.errors.contactOrAbuseStep1
      );
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    if (!draft.salary_status) {
      setFormError(dict.wizard.errors.salaryStatusRequired);
      return false;
    }
    if (draft.monthly_salary_ngn.trim()) {
      const parsed = Number(draft.monthly_salary_ngn.replace(/,/g, ''));
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 50_000_000) {
        setFormError(dict.wizard.errors.salaryAmountInvalid);
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    setFormError(null);
    if (draft.step === 1 && !validateStep1()) return;
    if (draft.step === 2 && !validateStep2()) return;
    updateDraft('step', (draft.step + 1) as 1 | 2 | 3);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!nickname) {
      onRequireNickname();
      return;
    }

    if (!validateStep1() || !validateStep2()) return;

    if (draft.story_type === 'text') {
      const len = draft.story_text.trim().length;
      if (len < 50) {
        setFormError(dict.wizard.minCharsWarning);
        return;
      }
      if (len > 2000) {
        setFormError(dict.wizard.errors.storyTooLong);
        return;
      }
      const modErr = moderateContent(draft.story_text);
      if (modErr) {
        setFormError(
          modErr === 'named_person'
            ? dict.wizard.errors.namedPersonStory
            : modErr === 'phone_number'
              ? dict.wizard.errors.phoneInStory
              : modErr === 'email_address'
                ? dict.wizard.errors.emailInStory
                : dict.wizard.errors.profanityInStory
        );
        return;
      }
    } else if (!audioBlob) {
      setFormError(dict.wizard.errors.voiceRequired);
      return;
    }

    if (!draft.consent_checked) {
      setFormError(dict.wizard.errors.consentRequired);
      return;
    }

    setSubmitting(true);
    try {
      const monthlyNgn = draft.monthly_salary_ngn.trim()
        ? Math.round(Number(draft.monthly_salary_ngn.replace(/,/g, '')))
        : null;

      const created = await createPost(
        {
          nickname,
          company_name: draft.company_name,
          location_address: draft.location_address,
          state: draft.state,
          lga: draft.lga,
          job_role: draft.job_role,
          salary_status: draft.salary_status as SalaryStatus,
          monthly_salary_ngn: monthlyNgn,
          story_type: draft.story_type,
          story_text: draft.story_type === 'text' ? draft.story_text : null,
          audio_blob: draft.story_type === 'voice' ? audioBlob : null,
          audio_duration_sec: draft.story_type === 'voice' ? audioDurationSec : null,
          image_blob: imageBlob,
        },
        uid,
        lang
      );

      localStorage.removeItem(DRAFT_STORAGE_KEY);
      onPublished(created);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : dict.wizard.publishError);
    } finally {
      setSubmitting(false);
    }
  };

  const resetDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setDraft(EMPTY_DRAFT);
    removeImage();
    clearAudio();
    setFormError(null);
  };

  const roadProgressPct = draft.step === 1 ? 33.3 : draft.step === 2 ? 66.6 : 100;

  return (
    <section
      aria-labelledby="wizard-title"
      className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 min-h-[44px] px-3 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-sm font-bold hover:bg-danfo hover:text-ink transition-colors"
        >
          <BackIcon size={18} />
          <span>{dict.nav.back}</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-ink-muted dark:text-ink-dark-muted">
          <span>{dict.wizard.draftSaved}</span>
          <button
            type="button"
            onClick={resetDraft}
            className="underline font-semibold hover:text-warning-red"
          >
            {dict.wizard.clearDraft}
          </button>
        </div>
      </div>

      <div className="card-notice overflow-hidden">
        {/* Top Road-Line Progress Header */}
        <div className="bg-ink text-paper px-4 sm:px-5 py-4 border-b-2 border-ink dark:border-paper/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 id="wizard-title" className="font-signage text-lg sm:text-2xl text-danfo">
              {dict.wizard.title}
            </h1>
            <span className="font-signage text-xs sm:text-sm text-paper tabular-nums whitespace-nowrap">
              {formatTemplate(dict.wizard.stepOf, { step: draft.step })}
            </span>
          </div>

          {/* Road-Line Styled Progress Bar */}
          <div
            role="progressbar"
            aria-valuenow={draft.step}
            aria-valuemin={1}
            aria-valuemax={3}
            className="relative h-5 w-full bg-[#2A2A28] border-2 border-paper/40 rounded-[3px] overflow-hidden"
          >
            {/* Dashed road center markings */}
            <div
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 opacity-35"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, #F7F3EA 0 14px, transparent 14px 26px)',
              }}
            />
            {/* Solid Danfo yellow road progress */}
            <div
              className="relative h-full bg-danfo transition-all duration-200 flex items-center justify-end pr-1.5"
              style={{ width: `${roadProgressPct}%` }}
            >
              <span className="block h-1.5 w-3 bg-ink rounded-[1px]" />
            </div>
          </div>
        </div>

        <form onSubmit={handlePublish} className="p-4 sm:p-7 space-y-6" noValidate>
          {/* Nickname Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-ink/20 dark:border-paper/20 pb-3">
            <span>
              {dict.nicknameGate.currentNickname}:{' '}
              <strong className="font-signage text-nigeria-green dark:text-danfo">
                {nickname || '—'}
              </strong>
            </span>
            <button
              type="button"
              onClick={onRequireNickname}
              className="underline font-bold hover:text-nigeria-green dark:hover:text-danfo"
            >
              {dict.nicknameGate.changeNickname}
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="border-2 border-warning-red bg-warning-red/10 px-4 py-3 rounded-[4px] text-sm font-bold text-warning-red"
            >
              {formError}
            </div>
          )}

          {/* STEP 1: WHERE */}
          {draft.step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              <h2 className="font-signage text-lg sm:text-xl text-ink dark:text-paper">
                {dict.wizard.step1Title}
              </h2>

              <div className="space-y-1.5">
                <label htmlFor="wiz-company" className="block text-sm font-bold">
                  {dict.wizard.companyLabel}
                </label>
                <input
                  id="wiz-company"
                  type="text"
                  maxLength={120}
                  value={draft.company_name}
                  onChange={(e) => updateDraft('company_name', e.target.value)}
                  placeholder={dict.wizard.companyPlaceholder}
                  className="w-full min-h-[48px] px-3.5 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-location" className="block text-sm font-bold">
                  {dict.wizard.locationLabel}
                </label>
                <input
                  id="wiz-location"
                  type="text"
                  required
                  maxLength={220}
                  value={draft.location_address}
                  onChange={(e) => updateDraft('location_address', e.target.value)}
                  placeholder={dict.wizard.locationPlaceholder}
                  className="w-full min-h-[48px] px-3.5 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="wiz-state" className="block text-sm font-bold">
                    {dict.wizard.stateLabel}
                  </label>
                  <select
                    id="wiz-state"
                    required
                    value={draft.state}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="w-full min-h-[48px] px-3 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base"
                  >
                    <option value="">{dict.wizard.statePlaceholder}</option>
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="wiz-lga" className="block text-sm font-bold">
                    {dict.wizard.lgaLabel}
                  </label>
                  <select
                    id="wiz-lga"
                    required
                    disabled={!draft.state}
                    value={draft.lga}
                    onChange={(e) => updateDraft('lga', e.target.value)}
                    className="w-full min-h-[48px] px-3 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base disabled:opacity-50"
                  >
                    <option value="">
                      {draft.state ? dict.wizard.lgaPlaceholder : dict.wizard.selectStateFirst}
                    </option>
                    {lgas.map((lga) => (
                      <option key={lga} value={lga}>
                        {lga}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="wiz-role" className="block text-sm font-bold">
                  {dict.wizard.roleLabel}
                </label>
                <input
                  id="wiz-role"
                  type="text"
                  required
                  maxLength={100}
                  value={draft.job_role}
                  onChange={(e) => updateDraft('job_role', e.target.value)}
                  placeholder={dict.wizard.rolePlaceholder}
                  className="w-full min-h-[48px] px-3.5 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base"
                />
              </div>
            </motion.div>
          )}

          {/* STEP 2: PAY */}
          {draft.step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <h2 className="font-signage text-lg sm:text-xl text-ink dark:text-paper">
                {dict.wizard.step2Title}
              </h2>

              <fieldset className="space-y-3">
                <legend className="text-sm font-bold mb-2">
                  {dict.wizard.salaryStatusLabel}
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SALARY_OPTIONS.map((status) => {
                    const selected = draft.salary_status === status;
                    const descMap: Record<SalaryStatus, string> = {
                      not_paid: dict.salary.notPaidDesc,
                      paid_late: dict.salary.paidLateDesc,
                      paid_less: dict.salary.paidLessDesc,
                      paid: dict.salary.paidDesc,
                    };
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => updateDraft('salary_status', status)}
                        aria-pressed={selected}
                        className={`text-left p-4 rounded-[4px] border-2 transition-all min-h-[84px] flex flex-col items-start justify-between gap-2 ${
                          selected
                            ? 'border-ink bg-danfo/30 dark:border-paper dark:bg-danfo/20 shadow-[3px_3px_0px_#121212]'
                            : 'border-ink/40 dark:border-paper/40 bg-paper dark:bg-paper-dark-raised hover:border-ink dark:hover:border-paper'
                        }`}
                      >
                        <SalaryStamp status={status} lang={lang} animateThump={selected} />
                        <span className="text-xs text-ink/80 dark:text-paper/80 leading-snug">
                          {descMap[status]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-1.5">
                <label htmlFor="wiz-salary-ngn" className="block text-sm font-bold">
                  {dict.wizard.salaryAmountLabel}
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-ink dark:text-paper">
                    <NairaIcon size={18} />
                  </span>
                  <input
                    id="wiz-salary-ngn"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={50000000}
                    value={draft.monthly_salary_ngn}
                    onChange={(e) => updateDraft('monthly_salary_ngn', e.target.value)}
                    placeholder={dict.wizard.salaryAmountPlaceholder}
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base tabular-nums"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: STORY (TEXT OR VOICE + OPTIONAL PHOTO + CONSENT) */}
          {draft.step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <h2 className="font-signage text-lg sm:text-xl text-ink dark:text-paper">
                {dict.wizard.step3Title}
              </h2>

              {/* Story Mode Selector */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3" role="tablist" aria-label={dict.wizard.storyFormatAria}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={draft.story_type === 'text'}
                  onClick={() => updateDraft('story_type', 'text')}
                  className={`min-h-[48px] px-2 sm:px-3 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-[11px] sm:text-sm uppercase inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors ${
                    draft.story_type === 'text'
                      ? 'bg-nigeria-green text-paper'
                      : 'bg-paper dark:bg-paper-dark-raised text-ink dark:text-paper'
                  }`}
                >
                  <PenNoticeIcon size={17} className="shrink-0" />
                  <span className="truncate">{dict.wizard.modeText}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={draft.story_type === 'voice'}
                  onClick={() => updateDraft('story_type', 'voice')}
                  className={`min-h-[48px] px-2 sm:px-3 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-[11px] sm:text-sm uppercase inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors ${
                    draft.story_type === 'voice'
                      ? 'bg-nigeria-green text-paper'
                      : 'bg-paper dark:bg-paper-dark-raised text-ink dark:text-paper'
                  }`}
                >
                  <MicIcon size={17} className="shrink-0" />
                  <span className="truncate">{dict.wizard.modeVoice}</span>
                </button>
              </div>

              {draft.story_type === 'text' ? (
                <div className="space-y-1.5">
                  <label htmlFor="wiz-story-text" className="block text-sm font-bold">
                    {dict.wizard.storyTextLabel}
                  </label>
                  <textarea
                    id="wiz-story-text"
                    rows={6}
                    maxLength={2000}
                    value={draft.story_text}
                    onChange={(e) => updateDraft('story_text', e.target.value)}
                    placeholder={dict.wizard.storyTextPlaceholder}
                    className="w-full p-3.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-base leading-relaxed"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={
                        draft.story_text.trim().length > 0 && draft.story_text.trim().length < 50
                          ? 'text-warning-red font-semibold'
                          : 'text-ink-muted dark:text-ink-dark-muted'
                      }
                    >
                      {draft.story_text.trim().length < 50
                        ? dict.wizard.minCharsWarning
                        : dict.wizard.readyStatus}
                    </span>
                    <span className="tabular-nums text-ink-muted dark:text-ink-dark-muted shrink-0">
                      {formatTemplate(dict.wizard.charCount, {
                        count: draft.story_text.trim().length,
                      })}
                    </span>
                  </div>
                </div>
              ) : (
                <VoiceRecorder
                  lang={lang}
                  disguisedPreviewUrl={audioPreviewUrl}
                  disguisedDurationSec={audioDurationSec}
                  onDisguisedReady={(blob, url, sec) => {
                    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
                    setAudioBlob(blob);
                    setAudioPreviewUrl(url);
                    setAudioDurationSec(sec);
                  }}
                  onClear={clearAudio}
                />
              )}

              {/* Optional EXIF-Stripped Image Attachment */}
              <div className="border-2 border-dashed border-ink/50 dark:border-paper/45 p-4 rounded-[4px] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{dict.wizard.photoLabel}</p>
                    <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                      {dict.wizard.photoPrivacyNote}
                    </p>
                  </div>

                  {!imagePreviewUrl && (
                    <label className="min-h-[44px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-xs font-signage uppercase inline-flex items-center gap-2 cursor-pointer hover:bg-danfo hover:text-ink transition-colors">
                      <PhotoIcon size={18} />
                      <span>
                        {imageProcessing ? dict.wizard.photoProcessing : dict.wizard.choosePhoto}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={imageProcessing}
                        onChange={handleImagePick}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                {imagePreviewUrl && (
                  <div className="space-y-2">
                    <img
                      src={imagePreviewUrl}
                      alt="Compressed workplace attachment preview"
                      className="max-h-56 w-auto border-2 border-ink dark:border-paper/80 rounded-[4px] object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      {imageMeta && (
                        <span className="text-nigeria-green dark:text-[#34D399] font-semibold tabular-nums">
                          {formatTemplate(dict.wizard.exifStrippedMeta, {
                            origKb: imageMeta.origKb,
                            nextKb: imageMeta.nextKb,
                          })}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={removeImage}
                        className="inline-flex items-center gap-1.5 text-warning-red font-bold underline"
                      >
                        <TrashIcon size={15} />
                        <span>{dict.wizard.removePhoto}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mandatory Consent Checkbox */}
              <label className="flex items-start gap-3 p-3.5 border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised rounded-[4px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.consent_checked}
                  onChange={(e) => updateDraft('consent_checked', e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-nigeria-green cursor-pointer"
                />
                <span className="text-sm font-medium leading-snug text-ink dark:text-paper">
                  {dict.wizard.consentLabel}
                </span>
              </label>
            </motion.div>
          )}

          <NigerianDivider variant="ankara" />

          {/* Step Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {draft.step > 1 ? (
              <button
                type="button"
                onClick={() => updateDraft('step', (draft.step - 1) as 1 | 2 | 3)}
                className="min-h-[48px] px-4 sm:px-5 py-2.5 border-2 border-ink dark:border-paper/80 rounded-[4px] font-signage text-xs sm:text-sm uppercase bg-paper dark:bg-paper-dark-raised hover:bg-paper-warm transition-colors"
              >
                ← {dict.wizard.prevBtn}
              </button>
            ) : (
              <span />
            )}

            {draft.step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="btn-signage bg-danfo text-ink px-5 sm:px-6 py-3 text-sm sm:text-base"
              >
                {dict.wizard.nextBtn} →
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || imageProcessing}
                className="btn-signage bg-nigeria-green text-paper px-4 sm:px-6 py-3 text-sm sm:text-base inline-flex items-center gap-2"
              >
                <CheckIcon size={18} />
                <span>{submitting ? dict.wizard.publishingBtn : dict.wizard.publishBtn}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
};
