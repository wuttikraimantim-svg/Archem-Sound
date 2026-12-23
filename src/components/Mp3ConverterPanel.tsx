import React, { useRef, useState } from 'react';
import { Check, Download, FileAudio, Loader2, Upload } from 'lucide-react';
import {
  convertAudioFileToMp3,
  ConvertMp3Result,
  formatBytes,
  guessTitleArtistFromFilename,
} from '../lib/mp3Converter';
import { saveLocalMp3, toLocalMp3Uri } from '../lib/localMp3Store';

interface Mp3ConverterPanelProps {
  onConverted: (info: {
    sourceValue: string;
    title: string;
    artist: string;
    durationSec: number;
    fileName: string;
  }) => void;
  onError: (message: string | null) => void;
}

export const Mp3ConverterPanel: React.FC<Mp3ConverterPanelProps> = ({
  onConverted,
  onError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [bitrate, setBitrate] = useState<96 | 128 | 192>(128);
  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ConvertMp3Result | null>(null);
  const [lastFileName, setLastFileName] = useState('');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    onError(null);
    setResult(null);
    setProgress(0);
    setLastFileName(file.name);
    setConverting(true);

    try {
      const converted = await convertAudioFileToMp3(file, {
        bitrateKbps: bitrate,
        onProgress: (pct) => setProgress(pct),
      });

      const mp3Id = `mp3_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const guessed = guessTitleArtistFromFilename(file.name);

      await saveLocalMp3({
        id: mp3Id,
        blob: converted.blob,
        title: guessed.title || file.name,
        fileName: converted.fileName,
        durationSec: converted.durationSec,
        sizeBytes: converted.mp3Bytes,
        bitrateKbps: converted.bitrateKbps,
        savedAt: Date.now(),
      });

      setResult(converted);
      onConverted({
        sourceValue: toLocalMp3Uri(mp3Id),
        title: guessed.title,
        artist: guessed.artist,
        durationSec: converted.durationSec,
        fileName: converted.fileName,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'ไม่สามารถแปลงไฟล์เป็น MP3 ได้');
      setResult(null);
    } finally {
      setConverting(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleDownloadMp3 = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-2.5 p-3 rounded-lg bg-zinc-900/80 border border-zinc-700/80">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-zinc-300 font-medium inline-flex items-center gap-1.5">
          <FileAudio className="w-3.5 h-3.5 text-rose-400" />
          <span>แปลงไฟล์เสียงในเครื่องเป็น MP3 (เล่นทันทีไม่สะดุด)</span>
        </span>
        <select
          value={bitrate}
          disabled={converting}
          onChange={(e) => setBitrate(Number(e.target.value) as 96 | 128 | 192)}
          className="px-2 py-1 text-[11px] bg-zinc-950 border border-zinc-700 text-zinc-200 rounded"
          aria-label="คุณภาพไฟล์ MP3"
        >
          <option value={96}>96 kbps (เล็กสุด)</option>
          <option value={128}>128 kbps (แนะนำ)</option>
          <option value={192}>192 kbps (คมชัด)</option>
        </select>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.wav,.m4a,.aac,.ogg,.flac,.webm,.mp3"
        className="hidden"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
      />

      <button
        type="button"
        disabled={converting}
        onClick={() => inputRef.current?.click()}
        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-zinc-100 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-70 border border-dashed border-zinc-600 rounded-lg transition-colors"
      >
        {converting ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
            <span>กำลังแปลงเป็น MP3 ({progress}%)...</span>
          </>
        ) : (
          <>
            <Upload className="w-3.5 h-3.5 text-rose-400" />
            <span>
              {result
                ? `เลือกไฟล์ใหม่ (ล่าสุด: ${lastFileName})`
                : 'เลือกไฟล์เสียง (.wav, .m4a, .ogg, .flac, .mp3)'}
            </span>
          </>
        )}
      </button>

      {converting && (
        <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-rose-500 transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {result && !converting && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-md px-2.5 py-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              แปลงสำเร็จ: {formatBytes(result.originalBytes)} → {formatBytes(result.mp3Bytes)} MP3 (
              {result.bitrateKbps} kbps)
            </span>
          </div>
          <button
            type="button"
            onClick={handleDownloadMp3}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-zinc-100 bg-zinc-800 hover:bg-zinc-700 rounded shrink-0"
          >
            <Download className="w-3 h-3" />
            <span>ดาวน์โหลด .mp3</span>
          </button>
        </div>
      )}

      <p className="text-[11px] text-zinc-500 leading-relaxed">
        หมายเหตุ: ระบบแปลงไฟล์เสียงของคุณเป็น MP3 ในเบราว์เซอร์โดยตรงและเก็บไว้บนเครื่องนี้เพื่อเปิดได้ทันทีไม่หมุนค้าง (ไม่สามารถแปลงลิงก์ YouTube เป็น MP3 ได้) กดปุ่มดาวน์โหลดหากต้องการนำไฟล์ไปฝากโฮสต์ให้ทุกเครื่องสตรีมร่วมกัน
      </p>
    </div>
  );
};
