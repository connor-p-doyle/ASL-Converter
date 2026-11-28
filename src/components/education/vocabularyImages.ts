interface VocabularyImage {
  src: string;
  alt: string;
  title: string;
  credit: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
  resized?: boolean;
}

export type { VocabularyImage };

const ASSET_ROOT = `${import.meta.env.BASE_URL}education/vocabulary/`;
const COMMONS_ROOT = 'https://commons.wikimedia.org/wiki/File:';
const CC_ROOT = 'https://creativecommons.org/';

function photo(
  file: string,
  original: string,
  alt: string,
  credit: string,
  license: string,
  licenseUrl: string,
): VocabularyImage {
  return {
    src: `${ASSET_ROOT}${file}.jpg`,
    alt,
    title: original.replace(/_/g, ' ').replace(/\.jpg$/i, ''),
    credit,
    sourceUrl: COMMONS_ROOT + encodeURIComponent(original),
    license,
    licenseUrl,
    resized: true,
  };
}

const LOCAL_IMAGES = new Map<string, VocabularyImage>([
  ['DOG', photo('dog', 'Portret_van_een_Cardigan_Welsh_Corgi.jpg', 'A brown and white dog', 'Absintalsem', 'CC BY-SA 4.0', `${CC_ROOT}licenses/by-sa/4.0/`)],
  ['CAT', photo('cat', 'Abyssinian_-_studio_(cropped).jpg', 'A brown cat sitting upright', 'Valerius Geng', 'CC BY 3.0', `${CC_ROOT}licenses/by/3.0/`)],
  ['APPLE', photo('apple', 'Red_Apple.jpg', 'A red apple', 'Abhijit Tembhekar', 'CC BY 2.0', `${CC_ROOT}licenses/by/2.0/`)],
  ['WATER', photo('water', 'Glass-of-water.jpg', 'A clear glass half full of water', 'Derek Jensen (Tysto)', 'Public domain', `${CC_ROOT}publicdomain/mark/1.0/`)],
  ['PLANT', photo('plant', 'Potted_Plant.jpg', 'Green leaves and flowers growing in a pot', 'Alabama Extension / Janet Guynn', 'CC0 1.0', `${CC_ROOT}publicdomain/zero/1.0/`)],
]);

const ALIASES = new Map([
  ['ACORNS', 'ACORN'],
  ['APPLES', 'APPLE'],
  ['CATS', 'CAT'],
  ['DOGS', 'DOG'],
  ['PLANTS', 'PLANT'],
]);

function imageKey(token: string): string {
  const key = token.trim().toUpperCase();
  return ALIASES.get(key) ?? key;
}

export function getLocalVocabularyImage(token: string): VocabularyImage | undefined {
  return LOCAL_IMAGES.get(imageKey(token));
}

// Each record pairs an exact Openverse ID with a visually reviewed local copy.
// Add new concrete nouns here only after reviewing the image and original license.
const REVIEWED_OPENVERSE = new Map([
  ['ACORN', {
    id: '5af1a6ae-132d-4a2f-8875-3d8b051ba2ae',
    originalUrl: 'https://upload.wikimedia.org/wikipedia/commons/d/d8/Acorns_small_to_large.jpg',
    image: photo('acorn', 'Acorns_small_to_large.jpg', 'Acorns of different sizes', 'David Hill', 'CC BY 2.0', `${CC_ROOT}licenses/by/2.0/`),
  }],
]);

// Cache in-flight and completed lookups for this browser session, including misses.
const openverseLookups = new Map<string, Promise<VocabularyImage | undefined>>();

export function getOpenverseVocabularyImage(token: string): Promise<VocabularyImage | undefined> | undefined {
  if (import.meta.env.VITE_EDU_OPENVERSE === 'true') {
    const record = REVIEWED_OPENVERSE.get(imageKey(token));
    if (!record) return;
    const cached = openverseLookups.get(record.id);
    if (cached) return cached;

    // Only a fixed catalog ID is transmitted. Render the reviewed local bytes.
    const lookup = fetch(`https://api.openverse.org/v1/images/${record.id}/`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(5000),
    }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json();
      if (result.id === record.id && result.mature === false
        && result.url === record.originalUrl && result.license_url === record.image.licenseUrl
        && result.creator === record.image.credit) {
        return record.image;
      }
    }).catch(() => undefined);

    openverseLookups.set(record.id, lookup);
    return lookup;
  }
}
