/**
 * PERSON 4 — Webcam "Try Signing It Back!" practice mirror (kids + classroom).
 *
 * The check is mocked for now (a short "looking…" delay, then success).
 * TODO: plug in MediaPipe Hands / @mediapipe/tasks-vision, read the dominant
 * hand's landmarks, and compare them to getSign(target).keyframes[*].right.shape.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Camera, CameraOff, PartyPopper, Hand, Star } from 'lucide-react';
import type { LearnerLevel } from '../../types/voiceOs';
import { getSign } from '../../data/aslSignLibrary';

interface PracticeMirrorProps {
  /** Gloss token to practise, e.g. "DOG". */
  targetGloss: string | null;
  onSuccess?: (gloss: string) => void;
  /** 'classroom' switches to student-friendly (less playful) wording. */
  level?: LearnerLevel;
}

type CheckStatus = 'idle' | 'checking' | 'success';

const CONFETTI = ['🎉', '⭐', '🌈', '✨', '💜', '🎈'];

export default function PracticeMirror({ targetGloss, onSuccess, level = 'kids' }: PracticeMirrorProps) {
  const classroom = level === 'classroom';
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<CheckStatus>('idle');
  const [stars, setStars] = useState(0);

  const sign = targetGloss ? getSign(targetGloss) : undefined;

  // Attach the stream to the <video>.
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  // Stop the camera on unmount / when the stream is replaced.
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream]);

  // New word → new attempt.
  useEffect(() => setStatus('idle'), [targetGloss]);

  const toggleCamera = async () => {
    if (stream) {
      setStream(null);
      return;
    }
    try {
      setError(null);
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 } });
      setStream(s);
    } catch {
      setError(classroom ? 'Camera is blocked. Allow camera access in the browser to practise.' : 'Camera is blocked. Ask a grown-up to allow it in the browser!');
    }
  };

  const checkSign = () => {
    if (!targetGloss || status === 'checking') return;
    setStatus('checking');
    window.setTimeout(() => {
      setStatus('success');
      setStars((n) => n + 1);
      onSuccess?.(targetGloss);
    }, 1800);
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
        } as CSSProperties,
      })),
    // Re-roll the burst each time a new star is earned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stars],
  );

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
                {sign?.howTo ?? `Fingerspell it: ${targetGloss.split('').join('-')}`}
              </p>
            </>
          ) : (
            <p className="text-base font-bold text-slate-400">Say a sentence first, then practise a word here.</p>
          )}
        </div>

        {/* Mirror */}
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-900">
          {stream ? (
            <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
              <CameraOff className="h-10 w-10" />
              <span className="text-sm font-bold">Camera is off</span>
            </div>
          )}

          {status === 'checking' && (
            <div className="absolute inset-0 flex items-center justify-center bg-violet-600/40 text-2xl font-black text-white">
              Looking… 👀
            </div>
          )}

          {status === 'success' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-emerald-400/30">
              <span className="animate-pop-in rounded-2xl bg-white px-5 py-3 text-2xl font-black text-emerald-600 shadow-xl">
                {classroom ? 'Nice signing! ✅' : 'Amazing! 🎉'}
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

      {error && <p className="mt-2 text-sm font-bold text-rose-500">{error}</p>}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={toggleCamera}
          className="flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 font-bold text-slate-700 hover:bg-slate-200"
        >
          {stream ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
          {stream ? 'Camera off' : 'Turn on camera'}
        </button>
        <button
          type="button"
          onClick={checkSign}
          disabled={!targetGloss || status === 'checking'}
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2 font-extrabold text-white shadow-md transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          <PartyPopper className="h-5 w-5" />
          {stream ? 'Check my sign!' : 'I did it!'}
        </button>
      </div>
    </div>
  );
}
