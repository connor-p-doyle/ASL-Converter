/**
 * PERSON 1 — Speech capture + transcription.
 *
 * Two audio paths:
 *  - 'mic'      → getUserMedia for the level meter + the browser Web Speech API
 *                 for free, low-latency transcription (Chrome / Edge).
 *  - 'meeting_tab' → getDisplayMedia({ video: true, audio: true }). The user picks
 *                 the Zoom / Teams / Meet / Slack browser tab and ticks "Share tab audio". The Web Speech API
 *                 can't read a MediaStream, so we record short audio chunks and
 *                 send them to the Track 1 Python service for transcription.
 *
 * Public surface used by App.tsx: `useSpeechStream`. Everything else is exported
 * so it can be unit-tested or reused.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioSource } from '../types/voiceOs';

/* ------------------------------------------------------------------ */
/* Minimal Web Speech API typings (not shipped in lib.dom)             */
/* ------------------------------------------------------------------ */

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike;
}
interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}
interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* ------------------------------------------------------------------ */
/* Capture helpers                                                     */
/* ------------------------------------------------------------------ */

export async function captureMicStream(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
}

/**
 * Prompts the user to share a tab/screen. Chrome only exposes audio for tabs
 * (and whole screens on Windows) and only if "Share tab audio" is ticked.
 */
export async function captureMeetingTabStream(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  if (stream.getAudioTracks().length === 0) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error(
      'No audio in the shared tab. Pick the meeting tab (Zoom, Teams, Meet or Slack) and tick "Share tab audio".',
    );
  }
  return stream;
}

/** Starts an RMS level meter (0..1). Returns a cleanup function. */
export function startLevelMeter(stream: MediaStream, onLevel: (level: number) => void): () => void {
  const ctx = new AudioContext();
  const sourceNode = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  sourceNode.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let raf = 0;
  let last = 0;

  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const level = Math.min(1, Math.sqrt(sum / data.length) * 4);
    if (Math.abs(level - last) > 0.02) {
      last = level;
      onLevel(level);
    }
    raf = requestAnimationFrame(tick);
  };
  tick();

  return () => {
    cancelAnimationFrame(raf);
    sourceNode.disconnect();
    void ctx.close();
    onLevel(0);
  };
}

/* ------------------------------------------------------------------ */
/* Speech-to-text for tab audio                                        */
/* ------------------------------------------------------------------ */

const track1ApiUrl = import.meta.env.VITE_TRACK1_API_URL?.trim().replace(/\/+$/, '') || '';
const audioExtensions: Record<string, string> = { 'audio/ogg': 'ogg', 'audio/mp4': 'mp4' };

export const hasTabSttKey = Boolean(track1ApiUrl) && import.meta.env.VITE_TRACK1_STT_ENABLED === 'true';

/** Sends one standalone audio clip to the Python transcription route. */
export async function transcribeAudioBlob(blob: Blob): Promise<string> {
  if (!hasTabSttKey) return '';
  const mediaType = blob.type.split(';', 1)[0];
  const extension = audioExtensions[mediaType] ?? 'webm';
  const form = new FormData();
  form.append('file', blob, `chunk.${extension}`);
  const res = await fetch(`${track1ApiUrl}/api/transcribe`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 503) throw new Error('Speech-to-text is unavailable. Check the Track 1 transcription settings.');
  if (!res.ok) throw new Error(`Speech-to-text failed (HTTP ${res.status})`);
  const result: unknown = await res.json();
  if (typeof result !== 'object' || result === null || !('text' in result) || typeof result.text !== 'string') {
    throw new Error('Speech-to-text returned an unexpected response');
  }
  return result.text.trim();
}

