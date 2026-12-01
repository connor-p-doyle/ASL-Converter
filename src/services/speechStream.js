/**
 * PERSON 1 — Speech capture + transcription.
 *
 * Two audio paths:
 *  - 'mic'      → getUserMedia for the level meter + the browser Web Speech API
 *                 for free, low-latency transcription (Chrome / Edge).
 *  - 'meeting_tab' → getDisplayMedia for tab audio. The user picks
 *                 the Zoom / Teams / Meet / Slack browser tab and ticks "Share tab audio". The Web Speech API
 *                 can't read a MediaStream, so we record short audio chunks and
 *                 send them to the Track 1 Python service for transcription.
 *
 * Public surface used by App.jsx: `useSpeechStream`. Everything else is exported
 * so it can be unit-tested or reused.
 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/* ------------------------------------------------------------------ */
/* Web Speech API                                                     */
/* ------------------------------------------------------------------ */

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  const w = window;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function supportsLocalRecognition(Ctor) {
  return Boolean(Ctor && 'processLocally' in Ctor.prototype && typeof Ctor.available === 'function');
}

/* ------------------------------------------------------------------ */
/* Capture helpers                                                     */
/* ------------------------------------------------------------------ */

export async function captureMicStream() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
}

/**
 * Requests browser-tab audio and checks the selected surface before recording.
 */
export async function captureMeetingTabStream() {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: 'browser' },
    audio: true,
    systemAudio: 'exclude',
    monitorTypeSurfaces: 'exclude',
    surfaceSwitching: 'exclude',
  });
  const [displayTrack] = stream.getVideoTracks();
  if (displayTrack?.getSettings?.()?.displaySurface !== 'browser') {
    stopTracks(stream);
    throw new Error('Choose the meeting’s browser tab to share its audio.');
  }
  if (stream.getAudioTracks().length === 0) {
    stopTracks(stream);
    throw new Error(
      'No audio in the shared tab. Pick the meeting tab (Zoom, Teams, Meet or Slack) and tick "Share tab audio".',
    );
  }
  return stream;
}

/** Starts an RMS level meter (0..1). Returns a cleanup function. */
export function startLevelMeter(stream, onLevel) {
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

const configuredApiBase = import.meta.env.VITE_TRACK1_API_URL?.trim() || '';
const track1ApiUrl = configuredApiBase.replace(/\/+$/, '');
const audioExtensions = { 'audio/ogg': 'ogg', 'audio/mp4': 'mp4' };

export const hasTabSttKey = Boolean(configuredApiBase) && import.meta.env.VITE_TRACK1_STT_ENABLED === 'true';

/** Sends one standalone audio clip to the Python transcription route. */
export async function transcribeAudioBlob(blob, signal) {
  if (!hasTabSttKey) return '';
  signal?.throwIfAborted();
  const mediaType = blob.type.split(';', 1)[0];
  const extension = audioExtensions[mediaType] ?? 'webm';
  const form = new FormData();
  form.append('file', blob, `chunk.${extension}`);
  const res = await fetch(`${track1ApiUrl}/api/transcribe`, {
    method: 'POST',
    body: form,
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000),
  });
  if (res.status === 503) throw new Error('Speech-to-text is unavailable. Check the Track 1 transcription settings.');
  if (!res.ok) throw new Error(`Speech-to-text failed (HTTP ${res.status})`);
  const result = await res.json();
  if (typeof result !== 'object' || result === null || !('text' in result) || typeof result.text !== 'string') {
    throw new Error('Speech-to-text returned an unexpected response');
  }
  return result.text.trim();
}

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function releaseSession(session) {
  session.controller.abort();
  window.clearTimeout(session.timer);
  stopTracks(session.stream);
  session.stopMeter?.();

  const { recognition, recorder } = session;
  if (recognition) {
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.abort();
  }
  if (recorder) {
    recorder.ondataavailable = null;
    recorder.onstop = null;
    if (recorder.state !== 'inactive') recorder.stop();
  }
}

function pickRecorderMime() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m));
}

/* ------------------------------------------------------------------ */
/* The hook                                                            */
/* ------------------------------------------------------------------ */

