import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { studioSynth } from '../lib/audioEngine';
import {
  deleteLocalMp3,
  extractLocalMp3Id,
  getLocalMp3Blob,
  isLocalMp3Uri,
} from '../lib/localMp3Store';
import { fetchYouTubeMetadata } from '../lib/youtubeMeta';
import {
  ActiveSlotState,
  evaluateSchedules,
  NextSlotState,
  STARTER_SCHEDULES,
} from '../lib/scheduler';
import {
  ACTIVE_QUEUE_SIZE,
  ActiveSourceType,
  BLUEPRINT_LIMITS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  COVER_IMAGES,
  CoverKey,
  DEFAULT_STATION_CONFIG,
  extractYouTubeId,
  ManualOverrideMode,
  PlaylistMode,
  PreloadStatus,
  RequestStatus,
  Schedule,
  SongRequest,
  StationConfig,
  SYNTH_PRESETS,
  Track,
  TrackSourceType,
} from '../types';

export interface ActivePlaybackMedia {
  trackId?: string;
  requestId?: string;
  title: string;
  artist: string;
  sourceType: ActiveSourceType;
  sourceValue: string;
  coverKey: CoverKey;
  durationSec: number;
  sourceLabel: string;
  requesterName?: string;
}

interface StationContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  authError: string | null;
  signInAdmin: () => Promise<void>;
  signOutAdmin: () => Promise<void>;

  stationConfig: StationConfig;
  schedules: Schedule[];
  tracks: Track[];
  activeQueue: Track[];
  waitingQueue: Track[];
  songRequests: SongRequest[];
  dataLoaded: boolean;
  hasCloudSchedules: boolean;
  hasCloudTracks: boolean;

  now: Date;
  activeSlot: ActiveSlotState | null;
  nextSlot: NextSlotState | null;
  todaySlots: Schedule[];

  isOnAir: boolean;
  onAirReason:
    | 'auto_schedule'
    | 'manual_override'
    | 'local_preview'
    | 'standby'
    | 'system_disabled';
  systemActive: boolean;
  audioArmed: boolean;
  audioUnlocked: boolean;
  autoplayBlocked: boolean;
  playbackRetryTick: number;
  volume: number;
  muted: boolean;
  localPreviewTrack: Track | null;
  currentMedia: ActivePlaybackMedia;
  trackElapsedSec: number;
  mediaDurationSec: number;
  reportMediaProgress: (elapsedSec: number, durationSec: number) => void;
  reportYouTubePreloadStatuses: (statusByVideoId: Record<string, PreloadStatus>) => void;
  getTrackPreloadStatus: (track: Track) => PreloadStatus;
  armAudio: () => void;
  enableSystem: () => void;
  disableSystem: () => void;
  toggleSystem: () => void;
  unlockAudioNow: () => void;
  setAutoplayBlocked: (blocked: boolean) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  startLocalPreview: (track?: Track) => void;
  stopLocalPreview: () => void;
  handleMediaEnded: () => void;
  skipToNextInQueue: () => Promise<void>;

  submitSongRequest: (input: {
    songTitle: string;
    artist?: string;
    youtubeUrl?: string;
  }) => Promise<void>;

  seedStarterStation: () => Promise<void>;
  saveSchedule: (
    data: {
      title: string;
      days: number[];
      startTime: string;
      endTime: string;
      playlistMode: PlaylistMode;
      trackId: string;
      enabled: boolean;
    },
    editingId?: string
  ) => Promise<void>;
  toggleScheduleEnabled: (schedule: Schedule) => Promise<void>;
  deleteSchedule: (scheduleId: string) => Promise<void>;

  addTrack: (data: {
    title: string;
    artist: string;
    sourceType: TrackSourceType;
    sourceValue: string;
    durationSec: number;
    coverKey: CoverKey;
  }) => Promise<void>;
  updateTrack: (
    trackId: string,
    data: {
      title: string;
      artist: string;
      sourceType: TrackSourceType;
      sourceValue: string;
      durationSec: number;
      coverKey: CoverKey;
    }
  ) => Promise<void>;
  reorderTracks: (orderedTrackIds: string[]) => Promise<void>;
  promoteTrackToActiveQueue: (trackId: string) => Promise<void>;
  demoteTrackToWaitingQueue: (trackId: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;

  updateRequestStatus: (requestId: string, status: RequestStatus) => Promise<void>;
  addRequestToStationQueue: (
    req: SongRequest,
    overrides?: {
      title?: string;
      artist?: string;
      youtubeUrl?: string;
      durationSec?: number;
      coverKey?: CoverKey;
    }
  ) => Promise<void>;
  playRequestNow: (req: SongRequest) => Promise<void>;
  playTrackNow: (track: Track) => Promise<void>;
  deleteRequest: (requestId: string) => Promise<void>;

  updateStationSettings: (patch: {
    stationName?: string;
    autoScheduleEnabled?: boolean;
    manualOverride?: ManualOverrideMode;
    announcement?: string;
    defaultVolume?: number;
  }) => Promise<void>;
}

const StationContext = createContext<StationContextValue | null>(null);

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function getTrackDisplayTitle(track: Track): string {
  return (
    track.title ||
    (track.sourceType === 'youtube' ? `YouTube (${track.sourceValue})` : 'เพลงประจำสถานี')
  );
}

function getTrackDisplayArtist(track: Track): string {
  return track.artist || 'TempoCast Studio';
}

function getTrackSourceLabel(type: TrackSourceType, preview = false, sourceValue = ''): string {
  const base =
    type === 'youtube'
      ? 'YouTube'
      : type === 'audio_url'
        ? isLocalMp3Uri(sourceValue)
          ? 'MP3 ในเครื่อง'
          : 'Audio Stream'
        : 'Studio Synth';
  return preview ? `${base} (ทดสอบเล่น)` : base;
}

