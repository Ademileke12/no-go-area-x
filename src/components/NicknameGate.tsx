import React, { useState } from 'react';
import { motion } from 'motion/react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { suggestAnonymousHandle, validateNickname } from '../lib/moderation.ts';
import { ShieldAnonIcon } from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

interface NicknameGateProps {
  lang: Language;
  initialNickname: string;
  onSaveNickname: (nickname: string) => void;
  onSkipToFeed?: () => void;
}

export const NicknameGate: React.FC<NicknameGateProps> = ({
  lang,
  initialNickname,
  onSaveNickname,
  onSkipToFeed,
}) => {
  const dict = getDictionary(lang);
  const [value, setValue] = useState(initialNickname);
  const [touched, setTouched] = useState(false);

  const validationError = validateNickname(value);
  const errorText =
    touched && validationError ? dict.nicknameGate.errors[validationError] : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (validationError) return;
    onSaveNickname(value.trim());
  };

  const handleSuggest = () => {
    const generated = suggestAnonymousHandle();
    setValue(generated);
    setTouched(true);
  };

  return (
    <section
      aria-labelledby="nickname-gate-heading"
      className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="card-notice overflow-hidden"
      >
        <div className="bg-nigeria-green px-5 py-4 text-paper border-b-2 border-ink dark:border-paper/80 flex items-center gap-3">
          <ShieldAnonIcon size={28} className="shrink-0 text-danfo" />
          <div>
            <p className="font-signage text-xs tracking-wider text-danfo">
              {dict.nicknameGate.kicker}
            </p>
            <h1 id="nickname-gate-heading" className="font-signage text-2xl leading-tight">
              {dict.nicknameGate.title}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5" noValidate>
          {/* Warning Stamp Disclaimer */}
          <div className="border-2 border-warning-red bg-warning-red/10 px-4 py-3 rounded-[4px]">
            <p className="font-signage text-sm text-warning-red tracking-wide">
              {dict.nicknameGate.disclaimer}
            </p>
            <p className="mt-1 text-xs text-ink/80 dark:text-paper/80">
              {dict.nicknameGate.helper}
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="anon-nickname-input"
              className="block text-sm font-bold text-ink dark:text-paper"
            >
              {dict.nicknameGate.title}
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="anon-nickname-input"
                type="text"
                value={value}
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
                placeholder={dict.nicknameGate.placeholder}
                onChange={(e) => {
                  setValue(e.target.value);
                  if (!touched) setTouched(true);
                }}
                aria-invalid={Boolean(errorText)}
                aria-describedby="nickname-error-msg"
                className="flex-1 min-w-0 min-h-[48px] px-3.5 py-2.5 text-base font-semibold border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-ink dark:text-paper placeholder:text-ink-muted/65 dark:placeholder:text-ink-dark-muted/65"
              />
              <button
                type="button"
                onClick={handleSuggest}
                className="min-h-[48px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper-warm dark:bg-paper-dark-raised text-xs sm:text-sm font-signage uppercase tracking-wide hover:bg-danfo hover:text-ink transition-colors text-center whitespace-normal sm:whitespace-nowrap"
              >
                {dict.nicknameGate.suggestBtn}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                id="nickname-error-msg"
                role="alert"
                className={errorText ? 'font-semibold text-warning-red' : 'text-ink-muted dark:text-ink-dark-muted'}
              >
                {errorText ?? dict.nicknameGate.savedDeviceNote}
              </span>
              <span className="tabular-nums text-ink-muted dark:text-ink-dark-muted shrink-0">
                {value.trim().length}/20
              </span>
            </div>
          </div>

          <NigerianDivider variant="adire" />

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="submit"
              disabled={Boolean(validationError)}
              className="btn-signage w-full sm:flex-1 bg-nigeria-green text-paper px-5 py-3 text-base text-center"
            >
              {dict.nicknameGate.continueBtn}
            </button>
            {onSkipToFeed && (
              <button
                type="button"
                onClick={onSkipToFeed}
                className="min-h-[48px] w-full sm:w-auto px-4 py-3 border-2 border-ink dark:border-paper/70 rounded-[4px] text-sm font-bold text-ink dark:text-paper hover:bg-paper-warm dark:hover:bg-paper-dark-raised transition-colors text-center whitespace-normal sm:whitespace-nowrap"
              >
                {dict.nicknameGate.skipToFeed}
              </button>
            )}
          </div>
        </form>
      </motion.div>
    </section>
  );
};
