"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Visualizador de audio tipo WhatsApp: barras que se desplazan de derecha a izquierda según el volumen del micrófono. */
export function Waveform({ stream, className }: { stream: MediaStream | null; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !stream) return;
    const ctx2d = el.getContext("2d");
    if (!ctx2d) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audio = new AC();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    const source = audio.createMediaStreamSource(stream);
    source.connect(analyser);
    audio.resume().catch(() => null);

    const dpr = window.devicePixelRatio || 1;
    const w = el.clientWidth || 200, h = el.clientHeight || 40;
    el.width = Math.round(w * dpr); el.height = Math.round(h * dpr);
    ctx2d.scale(dpr, dpr);
    const color = getComputedStyle(el).color;
    const bar = 3, gap = 2, count = Math.max(8, Math.floor(w / (bar + gap)));
    const levels: number[] = new Array(count).fill(0);
    const data = new Uint8Array(analyser.fftSize);
    let last = 0, raf = 0;

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last > 55) { // ~18 barras por segundo
        last = t;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) { const d = (v - 128) / 128; sum += d * d; }
        const rms = Math.sqrt(sum / data.length);
        levels.push(Math.min(1, rms * 4.5));
        levels.shift();
      }
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.fillStyle = color;
      levels.forEach((l, i) => {
        const bh = Math.max(3, l * h);
        ctx2d.globalAlpha = 0.35 + 0.65 * (i / count); // lo más reciente, más fuerte
        ctx2d.beginPath();
        ctx2d.roundRect(i * (bar + gap), (h - bh) / 2, bar, bh, bar / 2);
        ctx2d.fill();
      });
      ctx2d.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); source.disconnect(); audio.close().catch(() => null); };
  }, [stream]);

  return <canvas ref={canvas} role="img" aria-label="Nivel de audio" className={cn("block", className)} />;
}
