import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { TARGET_YEAR } from '../constants';
import { PerformanceProfile, getPerformanceProfile } from '../services/performanceService';

interface FireworksProps {
  title?: string;
  dismissHint?: string;
  onDismiss?: () => void;
  performanceProfile?: PerformanceProfile;
  isTv?: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
  decay: number;
  width: number;
}

interface Rocket {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
}

const FIREWORK_COLORS = [
  '#34d399', // Emerald
  '#60a5fa', // Blue
  '#fbbf24', // Amber Gold
  '#ffffff', // Bright White
  '#a78bfa', // Violet
  '#f472b6', // Pink
];

const Fireworks: React.FC<FireworksProps> = ({
  title = 'HAPPY\nNEW YEAR',
  dismissHint = 'Click outside to close',
  onDismiss,
  performanceProfile,
  isTv = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const profileRef = useRef<PerformanceProfile>(performanceProfile || getPerformanceProfile());

  useEffect(() => {
    if (performanceProfile) {
      profileRef.current = performanceProfile;
    }
  }, [performanceProfile]);

  // Dismiss on Escape key
  useEffect(() => {
    if (!onDismiss) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.keyCode === 27) {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseProfile = profileRef.current;
    let activeTier = baseProfile.tier;
    let maxParticles = baseProfile.fireworksMaxParticles;
    let perBurst = baseProfile.fireworksParticlesPerBurst;
    let maxRockets = baseProfile.fireworksMaxRockets;
    let spawnChance = baseProfile.fireworksSpawnChance;
    let targetInterval = 1000 / baseProfile.fireworksTargetFps;
    let maxDpr = baseProfile.fireworksMaxDpr;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let animationId = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', resize);
    resize();

    const particles: SparkParticle[] = [];
    const rockets: Rocket[] = [];

    const spawnRocket = () => {
      if (rockets.length >= maxRockets) return;
      const x = width * (0.12 + Math.random() * 0.76);
      const y = height + 8;
      const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const speedY = -(height * (0.015 + Math.random() * 0.008));
      rockets.push({
        x,
        y,
        px: x,
        py: y,
        vx: (Math.random() - 0.5) * 1.8,
        vy: speedY,
        targetY: height * (0.14 + Math.random() * 0.36),
        color,
      });
    };

    const explodeRocket = (r: Rocket) => {
      const availableSlots = Math.max(0, maxParticles - particles.length);
      const count = Math.min(perBurst, availableSlots);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 5.2;
        particles.push({
          x: r.x,
          y: r.y,
          px: r.x,
          py: r.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          color: Math.random() > 0.25 ? r.color : '#ffffff',
          decay: 0.018 + Math.random() * 0.016,
          width: isTv ? 2.8 : 2.1,
        });
      }
    };

    // Launch an immediate initial salvo so fireworks appear instantaneously on open
    spawnRocket();
    if (maxRockets >= 3) spawnRocket();

    let lastRender = performance.now();
    let slowFrames = 0;

    const loop = (now: number) => {
      animationId = requestAnimationFrame(loop);

      const elapsedSinceLast = now - lastRender;
      if (elapsedSinceLast < targetInterval) return;

      const dt = Math.min(50, Math.max(8, elapsedSinceLast));
      const step = dt / 16.67;
      lastRender = now;

      // Auto-step down if runtime device struggles (< 36fps for several frames)
      if (activeTier !== 'low' && dt > 29) {
        slowFrames++;
        if (slowFrames >= 10) {
          activeTier = 'low';
          maxParticles = 100;
          perBurst = 20;
          maxRockets = 3;
          spawnChance = 0.035;
          targetInterval = 1000 / 30;
          maxDpr = 1;
          resize();
        }
      } else {
        slowFrames = Math.max(0, slowFrames - 1);
      }

      // Direct clearRect (fast & 100% compatible with Samsung Tizen / LG webOS / Safari / Chrome)
      ctx.clearRect(0, 0, width, height);

      if (Math.random() < spawnChance * step) {
        spawnRocket();
      }

      ctx.lineCap = 'round';

      // Update & draw rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.px = r.x;
        r.py = r.y;
        r.x += r.vx * step;
        r.y += r.vy * step;
        r.vy += 0.16 * step;

        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = isTv ? 3.5 : 2.5;
        ctx.beginPath();
        ctx.moveTo(r.px, r.py);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();

        if (r.y <= r.targetY || r.vy >= -0.8) {
          explodeRocket(r);
          rockets.splice(i, 1);
        }
      }

      // Update & draw crisp streak sparks (no per-particle save/restore)
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.px = p.x;
        p.py = p.y;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.vy += 0.11 * step;
        const drag = Math.pow(0.955, step);
        p.vx *= drag;
        p.vy *= drag;
        p.alpha -= p.decay * step;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = p.alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    };

    animationId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationId);
    };
  }, [isTv]);

  const lines = title.split('\n');

  return (
    <div
      onClick={onDismiss}
      role="dialog"
      aria-modal="false"
      aria-label={title.replace(/\n/g, ' ')}
      className={`fixed inset-0 z-[80] flex items-center justify-center overflow-hidden select-none bg-black/55 ${
        onDismiss ? 'cursor-pointer pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Close"
          className="fixed top-4 right-4 z-[85] p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/20 transition-colors cursor-pointer"
        >
          <X size={20} />
        </button>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 text-center px-6 py-4 cursor-default animate-pop"
      >
        <h1 className="text-5xl sm:text-6xl md:text-8xl lg:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-yellow-200 to-amber-500 drop-shadow-[0_0_28px_rgba(251,191,36,0.75)] tracking-tighter leading-none">
          {lines.map((line, i) => (
            <React.Fragment key={i}>
              {line}
              {i < lines.length - 1 && <br />}
            </React.Fragment>
          ))}
        </h1>
        <p className="text-4xl sm:text-5xl md:text-7xl font-black text-white mt-3 sm:mt-4 drop-shadow-[0_0_18px_rgba(255,255,255,0.8)] tracking-[0.2em]">
          {TARGET_YEAR}
        </p>
        {onDismiss && (
          <p className="mt-5 text-xs sm:text-sm font-medium text-slate-200/80 tracking-wide">
            {dismissHint}
          </p>
        )}
      </div>
    </div>
  );
};

export default Fireworks;
