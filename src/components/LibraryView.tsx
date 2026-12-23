import React, { useMemo, useState } from 'react';
import {
  Check,
  Flame,
  Music,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useStation } from '../context/StationContext';
import {
  BLUEPRINT_LIMITS,
  COVER_IMAGES,
  CoverKey,
  formatDuration,
  SYNTH_PRESETS,
  Track,
  TrackSourceType,
} from '../types';

type SourceFilter = 'all' | TrackSourceType;

interface TrackDraft {
  title: string;
  artist: string;
  sourceType: TrackSourceType;
  sourceValue: string;
  durationSec: number;
  coverKey: CoverKey;
}

const EMPTY_DRAFT: TrackDraft = {
  title: '',
  artist: '',
  sourceType: 'youtube',
  sourceValue: '',
  durationSec: 210,
  coverKey: 'morning',
};

export const LibraryView: React.FC = () => {
  const {
    tracks,
    hasCloudTracks,
    isAdmin,
    localPreviewTrack,
    startLocalPreview,
    stopLocalPreview,
    seedStarterStation,
    addTrack,
    updateTrack,
    deleteTrack,
  } = useStation();

  const [queryText, setQueryText] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const [showAddForm, setShowAddForm] = useState(false);
  const [newDraft, setNewDraft] = useState<TrackDraft>(EMPTY_DRAFT);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<TrackDraft>(EMPTY_DRAFT);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [seedingCloud, setSeedingCloud] = useState(false);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  // Sort strictly by most played descending (เพลงฮิตที่เปิดซ้ำมากสุดเรียงลำดับลงมา)
  const rankedTracks = useMemo<Array<Track & { isBuiltInFallback: boolean; hitRank: number }>>(() => {
    const sorted = [...tracks].sort((a, b) => {
      const countDiff = (b.playCount ?? 0) - (a.playCount ?? 0);
      if (countDiff !== 0) return countDiff;
      const lastA = a.lastPlayedAt?.toMillis?.() ?? 0;
      const lastB = b.lastPlayedAt?.toMillis?.() ?? 0;
      if (lastA !== lastB) return lastB - lastA;
      const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
      const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return (a.title || a.sourceValue).localeCompare(b.title || b.sourceValue);
    });

    return sorted.map((t, index) => ({
      ...t,
      isBuiltInFallback: !hasCloudTracks || t.id.startsWith('default_track_'),
      hitRank: index + 1,
    }));
  }, [tracks, hasCloudTracks]);

  const topHits = useMemo(() => rankedTracks.slice(0, 3), [rankedTracks]);
  const maxPlayCount = useMemo(
    () => rankedTracks.reduce((acc, t) => Math.max(acc, t.playCount ?? 0), 0),
    [rankedTracks]
  );

  const displayTracks = useMemo(() => {
    return rankedTracks.filter((t) => {
      if (sourceFilter !== 'all' && t.sourceType !== sourceFilter) return false;
      if (queryText.trim()) {
        const q = queryText.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.sourceValue.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rankedTracks, sourceFilter, queryText]);

  const sourceLabel = (type: TrackSourceType) => {
    if (type === 'youtube') return 'YouTube';
    if (type === 'audio_url') return 'Audio URL';
    return 'Studio Synth';
  };

  const trackDisplayTitle = (track: Track) =>
    track.title ||
    (track.sourceType === 'youtube' ? `YouTube (${track.sourceValue})` : 'เพลงประจำสถานี');

  const handleStartEdit = (track: Track) => {
    setEditingTrackId(track.id);
    setEditError(null);
    setEditDraft({
      title: track.title,
      artist: track.artist,
      sourceType: track.sourceType,
      sourceValue:
        track.sourceType === 'youtube'
          ? `https://youtu.be/${track.sourceValue}`
          : track.sourceValue,
      durationSec: track.durationSec,
      coverKey: track.coverKey,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrackId) return;
    setEditError(null);
    setEditSaving(true);
    try {
      await updateTrack(editingTrackId, editDraft);
      setEditingTrackId(null);
      flashToast('บันทึกการแก้ไขข้อมูลเพลงแล้ว');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกการแก้ไขได้');
    } finally {
      setEditSaving(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSaving(true);
    try {
      await addTrack(newDraft);
      setNewDraft(EMPTY_DRAFT);
      setShowAddForm(false);
      flashToast('เพิ่มเพลงใหม่เข้าคลังเรียบร้อยแล้ว (จัดลำดับการเปิดได้ที่แดชบอร์ดผู้ดูแล)');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มเพลงได้');
    } finally {
      setAddSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-rose-400 shrink-0" />
            <span>คลังเพลง & อันดับเพลงฮิต</span>
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            เรียงลำดับตามเพลงที่เปิดซ้ำมากที่สุดทั้งหมด{' '}
            <span className="font-mono tabular-nums font-semibold text-zinc-100">
              {tracks.length}
            </span>{' '}
            เพลง · การจัดลำดับคิวเปิดเพลงก่อน–หลังจัดการโดยผู้ดูแลระบบ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="ค้นหาชื่อเพลงหรือศิลปิน..."
              className="pl-9 pr-3 py-2 text-xs bg-zinc-800 border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500 w-52"
            />
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-zinc-800 border border-zinc-700 rounded-lg">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'studio_synth', label: 'Studio' },
                { id: 'youtube', label: 'YouTube' },
                { id: 'audio_url', label: 'Audio URL' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  sourceFilter === tab.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setAddError(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'ปิดฟอร์มเพิ่มเพลง' : 'เพิ่มเพลงใหม่'}</span>
            </button>
          )}
        </div>
      </div>

      {toastMsg && (
        <div className="text-xs font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-4 py-2.5 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {isAdmin && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="bg-zinc-800 border border-zinc-700 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">เพิ่มเพลงใหม่เข้าคลังสถานี</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-zinc-400 hover:text-white"
              aria-label="ปิดฟอร์ม"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">ประเภทแหล่งเสียง</label>
              <select
                value={newDraft.sourceType}
                onChange={(e) => {
                  const nextType = e.target.value as TrackSourceType;
                  if (nextType === 'studio_synth') {
                    setNewDraft({
                      ...newDraft,
                      sourceType: nextType,
                      sourceValue: SYNTH_PRESETS[0].id,
                      title: newDraft.title || SYNTH_PRESETS[0].title,
                      artist: newDraft.artist || SYNTH_PRESETS[0].artist,
                    });
                  } else {
                    setNewDraft({ ...newDraft, sourceType: nextType, sourceValue: '' });
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
              >
                <option value="youtube">YouTube</option>
                <option value="audio_url">Audio URL (MP3 / OGG)</option>
                <option value="studio_synth">Studio Synth</option>
              </select>
            </div>

            <div className="md:col-span-5 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">
                {newDraft.sourceType === 'youtube'
                  ? 'ลิงก์หรือรหัส YouTube *'
                  : newDraft.sourceType === 'audio_url'
                    ? 'ลิงก์ไฟล์เสียง HTTPS *'
                    : 'เสียงสตูดิโอ *'}
              </label>
              {newDraft.sourceType === 'studio_synth' ? (
                <select
                  value={newDraft.sourceValue || SYNTH_PRESETS[0].id}
                  onChange={(e) => {
                    const preset = SYNTH_PRESETS.find((p) => p.id === e.target.value);
                    setNewDraft({
                      ...newDraft,
                      sourceValue: e.target.value,
                      title: preset?.title ?? newDraft.title,
                      artist: preset?.artist ?? newDraft.artist,
                      coverKey: preset?.coverKey ?? newDraft.coverKey,
                      durationSec: preset?.durationSec ?? newDraft.durationSec,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                >
                  {SYNTH_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.SOURCE_VALUE_MAX}
                  value={newDraft.sourceValue}
                  onChange={(e) => setNewDraft({ ...newDraft, sourceValue: e.target.value })}
                  placeholder={
                    newDraft.sourceType === 'youtube'
                      ? 'https://www.youtube.com/watch?v=...'
                      : 'https://example.com/audio.mp3'
                  }
                  className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
                />
              )}
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">ภาพปก</label>
              <select
                value={newDraft.coverKey}
                onChange={(e) => setNewDraft({ ...newDraft, coverKey: e.target.value as CoverKey })}
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
              >
                <option value="morning">Morning Studio</option>
                <option value="afternoon">Broadcast Desk</option>
                <option value="lounge">Acoustic Lounge</option>
              </select>
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">ความยาว (วินาที)</label>
              <input
                type="number"
                min={10}
                max={7200}
                value={newDraft.durationSec}
                onChange={(e) =>
                  setNewDraft({ ...newDraft, durationSec: Number(e.target.value) || 180 })
                }
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
              />
            </div>

            <div className="md:col-span-5 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">ชื่อเพลง (ไม่บังคับ)</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.TRACK_TITLE_MAX}
                value={newDraft.title}
                onChange={(e) => setNewDraft({ ...newDraft, title: e.target.value })}
                placeholder="เว้นว่างได้ ระบบจะดึงจาก YouTube ให้อัตโนมัติ"
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
              />
            </div>

            <div className="md:col-span-5 space-y-1">
              <label className="block text-xs font-medium text-zinc-300">ศิลปิน (ไม่บังคับ)</label>
              <input
                type="text"
                maxLength={BLUEPRINT_LIMITS.TRACK_ARTIST_MAX}
                value={newDraft.artist}
                onChange={(e) => setNewDraft({ ...newDraft, artist: e.target.value })}
                placeholder="เว้นว่างได้"
                className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
              />
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={addSaving}
                className="w-full px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors"
              >
                {addSaving ? 'กำลังเพิ่ม...' : 'บันทึกเพลง'}
              </button>
            </div>
          </div>

          {addError && <p className="text-xs text-rose-400">{addError}</p>}
        </form>
      )}

      {isAdmin && !hasCloudTracks && (
        <div className="bg-zinc-950 border border-zinc-700 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">กำลังแสดงเพลงสตูดิโอเริ่มต้น</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                กดบันทึกชุดเพลงเริ่มต้นลง Cloud เพื่อเก็บสถิติเพลงฮิต แก้ไขข้อมูลเพลง และจัดลำดับคิวในหน้าผู้ดูแล
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seedingCloud}
            onClick={async () => {
              setSeedingCloud(true);
              try {
                await seedStarterStation();
                flashToast('บันทึกเพลงเริ่มต้นและตารางเวลาลง Cloud เรียบร้อยแล้ว');
              } finally {
                setSeedingCloud(false);
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{seedingCloud ? 'กำลังบันทึก...' : 'บันทึกเพลงเริ่มต้นลง Cloud'}</span>
          </button>
        </div>
      )}

      {/* Top 3 Most Played Hits Spotlight */}
      {topHits.length > 0 && sourceFilter === 'all' && !queryText.trim() && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>เพลงฮิตยอดนิยม (เปิดซ้ำมากที่สุด)</span>
            </h2>
            <span className="text-xs text-zinc-500">อัปเดตสถิติอัตโนมัติทุกครั้งที่เปิดจบเพลง</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topHits.map((track, idx) => {
              const isPreviewing = localPreviewTrack?.id === track.id;
              const plays = track.playCount ?? 0;
              const rankColors =
                idx === 0
                  ? 'border-amber-500/40 bg-zinc-800/95'
                  : idx === 1
                    ? 'border-zinc-600/80 bg-zinc-800/90'
                    : 'border-zinc-700/80 bg-zinc-800/85';
              const rankText =
                idx === 0 ? 'text-amber-400' : idx === 1 ? 'text-zinc-200' : 'text-orange-300';

              return (
                <div
                  key={track.id}
                  className={`rounded-xl border p-4 flex items-center gap-3.5 transition-colors ${rankColors}`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={COVER_IMAGES[track.coverKey]}
                      alt={trackDisplayTitle(track)}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-lg object-cover bg-zinc-900"
                    />
                    <span
                      className={`absolute -top-2 -left-2 w-6 h-6 rounded-md bg-zinc-950 border border-zinc-700 font-mono text-xs font-bold flex items-center justify-center ${rankText}`}
                    >
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-zinc-100 truncate">
                      {trackDisplayTitle(track)}
                    </div>
                    <div className="text-xs text-zinc-400 truncate mt-0.5">
                      {track.artist || 'ไม่ระบุศิลปิน'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-xs">
                      <Flame className={`w-3.5 h-3.5 ${plays > 0 ? 'text-rose-400' : 'text-zinc-600'}`} />
                      <span className="font-mono tabular-nums font-medium text-zinc-200">
                        เปิดซ้ำ {plays} ครั้ง
                      </span>
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(track))}
                      title={isPreviewing ? 'หยุดฟังตัวอย่าง' : 'ฟังตัวอย่าง'}
                      className={`p-2.5 rounded-lg shrink-0 transition-colors ${
                        isPreviewing
                          ? 'bg-zinc-100 text-zinc-950'
                          : 'bg-zinc-700 text-zinc-100 hover:bg-zinc-600'
                      }`}
                    >
                      {isPreviewing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full Ranked Hits Table (Read-only order for all employees; queue order managed only in Admin) */}
      <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl overflow-hidden">
        {displayTracks.length === 0 ? (
          <div className="p-12 text-center">
            <Music className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-zinc-300">ไม่พบเพลงที่ตรงกับการค้นหา</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-700/80 text-xs text-zinc-400 bg-zinc-900/60">
                  <th className="py-3 pl-5 pr-2 font-medium w-24">อันดับฮิต</th>
                  <th className="py-3 px-4 font-medium">เพลง / ศิลปิน</th>
                  <th className="py-3 px-4 font-medium">จำนวนครั้งที่เปิดซ้ำ</th>
                  <th className="py-3 px-4 font-medium">แหล่งเสียง</th>
                  <th className={`py-3 font-medium text-right ${isAdmin ? 'px-4' : 'pl-4 pr-6'}`}>
                    ความยาว
                  </th>
                  {isAdmin && (
                    <th className="py-3 px-6 font-medium text-right">ฟังตัวอย่าง / จัดการ</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-700/60 text-sm">
                {displayTracks.map((track) => {
                  const isPreviewing = localPreviewTrack?.id === track.id;
                  const isEditing = editingTrackId === track.id;
                  const plays = track.playCount ?? 0;
                  const barPercent = maxPlayCount > 0 ? Math.max(8, Math.round((plays / maxPlayCount) * 100)) : 0;

                  if (isEditing && isAdmin) {
                    return (
                      <tr key={track.id} className="bg-zinc-900/80">
                        <td colSpan={6} className="p-5">
                          <form onSubmit={handleSaveEdit} className="space-y-3.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-zinc-100">
                                แก้ไขข้อมูลเพลงอันดับ #{track.hitRank}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingTrackId(null)}
                                className="text-xs text-zinc-400 hover:text-white"
                              >
                                ยกเลิก
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                              <div className="lg:col-span-3 space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-400">
                                  ชื่อเพลง (ไม่บังคับ)
                                </label>
                                <input
                                  type="text"
                                  maxLength={BLUEPRINT_LIMITS.TRACK_TITLE_MAX}
                                  value={editDraft.title}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, title: e.target.value })
                                  }
                                  placeholder="ไม่บังคับ"
                                  className="w-full px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-zinc-100"
                                />
                              </div>

                              <div className="lg:col-span-3 space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-400">
                                  ศิลปิน (ไม่บังคับ)
                                </label>
                                <input
                                  type="text"
                                  maxLength={BLUEPRINT_LIMITS.TRACK_ARTIST_MAX}
                                  value={editDraft.artist}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, artist: e.target.value })
                                  }
                                  placeholder="ไม่บังคับ"
                                  className="w-full px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-700 rounded-lg text-zinc-100"
                                />
                              </div>

                              <div className="lg:col-span-2 space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-400">
                                  ประเภทแหล่งเสียง
                                </label>
                                <select
                                  value={editDraft.sourceType}
                                  onChange={(e) => {
                                    const nextType = e.target.value as TrackSourceType;
                                    setEditDraft({
                                      ...editDraft,
                                      sourceType: nextType,
                                      sourceValue:
                                        nextType === 'studio_synth' ? SYNTH_PRESETS[0].id : '',
                                    });
                                  }}
                                  className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                                >
                                  <option value="youtube">YouTube</option>
                                  <option value="audio_url">Audio URL</option>
                                  <option value="studio_synth">Studio Synth</option>
                                </select>
                              </div>

                              <div className="lg:col-span-4 space-y-1">
                                <label className="block text-[11px] font-medium text-zinc-400">
                                  {editDraft.sourceType === 'youtube'
                                    ? 'ลิงก์หรือรหัส YouTube'
                                    : editDraft.sourceType === 'audio_url'
                                      ? 'ลิงก์ไฟล์เสียง HTTPS'
                                      : 'เสียงสตูดิโอ'}
                                </label>
                                {editDraft.sourceType === 'studio_synth' ? (
                                  <select
                                    value={editDraft.sourceValue}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, sourceValue: e.target.value })
                                    }
                                    className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                                  >
                                    {SYNTH_PRESETS.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.title}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    required
                                    maxLength={BLUEPRINT_LIMITS.SOURCE_VALUE_MAX}
                                    value={editDraft.sourceValue}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, sourceValue: e.target.value })
                                    }
                                    className="w-full px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                                  />
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <div className="flex flex-wrap items-center gap-3">
                                <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                                  <span>ภาพปก:</span>
                                  <select
                                    value={editDraft.coverKey}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        coverKey: e.target.value as CoverKey,
                                      })
                                    }
                                    className="px-2 py-1 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-md"
                                  >
                                    <option value="morning">Morning Studio</option>
                                    <option value="afternoon">Broadcast Desk</option>
                                    <option value="lounge">Acoustic Lounge</option>
                                  </select>
                                </label>
                                <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                                  <span>ความยาว (วินาที):</span>
                                  <input
                                    type="number"
                                    min={10}
                                    max={7200}
                                    value={editDraft.durationSec}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        durationSec: Number(e.target.value) || 180,
                                      })
                                    }
                                    className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-md"
                                  />
                                </label>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingTrackId(null)}
                                  className="px-3 py-1.5 text-xs font-medium text-zinc-300 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 rounded-lg"
                                >
                                  ยกเลิก
                                </button>
                                <button
                                  type="submit"
                                  disabled={editSaving}
                                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{editSaving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}</span>
                                </button>
                              </div>
                            </div>

                            {editError && <p className="text-xs text-rose-400">{editError}</p>}
                          </form>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={track.id}
                      className={`transition-colors ${
                        isPreviewing ? 'bg-zinc-700/40' : 'hover:bg-zinc-700/30'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {track.hitRank === 1 && plays > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-400">
                              <Trophy className="w-3.5 h-3.5" />
                              <span>#1</span>
                            </span>
                          ) : track.hitRank <= 3 && plays > 0 ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-rose-400">
                              <Flame className="w-3.5 h-3.5" />
                              <span>#{track.hitRank}</span>
                            </span>
                          ) : (
                            <span className="font-mono text-xs font-semibold tabular-nums text-zinc-400">
                              #{String(track.hitRank).padStart(2, '0')}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3.5">
                          <img
                            src={COVER_IMAGES[track.coverKey]}
                            alt={trackDisplayTitle(track)}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-md object-cover bg-zinc-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-100 truncate max-w-[260px]">
                              {trackDisplayTitle(track)}
                            </div>
                            <div className="text-xs text-zinc-400 truncate max-w-[260px]">
                              {track.artist || 'ไม่ระบุศิลปิน'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`font-mono text-xs tabular-nums font-semibold ${
                              plays > 0 ? 'text-zinc-100' : 'text-zinc-500'
                            }`}
                          >
                            {plays > 0 ? `${plays} ครั้ง` : '0 ครั้ง'}
                          </span>
                          {plays > 0 && (
                            <div className="hidden sm:block w-20 h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  track.hitRank === 1 ? 'bg-amber-400' : 'bg-rose-500'
                                }`}
                                style={{ width: `${barPercent}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-zinc-400 whitespace-nowrap">
                        {sourceLabel(track.sourceType)}
                      </td>

                      <td
                        className={`py-3.5 text-right font-mono text-xs tabular-nums text-zinc-400 whitespace-nowrap ${
                          isAdmin ? 'px-4' : 'pl-4 pr-6'
                        }`}
                      >
                        {formatDuration(track.durationSec)}
                      </td>

                      {isAdmin && (
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                isPreviewing ? stopLocalPreview() : startLocalPreview(track)
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                                isPreviewing
                                  ? 'bg-zinc-100 text-zinc-950'
                                  : 'bg-zinc-700 text-zinc-100 hover:bg-zinc-600'
                              }`}
                            >
                              {isPreviewing ? (
                                <>
                                  <Square className="w-3 h-3" />
                                  หยุดทดสอบ
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  ทดสอบเล่น
                                </>
                              )}
                            </button>

                            {!track.isBuiltInFallback && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(track)}
                                  aria-label="แก้ไขเพลง"
                                  title="แก้ไขข้อมูลเพลง"
                                  className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded-lg transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteTrack(track.id)}
                                  aria-label="ลบเพลง"
                                  title="ลบออกจากคลัง"
                                  className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-rose-500/15 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
