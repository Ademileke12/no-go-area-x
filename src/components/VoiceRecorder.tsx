import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';
import { disguiseVoiceBlob } from '../lib/voiceDisguiser.ts';
import { MicIcon, PauseIcon, PlayIcon, StopIcon, TrashIcon } from './icons/CustomIcons.tsx';

const MAX_DURATION_SEC = 120; // Hard stop at 2:00

interface VoiceRecorderProps {
  lang: Language;
  disguisedPreviewUrl: string | null;
  disguisedDurationSec: number | null;
  onDisguisedReady: (blob: Blob, previewUrl: string, durationSec: number) => void;
  onClear: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  lang,
  disguisedPreviewUrl,
  disguisedDurationSec,
  onDisguisedReady,
  onClear,
}) => {
  const dict = getDictionary(lang);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hardStopped, setHardStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [level, setLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);

  const stopTracksAndTimers = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (analyserCtxRef.current) {
      analyserCtxRef.current.close().catch(() => {});
      analyserCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLevel(0);
  };

  useEffect(() => {
    return () => {
      stopTracksAndTimers();
    };
  }, []);

  const stopRecording = (reachedLimit = false) => {
    if (reachedLimit) setHardStopped(true);
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    }
    setRecording(false);
    stopTracksAndTimers();
  };

  const startRecording = async () => {
    setError(null);
    setHardStopped(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(dict.wizard.voice.notSupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      // Live level bar indicator (purely local, no telemetry)
      try {
        const ctx = new AudioContext();
        analyserCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const pollLevel = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setLevel(Math.min(100, Math.round((sum / data.length) * 1.4)));
          analyserRafRef.current = requestAnimationFrame(pollLevel);
        };
        pollLevel();
      } catch {
        // Level meter optional
      }

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const rawBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        chunksRef.current = [];
        if (rawBlob.size === 0) return;

        setProcessing(true);
        try {
          const result = await disguiseVoiceBlob(rawBlob, lang);
          onDisguisedReady(result.blob, result.previewUrl, result.durationSec);
        } catch (err) {
          setError(err instanceof Error ? err.message : dict.wizard.voice.processError);
        } finally {
          setProcessing(false);
        }
      };

      recorder.start(250);
      setElapsedSec(0);
      setRecording(true);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const next = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSec(Math.min(MAX_DURATION_SEC, next));
        if (next >= MAX_DURATION_SEC) {
          stopRecording(true);
        }
      }, 250);
    } catch {
      setError(dict.wizard.voice.micDenied);
      stopTracksAndTimers();
    }
  };

  const togglePreviewPlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlayingPreview) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  return (
    <div className="space-y-4">
      {/* Mandatory Privacy Disclaimer */}
      <div className="border-2 border-ink dark:border-paper/80 bg-danfo/30 dark:bg-danfo/15 p-3.5 rounded-[4px]">
        <p className="text-sm font-bold text-ink dark:text-paper leading-snug">
          {dict.wizard.voice.disclaimer}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-warning-red bg-warning-red/10 p-3 rounded-[4px] text-sm font-semibold text-warning-red"
        >
          {error}
        </div>
      )}

      {!disguisedPreviewUrl && !processing && (
        <div className="border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised p-4 rounded-[4px] space-y-4">
          {/* Live Timer + Road Progress Bar */}
          <div className="flex items-center justify-between">
            <span className="font-signage text-sm uppercase tracking-wider text-ink dark:text-paper">
              {recording ? dict.wizard.voice.recordingLive : dict.wizard.voice.readyToRecord}
            </span>
            <span className="font-signage text-lg tabular-nums text-warning-red">
              {formatTimer(elapsedSec)} / 02:00
            </span>
          </div>

          <div className="h-3 w-full border-2 border-ink dark:border-paper/70 bg-paper dark:bg-paper-dark rounded-[2px] overflow-hidden">
            <div
              className="h-full bg-warning-red transition-all duration-150"
              style={{ width: `${(elapsedSec / MAX_DURATION_SEC) * 100}%` }}
            />
          </div>

          {/* Voice Level Indicator Bars */}
          {recording && (
            <div className="flex items-end gap-1 h-8 px-1" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, idx) => {
                const barThreshold = (idx + 1) * 6;
                const active = level >= barThreshold;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-[1px] transition-all duration-75 ${
                      active ? 'bg-nigeria-green dark:bg-danfo' : 'bg-ink/15 dark:bg-paper/15'
                    }`}
                    style={{ height: `${active ? Math.max(28, Math.min(100, level + (idx % 3) * 12)) : 18}%` }}
                  />
                );
              })}
            </div>
          )}

          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="btn-signage w-full bg-warning-red text-paper px-5 py-3.5 text-base flex items-center justify-center gap-2.5"
            >
              <MicIcon size={22} />
              <span>{dict.wizard.voice.startBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="btn-signage w-full bg-ink text-danfo px-5 py-3.5 text-base flex items-center justify-center gap-2.5"
            >
              <StopIcon size={20} />
              <span>{dict.wizard.voice.stopBtn}</span>
            </button>
          )}
        </div>
      )}

      {processing && (
        <div className="border-2 border-ink dark:border-paper/80 bg-paper-warm dark:bg-paper-dark-raised p-5 rounded-[4px] text-center space-y-2">
          <p className="font-signage text-base text-nigeria-green dark:text-danfo">
            {dict.wizard.voice.processing}
          </p>
          <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
            {dict.wizard.voice.localDisguiseHint}
          </p>
        </div>
      )}

      {disguisedPreviewUrl && !processing && (
        <div className="border-2 border-nigeria-green bg-nigeria-green/10 p-4 rounded-[4px] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-signage text-sm text-nigeria-green dark:text-[#34D399]">
              {dict.wizard.voice.previewTitle}
            </p>
            {disguisedDurationSec && (
              <span className="text-xs font-bold tabular-nums text-ink dark:text-paper">
                {formatTimer(disguisedDurationSec)}
              </span>
            )}
          </div>

          {hardStopped && (
            <p className="text-xs font-semibold text-warning-red">
              {dict.wizard.voice.hardStopNotice}
            </p>
          )}

          <audio
            ref={audioRef}
            src={disguisedPreviewUrl}
            onPlay={() => setIsPlayingPreview(true)}
            onPause={() => setIsPlayingPreview(false)}
            onEnded={() => setIsPlayingPreview(false)}
            className="w-full"
            controls
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={togglePreviewPlay}
              className="min-h-[44px] px-4 py-2 border-2 border-ink dark:border-paper/80 rounded-[4px] bg-danfo text-ink text-xs font-signage uppercase tracking-wide inline-flex items-center gap-2"
            >
              {isPlayingPreview ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
              <span>
                {isPlayingPreview
                  ? dict.wizard.voice.pausePreviewBtn
                  : dict.wizard.voice.playPreviewBtn}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setElapsedSec(0);
                setHardStopped(false);
                onClear();
              }}
              className="min-h-[44px] px-4 py-2 border-2 border-warning-red rounded-[4px] bg-paper dark:bg-paper-dark text-warning-red text-xs font-signage uppercase tracking-wide inline-flex items-center gap-2 hover:bg-warning-red hover:text-paper transition-colors"
            >
              <TrashIcon size={16} />
              <span>{dict.wizard.voice.reRecordBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
