import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';

export interface WelcomeAudioController {
  play: (lang: Language, muted: boolean, onStateChange: (playing: boolean) => void) => void;
  stop: () => void;
}

let activeAudioEl: HTMLAudioElement | null = null;

/**
 * Plays the chosen language's welcome mission line ONLY after an explicit user gesture.
 * 1. First checks drop-in pre-recorded files: `/audio/welcome-pcm.mp3` or `/audio/welcome-en.mp3`.
 * 2. If not uploaded yet (or blocked/missing), seamlessly speaks the exact mission line
 *    via browser Web Speech synthesis so the gesture feedback works immediately.
 */
export function stopWelcomeVoice(): void {
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function playWelcomeVoice(
  lang: Language,
  muted: boolean,
  onStateChange: (playing: boolean) => void
): void {
  stopWelcomeVoice();

  const text = getDictionary(lang).brand.mission;
  if (muted) {
    onStateChange(false);
    return;
  }

  const audioPath = lang === 'pcm' ? '/audio/welcome-pcm.mp3' : '/audio/welcome-en.mp3';

  const speakFallback = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStateChange(false);
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-NG';
      utterance.rate = lang === 'pcm' ? 0.94 : 0.98;
      utterance.pitch = 0.98;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().includes('en-ng')) ||
        voices.find((v) => v.lang.toLowerCase().includes('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => onStateChange(true);
      utterance.onend = () => onStateChange(false);
      utterance.onerror = () => onStateChange(false);

      onStateChange(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      onStateChange(false);
    }
  };

  // Probe drop-in pre-recorded MP3 first, fall back immediately if not present
  try {
    const audio = new Audio(audioPath);
    audio.preload = 'auto';
    activeAudioEl = audio;

    audio.onplaying = () => onStateChange(true);
    audio.onended = () => {
      activeAudioEl = null;
      onStateChange(false);
    };
    audio.onerror = () => {
      activeAudioEl = null;
      speakFallback();
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        activeAudioEl = null;
        speakFallback();
      });
    }
  } catch {
    speakFallback();
  }
}
