import type { MusicTrack } from '../types/index.ts';

// Zero synthetic/AI audio & zero 30s preview clips: every track is a real full-length song (>= 60s).
export const CURATED_LICENSED_TRACKS: MusicTrack[] = [];

const catalogCache = new Map<string, { tracks: MusicTrack[]; expiresAt: number }>();
const CACHE_TTL_MS = 20 * 60 * 1000;

function parseIso8601Duration(iso?: string): number {
  if (!iso) return 0;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  return h * 3600 + mins * 60 + secs;
}

function cleanHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function mapYouTubeVideoItem(item: any, genreHint: string, markNew = false): MusicTrack | null {
  const videoId = typeof item?.id === 'string' ? item.id : item?.id?.videoId;
  if (!videoId) return null;
  if (item?.status && item.status.embeddable === false) return null;

  const durationSec = parseIso8601Duration(item?.contentDetails?.duration);
  // Require real full tracks (>= 60s, skip Shorts < 60s and multi-hour streams > 60min)
  if (durationSec < 60 || durationSec > 3600) return null;

  const snippet = item.snippet || {};
  const rawTitle = cleanHtmlEntities(String(snippet.title || 'Untitled').trim());
  const rawChannel = cleanHtmlEntities(
    String(snippet.channelTitle || 'Artist')
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .trim()
  );

  let title = rawTitle;
  let artist = rawChannel || 'YouTube Music';
  const dashIdx = rawTitle.indexOf(' - ');
  if (dashIdx > 1 && dashIdx < 50) {
    artist = rawTitle.slice(0, dashIdx).trim();
    title = rawTitle.slice(dashIdx + 3).trim();
  }

  const thumbs = snippet.thumbnails || {};
  const coverUrl =
    thumbs.high?.url ||
    thumbs.medium?.url ||
    thumbs.default?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const publishedAt = String(snippet.publishedAt || '');
  const viewCount = Number(item?.statistics?.viewCount || 0);

  return {
    id: `yt_${videoId}`,
    title,
    artist,
    album: 'YouTube Music',
    genre: genreHint || 'Music',
    durationSec,
    fullDurationSec: durationSec,
    coverUrl,
    audioUrl: `https://www.youtube.com/watch?v=${videoId}`,
    sourceProvider: 'youtube_music',
    youtubeVideoId: videoId,
    externalUrl: `https://music.youtube.com/watch?v=${videoId}`,
    licenseLabel: 'YouTube Music Resmi (Full)',
    downloadAllowed: false,
    isPopular: viewCount >= 50000 || markNew,
    isRecommended: true,
    isNewRelease: publishedAt.startsWith('2025') || publishedAt.startsWith('2026') || markNew,
    releaseYear: publishedAt.slice(0, 4) || undefined,
  };
}

async function fetchYouTubeMusicTracks(query: string, genre: string): Promise<MusicTrack[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return [];

  const gLower = genre.toLowerCase();
  const tracks: MusicTrack[] = [];

  try {
    // Home charts (costs only 1 quota unit per regionCode instead of 100 for search!)
    if (!query && (!gLower || gLower === 'semua')) {
      const [idRes, usRes] = await Promise.allSettled([
        fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&chart=mostPopular&regionCode=ID&videoCategoryId=10&maxResults=25&key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(5500) }
        ),
        fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&chart=mostPopular&regionCode=US&videoCategoryId=10&maxResults=15&key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(5500) }
        ),
      ]);

      for (const [idx, settled] of [idRes, usRes].entries()) {
        if (settled.status !== 'fulfilled' || !settled.value.ok) continue;
        const json = (await settled.value.json()) as { items?: any[] };
        for (const item of json.items || []) {
          const mapped = mapYouTubeVideoItem(item, idx === 0 ? 'Trending Indonesia' : 'Global Hits', true);
          if (mapped && !tracks.some((t) => t.id === mapped.id)) {
            tracks.push(mapped);
          }
        }
      }
      return tracks;
    }

    const effectiveQuery = query
      ? query
      : gLower === 'indonesia'
        ? 'lagu pop indonesia official audio'
        : gLower === 'religi'
          ? 'maher zain sholawat official audio'
          : gLower === 'k-pop'
            ? 'kpop official audio'
            : `${genre} music official audio`;

    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=18&q=${encodeURIComponent(effectiveQuery)}&key=${encodeURIComponent(apiKey)}`;
    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(5500) });
    if (!searchRes.ok) return tracks;

    const searchJson = (await searchRes.json()) as { items?: any[] };
    const ids = (searchJson.items || [])
      .map((i) => i?.id?.videoId)
      .filter((id): id is string => Boolean(id));
    if (ids.length === 0) return tracks;

    // Batch fetch full contentDetails durations & embeddability (1 quota unit!)
    const videosUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics,status&id=${encodeURIComponent(ids.join(','))}&key=${encodeURIComponent(apiKey)}`;
    const videosRes = await fetch(videosUrl, { signal: AbortSignal.timeout(5500) });
    if (!videosRes.ok) return tracks;

    const videosJson = (await videosRes.json()) as { items?: any[] };
    const scored: { track: MusicTrack; score: number }[] = [];
    for (const item of videosJson.items || []) {
      const mapped = mapYouTubeVideoItem(item, genre && gLower !== 'semua' ? genre : 'YouTube Music', true);
      if (mapped && !tracks.some((t) => t.id === mapped.id)) {
        const rawTitle = String(item?.snippet?.title || '').toLowerCase();
        const rawChan = String(item?.snippet?.channelTitle || '').toLowerCase();
        let score = 0;
        if (rawChan.endsWith('topic') || rawTitle.includes('official audio') || rawTitle.includes('(audio)') || rawTitle.includes('lyric')) {
          score += 5;
        }
        if (rawTitle.includes('music video') || rawTitle.includes('official video')) {
          score -= 1;
        }
        scored.push({ track: mapped, score });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    for (const s of scored) tracks.push(s.track);
  } catch {
    // Graceful network/quota fallback to Audius
  }
  return tracks;
}

