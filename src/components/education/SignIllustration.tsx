/**
 * Static ASL sign visual for Education word cards.
 *
 * Library signs show their starting handshape (both hands for two-handed signs)
 * with a short "where · how it moves" cue derived from the sign's keyframes.
 * Words without a library sign show their fingerspelled letters instead.
 */
import { LetterHandSvg } from '../avatar/FingerspellCard';
import { getSign, normalizeGloss, type Handshape, type HandPose } from '../../data/aslSignLibrary';

/** Closest manual-alphabet / number shape for each library handshape. */
const HANDSHAPE_GLYPH: Record<Handshape, string> = {
  A: 'A',
  B: 'B',
  C: 'C',
  S: 'S',
  '1': '1',
  '5': '5',
  F: 'F',
  L: 'L',
  O: 'O',
  V: 'V',
  X: 'X',
  Y: 'Y',
  'flat-O': 'O',
  'bent-B': 'E',
  ILY: 'Y',
  H: 'H',
  I: 'I',
  R: 'R',
  T: 'T',
  'bent-5': 'C',
  'bent-V': 'V',
  relaxed: '5',
};

function locationLabel(pose: HandPose): string {
  if (pose.y >= 0.56) return 'Forehead';
  if (pose.y >= 0.45) return 'Mouth';
  if (pose.y >= 0.38) return 'Chin';
  if (pose.y >= 0.2) return pose.z >= 0.35 ? 'In front' : 'Shoulder';
  if (pose.y >= -0.05) return 'Chest';
  return 'Waist';
}

function motionLabel(first: HandPose, last: HandPose, keyframes: number): string {
  const dx = Math.abs(last.x) - Math.abs(first.x);
  const dy = last.y - first.y;
  const dz = last.z - first.z;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  const biggest = Math.max(ax, ay, az);
  if (biggest < 0.05) return keyframes > 2 ? 'repeat' : 'hold';
  if (biggest === az) return dz > 0 ? 'forward' : 'toward you';
  if (biggest === ay) return dy > 0 ? 'up' : 'down';
  return dx > 0 ? 'outward' : 'inward';
}

interface SignIllustrationProps {
  token: string;
  /** Word shown under the visual (used for the accessible description). */
  word: string;
}

export default function SignIllustration({ token, word }: SignIllustrationProps) {
  const sign = getSign(token);

  if (!sign) {
    const letters = normalizeGloss(token).replace(/[^A-Z0-9]/g, '').slice(0, 4).split('');
    return (
      <div className="sign-illustration" role="img" aria-label={`Fingerspell ${word}: ${letters.join(', ')}`}>
        <div className="sign-illustration-letters" aria-hidden="true">
          {letters.map((letter, i) => (
            <span key={`${letter}-${i}`} className="sign-illustration-letter">
              <LetterHandSvg letter={letter} size={40} variant="light" />
              <b>{letter}</b>
            </span>
          ))}
        </div>
        <span className="sign-illustration-meta" aria-hidden="true">
          Fingerspell
        </span>
      </div>
    );
  }

  const first = sign.keyframes[0];
  const last = sign.keyframes[sign.keyframes.length - 1];
  const twoHanded = sign.keyframes.some((kf) => kf.left);
  const leftPose = first.left ?? sign.keyframes.find((kf) => kf.left)?.left;
  const cue = `${locationLabel(first.right)} · ${motionLabel(first.right, last.right, sign.keyframes.length)}`;

  return (
    <div className="sign-illustration" role="img" aria-label={`ASL sign for ${word}. ${sign.howTo}`} title={sign.howTo}>
      <div className={`sign-illustration-hands ${twoHanded ? 'is-two-handed' : ''}`} aria-hidden="true">
        <span className="sign-illustration-hand">
          <LetterHandSvg letter={HANDSHAPE_GLYPH[first.right.shape]} size={96} variant="light" />
        </span>
        {twoHanded && leftPose && (
          <span className="sign-illustration-hand is-left">
            <LetterHandSvg letter={HANDSHAPE_GLYPH[leftPose.shape]} size={96} variant="light" />
          </span>
        )}
      </div>
      <span className="sign-illustration-meta" aria-hidden="true">
        {cue}
      </span>
    </div>
  );
}
