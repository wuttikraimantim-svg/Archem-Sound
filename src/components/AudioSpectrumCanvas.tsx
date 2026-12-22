import React, { useEffect, useRef } from 'react';
import { studioSynth } from '../lib/audioEngine';

interface AudioSpectrumCanvasProps {
  active: boolean;
  muted: boolean;
}

export const AudioSpectrumCanvas: React.FC<AudioSpectrumCanvasProps> = ({ active, muted }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const bars = 28;
    const heights = new Float32Array(bars).fill(4);

    const draw = (time: number) => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = studioSynth.getAnalyser();
      let freqData: Uint8Array<ArrayBuffer> | null = null;
      if (analyser && active && !muted) {
        freqData = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freqData);
      }

      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        let target = 4;
        if (active && !muted) {
          const sample = freqData ? freqData[i % freqData.length] : 0;
          if (sample > 6) {
            target = Math.max(5, (sample / 255) * (height - 4));
          } else {
            const wave =
              Math.sin(time * 0.0045 + i * 0.45) * 0.5 +
              Math.cos(time * 0.0031 - i * 0.28) * 0.5;
            target = Math.max(6, (0.35 + 0.42 * Math.abs(wave)) * (height - 6));
          }
        }
        heights[i] += (target - heights[i]) * 0.18;

        const barH = Math.max(3, heights[i]);
        const x = i * (barWidth + gap);
        const y = height - barH;

        ctx.fillStyle = active && !muted ? '#f43f5e' : '#52525b';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, muted]);

  return (
    <canvas
      ref={canvasRef}
      width={220}
      height={36}
      className="w-full max-w-[220px] h-9 block"
      aria-hidden="true"
    />
  );
};
