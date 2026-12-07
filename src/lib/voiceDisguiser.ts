/**
 * On-Device Voice Disguiser (Web Audio API)
 *
 * Applies pitch shifting + formant-altering biquad filter cascade + subtle
 * modulation & dynamic compression inside an OfflineAudioContext BEFORE upload,
 * then encodes to compact 16kHz mono WAV so the raw voice NEVER leaves the phone.
 */

import type { Language } from '../types/index.ts';
import { getDictionary } from '../i18n/index.ts';

const TARGET_SAMPLE_RATE = 16000;

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // 16-bit
  writeString(view, 36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface DisguisedVoiceResult {
  blob: Blob;
  previewUrl: string;
  durationSec: number;
}

export async function disguiseVoiceBlob(
  rawBlob: Blob,
  lang: Language = 'en'
): Promise<DisguisedVoiceResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error(getDictionary(lang).wizard.voice.notSupported);
  }

  const decodeCtx = new AudioCtx();
  try {
    const arrayBuffer = await rawBlob.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));

    // Pitch shift factor (~-4.5 semitones) masks fundamental voice frequency & cadence
    const pitchFactor = 0.77;
    const outDuration = Math.min(125, decoded.duration / pitchFactor);
    const outLength = Math.max(1, Math.ceil(outDuration * TARGET_SAMPLE_RATE));

    const offlineCtx = new OfflineAudioContext(1, outLength, TARGET_SAMPLE_RATE);

    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = pitchFactor;

    // Formant-altering filter chain to obscure vocal tract resonances
    const highpass = offlineCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 105;

    const formantNotch = offlineCtx.createBiquadFilter();
    formantNotch.type = 'peaking';
    formantNotch.frequency.value = 820;
    formantNotch.Q.value = 2.4;
    formantNotch.gain.value = -9;

    const formantShift = offlineCtx.createBiquadFilter();
    formantShift.type = 'peaking';
    formantShift.frequency.value = 1750;
    formantShift.Q.value = 2.2;
    formantShift.gain.value = 7.5;

    const lowpass = offlineCtx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3100;

    // Subtle vocal-masking tremolo / ring modulation
    const ringGain = offlineCtx.createGain();
    ringGain.gain.value = 0.88;

    const lfo = offlineCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 34; // Subtle vocal texture distortion
    const lfoDepth = offlineCtx.createGain();
    lfoDepth.gain.value = 0.14;
    lfo.connect(lfoDepth);
    lfoDepth.connect(ringGain.gain);

    // Gentle compression for uniform mobile phone loudness
    const compressor = offlineCtx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 20;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.15;

    source.connect(highpass);
    highpass.connect(formantNotch);
    formantNotch.connect(formantShift);
    formantShift.connect(lowpass);
    lowpass.connect(ringGain);
    ringGain.connect(compressor);
    compressor.connect(offlineCtx.destination);

    source.start(0);
    lfo.start(0);

    const rendered = await offlineCtx.startRendering();
    const channelData = rendered.getChannelData(0);

    // Normalize output peak cleanly
    let maxPeak = 0.001;
    for (let i = 0; i < channelData.length; i++) {
      const abs = Math.abs(channelData[i]);
      if (abs > maxPeak) maxPeak = abs;
    }
    const normGain = Math.min(1.6, 0.9 / maxPeak);
    const normalized = new Float32Array(channelData.length);
    for (let i = 0; i < channelData.length; i++) {
      normalized[i] = channelData[i] * normGain;
    }

    const disguisedBlob = encodeMonoWav(normalized, TARGET_SAMPLE_RATE);
    const previewUrl = URL.createObjectURL(disguisedBlob);

    return {
      blob: disguisedBlob,
      previewUrl,
      durationSec: Math.max(1, Math.min(120, Math.round(rendered.duration))),
    };
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}
