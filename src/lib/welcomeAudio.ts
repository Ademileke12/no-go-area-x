import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';

export interface WelcomeAudioController {
  play: (lang: Language, muted: boolean, onStateChange: (playing: boolean) => void) => void;
  stop: () => void;
}

let activeAudioEl: HTMLAudioElement | null = null;
let currentPlaybackToken = 0;

/**
 * Plays the chosen language's welcome mission line ONLY after an explicit user gesture.
 * 1. First checks drop-in pre-recorded files: `/audio/welcome-pcm.mp3` or `/audio/welcome-en.mp3`.
 * 2. If not uploaded yet (or blocked/missing), speaks the exact mission line once
 *    via browser Web Speech synthesis so the gesture feedback works immediately.
 */
export function stopWelcomeVoice(): void {
  currentPlaybackToken += 1;
  if (activeAudioEl) {
    activeAudioEl.onplaying = null;
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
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
  const token = currentPlaybackToken;

  const text = getDictionary(lang).brand.mission;
  if (muted) {
    onStateChange(false);
    return;
  }

  const audioPath = lang === 'pcm' ? '/audio/welcome-pcm.mp3' : '/audio/welcome-en.mp3';
  let fallbackTriggered = false;

  const speakFallback = () => {
    if (fallbackTriggered || token !== currentPlaybackToken) return;
    fallbackTriggered = true;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onStateChange(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();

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

      utterance.onstart = () => {
        if (token === currentPlaybackToken) onStateChange(true);
      };
      utterance.onend = () => {
        if (token === currentPlaybackToken) onStateChange(false);
      };
      utterance.onerror = () => {
        if (token === currentPlaybackToken) onStateChange(false);
      };

      onStateChange(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      if (token === currentPlaybackToken) onStateChange(false);
    }
  };

  // Probe drop-in pre-recorded MP3 first, fall back at most once if not present
  try {
    const audio = new Audio(audioPath);
    audio.preload = 'auto';
    activeAudioEl = audio;

    audio.onplaying = () => {
      if (token === currentPlaybackToken) onStateChange(true);
    };
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (token === currentPlaybackToken) onStateChange(false);
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      speakFallback();
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (activeAudioEl === audio) activeAudioEl = null;
        speakFallback();
      });
    }
  } catch {
    speakFallback();
  }
}
