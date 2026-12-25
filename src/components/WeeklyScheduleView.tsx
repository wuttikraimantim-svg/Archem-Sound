import React from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { DAY_LABELS_FULL, formatDaysThai } from '../types';

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const WeeklyScheduleView: React.FC = () => {
  const { schedules, activeSlot, now } = useStation();
  const today = now.getDay();

  const modeLabel = (mode: string) => {
    if (mode === 'specific_track') return 'เปิดเพลงที่กำหนดเฉพาะ';
    return 'คิวเพลงที่ Admin เลือก (วน 4 เพลง)';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white tracking-tight">
          ตารางเปิดเพลงประจำสัปดาห์
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          ระบบจะเริ่มเปิดเพลงและหยุดตรงเวลาอัตโนมัติในทุกช่วงเวลาที่เปิดใช้งาน พร้อมจำเพลงล่าสุดข้ามรอบเวลา
        </p>
      </div>

      {/* 7-Day Column Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
        {WEEK_ORDER.map((dayNum) => {
          const isToday = dayNum === today;
          const daySchedules = schedules
            .filter((s) => Array.isArray(s?.days) && s.days.includes(dayNum))
            .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

          return (
            <div
              key={dayNum}
              className={`rounded-xl border p-4 space-y-3 ${
                isToday
                  ? 'bg-zinc-800 border-rose-500/60 ring-1 ring-rose-500/20'
                  : 'bg-zinc-800 border-zinc-700/80'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-zinc-700/70">
                <span className="font-display text-sm font-bold text-zinc-100">
                  วัน{DAY_LABELS_FULL[dayNum]}
                </span>
                {isToday && (
                  <span className="text-[11px] font-semibold text-rose-400">วันนี้</span>
                )}
              </div>

              {daySchedules.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3 text-center">ไม่มีรอบเปิดเพลง</p>
              ) : (
                <div className="space-y-2">
                  {daySchedules.map((s) => {
                    const isLive = isToday && activeSlot?.schedule.id === s.id;
                    return (
                      <div
                        key={s.id}
                        className={`rounded-lg p-2.5 border text-xs space-y-1 ${
                          isLive
                            ? 'bg-rose-500/15 border-rose-500/50'
                            : s.enabled
                              ? 'bg-zinc-900/70 border-zinc-700'
                              : 'bg-zinc-900/40 border-zinc-800 opacity-55'
                        }`}
                      >
                        <div className="font-mono font-semibold tabular-nums text-zinc-100 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-rose-400 shrink-0" />
                          <span>
                            {s.startTime}–{s.endTime}
                          </span>
                        </div>
                        <div className="font-medium text-zinc-300 line-clamp-2">{s.title}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Full Schedule Summary Table */}
      <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-700/80 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-zinc-100 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-rose-400" />
            <span>รายการตารางเวลาทั้งหมด ({schedules.length})</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-700/80 text-xs text-zinc-400 bg-zinc-900/60">
                <th className="py-3 px-6 font-medium">ชื่อช่วงเวลา</th>
                <th className="py-3 px-4 font-medium">วันทำงาน</th>
                <th className="py-3 px-4 font-medium">เวลาออกอากาศ</th>
                <th className="py-3 px-4 font-medium">รูปแบบคิว</th>
                <th className="py-3 px-6 font-medium text-right">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-700/60 text-sm">
              {schedules.map((s) => (
                <tr key={s.id} className="hover:bg-zinc-700/30">
                  <td className="py-3.5 px-6 font-medium text-zinc-100">{s.title}</td>
                  <td className="py-3.5 px-4 text-xs text-zinc-300">{formatDaysThai(s.days)}</td>
                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-zinc-200">
                    {s.startTime} – {s.endTime} น.
                  </td>
                  <td className="py-3.5 px-4 text-xs text-zinc-400">{modeLabel(s.playlistMode)}</td>
                  <td className="py-3.5 px-6 text-right text-xs">
                    <span
                      className={
                        s.enabled ? 'font-medium text-emerald-400' : 'text-zinc-500'
                      }
                    >
                      {s.enabled ? 'เปิดใช้งาน' : 'ปิดไว้'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
