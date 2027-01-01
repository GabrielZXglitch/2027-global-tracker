import React, { useEffect, useRef } from 'react';
import { getAnalyser } from '../services/audioService';
import { PerformanceProfile, getPerformanceProfile } from '../services/performanceService';

interface BackgroundProps {
  theme: 'dark' | 'light';
  performanceProfile?: PerformanceProfile;
}

interface StarParticle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
}

interface SparkParticle {
  x: number;
  y: number;
  baseSize: number;
  vy: number;
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  colorIndex: number;
  alpha: number;
  pulseSpeed: number;
  pulsePhase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  gold: boolean;
}

const DARK_SPARK_COLORS = ['252, 211, 77', '129, 140, 248', '232, 121, 249', '56, 189, 248', '52, 211, 153'];
const LIGHT_SPARK_COLORS = ['217, 119, 6', '79, 70, 229', '190, 24, 93', '2, 132, 199', '5, 150, 105'];

const createGlowSprites = (colors: string[]): HTMLCanvasElement[] => {
  const spriteSize = 48;
  const half = spriteSize / 2;
  return colors.map((rgb) => {
    const off = document.createElement('canvas');
    off.width = spriteSize;
    off.height = spriteSize;
    const octx = off.getContext('2d');
    if (octx) {
      const grad = octx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, `rgba(${rgb}, 1)`);
      grad.addColorStop(0.38, `rgba(${rgb}, 0.42)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      octx.fillStyle = grad;
      octx.fillRect(0, 0, spriteSize, spriteSize);
    }
    return off;
  });
};

const Background: React.FC<BackgroundProps> = ({ theme, performanceProfile }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const themeRef = useRef(theme);
  const profileRef = useRef<PerformanceProfile>(performanceProfile || getPerformanceProfile());

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    if (performanceProfile) {
      profileRef.current = performanceProfile;
    }
  }, [performanceProfile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const profile = profileRef.current;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, profile.bgMaxDpr);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, profile.bgMaxDpr);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', resize);
    resize();

    const darkSprites = createGlowSprites(DARK_SPARK_COLORS);
    const lightSprites = createGlowSprites(LIGHT_SPARK_COLORS);

    const makeStar = (): StarParticle => {
      const depth = Math.random();
      const speed = 0.25 + depth * 0.9;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.65 + depth * 1.75,
        vx: -speed * 0.42,
        vy: -speed * 0.72,
        baseAlpha: 0.22 + depth * 0.55,
        twinkleSpeed: 0.015 + Math.random() * 0.03,
        twinklePhase: Math.random() * Math.PI * 2,
      };
    };

    const makeSpark = (randomY = true): SparkParticle => ({
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 20 + Math.random() * 50,
      baseSize: 2.2 + Math.random() * 4.8,
      vy: 0.45 + Math.random() * 1.1,
      swayAmp: 16 + Math.random() * 42,
      swaySpeed: 0.008 + Math.random() * 0.015,
      swayPhase: Math.random() * Math.PI * 2,
      colorIndex: Math.floor(Math.random() * DARK_SPARK_COLORS.length),
      alpha: 0.32 + Math.random() * 0.45,
      pulseSpeed: 0.015 + Math.random() * 0.025,
      pulsePhase: Math.random() * Math.PI * 2,
    });

    const stars: StarParticle[] = Array.from({ length: profile.bgStarCount }, makeStar);
    const sparks: SparkParticle[] = Array.from({ length: profile.bgSparkCount }, () => makeSpark(true));
    const shootingStars: ShootingStar[] = [];

    let nextMeteorAt = 2400;
    let lastTime = performance.now();
    let elapsed = 0;
    let animationId = 0;
    const minInterval = 1000 / profile.bgTargetFps;
    let audioBuffer: Uint8Array<ArrayBuffer> | null = null;

    const spawnShootingStar = () => {
      const fromTop = Math.random() > 0.35;
      const startX = fromTop ? width * (0.25 + Math.random() * 0.75) : width + 30;
      const startY = fromTop ? -20 : Math.random() * height * 0.55;
      const angle = Math.PI * (0.72 + Math.random() * 0.16);
      const speed = 7 + Math.random() * 4.5;

      shootingStars.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 100 + Math.random() * 110,
        life: 0,
        maxLife: 52 + Math.random() * 32,
        gold: Math.random() > 0.45,
      });
    };

    const drawAurora = (timeSec: number, isDark: boolean, bassNorm: number) => {
      const ribbons = isDark
        ? [
            { yFrac: 0.3, amp: height * 0.1, freq: 0.0022, speed: 0.36, thickness: height * 0.28, color: '99, 102, 241', alpha: 0.18 + bassNorm * 0.12 },
            { yFrac: 0.56, amp: height * 0.12, freq: 0.0018, speed: -0.28, thickness: height * 0.3, color: '168, 85, 247', alpha: 0.15 + bassNorm * 0.1 },
          ]
        : [
            { yFrac: 0.3, amp: height * 0.09, freq: 0.0021, speed: 0.3, thickness: height * 0.25, color: '96, 165, 250', alpha: 0.1 + bassNorm * 0.07 },
            { yFrac: 0.6, amp: height * 0.11, freq: 0.0018, speed: -0.24, thickness: height * 0.28, color: '167, 139, 250', alpha: 0.09 + bassNorm * 0.06 },
          ];

      const step = Math.max(48, Math.floor(width / 16));

      for (const r of ribbons) {
        const baseY = height * r.yFrac + Math.sin(timeSec * r.speed * 0.7) * (height * 0.05);
        const grad = ctx.createLinearGradient(0, baseY - r.thickness, 0, baseY + r.thickness);
        grad.addColorStop(0, `rgba(${r.color}, 0)`);
        grad.addColorStop(0.5, `rgba(${r.color}, ${r.alpha})`);
        grad.addColorStop(1, `rgba(${r.color}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();

        ctx.moveTo(0, baseY - r.thickness);
        for (let x = 0; x <= width + step; x += step) {
          const wave = Math.sin(x * r.freq + timeSec * r.speed) * r.amp;
          ctx.lineTo(x, baseY + wave - r.thickness * 0.5);
        }

        for (let x = width + step; x >= -step; x -= step) {
          const wave = Math.sin(x * r.freq + timeSec * r.speed + 0.9) * r.amp;
          ctx.lineTo(x, baseY + wave + r.thickness * 0.5);
        }

        ctx.closePath();
        ctx.fill();
      }
    };

    const render = (now: number) => {
      animationId = requestAnimationFrame(render);

      const dtRaw = now - lastTime;
      if (dtRaw < minInterval) return;

      const dt = Math.min(48, Math.max(8, dtRaw));
      const frameScale = dt / 16.67;
      lastTime = now;
      elapsed += dt;
      const timeSec = elapsed / 1000;
      const isDark = themeRef.current === 'dark';

      ctx.clearRect(0, 0, width, height);

      let bassEnergy = 0;
      let midEnergy = 0;
      let highEnergy = 0;

      const analyser = getAnalyser();
      if (analyser) {
        const bufferLength = analyser.frequencyBinCount;
        if (!audioBuffer || audioBuffer.length !== bufferLength) {
          audioBuffer = new Uint8Array(new ArrayBuffer(bufferLength));
        }
        analyser.getByteFrequencyData(audioBuffer);

        const bassEnd = Math.floor(bufferLength * 0.12);
        const midEnd = Math.floor(bufferLength * 0.5);
        let bSum = 0, mSum = 0, hSum = 0;
        let bCount = 0, mCount = 0, hCount = 0;

        for (let i = 0; i < bufferLength; i++) {
          const val = audioBuffer[i];
          if (i < bassEnd) { bSum += val; bCount++; }
          else if (i < midEnd) { mSum += val; mCount++; }
          else { hSum += val; hCount++; }
        }

        bassEnergy = bCount > 0 ? bSum / bCount : 0;
        midEnergy = mCount > 0 ? mSum / mCount : 0;
        highEnergy = hCount > 0 ? hSum / hCount : 0;
      }

      const bassNorm = Math.min(1, bassEnergy / 255);
      const midNorm = Math.max(0, (midEnergy - 20) / 255);
      const highNorm = Math.max(0, (highEnergy - 15) / 255);

      if (profile.bgEnableAurora) {
        drawAurora(timeSec, isDark, bassNorm);
      }

      if (bassNorm > 0.04) {
        const cx = width * (0.5 + Math.sin(timeSec * 0.4) * 0.2);
        const grad = ctx.createRadialGradient(cx, height, 0, cx, height, Math.max(width, height) * 0.7);
        const alpha = bassNorm * (isDark ? 0.3 : 0.12);
        if (isDark) {
          grad.addColorStop(0, `rgba(99, 102, 241, ${alpha})`);
          grad.addColorStop(0.5, `rgba(168, 85, 247, ${alpha * 0.45})`);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          grad.addColorStop(0, `rgba(59, 130, 246, ${alpha})`);
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Drifting stars
      const starColor = isDark ? '255, 255, 255' : '71, 85, 105';
      const starBoost = Math.min(1.45, 1 + highNorm * 1.2);
      for (const s of stars) {
        s.x += s.vx * frameScale * (1 + highNorm * 0.5);
        s.y += s.vy * frameScale * (1 + highNorm * 0.5);
        s.twinklePhase += s.twinkleSpeed * frameScale;

        if (s.x < -10) s.x = width + 10;
        if (s.y < -10) {
          s.y = height + 10;
          s.x = Math.random() * width;
        }

        const twinkle = 0.65 + 0.35 * Math.sin(s.twinklePhase);
        const alpha = Math.min(1, s.baseAlpha * twinkle + highNorm * 0.5);
        const r = s.radius * (0.9 + twinkle * 0.25) * starBoost;

        ctx.fillStyle = `rgba(${starColor}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Swaying bokeh sparks using pre-rendered glow sprites
      const sprites = isDark ? darkSprites : lightSprites;
      const sparkSpeedBoost = 1 + midNorm * 2.0;
      for (const sp of sparks) {
        sp.y -= sp.vy * frameScale * sparkSpeedBoost;
        sp.swayPhase += sp.swaySpeed * frameScale;
        sp.pulsePhase += sp.pulseSpeed * frameScale;

        if (sp.y < -40) {
          Object.assign(sp, makeSpark(false));
          continue;
        }

        const drawX = sp.x + Math.sin(sp.swayPhase) * sp.swayAmp;
        const pulse = 0.78 + 0.22 * Math.sin(sp.pulsePhase);
        const radius = sp.baseSize * 2.8 * pulse * (1 + midNorm * 0.3);
        const sprite = sprites[sp.colorIndex];
        ctx.globalAlpha = Math.min(0.9, sp.alpha * pulse + midNorm * 0.22);
        ctx.drawImage(sprite, drawX - radius, sp.y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;

      if (profile.bgEnableMeteors) {
        if (elapsed >= nextMeteorAt) {
          spawnShootingStar();
          nextMeteorAt = elapsed + 3500 + Math.random() * 5000;
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
          const m = shootingStars[i];
          m.x += m.vx * frameScale;
          m.y += m.vy * frameScale;
          m.life += frameScale;

          if (m.life >= m.maxLife || m.x < -200 || m.y > height + 200) {
            shootingStars.splice(i, 1);
            continue;
          }

          const progress = m.life / m.maxLife;
          const fade = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
          const speedMag = Math.hypot(m.vx, m.vy);
          const tailX = m.x - (m.vx / speedMag) * m.length;
          const tailY = m.y - (m.vy / speedMag) * m.length;

          const colorRgb = m.gold
            ? isDark ? '253, 224, 71' : '217, 119, 6'
            : isDark ? '224, 242, 254' : '59, 130, 246';

          const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
          grad.addColorStop(0, `rgba(${colorRgb}, ${fade * (isDark ? 0.95 : 0.7)})`);
          grad.addColorStop(0.35, `rgba(${colorRgb}, ${fade * 0.35})`);
          grad.addColorStop(1, `rgba(${colorRgb}, 0)`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = isDark ? 2.2 : 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }
    };

    animationId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationId);
    };
  }, []);

  const isDark = theme === 'dark';
  const showBlobs = !(performanceProfile?.tier === 'low');

  return (
    <div className={`fixed inset-0 z-[-1] overflow-hidden pointer-events-none transition-colors duration-1000 ${isDark ? 'bg-[#000000]' : 'bg-white'}`}>
      {/* Dark Mode Gradient Base */}
      <div className={`absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#2e1065] via-[#020617] to-black transition-opacity duration-1000 ${isDark ? 'opacity-100' : 'opacity-0'}`}></div>

      {/* Light Mode Base */}
      <div className={`absolute inset-0 bg-white transition-opacity duration-1000 ${isDark ? 'opacity-0' : 'opacity-100'}`}></div>

      {/* Wide-wandering Ambient Glows (skipped on low-tier devices/TVs to keep 100% smooth FPS) */}
      {showBlobs && (
        <>
          <div className={`absolute top-[5%] left-[5%] w-[36rem] h-[36rem] rounded-full mix-blend-screen filter blur-[90px] animate-drift will-change-transform transition-opacity duration-1000 ${isDark ? 'bg-indigo-800/40 opacity-50' : 'opacity-0'}`}></div>
          <div className={`absolute top-[15%] right-[5%] w-[32rem] h-[32rem] rounded-full mix-blend-screen filter blur-[90px] animate-drift-delayed will-change-transform transition-opacity duration-1000 ${isDark ? 'bg-purple-800/40 opacity-50' : 'opacity-0'}`}></div>
        </>
      )}

      {/* Dynamic Canvas Layer */}
      <canvas ref={canvasRef} className={`absolute inset-0 w-full h-full ${isDark ? 'mix-blend-screen' : 'opacity-80'}`} />

      {/* Vignette - Only in Dark Mode */}
      <div className={`absolute inset-0 bg-[radial-gradient(transparent_10%,_#000000_100%)] transition-opacity duration-1000 pointer-events-none ${isDark ? 'opacity-65' : 'opacity-0'}`}></div>
    </div>
  );
};

export default Background;
