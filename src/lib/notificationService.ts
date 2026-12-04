import { api, getStoredToken, offlineStore } from './api.ts';
import { playNotificationChime } from './audio.ts';
import {
  requestAppPermission,
  showAndroidNativeNotification,
  isNativeAndroid,
} from './permissionService.ts';
import type { Announcement, AppNotification, StudentPost } from '../types/index.ts';

const NOTIF_DISMISSED_KEY = 'tamvesta_notif_prompt_dismissed_until';
const SEEN_ANNOUNCEMENT_IDS_KEY = 'tamvesta_seen_announcement_ids_v1';
const SEEN_SUPPORT_POST_IDS_KEY = 'tamvesta_seen_support_post_ids_v1';
const SEEN_NOTIF_IDS_KEY = 'tamvesta_seen_notif_ids_v1';

export type NotificationPermissionState = NotificationPermission | 'unsupported';

/**
 * Cek apakah browser / webview / APK mendukung sistem notifikasi TAMVESTA
 */
export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Ambil status izin notifikasi saat ini
 */
export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined') return 'unsupported';

  // 1. Cek izin native Notification API jika tersedia di peramban/OS
  try {
    if ('Notification' in window && Notification.permission) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
    }
  } catch (_) {}

  // 2. Cek status aktivasi tersimpan di perangkat (Webview APK / PWA)
  try {
    const saved = localStorage.getItem('tamvesta_notif_enabled');
    const perm = localStorage.getItem('tamvesta_notif_permission');
    if (saved === 'true' || perm === 'granted') return 'granted';
    if (perm === 'denied') return 'denied';
  } catch (_) {}

  return 'default';
}

/**
 * Cek apakah dialog ajakan izin notifikasi sedang ditunda oleh pengguna (misal 24 jam)
 */
export function isNotificationPromptDismissed(): boolean {
  try {
    const until = localStorage.getItem(NOTIF_DISMISSED_KEY);
    if (!until) return false;
    const expiry = parseInt(until, 10);
    if (isNaN(expiry)) return false;
    return Date.now() < expiry;
  } catch (_) {
    return false;
  }
}

/**
 * Simpan penundaan dialog izin notifikasi (misal klik "Nanti")
 */
export function dismissNotificationPrompt(hours = 24): void {
  try {
    const expiry = Date.now() + hours * 60 * 60 * 1000;
    localStorage.setItem(NOTIF_DISMISSED_KEY, expiry.toString());
  } catch (_) {}
}

/**
 * Minta izin notifikasi perangkat ke browser / sistem OS / Android WebView
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';

  // Gunakan sistem permission terpadu (Native Android Runtime di APK / Web API di browser)
  const permResult = await requestAppPermission('notifications');

  if (permResult.status === 'denied') {
    try {
      localStorage.setItem('tamvesta_notif_permission', 'denied');
      localStorage.setItem('tamvesta_notif_enabled', 'false');
    } catch (_) {}
    return 'denied';
  }

  if (permResult.status !== 'granted') {
    return 'default';
  }

  // Aktifkan sistem notifikasi TAMVESTA (Suara denting, getar, in-app banner, dan native push)
  try {
    localStorage.setItem('tamvesta_notif_enabled', 'true');
    localStorage.setItem('tamvesta_notif_permission', 'granted');
    localStorage.removeItem(NOTIF_DISMISSED_KEY);
  } catch (_) {}

  registerWebPushSubscription().catch(() => {});

  // Bunyikan denting dan getar perangkat
  try {
    playNotificationChime();
  } catch (_) {}

  // Kirim notifikasi sambutan ke perangkat
  sendNativeNotification('🔔 Notifikasi TAMVESTA Berhasil Aktif!', {
    body: 'Anda sekarang akan menerima konfirmasi absensi, pengumuman sekolah, pesan DM, dan pemberitahuan keamanan di perangkat ini.',
    icon: '/assets/tamvesta_mascot.jpg',
    tag: 'tamvesta-welcome',
  });

  // Beritahu seluruh komponen aplikasi bahwa izin notifikasi telah aktif
  try {
    window.dispatchEvent(
      new CustomEvent('tamvesta_notification_permission_changed', { detail: 'granted' })
    );
  } catch (_) {}

  return 'granted';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerWebPushSubscription(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      return false;
    }
    if (Notification.permission !== 'granted') return false;
    const token = localStorage.getItem('tamvesta_auth_token');
    if (!token) return false;

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const vapidRes = await fetch('/api/push/vapid-public-key');
      if (!vapidRes.ok) return false;
      const { publicKey } = (await vapidRes.json()) as { publicKey?: string };
      if (!publicKey) return false;
      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Kirim notifikasi native sistem OS / perangkat HP (status bar, Notification Center, layar kunci) & In-App Banner
 */
