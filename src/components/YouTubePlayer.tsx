import React, { useEffect, useId, useRef } from 'react';

interface YTPlayerInstance {
  destroy?: () => void;
  setVolume?: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  getCurrentTime?: () => number;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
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
    ytApiPromise = new Promise<YTNamespace>((resolve) => {
      const existing = document.getElementById('yt-iframe-api-script');
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        if (window.YT?.Player) {
          resolve(window.YT);
        }
      };

      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }

      const poll = window.setInterval(() => {
        if (window.YT?.Player) {
          window.clearInterval(poll);
          resolve(window.YT);
        }
      }, 150);
    });
  }
  return ytApiPromise;
}

interface YouTubePlayerProps {
  videoId: string;
  volume: number;
  muted: boolean;
  onEnded: () => void;
  retryTrigger?: number;
  onAutoplayBlocked?: (blocked: boolean) => void;
  className?: string;
}

export const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  videoId,
  volume,
  muted,
  onEnded,
  retryTrigger = 0,
  onAutoplayBlocked,
  className = 'w-full h-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  onAutoplayBlockedRef.current = onAutoplayBlocked;

  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const uniqueId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  useEffect(() => {
    let cancelled = false;
    let errorTimer: number | null = null;
    let autoplayCheckTimer: number | null = null;
    let hasPlayed = false;

    void loadYouTubeApi().then((YT) => {
      if (cancelled || !containerRef.current) return;

      containerRef.current.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.id = `yt-player-${uniqueId}`;
      mountNode.style.width = '100%';
      mountNode.style.height = '100%';
      containerRef.current.appendChild(mountNode);

      const player = new YT.Player(mountNode, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            const target = event.target;
            target.setVolume?.(volumeRef.current);
            if (mutedRef.current) {
              target.mute?.();
            } else {
              target.unMute?.();
            }
            target.playVideo?.();

            autoplayCheckTimer = window.setTimeout(() => {
              if (!cancelled && !hasPlayed) {
                onAutoplayBlockedRef.current?.(true);
              }
            }, 1800);
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const playingCode = YT.PlayerState?.PLAYING ?? 1;
            const endedCode = YT.PlayerState?.ENDED ?? 0;
            if (event.data === playingCode) {
              hasPlayed = true;
              onAutoplayBlockedRef.current?.(false);
            } else if (event.data === endedCode) {
              onEndedRef.current();
            }
          },
          onError: () => {
            if (cancelled) return;
            errorTimer = window.setTimeout(() => {
              if (!cancelled) onEndedRef.current();
            }, 2200);
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      cancelled = true;
      if (errorTimer !== null) window.clearTimeout(errorTimer);
      if (autoplayCheckTimer !== null) window.clearTimeout(autoplayCheckTimer);
      onAutoplayBlockedRef.current?.(false);
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore teardown error
      }
      playerRef.current = null;
    };
  }, [videoId, uniqueId]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.setVolume?.(volume);
      if (muted) {
        player.mute?.();
      } else {
        player.unMute?.();
      }
    } catch {
      // player not ready yet
    }
  }, [volume, muted]);

  useEffect(() => {
    if (!retryTrigger) return;
    const player = playerRef.current;
    if (!player) return;
    try {
      player.setVolume?.(volumeRef.current);
      if (mutedRef.current) {
        player.mute?.();
      } else {
        player.unMute?.();
      }
      player.playVideo?.();
    } catch {
      // player not ready yet
    }
  }, [retryTrigger]);

  return <div ref={containerRef} className={className} />;
};
