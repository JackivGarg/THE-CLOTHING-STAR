import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import captionLabels from '../photo-search-labels.json';
import type { Product, Variant } from './search';

const PHOTO_LIMIT = 4 * 1024 * 1024;
const MODEL_HASH = 'ffd9b2a43e4221a1252f08bd1ecb327a873f793aa118549c2bc4a8401ba41b48';
const VECTOR_LENGTH = 512;
const catalogueColours = new Set(captionLabels.colours);

export class PhotoSearchError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function isVector(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === VECTOR_LENGTH && value.every(Number.isFinite);
}

export function loadPhotoSearch(directory: string) {
  const model = resolve(directory, 'vision_model_quantized.onnx');
  const index = resolve(directory, 'catalogue-labels.json');
  if (!existsSync(model) || !existsSync(index)) return null;

  let labels: [string, number[]][];
  try {
    const data = JSON.parse(readFileSync(index, 'utf8'));
    labels = Object.entries(data.vectors);
    if (data.model !== MODEL_HASH || !labels.length || labels.some(([, vector]) => !isVector(vector))) return null;
  } catch {
    return null;
  }

  let encoding = false;
  return async (input: unknown, signal: AbortSignal) => {
    if (typeof input !== 'string' || input.length > Math.ceil(PHOTO_LIMIT / 3) * 4) {
      throw new PhotoSearchError(400, 'Choose a JPEG, PNG or WebP image up to 4 MB.');
    }
    if (!input.length || input.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input)) {
      throw new PhotoSearchError(400, 'Choose a valid clothing photo.');
    }
    const bytes = Buffer.from(input, 'base64');
    if (bytes.length > PHOTO_LIMIT) throw new PhotoSearchError(400, 'Choose a photo up to 4 MB.');
    if (encoding) throw new PhotoSearchError(503, 'Photo search is busy. Try again in a moment.');
    encoding = true;
    let vector: number[];
    try {
      vector = await new Promise<number[]>((accept, reject) => {
        const worker = execFile(process.env.PHOTO_SEARCH_PYTHON || 'python',
          [resolve('scripts/encode-reference-photo.py'), model],
          { signal, timeout:15_000, maxBuffer:32 * 1024, env:{...process.env, PYTHONDONTWRITEBYTECODE:'1'} },
          (error, output) => {
            if (error) {
              const failure = error.code === 2
                ? new PhotoSearchError(400, 'Use one JPEG, PNG or WebP image under 16 million pixels.')
                : new PhotoSearchError(503, 'Photo search is temporarily unavailable.');
              reject(failure);
              return;
            }
            try {
              const parsed: unknown = JSON.parse(output);
              if (!isVector(parsed)) throw new Error('Invalid embedding');
              accept(parsed);
            } catch {
              reject(new PhotoSearchError(503, 'Photo search is temporarily unavailable.'));
            }
          });
        worker.stdin?.on('error', () => {});
        worker.stdin?.end(bytes);
      });
    } finally {
      encoding = false;
    }

    const scores = new Map(labels.map(([key, label]) =>
      [key, label.reduce((sum, component, index) => sum + component * vector[index], 0)]));
    const unknownColour = new Map(Object.keys(captionLabels.garments).flatMap(category => {
      const known = captionLabels.colours
        .map(colour => scores.get(category + ':' + colour))
        .filter((score): score is number => score !== undefined)
        .sort((a, b) => a - b);
      const generic = scores.get(category + ':');
      return known.length && generic !== undefined
        ? [[category, Math.min(generic, known[Math.floor(known.length / 2)])] as const] : [];
    }));
    return (product: Product, variant: Variant): number | undefined => {
      const evidence = (variant.colour ?? product.garment_colour_evidence?.value_text ?? '')
        .toLowerCase().replace(/\bgray\b/g, 'grey');
      const colours = new Set((evidence.match(/[a-z]+/g) ?? []).filter(word => catalogueColours.has(word)));
      const score = colours.size === 1 ? scores.get(product.category + ':' + [...colours][0]) : undefined;
      return score ?? unknownColour.get(product.category);
    };
  };
}
