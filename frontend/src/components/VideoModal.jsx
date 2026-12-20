import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { Modal } from './Modal';

const SLIDES = [
  {
    img: '/images/login-bg.jpg',
    tag: 'JOHN DEERE POWER SERIES',
    title: '50 HP – 55 HP High-Torque Farming Beast',
    subtitle: 'Planetary Gear Drive · Dual Clutch · Heavy Hydraulic Lift (2000 kg)',
  },
  {
    img: '/images/tractor-hero.jpg',
    tag: 'JAI KISHAN TRADERS SHOWROOM',
    title: 'Ready Stock Across Main HQ, Branch 1 & Branch 2',
    subtitle: 'Instant Bank Finance · MISP Insurance · Best Old Tractor Exchange Rate',
  },
  {
    img: '/images/login-bg.jpg',
    tag: '24-HOUR FIELD SERVICE',
    title: 'Genuine OEM Spare Parts & Trained Mechanics',
    subtitle: 'Call Helpline: 7360015810 / 7360015802 for Free On-Field Demo',
  },
];

export function VideoModal({ open, onClose, onBookDemo }) {
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0 to 100 over 15 seconds

  useEffect(() => {
    if (!open) {
      setProgress(0);
      setPlaying(true);
      return;
    }
    if (!playing) return;
    const timer = setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 0.67));
    }, 100);
    return () => clearInterval(timer);
  }, [open, playing]);

  const slideIndex = progress < 34 ? 0 : progress < 68 ? 1 : 2;
  const slide = SLIDES[slideIndex];
  const scale = 1 + ((progress % 34) / 34) * 0.08;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="John Deere Tractor — Short Showcase Video"
      subtitle="Jai Kishan Traders · Official Showroom Feature Reel (0:15)"
      size="max-w-3xl"
    >
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-2xl">
        {/* Cinematic Animated Video Frame */}
        <div className="relative h-64 sm:h-96 w-full overflow-hidden bg-black">
          <img
            src={slide.img}
            alt={slide.title}
            style={{ transform: `scale(${scale})` }}
            className="h-full w-full object-cover transition-transform duration-300 ease-linear"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />

          {/* Top Watermark */}
          <div className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-slate-950/75 px-3 py-1.5 backdrop-blur border border-white/15">
            <img src="/images/logo.png" alt="Logo" className="h-5 w-5 rounded-full object-cover" />
            <span className="text-[11px] font-extrabold text-yellow-300">JAI KISHAN TRADERS</span>
          </div>

          {/* Caption Overlay */}
          <div className="absolute bottom-5 left-5 right-5">
            <span className="inline-block rounded bg-yellow-400 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-slate-950">
              {slide.tag}
            </span>
            <h4 className="mt-1.5 text-lg font-extrabold text-white sm:text-2xl drop-shadow">{slide.title}</h4>
            <p className="mt-0.5 text-xs text-emerald-200 sm:text-sm">{slide.subtitle}</p>
          </div>
        </div>

        {/* Video Controls Bar */}
        <div className="bg-slate-900 px-4 py-3 space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-yellow-400 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPlaying(!playing)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={() => { setProgress(0); setPlaying(true); }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Replay
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 ml-2">
                <Volume2 className="h-3.5 w-3.5" /> {Math.round((progress / 100) * 15)}s / 15s
              </span>
            </div>
            <button
              onClick={() => {
                onClose();
                onBookDemo?.();
              }}
              className="rounded-lg bg-yellow-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-yellow-300"
            >
              Book Free Field Demo →
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
