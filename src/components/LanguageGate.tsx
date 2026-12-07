import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { playWelcomeVoice, stopWelcomeVoice } from '../lib/welcomeAudio.ts';
import { NoGoAreaMark, ReplayIcon, VolumeMuteIcon, VolumeOnIcon } from './icons/CustomIcons.tsx';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';

interface LanguageGateProps {
  currentLang: Language;
  hasChosen: boolean;
  onSelectLanguage: (lang: Language) => void;
  onContinue: () => void;
}

export const LanguageGate: React.FC<LanguageGateProps> = ({
  currentLang,
  hasChosen,
  onSelectLanguage,
  onContinue,
}) => {
  const [selected, setSelected] = useState<Language | null>(hasChosen ? currentLang : null);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const activeLang: Language = selected ?? currentLang;
  const dict = getDictionary(activeLang);

  useEffect(() => {
    return () => {
      stopWelcomeVoice();
    };
  }, []);

  // User gesture handler — audio NEVER autoplays before this click
  const handlePick = (lang: Language) => {
    setSelected(lang);
    onSelectLanguage(lang);
    playWelcomeVoice(lang, muted, setIsPlaying);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (nextMuted) {
      stopWelcomeVoice();
      setIsPlaying(false);
    } else if (selected) {
      playWelcomeVoice(selected, false, setIsPlaying);
    }
  };

  const handleReplay = () => {
    const target = selected ?? currentLang;
    setMuted(false);
    playWelcomeVoice(target, false, setIsPlaying);
  };

  return (
    <section
      aria-labelledby="lang-gate-heading"
      className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="card-notice relative overflow-hidden"
      >
        {/* Top Street Sign Header */}
        <div className="bg-danfo px-5 py-4 text-ink border-b-2 border-ink">
          <p className="font-signage text-xs tracking-wider uppercase inline-flex items-center gap-1.5">
            <NoGoAreaMark iconSize={18} outlineTone="ink" />
            <span>— {dict.languageGate.headerSuffix}</span>
          </p>
          <h1
            id="lang-gate-heading"
            className="mt-1 font-signage text-2xl sm:text-3xl leading-tight"
          >
            {dict.languageGate.question}
          </h1>
        </div>

        <div className="p-5 sm:p-7 space-y-6">
          <p className="text-base text-ink/85 dark:text-paper/85 leading-relaxed">
            {dict.languageGate.subcopy}
          </p>

          {/* Gesture-triggered Language Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handlePick('pcm')}
              aria-pressed={selected === 'pcm'}
              className={`btn-signage px-5 py-4 text-left flex flex-col justify-between gap-1 ${
                selected === 'pcm'
                  ? 'bg-nigeria-green text-paper'
                  : 'bg-paper text-ink hover:bg-danfo/30 dark:bg-paper-dark-raised dark:text-paper'
              }`}
            >
              <span className="text-xl tracking-wide">{dict.languageGate.pidginBtn}</span>
              <span className="font-body text-xs normal-case font-medium opacity-90">
                &ldquo;Allow Naija people know work environment wey no safe&rdquo;
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePick('en')}
              aria-pressed={selected === 'en'}
              className={`btn-signage px-5 py-4 text-left flex flex-col justify-between gap-1 ${
                selected === 'en'
                  ? 'bg-nigeria-green text-paper'
                  : 'bg-paper text-ink hover:bg-danfo/30 dark:bg-paper-dark-raised dark:text-paper'
              }`}
            >
              <span className="text-xl tracking-wide">{dict.languageGate.englishBtn}</span>
              <span className="font-body text-xs normal-case font-medium opacity-90">
                &ldquo;Let Nigerians know about unsafe working environment&rdquo;
              </span>
            </button>
          </div>

          {/* Captions + Mute/Replay Audio Box */}
          <div
            aria-live="polite"
            className="border-2 border-ink dark:border-paper/70 bg-paper-warm dark:bg-paper-dark-raised p-4 rounded-[4px] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-signage uppercase tracking-wider text-nigeria-green dark:text-danfo">
                {muted ? <VolumeMuteIcon size={18} /> : <VolumeOnIcon size={18} />}
                <span>
                  {dict.languageGate.audioCaptionLabel}
                  {isPlaying ? dict.languageGate.playingBadge : ''}
                </span>
              </div>

              {selected && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-xs font-bold uppercase tracking-wide hover:bg-danfo hover:text-ink transition-colors"
                  >
                    <ReplayIcon size={16} />
                    <span>{dict.languageGate.replay}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={muted ? dict.languageGate.unmute : dict.languageGate.mute}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark text-xs font-bold uppercase tracking-wide hover:bg-danfo hover:text-ink transition-colors"
                  >
                    {muted ? <VolumeMuteIcon size={16} /> : <VolumeOnIcon size={16} />}
                    <span>{muted ? dict.languageGate.unmute : dict.languageGate.mute}</span>
                  </button>
                </div>
              )}
            </div>

            {selected ? (
              <p
                className="text-lg sm:text-xl font-bold leading-snug text-ink dark:text-paper"
                style={{ fontFamily: 'var(--font-hand)' }}
              >
                &ldquo;{dict.brand.mission}&rdquo;
              </p>
            ) : (
              <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
                {dict.languageGate.audioHint}
              </p>
            )}
          </div>

          <NigerianDivider variant="ankara" />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
              {dict.legal.persistentNotice}
            </p>
            <button
              type="button"
              disabled={!selected}
              onClick={() => {
                stopWelcomeVoice();
                onContinue();
              }}
              className="btn-signage w-full sm:w-auto bg-danfo text-ink px-6 py-3 text-base text-center whitespace-normal sm:whitespace-nowrap shrink-0"
            >
              {dict.languageGate.continueBtn} →
            </button>
          </div>
        </div>
      </motion.div>
    </section>
  );
};
