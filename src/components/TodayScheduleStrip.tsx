import React from 'react';
import { CalendarClock } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { DAY_LABELS_FULL } from '../types';

export const TodayScheduleStrip: React.FC = () => {
  const { todaySlots, activeSlot, now } = useStation();
  const todayName = DAY_LABELS_FULL[now.getDay()];

  return (
    <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-rose-400" />
          <span>ตารางเปิดเพลงอัตโนมัติวันนี้ (วัน{todayName})</span>
        </h2>
        <span className="text-xs text-zinc-400 font-mono tabular-nums">
          {todaySlots.filter((s) => s.enabled).length} ช่วงเวลา
        </span>
      </div>

      {todaySlots.length === 0 ? (
        <p className="text-xs text-zinc-400 py-2">
          ไม่มีตารางเปิดเพลงอัตโนมัติสำหรับวัน{todayName}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {todaySlots.map((slot) => {
            const isNow = activeSlot?.schedule.id === slot.id;
            return (
              <div
                key={slot.id}
                className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                  isNow
                    ? 'border-rose-500/60 bg-rose-500/15'
                    : slot.enabled
                      ? 'border-zinc-700 bg-zinc-900/60'
                      : 'border-zinc-700/50 bg-zinc-900/30 opacity-60'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-zinc-100 truncate">
                    {slot.title}
                  </div>
                  <div className="font-mono text-xs tabular-nums text-zinc-400 mt-0.5">
                    {slot.startTime} – {slot.endTime} น.
                  </div>
                </div>
                <span
                  className={`text-[11px] font-medium shrink-0 ${
                    isNow
                      ? 'text-rose-400 font-semibold'
                      : slot.enabled
                        ? 'text-emerald-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {isNow ? 'กำลังเปิด' : slot.enabled ? 'เปิดใช้งาน' : 'ปิดไว้'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
