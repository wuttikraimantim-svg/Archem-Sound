import type { Timestamp } from 'firebase/firestore';

export type NavTab = 'live' | 'library' | 'admin';
export type PlaylistMode = 'requests_first' | 'library_only' | 'specific_track';
export type TrackSourceType = 'studio_synth' | 'youtube' | 'audio_url';
export type ActiveSourceType = TrackSourceType | 'none';
export type CoverKey = 'morning' | 'afternoon' | 'lounge';
export type RequestStatus = 'pending' | 'queued' | 'playing' | 'played' | 'rejected';
export type ManualOverrideMode = 'auto' | 'force_play' | 'force_stop';
export type PreloadStatus = 'idle' | 'loading' | 'ready' | 'error';

export const ACTIVE_QUEUE_SIZE = 4;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'wuttikrai.mantim@archem.inc';

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  STATION_NAME_MAX: 60,
  ANNOUNCEMENT_MAX: 200,
  SCHEDULE_TITLE_MAX: 80,
  TRACK_TITLE_MAX: 120,
  TRACK_ARTIST_MAX: 80,
  SOURCE_VALUE_MAX: 500,
  REQUESTER_NAME_MAX: 40,
  DEPARTMENT_MAX: 40,
  SONG_TITLE_MAX: 100,
  SONG_ARTIST_MAX: 80,
  YOUTUBE_ID_MAX: 20,
  MESSAGE_MAX: 200,
  TIME_REGEX: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
} as const;

export const COVER_IMAGES: Record<CoverKey, string> = {
  morning: '/src/assets/images/studio_cover_morning_1797575904158.jpg',
  afternoon: '/src/assets/images/studio_cover_afternoon_1797575905120.jpg',
  lounge: '/src/assets/images/studio_cover_lounge_1797575906896.jpg',
};

export interface SynthPreset {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  coverKey: CoverKey;
}

export const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: 'morning_bossa',
    title: 'Morning Sunlit Bossa',
    artist: 'TempoCast Studio Ensemble',
    durationSec: 180,
    coverKey: 'morning',
  },
  {
    id: 'afternoon_lofi',
    title: 'Afternoon Focus Lo-Fi',
    artist: 'TempoCast Broadcast Desk',
    durationSec: 210,
    coverKey: 'afternoon',
  },
  {
    id: 'acoustic_lounge',
    title: 'Warm Walnut Acoustic Lounge',
    artist: 'TempoCast Acoustic Lab',
    durationSec: 195,
    coverKey: 'lounge',
  },
  {
    id: 'upbeat_office',
    title: 'Bright Studio Energy',
    artist: 'TempoCast Session Band',
    durationSec: 165,
    coverKey: 'morning',
  },
];

export interface Schedule {
  id: string;
  title: string;
  days: number[]; // 0=Sun..6=Sat
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  playlistMode: PlaylistMode;
  trackId: string;
  enabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  sourceType: TrackSourceType;
  sourceValue: string;
  durationSec: number;
  coverKey: CoverKey;
  sortOrder?: number;
  playCount?: number;
  lastPlayedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdBy: string;
}

export interface SongRequest {
  id: string;
  requesterName: string;
  department: string;
  songTitle: string;
  artist: string;
  youtubeId: string;
  message: string;
  status: RequestStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StationConfig {
  stationName: string;
  autoScheduleEnabled: boolean;
  manualOverride: ManualOverrideMode;
  activeTrackId: string;
  activeRequestId: string;
  activeTrackTitle: string;
  activeTrackArtist: string;
  activeSourceType: ActiveSourceType;
  activeSourceValue: string;
  activeCoverKey: CoverKey;
  defaultVolume: number;
  announcement: string;
  updatedAt?: Timestamp | null;
  updatedBy: string;
}

export const DEFAULT_STATION_CONFIG: StationConfig = {
  stationName: 'TempoCast Studio Radio',
  autoScheduleEnabled: true,
  manualOverride: 'auto',
  activeTrackId: '',
  activeRequestId: '',
  activeTrackTitle: SYNTH_PRESETS[0].title,
  activeTrackArtist: SYNTH_PRESETS[0].artist,
  activeSourceType: 'studio_synth',
  activeSourceValue: SYNTH_PRESETS[0].id,
  activeCoverKey: 'morning',
  defaultVolume: 75,
  announcement: 'เปิดเพลงอัตโนมัติทุกวัน จ–ศ เวลา 10:00–10:10 น. และ 14:00–14:10 น. ส่งคำขอเพลงสดได้ทันที',
  updatedBy: 'system',
};

export const DAY_LABELS_SHORT: Record<number, string> = {
  0: 'อา',
  1: 'จ',
  2: 'อ',
  3: 'พ',
  4: 'พฤ',
  5: 'ศ',
  6: 'ส',
};

export const DAY_LABELS_FULL: Record<number, string> = {
  0: 'อาทิตย์',
  1: 'จันทร์',
  2: 'อังคาร',
  3: 'พุธ',
  4: 'พฤหัสบดี',
  5: 'ศุกร์',
  6: 'เสาร์',
};

export function formatDaysThai(days: number[]): string {
  const safeDays = Array.isArray(days)
    ? days.filter((d) => typeof d === 'number' && d >= 0 && d <= 6)
    : [];
  const unique = [...new Set(safeDays)].sort((a, b) => a - b);
  if (unique.length === 0) return '-';
  if (unique.length === 7) return 'ทุกวัน';
  if (
    unique.length === 5 &&
    unique[0] === 1 &&
    unique[1] === 2 &&
    unique[2] === 3 &&
    unique[3] === 4 &&
    unique[4] === 5
  ) {
    return 'จ – ศ';
  }
  if (unique.length === 2 && unique[0] === 0 && unique[1] === 6) {
    return 'ส – อา';
  }
  const displayOrder = [1, 2, 3, 4, 5, 6, 0].filter((d) => unique.includes(d));
  return displayOrder.map((d) => DAY_LABELS_SHORT[d]).join(', ');
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function extractYouTubeId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (host.endsWith('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    const match = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (match?.[1]) return match[1];
  }
  return '';
}
