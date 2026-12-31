import React from 'react';
import { Tv, Cast, Maximize2, X, StopCircle, MonitorSmartphone, Radio, Smartphone } from 'lucide-react';
import { AppTranslations } from '../types';

interface CastModalProps {
  isOpen: boolean;
  onClose: () => void;
  castSupported: boolean;
  isCasting: boolean;
  isConnecting: boolean;
  castError: string | null;
  onStartCast: () => void;
  onStopCast: () => void;
  onOpenFullscreenTv: () => void;
  t: AppTranslations;
  theme: 'dark' | 'light';
}

const CastModal: React.FC<CastModalProps> = ({
  isOpen,
  onClose,
  castSupported,
  isCasting,
  isConnecting,
  castError,
  onStartCast,
  onStopCast,
  onOpenFullscreenTv,
  t,
  theme,
}) => {
  if (!isOpen) return null;
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md rounded-3xl border p-6 shadow-2xl backdrop-blur-2xl ${
          isDark
            ? 'bg-slate-900/95 border-white/10 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 p-1.5 rounded-full transition-colors ${
            isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-3">
          <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-500">
            <Tv size={22} />
          </div>
          <div>
            <h2 className="text-lg font-black leading-tight">{t.castModalTitle}</h2>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.castModalSubtitle}
            </p>
          </div>
        </div>

        <div className="space-y-3 mt-5">
          {isCasting ? (
            <button
              onClick={onStopCast}
              className="w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-lg transition-colors"
            >
              <StopCircle size={18} />
              <span>{t.castStopBtn}</span>
            </button>
          ) : (
            <button
              onClick={onStartCast}
              disabled={!castSupported || isConnecting}
              className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors ${
                castSupported
                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                  : isDark
                    ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                    : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <Cast size={18} />
              <span>{isConnecting ? t.castConnecting : t.castDirectBtn}</span>
            </button>
          )}

          <button
            onClick={onOpenFullscreenTv}
            className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
            }`}
          >
            <Maximize2 size={18} />
            <span>{t.castMirrorBtn}</span>
          </button>

          {!castSupported && (
            <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t.castNotSupportedNote}
            </p>
          )}

          {castError && (
            <p className={`text-xs leading-relaxed rounded-xl p-3 border ${isDark ? 'bg-rose-950/40 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
              {castError}
            </p>
          )}
        </div>

        <div className={`mt-5 pt-4 border-t space-y-2.5 text-xs ${isDark ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
          <div className="flex items-start gap-2.5">
            <Radio size={14} className="text-blue-500 mt-0.5 flex-shrink-0" />
            <span>{t.castGuideChromecast}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <MonitorSmartphone size={14} className="text-emerald-500 mt-0.5 flex-shrink-0" />
            <span>{t.castGuideMiracast}</span>
          </div>
          <div className="flex items-start gap-2.5">
            <Smartphone size={14} className="text-amber-500 mt-0.5 flex-shrink-0" />
            <span>{t.castGuideAirplay}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CastModal;
