import { api } from './api';

const MAX_CACHE = 48;
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

export function getCachedImageSync(filePath: string): string | null {
  return cache.get(filePath) ?? null;
}

export async function loadCachedImage(filePath: string): Promise<string | null> {
  if (!filePath) return null;
  const hit = cache.get(filePath);
  if (hit) {
    // Refresh LRU order
    cache.delete(filePath);
    cache.set(filePath, hit);
    return hit;
  }

  const existing = inflight.get(filePath);
  if (existing) return existing;

  const req = api.capture
    .readImage(filePath)
    .then((url) => {
      if (url) {
        if (cache.size >= MAX_CACHE) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey) cache.delete(oldestKey);
        }
        cache.set(filePath, url);
      }
      return url;
    })
    .finally(() => {
      inflight.delete(filePath);
    });

  inflight.set(filePath, req);
  return req;
}
