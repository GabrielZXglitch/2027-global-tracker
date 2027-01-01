import React from 'react';
import { Tv, Cast, Maximize2, X, StopCircle, MonitorSmartphone, Radio, Smartphone, CheckCircle2, Loader2, Link2, Check, Globe } from 'lucide-react';
import { AppTranslations } from '../types';

export type CastAvailability = 'checking' | 'available' | 'unavailable' | 'unsupported';

interface CastModalProps {
  isOpen: boolean;
  onClose: () => void;
  castSupported: boolean;
  castAvailability: CastAvailability;
  isCasting: boolean;
  isConnecting: boolean;
  castError: string | null;
  castLinkCopied: boolean;
  onStartCast: () => void;
  onStopCast: () => void;
  onOpenFullscreenTv: () => void;
  onCopyTvLink: () => void;
  t: AppTranslations;
  theme: 'dark' | 'light';
}

const CastModal: React.FC<CastModalProps> = ({
  isOpen,
  onClose,
  castSupported,
  castAvailability,
  isCasting,
  isConnecting,
  castError,
  castLinkCopied,
  onStartCast,
  onStopCast,
  onOpenFullscreenTv,
  onCopyTvLink,
  t,
  theme,
}) => {
  if (!isOpen) return null;
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl sm:rounded-3xl border p-4 sm:p-6 shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'bg-slate-900/95 border-white/10 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className={`absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 rounded-full transition-colors ${
            isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-3 pr-8">
          <div className="p-2 sm:p-2.5 rounded-xl bg-blue-500/20 text-blue-500 shrink-0">
            <Tv size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black leading-tight">{t.castModalTitle}</h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.castModalSubtitle}
            </p>
          </div>
        </div>

        {/* Live network discovery status via Presentation API */}
        {castSupported && !isCasting && (
          <div
            className={`mt-3 flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${
              castAvailability === 'available'
                ? isDark
                  ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : isDark
                  ? 'bg-white/5 border-white/10 text-slate-300'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {castAvailability === 'checking' ? (
              <Loader2 size={14} className="animate-spin mt-0.5 shrink-0" />
            ) : castAvailability === 'available' ? (
              <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
            ) : (
              <Radio size={14} className="mt-0.5 shrink-0 opacity-70" />
            )}
            <span>
              {castAvailability === 'checking'
                ? t.castScanning
                : castAvailability === 'available'
                  ? t.castDevicesFound
                  : t.castNoDevicesFound}
            </span>
          </div>
        )}

        <div className="space-y-2.5 mt-4">
          {isCasting ? (
            <button
              onClick={onStopCast}
              className="w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-lg transition-colors"
            >
              <StopCircle size={18} className="shrink-0" />
              <span>{t.castStopBtn}</span>
            </button>
          ) : (
            <>
              {castAvailability === 'available' ? (
                <>
                  <button
                    onClick={onStartCast}
                    disabled={!castSupported || isConnecting}
                    className="w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors bg-blue-600 hover:bg-blue-500 text-white"
                  >
                    <Cast size={18} className="shrink-0" />
                    <span className="truncate">{isConnecting ? t.castConnecting : t.castDirectBtn}</span>
                  </button>
                  <button
                    onClick={onOpenFullscreenTv}
                    className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors ${
                      isDark
                        ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
                    }`}
                  >
                    <Maximize2 size={18} className="shrink-0" />
                    <span>{t.castMirrorBtn}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={onOpenFullscreenTv}
                    className="w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition-colors"
                  >
                    <Maximize2 size={18} className="shrink-0" />
                    <span>{t.castMirrorBtn}</span>
                  </button>
                  <button
                    onClick={onStartCast}
                    disabled={!castSupported || isConnecting}
                    className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors ${
                      castSupported
                        ? isDark
                          ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                        : isDark
                          ? 'bg-white/5 text-slate-500 border-white/10 cursor-not-allowed'
                          : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <Cast size={17} className="shrink-0" />
                    <span className="truncate">{isConnecting ? t.castConnecting : t.castDirectBtn}</span>
                  </button>
                </>
              )}
            </>
          )}

          <button
            onClick={onCopyTvLink}
            className={`w-full py-2.5 px-4 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 border transition-colors ${
              castLinkCopied
                ? isDark
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : isDark
                  ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            {castLinkCopied ? <Check size={16} className="shrink-0" /> : <Link2 size={16} className="shrink-0" />}
            <span>{castLinkCopied ? t.castCopiedTvLink : t.castCopyTvLink}</span>
          </button>

          {!castSupported && (
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.castNotSupportedNote}
            </p>
          )}

          {castError && (
            <p className={`text-xs leading-relaxed rounded-xl p-3 border ${isDark ? 'bg-amber-950/40 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
              {castError}
            </p>
          )}
        </div>

        <div className={`mt-5 pt-4 border-t space-y-2.5 text-xs ${isDark ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
          <div className="flex items-start gap-2.5">
            <Globe size={14} className="text-sky-400 mt-0.5 shrink-0" />
            <span>{t.castGuideTvBrowser}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <MonitorSmartphone size={14} className="text-emerald-500 mt-0.5 shrink-0" />
            <span>{t.castGuideMiracast}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Smartphone size={14} className="text-amber-500 mt-0.5 shrink-0" />
            <span>{t.castGuideAirplay}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Radio size={14} className="text-blue-500 mt-0.5 shrink-0" />
            <span>{t.castGuideChromecast}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CastModal;
