import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Square, Volume2, VolumeX } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { COVER_IMAGES, NavTab } from '../types';
import { YouTubePlayer } from './YouTubePlayer';

interface MiniPreviewPlayerProps {
  activeTab: NavTab;
}

/**
 * Single persistent media dock mounted at the app root.
 * Keeps the exact same YouTube iframe DOM node alive across tab switches
 * (live / library / admin) and scrolling so audio never interrupts or restarts.
 */
export const MiniPreviewPlayer: React.FC<MiniPreviewPlayerProps> = ({ activeTab }) => {
  const {
    isOnAir,
    isAdmin,
    systemActive,
    onAirReason,
    currentMedia,
    playbackRetryTick,
    setAutoplayBlocked,
    volume,
    muted,
    toggleMute,
    stopLocalPreview,
    handleMediaEnded,
  } = useStation();

  const dockRef = useRef<HTMLDivElement | null>(null);
  const [isDockedInSlot, setIsDockedInSlot] = useState(activeTab === 'live');

  const canPlay = isOnAir && (systemActive || onAirReason === 'local_preview');
  const isYouTube = canPlay && currentMedia.sourceType === 'youtube' && Boolean(currentMedia.sourceValue);

  const syncDockGeometry = useCallback(() => {
    const el = dockRef.current;
    if (!el) return;

    if (!isYouTube) {
      el.style.top = '';
      el.style.left = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.width = '';
      el.style.height = '';
      el.style.zIndex = '';
      el.style.borderRadius = '';
      setIsDockedInSlot((prev) => (prev ? false : prev));
      return;
    }

    const slot = activeTab === 'live' ? document.getElementById('live-youtube-slot') : null;
    if (slot) {
      const rect = slot.getBoundingClientRect();
      const visible =
        rect.width > 40 &&
        rect.height > 40 &&
        rect.bottom > 76 &&
        rect.top < window.innerHeight - 16;

      if (visible) {
        el.style.top = `${Math.round(rect.top)}px`;
        el.style.left = `${Math.round(rect.left)}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.width = `${Math.round(rect.width)}px`;
        el.style.height = `${Math.round(rect.height)}px`;
        el.style.zIndex = '20';
        el.style.borderRadius = '12px';
        setIsDockedInSlot((prev) => (prev ? prev : true));
        return;
      }
    }

    // Floating corner mini-player (other tabs or scrolled past artwork slot)
    const cardWidth = Math.min(330, Math.max(240, window.innerWidth - 32));
    el.style.top = 'auto';
    el.style.left = 'auto';
    el.style.right = '16px';
    el.style.bottom = '16px';
    el.style.width = `${cardWidth}px`;
    el.style.height = 'auto';
    el.style.zIndex = '40';
    el.style.borderRadius = '12px';
    setIsDockedInSlot((prev) => (prev ? false : prev));
  }, [activeTab, isYouTube]);

  useLayoutEffect(() => {
    syncDockGeometry();
  }, [syncDockGeometry, isYouTube, activeTab]);

  useEffect(() => {
    if (!isYouTube) return;

    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncDockGeometry();
      });
    };

    syncDockGeometry();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleSync) : null;
    const slot = activeTab === 'live' ? document.getElementById('live-youtube-slot') : null;
    if (observer && slot) {
      observer.observe(slot);
    }

    // Run one extra frame right after tab switch so newly mounted #live-youtube-slot settles
    const postMountTimer = window.setTimeout(syncDockGeometry, 40);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(postMountTimer);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      observer?.disconnect();
    };
  }, [activeTab, isYouTube, syncDockGeometry]);

  if (!canPlay) return null;

  // Non-YouTube audio (Studio Synth / Audio URL) only needs the floating card on non-live tabs
  if (!isYouTube && activeTab === 'live') return null;

  const showFooterBar = !isYouTube || !isDockedInSlot;

  return (
    <div
      ref={dockRef}
      className={`fixed bg-zinc-950 text-zinc-100 rounded-xl border overflow-hidden flex flex-col ${
        isDockedInSlot && isYouTube
          ? 'border-zinc-700 shadow-none'
          : 'bottom-4 right-4 z-40 w-[330px] max-w-[calc(100vw-2rem)] border-zinc-700 shadow-2xl'
      }`}
    >
      {isYouTube && (
        <div
          className={
            isDockedInSlot
              ? 'w-full h-full bg-black'
              : 'aspect-video w-full bg-black shrink-0'
          }
        >
          <YouTubePlayer
            videoId={currentMedia.sourceValue}
            volume={volume}
            muted={muted}
            onEnded={handleMediaEnded}
            retryTrigger={playbackRetryTick}
            onAutoplayBlocked={setAutoplayBlocked}
          />
        </div>
      )}

      {showFooterBar && (
        <div className="p-3.5 flex items-center justify-between gap-3 bg-zinc-950 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={COVER_IMAGES[currentMedia.coverKey]}
              alt={currentMedia.title}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{currentMedia.title}</div>
              <div className="text-[11px] text-zinc-400 truncate">
                {onAirReason === 'local_preview' ? 'กำลังทดสอบเล่นเพลง' : 'กำลังออกอากาศต่อเนื่อง'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={toggleMute}
                className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-md"
                aria-label={muted || volume === 0 ? 'เปิดเสียง' : 'ปิดเสียง'}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-mono tabular-nums text-zinc-400"
                title="ระดับเสียงควบคุมโดยผู้ดูแลระบบ (Admin)"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{muted ? 0 : volume}%</span>
              </span>
            )}
            {onAirReason === 'local_preview' && (
              <button
                type="button"
                onClick={stopLocalPreview}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-rose-600 hover:bg-rose-500 text-white rounded-md"
              >
                <Square className="w-3 h-3" />
                <span>หยุด</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
