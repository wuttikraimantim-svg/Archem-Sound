import { DAY_LABELS_SHORT, Schedule } from '../types';

export interface ActiveSlotState {
  schedule: Schedule;
  remainingSec: number;
  progressPct: number;
}

export interface NextSlotState {
  schedule: Schedule;
  startsInSec: number;
  dayOffset: number;
  dayLabel: string;
}

export function timeToMinutes(hhmm: string): number {
  if (typeof hhmm !== 'string' || !hhmm.includes(':')) return 0;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const clock = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (days > 0) {
    return `${days} วัน ${clock}`;
  }
  return clock;
}

export function evaluateSchedules(
  schedules: Schedule[],
  now: Date
): {
  active: ActiveSlotState | null;
  next: NextSlotState | null;
  todaySlots: Schedule[];
} {
  const safeSchedules = Array.isArray(schedules) ? schedules : [];
  const enabled = safeSchedules.filter((s) => Boolean(s?.enabled) && Array.isArray(s?.days));
  const currentDay = now.getDay();
  const currentSecOfDay =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const todaySlots = safeSchedules
    .filter((s) => Array.isArray(s?.days) && s.days.includes(currentDay))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  let active: ActiveSlotState | null = null;

  for (const sched of enabled) {
    if (!sched.days.includes(currentDay)) continue;
    const startSec = timeToMinutes(sched.startTime) * 60;
    const endSec = timeToMinutes(sched.endTime) * 60;
    if (endSec <= startSec) continue;

    if (currentSecOfDay >= startSec && currentSecOfDay < endSec) {
      const total = endSec - startSec;
      const elapsed = currentSecOfDay - startSec;
      active = {
        schedule: sched,
        remainingSec: endSec - currentSecOfDay,
        progressPct: Math.min(100, Math.max(0, (elapsed / total) * 100)),
      };
      break;
    }
  }

  let bestNext: NextSlotState | null = null;

  for (const sched of enabled) {
    const startSec = timeToMinutes(sched.startTime) * 60;
    const endSec = timeToMinutes(sched.endTime) * 60;
    if (endSec <= startSec) continue;

    for (let offset = 0; offset < 7; offset++) {
      const checkDay = (currentDay + offset) % 7;
      if (!sched.days.includes(checkDay)) continue;

      const deltaSec = offset * 86400 + startSec - currentSecOfDay;
      if (deltaSec <= 0) continue;

      if (!bestNext || deltaSec < bestNext.startsInSec) {
        bestNext = {
          schedule: sched,
          startsInSec: deltaSec,
          dayOffset: offset,
          dayLabel:
            offset === 0
              ? 'วันนี้'
              : offset === 1
                ? 'พรุ่งนี้'
                : `วัน${DAY_LABELS_SHORT[checkDay]}`,
        };
      }
      break;
    }
  }

  return { active, next: bestNext, todaySlots };
}

export function findOverlappingSchedule(
  candidate: { id?: string; days: number[]; startTime: string; endTime: string },
  existingSchedules: Schedule[]
): Schedule | null {
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);
  if (cEnd <= cStart) return null;

  if (!Array.isArray(candidate.days)) return null;
  for (const s of existingSchedules) {
    if (candidate.id && s.id === candidate.id) continue;
    if (!Array.isArray(s?.days)) continue;
    const sharesDay = candidate.days.some((d) => s.days.includes(d));
    if (!sharesDay) continue;
    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    if (cStart < sEnd && sStart < cEnd) {
      return s;
    }
  }
  return null;
}

export const STARTER_SCHEDULES = [
  {
    title: 'พักเบรกช่วงเช้า (Morning Break)',
    days: [1, 2, 3, 4, 5],
    startTime: '10:00',
    endTime: '10:10',
    playlistMode: 'requests_first' as const,
    trackId: '',
    enabled: true,
  },
  {
    title: 'พักเบรกช่วงบ่าย (Afternoon Refresh)',
    days: [1, 2, 3, 4, 5],
    startTime: '14:00',
    endTime: '14:10',
    playlistMode: 'requests_first' as const,
    trackId: '',
    enabled: true,
  },
];
