import React from 'react';
import {
  Clock,
  Play,
  Power,
  Radio,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStation } from '../context/StationContext';
import { formatCountdown } from '../lib/scheduler';
import { COVER_IMAGES, formatDuration } from '../types';
import { AudioSpectrumCanvas } from './AudioSpectrumCanvas';
import { YouTubePlayer } from './YouTubePlayer';

export const NowPlayingDeck: React.FC = () => {
  const {
    isOnAir,
    onAirReason,
    systemActive,
    autoplayBlocked,
    playbackRetryTick,
    volume,
    muted,
    activeSlot,
    nextSlot,
    currentMedia,
    trackElapsedSec,
    isAdmin,
    enableSystem,
    disableSystem,
    unlockAudioNow,
    setAutoplayBlocked,
    setVolume,
    toggleMute,
    startLocalPreview,
    stopLocalPreview,
    handleMediaEnded,
    skipToNextInQueue,
    stationConfig,
  } = useStation();

  const statusText =
    onAirReason === 'system_disabled'
      ? isAdmin
        ? 'ปิดการใช้งานระบบอยู่ — กด "เปิดใช้งานระบบ" เพื่อให้เปิดเพลงตามตารางอัตโนมัติ'
        : 'ผู้ดูแลระบบ (Admin) ปิดการเปิดเพลงอัตโนมัติไว้ชั่วคราว'
      : onAirReason === 'auto_schedule'
        ? `กำลังออกอากาศอัตโนมัติ · ${activeSlot?.schedule.title ?? ''}`
        : onAirReason === 'manual_override'
          ? 'กำลังออกอากาศสดโดยผู้ดูแลระบบ'
          : onAirReason === 'local_preview'
            ? 'โหมดทดสอบเสียงบนเครื่องนี้'
            : 'ระบบเปิดใช้งานตลอด — พักเสียง (Standby) รอถึงรอบเวลาถัดไป';

  const duration = Math.max(10, currentMedia.durationSec || 180);
  const trackProgressPct = Math.min(100, Math.round((trackElapsedSec / duration) * 100));

  return (
    <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl overflow-hidden">
      {/* Studio Announcement & Live Countdown Strip */}
      {(stationConfig.announcement || activeSlot || nextSlot) && (
        <div className="px-6 py-2.5 bg-zinc-950/70 border-b border-zinc-700/70 text-zinc-200 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Radio
              className={`w-3.5 h-3.5 shrink-0 ${
                systemActive ? 'text-rose-400' : 'text-zinc-500'
              }`}
            />
            <span className="truncate">
              {stationConfig.announcement ||
                'ระบบตั้งเวลาเปิด–ปิดเพลงอัตโนมัติทำงานตลอดจนกว่าจะกดปิดการใช้งานระบบ'}
            </span>
          </div>
          {!systemActive ? (
            <span className="font-mono text-zinc-500 shrink-0">ปิดระบบชั่วคราว</span>
          ) : activeSlot ? (
            <span className="font-mono tabular-nums text-rose-400 shrink-0">
              เหลือเวลา {formatCountdown(activeSlot.remainingSec)}
            </span>
          ) : nextSlot ? (
            <span className="font-mono tabular-nums text-emerald-400 shrink-0">
              รอบถัดไป {nextSlot.dayLabel} {nextSlot.schedule.startTime} (
              {formatCountdown(nextSlot.startsInSec)})
            </span>
          ) : null}
        </div>
      )}

      {/* One-click browser autoplay notice when needed */}
      {systemActive && isOnAir && autoplayBlocked && (
        <button
          type="button"
          onClick={unlockAudioNow}
          className="w-full px-6 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 border-b border-amber-500/30 text-amber-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>เบราว์เซอร์ขอการคลิกครั้งแรกเพื่อปล่อยเสียงอัตโนมัติ — คลิกที่นี่เพื่อเปิดเสียงทันที</span>
        </button>
      )}

      <div className="p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row gap-6">
          {/* Artwork / Live YouTube Stage */}
          <div className="w-full sm:w-52 shrink-0">
            <div className="aspect-square rounded-xl overflow-hidden bg-zinc-950 relative border border-zinc-700">
              {isOnAir &&
              (systemActive || onAirReason === 'local_preview') &&
              currentMedia.sourceType === 'youtube' &&
              currentMedia.sourceValue ? (
                <YouTubePlayer
                  videoId={currentMedia.sourceValue}
                  volume={volume}
                  muted={muted}
                  onEnded={handleMediaEnded}
                  retryTrigger={playbackRetryTick}
                  onAutoplayBlocked={setAutoplayBlocked}
                />
              ) : (
                <>
                  <img
                    src={COVER_IMAGES[currentMedia.coverKey]}
                    alt={currentMedia.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${
                      systemActive ? '' : 'opacity-50 grayscale'
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/15 to-transparent flex flex-col justify-between p-3.5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-mono font-semibold tracking-wide px-2 py-0.5 rounded ${
                          isOnAir
                            ? 'bg-rose-600 text-white'
                            : !systemActive
                              ? 'bg-zinc-900/90 text-zinc-400 border border-zinc-700'
                              : 'bg-zinc-900/85 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isOnAir ? 'ON AIR' : !systemActive ? 'SYSTEM OFF' : 'AUTO READY'}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-100 font-medium truncate">
                      {currentMedia.sourceLabel}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Track Meta + Live Audio Controls */}
          <div className="flex-1 min-w-0 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-medium truncate ${
                    onAirReason === 'system_disabled'
                      ? 'text-zinc-400'
                      : isOnAir
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                  }`}
                >
                  {statusText}
                </span>
                {activeSlot && (
                  <span className="font-mono text-xs tabular-nums text-zinc-400 shrink-0">
                    {activeSlot.schedule.startTime} – {activeSlot.schedule.endTime} น.
                  </span>
                )}
              </div>

              <div>
                <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white tracking-tight leading-snug line-clamp-2">
                  {currentMedia.title}
                </h1>
                <p className="text-sm text-zinc-400 mt-1 truncate">{currentMedia.artist}</p>
              </div>

              {/* Elapsed & Spectrum Row */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <AudioSpectrumCanvas
                    active={isOnAir && (systemActive || onAirReason === 'local_preview')}
                    muted={muted}
                  />
                  <span className="font-mono text-xs tabular-nums text-zinc-400 shrink-0">
                    {formatDuration(trackElapsedSec)} / {formatDuration(duration)}
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-700/80 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      isOnAir ? 'bg-rose-500' : 'bg-zinc-600'
                    }`}
                    style={{ width: `${isOnAir ? trackProgressPct : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Action & Volume Deck */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-700/70">
              <div className="flex flex-wrap items-center gap-2">
                {systemActive ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg whitespace-nowrap">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>เปิดใช้งานอัตโนมัติตลอด</span>
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={disableSystem}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 hover:bg-zinc-700 border border-zinc-600 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Power className="w-3.5 h-3.5 text-rose-400" />
                        <span>ปิดการใช้งานระบบ</span>
                      </button>
                    )}
                  </>
                ) : isAdmin ? (
                  <button
                    type="button"
                    onClick={enableSystem}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Power className="w-4 h-4" />
                    <span>เปิดใช้งานระบบ</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-400 bg-zinc-900 border border-zinc-700 rounded-lg whitespace-nowrap">
                    <Power className="w-3.5 h-3.5 text-zinc-500" />
                    <span>ปิดการออกอากาศโดยผู้ดูแล</span>
                  </span>
                )}

                {onAirReason === 'local_preview' ? (
                  <button
                    type="button"
                    onClick={stopLocalPreview}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>หยุดทดสอบเสียง</span>
                  </button>
                ) : !isOnAir && systemActive ? (
                  <button
                    type="button"
                    onClick={() => startLocalPreview()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-100 bg-zinc-700 hover:bg-zinc-600 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>ทดสอบเปิดเพลง</span>
                  </button>
                ) : null}

                {isAdmin && isOnAir && onAirReason !== 'local_preview' && (
                  <button
                    type="button"
                    onClick={() => void skipToNextInQueue()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-700/80 border border-zinc-600 hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>ข้ามไปเพลงถัดไป</span>
                  </button>
                )}
              </div>

              {/* Volume Control (Admin-only) */}
              {isAdmin ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted || volume === 0 ? 'เปิดเสียง' : 'ปิดเสียง'}
                    className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-700 rounded-lg transition-colors"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={muted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="ระดับเสียง"
                    className="w-24 accent-rose-500 cursor-pointer"
                  />
                  <span className="font-mono text-xs tabular-nums text-zinc-400 w-8 text-right">
                    {muted ? 0 : volume}%
                  </span>
                </div>
              ) : (
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-zinc-400 bg-zinc-900/70 border border-zinc-700/80 rounded-lg"
                  title="ระดับเสียงถูกควบคุมโดยผู้ดูแลระบบ (Admin)"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                  <span className="font-mono tabular-nums">{muted ? 0 : volume}%</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Active Slot Progress Strip */}
        {activeSlot && systemActive && (
          <div className="mt-5 pt-4 border-t border-zinc-700/70 flex items-center justify-between gap-4 text-xs text-zinc-300">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-rose-400" />
              <span>
                ช่วงเวลาออกอากาศอัตโนมัติ: <strong className="text-white">{activeSlot.schedule.title}</strong> (หยุดอัตโนมัติเวลา{' '}
                <span className="font-mono">{activeSlot.schedule.endTime} น.</span>)
              </span>
            </div>
            <span className="font-mono tabular-nums font-semibold text-rose-400 shrink-0">
              -{formatCountdown(activeSlot.remainingSec)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
