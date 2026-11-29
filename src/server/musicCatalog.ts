import type { MusicTrack } from '../types/index.ts';

// No synthetic/AI audio & zero 30s preview clips: every track is a real full-length song (>= 60s).
export const CURATED_LICENSED_TRACKS: MusicTrack[] = [];

function mapAudiusTrack(item: any, markPopular = true): MusicTrack | null {
  if (!item?.id || item?.is_streamable === false) return null;
  const durationSec = Math.round(Number(item.duration || 0));
  // Strict full-song filter: never return 30s clips or corrupted >1hr streams
  if (durationSec < 60 || durationSec > 3600) return null;

  const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=TAMVESTA`;
  const artwork =
    item.artwork?.['480x480'] ||
    item.artwork?.['1000x1000'] ||
    item.artwork?.['150x150'] ||
    '/assets/tamvesta_mascot.jpg';
  const relDate = String(item.release_date || item.created_at || '');

  return {
    id: `audius_${item.id}`,
    title: String(item.title || 'Untitled').trim(),
    artist: String(item.user?.name || item.user?.handle || 'Artist').trim(),
    album: String(item.album_backlink?.playlist_name || 'Full Release').trim(),
    genre: String(item.genre || 'Music').trim(),
    durationSec,
    fullDurationSec: durationSec,
    coverUrl: artwork,
    audioUrl: streamUrl,
    sourceProvider: 'audius_full',
    externalUrl: item.permalink ? `https://audius.co${item.permalink}` : undefined,
    licenseLabel: 'Full Song Resmi',
    downloadAllowed: false,
    isPopular: Number(item.play_count || 0) >= 500 || markPopular,
    isRecommended: true,
    isNewRelease: relDate.startsWith('2025') || relDate.startsWith('2026'),
    releaseYear: relDate.slice(0, 4) || undefined,
  };
}

async function queryAudius(endpoint: string): Promise<MusicTrack[]> {
  try {
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(5500) });
    if (!resp.ok) return [];
    const json = (await resp.json()) as { data?: any[] };
    const list: MusicTrack[] = [];
    for (const item of json.data || []) {
      const mapped = mapAudiusTrack(item);
      if (mapped) list.push(mapped);
    }
    return list;
  } catch {
    return [];
  }
}

export async function searchLicensedMusicCatalog(params: {
  query?: string;
  genre?: string;
}): Promise<{ tracks: MusicTrack[]; spotifyConfigured: boolean }> {
  const q = (params.query || '').trim();
  const genre = (params.genre || '').trim();
  const gLower = genre.toLowerCase();

  let endpoints: string[] = [];

  if (!q && (!gLower || gLower === 'semua')) {
    endpoints = [
      'https://api.audius.co/v1/tracks/trending?app_name=TAMVESTA&limit=25&time=week',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=indonesia',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=tulus',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=nadin%20amizah',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=coldplay',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=taylor%20swift',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=bts',
    ];
  } else if (!q && gLower) {
    if (gLower === 'indonesia') {
      endpoints = [
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=indonesia',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=tulus',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=sheila%20on%207',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=bernadya',
      ];
    } else if (gLower === 'religi') {
      endpoints = [
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=maher%20zain',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=sholawat',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=islamic',
      ];
    } else if (gLower === 'k-pop') {
      endpoints = [
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=k-pop',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=bts',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=blackpink',
      ];
    } else {
      endpoints = [
        `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=25&query=${encodeURIComponent(genre)}`,
      ];
    }
  } else {
    endpoints = [
      `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=25&query=${encodeURIComponent(q)}`,
    ];
  }

  const settled = await Promise.allSettled(endpoints.map((ep) => queryAudius(ep)));
  const buckets = settled.map((s) => (s.status === 'fulfilled' ? s.value : []));

  // If multi-word user query returns very few full tracks, broaden by primary token
  const primaryTotal = buckets.reduce((acc, b) => acc + b.length, 0);
  if (q && primaryTotal < 4 && q.includes(' ')) {
    const firstWord = q.split(/\s+/).filter((w) => w.length >= 3)[0];
    if (firstWord) {
      const extra = await queryAudius(
        `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=${encodeURIComponent(firstWord)}`
      );
      buckets.push(extra);
    }
  }

  const combined: MusicTrack[] = [];
  const seenKeys = new Set<string>();
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));

  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const t = bucket[i];
      if (!t || t.durationSec < 60) continue;
      const normKey = `${t.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${t.artist.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      if (combined.some((c) => c.id === t.id)) continue;
      if (normKey !== '::' && seenKeys.has(normKey)) continue;
      seenKeys.add(normKey);
      combined.push(t);
    }
  }

  return { tracks: combined, spotifyConfigured: false };
}

export function generateCuratedTrackWav(_trackId: string): Buffer | null {
  return null;
}
