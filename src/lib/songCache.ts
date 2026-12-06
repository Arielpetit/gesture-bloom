/**
 * Songs are downloaded once, kept on the device, and always played from that
 * local copy (a blob: URL). Refreshing never downloads them again, they play
 * offline, and a flaky connection can no longer cut the music halfway.
 *
 * A dropped download resumes where it stopped (HTTP Range) instead of restarting.
 */

/** Cache Storage bucket. The service worker keeps every cache named "music-*". */
const CACHE_NAME = 'music-v1';
const MAX_ATTEMPTS = 10;

const ready = new Map<string, string>(); // song path -> blob: URL
const pending = new Map<string, Promise<string>>();

const isLocal = (src: string) => src.startsWith('blob:') || src.startsWith('data:');

/** The local URL if the song is already loaded in this visit, else undefined. */
export function peekSongUrl(src: string): string | undefined {
  return isLocal(src) ? src : ready.get(src);
}

/** Local blob: URL for a song: from the device if saved, else downloaded once and saved. */
export function getSongUrl(src: string): Promise<string> {
  const known = peekSongUrl(src);
  if (known) return Promise.resolve(known);
  let job = pending.get(src);
  if (!job) {
    job = loadSong(src)
      .then(blob => {
        const url = URL.createObjectURL(blob);
        ready.set(src, url);
        return url;
      })
      .finally(() => pending.delete(src));
    pending.set(src, job);
  }
  return job;
}

/** Download and save songs one after another, in the background. Never throws. */
export async function preloadSongs(srcs: string[]) {
  // Ask the browser not to evict our saved songs when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
  for (const src of srcs) {
    try {
      await getSongUrl(src);
    } catch {
      /* tried again when the song is needed */
    }
  }
}

async function openCache(): Promise<Cache | null> {
  try {
    return 'caches' in window ? await caches.open(CACHE_NAME) : null;
  } catch {
    return null; // e.g. private browsing with storage disabled
  }
}

async function loadSong(src: string): Promise<Blob> {
  const cache = await openCache();
  try {
    const hit = await cache?.match(src);
    if (hit) {
      const blob = await hit.blob();
      if (blob.size > 0) return blob;
    }
  } catch {
    /* unreadable entry: download it again */
  }

  const blob = await download(src);
  try {
    await cache?.put(
      src,
      new Response(blob, {
        headers: { 'Content-Type': blob.type || 'audio/mpeg', 'Content-Length': String(blob.size) },
      })
    );
  } catch {
    /* storage full or blocked: it still plays for this visit */
  }
  return blob;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function download(src: string): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  let received = 0;
  let total = 0;
  let type = 'audio/mpeg';

  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(src, received > 0 ? { headers: { Range: `bytes=${received}-` } } : undefined);
      if (res.status === 200 && received > 0) {
        // The server ignored the Range header: start over from the beginning.
        chunks.length = 0;
        received = 0;
      } else if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentType = res.headers.get('Content-Type') ?? '';
      if (contentType.includes('text/html')) throw new Error('Not an audio file');
      if (received === 0 && contentType) type = contentType;
      const range = res.headers.get('Content-Range'); // "bytes 1000-2999/3000"
      const length = Number(res.headers.get('Content-Length') ?? 0);
      if (range) total = Number(range.split('/')[1]) || total;
      else if (length) total = length;

      if (res.body) {
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
        }
      } else {
        const buf = new Uint8Array(await res.arrayBuffer());
        chunks.push(buf);
        received += buf.byteLength;
      }

      if (total && received < total) throw new Error('Download cut short');
      return new Blob(chunks as BlobPart[], { type });
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS || (err as Error).message === 'Not an audio file') throw err;
      await sleep(Math.min(8000, 600 * 2 ** (attempt - 1)));
    }
  }
}
