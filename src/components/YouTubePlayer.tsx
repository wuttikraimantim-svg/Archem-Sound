import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PreloadStatus } from '../types';

interface YTPlayerInstance {
  destroy?: () => void;
  setVolume?: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  loadVideoById?: (options: { videoId: string; startSeconds?: number; suggestedQuality?: string }) => void;
  cueVideoById?: (options: { videoId: string; startSeconds?: number; suggestedQuality?: string }) => void;
  setPlaybackQuality?: (quality: string) => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement | string,
    options: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onPlaybackQualityChange?: (e: { data: string; target: YTPlayerInstance }) => void;
        onError?: (e: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (!ytApiPromise) {
    ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
      let settled = false;
      let pollId: number | null = null;
      let timeoutId: number | null = null;

      const cleanup = () => {
        if (pollId !== null) window.clearInterval(pollId);
        if (timeoutId !== null) window.clearTimeout(timeoutId);
      };

      const finish = (YT: YTNamespace) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(YT);
      };

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        ytApiPromise = null;
        reject(err);
      };

      const existing = document.getElementById('yt-iframe-api-script') as HTMLScriptElement | null;
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        if (window.YT?.Player) {
          finish(window.YT);
        }
      };

      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        tag.onerror = () => {
          tag.remove();
          fail(new Error('Failed to load YouTube IFrame API'));
        };
        document.head.appendChild(tag);
      }

      pollId = window.setInterval(() => {
        if (window.YT?.Player) {
          finish(window.YT);
        }
      }, 150);

      timeoutId = window.setTimeout(() => {
        if (!window.YT?.Player) {
          fail(new Error('YouTube IFrame API load timeout'));
        }
      }, 12000);
    });
  }
  return ytApiPromise;
}

/**
 * Eagerly preloads YouTube IFrame API script before the scheduled start time
 * so the 4-deck player pool starts instantaneously when broadcast begins.
 */
export function preloadYouTubeApi(): void {
  if (typeof window === 'undefined') return;
  void loadYouTubeApi().catch(() => {
    // Silent best-effort warmup
  });
}

type DeckIndex = 0 | 1 | 2 | 3;
const DECK_INDICES: DeckIndex[] = [0, 1, 2, 3];

interface YouTubePlayerProps {
  videoId: string;
  queueVideoIds?: string[];
  prewarmOnly?: boolean;
  volume: number;
  muted: boolean;
  onEnded: () => void;
  retryTrigger?: number;
  onAutoplayBlocked?: (blocked: boolean) => void;
  onProgress?: (elapsedSec: number, durationSec: number) => void;
  onPreloadStatusChange?: (statusByVideoId: Record<string, PreloadStatus>) => void;
  className?: string;
}

/**
 * 4-Deck YouTube Broadcast Preload Pool.
 * Keeps up to 4 persistent YouTube iframes alive — one per song in the Active Queue.
 * As soon as the Admin puts songs into the 4-song Active Queue, every inactive deck
 * silently pre-cues and pre-buffers its assigned song at 0:00 so live playback starts
 * on cue and swaps instantaneously between tracks with zero buffering delay.
 */
