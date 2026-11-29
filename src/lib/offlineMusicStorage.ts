import type { MusicTrack } from '../types/index.ts';

export interface OfflineMusicEntry {
  track: MusicTrack;
  sizeBytes: number;
  mimeType: string;
  savedAt: string;
}

const DB_NAME = 'tamvesta_offline_music_db';
const DB_VERSION = 1;
const STORE_AUDIO = 'audio_blobs';
const META_KEY = 'tamvesta_offline_music_meta_v1';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di perangkat ini.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka penyimpanan offline.'));
  });
}

function readMetaList(): OfflineMusicEntry[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMetaList(list: OfflineMusicEntry[]) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function getOfflineMusicList(): OfflineMusicEntry[] {
  return readMetaList();
}

export function isTrackSavedOffline(trackId: string): boolean {
  return readMetaList().some((e) => e.track.id === trackId);
}

export async function getOfflineAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(trackId);
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function downloadAndSaveTrackOffline(track: MusicTrack): Promise<{
  entry: OfflineMusicEntry;
  blob: Blob;
}> {
  if (!track.downloadAllowed) {
    throw new Error('Lagu ini hanya mendukung streaming online sesuai lisensi resmi.');
  }
  const sourceUrl = track.downloadUrl || track.audioUrl;
  if (!sourceUrl) {
    throw new Error('Sumber audio tidak ditemukan.');
  }

  // Prefer official downloadUrl first, fallback to direct audioUrl stream if needed
  let resp = await fetch(sourceUrl);
  if (!resp.ok && track.audioUrl && sourceUrl !== track.audioUrl) {
    resp = await fetch(track.audioUrl);
  }
  if (!resp.ok) {
    throw new Error(`Gagal mengunduh file audio (HTTP ${resp.status}).`);
  }

  const blob = await resp.blob();
  if (!blob || blob.size < 1024) {
    throw new Error('File audio yang diterima kosong atau tidak valid.');
  }

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO, 'readwrite');
    tx.objectStore(STORE_AUDIO).put(blob, track.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan lagu ke IndexedDB.'));
  });

  const mimeType = blob.type || resp.headers.get('content-type') || 'audio/mpeg';
  const entry: OfflineMusicEntry = {
    track,
    sizeBytes: blob.size,
    mimeType,
    savedAt: new Date().toISOString(),
  };

  const next = [entry, ...readMetaList().filter((e) => e.track.id !== track.id)];
  writeMetaList(next);
  return { entry, blob };
}

export async function removeOfflineTrack(trackId: string): Promise<OfflineMusicEntry[]> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
  const next = readMetaList().filter((e) => e.track.id !== trackId);
  writeMetaList(next);
  return next;
}

export function triggerDeviceFileExport(track: MusicTrack, blob: Blob, mimeType?: string) {
  const safeBase = `${track.artist || 'Music'} - ${track.title || 'Track'}`
    .replace(/[^a-zA-Z0-9\s\-_.]/g, '')
    .trim()
    .slice(0, 60) || 'tamvesta_track';
  const mt = (mimeType || blob.type || '').toLowerCase();
  const ext = mt.includes('wav') ? 'wav' : mt.includes('ogg') ? 'ogg' : 'mp3';
  const fileName = track.downloadFilename && /\.(mp3|wav|m4a|ogg|flac)$/i.test(track.downloadFilename)
    ? track.downloadFilename
    : `${safeBase}.${ext}`;

  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {}
  }, 5000);
}
