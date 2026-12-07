import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { NigerianDivider } from './patterns/NigerianPatterns.tsx';
import { PenNoticeIcon, ShieldAnonIcon } from './icons/CustomIcons.tsx';

// Lazy-load Three.js + R3F strictly in its own chunk so initial 3G JS stays minimal
const FoldedArms3DScene = lazy(() => import('./FoldedArms3DScene.tsx'));

interface LandingProps {
  lang: Language;
  onEnterBoard: () => void;
  onShareStory: () => void;
}

/** Crisp hand-drawn static SVG fallback for low-end Android phones, Save-Data, or reduced motion */
const FoldedArmsFallbackSvg: React.FC<{ alt: string }> = ({ alt }) => (
  <svg
    viewBox="0 0 320 340"
    role="img"
    aria-label={alt}
    className="w-full h-full max-h-[340px] mx-auto select-none"
  >
    {/* Ground Plinth */}
    <ellipse cx="160" cy="312" rx="108" ry="18" fill="#006B40" stroke="#121212" strokeWidth="4" />
    {/* Lower Waist */}
    <path d="M108 242 H212 L222 308 H98 Z" fill="#121212" />
    {/* Crisp Off-White Work Shirt */}
    <path
      d="M84 134 C84 114 106 106 160 106 C214 106 236 114 236 134 L218 250 H102 Z"
      fill="#F7F3EA"
      stroke="#121212"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    {/* Danfo Yellow Collar */}
    <path
      d="M128 106 L160 132 L192 106 Z"
      fill="#FFC20E"
      stroke="#121212"
      strokeWidth="4"
      strokeLinejoin="round"
    />
    {/* Neck */}
    <rect x="142" y="84" width="36" height="30" rx="8" fill="#5C341E" stroke="#121212" strokeWidth="4" />
    {/* Head */}
    <ellipse cx="160" cy="64" rx="34" ry="38" fill="#734429" stroke="#121212" strokeWidth="4.5" />
    {/* Natural Fade Hair */}
    <path
      d="M126 56 C126 24 194 24 194 56 C188 42 132 42 126 56 Z"
      fill="#121212"
      stroke="#121212"
      strokeWidth="3"
    />
    {/* Firm Determined Brow & Eyes */}
    <path d="M138 56 L154 60" stroke="#121212" strokeWidth="4.5" strokeLinecap="round" />
    <path d="M182 56 L166 60" stroke="#121212" strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="146" cy="65" r="3.2" fill="#121212" />
    <circle cx="174" cy="65" r="3.2" fill="#121212" />
    <path d="M148 82 H172" stroke="#121212" strokeWidth="4" strokeLinecap="round" />

    {/* Upper Arms */}
    <path
      d="M88 136 L68 192 L106 206 L116 154 Z"
      fill="#734429"
      stroke="#121212"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    <path
      d="M232 136 L252 192 L214 206 L204 154 Z"
      fill="#734429"
      stroke="#121212"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    {/* Folded Forearms Across Chest */}
    <path
      d="M78 190 L226 174 C236 174 242 184 240 194 L232 214 L84 218 Z"
      fill="#5C341E"
      stroke="#121212"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    <path
      d="M242 188 L94 172 C84 172 78 182 80 192 L88 212 L236 216 Z"
      fill="#734429"
      stroke="#121212"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
    {/* Clenched Hand Accent */}
    <rect
      x="80"
      y="174"
      width="26"
      height="24"
      rx="6"
      fill="#734429"
      stroke="#121212"
      strokeWidth="4"
    />
  </svg>
);

