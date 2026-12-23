import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  CalendarDays,
  CalendarPlus,
  Check,
  GripVertical,
  Link2,
  ListPlus,
  Music,
  Pencil,
  Play,
  Plus,
  Power,
  Radio,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useStation } from '../context/StationContext';
import { WeeklyScheduleView } from './WeeklyScheduleView';
import { Mp3ConverterPanel } from './Mp3ConverterPanel';
import { isLocalMp3Uri } from '../lib/localMp3Store';
import { findOverlappingSchedule, timeToMinutes } from '../lib/scheduler';
import {
  ACTIVE_QUEUE_SIZE,
  BLUEPRINT_LIMITS,
  CoverKey,
  DAY_LABELS_SHORT,
  formatDaysThai,
  ManualOverrideMode,
  PlaylistMode,
  Schedule,
  SongRequest,
  SYNTH_PRESETS,
  Track,
  TrackSourceType,
} from '../types';

const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 0];

interface RequestEditDraft {
  title: string;
  artist: string;
  youtubeUrl: string;
  durationSec: number;
}

export const AdminDashboard: React.FC = () => {
  const {
    user,
    isAdmin,
    authLoading,
    authError,
    signInAdmin,
    signOutAdmin,
    stationConfig,
    schedules,
    tracks,
    activeQueue,
    waitingQueue,
    songRequests,
    hasCloudSchedules,
    hasCloudTracks,
    seedStarterStation,
    saveSchedule,
    toggleScheduleEnabled,
    deleteSchedule,
    addTrack,
    updateTrack,
    reorderTracks,
    promoteTrackToActiveQueue,
    demoteTrackToWaitingQueue,
    deleteTrack,
    localPreviewTrack,
    startLocalPreview,
    stopLocalPreview,
    updateRequestStatus,
    addRequestToStationQueue,
    playRequestNow,
    playTrackNow,
    skipToNextInQueue,
    deleteRequest,
    updateStationSettings,
    getTrackPreloadStatus,
  } = useStation();

  const [adminSection, setAdminSection] = useState<'station' | 'schedule'>('station');

  // Schedule form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [schedTitle, setSchedTitle] = useState('');
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:10');
  const [playlistMode, setPlaylistMode] = useState<PlaylistMode>('library_only');
  const [selectedTrackId, setSelectedTrackId] = useState('');
  const [schedEnabled, setSchedEnabled] = useState(true);
  const [schedSaving, setSchedSaving] = useState(false);
  const [schedFeedback, setSchedFeedback] = useState<string | null>(null);
  const [schedError, setSchedError] = useState<string | null>(null);

  // Track form state
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackSourceType, setTrackSourceType] = useState<TrackSourceType>('youtube');
  const [trackSourceMode, setTrackSourceMode] = useState<TrackSourceType | 'local_mp3'>('youtube');
  const [trackSourceValue, setTrackSourceValue] = useState('');
  const [trackCover, setTrackCover] = useState<CoverKey>('morning');
  const [trackDuration, setTrackDuration] = useState(210);
  const [trackSaving, setTrackSaving] = useState(false);
  const [trackFeedback, setTrackFeedback] = useState<string | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [reorderingTracks, setReorderingTracks] = useState(false);
  const [draggedTrackId, setDraggedTrackId] = useState<string | null>(null);
  const [dragOverTrackId, setDragOverTrackId] = useState<string | null>(null);

  // Incoming Song Request inline edit state (Edit before adding to Waiting Queue)
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [reqDraft, setReqDraft] = useState<RequestEditDraft>({
    title: '',
    artist: '',
    youtubeUrl: '',
    durationSec: 220,
  });
  const [reqSaving, setReqSaving] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  // Station config state
  const [announcementDraft, setAnnouncementDraft] = useState(stationConfig.announcement);
  const [stationNameDraft, setStationNameDraft] = useState(stationConfig.stationName);
  const [configSaving, setConfigSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setAnnouncementDraft(stationConfig.announcement);
    setStationNameDraft(stationConfig.stationName);
  }, [stationConfig.announcement, stationConfig.stationName]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-zinc-800 border border-zinc-700 rounded-xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 flex items-center justify-center mx-auto">
            {user && !isAdmin ? (
              <ShieldAlert className="w-6 h-6 text-amber-400" />
            ) : (
              <ShieldCheck className="w-6 h-6 text-rose-400" />
            )}
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-white">
              แดชบอร์ดจัดการระบบสำหรับผู้ดูแล (Admin)
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              เข้าสู่ระบบด้วยบัญชี Google ของผู้ดูแลเพื่อกำหนดวันและเวลาเปิดเพลงอัตโนมัติ
              แก้ไขเพลงที่ขอเข้ามา และเลือกเพลงจากคิวรอเข้าคิวเปิดจริง
            </p>
          </div>

          {authError && (
            <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-4 py-3 text-left flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {user && !isAdmin && !authError && (
            <div className="text-xs text-amber-300 bg-amber-500/15 border border-amber-500/30 rounded-lg px-4 py-3 space-y-2">
              <p>บัญชีที่เข้าสู่ระบบอยู่ ({user.email}) ไม่มีสิทธิ์ผู้ดูแลระบบ</p>
              <button
                type="button"
                onClick={() => void signOutAdmin()}
                className="inline-flex items-center justify-center px-3 py-1.5 text-[11px] font-medium text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 rounded-md transition-colors"
              >
                ออกจากระบบ / เปลี่ยนบัญชี
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void signInAdmin()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{authLoading ? 'กำลังยืนยันตัวตน...' : 'เข้าสู่ระบบด้วย Google'}</span>
          </button>

          <p className="text-xs text-zinc-500">
            หมายเหตุ: ทุกคนที่มีลิงก์สามารถเปิดฟังเพลง ดูตารางเวลา และส่งชื่อเพลงเพื่อขอเพลงได้ทันทีโดยไม่ต้องเข้าสู่ระบบ
          </p>
        </div>
      </div>
    );
  }

  const toggleDay = (d: number) => {
    setSchedDays((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]
    );
  };

  const applyDurationMinutes = (mins: number) => {
    const startMins = timeToMinutes(startTime);
    const total = Math.min(23 * 60 + 59, startMins + mins);
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    setEndTime(`${hh}:${mm}`);
  };

  const startEditSchedule = (s: Schedule) => {
    if (!hasCloudSchedules || s.id.startsWith('default_sched_')) return;
    setEditingId(s.id);
    setSchedTitle(s.title);
    setSchedDays([...s.days]);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setPlaylistMode(s.playlistMode);
    setSelectedTrackId(s.trackId || '');
    setSchedEnabled(s.enabled);
    setSchedError(null);
    setSchedFeedback(null);
  };

  const resetScheduleForm = () => {
    setEditingId(null);
    setSchedTitle('');
    setSchedDays([1, 2, 3, 4, 5]);
    setStartTime('10:00');
    setEndTime('10:10');
    setPlaylistMode('library_only');
    setSelectedTrackId('');
    setSchedEnabled(true);
    setSchedError(null);
  };

  const overlapWarning = findOverlappingSchedule(
    { id: editingId ?? undefined, days: schedDays, startTime, endTime },
    schedules.filter((s) => s.enabled)
  );

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSchedError(null);
    setSchedFeedback(null);
    setSchedSaving(true);
    try {
      await saveSchedule(
        {
          title: schedTitle,
          days: schedDays,
          startTime,
          endTime,
          playlistMode,
          trackId: selectedTrackId,
          enabled: schedEnabled,
        },
        editingId ?? undefined
      );
      setSchedFeedback(editingId ? 'บันทึกการแก้ไขตารางเวลาแล้ว' : 'เพิ่มตารางเวลาใหม่แล้ว');
      resetScheduleForm();
    } catch (err) {
      setSchedError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกตารางเวลาได้');
    } finally {
      setSchedSaving(false);
    }
  };

  const startEditTrack = (t: Track) => {
    if (!hasCloudTracks || t.id.startsWith('default_track_')) return;
    setEditingTrackId(t.id);
    setTrackTitle(t.title);
    setTrackArtist(t.artist);
    setTrackSourceType(t.sourceType);
    setTrackSourceMode(
      t.sourceType === 'audio_url' && isLocalMp3Uri(t.sourceValue) ? 'local_mp3' : t.sourceType
    );
    setTrackSourceValue(
      t.sourceType === 'youtube' ? `https://youtu.be/${t.sourceValue}` : t.sourceValue
    );
    setTrackCover(t.coverKey);
    setTrackDuration(t.durationSec);
    setTrackError(null);
    setTrackFeedback(null);
  };

  const resetTrackForm = () => {
    setEditingTrackId(null);
    setTrackTitle('');
    setTrackArtist('');
    setTrackSourceType('youtube');
    setTrackSourceMode('youtube');
    setTrackSourceValue('');
    setTrackCover('morning');
    setTrackDuration(210);
    setTrackError(null);
  };

  const handleSaveTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackFeedback(null);
    if (trackSourceMode === 'local_mp3' && !isLocalMp3Uri(trackSourceValue)) {
      setTrackError('กรุณาเลือกไฟล์เสียงและรอให้ระบบแปลงเป็น MP3 เสร็จก่อนกดบันทึก');
      return;
    }
    setTrackSaving(true);
    try {
      const payload = {
        title: trackTitle,
        artist: trackArtist,
        sourceType: trackSourceMode === 'local_mp3' ? ('audio_url' as const) : trackSourceType,
        sourceValue: trackSourceValue,
        durationSec: trackDuration,
        coverKey: trackCover,
      };
      if (editingTrackId) {
        await updateTrack(editingTrackId, payload);
        setTrackFeedback('บันทึกการแก้ไขเพลงเรียบร้อยแล้ว');
      } else {
        await addTrack(payload);
        setTrackFeedback('เพิ่มเพลงเข้าคิวรอเรียบร้อยแล้ว');
      }
      resetTrackForm();
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกเพลงได้');
    } finally {
      setTrackSaving(false);
    }
  };

  const handleMoveTrack = async (index: number, direction: -1 | 1) => {
    if (!hasCloudTracks || reorderingTracks) return;
    const target = index + direction;
    if (target < 0 || target >= tracks.length) return;
    const ids = tracks.map((t) => t.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    setReorderingTracks(true);
    try {
      await reorderTracks(ids);
      setTrackFeedback('บันทึกลำดับเพลงแล้ว');
    } finally {
      setReorderingTracks(false);
    }
  };

  const handleDropTrack = async (targetId: string) => {
    if (!hasCloudTracks || !draggedTrackId || draggedTrackId === targetId || reorderingTracks) {
      setDraggedTrackId(null);
      setDragOverTrackId(null);
      return;
    }
    const ids = tracks.map((t) => t.id);
    const fromIdx = ids.indexOf(draggedTrackId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, draggedTrackId);
    setDraggedTrackId(null);
    setDragOverTrackId(null);
    setReorderingTracks(true);
    try {
      await reorderTracks(ids);
      setTrackFeedback('จัดลำดับคิวเพลงใหม่เรียบร้อยแล้ว');
    } finally {
      setReorderingTracks(false);
    }
  };

  // Incoming Request Edit-Before-Add handlers
  const startEditRequest = (req: SongRequest) => {
    setEditingRequestId(req.id);
    setReqError(null);
    setReqFeedback(null);
    setReqDraft({
      title: req.songTitle || '',
      artist: req.artist || '',
      youtubeUrl: req.youtubeId ? `https://youtu.be/${req.youtubeId}` : '',
      durationSec: 220,
    });
  };

  const handleConfirmEditedRequest = async (req: SongRequest, e: React.FormEvent) => {
    e.preventDefault();
    setReqError(null);
    setReqSaving(true);
    try {
      await addRequestToStationQueue(req, {
        title: reqDraft.title,
        artist: reqDraft.artist,
        youtubeUrl: reqDraft.youtubeUrl,
        durationSec: reqDraft.durationSec,
      });
      setEditingRequestId(null);
      setReqFeedback('เพิ่มเพลงเข้าคิวรอและลบรายการคำขอออกเรียบร้อยแล้ว');
      window.setTimeout(() => setReqFeedback(null), 3500);
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มเพลงเข้าคิวรอได้');
    } finally {
      setReqSaving(false);
    }
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // ignore
    }
  };

  const pendingRequests = songRequests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-6">
      {/* Header & Online URL Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            แดชบอร์ดผู้ดูแลระบบ (Admin)
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            ซิงก์ออนไลน์ทุกเครื่อง · คิวเปิดจริง {activeQueue.length}/{ACTIVE_QUEUE_SIZE} เพลง · คิวรอ {waitingQueue.length} เพลง · รอตรวจสอบ {pendingRequests.length} คำขอ
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyShareUrl()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-zinc-200 bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 rounded-lg transition-colors self-start md:self-auto"
        >
          {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
          <span>{copiedUrl ? 'คัดลอกลิงก์หน้าจอสถานีแล้ว' : 'คัดลอกลิงก์ออนไลน์ให้พนักงาน'}</span>
        </button>
      </div>

      {/* Admin Sub-Navigation: Station & Queue vs Schedule */}
      <div className="inline-flex items-center gap-1 p-1 bg-zinc-800 border border-zinc-700/80 rounded-xl">
        <button
          type="button"
          onClick={() => setAdminSection('station')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            adminSection === 'station'
              ? 'bg-zinc-100 text-zinc-950'
              : 'text-zinc-300 hover:text-white hover:bg-zinc-700/60'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>ควบคุมสถานี & คิวเพลง</span>
        </button>
        <button
          type="button"
          onClick={() => setAdminSection('schedule')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            adminSection === 'schedule'
              ? 'bg-zinc-100 text-zinc-950'
              : 'text-zinc-300 hover:text-white hover:bg-zinc-700/60'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>ตารางเวลา ({schedules.length})</span>
        </button>
      </div>

      {/* One-Click Cloud Starter Setup */}
      {(!hasCloudSchedules || !hasCloudTracks) && (
        <section className="bg-zinc-950 border border-zinc-700 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold">
                บันทึกชุดตารางเวลาและเพลงเริ่มต้นลงระบบ Cloud
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                กดปุ่มเดียวเพื่อสร้างตารางเปิดเพลง จ–ศ 10:00–10:10 น., 14:00–14:10 น. และคิวเพลงเริ่มต้น 4 เพลงบน Cloud เพื่อให้แก้ไขและเลือกคิวได้ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await seedStarterStation();
              } finally {
                setSeeding(false);
              }
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{seeding ? 'กำลังบันทึก...' : 'เปิดใช้งานบน Cloud ทันที'}</span>
          </button>
        </section>
      )}

      {adminSection === 'station' && (
        <>
          {/* Broadcast Control Strip */}
          <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
            <Radio className="w-4 h-4 text-rose-400" />
            <span>ควบคุมการออกอากาศและประกาศหน้าจอหลัก</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'auto', label: 'ตามตารางอัตโนมัติ' },
                { id: 'force_play', label: 'เปิดเพลงทันที' },
                { id: 'force_stop', label: 'หยุดเสียงทั้งหมด' },
              ] as Array<{ id: ManualOverrideMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateStationSettings({ manualOverride: opt.id })}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors ${
                  stationConfig.manualOverride === opt.id
                    ? opt.id === 'force_stop'
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'bg-rose-600 text-white'
                    : 'bg-zinc-700 text-zinc-200 hover:bg-zinc-600'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                void updateStationSettings({
                  autoScheduleEnabled: !stationConfig.autoScheduleEnabled,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                stationConfig.autoScheduleEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>
                {stationConfig.autoScheduleEnabled ? 'ตารางอัตโนมัติ: เปิด' : 'ตารางอัตโนมัติ: ปิด'}
              </span>
            </button>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setConfigSaving(true);
            try {
              await updateStationSettings({
                stationName: stationNameDraft,
                announcement: announcementDraft,
              });
            } finally {
              setConfigSaving(false);
            }
          }}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-4 border-t border-zinc-700/70"
        >
          <div className="md:col-span-4 space-y-1">
            <label className="block text-xs font-medium text-zinc-300">ชื่อสถานี</label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.STATION_NAME_MAX}
              value={stationNameDraft}
              onChange={(e) => setStationNameDraft(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
            />
          </div>
          <div className="md:col-span-6 space-y-1">
            <label className="block text-xs font-medium text-zinc-300">ข้อความแถบประกาศหน้าจอหลัก</label>
            <input
              type="text"
              maxLength={BLUEPRINT_LIMITS.ANNOUNCEMENT_MAX}
              value={announcementDraft}
              onChange={(e) => setAnnouncementDraft(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={configSaving}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-zinc-950 bg-zinc-100 hover:bg-white disabled:opacity-60 rounded-lg"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{configSaving ? 'กำลังบันทึก...' : 'บันทึก'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 6 cols: Incoming Requests (Edit Before Adding) + Schedule CRUD */}
        <div className="xl:col-span-6 space-y-6">
          {/* Incoming Song Requests — Admin Edit Before Adding to Waiting Queue */}
          <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
                  <ListPlus className="w-4 h-4 text-rose-400" />
                  <span>เพลงที่ผู้ใช้งานส่งเข้ามา ({pendingRequests.length} รอตรวจสอบ)</span>
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Admin สามารถแก้ไขชื่อเพลง/ลิงก์ก่อนเพิ่มเข้าคิวรอ เมื่อเพิ่มแล้วรายการคำขอจะถูกลบออกอัตโนมัติ
                </p>
              </div>
              {songRequests.some((r) => r.status !== 'pending') && (
                <button
                  type="button"
                  onClick={() => {
                    const oldReqs = songRequests.filter((r) => r.status !== 'pending');
                    void Promise.all(oldReqs.map((r) => deleteRequest(r.id)));
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium text-zinc-300 bg-zinc-700 hover:bg-zinc-600 rounded-lg shrink-0"
                >
                  ล้างรายการเก่า
                </button>
              )}
            </div>

            {reqFeedback && (
              <p className="text-xs text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-3 py-2">
                {reqFeedback}
              </p>
            )}
            {reqError && (
              <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg px-3 py-2">
                {reqError}
              </p>
            )}

            {songRequests.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center border border-dashed border-zinc-700 rounded-lg">
                ยังไม่มีเพลงที่ส่งเข้ามาในระบบ
              </p>
            ) : (
              <div className="divide-y divide-zinc-700/60 border border-zinc-700/70 rounded-lg max-h-[380px] overflow-y-auto">
                {songRequests.slice(0, 25).map((req) => {
                  const isEditingReq = editingRequestId === req.id;

                  if (isEditingReq) {
                    return (
                      <form
                        key={req.id}
                        onSubmit={(e) => void handleConfirmEditedRequest(req, e)}
                        className="p-4 bg-zinc-900/90 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-100">
                            แก้ไขข้อมูลเพลงก่อนเพิ่มเข้าคิวรอ
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingRequestId(null)}
                            className="text-zinc-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          <input
                            type="text"
                            maxLength={BLUEPRINT_LIMITS.TRACK_TITLE_MAX}
                            value={reqDraft.title}
                            onChange={(e) => setReqDraft({ ...reqDraft, title: e.target.value })}
                            placeholder="ชื่อเพลง (ไม่บังคับ)"
                            className="w-full px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={BLUEPRINT_LIMITS.TRACK_ARTIST_MAX}
                              value={reqDraft.artist}
                              onChange={(e) => setReqDraft({ ...reqDraft, artist: e.target.value })}
                              placeholder="ศิลปิน (ไม่บังคับ)"
                              className="px-3 py-1.5 text-xs bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                            />
                            <input
                              type="number"
                              min={10}
                              max={7200}
                              value={reqDraft.durationSec}
                              onChange={(e) =>
                                setReqDraft({
                                  ...reqDraft,
                                  durationSec: Number(e.target.value) || 220,
                                })
                              }
                              placeholder="ความยาว (วินาที)"
                              className="px-3 py-1.5 text-xs font-mono bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                            />
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              required
                              value={reqDraft.youtubeUrl}
                              onChange={(e) =>
                                setReqDraft({ ...reqDraft, youtubeUrl: e.target.value })
                              }
                              placeholder="วางลิงก์ YouTube ที่หาได้ *"
                              className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono bg-zinc-950 border border-zinc-700 text-zinc-100 rounded-lg"
                            />
                            <a
                              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                                `${reqDraft.title || req.songTitle} ${reqDraft.artist || req.artist}`.trim()
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 rounded-lg shrink-0"
                            >
                              <Search className="w-3 h-3" />
                              <span>ค้นหา YouTube</span>
                            </a>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRequestId(null)}
                            className="px-3 py-1.5 text-xs text-zinc-300 bg-zinc-800 hover:bg-zinc-700 rounded-lg"
                          >
                            ยกเลิก
                          </button>
                          <button
                            type="submit"
                            disabled={reqSaving}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{reqSaving ? 'กำลังบันทึก...' : 'บันทึกและเพิ่มเข้าคิวรอ'}</span>
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={req.id}
                      className="px-4 py-3 flex items-start justify-between gap-3 text-xs bg-zinc-900/40 hover:bg-zinc-700/30 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-semibold text-zinc-100 truncate">
                          {req.songTitle || (req.youtubeId ? `YouTube (${req.youtubeId})` : 'คำขอเพลง')}
                        </div>
                        {req.artist && (
                          <div className="text-[11px] text-zinc-300 truncate">{req.artist}</div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {req.youtubeId ? (
                            <a
                              href={`https://youtu.be/${req.youtubeId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-rose-400 hover:underline font-mono inline-flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>youtu.be/{req.youtubeId}</span>
                            </a>
                          ) : (
                            <a
                              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                                `${req.songTitle} ${req.artist}`.trim()
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-amber-300 hover:text-amber-200 hover:underline inline-flex items-center gap-1"
                            >
                              <Search className="w-3 h-3" />
                              <span>ค้นหาเพลงนี้บน YouTube</span>
                            </a>
                          )}
                          <span
                            className={
                              req.status === 'pending'
                                ? 'text-amber-400'
                                : req.status === 'queued'
                                  ? 'text-emerald-400'
                                  : 'text-zinc-500'
                            }
                          >
                            ·{' '}
                            {req.status === 'pending'
                              ? 'รอตรวจสอบ'
                              : req.status === 'queued'
                                ? 'เพิ่มเข้าคิวรอแล้ว'
                                : req.status === 'playing'
                                  ? 'กำลังเปิดสด'
                                  : req.status === 'played'
                                    ? 'เปิดแล้ว'
                                    : 'ซ่อนไว้'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditRequest(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-zinc-100 bg-zinc-700 hover:bg-zinc-600 rounded"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{req.youtubeId ? 'แก้ไข & เพิ่มคิวรอ' : 'ใส่ลิงก์ & เพิ่มคิวรอ'}</span>
                            </button>
                            {req.youtubeId && (
                              <button
                                type="button"
                                onClick={() => void addRequestToStationQueue(req)}
                                className="px-2 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 rounded"
                              >
                                + คิวรอ
                              </button>
                            )}
                          </>
                        )}
                        {req.status !== 'played' && req.status !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => void playRequestNow(req)}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-rose-600 hover:bg-rose-500 rounded"
                          >
                            เปิดสด
                          </button>
                        )}
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => void updateRequestStatus(req.id, 'rejected')}
                            className="px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 rounded"
                          >
                            ปฏิเสธ
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void deleteRequest(req.id)}
                          className="p-1 text-zinc-500 hover:text-rose-400 rounded"
                          aria-label="ลบคำขอ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 6 cols: Admin Active Queue Picker (4 Active Slots) + Waiting Queue Selection + Add/Edit Track */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
                <Music className="w-4 h-4 text-rose-400" />
                <span>{editingTrackId ? 'แก้ไขเพลงในคลัง' : 'จัดการคิวเปิดจริง & คิวรอ'}</span>
              </h2>
              {editingTrackId && (
                <button
                  type="button"
                  onClick={resetTrackForm}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  ยกเลิก
                </button>
              )}
            </div>

            {/* Quick Add / Edit Track Form */}
            <form onSubmit={handleSaveTrack} className="space-y-3 pb-4 border-b border-zinc-700/70">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={trackSourceMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as TrackSourceType | 'local_mp3';
                    setTrackSourceMode(nextMode);
                    if (nextMode === 'local_mp3') {
                      setTrackSourceType('audio_url');
                      setTrackSourceValue('');
                    } else {
                      setTrackSourceType(nextMode);
                      setTrackSourceValue(nextMode === 'studio_synth' ? SYNTH_PRESETS[0].id : '');
                    }
                    setTrackError(null);
                  }}
                  className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                >
                  <option value="youtube">YouTube</option>
                  <option value="local_mp3">ไฟล์เสียง (แปลงเป็น MP3)</option>
                  <option value="audio_url">Audio URL</option>
                  <option value="studio_synth">Studio Synth</option>
                </select>

                <div className="sm:col-span-2">
                  {trackSourceMode === 'studio_synth' ? (
                    <select
                      value={trackSourceValue || SYNTH_PRESETS[0].id}
                      onChange={(e) => setTrackSourceValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                    >
                      {SYNTH_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  ) : trackSourceMode === 'local_mp3' ? (
                    <div className="w-full px-3 py-2 text-xs bg-zinc-900/60 border border-zinc-700 text-zinc-400 rounded-lg truncate">
                      {isLocalMp3Uri(trackSourceValue)
                        ? 'พร้อมบันทึกไฟล์ MP3 ในเครื่องแล้ว'
                        : 'เลือกไฟล์ด้านล่างเพื่อแปลงเป็น MP3'}
                    </div>
                  ) : (
                    <input
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.SOURCE_VALUE_MAX}
                      value={trackSourceValue}
                      onChange={(e) => setTrackSourceValue(e.target.value)}
                      placeholder={
                        trackSourceMode === 'youtube'
                          ? 'วางลิงก์ YouTube *'
                          : 'วางลิงก์ไฟล์เสียง MP3/OGG *'
                      }
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
                    />
                  )}
                </div>
              </div>

              {trackSourceMode === 'local_mp3' && (
                <Mp3ConverterPanel
                  onError={(msg) => setTrackError(msg)}
                  onConverted={(info) => {
                    setTrackSourceType('audio_url');
                    setTrackSourceValue(info.sourceValue);
                    setTrackDuration(info.durationSec);
                    if (!trackTitle.trim() && info.title) {
                      setTrackTitle(info.title.slice(0, BLUEPRINT_LIMITS.TRACK_TITLE_MAX));
                    }
                    if (!trackArtist.trim() && info.artist) {
                      setTrackArtist(info.artist.slice(0, BLUEPRINT_LIMITS.TRACK_ARTIST_MAX));
                    }
                    setTrackFeedback(`แปลงเป็น MP3 (${info.fileName}) พร้อมเพิ่มเข้าคิวแล้ว`);
                  }}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.TRACK_TITLE_MAX}
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="ชื่อเพลง (ไม่บังคับ)"
                  className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
                />
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.TRACK_ARTIST_MAX}
                  value={trackArtist}
                  onChange={(e) => setTrackArtist(e.target.value)}
                  placeholder="ศิลปิน (ไม่บังคับ)"
                  className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={trackCover}
                  onChange={(e) => setTrackCover(e.target.value as CoverKey)}
                  className="px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                >
                  <option value="morning">Morning Studio</option>
                  <option value="afternoon">Broadcast Desk</option>
                  <option value="lounge">Acoustic Lounge</option>
                </select>
                <input
                  type="number"
                  min={10}
                  max={7200}
                  value={trackDuration}
                  onChange={(e) => setTrackDuration(Number(e.target.value) || 180)}
                  placeholder="วินาที"
                  className="px-3 py-2 text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                />
                <button
                  type="submit"
                  disabled={trackSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg"
                >
                  {trackSaving ? 'กำลังบันทึก...' : editingTrackId ? 'อัปเดตเพลง' : 'เพิ่มเพลง'}
                </button>
              </div>

              {trackError && <p className="text-xs text-rose-400">{trackError}</p>}
              {trackFeedback && <p className="text-xs text-emerald-400">{trackFeedback}</p>}
            </form>

            {/* 1. Active Queue (4 songs that play automatically) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-rose-400">
                    คิวที่จะเปิดจริง ({activeQueue.length}/{ACTIVE_QUEUE_SIZE} เพลงหลัก)
                  </span>
                  {activeQueue.length > 0 && (() => {
                    const readyCount = activeQueue.filter(
                      (t) => getTrackPreloadStatus(t) === 'ready'
                    ).length;
                    const errCount = activeQueue.filter(
                      (t) => getTrackPreloadStatus(t) === 'error'
                    ).length;
                    return (
                      <span
                        className={`text-[11px] font-mono ${
                          errCount > 0
                            ? 'text-rose-400'
                            : readyCount === activeQueue.length
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {readyCount === activeQueue.length
                          ? `· โหลดพร้อมครบ ${readyCount}/${activeQueue.length}`
                          : `· เตรียมพร้อมแล้ว ${readyCount}/${activeQueue.length}`}
                      </span>
                    );
                  })()}
                  <span className="text-zinc-500">ลากวางหรือกดขึ้น–ลงเพื่อจัดลำดับ</span>
                </div>
                {tracks.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await skipToNextInQueue();
                      setTrackFeedback('เลื่อนไปเพลงถัดไปและวนเพลงก่อนหน้าไปท้ายคิวแล้ว');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-zinc-200 bg-zinc-700 hover:bg-zinc-600 rounded transition-colors"
                  >
                    <SkipForward className="w-3 h-3" />
                    <span>วนคิวถัดไป</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-zinc-700/60 border border-zinc-700/70 rounded-lg overflow-hidden">
                {activeQueue.map((t, idx) => {
                  const isFallback = !hasCloudTracks || t.id.startsWith('default_track_');
                  const isPreviewing = localPreviewTrack?.id === t.id;
                  const isDragTarget = dragOverTrackId === t.id && draggedTrackId !== t.id;
                  return (
                    <div
                      key={t.id}
                      draggable={!isFallback && !reorderingTracks}
                      onDragStart={() => setDraggedTrackId(t.id)}
                      onDragOver={(e) => {
                        if (isFallback) return;
                        e.preventDefault();
                        setDragOverTrackId(t.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverTrackId === t.id) setDragOverTrackId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleDropTrack(t.id);
                      }}
                      onDragEnd={() => {
                        setDraggedTrackId(null);
                        setDragOverTrackId(null);
                      }}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                        isDragTarget ? 'bg-rose-500/20' : 'bg-zinc-900/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {!isFallback && (
                          <span
                            title="ลากเพื่อจัดลำดับก่อน–หลัง"
                            className="cursor-grab active:cursor-grabbing text-zinc-600 hover:text-zinc-300 shrink-0"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span className="font-mono text-[11px] font-bold text-rose-400 w-6 shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-100 truncate">
                            {t.title || (t.sourceType === 'youtube' ? `YouTube (${t.sourceValue})` : 'เพลงประจำสถานี')}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate flex flex-wrap items-center gap-x-1.5">
                            <span className="truncate">{t.artist || 'TempoCast Studio'}</span>
                            {isLocalMp3Uri(t.sourceValue) && (
                              <span className="text-emerald-400 font-mono">MP3</span>
                            )}
                            {(() => {
                              const st = getTrackPreloadStatus(t);
                              if (st === 'ready') {
                                return <span className="text-emerald-400">· พร้อมเล่น</span>;
                              }
                              if (st === 'loading') {
                                return <span className="text-amber-300 animate-pulse">· กำลังโหลด...</span>;
                              }
                              if (st === 'error') {
                                return <span className="text-rose-400">· ลิงก์เล่นไม่ได้</span>;
                              }
                              return null;
                            })()}
                            {(t.playCount ?? 0) > 0 && <span>· เปิดซ้ำ {t.playCount} ครั้ง</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void playTrackNow(t)}
                          title="เปิดออกอากาศทันที"
                          className="p-1.5 text-rose-400 hover:bg-rose-600 hover:text-white rounded transition-colors"
                        >
                          <Radio className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(t))}
                          title={isPreviewing ? 'หยุดทดสอบ' : 'ทดสอบเล่น'}
                          className={`p-1.5 rounded ${
                            isPreviewing ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:bg-zinc-700 hover:text-white'
                          }`}
                        >
                          {isPreviewing ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          disabled={isFallback || idx === 0 || reorderingTracks}
                          onClick={() => void handleMoveTrack(idx, -1)}
                          className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                          aria-label="เลื่อนขึ้น"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isFallback || idx === tracks.length - 1 || reorderingTracks}
                          onClick={() => void handleMoveTrack(idx, 1)}
                          className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                          aria-label="เลื่อนลง"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {!isFallback && waitingQueue.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void demoteTrackToWaitingQueue(t.id)}
                            title="ย้ายไปคิวรอ"
                            className="p-1 text-zinc-400 hover:text-amber-300"
                          >
                            <ArrowDownToLine className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isFallback}
                          onClick={() => startEditTrack(t)}
                          className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                          aria-label="แก้ไขเพลง"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isFallback}
                          onClick={() => void deleteTrack(t.id)}
                          className="p-1 text-zinc-500 hover:text-rose-400 disabled:opacity-25"
                          aria-label="ลบเพลง"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Waiting Queue — Admin picks songs into Active Queue */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-400">
                  คิวรอ — เลือกเข้าคิวที่จะเปิด ({waitingQueue.length} เพลง)
                </span>
                <span className="text-zinc-500">ลากวางหรือกดเลือกขึ้นคิว 4 เพลงหลัก</span>
              </div>

              {waitingQueue.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center border border-dashed border-zinc-700 rounded-lg">
                  ยังไม่มีเพลงในคิวรอ (เมื่อเพิ่มเพลงเกิน 4 เพลงหรืออนุมัติคำขอเพลง จะมาแสดงที่นี่)
                </p>
              ) : (
                <div className="divide-y divide-zinc-700/60 border border-zinc-700/70 rounded-lg max-h-[280px] overflow-y-auto">
                  {waitingQueue.map((t, wIdx) => {
                    const globalIdx = ACTIVE_QUEUE_SIZE + wIdx;
                    const isFallback = !hasCloudTracks || t.id.startsWith('default_track_');
                    const isPreviewing = localPreviewTrack?.id === t.id;
                    const isDragTarget = dragOverTrackId === t.id && draggedTrackId !== t.id;
                    return (
                      <div
                        key={t.id}
                        draggable={!isFallback && !reorderingTracks}
                        onDragStart={() => setDraggedTrackId(t.id)}
                        onDragOver={(e) => {
                          if (isFallback) return;
                          e.preventDefault();
                          setDragOverTrackId(t.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverTrackId === t.id) setDragOverTrackId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          void handleDropTrack(t.id);
                        }}
                        onDragEnd={() => {
                          setDraggedTrackId(null);
                          setDragOverTrackId(null);
                        }}
                        className={`px-3 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                          isDragTarget ? 'bg-rose-500/20' : 'bg-zinc-900/30'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {!isFallback && (
                            <span
                              title="ลากเพื่อจัดลำดับก่อน–หลัง"
                              className="cursor-grab active:cursor-grabbing text-zinc-600 hover:text-zinc-300 shrink-0"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                          )}
                          <span className="font-mono text-[11px] font-medium text-amber-400 shrink-0">
                            รอ {wIdx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-200 truncate">
                              {t.title || (t.sourceType === 'youtube' ? `YouTube (${t.sourceValue})` : 'เพลงประจำสถานี')}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {t.artist || 'TempoCast Studio'}
                              {isLocalMp3Uri(t.sourceValue) && (
                                <span className="ml-1.5 text-emerald-400 font-mono">MP3</span>
                              )}
                              {(t.playCount ?? 0) > 0 && ` · เปิดซ้ำ ${t.playCount} ครั้ง`}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isFallback}
                            onClick={async () => {
                              await promoteTrackToActiveQueue(t.id);
                              setTrackFeedback('เลือกเพลงขึ้นคิวที่จะเปิดจริงแล้ว');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-30 rounded"
                          >
                            <ArrowUpToLine className="w-3 h-3" />
                            <span>เลือกเข้าคิวเปิด</span>
                          </button>
                          <button
                            type="button"
                            disabled={isFallback || reorderingTracks}
                            onClick={() => void handleMoveTrack(globalIdx, -1)}
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                            aria-label="เลื่อนขึ้น"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isFallback || globalIdx === tracks.length - 1 || reorderingTracks}
                            onClick={() => void handleMoveTrack(globalIdx, 1)}
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                            aria-label="เลื่อนลง"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void playTrackNow(t)}
                            title="เปิดออกอากาศทันที"
                            className="p-1.5 text-rose-400 hover:bg-rose-600 hover:text-white rounded transition-colors"
                          >
                            <Radio className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => (isPreviewing ? stopLocalPreview() : startLocalPreview(t))}
                            title={isPreviewing ? 'หยุดทดสอบ' : 'ทดสอบเล่น'}
                            className={`p-1.5 rounded ${
                              isPreviewing ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:bg-zinc-700 hover:text-white'
                            }`}
                          >
                            {isPreviewing ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            disabled={isFallback}
                            onClick={() => startEditTrack(t)}
                            className="p-1 text-zinc-400 hover:text-white disabled:opacity-25"
                            aria-label="แก้ไขเพลง"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isFallback}
                            onClick={() => void deleteTrack(t.id)}
                            className="p-1 text-zinc-500 hover:text-rose-400 disabled:opacity-25"
                            aria-label="ลบเพลง"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
        </>
      )}

      {adminSection === 'schedule' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Schedule Form */}
            <section className="xl:col-span-5 bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-zinc-100 flex items-center gap-2">
                  <CalendarPlus className="w-4 h-4 text-rose-400" />
                  <span>{editingId ? 'แก้ไขตารางเวลาเปิดเพลง' : 'เพิ่มตารางเวลาเปิดเพลงอัตโนมัติ'}</span>
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetScheduleForm}
                    className="text-xs text-zinc-400 hover:text-white"
                  >
                    ยกเลิกการแก้ไข
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveSchedule} className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-300">ชื่อช่วงเวลา *</label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.SCHEDULE_TITLE_MAX}
                    value={schedTitle}
                    onChange={(e) => setSchedTitle(e.target.value)}
                    placeholder="เช่น พักเบรกช่วงเช้า 10:00 น."
                    className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder:text-zinc-500 rounded-lg"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-300">วันที่ให้เปิดเพลง *</label>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSchedDays([1, 2, 3, 4, 5])}
                        className="text-zinc-300 hover:text-white underline"
                      >
                        จ–ศ
                      </button>
                      <span className="text-zinc-600">|</span>
                      <button
                        type="button"
                        onClick={() => setSchedDays([0, 1, 2, 3, 4, 5, 6])}
                        className="text-zinc-300 hover:text-white underline"
                      >
                        ทุกวัน
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEK_DAYS.map((d) => {
                      const selected = schedDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay(d)}
                          className={`py-2 text-xs font-medium rounded-lg border transition-colors ${
                            selected
                              ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:bg-zinc-700 hover:text-white'
                          }`}
                        >
                          {DAY_LABELS_SHORT[d]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">เวลาเริ่ม *</label>
                    <input
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-zinc-300">เวลาหยุด *</label>
                      <div className="flex gap-1.5 text-[11px] text-zinc-400">
                        <button type="button" onClick={() => applyDurationMinutes(10)} className="hover:text-white">
                          +10น.
                        </button>
                        <button type="button" onClick={() => applyDurationMinutes(15)} className="hover:text-white">
                          +15น.
                        </button>
                        <button type="button" onClick={() => applyDurationMinutes(30)} className="hover:text-white">
                          +30น.
                        </button>
                      </div>
                    </div>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-zinc-300">รูปแบบคิวเพลง</label>
                    <select
                      value={playlistMode}
                      onChange={(e) => setPlaylistMode(e.target.value as PlaylistMode)}
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                    >
                      <option value="library_only">เล่นตามคิว 4 เพลงที่ Admin เลือก</option>
                      <option value="specific_track">เปิดเพลงที่เลือกเฉพาะ</option>
                    </select>
                  </div>

                  {playlistMode === 'specific_track' && (
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-zinc-300">เลือกเพลง</label>
                      <select
                        value={selectedTrackId}
                        onChange={(e) => setSelectedTrackId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-700 text-zinc-100 rounded-lg"
                      >
                        <option value="">— เลือกเพลงจากคลัง —</option>
                        {tracks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title || t.sourceValue}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {overlapWarning && (
                  <p className="text-xs text-amber-300 bg-amber-500/15 border border-amber-500/30 rounded-lg px-3 py-2">
                    หมายเหตุ: ช่วงเวลานี้ซ้อนทับกับตาราง “{overlapWarning.title}” ({overlapWarning.startTime}–{overlapWarning.endTime})
                  </p>
                )}
                {schedError && <p className="text-xs text-rose-400">{schedError}</p>}
                {schedFeedback && <p className="text-xs text-emerald-400">{schedFeedback}</p>}

                <button
                  type="submit"
                  disabled={schedSaving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60 rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>{schedSaving ? 'กำลังบันทึก...' : editingId ? 'บันทึกการแก้ไขตาราง' : 'เพิ่มตารางเวลา'}</span>
                </button>
              </form>
            </section>

            {/* Existing Schedules Management List */}
            <section className="xl:col-span-7 bg-zinc-800 border border-zinc-700/80 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-zinc-100">
                  รายการตารางเวลาที่ตั้งค่าไว้ ({schedules.length})
                </h2>
              </div>

              <div className="divide-y divide-zinc-700/60 border border-zinc-700/70 rounded-lg">
                {schedules.map((s) => {
                  const isFallback = !hasCloudSchedules || s.id.startsWith('default_sched_');
                  return (
                    <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-zinc-900/40">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-zinc-100 truncate">{s.title}</div>
                        <div className="text-xs text-zinc-400 font-mono mt-0.5">
                          {formatDaysThai(s.days)} · {s.startTime}–{s.endTime} น.
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isFallback}
                          onClick={() => void toggleScheduleEnabled(s)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors disabled:opacity-40 ${
                            s.enabled
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-zinc-800 text-zinc-500 border border-zinc-700 hover:bg-zinc-700'
                          }`}
                        >
                          {s.enabled ? 'เปิด' : 'ปิด'}
                        </button>
                        <button
                          type="button"
                          disabled={isFallback}
                          onClick={() => startEditSchedule(s)}
                          title="แก้ไขตารางเวลา"
                          className="p-1.5 text-zinc-400 hover:text-white disabled:opacity-30 rounded"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isFallback}
                          onClick={() => void deleteSchedule(s.id)}
                          title="ลบตารางเวลา"
                          className="p-1.5 text-zinc-500 hover:text-rose-400 disabled:opacity-30 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Full 7-Day Weekly Schedule Overview (Admin-Only) */}
          <WeeklyScheduleView />
        </div>
      )}
    </div>
  );
};
