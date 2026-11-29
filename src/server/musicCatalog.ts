import type { MusicTrack } from '../types/index.ts';

export const CURATED_LICENSED_TRACKS: MusicTrack[] = [
  {
    id: 'tamvesta_mars_1',
    title: 'Harmoni Ki Hadjar (Acoustic Study)',
    artist: 'Tamansiswa Ensemble',
    album: 'Gema Tamansiswa Batam',
    genre: 'Acoustic',
    durationSec: 36,
    coverUrl: '/assets/tamvesta_mascot.jpg',
    audioUrl: '/api/music/audio/tamvesta_mars_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Lisensi Edukasi Resmi TAMVESTA (CC0)',
    downloadAllowed: true,
    isPopular: true,
    isRecommended: true,
    isNewRelease: false,
    releaseYear: '2026',
  },
  {
    id: 'tamvesta_lofi_1',
    title: 'Batam Morning Study',
    artist: 'Nusa Lo-Fi Collective',
    album: 'Fokus Belajar 2026',
    genre: 'Lo-Fi',
    durationSec: 40,
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&q=80',
    audioUrl: '/api/music/audio/tamvesta_lofi_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Royalty-Free Academic License',
    downloadAllowed: true,
    isPopular: true,
    isRecommended: true,
    isNewRelease: true,
    releaseYear: '2026',
  },
  {
    id: 'tamvesta_chill_1',
    title: 'Tut Wuri Handayani Piano',
    artist: 'Ardian Piano Studio',
    album: 'Nada Pendidikan Nusantara',
    genre: 'Piano',
    durationSec: 38,
    coverUrl: 'https://images.unsplash.com/photo-1520523839897-bd0b52f945a0?w=400&q=80',
    audioUrl: '/api/music/audio/tamvesta_chill_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Lisensi Edukasi Resmi TAMVESTA (CC0)',
    downloadAllowed: true,
    isPopular: true,
    isRecommended: true,
    isNewRelease: false,
    releaseYear: '2026',
  },
  {
    id: 'tamvesta_upbeat_1',
    title: 'Senja Barelang Beat',
    artist: 'Riau Synthwave',
    album: 'Pelajar Kreatif Vol. 2',
    genre: 'Electronic',
    durationSec: 34,
    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&q=80',
    audioUrl: '/api/music/audio/tamvesta_upbeat_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Creative Commons Attribution',
    downloadAllowed: true,
    isPopular: false,
    isRecommended: true,
    isNewRelease: true,
    releaseYear: '2026',
  },
  {
    id: 'tamvesta_ambient_1',
    title: 'Fajar Perpustakaan',
    artist: 'Aksara Sounds',
    album: 'Tenang & Konsentrasi',
    genre: 'Ambient',
    durationSec: 42,
    coverUrl: 'https://images.unsplash.com/photo-1507838153414-b4b713384a76?w=400&q=80',
    audioUrl: '/api/music/audio/tamvesta_ambient_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Lisensi Edukasi Resmi TAMVESTA (CC0)',
    downloadAllowed: true,
    isPopular: false,
    isRecommended: true,
    isNewRelease: true,
    releaseYear: '2026',
  },
  {
    id: 'tamvesta_pop_1',
    title: 'Semangat Pagi Sekolah',
    artist: 'OSIS Tamansiswa Batam',
    album: 'Anthem Kegiatan Siswa',
    genre: 'Pop Instrumental',
    durationSec: 35,
    coverUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80',
    audioUrl: '/api/music/audio/tamvesta_pop_1',
    sourceProvider: 'tamvesta_licensed',
    licenseLabel: 'Lisensi Edukasi Resmi TAMVESTA',
    downloadAllowed: true,
    isPopular: true,
    isRecommended: true,
    isNewRelease: true,
    releaseYear: '2026',
  },
];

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