export function sendNativeNotification(title: string, options?: NotificationOptions): boolean {
  if (typeof window === 'undefined') return false;

  // Bunyikan denting dan getaran
  try {
    playNotificationChime();
  } catch (_) {}

  // Selalu kirimkan event notifikasi in-app agar banner melayang muncul di layar aplikasi
  try {
    window.dispatchEvent(
      new CustomEvent('tamvesta_inapp_notification', {
        detail: {
          title,
          body: options?.body || '',
          icon: options?.icon || '/assets/tamvesta_mascot.jpg',
          tag: options?.tag,
        },
      })
    );
  } catch (_) {}

  // 1. Native Android Capacitor Notification Channel (bilah status, panel notifikasi & layar kunci Android)
  if (isNativeAndroid()) {
    showAndroidNativeNotification(title, options?.body || '', options?.tag || 'tamvesta-notif').catch(() => {});
  }

  // 2. Web / PWA System Notification via ServiceWorkerRegistration atau window.Notification
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const finalOptions: NotificationOptions = {
        icon: '/assets/tamvesta_mascot.jpg',
        badge: '/assets/tamvesta_app_icon.jpg',
        requireInteraction: false,
        ...options,
      };

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, finalOptions))
          .catch(() => {
            const notif = new Notification(title, finalOptions);
            notif.onclick = () => {
              try {
                window.focus();
              } catch (_) {}
              notif.close();
            };
          });
        return true;
      }

      const notif = new Notification(title, finalOptions);
      notif.onclick = () => {
        try {
          window.focus();
        } catch (_) {}
        notif.close();

        if (options?.tag?.startsWith('tamvesta-ann-')) {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'pengumuman' }));
        } else if (options?.tag?.startsWith('tamvesta-post-')) {
          window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'home' }));
        }
      };

      return true;
    }
  } catch (err) {
    console.warn('Native notification failed:', err);
  }

  return true;
}

/**
 * Helper untuk membaca set ID yang sudah pernah ditampilkan notifikasinya
 */
function getSeenIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    return new Set<string>(Array.isArray(parsed) ? parsed : []);
  } catch (_) {
    return new Set<string>();
  }
}

function saveSeenIdSet(key: string, set: Set<string>): void {
  try {
    // Batasi maksimum 150 item agar localStorage tetap bersih
    const arr = Array.from(set).slice(-150);
    localStorage.setItem(key, JSON.stringify(arr));
  } catch (_) {}
}

/**
 * Service sinkronisasi berkala untuk mendeteksi:
 * 1. Pengumuman baru dari Sekolah / Guru / Kepala Sekolah
 * 2. Pesan resmi baru dari Support TAMVESTA
 * 3. Notifikasi sistem penting
 */