export const StationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [stationConfig, setStationConfig] = useState<StationConfig>(DEFAULT_STATION_CONFIG);
  const [hasCloudConfig, setHasCloudConfig] = useState(false);
  const [firestoreSchedules, setFirestoreSchedules] = useState<Schedule[]>([]);
  const [firestoreTracks, setFirestoreTracks] = useState<Track[]>([]);
  const [localRotationIds, setLocalRotationIds] = useState<string[] | null>(null);
  const [localPlayCounts, setLocalPlayCounts] = useState<Record<string, number>>(() => {
    try {
      const saved = window.localStorage.getItem('tempocast_local_playcounts_v1');
      if (!saved) return {};
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, number>;
      }
      return {};
    } catch {
      return {};
    }
  });
  const [songRequests, setSongRequests] = useState<SongRequest[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [now, setNow] = useState<Date>(() => new Date());
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [playbackRetryTick, setPlaybackRetryTick] = useState<number>(0);
  const [volume, setVolumeState] = useState(75);
  const [muted, setMuted] = useState(false);
  const [localPreviewTrack, setLocalPreviewTrack] = useState<Track | null>(null);
  const [trackElapsedSec, setTrackElapsedSec] = useState(0);
  const [mediaDurationSec, setMediaDurationSec] = useState(0);
  const [youtubePreloadMap, setYoutubePreloadMap] = useState<Record<string, PreloadStatus>>({});
  const [audioPreloadMap, setAudioPreloadMap] = useState<Record<string, PreloadStatus>>({});

  // Global ON/OFF state is controlled exclusively by Admin via Firestore stationConfig
  const systemActive =
    stationConfig.manualOverride !== 'force_stop' &&
    (stationConfig.autoScheduleEnabled || stationConfig.manualOverride === 'force_play');
  const audioArmed = systemActive;

  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const preloadedAudioPoolRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const localMp3ObjectUrlRef = useRef<string | null>(null);
  const activeAudioSourceKeyRef = useRef<string>('');
  const volumeSyncTimerRef = useRef<number | null>(null);
  const lastNonZeroVolumeRef = useRef<number>(75);
  const effectiveVolRef = useRef<number>(0.75);
  const lastEndHandledAtRef = useRef<number>(0);
  const prevActiveSlotIdRef = useRef<string | null>(null);
  const playedTrackInSlotRef = useRef<string | null>(null);
  const autoplayBlockedRef = useRef<boolean>(false);
  autoplayBlockedRef.current = autoplayBlocked;
  const autoSeededRef = useRef<boolean>(false);

  useEffect(() => {
    const syncClock = () => setNow(new Date());
    const id = window.setInterval(syncClock, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      if (nextUser.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setIsAdmin(adminSnap.exists());
        } catch {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let disposed = false;
    let retryTimer: number | null = null;
    let retryCount = 0;
    let unsubs: Array<() => void> = [];

    let loadedFlags = { config: false, schedules: false, tracks: false, requests: false };
    const markLoaded = (key: keyof typeof loadedFlags) => {
      loadedFlags = { ...loadedFlags, [key]: true };
      if (
        loadedFlags.config &&
        loadedFlags.schedules &&
        loadedFlags.tracks &&
        loadedFlags.requests
      ) {
        setDataLoaded(true);
      }
    };

    const scheduleReconnect = () => {
      if (disposed || retryTimer !== null || retryCount >= 5) return;
      retryCount += 1;
      const delayMs = Math.min(15000, 1800 * retryCount);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (!disposed) {
          subscribeAll();
        }
      }, delayMs);
    };

    const cleanupSubs = () => {
      unsubs.forEach((fn) => fn());
      unsubs = [];
    };

    const subscribeAll = () => {
      cleanupSubs();

      const unsubConfig = onSnapshot(
        doc(db, 'stationConfig', 'main'),
        (snap) => {
          retryCount = 0;
          if (snap.exists()) {
            setHasCloudConfig(true);
            setStationConfig({
              ...DEFAULT_STATION_CONFIG,
              ...(snap.data() as Partial<StationConfig>),
            });
          } else {
            setHasCloudConfig(false);
            setStationConfig(DEFAULT_STATION_CONFIG);
          }
          markLoaded('config');
        },
        (err) => {
          console.error('stationConfig listener error:', err);
          markLoaded('config');
          scheduleReconnect();
        }
      );

      const schedulesQuery = query(collection(db, 'schedules'), limit(50));
      const unsubSchedules = onSnapshot(
        schedulesQuery,
        (snap) => {
          retryCount = 0;
          const items: Schedule[] = snap.docs
            .map((d) => {
              const raw = d.data() as Partial<Omit<Schedule, 'id'>>;
              return {
                id: d.id,
                title: typeof raw.title === 'string' ? raw.title : 'ช่วงเวลาเปิดเพลง',
                days: Array.isArray(raw.days)
                  ? raw.days.filter((day): day is number => typeof day === 'number' && day >= 0 && day <= 6)
                  : [],
                startTime: typeof raw.startTime === 'string' ? raw.startTime : '00:00',
                endTime: typeof raw.endTime === 'string' ? raw.endTime : '00:00',
                playlistMode: raw.playlistMode ?? 'requests_first',
                trackId: typeof raw.trackId === 'string' ? raw.trackId : '',
                enabled: Boolean(raw.enabled),
                createdAt: raw.createdAt,
                updatedAt: raw.updatedAt,
                createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : '',
              };
            });
          items.sort((a, b) => a.startTime.localeCompare(b.startTime));
          setFirestoreSchedules(items);
          markLoaded('schedules');
        },
        (err) => {
          console.error('schedules listener error:', err);
          markLoaded('schedules');
          scheduleReconnect();
        }
      );

      const tracksQuery = query(collection(db, 'tracks'), limit(50));
      const unsubTracks = onSnapshot(
        tracksQuery,
        (snap) => {
          retryCount = 0;
          const items: Track[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Track, 'id'>),
          }));
          items.sort((a, b) => {
            const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
            const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
            if (orderA !== orderB) return orderA - orderB;
            const timeA = a.createdAt?.toMillis?.() ?? 0;
            const timeB = b.createdAt?.toMillis?.() ?? 0;
            return timeA - timeB;
          });
          setFirestoreTracks(items);
          setLocalRotationIds(null);
          try {
            window.localStorage.removeItem('tempocast_local_rotation_v1');
          } catch {
            // ignore
          }
          markLoaded('tracks');
        },
        (err) => {
          console.error('tracks listener error:', err);
          markLoaded('tracks');
          scheduleReconnect();
        }
      );

      const requestsQuery = query(
        collection(db, 'songRequests'),
        orderBy('createdAt', 'desc'),
        limit(60)
      );
      const unsubRequests = onSnapshot(
        requestsQuery,
        (snap) => {
          retryCount = 0;
          const items: SongRequest[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SongRequest, 'id'>),
          }));
          setSongRequests(items);
          markLoaded('requests');
        },
        (err) => {
          console.error('songRequests listener error:', err);
          markLoaded('requests');
          scheduleReconnect();
        }
      );

      unsubs = [unsubConfig, unsubSchedules, unsubTracks, unsubRequests];
    };

    subscribeAll();

    const handleOnline = () => {
      retryCount = 0;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      subscribeAll();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      window.removeEventListener('online', handleOnline);
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
      cleanupSubs();
    };
  }, []);

  const hasCloudSchedules = firestoreSchedules.length > 0;
  const hasCloudTracks = firestoreTracks.length > 0;

  const schedules = useMemo<Schedule[]>(() => {
    if (firestoreSchedules.length > 0) return firestoreSchedules;
    return STARTER_SCHEDULES.map((s, idx) => ({
      id: `default_sched_${idx + 1}`,
      ...s,
      createdBy: 'system',
    }));
  }, [firestoreSchedules]);

  const baseTracks = useMemo<Track[]>(() => {
    if (firestoreTracks.length > 0) return firestoreTracks;
    return SYNTH_PRESETS.map((p, idx) => ({
      id: `default_track_${p.id}`,
      title: p.title,
      artist: p.artist,
      sourceType: 'studio_synth' as const,
      sourceValue: p.id,
      durationSec: p.durationSec,
      coverKey: p.coverKey,
      sortOrder: idx,
      playCount: 0,
      lastPlayedAt: null,
      createdBy: 'system',
    }));
  }, [firestoreTracks]);

  const tracks = useMemo(() => {
    const mergePlayCount = (t: Track): Track => {
      const localBonus = !isAdmin || !hasCloudTracks ? (localPlayCounts[t.id] ?? 0) : 0;
      if (!localBonus) return t;
      return { ...t, playCount: (t.playCount ?? 0) + localBonus };
    };

    if (!localRotationIds || (isAdmin && firestoreTracks.length > 0)) {
      return baseTracks.map(mergePlayCount);
    }
    const map = new Map(baseTracks.map((t) => [t.id, mergePlayCount(t)]));
    const ordered: Track[] = [];
    for (const id of localRotationIds) {
      const found = map.get(id);
      if (found) {
        ordered.push(found);
        map.delete(id);
      }
    }
    for (const leftover of map.values()) {
      ordered.push(leftover);
    }
    return ordered;
  }, [baseTracks, firestoreTracks.length, hasCloudTracks, localRotationIds, localPlayCounts, isAdmin]);

  const activeQueue = useMemo(() => tracks.slice(0, ACTIVE_QUEUE_SIZE), [tracks]);
  const waitingQueue = useMemo(() => tracks.slice(ACTIVE_QUEUE_SIZE), [tracks]);

  const { active: activeSlot, next: nextSlot, todaySlots } = useMemo(
    () => evaluateSchedules(schedules, now),
    [schedules, now]
  );

  const { isOnAir, onAirReason, currentMedia } = useMemo((): {
    isOnAir: boolean;
    onAirReason:
      | 'auto_schedule'
      | 'manual_override'
      | 'local_preview'
      | 'standby'
      | 'system_disabled';
    currentMedia: ActivePlaybackMedia;
  } => {
    const headTrack = activeQueue[0] ?? null;

    const fallbackTrack: ActivePlaybackMedia = headTrack
      ? {
          trackId: headTrack.id,
          title: getTrackDisplayTitle(headTrack),
          artist: getTrackDisplayArtist(headTrack),
          sourceType: headTrack.sourceType,
          sourceValue: headTrack.sourceValue,
          coverKey: headTrack.coverKey,
          durationSec: headTrack.durationSec || 180,
          sourceLabel: getTrackSourceLabel(headTrack.sourceType, false, headTrack.sourceValue),
        }
      : {
          title: SYNTH_PRESETS[0].title,
          artist: SYNTH_PRESETS[0].artist,
          sourceType: 'studio_synth',
          sourceValue: SYNTH_PRESETS[0].id,
          coverKey: SYNTH_PRESETS[0].coverKey,
          durationSec: SYNTH_PRESETS[0].durationSec,
          sourceLabel: 'Studio Synth',
        };

    if (localPreviewTrack) {
      return {
        isOnAir: true,
        onAirReason: 'local_preview',
        currentMedia: {
          trackId: localPreviewTrack.id,
          title: getTrackDisplayTitle(localPreviewTrack),
          artist: getTrackDisplayArtist(localPreviewTrack),
          sourceType: localPreviewTrack.sourceType,
          sourceValue: localPreviewTrack.sourceValue,
          coverKey: localPreviewTrack.coverKey,
          durationSec: localPreviewTrack.durationSec || 180,
          sourceLabel: getTrackSourceLabel(
            localPreviewTrack.sourceType,
            true,
            localPreviewTrack.sourceValue
          ),
        },
      };
    }

    if (!systemActive) {
      return {
        isOnAir: false,
        onAirReason: 'system_disabled',
        currentMedia: fallbackTrack,
      };
    }

    if (stationConfig.manualOverride === 'force_stop') {
      return {
        isOnAir: false,
        onAirReason: 'standby',
        currentMedia: fallbackTrack,
      };
    }

    if (stationConfig.manualOverride === 'force_play') {
      const hasConfigTrack =
        stationConfig.activeSourceType !== 'none' && stationConfig.activeSourceValue;
      const activeReq = stationConfig.activeRequestId
        ? songRequests.find((r) => r.id === stationConfig.activeRequestId)
        : undefined;
      const matchedTrack = stationConfig.activeTrackId
        ? tracks.find((t) => t.id === stationConfig.activeTrackId)
        : undefined;

      return {
        isOnAir: true,
        onAirReason: 'manual_override',
        currentMedia: hasConfigTrack
          ? {
              trackId: matchedTrack?.id || stationConfig.activeTrackId || undefined,
              requestId: activeReq?.id || stationConfig.activeRequestId || undefined,
              title: stationConfig.activeTrackTitle || fallbackTrack.title,
              artist: stationConfig.activeTrackArtist || fallbackTrack.artist,
              sourceType: stationConfig.activeSourceType,
              sourceValue: stationConfig.activeSourceValue,
              coverKey: stationConfig.activeCoverKey || 'morning',
              durationSec: matchedTrack?.durationSec || 210,
              sourceLabel:
                stationConfig.activeSourceType === 'youtube'
                  ? 'YouTube'
                  : stationConfig.activeSourceType === 'audio_url'
                    ? isLocalMp3Uri(stationConfig.activeSourceValue)
                      ? 'MP3 ในเครื่อง'
                      : 'Audio Stream'
                    : 'Studio Synth',
              requesterName: activeReq?.requesterName,
            }
          : fallbackTrack,
      };
    }

    if (stationConfig.autoScheduleEnabled && activeSlot) {
      const slot = activeSlot.schedule;
      if (slot.playlistMode === 'specific_track' && slot.trackId) {
        const chosen = tracks.find((t) => t.id === slot.trackId);
        if (chosen) {
          return {
            isOnAir: true,
            onAirReason: 'auto_schedule',
            currentMedia: {
              trackId: chosen.id,
              title: getTrackDisplayTitle(chosen),
              artist: getTrackDisplayArtist(chosen),
              sourceType: chosen.sourceType,
              sourceValue: chosen.sourceValue,
              coverKey: chosen.coverKey,
              durationSec: chosen.durationSec || 180,
              sourceLabel: getTrackSourceLabel(chosen.sourceType, false, chosen.sourceValue),
            },
          };
        }
      }

      // Always play the Admin-selected 4-song Active Queue (tracks[0]), which automatically rotates
      if (headTrack) {
        return {
          isOnAir: true,
          onAirReason: 'auto_schedule',
          currentMedia: fallbackTrack,
        };
      }

      return {
        isOnAir: true,
        onAirReason: 'auto_schedule',
        currentMedia: fallbackTrack,
      };
    }

    return {
      isOnAir: false,
      onAirReason: 'standby',
      currentMedia: fallbackTrack,
    };
  }, [localPreviewTrack, systemActive, stationConfig, activeSlot, activeQueue, tracks, songRequests]);

  const updateStationSettings = useCallback(
    async (patch: {
      stationName?: string;
      autoScheduleEnabled?: boolean;
      manualOverride?: ManualOverrideMode;
      announcement?: string;
      defaultVolume?: number;
      activeTrackId?: string;
      activeRequestId?: string;
      activeTrackTitle?: string;
      activeTrackArtist?: string;
      activeSourceType?: ActiveSourceType;
      activeSourceValue?: string;
      activeCoverKey?: CoverKey;
    }) => {
      if (!user || !isAdmin) return;
      const path = 'stationConfig/main';
      const nextPayload = {
        stationName:
          (patch.stationName ?? stationConfig.stationName)
            .trim()
            .slice(0, BLUEPRINT_LIMITS.STATION_NAME_MAX) || DEFAULT_STATION_CONFIG.stationName,
        autoScheduleEnabled: patch.autoScheduleEnabled ?? stationConfig.autoScheduleEnabled,
        manualOverride: patch.manualOverride ?? stationConfig.manualOverride,
        activeTrackId: (patch.activeTrackId ?? stationConfig.activeTrackId).slice(
          0,
          BLUEPRINT_LIMITS.ID_MAX
        ),
        activeRequestId: (patch.activeRequestId ?? stationConfig.activeRequestId).slice(
          0,
          BLUEPRINT_LIMITS.ID_MAX
        ),
        activeTrackTitle: (patch.activeTrackTitle ?? stationConfig.activeTrackTitle).slice(
          0,
          BLUEPRINT_LIMITS.TRACK_TITLE_MAX
        ),
        activeTrackArtist: (patch.activeTrackArtist ?? stationConfig.activeTrackArtist).slice(
          0,
          BLUEPRINT_LIMITS.TRACK_ARTIST_MAX
        ),
        activeSourceType: patch.activeSourceType ?? stationConfig.activeSourceType,
        activeSourceValue: (patch.activeSourceValue ?? stationConfig.activeSourceValue).slice(
          0,
          BLUEPRINT_LIMITS.SOURCE_VALUE_MAX
        ),
        activeCoverKey: patch.activeCoverKey ?? stationConfig.activeCoverKey,
        defaultVolume: Math.max(
          0,
          Math.min(100, Math.round(patch.defaultVolume ?? stationConfig.defaultVolume))
        ),
        announcement: (patch.announcement ?? stationConfig.announcement).slice(
          0,
          BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX
        ),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };
      try {
        await setDoc(doc(db, 'stationConfig', 'main'), nextPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, isAdmin, stationConfig]
  );

  const updateRequestStatus = useCallback(
    async (requestId: string, status: RequestStatus) => {
      if (!user || !isAdmin) return;
      const path = `songRequests/${requestId}`;
      try {
        await updateDoc(doc(db, 'songRequests', requestId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  const rotatePlayedTrackToEnd = useCallback(
    async (playedTrackId: string, syncForcePlay: boolean) => {
      if (tracks.length === 0) return;

      const ids = tracks.map((t) => t.id);
      const idx = ids.indexOf(playedTrackId);
      if (idx < 0) return;

      const rotatedIds = [...ids];
      const [movedId] = rotatedIds.splice(idx, 1);
      rotatedIds.push(movedId);

      const nextHeadTrack = tracks.find((t) => t.id === rotatedIds[0]) ?? tracks[0];
      const isCloudTrack = firestoreTracks.some((t) => t.id === playedTrackId);

      if (user && isAdmin && isCloudTrack) {
        try {
          const nowTs = serverTimestamp();
          const playedTrack = tracks[idx];
          const allHaveOrder = tracks.every((t) => typeof t.sortOrder === 'number');
          const maxOrder = tracks.reduce(
            (acc, t, i) => Math.max(acc, typeof t.sortOrder === 'number' ? t.sortOrder : i),
            0
          );

          if (allHaveOrder && maxOrder < 99000) {
            await updateDoc(doc(db, 'tracks', playedTrackId), {
              sortOrder: maxOrder + 1,
              playCount: Math.min(1000000, (playedTrack.playCount ?? 0) + 1),
              lastPlayedAt: nowTs,
              updatedAt: nowTs,
            });
          } else {
            const batch = writeBatch(db);
            rotatedIds.forEach((id, orderIdx) => {
              if (id === playedTrackId) {
                batch.update(doc(db, 'tracks', id), {
                  sortOrder: orderIdx,
                  playCount: Math.min(1000000, (playedTrack.playCount ?? 0) + 1),
                  lastPlayedAt: nowTs,
                  updatedAt: nowTs,
                });
              } else {
                batch.update(doc(db, 'tracks', id), {
                  sortOrder: orderIdx,
                  updatedAt: nowTs,
                });
              }
            });
            await batch.commit();
          }

          if (syncForcePlay && stationConfig.manualOverride === 'force_play' && nextHeadTrack) {
            await updateStationSettings({
              activeTrackId: nextHeadTrack.id,
              activeRequestId: '',
              activeTrackTitle: getTrackDisplayTitle(nextHeadTrack),
              activeTrackArtist: getTrackDisplayArtist(nextHeadTrack),
              activeSourceType: nextHeadTrack.sourceType,
              activeSourceValue: nextHeadTrack.sourceValue,
              activeCoverKey: nextHeadTrack.coverKey,
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tracks/${playedTrackId}`);
        }
      } else {
        // Ephemeral in-memory auto-advance only for uninterrupted playback when song finishes
        setLocalRotationIds(rotatedIds);
        setLocalPlayCounts((prev) => {
          const next = { ...prev, [playedTrackId]: (prev[playedTrackId] ?? 0) + 1 };
          try {
            window.localStorage.setItem('tempocast_local_playcounts_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    },
    [tracks, firestoreTracks, user, isAdmin, stationConfig.manualOverride, updateStationSettings]
  );

  const handleMediaEnded = useCallback(() => {
    const nowMs = Date.now();
    if (nowMs - lastEndHandledAtRef.current < 2200) return;
    lastEndHandledAtRef.current = nowMs;

    setTrackElapsedSec(0);

    if (localPreviewTrack) {
      if (tracks.length > 1) {
        const curIdx = tracks.findIndex((t) => t.id === localPreviewTrack.id);
        const nextIdx = curIdx >= 0 ? (curIdx + 1) % tracks.length : 0;
        setLocalPreviewTrack(tracks[nextIdx]);
      } else {
        setLocalPreviewTrack(null);
      }
      return;
    }

    if (currentMedia.requestId) {
      const finishedReqId = currentMedia.requestId;
      if (user && isAdmin) {
        void (async () => {
          try {
            await deleteDoc(doc(db, 'songRequests', finishedReqId));
          } catch {
            // Ignore if request was already removed
          }
          if (stationConfig.manualOverride === 'force_play') {
            const nextReq = [...songRequests]
              .reverse()
              .find((r) => r.id !== finishedReqId && r.status === 'queued' && r.youtubeId);
            if (nextReq) {
              await updateRequestStatus(nextReq.id, 'playing');
              await updateStationSettings({
                activeRequestId: nextReq.id,
                activeTrackId: '',
                activeTrackTitle: nextReq.songTitle || 'เพลงตามคำขอจาก YouTube',
                activeTrackArtist: nextReq.artist || `ขอโดย ${nextReq.requesterName}`,
                activeSourceType: 'youtube',
                activeSourceValue: nextReq.youtubeId,
                activeCoverKey: 'afternoon',
              });
            } else if (tracks.length > 0) {
              const nextTrack = tracks[0];
              await updateStationSettings({
                activeTrackId: nextTrack.id,
                activeRequestId: '',
                activeTrackTitle: getTrackDisplayTitle(nextTrack),
                activeTrackArtist: getTrackDisplayArtist(nextTrack),
                activeSourceType: nextTrack.sourceType,
                activeSourceValue: nextTrack.sourceValue,
                activeCoverKey: nextTrack.coverKey,
              });
            }
          }
        })();
      }
      return;
    }

    if (currentMedia.trackId) {
      playedTrackInSlotRef.current = null;
      void rotatePlayedTrackToEnd(currentMedia.trackId, true);
    }
  }, [
    localPreviewTrack,
    tracks,
    currentMedia.requestId,
    currentMedia.trackId,
    user,
    isAdmin,
    stationConfig.manualOverride,
    songRequests,
    updateRequestStatus,
    updateStationSettings,
    rotatePlayedTrackToEnd,
  ]);

  const handleMediaEndedRef = useRef(handleMediaEnded);
  handleMediaEndedRef.current = handleMediaEnded;

  const skipToNextInQueue = useCallback(async () => {
    if (!user || !isAdmin) return;
    lastEndHandledAtRef.current = 0;
    if (currentMedia.requestId) {
      handleMediaEnded();
      return;
    }
    const targetId = currentMedia.trackId || tracks[0]?.id;
    if (targetId) {
      setTrackElapsedSec(0);
      await rotatePlayedTrackToEnd(targetId, true);
    }
  }, [user, isAdmin, currentMedia.requestId, currentMedia.trackId, tracks, handleMediaEnded, rotatePlayedTrackToEnd]);

  useEffect(() => {
    const currentSlotId = activeSlot?.schedule.id ?? null;

    if (currentSlotId && onAirReason === 'auto_schedule' && currentMedia.trackId) {
      playedTrackInSlotRef.current = currentMedia.trackId;
    }

    if (prevActiveSlotIdRef.current !== null && currentSlotId === null) {
      const playedId = playedTrackInSlotRef.current;
      playedTrackInSlotRef.current = null;
      if (playedId && tracks[0]?.id === playedId) {
        void rotatePlayedTrackToEnd(playedId, false);
      }
    }

    prevActiveSlotIdRef.current = currentSlotId;
  }, [activeSlot?.schedule.id, onAirReason, currentMedia.trackId, tracks, rotatePlayedTrackToEnd]);

  useEffect(() => {
    setTrackElapsedSec(0);
    setMediaDurationSec(0);
  }, [currentMedia.trackId, currentMedia.requestId, currentMedia.sourceValue, isOnAir]);

  const reportMediaProgress = useCallback((elapsedSec: number, durationSec: number) => {
    setTrackElapsedSec((prev) => (prev === elapsedSec ? prev : elapsedSec));
    if (durationSec > 5) {
      setMediaDurationSec((prev) => (prev === durationSec ? prev : durationSec));
    }
  }, []);

  const reportYouTubePreloadStatuses = useCallback((nextMap: Record<string, PreloadStatus>) => {
    setYoutubePreloadMap((prev) => {
      const nextKeys = Object.keys(nextMap);
      let changed = false;
      const merged = { ...prev };
      for (const k of nextKeys) {
        if (merged[k] !== nextMap[k]) {
          merged[k] = nextMap[k];
          changed = true;
        }
      }
      return changed ? merged : prev;
    });
  }, []);

  const getTrackPreloadStatus = useCallback(
    (track: Track): PreloadStatus => {
      if (track.sourceType === 'studio_synth') return 'ready';
      if (track.sourceType === 'youtube') {
        return youtubePreloadMap[track.sourceValue] ?? (systemActive ? 'loading' : 'idle');
      }
      return audioPreloadMap[track.sourceValue] ?? 'loading';
    },
    [youtubePreloadMap, audioPreloadMap, systemActive]
  );

  // Preload all non-YouTube tracks in the 4-song Active Queue immediately (MP3 blobs & audio URLs)
  const activeQueueAudioKey = activeQueue
    .filter((t) => t.sourceType === 'audio_url' && t.sourceValue)
    .map((t) => t.sourceValue)
    .join('|');

  useEffect(() => {
    const activeSources = activeQueueAudioKey ? activeQueueAudioKey.split('|') : [];
    const activeSet = new Set(activeSources);
    let cancelled = false;

    // Dispose any preloaded remote audio elements no longer in the 4-song Active Queue
    for (const [src, el] of preloadedAudioPoolRef.current.entries()) {
      if (!activeSet.has(src)) {
        el.oncanplaythrough = null;
        el.onloadeddata = null;
        el.onerror = null;
        el.src = '';
        preloadedAudioPoolRef.current.delete(src);
      }
    }

    for (const src of activeSources) {
      if (isLocalMp3Uri(src)) {
        setAudioPreloadMap((prev) => (prev[src] === 'ready' || prev[src] === 'error' ? prev : { ...prev, [src]: 'loading' }));
        void getLocalMp3Blob(extractLocalMp3Id(src))
          .then((blob) => {
            if (cancelled) return;
            setAudioPreloadMap((prev) => {
              const next: PreloadStatus = blob ? 'ready' : 'error';
              return prev[src] === next ? prev : { ...prev, [src]: next };
            });
          })
          .catch(() => {
            if (cancelled) return;
            setAudioPreloadMap((prev) => (prev[src] === 'error' ? prev : { ...prev, [src]: 'error' }));
          });
      } else if (!preloadedAudioPoolRef.current.has(src)) {
        setAudioPreloadMap((prev) => (prev[src] === 'ready' ? prev : { ...prev, [src]: 'loading' }));
        const el = new Audio();
        el.preload = 'auto';
        el.muted = true;
        const markReady = () => {
          if (cancelled) return;
          setAudioPreloadMap((prev) => (prev[src] === 'ready' ? prev : { ...prev, [src]: 'ready' }));
        };
        const markError = () => {
          if (cancelled) return;
          setAudioPreloadMap((prev) => (prev[src] === 'error' ? prev : { ...prev, [src]: 'error' }));
        };
        el.oncanplaythrough = markReady;
        el.onloadeddata = markReady;
        el.onerror = markError;
        el.src = src;
        el.load();
        preloadedAudioPoolRef.current.set(src, el);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [activeQueueAudioKey]);

  useEffect(() => {
    const canPlay = audioArmed || onAirReason === 'local_preview';
    if (!canPlay || !isOnAir || currentMedia.sourceType !== 'studio_synth') {
      return;
    }
    const dur = Math.max(10, currentMedia.durationSec || 180);
    const startedAtMs = Date.now();
    let finished = false;

    const tick = () => {
      if (finished) return;
      const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
      if (elapsed >= dur) {
        finished = true;
        setTrackElapsedSec(0);
        handleMediaEndedRef.current();
      } else {
        setTrackElapsedSec(elapsed);
      }
    };

    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    audioArmed,
    onAirReason,
    isOnAir,
    currentMedia.sourceType,
    currentMedia.durationSec,
    currentMedia.trackId,
  ]);

  // Keep volume & mute synchronized without ever interrupting or restarting playback
  useEffect(() => {
    const effectiveVol = muted ? 0 : volume / 100;
    effectiveVolRef.current = effectiveVol;
    studioSynth.setVolume(effectiveVol);
    if (htmlAudioRef.current) {
      htmlAudioRef.current.volume = effectiveVol;
    }
  }, [volume, muted]);

  // Manage Studio Synth & HTML5 Audio stream lifecycle with stall/error recovery
  useEffect(() => {
    const canPlay = audioArmed || onAirReason === 'local_preview';
    let errorTimer: number | null = null;
    let stallTimer: number | null = null;
    let skipTimer: number | null = null;

    const clearAudioTimers = () => {
      if (errorTimer !== null) {
        window.clearTimeout(errorTimer);
        errorTimer = null;
      }
      if (stallTimer !== null) {
        window.clearTimeout(stallTimer);
        stallTimer = null;
      }
      if (skipTimer !== null) {
        window.clearTimeout(skipTimer);
        skipTimer = null;
      }
    };

    if (!canPlay || !isOnAir) {
      studioSynth.stop();
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
      }
      return clearAudioTimers;
    }

    if (currentMedia.sourceType === 'studio_synth') {
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
      }
      studioSynth.start(currentMedia.sourceValue);
      return clearAudioTimers;
    }

    if (currentMedia.sourceType === 'audio_url') {
      studioSynth.stop();
      if (!htmlAudioRef.current) {
        htmlAudioRef.current = new Audio();
      }
      const audioEl = htmlAudioRef.current;
      audioEl.loop = false;
      audioEl.preload = 'auto';
      audioEl.setAttribute('playsinline', 'true');

      let cancelled = false;
      const sourceKey = currentMedia.sourceValue;
      let lastKnownAudioTime = 0;

      const reloadAndResumeAt = (resumeAt: number) => {
        try {
          audioEl.load();
          if (resumeAt > 1) {
            const onMeta = () => {
              if (cancelled) return;
              if (Number.isFinite(audioEl.duration) && resumeAt < audioEl.duration - 1) {
                try {
                  audioEl.currentTime = resumeAt;
                } catch {
                  // ignore seek error on live streams
                }
              }
              void audioEl.play().catch(() => undefined);
            };
            audioEl.addEventListener('loadedmetadata', onMeta, { once: true });
          } else {
            void audioEl.play().catch(() => undefined);
          }
        } catch {
          // ignore retry failure
        }
      };

      const scheduleStallRecovery = () => {
        if (stallTimer !== null || skipTimer !== null) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        stallTimer = window.setTimeout(() => {
          stallTimer = null;
          if (cancelled || audioEl.paused) return;
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          reloadAndResumeAt(lastKnownAudioTime || audioEl.currentTime || 0);
        }, 9000);
        skipTimer = window.setTimeout(() => {
          skipTimer = null;
          if (cancelled) return;
          if (typeof navigator !== 'undefined' && !navigator.onLine) return;
          handleMediaEndedRef.current();
        }, 24000);
      };

      const handleAudioOnline = () => {
        if (cancelled) return;
        clearAudioTimers();
        if (audioEl.src && (audioEl.paused || audioEl.readyState < 3)) {
          reloadAndResumeAt(lastKnownAudioTime || audioEl.currentTime || 0);
        }
      };
      window.addEventListener('online', handleAudioOnline);

      audioEl.onended = () => {
        clearAudioTimers();
        handleMediaEndedRef.current();
      };
      audioEl.onplaying = () => {
        clearAudioTimers();
        setAutoplayBlocked(false);
        setAudioUnlocked(true);
      };
      audioEl.onwaiting = scheduleStallRecovery;
      audioEl.onstalled = scheduleStallRecovery;
      audioEl.ontimeupdate = () => {
        clearAudioTimers();
        const cur = audioEl.currentTime || 0;
        if (cur > 0) lastKnownAudioTime = cur;
        const dur =
          Number.isFinite(audioEl.duration) && audioEl.duration > 5
            ? Math.round(audioEl.duration)
            : 0;
        reportMediaProgress(Math.floor(cur), dur);
      };
      audioEl.onerror = () => {
        clearAudioTimers();
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        errorTimer = window.setTimeout(() => {
          if (!cancelled && (typeof navigator === 'undefined' || navigator.onLine)) {
            handleMediaEndedRef.current();
          }
        }, 1600);
      };

      const startPlayback = (resolvedSrc: string) => {
        if (cancelled) return;
        if (activeAudioSourceKeyRef.current !== sourceKey || audioEl.src !== resolvedSrc) {
          activeAudioSourceKeyRef.current = sourceKey;
          audioEl.src = resolvedSrc;
          audioEl.currentTime = 0;
          lastKnownAudioTime = 0;
        }
        audioEl.volume = effectiveVolRef.current;
        void audioEl
          .play()
          .then(() => {
            if (cancelled) return;
            setAutoplayBlocked(false);
            setAudioUnlocked(true);
          })
          .catch(() => {
            if (cancelled) return;
            setAutoplayBlocked(true);
          });
      };

      if (isLocalMp3Uri(sourceKey)) {
        const mp3Id = extractLocalMp3Id(sourceKey);
        void getLocalMp3Blob(mp3Id)
          .then((blob) => {
            if (cancelled) return;
            if (!blob) {
              // Skip cleanly if this device does not have the local MP3 file stored
              errorTimer = window.setTimeout(() => {
                if (!cancelled) handleMediaEndedRef.current();
              }, 900);
              return;
            }
            if (localMp3ObjectUrlRef.current) {
              URL.revokeObjectURL(localMp3ObjectUrlRef.current);
              localMp3ObjectUrlRef.current = null;
            }
            const objUrl = URL.createObjectURL(blob);
            localMp3ObjectUrlRef.current = objUrl;
            startPlayback(objUrl);
          })
          .catch(() => {
            if (cancelled) return;
            errorTimer = window.setTimeout(() => {
              if (!cancelled) handleMediaEndedRef.current();
            }, 900);
          });
      } else {
        if (localMp3ObjectUrlRef.current) {
          URL.revokeObjectURL(localMp3ObjectUrlRef.current);
          localMp3ObjectUrlRef.current = null;
        }
        startPlayback(sourceKey);
      }

      return () => {
        cancelled = true;
        clearAudioTimers();
        window.removeEventListener('online', handleAudioOnline);
        audioEl.onwaiting = null;
        audioEl.onstalled = null;
        audioEl.onerror = null;
      };
    }

    studioSynth.stop();
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
    }
    return clearAudioTimers;
  }, [
    audioArmed,
    onAirReason,
    isOnAir,
    currentMedia.sourceType,
    currentMedia.sourceValue,
    reportMediaProgress,
  ]);

  // Retry HTML5 Audio playback after user gesture ONLY if currently paused
  useEffect(() => {
    if (!playbackRetryTick) return;
    const canPlay = audioArmed || onAirReason === 'local_preview';
    if (!canPlay || !isOnAir || currentMedia.sourceType !== 'audio_url') return;
    const audioEl = htmlAudioRef.current;
    if (!audioEl || !audioEl.paused || !audioEl.src) return;
    void audioEl
      .play()
      .then(() => {
        setAutoplayBlocked(false);
        setAudioUnlocked(true);
      })
      .catch(() => {
        setAutoplayBlocked(true);
      });
  }, [playbackRetryTick, audioArmed, onAirReason, isOnAir, currentMedia.sourceType]);

  useEffect(() => {
    return () => {
      studioSynth.dispose();
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
        htmlAudioRef.current = null;
      }
      if (localMp3ObjectUrlRef.current) {
        URL.revokeObjectURL(localMp3ObjectUrlRef.current);
        localMp3ObjectUrlRef.current = null;
      }
    };
  }, []);

  // Keep broadcast speaker PC awake while audio is armed for scheduled playback
  useEffect(() => {
    if (!audioArmed || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    type WakeLockSentinelLike = { release: () => Promise<void> };
    const wakeLockNav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    let sentinel: WakeLockSentinelLike | null = null;
    let disposed = false;

    const acquire = async () => {
      try {
        if (!disposed && document.visibilityState === 'visible') {
          sentinel = (await wakeLockNav.wakeLock?.request('screen')) ?? null;
        }
      } catch {
        // Silently ignore if browser/iframe blocks wake lock
      }
    };

    void acquire();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void sentinel?.release?.().catch(() => undefined);
    };
  }, [audioArmed]);

  // Sync live broadcast status to browser tab title & OS Media Session controls
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isOnAir) {
      document.title = `ON AIR · ${currentMedia.title} — ${stationConfig.stationName}`;
    } else {
      document.title = `${stationConfig.stationName} — ระบบเปิดเพลงอัตโนมัติตามตารางเวลา`;
    }

    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentMedia.title,
          artist: currentMedia.artist,
          album: stationConfig.stationName,
          artwork: [
            {
              src: COVER_IMAGES[currentMedia.coverKey],
              sizes: '512x512',
              type: 'image/jpeg',
            },
          ],
        });
        navigator.mediaSession.playbackState = isOnAir && audioArmed ? 'playing' : 'paused';
      } catch {
        // ignore unsupported browser mediaSession fields
      }
    }
  }, [isOnAir, audioArmed, currentMedia.title, currentMedia.artist, currentMedia.coverKey, stationConfig.stationName]);

  // Clear any legacy local-only disable flag and keep audio engine ready while Admin has system enabled
  useEffect(() => {
    try {
      window.localStorage.removeItem('tempocast_system_active_v1');
      window.localStorage.removeItem('tempocast_local_rotation_v1');
    } catch {
      // ignore storage errors
    }

    if (!systemActive) {
      studioSynth.stop();
      studioSynth.stopKeepAlive();
      setAutoplayBlocked(false);
      return;
    }

    const unlocked = studioSynth.unlock();
    if (unlocked) {
      setAudioUnlocked(true);
      studioSynth.startKeepAlive();
    }

    const handleFirstInteraction = () => {
      const wasUnlocked = studioSynth.isUnlocked();
      const nowUnlocked = studioSynth.unlock();
      if (nowUnlocked) {
        setAudioUnlocked(true);
        studioSynth.startKeepAlive();
      }
      if (!wasUnlocked || autoplayBlockedRef.current) {
        setAutoplayBlocked(false);
        setPlaybackRetryTick((n) => n + 1);
      }
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { passive: true });
    window.addEventListener('touchstart', handleFirstInteraction, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
  }, [systemActive]);

  const unlockAudioNow = useCallback(() => {
    const unlocked = studioSynth.unlock();
    if (unlocked) {
      setAudioUnlocked(true);
      studioSynth.startKeepAlive();
    }
    setAutoplayBlocked(false);
    setPlaybackRetryTick((n) => n + 1);
  }, []);

  const enableSystem = useCallback(() => {
    if (!user || !isAdmin) return;
    unlockAudioNow();
    void updateStationSettings({
      autoScheduleEnabled: true,
      manualOverride: 'auto',
    });
  }, [user, isAdmin, unlockAudioNow, updateStationSettings]);

  const disableSystem = useCallback(() => {
    if (!user || !isAdmin) return;
    setLocalPreviewTrack(null);
    setTrackElapsedSec(0);
    setAutoplayBlocked(false);
    studioSynth.stop();
    studioSynth.stopKeepAlive();
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
    }
    void updateStationSettings({
      autoScheduleEnabled: false,
      manualOverride: 'force_stop',
    });
  }, [user, isAdmin, updateStationSettings]);

  const toggleSystem = useCallback(() => {
    if (!user || !isAdmin) return;
    if (systemActive) {
      disableSystem();
    } else {
      enableSystem();
    }
  }, [user, isAdmin, systemActive, disableSystem, enableSystem]);

  const armAudio = useCallback(() => {
    unlockAudioNow();
  }, [unlockAudioNow]);

  // Sync volume from central Admin stationConfig across all devices
  useEffect(() => {
    const cloudVol = Math.max(0, Math.min(100, Math.round(stationConfig.defaultVolume ?? 75)));
    setVolumeState(cloudVol);
    if (cloudVol > 0) {
      lastNonZeroVolumeRef.current = cloudVol;
      setMuted(false);
    } else {
      setMuted(true);
    }
  }, [stationConfig.defaultVolume]);

  useEffect(() => {
    return () => {
      if (volumeSyncTimerRef.current !== null) {
        window.clearTimeout(volumeSyncTimerRef.current);
      }
    };
  }, []);

  const persistVolumeToCloud = useCallback(
    (nextVol: number) => {
      if (!user || !isAdmin) return;
      if (volumeSyncTimerRef.current !== null) {
        window.clearTimeout(volumeSyncTimerRef.current);
      }
      volumeSyncTimerRef.current = window.setTimeout(() => {
        volumeSyncTimerRef.current = null;
        void updateStationSettings({ defaultVolume: nextVol });
      }, 280);
    },
    [user, isAdmin, updateStationSettings]
  );

  const setVolume = useCallback(
    (v: number) => {
      if (!user || !isAdmin) return;
      const clamped = Math.max(0, Math.min(100, Math.round(v)));
      setVolumeState(clamped);
      if (clamped > 0) {
        lastNonZeroVolumeRef.current = clamped;
        setMuted(false);
      } else {
        setMuted(true);
      }
      persistVolumeToCloud(clamped);
    },
    [user, isAdmin, persistVolumeToCloud]
  );

  const toggleMute = useCallback(() => {
    if (!user || !isAdmin) return;
    if (muted || volume === 0) {
      const restored = lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 75;
      setVolumeState(restored);
      setMuted(false);
      void updateStationSettings({ defaultVolume: restored });
    } else {
      lastNonZeroVolumeRef.current = volume;
      setVolumeState(0);
      setMuted(true);
      void updateStationSettings({ defaultVolume: 0 });
    }
  }, [user, isAdmin, muted, volume, updateStationSettings]);

  const startLocalPreview = useCallback(
    (track?: Track) => {
      if (!user || !isAdmin) return;
      const unlocked = studioSynth.unlock();
      if (unlocked) {
        setAudioUnlocked(true);
        studioSynth.startKeepAlive();
      }
      setAutoplayBlocked(false);
      setPlaybackRetryTick((n) => n + 1);
      setTrackElapsedSec(0);
      if (track) {
        setLocalPreviewTrack(track);
      } else if (tracks.length > 0) {
        setLocalPreviewTrack(tracks[0]);
      }
    },
    [user, isAdmin, tracks]
  );

  const stopLocalPreview = useCallback(() => {
    setLocalPreviewTrack(null);
    setTrackElapsedSec(0);
  }, []);

  useEffect(() => {
    if (!isAdmin && localPreviewTrack) {
      setLocalPreviewTrack(null);
      setTrackElapsedSec(0);
    }
  }, [isAdmin, localPreviewTrack]);

  const signInAdmin = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const signedUser = result.user;
      const isBootstrap =
        signedUser.emailVerified &&
        signedUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      if (!isBootstrap) {
        const snap = await getDoc(doc(db, 'admins', signedUser.uid));
        if (!snap.exists()) {
          setAuthError(
            `บัญชี ${signedUser.email ?? ''} ยังไม่มีสิทธิ์ผู้ดูแลระบบ (Admin) กรุณาใช้บัญชีผู้ดูแลที่ได้รับอนุญาต`
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้';
      if (msg.includes('popup-closed-by-user')) return;
      if (msg.includes('popup-blocked')) {
        setAuthError('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้แล้วกดเข้าสู่ระบบอีกครั้ง');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError(
          `โดเมน ${window.location.hostname} ยังไม่ได้รับอนุญาตใน Firebase Auth กรุณาเพิ่มโดเมนนี้ใน Firebase Console > Authentication > Authorized domains`
        );
      } else {
        setAuthError('การเข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    await firebaseSignOut(auth);
    setAuthError(null);
  }, []);

  const submitSongRequest = useCallback(
    async (input: { songTitle: string; artist?: string; youtubeUrl?: string }) => {
      const rawUrl = (input.youtubeUrl ?? '').trim();
      const youtubeId = rawUrl
        ? extractYouTubeId(rawUrl).slice(0, BLUEPRINT_LIMITS.YOUTUBE_ID_MAX)
        : '';
      let songTitle = (input.songTitle ?? '').trim().slice(0, BLUEPRINT_LIMITS.SONG_TITLE_MAX);
      let artist = (input.artist ?? '').trim().slice(0, BLUEPRINT_LIMITS.SONG_ARTIST_MAX);

      if (rawUrl && !youtubeId) {
        throw new Error('ลิงก์ YouTube ไม่ถูกต้อง กรุณาตรวจสอบหรือเว้นว่างไว้ให้ Admin หาให้');
      }

      if (!songTitle && !youtubeId) {
        throw new Error('กรุณากรอกชื่อเพลงอย่างน้อย 1 ช่อง');
      }

      // Auto-fetch real song title from YouTube when a link is provided and title is blank
      if (youtubeId && (!songTitle || !artist)) {
        const meta = await fetchYouTubeMetadata(youtubeId);
        if (!songTitle && meta?.title) {
          songTitle = meta.title.slice(0, BLUEPRINT_LIMITS.SONG_TITLE_MAX);
        }
        if (!artist && meta?.author) {
          artist = meta.author.slice(0, BLUEPRINT_LIMITS.SONG_ARTIST_MAX);
        }
      }

      const id = makeDocId('req');
      const path = `songRequests/${id}`;
      try {
        await setDoc(doc(db, 'songRequests', id), {
          requesterName: 'ผู้ฟัง',
          department: '',
          songTitle,
          artist,
          youtubeId,
          message: '',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    []
  );

  const seedStarterStation = useCallback(async () => {
    if (!user || !isAdmin) return;
    try {
      const batch = writeBatch(db);
      const nowTs = serverTimestamp();

      STARTER_SCHEDULES.forEach((sched, index) => {
        const id = `starter_sched_${index + 1}`;
        batch.set(doc(db, 'schedules', id), {
          ...sched,
          createdAt: nowTs,
          updatedAt: nowTs,
          createdBy: user.uid,
        });
      });

      SYNTH_PRESETS.forEach((preset, idx) => {
        const id = `starter_track_${preset.id}`;
        batch.set(doc(db, 'tracks', id), {
          title: preset.title,
          artist: preset.artist,
          sourceType: 'studio_synth',
          sourceValue: preset.id,
          durationSec: preset.durationSec,
          coverKey: preset.coverKey,
          sortOrder: idx,
          playCount: 0,
          lastPlayedAt: null,
          createdAt: nowTs,
          updatedAt: nowTs,
          createdBy: user.uid,
        });
      });

      batch.set(doc(db, 'stationConfig', 'main'), {
        stationName: DEFAULT_STATION_CONFIG.stationName,
        autoScheduleEnabled: true,
        manualOverride: 'auto',
        activeTrackId: `starter_track_${SYNTH_PRESETS[0].id}`,
        activeRequestId: '',
        activeTrackTitle: SYNTH_PRESETS[0].title,
        activeTrackArtist: SYNTH_PRESETS[0].artist,
        activeSourceType: 'studio_synth',
        activeSourceValue: SYNTH_PRESETS[0].id,
        activeCoverKey: SYNTH_PRESETS[0].coverKey,
        defaultVolume: 75,
        announcement: DEFAULT_STATION_CONFIG.announcement,
        updatedAt: nowTs,
        updatedBy: user.uid,
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'starter_seed_batch');
    }
  }, [user, isAdmin]);

  // Auto-connect and initialize Cloud database once on first Admin login when empty
  useEffect(() => {
    if (
      !dataLoaded ||
      !user ||
      !isAdmin ||
      hasCloudConfig ||
      hasCloudSchedules ||
      hasCloudTracks ||
      autoSeededRef.current
    ) {
      return;
    }
    autoSeededRef.current = true;
    void seedStarterStation().catch(() => {
      autoSeededRef.current = false;
    });
  }, [dataLoaded, user, isAdmin, hasCloudConfig, hasCloudSchedules, hasCloudTracks, seedStarterStation]);

  const saveSchedule = useCallback(
    async (
      data: {
        title: string;
        days: number[];
        startTime: string;
        endTime: string;
        playlistMode: PlaylistMode;
        trackId: string;
        enabled: boolean;
      },
      editingId?: string
    ) => {
      if (!user || !isAdmin) return;
      const cleanTitle = data.title.trim().slice(0, BLUEPRINT_LIMITS.SCHEDULE_TITLE_MAX);
      const cleanDays = [...new Set(data.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      if (!cleanTitle || cleanDays.length === 0) {
        throw new Error('กรุณาระบุชื่อตารางเวลาและเลือกวันอย่างน้อย 1 วัน');
      }
      if (
        !BLUEPRINT_LIMITS.TIME_REGEX.test(data.startTime) ||
        !BLUEPRINT_LIMITS.TIME_REGEX.test(data.endTime) ||
        data.endTime <= data.startTime
      ) {
        throw new Error('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
      }

      const cleanTrackId =
        data.playlistMode === 'specific_track' ? data.trackId.slice(0, BLUEPRINT_LIMITS.ID_MAX) : '';

      if (editingId && !editingId.startsWith('default_sched_')) {
        const path = `schedules/${editingId}`;
        try {
          await updateDoc(doc(db, 'schedules', editingId), {
            title: cleanTitle,
            days: cleanDays,
            startTime: data.startTime,
            endTime: data.endTime,
            playlistMode: data.playlistMode,
            trackId: cleanTrackId,
            enabled: data.enabled,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const id = makeDocId('sched');
        const path = `schedules/${id}`;
        try {
          await setDoc(doc(db, 'schedules', id), {
            title: cleanTitle,
            days: cleanDays,
            startTime: data.startTime,
            endTime: data.endTime,
            playlistMode: data.playlistMode,
            trackId: cleanTrackId,
            enabled: data.enabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: user.uid,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [user, isAdmin]
  );

  const toggleScheduleEnabled = useCallback(
    async (schedule: Schedule) => {
      if (!user || !isAdmin || !hasCloudSchedules || schedule.id.startsWith('default_sched_')) {
        return;
      }
      const path = `schedules/${schedule.id}`;
      try {
        await updateDoc(doc(db, 'schedules', schedule.id), {
          enabled: !schedule.enabled,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, hasCloudSchedules]
  );

  const deleteSchedule = useCallback(
    async (scheduleId: string) => {
      if (!user || !isAdmin || !hasCloudSchedules || scheduleId.startsWith('default_sched_')) {
        return;
      }
      const path = `schedules/${scheduleId}`;
      try {
        await deleteDoc(doc(db, 'schedules', scheduleId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, hasCloudSchedules]
  );

  const addTrack = useCallback(
    async (data: {
      title: string;
      artist: string;
      sourceType: TrackSourceType;
      sourceValue: string;
      durationSec: number;
      coverKey: CoverKey;
    }) => {
      if (!user || !isAdmin) return;
      let cleanTitle = data.title.trim().slice(0, BLUEPRINT_LIMITS.TRACK_TITLE_MAX);
      let cleanArtist = data.artist.trim().slice(0, BLUEPRINT_LIMITS.TRACK_ARTIST_MAX);
      let cleanValue = data.sourceValue.trim().slice(0, BLUEPRINT_LIMITS.SOURCE_VALUE_MAX);
      if (data.sourceType === 'youtube') {
        cleanValue = extractYouTubeId(cleanValue);
        if (!cleanValue) {
          throw new Error('ลิงก์หรือรหัส YouTube ไม่ถูกต้อง');
        }
        if (!cleanTitle) {
          const meta = await fetchYouTubeMetadata(cleanValue);
          if (meta?.title) cleanTitle = meta.title.slice(0, BLUEPRINT_LIMITS.TRACK_TITLE_MAX);
          if (!cleanArtist && meta?.author) {
            cleanArtist = meta.author.slice(0, BLUEPRINT_LIMITS.TRACK_ARTIST_MAX);
          }
        }
      }
      if (!cleanValue) {
        throw new Error('กรุณาระบุแหล่งเสียงของเพลงให้ครบถ้วน');
      }

      const maxOrder = firestoreTracks.reduce(
        (acc, t, idx) => Math.max(acc, typeof t.sortOrder === 'number' ? t.sortOrder : idx),
        -1
      );
      const id = makeDocId('trk');
      const path = `tracks/${id}`;
      try {
        await setDoc(doc(db, 'tracks', id), {
          title: cleanTitle,
          artist: cleanArtist,
          sourceType: data.sourceType,
          sourceValue: cleanValue,
          durationSec: Math.max(10, Math.min(7200, Math.round(data.durationSec || 180))),
          coverKey: data.coverKey,
          sortOrder: Math.min(100000, maxOrder + 1),
          playCount: 0,
          lastPlayedAt: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: user.uid,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isAdmin, firestoreTracks]
  );

  const updateTrack = useCallback(
    async (
      trackId: string,
      data: {
        title: string;
        artist: string;
        sourceType: TrackSourceType;
        sourceValue: string;
        durationSec: number;
        coverKey: CoverKey;
      }
    ) => {
      if (!user || !isAdmin || !hasCloudTracks || trackId.startsWith('default_track_')) return;
      const cleanTitle = data.title.trim().slice(0, BLUEPRINT_LIMITS.TRACK_TITLE_MAX);
      const cleanArtist = data.artist.trim().slice(0, BLUEPRINT_LIMITS.TRACK_ARTIST_MAX);
      let cleanValue = data.sourceValue.trim().slice(0, BLUEPRINT_LIMITS.SOURCE_VALUE_MAX);
      if (data.sourceType === 'youtube') {
        cleanValue = extractYouTubeId(cleanValue);
        if (!cleanValue) {
          throw new Error('ลิงก์หรือรหัส YouTube ไม่ถูกต้อง');
        }
      }
      if (!cleanValue) {
        throw new Error('กรุณาระบุแหล่งเสียงของเพลงให้ครบถ้วน');
      }

      const path = `tracks/${trackId}`;
      try {
        await updateDoc(doc(db, 'tracks', trackId), {
          title: cleanTitle,
          artist: cleanArtist,
          sourceType: data.sourceType,
          sourceValue: cleanValue,
          durationSec: Math.max(10, Math.min(7200, Math.round(data.durationSec || 180))),
          coverKey: data.coverKey,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, hasCloudTracks]
  );

  const reorderTracks = useCallback(
    async (orderedTrackIds: string[]) => {
      if (!user || !isAdmin || !hasCloudTracks || orderedTrackIds.length === 0) return;
      const cloudIds = orderedTrackIds.filter((id) => !id.startsWith('default_track_'));
      if (cloudIds.length === 0) return;
      try {
        const batch = writeBatch(db);
        const nowTs = serverTimestamp();
        cloudIds.forEach((id, idx) => {
          batch.update(doc(db, 'tracks', id), {
            sortOrder: idx,
            updatedAt: nowTs,
          });
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'tracks/reorder_batch');
      }
    },
    [user, isAdmin, hasCloudTracks]
  );

  const promoteTrackToActiveQueue = useCallback(
    async (trackId: string) => {
      if (!user || !isAdmin || !hasCloudTracks || trackId.startsWith('default_track_')) return;
      const ids = firestoreTracks.map((t) => t.id);
      const currentIdx = ids.indexOf(trackId);
      if (currentIdx < ACTIVE_QUEUE_SIZE) return;
      ids.splice(currentIdx, 1);
      ids.splice(ACTIVE_QUEUE_SIZE - 1, 0, trackId);
      await reorderTracks(ids);
    },
    [user, isAdmin, hasCloudTracks, firestoreTracks, reorderTracks]
  );

  const demoteTrackToWaitingQueue = useCallback(
    async (trackId: string) => {
      if (
        !user ||
        !isAdmin ||
        !hasCloudTracks ||
        trackId.startsWith('default_track_') ||
        firestoreTracks.length <= ACTIVE_QUEUE_SIZE
      ) {
        return;
      }
      const ids = firestoreTracks.map((t) => t.id);
      const currentIdx = ids.indexOf(trackId);
      if (currentIdx < 0 || currentIdx >= ACTIVE_QUEUE_SIZE) return;
      ids.splice(currentIdx, 1);
      ids.push(trackId);
      await reorderTracks(ids);
    },
    [user, isAdmin, hasCloudTracks, firestoreTracks, reorderTracks]
  );

  const deleteTrack = useCallback(
    async (trackId: string) => {
      if (!user || !isAdmin || !hasCloudTracks || trackId.startsWith('default_track_')) return;
      const target = firestoreTracks.find((t) => t.id === trackId);
      if (localPreviewTrack?.id === trackId) {
        setLocalPreviewTrack(null);
      }
      const path = `tracks/${trackId}`;
      try {
        await deleteDoc(doc(db, 'tracks', trackId));
        if (target?.sourceType === 'audio_url' && isLocalMp3Uri(target.sourceValue)) {
          await deleteLocalMp3(extractLocalMp3Id(target.sourceValue));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, hasCloudTracks, firestoreTracks, localPreviewTrack]
  );

  const addRequestToStationQueue = useCallback(
    async (
      req: SongRequest,
      overrides?: {
        title?: string;
        artist?: string;
        youtubeUrl?: string;
        durationSec?: number;
        coverKey?: CoverKey;
      }
    ) => {
      if (!user || !isAdmin) return;
      const resolvedYoutube = overrides?.youtubeUrl?.trim()
        ? extractYouTubeId(overrides.youtubeUrl)
        : req.youtubeId;
      if (overrides?.youtubeUrl?.trim() && !resolvedYoutube) {
        throw new Error('ลิงก์หรือรหัส YouTube ไม่ถูกต้อง');
      }
      const resolvedTitle =
        overrides?.title !== undefined ? overrides.title.trim() : req.songTitle;
      const resolvedArtist =
        overrides?.artist !== undefined ? overrides.artist.trim() : req.artist;

      await addTrack({
        title: resolvedTitle,
        artist: resolvedArtist,
        sourceType: resolvedYoutube ? 'youtube' : 'studio_synth',
        sourceValue: resolvedYoutube || SYNTH_PRESETS[0].id,
        durationSec: overrides?.durationSec ?? 220,
        coverKey: overrides?.coverKey ?? 'afternoon',
      });
      try {
        await deleteDoc(doc(db, 'songRequests', req.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `songRequests/${req.id}`);
      }
    },
    [user, isAdmin, addTrack]
  );

  const playRequestNow = useCallback(
    async (req: SongRequest) => {
      if (!user || !isAdmin) return;
      setLocalPreviewTrack(null);
      unlockAudioNow();

      await updateRequestStatus(req.id, 'playing');

      const sourceType: ActiveSourceType = req.youtubeId ? 'youtube' : 'studio_synth';
      const sourceValue = req.youtubeId || SYNTH_PRESETS[0].id;

      await updateStationSettings({
        manualOverride: 'force_play',
        activeRequestId: req.id,
        activeTrackId: '',
        activeTrackTitle:
          req.songTitle || (req.youtubeId ? 'เพลงตามคำขอจาก YouTube' : req.message || 'เพลงตามคำขอ'),
        activeTrackArtist: req.artist || `ขอโดย ${req.requesterName}`,
        activeSourceType: sourceType,
        activeSourceValue: sourceValue,
        activeCoverKey: 'afternoon',
      });
    },
    [user, isAdmin, unlockAudioNow, updateRequestStatus, updateStationSettings]
  );

  const playTrackNow = useCallback(
    async (track: Track) => {
      if (!user || !isAdmin) return;
      setLocalPreviewTrack(null);
      unlockAudioNow();

      await updateStationSettings({
        manualOverride: 'force_play',
        activeTrackId: track.id,
        activeRequestId: '',
        activeTrackTitle: getTrackDisplayTitle(track),
        activeTrackArtist: getTrackDisplayArtist(track),
        activeSourceType: track.sourceType,
        activeSourceValue: track.sourceValue,
        activeCoverKey: track.coverKey,
      });
    },
    [user, isAdmin, unlockAudioNow, updateStationSettings]
  );

  const deleteRequest = useCallback(
    async (requestId: string) => {
      if (!user || !isAdmin) return;
      const path = `songRequests/${requestId}`;
      try {
        await deleteDoc(doc(db, 'songRequests', requestId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isAdmin]
  );

  const value: StationContextValue = {
    user,
    authReady,
    isAdmin,
    authLoading,
    authError,
    signInAdmin,
    signOutAdmin,
    stationConfig,
    schedules,
    tracks,
    activeQueue,
    waitingQueue,
    songRequests,
    dataLoaded,
    hasCloudSchedules,
    hasCloudTracks,
    now,
    activeSlot,
    nextSlot,
    todaySlots,
    isOnAir,
    onAirReason,
    systemActive,
    audioArmed,
    audioUnlocked,
    autoplayBlocked,
    playbackRetryTick,
    volume,
    muted,
    localPreviewTrack,
    currentMedia,
    trackElapsedSec,
    mediaDurationSec,
    reportMediaProgress,
    reportYouTubePreloadStatuses,
    getTrackPreloadStatus,
    armAudio,
    enableSystem,
    disableSystem,
    toggleSystem,
    unlockAudioNow,
    setAutoplayBlocked,
    setVolume,
    toggleMute,
    startLocalPreview,
    stopLocalPreview,
    handleMediaEnded,
    skipToNextInQueue,
    submitSongRequest,
    seedStarterStation,
    saveSchedule,
    toggleScheduleEnabled,
    deleteSchedule,
    addTrack,
    updateTrack,
    reorderTracks,
    promoteTrackToActiveQueue,
    demoteTrackToWaitingQueue,
    deleteTrack,
    updateRequestStatus,
    addRequestToStationQueue,
    playRequestNow,
    playTrackNow,
    deleteRequest,
    updateStationSettings,
  };

  return <StationContext.Provider value={value}>{children}</StationContext.Provider>;
};

export function useStation(): StationContextValue {
  const ctx = useContext(StationContext);
  if (!ctx) throw new Error('useStation must be used inside StationProvider');
  return ctx;
}