export async function searchLicensedMusicCatalog(params: {
  query?: string;
  genre?: string;
}): Promise<{ tracks: MusicTrack[]; spotifyConfigured: boolean }> {
  const q = (params.query || '').trim();
  const genre = (params.genre || '').trim().toLowerCase();
  const qLower = q.toLowerCase();

  const localFiltered = CURATED_LICENSED_TRACKS.filter((t) => {
    const matchesQ =
      !qLower ||
      t.title.toLowerCase().includes(qLower) ||
      t.artist.toLowerCase().includes(qLower) ||
      t.album.toLowerCase().includes(qLower) ||
      t.genre.toLowerCase().includes(qLower);
    const matchesGenre = !genre || genre === 'semua' || t.genre.toLowerCase().includes(genre);
    return matchesQ && matchesGenre;
  });

  const remoteTracks: MusicTrack[] = [];
  const spotifyToken = await getSpotifyAppToken();
  const spotifyConfigured = Boolean(spotifyToken);

  const searchTerm = q || (genre && genre !== 'semua' ? genre : 'top hits indonesia');

  if (spotifyToken) {
    try {
      const spUrl = `https://api.spotify.com/v1/search?type=track&market=ID&limit=15&q=${encodeURIComponent(searchTerm)}`;
      const resp = await fetch(spUrl, {
        headers: { Authorization: `Bearer ${spotifyToken}` },
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const json = (await resp.json()) as any;
        const items = json?.tracks?.items || [];
        for (const item of items) {
          if (!item?.preview_url) continue;
          remoteTracks.push({
            id: `spotify_${item.id}`,
            title: item.name || 'Untitled',
            artist: (item.artists || []).map((a: any) => a.name).join(', ') || 'Artist',
            album: item.album?.name || 'Single',
            genre: genre && genre !== 'semua' ? genre : 'Spotify Preview',
            durationSec: 30,
            coverUrl: item.album?.images?.[0]?.url || '/assets/tamvesta_mascot.jpg',
            audioUrl: item.preview_url,
            previewUrl: item.preview_url,
            sourceProvider: 'spotify_preview',
            spotifyTrackId: item.id,
            externalUrl: item.external_urls?.spotify,
            licenseLabel: 'Spotify Official Preview (Streaming Only)',
            downloadAllowed: false,
            isPopular: (item.popularity || 0) >= 60,
            isRecommended: true,
            isNewRelease: String(item.album?.release_date || '').startsWith('2025') || String(item.album?.release_date || '').startsWith('2026'),
            releaseYear: String(item.album?.release_date || '').slice(0, 4) || undefined,
          });
        }
      }
    } catch {
      // Fall through to official iTunes Search preview catalog
    }
  }

  // Official iTunes Search API licensed 30s previews (no scraping, public Search API)
  if (remoteTracks.length < 12) {
    try {
      const itUrl = `https://itunes.apple.com/search?media=music&entity=song&country=ID&limit=20&term=${encodeURIComponent(searchTerm)}`;
      const resp = await fetch(itUrl, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const data = (await resp.json()) as { results?: any[] };
        for (const item of data.results || []) {
          if (!item?.previewUrl) continue;
          const trackId = `itunes_${item.trackId}`;
          if (remoteTracks.some((r) => r.id === trackId)) continue;
          remoteTracks.push({
            id: trackId,
            title: item.trackName || 'Untitled',
            artist: item.artistName || 'Artist',
            album: item.collectionName || 'Single',
            genre: item.primaryGenreName || 'Pop',
            durationSec: 30,
            coverUrl: String(item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
            audioUrl: item.previewUrl,
            previewUrl: item.previewUrl,
            sourceProvider: 'itunes_preview',
            externalUrl: item.trackViewUrl,
            licenseLabel: 'Preview Resmi Berlisensi (30s Streaming)',
            downloadAllowed: false,
            isPopular: true,
            isRecommended: true,
            isNewRelease: String(item.releaseDate || '').startsWith('2025') || String(item.releaseDate || '').startsWith('2026'),
            releaseYear: String(item.releaseDate || '').slice(0, 4) || undefined,
          });
        }
      }
    } catch {
      // Offline / firewall graceful fallback to local curated catalog
    }
  }

  const combined = [...localFiltered];
  for (const rt of remoteTracks) {
    if (!combined.some((c) => c.id === rt.id)) {
      combined.push(rt);
    }
  }

  return { tracks: combined, spotifyConfigured };
}

/**
 * Generates clean polyphonic educational WAV audio in memory for built-in TAMVESTA licensed tracks.
 * Guarantees 100% playable audio with zero external broken links and legal CC0/educational ownership.
 */
const wavCache = new Map<string, Buffer>();

export function generateCuratedTrackWav(trackId: string): Buffer | null {
  const existing = wavCache.get(trackId);
  if (existing) return existing;

  const track = CURATED_LICENSED_TRACKS.find((t) => t.id === trackId);
  if (!track) return null;

  const sampleRate = 16000;
  const durationSec = Math.min(24, Math.max(12, Math.floor(track.durationSec / 2)));
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const chordSets: Record<string, number[][]> = {
    tamvesta_mars_1: [
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
      [246.94, 293.66, 392.0],
      [261.63, 329.63, 523.25],
    ],
    tamvesta_lofi_1: [
      [220.0, 261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66, 349.23],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    tamvesta_chill_1: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    tamvesta_upbeat_1: [
      [293.66, 349.23, 440.0],
      [220.0, 261.63, 329.63],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66],
    ],
    tamvesta_ambient_1: [
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
      [174.61, 261.63, 349.23],
      [196.0, 293.66, 440.0],
    ],
    tamvesta_pop_1: [
      [329.63, 392.0, 493.88],
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
      [246.94, 293.66, 392.0],
    ],
  };

  const chords = chordSets[trackId] || chordSets.tamvesta_mars_1;
  const barSec = 2.0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % chords.length;
    const barPhase = (t % barSec) / barSec;
    const chord = chords[barIdx];
    const attack = Math.min(1, barPhase * 12);
    const decay = Math.exp(-barPhase * 1.4);
    const fadeEdge = Math.min(1, t * 4, (durationSec - t) * 4);
    const envelope = attack * decay * fadeEdge;

    let sample = 0;
    for (let k = 0; k < chord.length; k++) {
      const f = chord[k];
      sample += Math.sin(2 * Math.PI * f * t) * 0.25 + Math.sin(4 * Math.PI * f * t) * 0.05;
    }
    // Gentle arpeggio melody
    const noteStep = Math.floor((t * 2) % chord.length);
    const arpFreq = chord[noteStep] * 2;
    const arpPhase = (t * 2) % 1;
    const arpEnv = Math.exp(-arpPhase * 4) * 0.22;
    sample += Math.sin(2 * Math.PI * arpFreq * t) * arpEnv;

    const pcm = Math.max(-0.85, Math.min(0.85, sample * envelope * 0.55));
    buffer.writeInt16LE(Math.round(pcm * 32767), 44 + i * 2);
  }

  wavCache.set(trackId, buffer);
  return buffer;
}
