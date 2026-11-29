import type { MusicTrack } from '../types/index.ts';

// No synthetic/AI-generated tones: all music is sourced exclusively from real worldwide artists & labels.
export const CURATED_LICENSED_TRACKS: MusicTrack[] = [];

let spotifyTokenCache: { token: string; expiresAt: number } | null = null;

async function getSpotifyAppToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  if (spotifyTokenCache && Date.now() < spotifyTokenCache.expiresAt - 30000) {
    return spotifyTokenCache.token;
  }
  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const resp = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    spotifyTokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return spotifyTokenCache.token;
  } catch {
    return null;
  }
}

function mapDeezerItem(item: any, genreHint: string, markNew = false): MusicTrack | null {
  if (!item?.id || !item?.preview) return null;
  const fullDur = Math.round(Number(item.duration || 0));
  return {
    id: `deezer_${item.id}`,
    title: String(item.title_short || item.title || 'Untitled').trim(),
    artist: String(item.artist?.name || 'Artist').trim(),
    album: String(item.album?.title || 'Single').trim(),
    genre: genreHint || 'Pop',
    durationSec: 30, // Deezer preview MP3 stream length
    fullDurationSec: fullDur > 0 ? fullDur : undefined,
    coverUrl:
      item.album?.cover_xl ||
      item.album?.cover_big ||
      item.album?.cover_medium ||
      item.artist?.picture_big ||
      '/assets/tamvesta_mascot.jpg',
    audioUrl: item.preview,
    previewUrl: item.preview,
    sourceProvider: 'deezer_preview',
    externalUrl: item.link || `https://www.deezer.com/track/${item.id}`,
    licenseLabel: 'Lagu Asli Resmi (Klip 30s + Tautan Full)',
    downloadAllowed: false,
    isPopular: true,
    isRecommended: true,
    isNewRelease: markNew,
    releaseYear: '2026',
  };
}

async function fetchDeezerGlobalAndIndo(query: string, genre: string): Promise<MusicTrack[]> {
  const results: MusicTrack[] = [];
  const gLower = genre.toLowerCase();

  try {
    if (!query && (!gLower || gLower === 'semua')) {
      const [chartRes, indoRes, religRes] = await Promise.allSettled([
        fetch('https://api.deezer.com/chart/0/tracks?limit=25', { signal: AbortSignal.timeout(5500) }),
        fetch('https://api.deezer.com/search?limit=15&q=' + encodeURIComponent('tulus bernadya sheila on 7 mahalini dewa 19'), {
          signal: AbortSignal.timeout(5500),
        }),
        fetch('https://api.deezer.com/search?limit=10&q=' + encodeURIComponent('coldplay bruno mars taylor swift bts maher zain'), {
          signal: AbortSignal.timeout(5500),
        }),
      ]);

      const appendFromResp = async (settled: PromiseSettledResult<Response>, labelGenre: string, isNew: boolean) => {
        if (settled.status !== 'fulfilled' || !settled.value.ok) return;
        const j = (await settled.value.json()) as { data?: any[] };
        for (const item of j.data || []) {
          const mapped = mapDeezerItem(item, labelGenre, isNew);
          if (mapped && !results.some((r) => r.id === mapped.id)) {
            results.push(mapped);
          }
        }
      };

      await appendFromResp(chartRes, 'Global Top Hits', true);
      await appendFromResp(indoRes, 'Pop Indonesia', true);
      await appendFromResp(religRes, 'World Hits', false);
      return results;
    }

    const effectiveTerm =
      query ||
      (gLower === 'indonesia'
        ? 'tulus sheila on 7 bernadya mahalini dewa 19'
        : gLower === 'religi'
          ? 'maher zain nasyid sholawat'
          : gLower === 'k-pop'
            ? 'bts blackpink jennie aespa'
            : genre);

    const resp = await fetch(`https://api.deezer.com/search?limit=25&q=${encodeURIComponent(effectiveTerm)}`, {
      signal: AbortSignal.timeout(5500),
    });
    if (resp.ok) {
      const j = (await resp.json()) as { data?: any[] };
      for (const item of j.data || []) {
        const mapped = mapDeezerItem(item, genre && gLower !== 'semua' ? genre : 'World Music', true);
        if (mapped && !results.some((r) => r.id === mapped.id)) {
          results.push(mapped);
        }
      }
    }
  } catch {
    // graceful fallback
  }
  return results;
}

