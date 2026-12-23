import React, { useState } from 'react';
import { Check, Link2, Plus, Send } from 'lucide-react';
import { useStation } from '../context/StationContext';
import { BLUEPRINT_LIMITS, RequestStatus } from '../types';

const STATUS_LABEL: Record<RequestStatus, { text: string; tone: string }> = {
  pending: { text: 'รอ Admin หาเพลง & ตรวจสอบ', tone: 'text-amber-400' },
  queued: { text: 'อยู่ในคิวรอแล้ว', tone: 'text-emerald-400' },
  playing: { text: 'กำลังเปิดสด', tone: 'text-rose-400 font-semibold' },
  played: { text: 'เปิดแล้ว', tone: 'text-zinc-500' },
  rejected: { text: 'ไม่ผ่านเกณฑ์', tone: 'text-zinc-500' },
};

export const LiveRequestChat: React.FC = () => {
  const { songRequests, submitSongRequest } = useStation();

  const [songTitle, setSongTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentOk, setSentOk] = useState(false);

  const visibleRequests = songRequests.filter((r) => r.status === 'pending');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentOk(false);
    setSubmitting(true);
    try {
      await submitSongRequest({
        songTitle,
        artist,
        youtubeUrl: showLinkInput ? youtubeUrl : '',
      });
      setSongTitle('');
      setArtist('');
      setYoutubeUrl('');
      setShowLinkInput(false);
      setSentOk(true);
      window.setTimeout(() => setSentOk(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอเพลงได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="bg-zinc-800 border border-zinc-700/80 rounded-xl flex flex-col overflow-hidden">
      <div className="px-5 py-4 border-b border-zinc-700/80 flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-rose-400" />
            <span>ขอเพลงเข้าคิวรอ</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            พิมพ์ชื่อเพลงและศิลปินได้เลย ให้ Admin หาและเพิ่มเข้าคิวให้
          </p>
        </div>
        {visibleRequests.length > 0 && (
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {visibleRequests.length} รอตรวจ
          </span>
        )}
      </div>

      {/* Show only pending requests waiting for Admin; collapse cleanly to form-only when cleared */}
      {visibleRequests.length > 0 && (
        <div className="flex-1 overflow-y-auto max-h-[380px] divide-y divide-zinc-700/60">
          {visibleRequests.map((req) => {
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
                <div className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100 truncate">
                      {req.songTitle || (req.youtubeId ? `YouTube (${req.youtubeId})` : 'เพลงที่ขอเข้ามา')}
                    </div>
                    {req.artist && (
                      <div className="text-xs text-zinc-400 truncate mt-0.5">{req.artist}</div>
                    )}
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
                    <span className="text-[11px] text-zinc-500">ส่งเฉพาะชื่อเพลง</span>
                  )}
                  <span className={`text-[11px] shrink-0 ${st.tone}`}>{st.text}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Simple Public Request Form: Song Title & Artist (+ optional YouTube link toggle) */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-t border-zinc-700/80 bg-zinc-900/60 space-y-2.5"
      >
        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-zinc-300">
            ชื่อเพลง {!showLinkInput && '*'}
          </label>
          <input
            type="text"
            required={!showLinkInput || !youtubeUrl.trim()}
            maxLength={BLUEPRINT_LIMITS.SONG_TITLE_MAX}
            value={songTitle}
            onChange={(e) => setSongTitle(e.target.value)}
            placeholder="เช่น คิดฮอด, Blinding Lights..."
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            maxLength={BLUEPRINT_LIMITS.SONG_ARTIST_MAX}
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            placeholder="ชื่อศิลปิน / วง (ไม่ใส่ก็ได้)"
            className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'กำลังส่ง...' : 'ส่งคำขอ'}</span>
          </button>
        </div>

        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setShowLinkInput((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <Link2 className="w-3 h-3" />
            <span>
              {showLinkInput ? 'ซ่อนช่องลิงก์ YouTube' : 'แนบลิงก์ YouTube เพิ่มเติม (ถ้ามี)'}
            </span>
          </button>
          {showLinkInput && (
            <input
              type="text"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... หรือ https://youtu.be/..."
              className="mt-1.5 w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
            />
          )}
        </div>

        {error && <p className="text-xs text-rose-400">{error}</p>}
        {sentOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            <span>ส่งคำขอเพลงแล้ว รอ Admin หาเพลงและเพิ่มเข้าคิวเปิด</span>
          </p>
        )}
      </form>
    </aside>
  );
};
