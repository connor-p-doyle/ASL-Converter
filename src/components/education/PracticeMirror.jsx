/**
 * PERSON 4 — Webcam "Try Signing It Back!" practice mirror (kids + classroom).
 *
 * Real camera-based checking: MediaPipe hand landmarks are compared with the
 * target sign's handshape, starting location and hand count (see
 * services/signEvaluator.js). The learner gets a live match score and
 * corrective hints; success is only awarded once the pose actually matches and
 * is held briefly. Fingerspelled words are checked letter by letter.
 * Video never leaves the browser.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Camera, CameraOff, Hand, LoaderCircle, ScanSearch, Square, Star } from 'lucide-react';
import { getSign } from '../../data/aslSignLibrary';
import {
  MATCH_HOLD_MS,
  MATCH_THRESHOLD,
  buildPracticeSteps,
  evaluatePose,
  loadHandLandmarker,
} from '../../services/signEvaluator';

const CONFETTI = ['🎉', '⭐', '🌈', '✨', '💜', '🎈'];
/** Bones drawn on the landmark overlay. */
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

function drawHands(canvas, hands, matched) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 3;
  ctx.strokeStyle = matched ? '#10B981' : '#38BDF8';
  ctx.fillStyle = '#ffffff';
  for (const hand of hands) {
    ctx.beginPath();
    for (const [a, b] of BONES) {
      ctx.moveTo(hand[a].x * width, hand[a].y * height);
      ctx.lineTo(hand[b].x * width, hand[b].y * height);
    }
    ctx.stroke();
    for (const point of hand) {
      ctx.beginPath();
      ctx.arc(point.x * width, point.y * height, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export default function PracticeMirror({ targetGloss, onSuccess, level = 'kids', cameraEnabled = true }) {
  const classroom = level === 'classroom';
  const cameraSessionRef = useRef(null);
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [startingCamera, setStartingCamera] = useState(false);
  const [error, setError] = useState(null);
  const [tracker, setTracker] = useState('idle');
  const [checking, setChecking] = useState(false);
  const [evaluation, setEvaluation] = useState(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [success, setSuccess] = useState(false);
  const [stars, setStars] = useState(0);

  const sign = targetGloss ? getSign(targetGloss) : undefined;
  const steps = useMemo(() => (targetGloss ? buildPracticeSteps(targetGloss) : []), [targetGloss]);
  const step = steps[stepIndex];
  const fingerspelling = !sign && steps.length > 0;

  // Live values for the detection loop (avoids restarting it every render).
  const loopRef = useRef({ steps, stepIndex, onSuccess, targetGloss });
  loopRef.current = { steps, stepIndex, onSuccess, targetGloss };

  useLayoutEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  const releaseCamera = useCallback(() => {
    const session = cameraSessionRef.current;
    cameraSessionRef.current = null;
    if (!session) return;
    session.controller.abort();
    session.stream?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stopCamera = useCallback(() => {
    releaseCamera();
    setChecking(false);
    setStartingCamera(false);
    setStream(null);
  }, [releaseCamera]);

  useLayoutEffect(() => {
    window.addEventListener('pagehide', stopCamera);
    return () => {
      window.removeEventListener('pagehide', stopCamera);
      releaseCamera();
    };
  }, [releaseCamera, stopCamera]);

  useLayoutEffect(() => {
    if (!cameraEnabled) stopCamera();
  }, [cameraEnabled, stopCamera]);

  // New word → new attempt.
  useEffect(() => {
    setStepIndex(0);
    setSuccess(false);
    setEvaluation(null);
  }, [targetGloss]);

  // Detection loop: runs only while checking with the camera on.
  useEffect(() => {
    const session = cameraSessionRef.current;
    if (!checking || !stream || session?.stream !== stream) return;
    const signal = session.controller.signal;
    let landmarker = null;
    let raf = 0;
    let cancelled = false;
    let lastVideoTime = -1;
    let matchedSince = 0;
    let lastUiUpdate = 0;

    const tick = () => {
      if (cancelled || signal.aborted) return;
      const video = videoRef.current;
      const canvas = overlayRef.current;
      const { steps: liveSteps, stepIndex: liveIndex } = loopRef.current;
      const liveStep = liveSteps[liveIndex];
      if (landmarker && video && liveStep && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        const result = landmarker.detectForVideo(video, now);
        const aspect = (video.videoWidth || 4) / (video.videoHeight || 3);
        const evalResult = evaluatePose(result.landmarks, aspect, liveStep);
        const matched = evalResult.score >= MATCH_THRESHOLD;

        if (canvas) {
          if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
          if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
          drawHands(canvas, result.landmarks, matched);
        }

        if (matched) {
          matchedSince ||= now;
          if (now - matchedSince >= MATCH_HOLD_MS) {
            matchedSince = 0;
            if (liveIndex + 1 < liveSteps.length) {
              setStepIndex(liveIndex + 1); // next fingerspelled letter
            } else {
              setSuccess(true);
              setChecking(false);
              setStars((n) => n + 1);
              const { onSuccess: done, targetGloss: gloss } = loopRef.current;
              if (gloss) done?.(gloss);
            }
          }
        } else {
          matchedSince = 0;
        }

        if (now - lastUiUpdate > 120) {
          lastUiUpdate = now;
          setEvaluation(evalResult);
        }
      }
      raf = requestAnimationFrame(tick);
    };

    setTracker((t) => (t === 'ready' ? t : 'loading'));
    loadHandLandmarker()
      .then((lm) => {
        if (cancelled || signal.aborted) return;
        landmarker = lm;
        setTracker('ready');
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (cancelled || signal.aborted) return;
        setTracker('error');
        setChecking(false);
        setError('Could not load the hand tracker. Reload this page and try again.');
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      const canvas = overlayRef.current;
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [checking, stream]);

  const toggleCamera = async () => {
    if (!cameraEnabled) return;
    if (cameraSessionRef.current) {
      stopCamera();
      return;
    }
    const session = { controller: new AbortController(), stream: null };
    const signal = session.controller.signal;
    cameraSessionRef.current = session;
    setStartingCamera(true);
    try {
      setError(null);
      const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
      if (signal.aborted) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = camera;
      camera.getTracks().forEach((track) => track.addEventListener('ended', stopCamera, { signal }));
      setStream(camera);
    } catch {
      if (signal.aborted) return;
      stopCamera();
      setError(classroom ? 'Camera is blocked. Allow camera access in the browser to practise.' : 'Camera is blocked. Ask a grown-up to allow it in the browser!');
    } finally {
      if (!signal.aborted) setStartingCamera(false);
    }
  };

  const toggleChecking = () => {
    if (checking) {
      setChecking(false);
      return;
    }
    setError(null);
    setSuccess(false);
    setEvaluation(null);
    setStepIndex(0);
    setChecking(true);
  };

  const confetti = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        emoji: CONFETTI[i % CONFETTI.length],
        style: {
          left: `${40 + Math.random() * 20}%`,
          top: '55%',
          '--dx': `${(Math.random() - 0.5) * 320}px`,
          '--dy': `${-80 - Math.random() * 180}px`,
          animationDelay: `${Math.random() * 0.25}s`,
        },
      })),
    // Re-roll the burst each time a new star is earned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stars],
  );

  const percent = evaluation ? Math.round(evaluation.score * 100) : 0;
  const hint = evaluation?.hints[0];
  const statusLine = !stream
    ? 'Turn on your camera to get feedback.'
    : tracker === 'loading'
      ? 'Loading the hand tracker…'
      : !checking
        ? success
          ? 'You matched the sign!'
          : 'Press “Check my sign” and hold the sign steady.'
        : hint ?? 'Looks right — hold it…';

  return (
    <div className={`rounded-3xl bg-white p-5 shadow-lg ring-1 ring-black/5 ${classroom ? 'font-sans' : 'font-kids'}`}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xl font-extrabold text-violet-600">
          <Hand className="h-6 w-6" /> {classroom ? 'Practice the Sign' : 'Try Signing It Back!'}
        </h3>
        <span className="flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-600">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {stars}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.2fr]">
        {/* Target */}
        <div className="flex flex-col justify-center rounded-2xl bg-violet-50 p-4 text-center">
          {targetGloss ? (
            <>
              <span className="text-6xl">{sign?.kid?.emoji ?? '🤟'}</span>
              <span className="mt-2 text-2xl font-black text-slate-800">{sign?.english ?? targetGloss.toLowerCase()}</span>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                {sign?.howTo ?? `Fingerspell it: ${steps.map((s) => s.label).join('-')}`}
              </p>
              {fingerspelling && (
                <div className="mt-3 flex flex-wrap justify-center gap-1" aria-label="Letters to sign">
                  {steps.map((s, i) => (
                    <span
                      key={`${s.label}-${i}`}
                      className={`grid h-7 w-7 place-items-center rounded-md text-sm font-extrabold ${
                        success || i < stepIndex
                          ? 'bg-emerald-500 text-white'
                          : i === stepIndex && checking
                            ? 'bg-violet-500 text-white'
                            : 'bg-white text-slate-500'
                      }`}
                    >
                      {s.label}
                    </span>
                  ))}
                </div>
              )}
              {step?.twoHanded && <p className="mt-2 text-xs font-bold text-slate-500">Uses both hands</p>}
            </>
          ) : (
            <p className="text-base font-bold text-slate-400">Say a sentence first, then practise a word here.</p>
          )}
        </div>

        {/* Mirror */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-900">
          {stream ? (
            <>
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
              <canvas ref={overlayRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
              <CameraOff className="h-10 w-10" />
              <span className="text-sm font-bold">{startingCamera ? 'Waiting for camera permission…' : 'Camera is off'}</span>
            </div>
          )}

          {checking && tracker === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-900/60 text-lg font-bold text-white">
              <LoaderCircle className="h-5 w-5 animate-spin" /> Loading hand tracker…
            </div>
          )}

          {checking && tracker === 'ready' && evaluation && (
            <div className="absolute inset-x-3 bottom-3 rounded-xl bg-slate-900/75 px-3 py-2 text-white backdrop-blur">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>
                  {fingerspelling && step ? `Letter ${step.label} · ` : ''}Match
                </span>
                <span className="tabular-nums">{percent}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full rounded-full transition-[width] duration-150 ${
                    evaluation.score >= MATCH_THRESHOLD ? 'bg-emerald-400' : evaluation.score >= 0.55 ? 'bg-amber-400' : 'bg-rose-400'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}

          {success && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-emerald-400/30">
              <span className="animate-pop-in rounded-2xl bg-white px-5 py-3 text-2xl font-black text-emerald-600 shadow-xl">
                {classroom ? 'Sign matched ✅' : 'You did it! 🎉'}
              </span>
              {confetti.map((c, i) => (
                <span key={`${stars}-${i}`} className="absolute animate-confetti text-2xl" style={c.style}>
                  {c.emoji}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <p role="status" aria-live="polite" className="mt-3 text-sm font-bold text-slate-600">
        {statusLine}
      </p>
      {error && <p className="mt-1 text-sm font-bold text-rose-500">{error}</p>}

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={toggleCamera}
          disabled={!cameraEnabled}
          className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 font-bold text-slate-700 hover:bg-slate-200"
        >
          {stream || startingCamera ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
          {startingCamera ? 'Cancel camera request' : stream ? 'Turn off camera' : 'Turn on camera'}
        </button>
        <button
          type="button"
          onClick={toggleChecking}
          disabled={!targetGloss || !stream || steps.length === 0}
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2 font-extrabold text-white shadow-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          {checking ? <Square className="h-5 w-5" /> : <ScanSearch className="h-5 w-5" />}
          {checking ? 'Stop checking' : 'Check my sign'}
        </button>
      </div>
      <p className="mt-2 text-xs font-semibold text-slate-500">
        Checks your starting handshape and position. Camera images are processed on this device.
      </p>
    </div>
  );
}
