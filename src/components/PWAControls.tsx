import React, { useState } from 'react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { CloseIcon } from './icons/CustomIcons.tsx';

export const PWAInstallButton: React.FC<{ lang: Language; fullWidth?: boolean }> = ({
  lang,
  fullWidth = false,
}) => {
  const dict = getDictionary(lang);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-danfo text-ink text-xs font-signage uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer ${
          fullWidth ? 'w-full text-center' : ''
        }`}
      >
        {dict.nav.installApp}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`min-h-[44px] px-3 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-paper dark:bg-paper-dark-raised text-xs font-signage uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer ${
            fullWidth ? 'w-full text-center' : ''
          }`}
        >
          {dict.nav.installApp}
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4"
          >
            <div className="card-notice max-w-sm w-full p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-signage text-base">{dict.pwa.installModalTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={dict.pwa.closeAria}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
              <p className="text-sm leading-relaxed">
                {dict.pwa.iosStep1Prefix} <strong>{dict.pwa.iosStep1Strong}</strong>{' '}
                {dict.pwa.iosStep1Suffix}
                <br />
                {dict.pwa.iosStep2Prefix} <strong>{dict.pwa.iosStep2Strong}</strong>.
              </p>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const dict = getDictionary(lang);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="bg-danfo text-ink border-b-2 border-ink px-4 py-2 text-xs sm:text-sm font-bold text-center"
    >
      {dict.feed.offlineBanner}
    </div>
  );
};
