import React from 'react';
import { Square, Volume2, VolumeX } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { COVER_IMAGES } from '../types';
import { YouTubePlayer } from './YouTubePlayer';

export const MiniPreviewPlayer: React.FC = () => {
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

  if (!isOnAir || (!systemActive && onAirReason !== 'local_preview')) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[330px] max-w-[calc(100vw-2rem)] bg-zinc-950 text-zinc-100 rounded-xl border border-zinc-700 shadow-2xl overflow-hidden">
      {currentMedia.sourceType === 'youtube' && currentMedia.sourceValue && (
        <div className="aspect-video w-full bg-black">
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
      <div className="p-3.5 flex items-center justify-between gap-3">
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
              {onAirReason === 'local_preview' ? 'กำลังทดสอบเล่นเพลง' : 'กำลังออกอากาศสด'}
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
  );
};