async function fetchAudiusFullTracks(query: string, genre: string): Promise<MusicTrack[]> {
  const results: MusicTrack[] = [];
  const searchTerm = query || (genre && genre !== 'semua' ? genre : '');
  const endpoint = searchTerm
    ? `https://api.audius.co/v1/tracks/search?app_name=TAMVESTA&limit=20&query=${encodeURIComponent(searchTerm)}`
    : `https://api.audius.co/v1/tracks/trending?app_name=TAMVESTA&limit=20&time=week`;

  try {
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(5500) });
    if (!resp.ok) return results;
    const json = (await resp.json()) as { data?: any[] };
    for (const item of json.data || []) {
      if (!item?.id || item?.is_streamable === false) continue;
      const durationSec = Math.round(Number(item.duration || 0));
      if (durationSec < 60 || durationSec > 1800) continue;

      const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=TAMVESTA`;
      const artwork =
        item.artwork?.['480x480'] ||
        item.artwork?.['1000x1000'] ||
        item.artwork?.['150x150'] ||
        '/assets/tamvesta_mascot.jpg';
      const relDate = String(item.release_date || item.created_at || '');

      results.push({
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
        licenseLabel: 'Full Song Streaming Resmi',
        downloadAllowed: false,
        isPopular: Number(item.play_count || 0) >= 1000 || !searchTerm,
        isRecommended: true,
        isNewRelease: relDate.startsWith('2025') || relDate.startsWith('2026'),
        releaseYear: relDate.slice(0, 4) || undefined,
      });
    }
  } catch {
    // Graceful fallback
  }
  return results;
}

async function fetchItunesCatalog(query: string, genre: string): Promise<MusicTrack[]> {
  const results: MusicTrack[] = [];
  const searchTerm =
    query ||
    (genre && genre !== 'semua'
      ? genre === 'indonesia'
        ? 'pop indonesia'
        : genre
      : 'hits indonesia');
  try {
    const itUrl = `https://itunes.apple.com/search?media=music&entity=song&country=ID&limit=20&term=${encodeURIComponent(searchTerm)}`;
    const resp = await fetch(itUrl, { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) return results;
    const data = (await resp.json()) as { results?: any[] };
    for (const item of data.results || []) {
      if (!item?.previewUrl) continue;
      const fullDur = Math.round(Number(item.trackTimeMillis || 0) / 1000);
      results.push({
        id: `itunes_${item.trackId}`,
        title: item.trackName || 'Untitled',
        artist: item.artistName || 'Artist',
        album: item.collectionName || 'Single',
        genre: item.primaryGenreName || 'Pop',
        durationSec: 30,
        fullDurationSec: fullDur > 0 ? fullDur : undefined,
        coverUrl: String(item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
        audioUrl: item.previewUrl,
        previewUrl: item.previewUrl,
        sourceProvider: 'itunes_preview',
        externalUrl: item.trackViewUrl,
        licenseLabel: 'Lagu Asli Resmi (Klip 30s + Apple Music)',
        downloadAllowed: false,
        isPopular: true,
        isRecommended: true,
        isNewRelease: String(item.releaseDate || '').startsWith('2025') || String(item.releaseDate || '').startsWith('2026'),
        releaseYear: String(item.releaseDate || '').slice(0, 4) || undefined,
      });
    }
  } catch {
    // ignore
  }
  return results;
}

async function fetchSpotifyCatalog(token: string | null, query: string, genre: string): Promise<MusicTrack[]> {
  const results: MusicTrack[] = [];
  if (!token) return results;
  const searchTerm = query || (genre && genre !== 'semua' ? genre : 'top hits indonesia');
  try {
    const spUrl = `https://api.spotify.com/v1/search?type=track&market=ID&limit=15&q=${encodeURIComponent(searchTerm)}`;
    const resp = await fetch(spUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return results;
    const json = (await resp.json()) as any;
    for (const item of json?.tracks?.items || []) {
      if (!item?.preview_url) continue;
      const fullDur = Math.round(Number(item.duration_ms || 0) / 1000);
      results.push({
        id: `spotify_${item.id}`,
        title: item.name || 'Untitled',
        artist: (item.artists || []).map((a: any) => a.name).join(', ') || 'Artist',
        album: item.album?.name || 'Single',
        genre: genre && genre !== 'semua' ? genre : 'Spotify',
        durationSec: 30,
        fullDurationSec: fullDur > 0 ? fullDur : undefined,
        coverUrl: item.album?.images?.[0]?.url || '/assets/tamvesta_mascot.jpg',
        audioUrl: item.preview_url,
        previewUrl: item.preview_url,
        sourceProvider: 'spotify_preview',
        spotifyTrackId: item.id,
        externalUrl: item.external_urls?.spotify,
        licenseLabel: 'Spotify Resmi (Klip 30s + Open Spotify)',
        downloadAllowed: false,
        isPopular: (item.popularity || 0) >= 60,
        isRecommended: true,
        isNewRelease: String(item.album?.release_date || '').startsWith('2025') || String(item.album?.release_date || '').startsWith('2026'),
        releaseYear: String(item.album?.release_date || '').slice(0, 4) || undefined,
      });
    }
  } catch {
    // ignore
  }
  return results;
}

export async function searchLicensedMusicCatalog(params: {
  query?: string;
  genre?: string;
}): Promise<{ tracks: MusicTrack[]; spotifyConfigured: boolean }> {
  const q = (params.query || '').trim();
  const genre = (params.genre || '').trim().toLowerCase();

  const spotifyToken = await getSpotifyAppToken();
  const spotifyConfigured = Boolean(spotifyToken);

  const [deezerRes, itunesRes, audiusRes, spotifyRes] = await Promise.allSettled([
    fetchDeezerGlobalAndIndo(q, genre),
    fetchItunesCatalog(q, genre),
    fetchAudiusFullTracks(q, genre),
    fetchSpotifyCatalog(spotifyToken, q, genre),
  ]);

  const deezer = deezerRes.status === 'fulfilled' ? deezerRes.value : [];
  const itunes = itunesRes.status === 'fulfilled' ? itunesRes.value : [];
  const audius = audiusRes.status === 'fulfilled' ? audiusRes.value : [];
  const spotify = spotifyRes.status === 'fulfilled' ? spotifyRes.value : [];

  const combined: MusicTrack[] = [];
  const seenKeys = new Set<string>();

  const pushTrack = (t: MusicTrack) => {
    const normKey = `${t.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${t.artist.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (combined.some((c) => c.id === t.id)) return;
    if (normKey !== '::' && seenKeys.has(normKey)) return;
    seenKeys.add(normKey);
    combined.push(t);
  };

  // Prioritize official global & Indonesian studio hits (Deezer + Spotify) alongside full-duration Audius tracks & iTunes ID
  const maxLen = Math.max(deezer.length, audius.length, itunes.length, spotify.length);
  for (let i = 0; i < maxLen; i++) {
    if (deezer[i]) pushTrack(deezer[i]);
    if (spotify[i]) pushTrack(spotify[i]);
    if (audius[i]) pushTrack(audius[i]);
    if (itunes[i]) pushTrack(itunes[i]);
  }

  return { tracks: combined, spotifyConfigured };
}

export function generateCuratedTrackWav(_trackId: string): Buffer | null {
  // Synthetic tone generation intentionally disabled: real recorded music is served from worldwide catalogs.
  return null;
}
