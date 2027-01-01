import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { motion } from 'motion/react';
import { Globe, Timer, Clock, Minimize2, Maximize2, X, CheckCircle2, Tv, AlertCircle } from 'lucide-react';
import { TransitionStatus, AppTranslations } from '../types';
import { PerformanceProfile } from '../services/performanceService';
import { unlockAudio } from '../services/audioService';
import Background from './Background';
import Fireworks from './Fireworks';

interface TvModeProps {
  localStatus: TransitionStatus | null;
  statuses: TransitionStatus[];
  nextArrival: TransitionStatus | undefined;
  countdownParts: {
    days: string;
    hours: string;
    minutes: string;
    seconds: string;
  };
  formatParts: (ms: number) => {
    days: string;
    hours: string;
    minutes: string;
    seconds: string;
  };
  showFireworks: boolean;
  onDismissFireworks?: () => void;
  performanceProfile?: PerformanceProfile;
  isReceiverOnly?: boolean;
  onExit: () => void;
  t: AppTranslations;
  theme: 'dark' | 'light';
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface FullscreenDocumentLike extends Document {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElementLike extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

const isDocumentFullscreen = () => {
  const doc = document as FullscreenDocumentLike;
  return Boolean(
    doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement
  );
};

const requestAnyFullscreen = (el: FullscreenElementLike) => {
  if (typeof el.requestFullscreen === 'function') return () => el.requestFullscreen();
  if (typeof el.webkitRequestFullscreen === 'function') return () => el.webkitRequestFullscreen?.();
  if (typeof el.mozRequestFullScreen === 'function') return () => el.mozRequestFullScreen?.();
  if (typeof el.msRequestFullscreen === 'function') return () => el.msRequestFullscreen?.();
  return null;
};

const exitAnyFullscreen = async () => {
  const doc = document as FullscreenDocumentLike;
  if (typeof doc.exitFullscreen === 'function') return doc.exitFullscreen();
  if (typeof doc.webkitExitFullscreen === 'function') return doc.webkitExitFullscreen();
  if (typeof doc.mozCancelFullScreen === 'function') return doc.mozCancelFullScreen();
  if (typeof doc.msExitFullscreen === 'function') return doc.msExitFullscreen();
};

const TvMode: React.FC<TvModeProps> = ({
  localStatus,
  statuses,
  nextArrival,
  countdownParts,
  formatParts,
  showFireworks,
  onDismissFireworks,
  performanceProfile,
  isReceiverOnly = false,
  onExit,
  t,
  theme,
}) => {
  const reduceBlur = Boolean(performanceProfile?.reduceBlur);
  const isDark = theme === 'dark';
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tvFsError, setTvFsError] = useState<string | null>(null);
  const tvFsButtonRef = useRef<HTMLButtonElement | null>(null);

  // Keep the screen awake while TV mode is active (when supported by browser)
  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    let active = true;

    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock && active) {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock may be unavailable or denied; ignore gracefully
      }
    };

    requestWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      sentinel?.release().catch(() => {});
    };
  }, []);

  // Track fullscreen changes (standard + webkit + moz + ms across all Smart TV browsers)
  useEffect(() => {
    const onFsChange = () => {
      const active = isDocumentFullscreen();
      setIsFullscreen(active);
      if (active) {
        setTvFsError(null);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    document.addEventListener('mozfullscreenchange', onFsChange);
    document.addEventListener('MSFullscreenChange', onFsChange);
    onFsChange();
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      document.removeEventListener('mozfullscreenchange', onFsChange);
      document.removeEventListener('MSFullscreenChange', onFsChange);
    };
  }, []);

  // Auto-focus the TV Fullscreen button on open and whenever exiting fullscreen (?tv=1 only)
  useEffect(() => {
    if (!isReceiverOnly || isFullscreen) return;
    const focusTimer = window.setTimeout(() => {
      tvFsButtonRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(focusTimer);
  }, [isReceiverOnly, isFullscreen]);

  // Hide cursor after 3s of inactivity ONLY when ?tv=1 is in fullscreen mode
  useEffect(() => {
    const root = document.documentElement;
    if (!isReceiverOnly || !isFullscreen) {
      root.classList.remove('tv-hide-cursor');
      return;
    }

    let timeoutId: number;
    const scheduleHide = () => {
      root.classList.remove('tv-hide-cursor');
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        root.classList.add('tv-hide-cursor');
      }, 3000);
    };

    scheduleHide();
    window.addEventListener('mousemove', scheduleHide, { passive: true });
    window.addEventListener('keydown', scheduleHide, { passive: true });

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('mousemove', scheduleHide);
      window.removeEventListener('keydown', scheduleHide);
      root.classList.remove('tv-hide-cursor');
    };
  }, [isReceiverOnly, isFullscreen]);

  // Auto-hide controls after inactivity for a clean broadcast look on TV
  useEffect(() => {
    if (isReceiverOnly) {
      setControlsVisible(false);
      return;
    }

    let timeoutId: number;
    const show = () => {
      setControlsVisible(true);
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setControlsVisible(false), 3500);
    };

    show();
    window.addEventListener('mousemove', show);
    window.addEventListener('touchstart', show);
    window.addEventListener('keydown', show);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('mousemove', show);
      window.removeEventListener('touchstart', show);
      window.removeEventListener('keydown', show);
    };
  }, [isReceiverOnly]);

  const enterTvFullscreen = useCallback(async () => {
    unlockAudio();
    const el = document.documentElement as FullscreenElementLike;
    setTvFsError(null);

    const requestFn = requestAnyFullscreen(el);

    if (!requestFn) {
      setTvFsError(t.tvFullscreenUnsupported);
      return;
    }

    try {
      await requestFn();
    } catch {
      setTvFsError(t.tvFullscreenBlocked);
    }
  }, [t.tvFullscreenUnsupported, t.tvFullscreenBlocked]);

  const handleTvFsKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>) => {
      unlockAudio();
      if (e.key === 'Enter' || e.key === ' ' || e.keyCode === 13 || e.keyCode === 32) {
        e.preventDefault();
        enterTvFullscreen();
      }
    },
    [enterTvFullscreen]
  );

  const toggleFullscreen = async () => {
    unlockAudio();
    try {
      if (isDocumentFullscreen()) {
        await exitAnyFullscreen();
      } else {
        const requestFn = requestAnyFullscreen(document.documentElement as FullscreenElementLike);
        if (requestFn) await requestFn();
      }
    } catch {
      // Fullscreen may be blocked in some contexts
    }
  };

  const arrivedCount = useMemo(() => statuses.filter((s) => s.isIn2028).length, [statuses]);
  const totalCount = statuses.length;
  const progressPercent = totalCount > 0 ? Math.min(100, Math.round((arrivedCount / totalCount) * 100)) : 0;

  const recentArrived = useMemo(() => {
    return statuses
      .filter((s) => s.isIn2028)
      .slice(-8)
      .reverse();
  }, [statuses]);

  const nextParts = nextArrival ? formatParts(nextArrival.timeTo2028) : null;
  const nextDisplay = nextParts
    ? nextParts.days !== '00'
      ? `${nextParts.days}${t.dayShort} ${nextParts.hours}${t.hourShort} ${nextParts.minutes}${t.minuteShort} ${nextParts.seconds}s`
      : `${nextParts.hours}:${nextParts.minutes}:${nextParts.seconds}`
    : '';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-x-clip overflow-y-auto lg:overflow-hidden select-none ${
        isDark ? 'text-slate-100 bg-black' : 'text-slate-900 bg-white'
      }`}
    >
      <Background theme={theme} performanceProfile={performanceProfile} />
      {showFireworks && (
        <Fireworks
          isTv
          title={t.fireworksTitle}
          dismissHint={t.fireworksDismissHint}
          onDismiss={onDismissFireworks}
          performanceProfile={performanceProfile}
        />
      )}

      {/* Top TV Broadcast Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-4 sm:px-6 md:px-12 pt-4 sm:pt-5 md:pt-8">
        <div className="flex items-center gap-2.5 sm:gap-3 md:gap-4 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 md:w-12 md:h-12 shrink-0 rounded-2xl flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700 shadow-lg shadow-blue-900/30 ring-1 ring-white/10">
            <Globe className="text-white w-5 h-5 md:w-6 md:h-6" />
          </div>
          <div className="min-w-0">
            <h1 className={`text-base sm:text-lg md:text-2xl font-black tracking-tight truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {t.appTitle}
            </h1>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] md:text-xs font-semibold uppercase tracking-wider sm:tracking-widest text-emerald-500 min-w-0">
              <span className="w-2 h-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
              <Tv size={12} className="shrink-0" />
              <span className="truncate">{t.tvCastBadge}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
          {localStatus && (
            <div
              className={`hidden sm:flex items-center gap-2.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border ${reduceBlur ? '' : 'backdrop-blur-xl'} ${
                isDark ? `${reduceBlur ? 'bg-slate-900/80' : 'bg-white/5'} border-white/10 text-slate-200` : 'bg-white/90 border-slate-200 text-slate-800'
              }`}
            >
              <Clock size={16} className="text-blue-400 shrink-0" />
              <span className="font-mono text-sm md:text-base font-bold tabular-nums">{localStatus.localTime}</span>
              <span className={`hidden md:inline text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{localStatus.zone}</span>
            </div>
          )}

          {!isReceiverOnly && (
            <div
              className={`flex items-center gap-2 transition-opacity duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <button
                onClick={toggleFullscreen}
                className={`p-2.5 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} transition-colors ${
                  isDark
                    ? 'bg-white/10 border-white/10 text-white hover:bg-white/20'
                    : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-100 shadow-sm'
                }`}
                aria-label={t.tvModeFullscreen}
                title={t.tvModeFullscreen}
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
              <button
                onClick={onExit}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} text-sm font-semibold transition-colors ${
                  isDark
                    ? 'bg-white/10 border-white/10 text-white hover:bg-white/20'
                    : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-100 shadow-sm'
                }`}
                aria-label={t.tvModeExit}
              >
                <X size={18} />
                <span className="hidden md:inline">{t.tvModeExit}</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Center Giant Local Countdown */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 md:px-12 py-3 sm:py-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-6xl text-center"
        >
          <p
            className={`text-[11px] sm:text-sm md:text-lg font-bold uppercase tracking-[0.18em] sm:tracking-[0.25em] mb-3 sm:mb-4 md:mb-6 ${
              localStatus?.isIn2028 ? 'text-emerald-400' : isDark ? 'text-blue-300' : 'text-blue-600'
            }`}
          >
            {localStatus?.isIn2028 ? t.welcome : t.tvLocalCountdown}
          </p>

          {localStatus?.isIn2028 ? (
            <div className="py-4 md:py-8">
              <p className="text-[clamp(2.75rem,11vw,9.5rem)] font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 animate-pop leading-none break-words">
                {t.happyNewYear}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-5 md:gap-7 max-w-5xl mx-auto">
              {[
                { key: 'days', val: countdownParts.days, label: t.days, gold: false },
                { key: 'hrs', val: countdownParts.hours, label: t.hrs, gold: false },
                { key: 'min', val: countdownParts.minutes, label: t.min, gold: false },
                { key: 'sec', val: countdownParts.seconds, label: t.sec, gold: true },
              ].map((item) => (
                <div
                  key={item.key}
                  className={`relative overflow-hidden min-w-0 rounded-2xl sm:rounded-3xl border ${reduceBlur ? '' : 'backdrop-blur-2xl'} py-4 sm:py-7 md:py-10 px-2 sm:px-3 shadow-2xl ${
                    item.gold
                      ? isDark
                        ? `${reduceBlur ? 'bg-slate-900/90' : 'bg-gradient-to-b from-slate-900/50 to-amber-900/25'} border-amber-500/30 shadow-amber-900/20`
                        : 'bg-white/95 border-amber-300 shadow-amber-200/50'
                      : isDark
                        ? `${reduceBlur ? 'bg-slate-900/85' : 'bg-slate-900/45'} border-white/15 shadow-black/40`
                        : 'bg-white/95 border-slate-200 shadow-slate-300/40'
                  }`}
                >
                  {item.gold && <div className="absolute inset-0 bg-amber-500/5 pointer-events-none" />}
                  <span
                    key={item.val}
                    className={`relative z-10 block font-mono font-black tracking-tighter tabular-nums leading-none text-[clamp(2.25rem,8vw,7.5rem)] animate-slide-up ${
                      item.gold ? 'text-gradient-gold' : isDark ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {item.val}
                  </span>
                  <span
                    className={`relative z-10 block mt-2 md:mt-4 text-[10px] sm:text-xs md:text-sm font-bold uppercase tracking-wider sm:tracking-[0.2em] truncate ${
                      item.gold ? 'text-amber-500' : isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </main>

      {/* Bottom TV Info Strip: Next Country + Global Progress */}
      <footer className="relative z-10 px-4 sm:px-6 md:px-12 pb-4 sm:pb-6 md:pb-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 md:gap-6">
          {/* Next Country Card */}
          <div
            className={`lg:col-span-7 min-w-0 rounded-2xl sm:rounded-3xl border ${reduceBlur ? '' : 'backdrop-blur-2xl'} p-4 sm:p-5 md:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
              isDark
                ? `${reduceBlur ? 'bg-blue-950/80' : 'bg-blue-950/35'} border-blue-400/25`
                : 'bg-white/95 border-blue-200'
            }`}
          >
            {nextArrival ? (
              <>
                <div className="flex items-center gap-3 sm:gap-4 md:gap-5 min-w-0 flex-1">
                  <div className={`w-12 h-9 sm:w-16 sm:h-11 md:w-20 md:h-14 rounded-xl overflow-hidden shadow-lg border flex-shrink-0 ${isDark ? 'border-white/15' : 'border-slate-200'}`}>
                    <img
                      src={`https://flagcdn.com/w160/${nextArrival.code.toLowerCase()}.png`}
                      alt={nextArrival.country}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] sm:text-[11px] md:text-xs font-bold uppercase tracking-widest text-blue-400 flex items-center gap-1.5 mb-0.5 sm:mb-1">
                      <Timer size={14} className="shrink-0" />
                      <span className="truncate">{t.nextArrival}</span>
                    </p>
                    <p className={`text-lg sm:text-2xl md:text-3xl font-black truncate leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {nextArrival.country}
                    </p>
                    <p className={`text-[11px] sm:text-xs md:text-sm font-mono truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {nextArrival.zone}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right flex-shrink-0">
                  <p className={`font-mono font-black tabular-nums tracking-tight text-2xl sm:text-3xl md:text-4xl whitespace-nowrap ${isDark ? 'text-blue-200' : 'text-blue-700'}`}>
                    {nextDisplay}
                  </p>
                  <p className={`text-[10px] md:text-xs font-bold uppercase tracking-widest mt-0.5 sm:mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {t.remaining}
                  </p>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 text-emerald-400 py-2">
                <CheckCircle2 size={28} className="shrink-0" />
                <p className="text-lg sm:text-xl md:text-2xl font-black">{t.tvAllArrived}</p>
              </div>
            )}
          </div>

          {/* Global Progress Card */}
          <div
            className={`lg:col-span-5 min-w-0 rounded-2xl sm:rounded-3xl border ${reduceBlur ? '' : 'backdrop-blur-2xl'} p-4 sm:p-5 md:p-6 shadow-2xl flex flex-col justify-between gap-3 ${
              isDark
                ? `${reduceBlur ? 'bg-slate-900/85' : 'bg-slate-900/45'} border-white/10`
                : 'bg-white/95 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
              <span className={`text-[11px] sm:text-xs font-bold uppercase tracking-wider sm:tracking-widest truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {t.tvProgressLabel}
              </span>
              <span className="font-mono text-base sm:text-lg md:text-xl font-black text-emerald-400 tabular-nums shrink-0 whitespace-nowrap">
                {arrivedCount} / {totalCount} ({progressPercent}%)
              </span>
            </div>

            <div className={`h-2.5 w-full rounded-full overflow-hidden border ${isDark ? 'bg-black/30 border-white/10' : 'bg-slate-100 border-slate-200'}`}>
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500 transition-all duration-700"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {recentArrived.length > 0 && (
              <div className="flex items-center gap-2 overflow-hidden pt-1">
                <span className={`text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {t.tvRecentlyArrived}:
                </span>
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {recentArrived.map((s) => (
                    <img
                      key={s.zone}
                      src={`https://flagcdn.com/w40/${s.code.toLowerCase()}.png`}
                      alt={s.country}
                      title={s.country}
                      className="w-6 h-4 rounded-[3px] object-cover border border-white/15 flex-shrink-0"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Large remote-friendly Fullscreen button ONLY in ?tv=1 mode, hidden while fullscreen */}
        {isReceiverOnly && !isFullscreen && (
          <div className="max-w-7xl mx-auto mt-3 sm:mt-4 flex justify-end">
            <button
              ref={tvFsButtonRef}
              type="button"
              tabIndex={0}
              onClick={enterTvFullscreen}
              onKeyDown={handleTvFsKeyDown}
              aria-label={tvFsError || t.tvModeFullscreen}
              className={`inline-flex items-center gap-3 px-7 py-4 sm:px-9 sm:py-4 rounded-2xl border-2 font-black text-base sm:text-xl tracking-wide shadow-2xl transition-all duration-200 cursor-pointer max-w-full focus:outline-none focus:ring-4 focus:ring-offset-4 focus:scale-105 ${
                tvFsError
                  ? isDark
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 focus:ring-amber-400 focus:ring-offset-black'
                    : 'bg-amber-50 border-amber-500 text-amber-900 focus:ring-amber-500 focus:ring-offset-white'
                  : isDark
                    ? 'bg-blue-600 hover:bg-blue-500 border-blue-300/60 text-white shadow-blue-900/50 focus:ring-blue-300 focus:ring-offset-black'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-white shadow-slate-400/50 focus:ring-blue-500 focus:ring-offset-white'
              }`}
            >
              {tvFsError ? (
                <AlertCircle size={24} className="shrink-0" />
              ) : (
                <Maximize2 size={24} className="shrink-0" />
              )}
              <span className="truncate">{tvFsError || t.tvModeFullscreen}</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};

export default TvMode;
