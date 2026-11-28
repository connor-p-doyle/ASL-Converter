import { useEffect, useState } from 'react';
import { getLocalVocabularyImage, getOpenverseVocabularyImage, type VocabularyImage } from './vocabularyImages';

function CreditedPicture({ image }: { image: VocabularyImage }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <figure className="education-picture">
      <img
        src={image.src}
        alt={image.alt}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      {loaded && (
        <figcaption>
          <details>
            <summary>Image credit</summary>
            <a href={image.sourceUrl} target="_blank" rel="noreferrer">{image.title}</a>
            {' by '}{image.credit}{' · '}
            <a href={image.licenseUrl} target="_blank" rel="noreferrer">{image.license}</a>
            {image.resized && ' · Resized'}
          </details>
        </figcaption>
      )}
    </figure>
  );
}

export default function VocabularyPicture({ token }: { token: string }) {
  const local = getLocalVocabularyImage(token);
  const [fallback, setFallback] = useState<{ token: string; image: VocabularyImage }>();
  useEffect(() => {
    if (local) return;
    const lookup = getOpenverseVocabularyImage(token);
    if (!lookup) return;
    let current = true;
    void lookup.then((image) => {
      if (current && image) setFallback({ token, image });
    });
    return () => { current = false; };
  }, [local, token]);

  const image = local ?? (fallback?.token === token ? fallback.image : undefined);
  return image ? <CreditedPicture key={image.src} image={image} /> : null;
}
