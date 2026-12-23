import React, { useEffect, useMemo } from 'react';
import { Square, Volume2, VolumeX } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { ACTIVE_QUEUE_SIZE, COVER_IMAGES, NavTab } from '../types';
import { preloadYouTubeApi, YouTubePlayer } from './YouTubePlayer';

interface MiniPreviewPlayerProps {
  activeTab: NavTab;
}

/**
 * Audio-only persistent media layer mounted at the app root.
 * Keeps the 4-deck YouTube preload pool running off-screen at the lowest video
 * resolution (tiny / 144p) so zero video is displayed anywhere and bandwidth is
 * dedicated to smooth uninterrupted audio across all tabs.
 */
export const MiniPreviewPlayer: React.FC<MiniPreviewPlayerProps> = ({ activeTab }) => {
  const {
    isOnAir,
    isAdmin,
    systemActive,
    onAirReason,
    tracks,
    activeQueue,
    nextSlot,
    currentMedia,
    playbackRetryTick,
    setAutoplayBlocked,
    volume,
    muted,
    toggleMute,
    stopLocalPreview,
    handleMediaEnded,
    reportMediaProgress,
    reportYouTubePreloadStatuses,
  } = useStation();

  // Eagerly preload YouTube IFrame API script as soon as broadcast system is active
  useEffect(() => {
    if (systemActive) {
      preloadYouTubeApi();
    }
  }, [systemActive]);

  const canPlay = isOnAir && (systemActive || onAirReason === 'local_preview');
  const isPlayingYouTube =
    canPlay && currentMedia.sourceType === 'youtube' && Boolean(currentMedia.sourceValue);

  // Collect ALL up to 4 unique YouTube videos in the Active Queue (plus any specific_track next slot opener)
  const queueYouTubeIds = useMemo(() => {
    const ids: string[] = [];
    const pushUnique = (vid: string | undefined) => {
      if (vid && !ids.includes(vid) && ids.length < ACTIVE_QUEUE_SIZE) {
        ids.push(vid);
      }
    };

    if (isPlayingYouTube) {
      pushUnique(currentMedia.sourceValue);
    }

    if (nextSlot?.schedule.playlistMode === 'specific_track' && nextSlot.schedule.trackId) {
      const chosen = tracks.find((t) => t.id === nextSlot.schedule.trackId);
      if (chosen?.sourceType === 'youtube') {
        pushUnique(chosen.sourceValue);
      }
    }

    for (const track of activeQueue) {
      if (track.sourceType === 'youtube') {
        pushUnique(track.sourceValue);
      }
    }

    return ids;
  }, [isPlayingYouTube, currentMedia.sourceValue, nextSlot, tracks, activeQueue]);

  // Mount the 4-deck audio-only pool whenever ANY YouTube song sits in the 4-song Active Queue
  const shouldMountYouTube = isPlayingYouTube || (systemActive && queueYouTubeIds.length > 0);
  const prewarmOnly = !isPlayingYouTube && shouldMountYouTube;
  const activeVideoId = isPlayingYouTube
    ? currentMedia.sourceValue
    : (queueYouTubeIds[0] ?? '');

  const showFloatingAudioCard = canPlay && activeTab !== 'live';

  if (!shouldMountYouTube && !showFloatingAudioCard) return null;

  return (
    <>
      {/* Hidden off-screen 200x200 audio-only YouTube 4-deck pool (lowest resolution, zero video shown) */}
      {shouldMountYouTube && (
        <div
          aria-hidden="true"
          className="fixed -top-[9999px] -left-[9999px] w-[200px] h-[200px] opacity-0 pointer-events-none overflow-hidden"
        >
          <YouTubePlayer
            videoId={activeVideoId}
            queueVideoIds={queueYouTubeIds}
            prewarmOnly={prewarmOnly}
            volume={volume}
            muted={muted}
            onEnded={handleMediaEnded}
            retryTrigger={playbackRetryTick}
            onAutoplayBlocked={setAutoplayBlocked}
            onProgress={reportMediaProgress}
            onPreloadStatusChange={reportYouTubePreloadStatuses}
          />
        </div>
      )}

      {/* Compact audio-only floating mini-player when browsing other tabs */}
      {showFloatingAudioCard && (
        <div className="fixed bottom-4 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] bg-zinc-950 text-zinc-100 rounded-xl border border-zinc-700 shadow-2xl overflow-hidden">
          <div className="p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={COVER_IMAGES[currentMedia.coverKey]}
                alt={currentMedia.title}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-md object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{currentMedia.title}</div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {onAirReason === 'local_preview'
                    ? 'กำลังทดสอบเสียง (ไม่มีภาพ)'
                    : 'กำลังเปิดเสียงต่อเนื่อง'}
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
        </div>
      )}
    </>
  );
};
