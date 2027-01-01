import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import {
  TIMEZONES,
  TARGET_YEAR,
  LANGUAGES,
  TRANSLATIONS,
  Language,
  detectDeviceLanguage,
  getZoneArrivalUTC,
} from './constants';
import { TransitionStatus, CelebrationInsight, AppTranslations } from './types';
import TimeCard from './components/TimeCard';
import InsightPanel from './components/InsightPanel';
import Fireworks from './components/Fireworks';
import Background from './components/Background';
import Timeline from './components/Timeline';
import TvMode from './components/TvMode';
import CastModal, { CastAvailability } from './components/CastModal';
import { getCelebrationInsight } from './services/geminiService';
import { getPerformanceProfile } from './services/performanceService';
import {
  unlockAudio,
  playCelebrationSound,
  playCountdownBeep,
  playTick,
  playRandomEffect,
} from './services/audioService';
import { Globe, Timer, Search, LayoutGrid, List, MapPin, Sparkles, CheckCircle2, Clock, ChevronRight, Languages as LangIcon, Sun, Moon, Cast } from 'lucide-react';

interface PresentationConnectionLike {
  state?: string;
  send: (data: string) => void;
  close: () => void;
  terminate?: () => void;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: (() => void) | null;
  onterminate?: (() => void) | null;
}

interface PresentationAvailabilityLike {
  value: boolean;
  onchange: (() => void) | null;
}

interface PresentationRequestLike {
  start: () => Promise<PresentationConnectionLike>;
  getAvailability?: () => Promise<PresentationAvailabilityLike>;
}

type PresentationRequestCtor = new (urls: string | string[]) => PresentationRequestLike;

interface NavigatorWithPresentation extends Navigator {
  presentation?: {
    receiver?: {
      connectionList: Promise<{
        connections: PresentationConnectionLike[];
        onconnectionavailable: ((event: { connection: PresentationConnectionLike }) => void) | null;
      }>;
    };
  };
}

interface WindowWithPresentation extends Window {
  PresentationRequest?: PresentationRequestCtor;
}

const formatFullCountdownParts = (ms: number) => {
  if (ms <= 0) return { days: "00", hours: "00", minutes: "00", seconds: "00" };
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));

  const pad = (n: number) => n.toString().padStart(2, '0');
  return { 
    days: pad(days), 
    hours: pad(hours), 
    minutes: pad(minutes), 
    seconds: pad(seconds) 
  };
};