export function useSpeechStream({
  source,
  onFinalTranscript,
  onSessionEnd,
  lang = 'en-US',
  chunkMs = 4000,
}) {
  const [isListening, setIsListening] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState(null);

  const sessionRef = useRef(null);
  const onFinalRef = useRef(onFinalTranscript);
  const onSessionEndRef = useRef(onSessionEnd);
  useLayoutEffect(() => {
    onFinalRef.current = onFinalTranscript;
    onSessionEndRef.current = onSessionEnd;
  }, [onFinalTranscript, onSessionEnd]);

  const release = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) releaseSession(session);
    return Boolean(session);
  }, []);

  const stop = useCallback(() => {
    const hadSession = release();
    setIsStarting(false);
    setIsListening(false);
    setInterimTranscript('');
    if (hadSession) onSessionEndRef.current?.();
    return hadSession;
  }, [release]);

  const startMicRecognition = useCallback((session, Ctor, local) => {
    const signal = session.controller.signal;
    const recognition = new Ctor();
    session.recognition = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = lang;
    if (local) recognition.processLocally = true;
    recognition.onresult = (event) => {
      if (signal.aborted) return;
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
    recognition.onerror = (event) => {
      if (signal.aborted || event.error === 'no-speech') return;
      stop();
      if (event.error !== 'aborted') {
        setError(local
          ? 'On-device speech recognition stopped. Check your browser’s language pack and microphone settings.'
          : 'Browser speech recognition stopped. Check your microphone permissions and try again.');
      }
    };
    // Chrome ends recognition after silence; restart while we're still listening.
    recognition.onend = () => {
      if (signal.aborted) return;
      try {
        recognition.start();
      } catch {
        stop();
        setError('Speech recognition stopped. Select Start listening to try again.');
      }
    };
    recognition.start();
  }, [lang, stop]);

  const startTabRecording = useCallback(
    (session, stream) => {
      const signal = session.controller.signal;
      const audioOnly = new MediaStream(stream.getAudioTracks());
      const mimeType = pickRecorderMime();

      // Restart the recorder for every chunk so each blob is a standalone file
      // (timeslice chunks after the first lack container headers).
      const recordChunk = () => {
        if (signal.aborted) return;
        const recorder = new MediaRecorder(audioOnly, mimeType ? { mimeType } : undefined);
        const parts = [];
        recorder.ondataavailable = (e) => {
          if (!signal.aborted && e.data.size > 0) parts.push(e.data);
        };
        recorder.onstop = () => {
          if (signal.aborted) return;
          if (!audioOnly.getAudioTracks().some((track) => track.readyState === 'live')) {
            stop();
            return;
          }
          const blob = new Blob(parts, { type: recorder.mimeType });
          try {
            recordChunk();
          } catch {
            stop();
            setError('Tab recording stopped. Share the tab again to try another recording.');
            return;
          }
          if (blob.size < 2000) return; // silence
          transcribeAudioBlob(blob, signal)
            .then((text) => {
              if (text && !signal.aborted) onFinalRef.current(text);
            })
            .catch(() => {
              if (!signal.aborted) setError('Tab transcription failed. Check the transcription service and try again.');
            });
        };
        session.recorder = recorder;
        recorder.start();
        session.timer = window.setTimeout(() => {
          if (!signal.aborted && recorder.state !== 'inactive') recorder.stop();
        }, chunkMs);
      };
      recordChunk();
    },
    [chunkMs, stop],
  );

  const start = useCallback(async ({ localMic = false } = {}) => {
    if (sessionRef.current) return;
    const Ctor = source === 'mic' ? getSpeechRecognitionCtor() : null;
    if (source === 'mic' && !Ctor) {
      setError('Live microphone captions require a browser that supports speech recognition.');
      return;
    }
    if (source === 'meeting_tab' && !hasTabSttKey) {
      setError('Tab transcription is off. Select Microphone or try a demo sentence.');
      return;
    }

    const session = { controller: new AbortController() };
    const signal = session.controller.signal;
    sessionRef.current = session;
    setIsStarting(true);
    setError(null);
    try {
      if (source === 'mic' && localMic) {
        const availability = supportsLocalRecognition(Ctor)
          ? await Ctor.available({ langs: [lang], processLocally: true })
          : 'unavailable';
        if (signal.aborted) return;
        if (availability !== 'available') {
          stop();
          setError('On-device captions need a supported browser and an installed speech language pack.');
          return;
        }
      }
      const stream = source === 'mic' ? await captureMicStream() : await captureMeetingTabStream();
      if (signal.aborted) {
        stopTracks(stream);
        return;
      }
      session.stream = stream;
      session.stopMeter = startLevelMeter(stream, setAudioLevel);
      // The browser also provides a Stop Sharing control for display capture.
      stream.getTracks().forEach((track) => track.addEventListener('ended', stop, { signal }));
      if (source === 'mic') startMicRecognition(session, Ctor, localMic);
      else startTabRecording(session, stream);
      setIsListening(true);
    } catch (err) {
      if (signal.aborted) return;
      stop();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Permission denied. Allow microphone or tab sharing and try again.'
          : err instanceof Error
            ? err.message
            : String(err);
      setError(message);
    } finally {
      if (!signal.aborted) setIsStarting(false);
    }
  }, [source, lang, startMicRecognition, startTabRecording, stop]);

  useLayoutEffect(() => {
    stop();
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      if (release()) onSessionEndRef.current?.();
    };
  }, [source, release, stop]);

  return {
    isListening,
    isStarting,
    interimTranscript,
    audioLevel,
    error,
    isMicSttSupported: getSpeechRecognitionCtor() !== null,
    supportsLocalMicStt: supportsLocalRecognition(getSpeechRecognitionCtor()),
    start,
    stop,
  };
}