export const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  videoId,
  queueVideoIds = [],
  prewarmOnly = false,
  volume,
  muted,
  onEnded,
  retryTrigger = 0,
  onAutoplayBlocked,
  onProgress,
  onPreloadStatusChange,
  className = 'w-full h-full',
}) => {
  const deckContainerRefs = [
    useRef<HTMLDivElement | null>(null),
    useRef<HTMLDivElement | null>(null),
    useRef<HTMLDivElement | null>(null),
    useRef<HTMLDivElement | null>(null),
  ];
  const playersRef = useRef<Array<YTPlayerInstance | null>>([null, null, null, null]);
  const deckReadyRef = useRef<boolean[]>([false, false, false, false]);
  const deckVideoIdRef = useRef<string[]>(['', '', '', '']);
  const deckPrewarmedRef = useRef<boolean[]>([false, false, false, false]);
  const deckPrewarmingRef = useRef<boolean[]>([false, false, false, false]);
  const deckWarmTimersRef = useRef<Array<number | null>>([null, null, null, null]);

  const statusMapRef = useRef<Record<string, PreloadStatus>>({});
  const failedVideoIdsRef = useRef<Set<string>>(new Set());

  const activeDeckRef = useRef<DeckIndex>(0);
  const [activeDeck, setActiveDeck] = useState<DeckIndex>(0);
  const [showBufferingHint, setShowBufferingHint] = useState(false);

  const ytRef = useRef<YTNamespace | null>(null);
  const apiReadyRef = useRef(false);
  const apiRetryCountRef = useRef(0);
  const [apiRetryTick, setApiRetryTick] = useState(0);

  const currentVideoIdRef = useRef(videoId);
  currentVideoIdRef.current = videoId;
  const prewarmOnlyRef = useRef(prewarmOnly);
  prewarmOnlyRef.current = prewarmOnly;

  // Deduplicated target list (up to 4 unique YouTube videos: current + active queue)
  const queueKey = queueVideoIds.join(',');
  const targetPoolIdsRef = useRef<string[]>([]);
  {
    const unique: string[] = [];
    if (videoId && !unique.includes(videoId)) unique.push(videoId);
    for (const id of queueVideoIds) {
      if (id && !unique.includes(id) && unique.length < 4) unique.push(id);
    }
    targetPoolIdsRef.current = unique;
  }

  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onPreloadStatusChangeRef = useRef(onPreloadStatusChange);
  onPreloadStatusChangeRef.current = onPreloadStatusChange;

  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const hasPlayedActiveRef = useRef(false);
  const trackLoadedAtRef = useRef<number>(Date.now());
  const lastProgressAtRef = useRef<number>(Date.now());
  const lastKnownTimeRef = useRef<number>(0);
  const bufferingSinceRef = useRef<number | null>(null);
  const nudgeStageRef = useRef<number>(0);
  const userPausedRef = useRef(false);
  const errorTimerRef = useRef<number | null>(null);
  const apiRetryTimerRef = useRef<number | null>(null);
  const endedFiredForRef = useRef<string | null>(null);

  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const setVideoStatus = (vid: string, status: PreloadStatus) => {
    if (!vid) return;
    if (statusMapRef.current[vid] === status) return;
    statusMapRef.current = { ...statusMapRef.current, [vid]: status };
    onPreloadStatusChangeRef.current?.({ ...statusMapRef.current });
  };

  const clearErrorTimer = () => {
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
  };

  const clearDeckWarmTimer = (deckIdx: DeckIndex) => {
    const t = deckWarmTimersRef.current[deckIdx];
    if (t !== null) {
      window.clearTimeout(t);
      deckWarmTimersRef.current[deckIdx] = null;
    }
  };

  const applyActiveVolume = (player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      if (prewarmOnlyRef.current) {
        player.mute?.();
        player.setVolume?.(0);
        return;
      }
      player.setVolume?.(volumeRef.current);
      if (mutedRef.current) {
        player.mute?.();
      } else {
        player.unMute?.();
      }
    } catch {
      // ignore if still initializing
    }
  };

  const silenceDeck = (player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      player.mute?.();
      player.setVolume?.(0);
    } catch {
      // ignore
    }
  };

  const resetActiveHealth = () => {
    hasPlayedActiveRef.current = false;
    userPausedRef.current = false;
    trackLoadedAtRef.current = Date.now();
    lastProgressAtRef.current = Date.now();
    lastKnownTimeRef.current = 0;
    bufferingSinceRef.current = null;
    nudgeStageRef.current = 0;
    endedFiredForRef.current = null;
    setShowBufferingHint(false);
    clearErrorTimer();
  };

  const fireEndedOnce = () => {
    if (prewarmOnlyRef.current) return;
    const key = `${currentVideoIdRef.current}_${trackLoadedAtRef.current}`;
    if (endedFiredForRef.current === key) return;
    endedFiredForRef.current = key;
    clearErrorTimer();
    setShowBufferingHint(false);
    onEndedRef.current();
  };

  const findDeckForVideo = (vid: string): DeckIndex | -1 => {
    if (!vid) return -1;
    for (const idx of DECK_INDICES) {
      if (deckVideoIdRef.current[idx] === vid) return idx;
    }
    return -1;
  };

  const prewarmDeck = (deckIdx: DeckIndex, targetId: string, delayMs = 0) => {
    if (!targetId) return;
    if (failedVideoIdsRef.current.has(targetId)) {
      setVideoStatus(targetId, 'error');
      return;
    }

    const alreadyAssigned = deckVideoIdRef.current[deckIdx] === targetId;
    if (
      alreadyAssigned &&
      (deckPrewarmedRef.current[deckIdx] || deckPrewarmingRef.current[deckIdx])
    ) {
      return;
    }

    clearDeckWarmTimer(deckIdx);
    deckVideoIdRef.current[deckIdx] = targetId;
    deckPrewarmedRef.current[deckIdx] = false;
    deckPrewarmingRef.current[deckIdx] = true;
    setVideoStatus(targetId, 'loading');

    const runWarm = () => {
      const player = playersRef.current[deckIdx];
      if (!deckReadyRef.current[deckIdx] || !player) return;
      if (deckVideoIdRef.current[deckIdx] !== targetId) return;
      if (deckIdx === activeDeckRef.current && !prewarmOnlyRef.current) return;

      try {
        silenceDeck(player);
        player.cueVideoById?.({
          videoId: targetId,
          startSeconds: 0,
          suggestedQuality: 'tiny',
        });

        // Perform a silent muted pre-buffer pass so CDN chunks are hot before air time
        deckWarmTimersRef.current[deckIdx] = window.setTimeout(() => {
          deckWarmTimersRef.current[deckIdx] = null;
          if (deckVideoIdRef.current[deckIdx] !== targetId) return;
          if (deckIdx === activeDeckRef.current && !prewarmOnlyRef.current) return;
          const p = playersRef.current[deckIdx];
          if (!p || !deckPrewarmingRef.current[deckIdx]) return;
          try {
            silenceDeck(p);
            p.playVideo?.();
          } catch {
            // Even if muted auto-play is blocked, cueVideoById keeps metadata warm
            deckPrewarmingRef.current[deckIdx] = false;
          }
        }, 420);
      } catch {
        deckPrewarmingRef.current[deckIdx] = false;
      }
    };

    if (delayMs > 0) {
      deckWarmTimersRef.current[deckIdx] = window.setTimeout(() => {
        deckWarmTimersRef.current[deckIdx] = null;
        runWarm();
      }, delayMs);
    } else {
      runWarm();
    }
  };

  const loadActiveDeck = (deckIdx: DeckIndex, targetId: string) => {
    const player = playersRef.current[deckIdx];
    if (!deckReadyRef.current[deckIdx] || !player || !targetId) return;

    if (failedVideoIdsRef.current.has(targetId)) {
      setVideoStatus(targetId, 'error');
      errorTimerRef.current = window.setTimeout(fireEndedOnce, 250);
      return;
    }

    clearDeckWarmTimer(deckIdx);
    deckVideoIdRef.current[deckIdx] = targetId;
    deckPrewarmingRef.current[deckIdx] = false;

    if (prewarmOnlyRef.current) {
      prewarmDeck(deckIdx, targetId, 0);
      return;
    }

    setVideoStatus(targetId, 'loading');
    try {
      applyActiveVolume(player);
      player.setPlaybackQuality?.('tiny');
      player.loadVideoById?.({
        videoId: targetId,
        startSeconds: 0,
        suggestedQuality: 'tiny',
      });
      player.playVideo?.();
    } catch {
      // ignore transient API race
    }
  };

  // Assign every song in the 4-song Active Queue to its own persistent standby deck & preload immediately
  const syncPoolAssignments = () => {
    if (!apiReadyRef.current) return;
    const desiredIds = targetPoolIdsRef.current;
    const desiredSet = new Set(desiredIds);
    const activeIdx = activeDeckRef.current;

    let staggerStep = 0;

    for (const vid of desiredIds) {
      // Already assigned to one of the 4 decks
      const existingIdx = findDeckForVideo(vid);
      if (existingIdx !== -1) {
        if (
          deckReadyRef.current[existingIdx] &&
          (existingIdx !== activeIdx || prewarmOnlyRef.current) &&
          !deckPrewarmedRef.current[existingIdx] &&
          !deckPrewarmingRef.current[existingIdx] &&
          !failedVideoIdsRef.current.has(vid)
        ) {
          prewarmDeck(existingIdx, vid, staggerStep * 750);
          staggerStep += 1;
        }
        continue;
      }

      // Find an unused inactive deck slot (empty first, then one holding a song no longer in the queue)
      let targetSlot: DeckIndex | -1 = -1;
      for (const idx of DECK_INDICES) {
        if (idx === activeIdx && !prewarmOnlyRef.current) continue;
        if (!deckVideoIdRef.current[idx]) {
          targetSlot = idx;
          break;
        }
      }
      if (targetSlot === -1) {
        for (const idx of DECK_INDICES) {
          if (idx === activeIdx && !prewarmOnlyRef.current) continue;
          if (!desiredSet.has(deckVideoIdRef.current[idx])) {
            targetSlot = idx;
            break;
          }
        }
      }

      if (targetSlot !== -1) {
        deckVideoIdRef.current[targetSlot] = vid;
        deckPrewarmedRef.current[targetSlot] = false;
        deckPrewarmingRef.current[targetSlot] = false;
        if (deckReadyRef.current[targetSlot]) {
          prewarmDeck(targetSlot, vid, staggerStep * 750);
          staggerStep += 1;
        } else {
          setVideoStatus(vid, 'loading');
        }
      }
    }
  };

  // Mount all 4 persistent decks once so the entire Active Queue stays pre-buffered in memory
  useEffect(() => {
    let cancelled = false;
    apiReadyRef.current = false;

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        ytRef.current = YT;
        apiReadyRef.current = true;
        apiRetryCountRef.current = 0;

        const initialIds = targetPoolIdsRef.current;

        DECK_INDICES.forEach((deckIdx) => {
          const container = deckContainerRefs[deckIdx].current;
          if (!container) return;

          container.innerHTML = '';
          const mountNode = document.createElement('div');
          mountNode.id = `yt-pool-deck-${deckIdx}-${uniqueId}`;
          mountNode.style.width = '100%';
          mountNode.style.height = '100%';
          container.appendChild(mountNode);

          const initialId = initialIds[deckIdx] ?? '';
          deckVideoIdRef.current[deckIdx] = initialId;
          if (initialId) {
            setVideoStatus(initialId, 'loading');
          }

          const shouldAutoplayNow = deckIdx === activeDeckRef.current && !prewarmOnlyRef.current && Boolean(initialId);

          const player = new YT.Player(mountNode, {
            videoId: initialId || undefined,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: shouldAutoplayNow ? 1 : 0,
              controls: 1,
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              enablejsapi: 1,
              iv_load_policy: 3,
              origin: window.location.origin,
              widget_referrer: window.location.href,
            },
            events: {
              onReady: (event) => {
                if (cancelled) return;
                deckReadyRef.current[deckIdx] = true;
                const assignedId = deckVideoIdRef.current[deckIdx];

                if (deckIdx === activeDeckRef.current && !prewarmOnlyRef.current) {
                  if (currentVideoIdRef.current) {
                    loadActiveDeck(deckIdx, currentVideoIdRef.current);
                  }
                } else {
                  silenceDeck(event.target);
                  if (assignedId) {
                    // Stagger standby pre-buffers gently so all 4 songs load cleanly without Wi-Fi spikes
                    prewarmDeck(deckIdx, assignedId, deckIdx * 800);
                  }
                }
              },
              onStateChange: (event) => {
                if (cancelled) return;
                const states = ytRef.current?.PlayerState;
                const playingCode = states?.PLAYING ?? 1;
                const endedCode = states?.ENDED ?? 0;
                const pausedCode = states?.PAUSED ?? 2;
                const bufferingCode = states?.BUFFERING ?? 3;
                const cuedCode = states?.CUED ?? 5;
                const isThisActive = deckIdx === activeDeckRef.current;
                const deckVid = deckVideoIdRef.current[deckIdx];

                // Standby decks (or active deck while waiting in prewarmOnly): lock silent buffer at 0:00
                if (!isThisActive || prewarmOnlyRef.current) {
                  if (event.data === cuedCode && deckVid && !deckPrewarmedRef.current[deckIdx]) {
                    setVideoStatus(deckVid, 'loading');
                  }
                  if (event.data === playingCode && deckPrewarmingRef.current[deckIdx]) {
                    deckPrewarmingRef.current[deckIdx] = false;
                    deckPrewarmedRef.current[deckIdx] = true;
                    try {
                      silenceDeck(event.target);
                      event.target.pauseVideo?.();
                      event.target.seekTo?.(0, true);
                    } catch {
                      // ignore
                    }
                    if (deckVid) setVideoStatus(deckVid, 'ready');
                  }
                  return;
                }

                // Active deck live playback lifecycle
                if (event.data === playingCode) {
                  clearErrorTimer();
                  hasPlayedActiveRef.current = true;
                  userPausedRef.current = false;
                  nudgeStageRef.current = 0;
                  bufferingSinceRef.current = null;
                  lastProgressAtRef.current = Date.now();
                  deckPrewarmedRef.current[deckIdx] = true;
                  setShowBufferingHint(false);
                  onAutoplayBlockedRef.current?.(false);
                  if (deckVid) setVideoStatus(deckVid, 'ready');
                  applyActiveVolume(event.target);
                  try {
                    event.target.setPlaybackQuality?.('tiny');
                  } catch {
                    // ignore
                  }
                } else if (event.data === bufferingCode) {
                  userPausedRef.current = false;
                  if (bufferingSinceRef.current === null) {
                    bufferingSinceRef.current = Date.now();
                  }
                  clearErrorTimer();
                } else if (event.data === pausedCode) {
                  // Non-stop automated broadcast: do not permanently freeze on unexpected OS/network pauses
                  if (hasPlayedActiveRef.current) {
                    bufferingSinceRef.current = null;
                    setShowBufferingHint(false);
                  }
                } else if (event.data === endedCode) {
                  fireEndedOnce();
                }
              },
              onPlaybackQualityChange: (event) => {
                if (cancelled) return;
                if (event.data !== 'tiny') {
                  try {
                    event.target.setPlaybackQuality?.('tiny');
                  } catch {
                    // ignore
                  }
                }
              },
              onError: (event) => {
                if (cancelled) return;
                const badId = deckVideoIdRef.current[deckIdx];
                const isOfflineNow = typeof navigator !== 'undefined' && !navigator.onLine;
                const isPermanentCode =
                  event.data === 2 ||
                  event.data === 100 ||
                  event.data === 101 ||
                  event.data === 150;

                clearDeckWarmTimer(deckIdx);
                deckPrewarmingRef.current[deckIdx] = false;
                deckPrewarmedRef.current[deckIdx] = false;

                if (isOfflineNow) {
                  if (badId) setVideoStatus(badId, 'loading');
                  return;
                }

                if (badId && isPermanentCode) {
                  failedVideoIdsRef.current.add(badId);
                  setVideoStatus(badId, 'error');
                } else if (badId) {
                  setVideoStatus(badId, 'loading');
                }

                if (deckIdx === activeDeckRef.current && !prewarmOnlyRef.current) {
                  clearErrorTimer();
                  if (!isPermanentCode && nudgeStageRef.current < 2) {
                    // Transient player error: retry once cleanly before skipping
                    nudgeStageRef.current += 1;
                    errorTimerRef.current = window.setTimeout(() => {
                      if (cancelled || !badId) return;
                      loadActiveDeck(deckIdx, badId);
                    }, 1500);
                  } else {
                    errorTimerRef.current = window.setTimeout(() => {
                      if (!cancelled) fireEndedOnce();
                    }, 1000);
                  }
                }
              },
            },
          });

          playersRef.current[deckIdx] = player;
        });
      })
      .catch(() => {
        if (cancelled) return;
        if (apiRetryCountRef.current < 3) {
          apiRetryCountRef.current += 1;
          apiRetryTimerRef.current = window.setTimeout(() => {
            if (!cancelled) setApiRetryTick((n) => n + 1);
          }, 2000 * apiRetryCountRef.current);
        } else if (!prewarmOnlyRef.current) {
          onEndedRef.current();
        }
      });

    return () => {
      cancelled = true;
      apiReadyRef.current = false;
      deckReadyRef.current = [false, false, false, false];
      clearErrorTimer();
      DECK_INDICES.forEach((idx) => clearDeckWarmTimer(idx));
      if (apiRetryTimerRef.current !== null) {
        window.clearTimeout(apiRetryTimerRef.current);
        apiRetryTimerRef.current = null;
      }
      onAutoplayBlockedRef.current?.(false);
      DECK_INDICES.forEach((deckIdx) => {
        try {
          playersRef.current[deckIdx]?.destroy?.();
        } catch {
          // ignore
        }
        playersRef.current[deckIdx] = null;
      });
    };
  }, [uniqueId, apiRetryTick]);

  // Swap instantaneously to whichever deck slot already holds the active song
  useEffect(() => {
    if (!apiReadyRef.current || !videoId) return;

    const currentActive = activeDeckRef.current;

    if (prewarmOnly) {
      DECK_INDICES.forEach((idx) => {
        silenceDeck(playersRef.current[idx]);
        if (deckReadyRef.current[idx]) {
          try {
            playersRef.current[idx]?.pauseVideo?.();
          } catch {
            // ignore
          }
        }
      });
      setShowBufferingHint(false);
      syncPoolAssignments();
      return;
    }

    resetActiveHealth();
    onAutoplayBlockedRef.current?.(false);

    const existingDeck = findDeckForVideo(videoId);

    if (
      existingDeck !== -1 &&
      deckReadyRef.current[existingDeck] &&
      !failedVideoIdsRef.current.has(videoId)
    ) {
      clearDeckWarmTimer(existingDeck);
      deckPrewarmingRef.current[existingDeck] = false;

      if (existingDeck !== currentActive) {
        const oldPlayer = playersRef.current[currentActive];
        silenceDeck(oldPlayer);
        try {
          oldPlayer?.pauseVideo?.();
          oldPlayer?.seekTo?.(0, true);
        } catch {
          // ignore
        }
        activeDeckRef.current = existingDeck;
        setActiveDeck(existingDeck);
      }

      const targetPlayer = playersRef.current[existingDeck];
      if (targetPlayer) {
        try {
          applyActiveVolume(targetPlayer);
          targetPlayer.setPlaybackQuality?.('tiny');
          if (deckPrewarmedRef.current[existingDeck]) {
            targetPlayer.seekTo?.(0, true);
            targetPlayer.playVideo?.();
          } else {
            targetPlayer.loadVideoById?.({
              videoId,
              startSeconds: 0,
              suggestedQuality: 'tiny',
            });
            targetPlayer.playVideo?.();
          }
        } catch {
          loadActiveDeck(existingDeck, videoId);
        }
      }
      syncPoolAssignments();
      return;
    }

    loadActiveDeck(currentActive, videoId);
    syncPoolAssignments();
  }, [videoId, prewarmOnly]);

  // Whenever Admin adds/changes/reorders the 4-song Active Queue, immediately pre-buffer all 4 songs
  useEffect(() => {
    if (!apiReadyRef.current) return;
    syncPoolAssignments();
  }, [queueKey, videoId, prewarmOnly]);

  // Progress reporter + anti-freeze stall watchdog on the active deck
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (prewarmOnlyRef.current) {
        setShowBufferingHint(false);
        return;
      }

      const activeIdx = activeDeckRef.current;
      const player = playersRef.current[activeIdx];
      if (!deckReadyRef.current[activeIdx] || !player) return;

      const states = ytRef.current?.PlayerState;
      const endedCode = states?.ENDED ?? 0;
      const playingCode = states?.PLAYING ?? 1;
      const pausedCode = states?.PAUSED ?? 2;
      const bufferingCode = states?.BUFFERING ?? 3;
      const unstartedCode = states?.UNSTARTED ?? -1;
      const cuedCode = states?.CUED ?? 5;

      let state = unstartedCode;
      let currentTime = 0;
      let duration = 0;

      try {
        state = player.getPlayerState?.() ?? unstartedCode;
        currentTime = player.getCurrentTime?.() ?? 0;
        duration = player.getDuration?.() ?? 0;
      } catch {
        return;
      }

      if (state === endedCode) {
        fireEndedOnce();
        return;
      }

      if (state === playingCode) {
        hasPlayedActiveRef.current = true;
        onAutoplayBlockedRef.current?.(false);
        bufferingSinceRef.current = null;
        setShowBufferingHint(false);

        if (currentTime > lastKnownTimeRef.current + 0.15) {
          lastKnownTimeRef.current = currentTime;
          lastProgressAtRef.current = Date.now();
          nudgeStageRef.current = 0;
        }
        if (onProgressRef.current) {
          onProgressRef.current(
            Math.max(0, Math.floor(currentTime)),
            duration > 5 ? Math.round(duration) : 0
          );
        }
        if (duration > 10 && currentTime >= duration - 0.55) {
          fireEndedOnce();
          return;
        }
      }

      if (state === pausedCode && userPausedRef.current) {
        lastProgressAtRef.current = Date.now();
        bufferingSinceRef.current = null;
        setShowBufferingHint(false);
        return;
      }

      const now = Date.now();
      const sinceLoadMs = now - trackLoadedAtRef.current;
      const stalledMs = now - lastProgressAtRef.current;
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

      if (!isOnline) {
        // Hold current song instead of skipping through the queue during a brief Wi-Fi drop
        lastProgressAtRef.current = now;
        if (bufferingSinceRef.current === null) bufferingSinceRef.current = now;
        setShowBufferingHint(true);
        return;
      }

      if (state === bufferingCode) {
        if (bufferingSinceRef.current === null) bufferingSinceRef.current = now;
        if (now - bufferingSinceRef.current > 1800) {
          setShowBufferingHint(true);
        }
      }

      if (
        !hasPlayedActiveRef.current &&
        sinceLoadMs > 4500 &&
        (state === unstartedCode || state === cuedCode || state === pausedCode)
      ) {
        onAutoplayBlockedRef.current?.(true);
      }

      if (
        state === bufferingCode ||
        (hasPlayedActiveRef.current && state === pausedCode && stalledMs > 3000) ||
        (!userPausedRef.current && stalledMs > 7000)
      ) {
        if (stalledMs > 3000 && nudgeStageRef.current === 0) {
          nudgeStageRef.current = 1;
          try {
            applyActiveVolume(player);
            player.setPlaybackQuality?.('tiny');
            player.playVideo?.();
          } catch {
            // ignore
          }
        } else if (stalledMs > 13000 && nudgeStageRef.current === 1) {
          nudgeStageRef.current = 2;
          try {
            const resumeAt = lastKnownTimeRef.current > 1 ? lastKnownTimeRef.current : 0;
            if (resumeAt > 0 && player.seekTo) {
              player.seekTo(resumeAt, true);
            } else {
              player.loadVideoById?.({
                videoId: currentVideoIdRef.current,
                startSeconds: resumeAt,
                suggestedQuality: 'tiny',
              });
            }
            player.playVideo?.();
          } catch {
            // ignore
          }
        } else if (stalledMs > 24000) {
          fireEndedOnce();
        }
      }
    }, 1000);

    const handleReconnectOrFocus = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (document.visibilityState === 'hidden') return;
      failedVideoIdsRef.current.clear();
      nudgeStageRef.current = 0;
      lastProgressAtRef.current = Date.now();
      bufferingSinceRef.current = null;

      if (!prewarmOnlyRef.current && currentVideoIdRef.current) {
        const activeIdx = activeDeckRef.current;
        const player = playersRef.current[activeIdx];
        if (deckReadyRef.current[activeIdx] && player) {
          try {
            const states = ytRef.current?.PlayerState;
            const st = player.getPlayerState?.();
            if (st !== (states?.PLAYING ?? 1)) {
              applyActiveVolume(player);
              player.setPlaybackQuality?.('tiny');
              if (lastKnownTimeRef.current > 1 && player.seekTo) {
                player.seekTo(lastKnownTimeRef.current, true);
              }
              player.playVideo?.();
            }
          } catch {
            // ignore
          }
        } else if (!apiReadyRef.current) {
          setApiRetryTick((n) => n + 1);
        }
      }
      syncPoolAssignments();
    };

    window.addEventListener('online', handleReconnectOrFocus);
    document.addEventListener('visibilitychange', handleReconnectOrFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', handleReconnectOrFocus);
      document.removeEventListener('visibilitychange', handleReconnectOrFocus);
    };
  }, []);

  // Volume / mute updates only affect active deck and never interrupt playback
  useEffect(() => {
    if (prewarmOnly) return;
    applyActiveVolume(playersRef.current[activeDeckRef.current]);
  }, [volume, muted, prewarmOnly]);

  // Smart retry trigger after user gesture — never disrupts active playback or buffering
  useEffect(() => {
    if (!retryTrigger || prewarmOnlyRef.current) return;
    const activeIdx = activeDeckRef.current;
    const player = playersRef.current[activeIdx];
    if (!deckReadyRef.current[activeIdx] || !player) return;
    try {
      const states = ytRef.current?.PlayerState;
      const state = player.getPlayerState?.();
      if (state === (states?.PLAYING ?? 1) || state === (states?.BUFFERING ?? 3)) {
        return;
      }
      applyActiveVolume(player);
      userPausedRef.current = false;
      player.playVideo?.();
    } catch {
      // ignore
    }
  }, [retryTrigger]);

  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      {DECK_INDICES.map((deckIdx) => (
        <div
          key={deckIdx}
          ref={deckContainerRefs[deckIdx]}
          className={`absolute inset-0 w-full h-full transition-opacity duration-150 ${
            activeDeck === deckIdx
              ? 'opacity-100 z-10 pointer-events-auto'
              : 'opacity-0 z-0 pointer-events-none'
          }`}
        />
      ))}
      {showBufferingHint && !prewarmOnly && (
        <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-950/85 border border-zinc-700 text-[11px] text-zinc-200 pointer-events-none">
          <Loader2 className="w-3 h-3 animate-spin text-rose-400" />
          <span>กำลังบัฟเฟอร์...</span>
        </div>
      )}
    </div>
  );
};
