import React from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ListMusic,
  Lock,
  Play,
  RotateCw,
  SkipForward,
  Square,
} from 'lucide-react';
import { useStation } from '../context/StationContext';
import { ACTIVE_QUEUE_SIZE, COVER_IMAGES, formatDuration } from '../types';

export const BroadcastQueuePanel: React.FC = () => {
  const {
    activeQueue,
    waitingQueue,
    currentMedia,
    localPreviewTrack,
    isAdmin,
    hasCloudTracks,
    startLocalPreview,
    stopLocalPreview,
    skipToNextInQueue,
    promoteTrackToActiveQueue,
    demoteTrackToWaitingQueue,
  } = useStation();

  return (
    <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-rose-400" />
            <span>คิวออกอากาศอัตโนมัติ ({activeQueue.length}/{ACTIVE_QUEUE_SIZE} เพลงหลัก)</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5">
            <RotateCw className="w-3 h-3 text-zinc-500" />
            <span>เล่นจบแต่ละเพลงจะขึ้นเพลงถัดไปทันที และวนเพลงที่เล่นแล้วไปต่อท้ายคิวสุดท้ายจนกว่าจะลบออก</span>
          </p>
        </div>

        {isAdmin && activeQueue.length > 1 ? (
          <button
            type="button"
            onClick={() => void skipToNextInQueue()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-zinc-700 hover:bg-zinc-600 rounded-lg transition-colors whitespace-nowrap"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>วนคิวถัดไป</span>
          </button>
        ) : !isAdmin ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-zinc-400 bg-zinc-900/70 border border-zinc-700/80 rounded-md whitespace-nowrap">
            <Lock className="w-3 h-3 text-zinc-500" />
            <span>กดเล่นและจัดลำดับเฉพาะ Admin</span>
          </span>
        ) : null}
      </div>

      {/* 4 Active Queue Slots */}
      <div className="divide-y divide-zinc-700/60 border border-zinc-700/70 rounded-lg overflow-hidden">
        {activeQueue.map((track, idx) => {
          const isCurrent = currentMedia.trackId === track.id;
          const isPreviewing = localPreviewTrack?.id === track.id;
          const displayTitle =
            track.title ||
            (track.sourceType === 'youtube'
              ? `YouTube (${track.sourceValue})`
              : 'เพลงประจำสถานี');

          return (
            <div
              key={track.id}
              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                isCurrent ? 'bg-rose-500/15' : 'bg-zinc-900/50'
              } ${isAdmin ? 'hover:bg-zinc-700/40' : 'cursor-default select-none'}`}
            >
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(track))}
                  title={isPreviewing ? 'หยุดเล่นเพลงนี้' : 'กดเล่นเพลงนี้'}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className={`font-mono text-xs font-bold tabular-nums w-6 text-center shrink-0 ${
                      idx === 0 ? 'text-rose-400' : 'text-zinc-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <img
                    src={COVER_IMAGES[track.coverKey]}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-md object-cover bg-zinc-900 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100 truncate">{displayTitle}</div>
                    <div className="text-xs text-zinc-400 truncate">
                      {track.artist || 'TempoCast Studio'}
                      {(track.playCount ?? 0) > 0 && ` · เปิดแล้ว ${track.playCount} ครั้ง`}
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`font-mono text-xs font-bold tabular-nums w-6 text-center shrink-0 ${
                      idx === 0 ? 'text-rose-400' : 'text-zinc-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <img
                    src={COVER_IMAGES[track.coverKey]}
                    alt={displayTitle}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-md object-cover bg-zinc-900 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100 truncate">{displayTitle}</div>
                    <div className="text-xs text-zinc-400 truncate">
                      {track.artist || 'TempoCast Studio'}
                      {(track.playCount ?? 0) > 0 && ` · เปิดแล้ว ${track.playCount} ครั้ง`}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline font-mono text-xs tabular-nums text-zinc-500">
                  {formatDuration(track.durationSec)}
                </span>
                {isAdmin &&
                  hasCloudTracks &&
                  !track.id.startsWith('default_track_') &&
                  waitingQueue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void demoteTrackToWaitingQueue(track.id)}
                      title="ย้ายไปคิวรอ"
                      className="p-1.5 text-zinc-400 hover:text-amber-300 hover:bg-zinc-700 rounded-md transition-colors"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                    </button>
                  )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(track))}
                    title={isPreviewing ? 'หยุดเล่นเพลงนี้' : 'กดเล่นเพลงนี้'}
                    className={`p-1.5 rounded-md transition-colors ${
                      isPreviewing
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-700'
                    }`}
                  >
                    {isPreviewing ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Waiting Queue (Songs waiting for Admin selection or auto-rotation) */}
      {waitingQueue.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-200">
              คิวรอ ({waitingQueue.length} เพลง)
            </span>
            <span className="text-zinc-500">
              กดเล่น จัดลำดับ และเลือกเพลงเข้าคิวเปิดหลักได้เฉพาะ Admin เท่านั้น
            </span>
          </div>

          <div className="divide-y divide-zinc-700/50 border border-zinc-700/60 rounded-lg bg-zinc-900/60">
            {waitingQueue.map((track, idx) => {
              const isPreviewing = localPreviewTrack?.id === track.id;
              const displayTitle =
                track.title ||
                (track.sourceType === 'youtube'
                  ? `YouTube (${track.sourceValue})`
                  : 'เพลงประจำสถานี');

              return (
                <div
                  key={track.id}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs ${
                    isAdmin ? 'hover:bg-zinc-800/70 transition-colors' : 'cursor-default select-none'
                  }`}
                >
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(track))}
                      title={isPreviewing ? 'หยุดเล่นเพลงนี้' : 'กดเล่นเพลงนี้'}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="font-mono tabular-nums text-amber-400 font-medium shrink-0">
                        รอคิว {idx + 1}
                      </span>
                      <span className="text-zinc-200 font-medium truncate">{displayTitle}</span>
                      {track.artist && (
                        <span className="text-zinc-500 truncate hidden sm:inline">
                          · {track.artist}
                        </span>
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-mono tabular-nums text-amber-400 font-medium shrink-0">
                        รอคิว {idx + 1}
                      </span>
                      <span className="text-zinc-200 font-medium truncate">{displayTitle}</span>
                      {track.artist && (
                        <span className="text-zinc-500 truncate hidden sm:inline">
                          · {track.artist}
                        </span>
                      )}
                    </div>
                  )}

                  {isAdmin && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          isPreviewing ? stopLocalPreview() : startLocalPreview(track)
                        }
                        title={isPreviewing ? 'หยุดเล่นเพลงนี้' : 'กดเล่นเพลงนี้'}
                        className={`p-1 rounded transition-colors ${
                          isPreviewing
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'text-zinc-400 hover:text-white hover:bg-zinc-700'
                        }`}
                      >
                        {isPreviewing ? (
                          <Square className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                      </button>
                      {hasCloudTracks && !track.id.startsWith('default_track_') && (
                        <button
                          type="button"
                          onClick={() => void promoteTrackToActiveQueue(track.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 rounded transition-colors shrink-0"
                        >
                          <ArrowUpToLine className="w-3 h-3" />
                          <span>เลือกเข้าคิวเปิด</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