function pickRecorderMime(): string | undefined {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

/* ------------------------------------------------------------------ */
/* The hook                                                            */
/* ------------------------------------------------------------------ */

export interface UseSpeechStreamOptions {
  source: AudioSource;
  /** Called once per finalized phrase / chunk. */
  onFinalTranscript: (text: string) => void;
  lang?: string;
  /** Length of each tab-audio clip sent to STT. */
  chunkMs?: number;
}

export interface SpeechStreamApi {
  isListening: boolean;
  interimTranscript: string;
  audioLevel: number;
  /** Errors and setup hints, shown under the source picker. */
  error: string | null;
  isMicSttSupported: boolean;
  start: () => Promise<void>;
  stop: () => void;
}

export function useSpeechStream({
  source,
  onFinalTranscript,
  lang = 'en-US',
  chunkMs = 4000,
}: UseSpeechStreamOptions): SpeechStreamApi {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const listeningRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopMeterRef = useRef<(() => void) | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const stop = useCallback(() => {
    listeningRef.current = false;
    const rec = recognitionRef.current;
    if (rec) {
      rec.onend = null;
      rec.stop();
      recognitionRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    stopMeterRef.current?.();
    stopMeterRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startMicRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      throw new Error('Live mic captions need Chrome or Edge (Web Speech API). Try a demo sentence.');
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onresult = (event) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? '';
        if (result.isFinal) final += text;
        else interim += text;
      }
      setInterimTranscript(interim);
      if (final.trim()) onFinalRef.current(final.trim());
    };
    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      setError(`Speech recognition error: ${event.error}`);
    };
    // Chrome ends recognition after silence; restart while we're still listening.
    rec.onend = () => {
      if (listeningRef.current) {
        try {
          rec.start();
        } catch {
          /* already started */
        }
      }
    };
    rec.start();
    recognitionRef.current = rec;
  }, [lang]);

  const startTabRecording = useCallback(
    (stream: MediaStream) => {
      if (!hasTabSttKey) {
        setError('Meeting tab audio is live. Configure the Track 1 Python service for transcription, or use a demo sentence.');
        return;
      }
      const audioOnly = new MediaStream(stream.getAudioTracks());
      const mimeType = pickRecorderMime();

      // Restart the recorder for every chunk so each blob is a standalone file
      // (timeslice chunks after the first lack container headers).
      const recordChunk = () => {
        if (!listeningRef.current) return;
        const recorder = new MediaRecorder(audioOnly, mimeType ? { mimeType } : undefined);
        const parts: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) parts.push(e.data);
        };
        recorder.onstop = () => {
          recordChunk();
          const blob = new Blob(parts, { type: recorder.mimeType });
          if (blob.size < 2000) return; // silence
          transcribeAudioBlob(blob)
            .then((text) => {
              if (text) onFinalRef.current(text);
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
        };
        recorder.start();
        recorderRef.current = recorder;
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') recorder.stop();
        }, chunkMs);
      };
      recordChunk();
    },
    [chunkMs],
  );

  const start = useCallback(async () => {
    if (listeningRef.current) return;
    setError(null);
    try {
      const stream = source === 'mic' ? await captureMicStream() : await captureMeetingTabStream();
      streamRef.current = stream;
      listeningRef.current = true;
      setIsListening(true);
      stopMeterRef.current = startLevelMeter(stream, setAudioLevel);
      // If the user clicks Chrome's "Stop sharing" bar, tear everything down.
      stream.getTracks().forEach((t) => t.addEventListener('ended', stop));

      if (source === 'mic') startMicRecognition();
      else startTabRecording(stream);
    } catch (err) {
      stop();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Permission denied. Allow mic / screen sharing and try again.'
          : err instanceof Error
            ? err.message
            : String(err);
      setError(message);
    }
  }, [source, startMicRecognition, startTabRecording, stop]);

  // Switching source mid-session stops the current capture.
  useEffect(() => {
    if (listeningRef.current) stop();
  }, [source, stop]);

  useEffect(() => stop, [stop]);

  return {
    isListening,
    interimTranscript,
    audioLevel,
    error,
    isMicSttSupported: getSpeechRecognitionCtor() !== null,
    start,
    stop,
  };
}