function mapAudiusTrack(item: any, markPopular = true): MusicTrack | null {
  if (!item?.id || item?.is_streamable === false) return null;
  const durationSec = Math.round(Number(item.duration || 0));
  if (durationSec < 60 || durationSec > 3600) return null;

  const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=TAMVESTA`;
  const artwork =
    item.artwork?.['480x480'] ||
    item.artwork?.['1000x1000'] ||
    item.artwork?.['150x150'] ||
    '/assets/tamvesta_mascot.jpg';
  const relDate = String(item.release_date || item.created_at || '');
  const canDownload = Boolean(item.is_downloadable && !item.is_download_gated && (item.download?.url || streamUrl));
  const dlUrl = canDownload ? String(item.download?.url || streamUrl) : undefined;
  const origName = typeof item.orig_filename === 'string' ? item.orig_filename.trim() : '';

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
    licenseLabel: canDownload ? 'Full Song Resmi • Gratis Unduh' : 'Full Song Streaming Resmi',
    downloadAllowed: canDownload,
    downloadUrl: dlUrl,
    downloadFilename: origName || undefined,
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

async function fetchAudiusCatalog(q: string, genre: string): Promise<MusicTrack[]> {
  const gLower = genre.toLowerCase();
  let endpoints: string[] = [];

  if (!q && (!gLower || gLower === 'semua')) {
    endpoints = [
      'https://api.audius.co/v1/tracks/trending?app_name=TAMVESTA&limit=20&time=week',
      'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=indonesia',
    ];
  } else if (gLower === 'gratis unduh' || gLower === 'bebas unduh') {
    endpoints = q
      ? [`https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=40&query=${encodeURIComponent(q)}`]
      : [
          'https://api.audius.co/v1/tracks/trending?app_name=TAMVESTA&limit=40&time=week',
          'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=25&query=lofi',
          'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=25&query=remix',
          'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=25&query=pop',
        ];
  } else if (!q && gLower) {
    if (gLower === 'indonesia') {
      endpoints = ['https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=12&query=indonesia'];
    } else if (gLower === 'religi') {
      endpoints = [
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=maher%20zain',
        'https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=10&query=sholawat',
      ];
    } else {
      endpoints = [
        `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=${encodeURIComponent(genre)}`,
      ];
    }
  } else {
    endpoints = [
      `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=15&query=${encodeURIComponent(q)}`,
    ];
  }

  const settled = await Promise.allSettled(endpoints.map((ep) => queryAudius(ep)));
  const out: MusicTrack[] = [];
  for (const s of settled) {
    if (s.status !== 'fulfilled') continue;
    for (const t of s.value) {
      if (!out.some((x) => x.id === t.id)) out.push(t);
    }
  }
  return out;
}

export async function searchLicensedMusicCatalog(params: {
  query?: string;
  genre?: string;
}): Promise<{ tracks: MusicTrack[]; spotifyConfigured: boolean; youtubeConfigured: boolean }> {
  const q = (params.query || '').trim();
  const genre = (params.genre || '').trim();
  const youtubeConfigured = Boolean(process.env.YOUTUBE_API_KEY);
  const cacheKey = `${q.toLowerCase()}::${genre.toLowerCase()}::${youtubeConfigured ? 'yt1' : 'yt0'}`;

  const cached = catalogCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { tracks: cached.tracks, spotifyConfigured: false, youtubeConfigured };
  }

  const [ytRes, audiusRes] = await Promise.allSettled([
    genre.toLowerCase() === 'gratis unduh' || genre.toLowerCase() === 'bebas unduh'
      ? Promise.resolve([] as MusicTrack[])
      : fetchYouTubeMusicTracks(q, genre),
    fetchAudiusCatalog(q, genre),
  ]);

  const ytTracks = ytRes.status === 'fulfilled' ? ytRes.value : [];
  let audiusTracks = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  if (genre.toLowerCase() === 'gratis unduh' || genre.toLowerCase() === 'bebas unduh') {
    audiusTracks = audiusTracks.filter((t) => t.downloadAllowed);
  }

  const combined: MusicTrack[] = [];
  const seenKeys = new Set<string>();

  const pushTrack = (t: MusicTrack) => {
    if (t.durationSec < 60) return;
    const normKey = `${t.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${t.artist.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (combined.some((c) => c.id === t.id)) return;
    if (normKey !== '::' && seenKeys.has(normKey)) return;
    seenKeys.add(normKey);
    combined.push(t);
  };

  // Put YouTube Music official full tracks first, then blend Audius full tracks
  for (const t of ytTracks) pushTrack(t);
  for (const t of audiusTracks) pushTrack(t);

  if (combined.length > 0) {
    if (catalogCache.size > 100) catalogCache.clear();
    catalogCache.set(cacheKey, { tracks: combined, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  return { tracks: combined, spotifyConfigured: false, youtubeConfigured };
}

export function generateCuratedTrackWav(_trackId: string): Buffer | null {
  return null;
}