export function startNotificationSync(options?: {
  onNewAnnouncement?: (ann: Announcement) => void;
  onNewSupportPost?: (post: StudentPost) => void;
}): () => void {
  let isChecking = false;
  let isFirstRun = true;

  const checkUpdates = async () => {
    if (isChecking || !getStoredToken()) return;
    isChecking = true;

    try {
      const seenAnnouncements = getSeenIdSet(SEEN_ANNOUNCEMENT_IDS_KEY);
      const seenSupportPosts = getSeenIdSet(SEEN_SUPPORT_POST_IDS_KEY);
      const seenNotifs = getSeenIdSet(SEEN_NOTIF_IDS_KEY);

      // 1. Cek Pengumuman Sekolah
      try {
        const announcements = await api.getAnnouncements();
        if (Array.isArray(announcements)) {
          if (isFirstRun) {
            // Pada pembukaan pertama, simpan semua yang sudah ada agar tidak spam notif lama
            announcements.forEach((a) => seenAnnouncements.add(a.id));
            saveSeenIdSet(SEEN_ANNOUNCEMENT_IDS_KEY, seenAnnouncements);
          } else {
            for (const ann of announcements) {
              if (ann.isPublished !== false && !seenAnnouncements.has(ann.id)) {
                seenAnnouncements.add(ann.id);
                saveSeenIdSet(SEEN_ANNOUNCEMENT_IDS_KEY, seenAnnouncements);

                // Kirim notifikasi perangkat
                playNotificationChime();
                sendNativeNotification(`📢 Pengumuman: ${ann.title}`, {
                  body: ann.content.length > 100 ? `${ann.content.slice(0, 100)}...` : ann.content,
                  icon: '/assets/tamvesta_mascot.jpg',
                  tag: `tamvesta-ann-${ann.id}`,
                });

                if (options?.onNewAnnouncement) options.onNewAnnouncement(ann);
                break; // Maksimal 1 notifikasi per putaran agar tidak bertumpuk
              }
            }
          }
        }
      } catch (_) {}

      // 2. Cek Postingan Resmi Support TAMVESTA
      try {
        const posts = await api.getPosts();
        if (Array.isArray(posts)) {
          const supportPosts = posts.filter(
            (p) =>
              p.authorIsDeveloper ||
              (p as any).authorBadgeType === 'developer' ||
              p.authorUsername?.toLowerCase() === 'tamvesta' ||
              p.authorId === 'user_support_tamvesta'
          );

          if (isFirstRun) {
            supportPosts.forEach((p) => seenSupportPosts.add(p.id));
            saveSeenIdSet(SEEN_SUPPORT_POST_IDS_KEY, seenSupportPosts);
          } else {
            for (const post of supportPosts) {
              if (!seenSupportPosts.has(post.id)) {
                seenSupportPosts.add(post.id);
                saveSeenIdSet(SEEN_SUPPORT_POST_IDS_KEY, seenSupportPosts);

                // Kirim notifikasi perangkat pesan support
                playNotificationChime();
                sendNativeNotification('🔔 Pesan Resmi Support TAMVESTA', {
                  body: post.caption.length > 100 ? `${post.caption.slice(0, 100)}...` : post.caption,
                  icon: '/assets/tamvesta_mascot.jpg',
                  tag: `tamvesta-post-${post.id}`,
                });

                if (options?.onNewSupportPost) options.onNewSupportPost(post);
                break;
              }
            }
          }
        }
      } catch (_) {}

      // 3. Cek Notifikasi Sistem Belum Terbaca (kecuali admin_account_event yang ditangani realtimeSync agar tidak ganda)
      try {
        const currentUser = offlineStore.getCurrentUser();
        const notifs = await api.getNotifications();
        if (Array.isArray(notifs)) {
          const filteredNotifs = notifs.filter((n: any) => {
            if (n.type === 'admin_account_event') return false;
            if (n.targetRole && currentUser?.role !== n.targetRole) return false;
            if (Array.isArray(n.targetRoles) && n.targetRoles.length > 0 && (!currentUser || !n.targetRoles.includes(currentUser.role))) {
              return false;
            }
            return true;
          });
          if (isFirstRun) {
            const unreadAtt = filteredNotifs.filter(
              (n: any) => !n.isRead && !seenNotifs.has(n.id) && n.type === 'attendance'
            );
            filteredNotifs.forEach((n: AppNotification) => seenNotifs.add(n.id));
            saveSeenIdSet(SEEN_NOTIF_IDS_KEY, seenNotifs);
            if (unreadAtt.length > 0) {
              const latest = unreadAtt[0];
              playNotificationChime();
              sendNativeNotification(latest.title, {
                body: latest.message,
                icon: '/assets/tamvesta_mascot.jpg',
                tag: `tamvesta-notif-${latest.id}`,
              });
            }
          } else {
            const unreadNotifs = filteredNotifs.filter((n: any) => !n.isRead && !seenNotifs.has(n.id));
            if (unreadNotifs.length > 0) {
              const latest = unreadNotifs[0];
              seenNotifs.add(latest.id);
              saveSeenIdSet(SEEN_NOTIF_IDS_KEY, seenNotifs);

              playNotificationChime();
              sendNativeNotification(latest.type === 'attendance' ? latest.title : `🔔 ${latest.title}`, {
                body: latest.message.length > 260 ? `${latest.message.slice(0, 260)}...` : latest.message,
                icon: '/assets/tamvesta_mascot.jpg',
                tag: `tamvesta-notif-${latest.id}`,
              });
            }
          }
        }
      } catch (_) {}

      isFirstRun = false;
    } finally {
      isChecking = false;
    }
  };

  // Daftarkan Web Push subscription jika izin notifikasi sudah diberikan
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    registerWebPushSubscription().catch(() => {});
  }

  // Trigger check langsung saat SSE/sync event notifikasi masuk
  const onRealtimeNotif = () => {
    checkUpdates();
  };
  window.addEventListener('tamvesta_sync_notifications', onRealtimeNotif);
  window.addEventListener('tamvesta_sync_announcements', onRealtimeNotif);
  window.addEventListener('tamvesta_realtime_sync', onRealtimeNotif);

  // Jalankan segera setelah 1 detik, lalu berkala setiap 10 detik
  const initialTimeout = setTimeout(checkUpdates, 1200);
  const interval = setInterval(checkUpdates, 10000);

  return () => {
    clearTimeout(initialTimeout);
    clearInterval(interval);
    window.removeEventListener('tamvesta_sync_notifications', onRealtimeNotif);
    window.removeEventListener('tamvesta_sync_announcements', onRealtimeNotif);
    window.removeEventListener('tamvesta_realtime_sync', onRealtimeNotif);
  };
}
