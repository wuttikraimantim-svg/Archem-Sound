/**
 * Client-side Audio → MP3 converter using Web Audio API + @breezystack/lamejs.
 * Converts user-owned audio files (.wav, .m4a, .aac, .ogg, .flac, .webm, .mp3, etc.)
 * into compact, smooth-streaming 128 kbps MP3 directly inside the browser.
 */

export interface ConvertMp3Options {
  bitrateKbps?: 96 | 128 | 192;
  onProgress?: (percent: number) => void;
}

export interface ConvertMp3Result {
  blob: Blob;
  durationSec: number;
  originalBytes: number;
  mp3Bytes: number;
  bitrateKbps: 96 | 128 | 192;
  fileName: string;
}

export const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function guessTitleArtistFromFilename(filename: string): {
  title: string;
  artist: string;
} {
  const withoutExt = filename.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashIdx = withoutExt.indexOf(' - ');
  if (dashIdx > 0) {
    return {
      artist: withoutExt.slice(0, dashIdx).trim(),
      title: withoutExt.slice(dashIdx + 3).trim(),
    };
  }
  return { title: withoutExt, artist: '' };
}

function toSafeMp3FileName(originalName: string): string {
  const base = originalName.replace(/\.[^.]+$/, '').trim() || 'tempocast-track';
  return `${base}.mp3`;
}

function floatToInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

export async function convertAudioFileToMp3(
  file: File,
  options: ConvertMp3Options = {}
): Promise<ConvertMp3Result> {
  const bitrateKbps: 96 | 128 | 192 = options.bitrateKbps ?? 128;
  const onProgress = options.onProgress;

  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error('ไฟล์มีขนาดใหญ่เกิน 50 MB กรุณาเลือกไฟล์ที่มีขนาดเล็กลง');
  }

  onProgress?.(2);
  const arrayBuffer = await file.arrayBuffer();

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับการถอดรหัสไฟล์เสียง (Web Audio API)');
  }

  const audioCtx = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    onProgress?.(8);
    audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error('ไม่สามารถอ่านไฟล์เสียงนี้ได้ กรุณาเลือกไฟล์ .mp3, .wav, .m4a, .ogg หรือ .webm');
  } finally {
    void audioCtx.close().catch(() => undefined);
  }

  const durationSec = Math.max(10, Math.min(7200, Math.round(audioBuffer.duration || 180)));
  const channels = audioBuffer.numberOfChannels >= 2 ? 2 : 1;
  const sampleRate = audioBuffer.sampleRate;

  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const encoder = new Mp3Encoder(channels, sampleRate, bitrateKbps);

  const leftPcm = floatToInt16(audioBuffer.getChannelData(0));
  const rightPcm = channels === 2 ? floatToInt16(audioBuffer.getChannelData(1)) : undefined;

  const chunkSize = 1152;
  const mp3Parts: BlobPart[] = [];
  const totalSamples = leftPcm.length;
  let lastReportedPct = 10;
  let chunkCounter = 0;

  onProgress?.(10);

  for (let i = 0; i < totalSamples; i += chunkSize) {
    const leftChunk = leftPcm.subarray(i, i + chunkSize);
    const rightChunk = rightPcm ? rightPcm.subarray(i, i + chunkSize) : undefined;
    const encoded =
      channels === 2 && rightChunk
        ? encoder.encodeBuffer(leftChunk, rightChunk)
        : encoder.encodeBuffer(leftChunk);

    if (encoded.length > 0) {
      const copy = new Uint8Array(encoded.length);
      copy.set(encoded);
      mp3Parts.push(copy);
    }

    chunkCounter += 1;
    // Yield periodically so progress bar animates smoothly and browser stays responsive
    if (chunkCounter % 64 === 0) {
      const pct = Math.min(97, 10 + Math.round((i / Math.max(1, totalSamples)) * 87));
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        onProgress?.(pct);
      }
      await yieldToMain();
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    const copy = new Uint8Array(flushed.length);
    copy.set(flushed);
    mp3Parts.push(copy);
  }

  const blob = new Blob(mp3Parts, { type: 'audio/mpeg' });
  onProgress?.(100);

  return {
    blob,
    durationSec,
    originalBytes: file.size,
    mp3Bytes: blob.size,
    bitrateKbps,
    fileName: toSafeMp3FileName(file.name),
  };
}
