import React, { useState } from 'react';
import { Check, Link2, Music2, Plus, Send } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { BLUEPRINT_LIMITS, RequestStatus } from '../types';

const STATUS_LABEL: Record<RequestStatus, { text: string; tone: string }> = {
  pending: { text: 'รอ Admin ตรวจสอบ', tone: 'text-amber-400' },
  queued: { text: 'อยู่ในคิวรอแล้ว', tone: 'text-emerald-400' },
  playing: { text: 'กำลังเปิดสด', tone: 'text-rose-400 font-semibold' },
  played: { text: 'เปิดแล้ว', tone: 'text-zinc-500' },
  rejected: { text: 'ไม่ผ่านเกณฑ์', tone: 'text-zinc-500' },
};

export const LiveRequestChat: React.FC = () => {
  const { songRequests, submitSongRequest } = useStation();

  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentOk, setSentOk] = useState(false);

  const visibleRequests = songRequests.filter((r) => r.status !== 'rejected');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentOk(false);
    setSubmitting(true);
    try {
      await submitSongRequest({
        youtubeUrl,
        songTitle,
      });
      setYoutubeUrl('');
      setSongTitle('');
      setSentOk(true);
      window.setTimeout(() => setSentOk(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอเพลงได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="bg-zinc-800 border border-zinc-700/80 rounded-xl flex flex-col h-full overflow-hidden">
      <div className="px-5 py-4 border-b border-zinc-700/80 flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-rose-400" />
            <span>ขอเพลงเข้าคิวรอ</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            วางลิงก์ YouTube เพลงที่ชอบได้เลย (ชื่อเพลงใส่หรือไม่ใส่ก็ได้)
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-zinc-400">
          {visibleRequests.length} รายการ
        </span>
      </div>

      {/* Live Feed of Requested Songs */}
      <div className="flex-1 overflow-y-auto max-h-[430px] divide-y divide-zinc-700/60">
        {visibleRequests.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Music2 className="w-7 h-7 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-zinc-300">ยังไม่มีเพลงที่ส่งเข้ามา</p>
            <p className="text-xs text-zinc-500">
              วางลิงก์ YouTube ด้านล่างเพื่อส่งเพลงเข้าคิวรอให้ Admin คัดเลือก
            </p>
          </div>
        ) : (
          visibleRequests.map((req) => {
            const st = STATUS_LABEL[req.status] ?? STATUS_LABEL.pending;
            const timeLabel = req.createdAt?.toDate
              ? req.createdAt.toDate().toLocaleTimeString('th-TH', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'เมื่อสักครู่';
            return (
              <div
                key={req.id}
                className="px-5 py-3.5 space-y-1.5 hover:bg-zinc-700/30 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="text-sm font-medium text-zinc-100 truncate">
                    {req.songTitle || (req.youtubeId ? `YouTube (${req.youtubeId})` : 'เพลงที่ขอเข้ามา')}
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500 shrink-0">
                    {timeLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {req.youtubeId ? (
                    <a
                      href={`https://youtu.be/${req.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 hover:underline font-mono truncate"
                    >
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">youtu.be/{req.youtubeId}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-zinc-500">ไม่มีลิงก์</span>
                  )}
                  <span className={`text-[11px] shrink-0 ${st.tone}`}>{st.text}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Minimalist Public Submission Form: YouTube Link + Optional Title Only */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-zinc-700/80 bg-zinc-900/60 space-y-2.5"
      >
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-zinc-300">
            ลิงก์ YouTube เพลงที่ชอบ *
          </label>
          <input
            type="text"
            required
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=... หรือ https://youtu.be/..."
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.SONG_TITLE_MAX}
            value={songTitle}
            onChange={(e) => setSongTitle(e.target.value)}
            placeholder="ชื่อเพลง (ไม่ใส่ก็ได้)"
            className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'กำลังส่ง...' : 'ส่งเข้าคิวรอ'}</span>
          </button>
        </div>

        {error && <p className="text-xs text-rose-400">{error}</p>}
        {sentOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            <span>ส่งเพลงเข้าคิวรอเรียบร้อยแล้ว รอ Admin ตรวจสอบและเลือกเข้าคิวเปิด</span>
          </p>
        )}
      </form>
    </aside>
  );
};