const App: React.FC = () => {
  const [now, setNow] = useState(new Date());
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [insight, setInsight] = useState<CelebrationInsight | null>(null);
  const [insightError, setInsightError] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [localStatus, setLocalStatus] = useState<TransitionStatus | null>(null);
  const [showFireworks, setShowFireworks] = useState(false);
  const lastAudioSecondRef = useRef<number>(-1);

  const hasCelebratedRef = useRef<boolean>(false);
  const pendingCelebrationAudioRef = useRef<boolean>(false);
  const fireworksTimerRef = useRef<number | null>(null);
  const isLocal2028Ref = useRef<boolean>(false);

  const performanceProfile = useMemo(() => getPerformanceProfile(), []);
  const reduceBlur = performanceProfile.reduceBlur;

  // Detect dedicated TV receiver launch (?tv=1)
  const [isTvReceiver] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('tv') === '1';
    } catch {
      return false;
    }
  });
  const [isTvMode, setIsTvMode] = useState(false);
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [isCasting, setIsCasting] = useState(false);
  const [isCastConnecting, setIsCastConnecting] = useState(false);
  const [castError, setCastError] = useState<string | null>(null);
  const [castLinkCopied, setCastLinkCopied] = useState(false);
  const presentationConnRef = useRef<PresentationConnectionLike | null>(null);
  const presentationReqRef = useRef<{ url: string; request: PresentationRequestLike } | null>(null);
  const castCopyTimerRef = useRef<number | null>(null);
  const castSupported = useMemo(() => {
    return typeof window !== 'undefined' && typeof (window as WindowWithPresentation).PresentationRequest === 'function';
  }, []);
  const [castAvailability, setCastAvailability] = useState<CastAvailability>(
    castSupported ? 'checking' : 'unsupported'
  );

  // Theme State (respect optional ?theme= param for TV receiver)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const paramTheme = new URLSearchParams(window.location.search).get('theme');
      if (paramTheme === 'light' || paramTheme === 'dark') return paramTheme;
    } catch {
      // ignore
    }
    return 'dark';
  });
  const isDark = theme === 'dark';

  // Language State: Automatically sync with device language (or ?lang= param on TV receiver)
  const [followDeviceLang, setFollowDeviceLang] = useState(() => {
    try {
      const paramLang = new URLSearchParams(window.location.search).get('lang');
      return !paramLang || !LANGUAGES.some((l) => l.code === paramLang);
    } catch {
      return true;
    }
  });
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const paramLang = new URLSearchParams(window.location.search).get('lang');
      if (paramLang && LANGUAGES.some((l) => l.code === paramLang)) {
        return paramLang as Language;
      }
    } catch {
      // ignore
    }
    return detectDeviceLanguage();
  });

  useEffect(() => {
    if (!followDeviceLang) return;
    const handleLanguageChange = () => {
      setLanguage(detectDeviceLanguage());
    };
    window.addEventListener('languagechange', handleLanguageChange);
    return () => window.removeEventListener('languagechange', handleLanguageChange);
  }, [followDeviceLang]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const t: AppTranslations = TRANSLATIONS[language];

  // Sync live theme/language changes to an active TV cast connection
  useEffect(() => {
    const conn = presentationConnRef.current;
    if (conn && isCasting) {
      try {
        conn.send(JSON.stringify({ type: 'sync', language, theme }));
      } catch {
        // ignore if connection closed
      }
    }
  }, [language, theme, isCasting]);

  // Listen for live sync messages when running as a Presentation API TV receiver
  useEffect(() => {
    const nav = navigator as NavigatorWithPresentation;
    const receiver = nav.presentation?.receiver;
    if (!receiver) return;

    const attach = (conn: PresentationConnectionLike) => {
      conn.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type?: string; language?: Language; theme?: 'dark' | 'light' };
          if (msg.type === 'sync') {
            if (msg.theme === 'dark' || msg.theme === 'light') {
              setTheme(msg.theme);
            }
            if (msg.language && LANGUAGES.some((l) => l.code === msg.language)) {
              setFollowDeviceLang(false);
              setLanguage(msg.language);
            }
          }
        } catch {
          // ignore invalid messages
        }
      };
    };

    receiver.connectionList
      .then((list) => {
        list.connections.forEach(attach);
        list.onconnectionavailable = (event) => attach(event.connection);
      })
      .catch(() => {});
  }, []);

  const buildTvUrl = useCallback(() => {
    const castUrl = new URL(window.location.pathname, window.location.origin);
    castUrl.searchParams.set('tv', '1');
    castUrl.searchParams.set('lang', language);
    castUrl.searchParams.set('theme', theme);
    return castUrl.toString();
  }, [language, theme]);

  // Clean up clipboard feedback timer on unmount
  useEffect(() => {
    return () => {
      if (castCopyTimerRef.current !== null) {
        window.clearTimeout(castCopyTimerRef.current);
      }
    };
  }, []);

  // Probe real Wi-Fi TV availability via Presentation API when CastModal opens
  useEffect(() => {
    if (!castModalOpen) return;
    if (!castSupported) {
      setCastAvailability('unsupported');
      return;
    }

    const PresentationRequestAPI = (window as WindowWithPresentation).PresentationRequest;
    if (!PresentationRequestAPI) {
      setCastAvailability('unsupported');
      return;
    }

    let cancelled = false;
    let availabilityRef: PresentationAvailabilityLike | null = null;

    setCastAvailability('checking');
    try {
      const targetUrl = buildTvUrl();
      const request =
        presentationReqRef.current && presentationReqRef.current.url === targetUrl
          ? presentationReqRef.current.request
          : new PresentationRequestAPI([targetUrl]);
      presentationReqRef.current = { url: targetUrl, request };

      if (typeof request.getAvailability === 'function') {
        request
          .getAvailability()
          .then((availability) => {
            if (cancelled) return;
            availabilityRef = availability;
            setCastAvailability(availability.value ? 'available' : 'unavailable');
            availability.onchange = () => {
              if (!cancelled) {
                setCastAvailability(availability.value ? 'available' : 'unavailable');
              }
            };
          })
          .catch(() => {
            if (!cancelled) setCastAvailability('unavailable');
          });
      } else {
        setCastAvailability('unavailable');
      }
    } catch {
      presentationReqRef.current = null;
      setCastAvailability('unavailable');
    }

    return () => {
      cancelled = true;
      if (availabilityRef) {
        availabilityRef.onchange = null;
      }
    };
  }, [castModalOpen, castSupported, buildTvUrl]);

  // Continuously unlock audio on any touch, click, pointer, or remote key press (Android/iOS/Smart TV)
  useEffect(() => {
    const handleGesture = async () => {
      const unlocked = await unlockAudio();
      if (unlocked && pendingCelebrationAudioRef.current && isLocal2028Ref.current) {
        pendingCelebrationAudioRef.current = false;
        playCelebrationSound();
      }
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('touchstart', handleGesture, { passive: true });
    window.addEventListener('click', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('touchstart', handleGesture);
      window.removeEventListener('click', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, []);

  // Clean up fireworks timer on unmount
  useEffect(() => {
    return () => {
      if (fireworksTimerRef.current !== null) {
        window.clearTimeout(fireworksTimerRef.current);
      }
    };
  }, []);

  // Update real-time clock
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Precompute exact NY 2028 arrival UTC and offset once per zone
  const zoneSchedule = useMemo(() => {
    return TIMEZONES.map((tz) => {
      const { arrivalUTC, offset } = getZoneArrivalUTC(tz.zone, tz.offset);
      return {
        ...tz,
        arrivalUTC,
        offset,
      };
    }).sort((a, b) => b.offset - a.offset || a.country.localeCompare(b.country));
  }, []);

  // Cache localized display names and Intl.DateTimeFormat instances per language for smooth 1s ticking
  const zoneDisplay = useMemo(() => {
    const locale = language === 'en' ? 'en-US' : language;
    let regionNames: Intl.DisplayNames | null = null;
    try {
      regionNames = new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      regionNames = null;
    }

    return zoneSchedule.map((tz) => {
      let baseName = tz.country;
      try {
        baseName = regionNames?.of(tz.code) || tz.country;
      } catch {
        baseName = tz.country;
      }
      const displayName = tz.subRegionKey
        ? `${baseName} (${t.subRegions[tz.subRegionKey]})`
        : baseName;

      let formatter: Intl.DateTimeFormat | null = null;
      try {
        formatter = new Intl.DateTimeFormat(locale, {
          timeZone: tz.zone,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        });
      } catch {
        formatter = null;
      }

      return {
        ...tz,
        displayName,
        formatter,
      };
    });
  }, [zoneSchedule, language, t]);

  // Calculate statuses for all tracked zones based on now
  const statuses = useMemo(() => {
    const nowMs = now.getTime();
    return zoneDisplay.map((tz) => {
      const localTimeStr = tz.formatter ? tz.formatter.format(now) : now.toISOString();
      const timeTo2028 = tz.arrivalUTC - nowMs;
      const isIn2028 = timeTo2028 <= 0;

      return {
        zone: tz.zone,
        country: tz.displayName,
        rawCountry: tz.country,
        code: tz.code,
        continent: tz.continent,
        cities: tz.cities,
        isIn2028,
        localTime: localTimeStr,
        timeTo2028,
        offset: tz.offset,
      } as TransitionStatus;
    });
  }, [now, zoneDisplay]);

  // Handle local timezone detection, precise countdown, and audio cues
  useEffect(() => {
    try {
      const userZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const formatter = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : language, {
        timeZone: userZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      const localTimeStr = formatter.format(now);
      const isIn2028 = now.getFullYear() >= TARGET_YEAR;

      const startOf2028Local = new Date(TARGET_YEAR, 0, 1, 0, 0, 0);
      const timeTo2028 = startOf2028Local.getTime() - now.getTime();
      const userOffset = -new Date().getTimezoneOffset();

      // --- AUDIO CUES ---
      if (timeTo2028 > 0 && timeTo2028 <= 60000) {
        const currentSecond = Math.ceil(timeTo2028 / 1000);

        if (currentSecond !== lastAudioSecondRef.current) {
          if (currentSecond <= 10) {
            playCountdownBeep();
          } else {
            playTick();
          }
          lastAudioSecondRef.current = currentSecond;
        }
      }

      isLocal2028Ref.current = isIn2028;

      setLocalStatus({
        zone: userZone,
        country: t.localHorizon,
        rawCountry: 'Local Horizon',
        code: 'UN',
        continent: '',
        cities: [],
        isIn2028,
        localTime: localTimeStr,
        timeTo2028,
        offset: userOffset
      });
    } catch {
      console.warn("Could not determine local timezone");
    }
  }, [now, language, t.localHorizon]);

  const handleDismissFireworks = useCallback(() => {
    if (fireworksTimerRef.current !== null) {
      window.clearTimeout(fireworksTimerRef.current);
      fireworksTimerRef.current = null;
    }
    setShowFireworks(false);
  }, []);

  // Trigger 20-second fireworks and celebration sound at midnight
  useEffect(() => {
    if (localStatus?.isIn2028) {
      if (!hasCelebratedRef.current) {
        hasCelebratedRef.current = true;
        setShowFireworks(true);

        const played = playCelebrationSound();
        if (!played) {
          pendingCelebrationAudioRef.current = true;
          unlockAudio().then((ok) => {
            if (ok && pendingCelebrationAudioRef.current && isLocal2028Ref.current) {
              pendingCelebrationAudioRef.current = false;
              playCelebrationSound();
            }
          });
        }

        if (fireworksTimerRef.current !== null) {
          window.clearTimeout(fireworksTimerRef.current);
        }
        fireworksTimerRef.current = window.setTimeout(() => {
          fireworksTimerRef.current = null;
          setShowFireworks(false);
        }, 20000);
      }
    } else {
      hasCelebratedRef.current = false;
      pendingCelebrationAudioRef.current = false;
      if (fireworksTimerRef.current !== null) {
        window.clearTimeout(fireworksTimerRef.current);
        fireworksTimerRef.current = null;
      }
      setShowFireworks(false);
    }
  }, [localStatus?.isIn2028]);

  // Random Atmospheric Sounds during Fireworks
  useEffect(() => {
    if (showFireworks) {
      const interval = window.setInterval(() => {
        if (Math.random() > 0.45) {
          playRandomEffect();
        }
      }, 650);
      return () => window.clearInterval(interval);
    }
  }, [showFireworks]);

  const handleCountryClick = useCallback(async (country: string) => {
    setSelectedCountry(country);
    setInsightError(null);
    setLoadingInsight(true);
    const selectedLangLabel = LANGUAGES.find(l => l.code === language)?.label || 'English';
    const result = await getCelebrationInsight(country, selectedLangLabel);
    setInsight(result.data);
    setInsightError(result.error);
    setLoadingInsight(false);
  }, [language]);

  const filteredStatuses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return statuses;
    return statuses.filter((s) =>
      s.country.toLowerCase().includes(q) ||
      s.rawCountry.toLowerCase().includes(q) ||
      s.zone.toLowerCase().includes(q) ||
      s.cities.some((c) => c.toLowerCase().includes(q))
    );
  }, [statuses, searchTerm]);

  const arrivedCountries = useMemo(() => filteredStatuses.filter(s => s.isIn2028), [filteredStatuses]);
  const upcomingCountries = useMemo(() => filteredStatuses.filter(s => !s.isIn2028), [filteredStatuses]);

  const stats = useMemo(() => {
    const in2028 = statuses.filter(s => s.isIn2028).length;
    return {
      in2028,
      remaining: statuses.length - in2028,
      next: statuses.find(s => !s.isIn2028)
    };
  }, [statuses]);

  // Breakdown for Hero Animation
  const countdownParts = localStatus 
    ? formatFullCountdownParts(localStatus.timeTo2028) 
    : { days: "00", hours: "00", minutes: "00", seconds: "00" };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const handleStartCast = useCallback(async () => {
    const PresentationRequestAPI = (window as WindowWithPresentation).PresentationRequest;
    if (!PresentationRequestAPI) {
      setCastError(t.castErrorUnsupported);
      return;
    }

    setCastError(null);
    setIsCastConnecting(true);

    try {
      const targetUrl = buildTvUrl();
      const request =
        presentationReqRef.current && presentationReqRef.current.url === targetUrl
          ? presentationReqRef.current.request
          : new PresentationRequestAPI([targetUrl]);
      presentationReqRef.current = { url: targetUrl, request };

      const connection = await request.start();

      presentationConnRef.current = connection;
      setIsCasting(true);
      setCastModalOpen(false);

      const handleDisconnect = () => {
        if (presentationConnRef.current === connection) {
          presentationConnRef.current = null;
        }
        setIsCasting(false);
      };

      connection.onclose = handleDisconnect;
      connection.onterminate = handleDisconnect;
    } catch (err) {
      const errName = (err as { name?: string })?.name;
      if (errName === 'AbortError') {
        // User closed the browser TV picker silently
        return;
      }
      if (errName === 'NotFoundError') {
        setCastAvailability('unavailable');
        setCastError(t.castErrorNoScreens);
        return;
      }
      if (errName === 'SecurityError' || errName === 'InvalidAccessError') {
        setCastError(t.castErrorBlocked);
        return;
      }
      if (errName === 'NotSupportedError') {
        setCastError(t.castErrorUnsupported);
        return;
      }
      if (errName === 'NotAllowedError') {
        return;
      }
      setCastError(t.castErrorMsg);
    } finally {
      setIsCastConnecting(false);
    }
  }, [
    buildTvUrl,
    t.castErrorMsg,
    t.castErrorNoScreens,
    t.castErrorBlocked,
    t.castErrorUnsupported,
  ]);

  const handleCopyTvLink = useCallback(async () => {
    const tvUrl = buildTvUrl();
    let copied = false;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(tvUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textArea = document.createElement('textarea');
        textArea.value = tvUrl;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textArea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCastLinkCopied(true);
      if (castCopyTimerRef.current !== null) {
        window.clearTimeout(castCopyTimerRef.current);
      }
      castCopyTimerRef.current = window.setTimeout(() => {
        setCastLinkCopied(false);
        castCopyTimerRef.current = null;
      }, 2500);
    }
  }, [buildTvUrl]);

  const handleStopCast = useCallback(() => {
    const conn = presentationConnRef.current;
    if (conn) {
      try {
        if (conn.terminate) conn.terminate();
        else conn.close();
      } catch {
        // ignore close errors
      }
      presentationConnRef.current = null;
    }
    setIsCasting(false);
    setCastModalOpen(false);
  }, []);

  const handleOpenFullscreenTv = useCallback(async () => {
    setCastModalOpen(false);
    setIsTvMode(true);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen is blocked
    }
  }, []);

  const handleExitTvMode = useCallback(async () => {
    setIsTvMode(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  // Show dedicated TV countdown ONLY when casting (?tv=1) or explicitly in TV Mode
  if (isTvReceiver || isTvMode) {
    return (
      <TvMode
        localStatus={localStatus}
        statuses={statuses}
        nextArrival={stats.next}
        countdownParts={countdownParts}
        formatParts={formatFullCountdownParts}
        showFireworks={showFireworks}
        onDismissFireworks={handleDismissFireworks}
        performanceProfile={performanceProfile}
        isReceiverOnly={isTvReceiver}
        onExit={handleExitTvMode}
        t={t}
        theme={theme}
      />
    );
  }

  return (
    <div className={`min-h-screen overflow-x-clip selection:bg-blue-500/30 relative ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
      <Background theme={theme} performanceProfile={performanceProfile} />
      {showFireworks && (
        <Fireworks
          title={t.fireworksTitle}
          dismissHint={t.fireworksDismissHint}
          onDismiss={handleDismissFireworks}
          performanceProfile={performanceProfile}
        />
      )}
      
      {/* GLASS HEADER */}
      <header className={`sticky top-0 z-40 ${reduceBlur ? '' : 'backdrop-blur-xl'} border-b transition-all duration-500 ${isDark ? `${reduceBlur ? 'bg-slate-950/90' : 'bg-black/10'} border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.1)]` : 'bg-white/95 border-slate-200 shadow-sm'}`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl flex items-center justify-center shadow-lg ring-1 transition-all bg-gradient-to-br from-blue-600 to-indigo-700 shadow-blue-900/20 ring-white/10 backdrop-blur-md">
              <Globe className="text-white w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h1 className={`text-base sm:text-xl font-black tracking-tight truncate bg-clip-text text-transparent ${isDark ? 'bg-gradient-to-r from-white to-slate-400' : 'bg-gradient-to-r from-slate-900 to-slate-600'}`}>
                {t.appTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 shrink-0">
            <div className={`hidden lg:flex items-center gap-5 text-sm font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-lg transition-colors ${isDark ? 'bg-white/5 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <div className="w-2 h-2 rounded-full animate-pulse bg-emerald-500"></div>
                  <span>{t.liveUpdates}</span>
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap">
                 <span className={isDark ? 'text-white' : 'text-slate-900'}>{stats.in2028}</span> {t.countriesIn2028}
                </div>
            </div>

            {/* Theme Toggle */}
            <button 
                onClick={toggleTheme}
                className={`p-2 rounded-lg transition-colors backdrop-blur-md shrink-0 ${isDark ? 'hover:bg-white/10 text-slate-400 hover:text-white' : 'bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 border border-slate-200 shadow-sm'}`}
                aria-label={t.toggleTheme}
            >
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Compact Language Selector (transparent native select prevents mobile overflow) */}
            <div className="relative group shrink-0">
                <div className={`flex items-center gap-1.5 cursor-pointer px-2 py-2 sm:px-2.5 rounded-lg transition-colors backdrop-blur-md border border-transparent ${isDark ? 'hover:bg-white/10 text-slate-200' : 'bg-white hover:bg-slate-50 border-slate-200 shadow-sm text-slate-900'}`}>
                    <LangIcon size={17} className={isDark ? 'text-slate-400 shrink-0' : 'text-slate-500 shrink-0'} />
                    <span className="text-xs font-bold uppercase sm:hidden">
                      {language}
                    </span>
                    <span className="hidden sm:inline text-sm font-medium whitespace-nowrap">
                      {followDeviceLang
                        ? `${t.autoLanguageLabel} (${LANGUAGES.find(l => l.code === language)?.label})`
                        : LANGUAGES.find(l => l.code === language)?.label}
                    </span>
                </div>
                <select 
                    aria-label={t.selectLanguage}
                    value={followDeviceLang ? 'auto' : language}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === 'auto') {
                        setFollowDeviceLang(true);
                        setLanguage(detectDeviceLanguage());
                      } else {
                        setFollowDeviceLang(false);
                        setLanguage(value as Language);
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                    <option value="auto" className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-900'}>
                        {t.autoLanguageLabel} ({LANGUAGES.find(l => l.code === language)?.label})
                    </option>
                    {LANGUAGES.map(lang => (
                        <option key={lang.code} value={lang.code} className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-900'}>
                            {lang.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* Cast to TV Button */}
            <button
                onClick={() => {
                  setCastError(null);
                  setCastModalOpen(true);
                }}
                className={`relative p-2 rounded-lg transition-colors backdrop-blur-md shrink-0 ${
                  isCasting
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : isDark
                      ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                      : 'bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 border border-slate-200 shadow-sm'
                }`}
                aria-label={isCasting ? t.castActiveLabel : t.castToTv}
                title={isCasting ? t.castActiveLabel : t.castToTv}
            >
                <Cast size={18} />
                {isCasting && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse ring-2 ring-slate-950" />
                )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-5 sm:py-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
          {/* LIQUID GLASS HERO CARD */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={`lg:col-span-2 relative overflow-hidden ${reduceBlur ? '' : 'backdrop-blur-xl'} rounded-3xl p-4 sm:p-6 md:p-8 border shadow-2xl group transition-all duration-500 ${isDark ? `${reduceBlur ? 'bg-slate-900/80' : 'bg-slate-900/30'} border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.3)]` : 'bg-white border-slate-200 shadow-[0_8px_30px_rgba(0,0,0,0.05)]'}`}>
            {/* Glossy sheen */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/30 via-transparent to-transparent pointer-events-none"></div>

            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 sm:px-4 sm:py-1.5 bg-blue-500/10 text-blue-500 rounded-full border border-blue-500/20 text-[10px] sm:text-xs font-bold uppercase tracking-wider sm:tracking-widest mb-3 sm:mb-4 backdrop-blur-md max-w-full">
                <Sparkles size={14} className="shrink-0" />
                <span className="truncate">{t.globalTransition}</span>
              </div>
              <h2 className={`text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black mb-2 tracking-tight leading-tight drop-shadow-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>{t.heroTitle}</h2>
              <p className={`max-w-lg text-sm sm:text-base mb-5 sm:mb-8 ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>{t.heroSubtitle}</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {localStatus && (
                  <div className={`min-w-0 ${reduceBlur ? '' : 'backdrop-blur-2xl'} p-3 sm:p-5 md:p-6 rounded-2xl border transition-all duration-500 shadow-lg ${
                    localStatus.isIn2028 
                      ? (isDark ? 'bg-emerald-950/45 border-emerald-500/30' : 'bg-emerald-50/20 border-emerald-100 shadow-emerald-500/10') 
                      : (isDark ? `${reduceBlur ? 'bg-slate-950/75' : 'bg-black/20'} border-white/10 hover:border-white/20` : 'bg-white border-slate-200 shadow-sm')
                  }`}>
                    <p className={`text-[11px] sm:text-xs uppercase tracking-widest font-bold mb-3 sm:mb-4 flex items-center gap-2 ${
                      localStatus.isIn2028 ? 'text-emerald-500' : (isDark ? 'text-slate-400' : 'text-slate-500')
                    }`}>
                      <MapPin size={14} className={`shrink-0 ${localStatus.isIn2028 ? "text-emerald-500" : "text-blue-500"}`} />
                      <span className="truncate">{t.localTime}</span>
                    </p>
                    
                    {/* ANIMATED COUNTDOWN DISPLAY */}
                    <div className="flex flex-col">
                        {localStatus.isIn2028 ? (
                           <span className="text-3xl sm:text-4xl md:text-6xl font-mono font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-emerald-400 to-emerald-600 animate-pop py-3 sm:py-4 break-words">
                             {t.happyNewYear}
                           </span>
                        ) : (
                           // Proportional Countdown Grid
                           <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5 sm:gap-3 md:gap-4 py-1 sm:py-2">
                               {/* Days */}
                               <div className={`min-w-0 flex flex-col items-center p-2 sm:p-3 md:p-4 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} shadow-lg ${isDark ? 'bg-slate-900/55 border-white/10' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                                   <span key={countdownParts.days} className={`text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-mono font-black tracking-tighter leading-none tabular-nums animate-slide-up block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                       {countdownParts.days}
                                   </span>
                                   <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-normal sm:tracking-widest mt-1 truncate max-w-full">{t.days}</span>
                               </div>

                               {/* Hours */}
                               <div className={`min-w-0 flex flex-col items-center p-2 sm:p-3 md:p-4 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} shadow-lg ${isDark ? 'bg-slate-900/55 border-white/10' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                                   <span key={countdownParts.hours} className={`text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-mono font-black tracking-tighter leading-none tabular-nums animate-slide-up block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                       {countdownParts.hours}
                                   </span>
                                   <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-normal sm:tracking-widest mt-1 truncate max-w-full">{t.hrs}</span>
                               </div>

                               {/* Minutes */}
                               <div className={`min-w-0 flex flex-col items-center p-2 sm:p-3 md:p-4 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} shadow-lg ${isDark ? 'bg-slate-900/55 border-white/10' : 'bg-slate-50 border-slate-200 shadow-sm'}`}>
                                   <span key={countdownParts.minutes} className={`text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-mono font-black tracking-tighter leading-none tabular-nums animate-slide-up block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                                       {countdownParts.minutes}
                                   </span>
                                   <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-normal sm:tracking-widest mt-1 truncate max-w-full">{t.min}</span>
                               </div>

                               {/* Seconds */}
                               <div className={`min-w-0 flex flex-col items-center p-2 sm:p-3 md:p-4 rounded-xl border ${reduceBlur ? '' : 'backdrop-blur-xl'} shadow-lg relative overflow-hidden ${isDark ? 'bg-gradient-to-b from-slate-900/55 to-amber-900/25 border-amber-500/20 shadow-amber-900/10' : 'bg-white border-amber-200 shadow-amber-100/50'}`}>
                                   <div className="absolute inset-0 bg-amber-500/5"></div>
                                   <span key={countdownParts.seconds} className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-mono font-black text-gradient-gold tracking-tighter leading-none tabular-nums animate-slide-up block relative z-10">
                                       {countdownParts.seconds}
                                   </span>
                                   <span className="text-[9px] sm:text-[10px] text-amber-500/80 font-bold uppercase tracking-normal sm:tracking-widest mt-1 truncate max-w-full relative z-10">{t.sec}</span>
                               </div>
                           </div>
                        )}
                    </div>

                    {!localStatus.isIn2028 && (
                      <div className={`mt-3 sm:mt-4 pt-3 sm:pt-4 border-t flex items-center gap-2 ${isDark ? 'border-white/5' : 'border-slate-200'}`}>
                        <Clock size={14} className="text-slate-500 shrink-0" />
                        <span key={localStatus.localTime} className={`text-xs font-mono animate-slide-up ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{localStatus.localTime}</span>
                      </div>
                    )}
                  </div>
                )}

                {stats.next && (
                  <div className={`min-w-0 ${reduceBlur ? '' : 'backdrop-blur-2xl'} p-4 sm:p-6 rounded-2xl border shadow-xl transition-all relative overflow-hidden group/next cursor-pointer ${isDark ? `${reduceBlur ? 'bg-blue-950/60' : 'bg-blue-600/10'} border-blue-500/10 hover:bg-blue-600/20` : 'bg-white border-blue-100 hover:border-blue-300 shadow-sm'}`} onClick={() => handleCountryClick(stats.next!.country)}>
                    {/* Decorative glow */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 blur-[50px] rounded-full pointer-events-none group-hover/next:bg-blue-500/20 transition-colors"></div>

                    <div className="relative z-10">
                      <div className="flex justify-between items-start gap-2 mb-3 sm:mb-4">
                        <p className="text-[11px] sm:text-xs text-blue-500 uppercase tracking-widest font-bold flex items-center gap-2 min-w-0">
                          <Timer size={14} className="shrink-0" />
                          <span className="truncate">{t.nextArrival}</span>
                        </p>
                        <div className={`p-1 rounded-full shrink-0 transition-colors backdrop-blur-md ${isDark ? 'bg-white/5 hover:bg-white/10' : 'bg-slate-50 hover:bg-slate-100 border border-slate-200'}`}>
                           <ChevronRight size={14} className="text-blue-400" />
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-5 min-w-0">
                        <div className={`w-12 h-9 sm:w-14 sm:h-10 rounded-md overflow-hidden shadow-lg border flex-shrink-0 relative ${isDark ? 'border-white/10' : 'border-slate-200 bg-white'}`}>
                           <img 
                              src={`https://flagcdn.com/w160/${stats.next.code.toLowerCase()}.png`}
                              alt={stats.next.country}
                              className="w-full h-full object-cover"
                           />
                           <div className="absolute inset-0 ring-1 ring-inset ring-black/10 rounded-md"></div>
                        </div>
                        <div className="min-w-0 flex-1">
                           <p className={`text-xl sm:text-2xl font-black truncate leading-none mb-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>{stats.next.country}</p>
                           <p className={`text-xs truncate font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{stats.next.zone}</p>
                        </div>
                      </div>

                      <div className={`flex flex-wrap items-end gap-x-2 gap-y-0.5 font-mono mb-4 ${isDark ? 'text-blue-200' : 'text-blue-600'}`}>
                         {(() => {
                           const parts = formatFullCountdownParts(stats.next.timeTo2028);
                           const displayTime = parts.days !== "00" 
                              ? `${parts.days}${t.dayShort} ${parts.hours}${t.hourShort} ${parts.minutes}${t.minuteShort}` 
                              : `${parts.hours}:${parts.minutes}:${parts.seconds}`;
                           
                           return (
                             <span className={`text-2xl sm:text-3xl font-bold tabular-nums tracking-tight animate-tick whitespace-nowrap ${isDark ? 'text-white' : 'text-slate-900'}`}>
                               {displayTime}
                             </span>
                           );
                         })()}
                         <span className="mb-1 text-xs font-bold uppercase tracking-wider opacity-60">{t.remaining}</span>
                      </div>

                      <div className="mt-auto">
                        <div className={`h-1.5 w-full rounded-full overflow-hidden border ${isDark ? 'bg-slate-900/50 border-white/5' : 'bg-slate-100 border-slate-200'}`}>
                           <div className="h-full bg-gradient-to-r from-blue-600 to-indigo-400 animate-pulse-slow" style={{ width: '65%' }}></div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            {/* Subtle glow effects behind hero */}
            <div className={`absolute top-0 right-0 w-[500px] h-[500px] blur-[120px] rounded-full pointer-events-none ${isDark ? 'bg-blue-600/10' : 'bg-blue-200/20'}`}></div>
            <div className={`absolute bottom-0 left-0 w-[400px] h-[400px] blur-[100px] rounded-full pointer-events-none ${isDark ? 'bg-indigo-600/10' : 'bg-indigo-200/20'}`}></div>
          </motion.div>

          {/* LIQUID GLASS STATUS PANEL */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className={`${reduceBlur ? '' : 'backdrop-blur-xl'} rounded-3xl p-4 sm:p-6 border flex flex-col justify-between shadow-xl ${isDark ? `${reduceBlur ? 'bg-slate-900/80' : 'bg-slate-900/30'} border-white/10` : 'bg-white border-slate-200 shadow-[0_8px_30px_rgba(0,0,0,0.05)]'}`}>
            <div>
              <h3 className={`text-lg font-bold mb-4 ${isDark ? 'text-white' : 'text-slate-900'}`}>{t.globalStatus}</h3>
              <div className="space-y-3 sm:space-y-4">
                <div className={`flex justify-between items-center gap-3 p-3 rounded-xl border backdrop-blur-md ${isDark ? 'bg-white/5 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className={`text-sm truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t.countriesIn2028}</span>
                  <span className="text-xl font-bold text-emerald-500 animate-pop shrink-0 tabular-nums" key={stats.in2028}>{stats.in2028}</span>
                </div>
                <div className={`flex justify-between items-center gap-3 p-3 rounded-xl border backdrop-blur-md ${isDark ? 'bg-white/5 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}>
                  <span className={`text-sm truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t.remainingCount}</span>
                  <span className="text-xl font-bold text-blue-500 animate-pop" key={stats.remaining}>{stats.remaining}</span>
                </div>
              </div>
            </div>

            <div className="mt-8">
              <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                {t.disclaimer}
              </p>
              <button 
                onClick={() => handleCountryClick(stats.next?.country || 'Kiribati')}
                className={`w-full py-3 font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg backdrop-blur-sm ${isDark ? 'bg-white text-black hover:bg-slate-200 shadow-white/5' : 'bg-slate-900 text-white hover:bg-slate-800 shadow-slate-900/20'}`}
              >
                {t.learnTraditions}
              </button>
            </div>
          </motion.div>
        </div>

        {/* TIMELINE COMPONENT */}
        <Timeline 
          timezones={TIMEZONES}
          currentTime={now.getTime()}
          statuses={statuses}
          t={t}
          theme={theme}
        />

        {/* Search & View Controls */}
        <div className={`flex items-center gap-2 sm:gap-4 mb-6 sm:mb-8 justify-between sticky top-16 sm:top-20 z-30 p-2 rounded-2xl backdrop-blur-xl border transition-colors shadow-lg ${isDark ? 'bg-black/20 border-white/10 shadow-black/10' : 'bg-white/90 border-slate-200 shadow-sm'}`}>
          <div className="relative min-w-0 flex-1 md:max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
            <input 
              type="text" 
              placeholder={t.searchPlaceholder}
              className={`w-full border rounded-xl py-2.5 sm:py-3 pl-10 sm:pl-12 pr-3 sm:pr-4 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all placeholder:text-slate-600 ${isDark ? 'bg-slate-900/60 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900 focus:bg-white'}`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className={`flex items-center gap-1 sm:gap-2 p-1 rounded-xl border shrink-0 ${isDark ? 'bg-slate-900/60 border-white/10' : 'bg-white border-slate-200'}`}>
            <button 
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? (isDark ? 'bg-white text-black shadow-lg' : 'bg-slate-100 text-slate-900 shadow-inner') : 'text-slate-400 hover:text-slate-500'}`}
            >
              <LayoutGrid size={18} />
            </button>
            <button 
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? (isDark ? 'bg-white text-black shadow-lg' : 'bg-slate-100 text-slate-900 shadow-inner') : 'text-slate-400 hover:text-slate-500'}`}
            >
              <List size={18} />
            </button>
          </div>
        </div>

        <div className="space-y-12">
          {/* Section: Arrived in 2028 */}
          {arrivedCountries.length > 0 && (
            <motion.section 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="animate-in fade-in slide-in-from-bottom-4 duration-500"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-emerald-500/20 rounded-lg text-emerald-500 border border-emerald-500/20 backdrop-blur-sm">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h2 className={`text-2xl font-bold leading-none ${isDark ? 'text-white' : 'text-slate-900'}`}>{t.welcome}</h2>
                  <p className="text-sm text-slate-500 mt-1">{arrivedCountries.length} {t.celebrating}</p>
                </div>
              </div>
              <div className={viewMode === 'grid' 
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" 
                : "space-y-3"
              }>
                {arrivedCountries.map((s) => (
                  <TimeCard 
                    key={s.zone} 
                    status={s} 
                    onClick={handleCountryClick}
                    isSelected={selectedCountry === s.country}
                    isNext={s.zone === stats.next?.zone}
                    variant={viewMode}
                    t={t}
                    theme={theme}
                    reduceBlur={reduceBlur}
                  />
                ))}
              </div>
            </motion.section>
          )}

          {/* Section: Counting Down */}
          {upcomingCountries.length > 0 && (
            <motion.section 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100"
            >
              <div className="flex items-center gap-3 mb-6">
                 <div className="p-2 bg-blue-500/20 rounded-lg text-blue-500 border border-blue-500/20 backdrop-blur-sm">
                  <Clock size={24} />
                </div>
                <div>
                  <h2 className={`text-2xl font-bold leading-none ${isDark ? 'text-white' : 'text-slate-900'}`}>{t.countdownTitle}</h2>
                  <p className="text-sm text-slate-500 mt-1">{upcomingCountries.length} {t.awaiting}</p>
                </div>
              </div>
              <div className={viewMode === 'grid' 
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" 
                : "space-y-3"
              }>
                {upcomingCountries.map((s) => (
                  <TimeCard 
                    key={s.zone} 
                    status={s} 
                    onClick={handleCountryClick}
                    isSelected={selectedCountry === s.country}
                    isNext={s.zone === stats.next?.zone}
                    variant={viewMode}
                    t={t}
                    theme={theme}
                    reduceBlur={reduceBlur}
                  />
                ))}
              </div>
            </motion.section>
          )}

          {filteredStatuses.length === 0 && (
            <div className={`text-center py-20 rounded-3xl border border-dashed ${isDark ? 'bg-slate-900/20 border-white/5' : 'bg-white border-slate-300'}`}>
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${isDark ? 'bg-white/5' : 'bg-slate-100'}`}>
                <Search className="text-slate-500" />
              </div>
              <p className="text-slate-400 font-medium">{t.noResults}</p>
            </div>
          )}
        </div>
      </main>

      <InsightPanel 
        insight={insight} 
        error={insightError}
        loading={loadingInsight} 
        onClose={() => {
          setInsight(null);
          setInsightError(null);
          setSelectedCountry(null);
        }}
        t={t}
        theme={theme}
      />

      <CastModal
        isOpen={castModalOpen}
        onClose={() => setCastModalOpen(false)}
        castSupported={castSupported}
        castAvailability={castAvailability}
        isCasting={isCasting}
        isConnecting={isCastConnecting}
        castError={castError}
        castLinkCopied={castLinkCopied}
        onStartCast={handleStartCast}
        onStopCast={handleStopCast}
        onOpenFullscreenTv={handleOpenFullscreenTv}
        onCopyTvLink={handleCopyTvLink}
        t={t}
        theme={theme}
      />

      <footer className={`mt-14 sm:mt-20 border-t py-8 sm:py-12 px-4 backdrop-blur-xl relative z-10 ${isDark ? 'border-white/5 bg-slate-950/60' : 'border-slate-200 bg-white/70'}`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-8">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className={`p-2.5 sm:p-3 rounded-2xl shrink-0 ${isDark ? 'bg-white/5' : 'bg-white shadow-sm border border-slate-200'}`}>
              <Globe className="text-slate-400" size={24} />
            </div>
            <div>
              <p className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{t.appTitle}</p>
              <p className="text-sm text-slate-500 font-medium">{t.footerText}</p>
            </div>
          </div>
          <div className="text-sm text-slate-600 text-center md:text-right">
            <p>© {new Date().getFullYear()} Global Horizons. {t.poweredBy}</p>
            <p className="mt-1">{t.disclaimer}</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;