function shouldUse3DHero(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;

  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData) return false;
  if (nav.connection?.effectiveType && ['slow-2g', '2g'].includes(nav.connection.effectiveType)) {
    return false;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 2) return false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export const Landing: React.FC<LandingProps> = ({ lang, onEnterBoard, onShareStory }) => {
  const dict = getDictionary(lang);
  const [enable3D, setEnable3D] = useState(false);

  useEffect(() => {
    setEnable3D(shouldUse3DHero());
  }, []);

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10 space-y-6">
      {/* Main Nigerian Street Signage Hero Block (Flat Flag Green + Danfo Yellow Accent) */}
      <div className="relative border-2 border-ink dark:border-paper/85 rounded-[6px] bg-nigeria-green text-paper shadow-[6px_6px_0px_#121212] dark:shadow-[6px_6px_0px_rgba(247,243,234,0.35)] overflow-hidden">
        {/* Top Danfo Yellow Caution Ribbon */}
        <div className="bg-danfo text-ink border-b-2 border-ink px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-signage text-xs sm:text-sm tracking-wider">
            NO GO AREA X — {dict.landing.kicker}
          </span>
          <span className="text-xs font-bold uppercase tracking-wide">
            {dict.landing.statStates} · {dict.landing.statAnon}
          </span>
        </div>

        {/* Asymmetrical Split: Left Signage Headline + Right Folded-Arms Clay 3D Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Copy & Primary Actions */}
          <div className="lg:col-span-7 p-6 sm:p-9 lg:p-11 flex flex-col justify-between gap-7">
            <div className="space-y-4">
              <h1 className="font-signage text-3xl sm:text-5xl lg:text-[52px] leading-[1.03] tracking-tight text-paper">
                {dict.landing.headline}
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-paper/95 max-w-xl">
                {dict.landing.subcopy}
              </p>

              <p
                className="text-xl sm:text-2xl text-danfo leading-snug"
                style={{ fontFamily: 'var(--font-hand)' }}
              >
                &ldquo;{dict.brand.mission}&rdquo;
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={onEnterBoard}
                className="btn-signage bg-danfo text-ink px-6 py-3.5 text-base whitespace-nowrap"
              >
                {dict.landing.primaryCta} →
              </button>

              <button
                type="button"
                onClick={onShareStory}
                className="btn-signage bg-paper text-ink px-5 py-3.5 text-base inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <PenNoticeIcon size={19} />
                <span>{dict.landing.secondaryCta}</span>
              </button>
            </div>
          </div>

          {/* Right 3D Matte Clay Folded-Arms Figure Block */}
          <div className="lg:col-span-5 relative min-h-[290px] sm:min-h-[340px] lg:min-h-[420px] bg-nigeria-green-dark border-t-2 lg:border-t-0 lg:border-l-2 border-ink flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-xs font-signage text-danfo/95 z-10 pointer-events-none">
              <span>NO GO AREA</span>
              <span className="rubber-stamp border-danfo text-danfo text-[10px] -rotate-2">
                SPEAK UP
              </span>
            </div>

            <div className="flex-1 w-full min-h-[250px] sm:min-h-[300px] flex items-center justify-center">
              {enable3D ? (
                <Suspense fallback={<FoldedArmsFallbackSvg alt={dict.landing.heroAlt} />}>
                  <FoldedArms3DScene onContextError={() => setEnable3D(false)} />
                </Suspense>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="w-full"
                >
                  <FoldedArmsFallbackSvg alt={dict.landing.heroAlt} />
                </motion.div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] font-bold text-paper/85 pt-2 border-t border-paper/20">
              <span>{dict.landing.statVoice}</span>
              <span>EXIF / GPS WIPED</span>
            </div>
          </div>
        </div>
      </div>

      <NigerianDivider variant="ankara" />

      {/* Grounded 2-Column Street Handbill Summary (Asymmetrical, Zero SaaS 3-Card Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-7 card-notice p-5 sm:p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-nigeria-green dark:text-danfo">
            <ShieldAnonIcon size={20} />
            <h2 className="font-signage text-lg">HOW WE PROTECT YOUR IDENTITY</h2>
          </div>
          <p className="text-sm sm:text-base leading-relaxed text-ink/85 dark:text-paper/85">
            No sign-up, no email, no real name. Your phone strips GPS &amp; camera EXIF metadata
            from photos before upload, and voice notes are pitch- and formant-disguised directly on
            your device so your raw voice never leaves your phone.
          </p>
        </div>

        <div className="md:col-span-5 card-notice p-5 sm:p-6 bg-paper-warm dark:bg-paper-dark-raised space-y-2.5">
          <p className="font-signage text-sm text-warning-red">PUBLIC NOTICE DISCLAIMER</p>
          <p className="text-sm leading-relaxed text-ink/90 dark:text-paper/90">
            {dict.legal.persistentNotice}
          </p>
        </div>
      </div>
    </section>
  );
};
