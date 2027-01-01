export type PerformanceTier = 'low' | 'medium' | 'high';

export interface PerformanceProfile {
  tier: PerformanceTier;
  isSmartTv: boolean;
  isMobileOrTablet: boolean;
  reduceBlur: boolean;
  fireworksMaxDpr: number;
  fireworksParticlesPerBurst: number;
  fireworksMaxParticles: number;
  fireworksMaxRockets: number;
  fireworksSpawnChance: number;
  fireworksTargetFps: number;
  bgMaxDpr: number;
  bgStarCount: number;
  bgSparkCount: number;
  bgEnableAurora: boolean;
  bgEnableMeteors: boolean;
  bgTargetFps: number;
}

interface NavigatorWithHardware extends Navigator {
  deviceMemory?: number;
}

const SMART_TV_UA_REGEX =
  /tizen|web0s|webos|smart-tv|smarttv|bravia|aft[a-z0-9]|crkey|roku|hisense|tcl|viera|netcast|googletv|android tv|philips|sharp|toshiba|tv safari|dtv/i;

const MOBILE_UA_REGEX = /android|iphone|ipad|ipod|mobile|tablet/i;

export const getPerformanceProfile = (overrideTier?: PerformanceTier): PerformanceProfile => {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as NavigatorWithHardware;
  const ua = nav.userAgent || '';
  const cores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 4;
  const memory = typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : null;

  const isSmartTv = SMART_TV_UA_REGEX.test(ua);
  const isMobileOrTablet = !isSmartTv && (MOBILE_UA_REGEX.test(ua) || (typeof window !== 'undefined' && window.innerWidth < 1024));

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let tier: PerformanceTier = overrideTier || 'medium';

  if (!overrideTier) {
    if (prefersReducedMotion) {
      tier = 'low';
    } else if (isSmartTv) {
      // Most Smart TV browsers (Samsung Tizen, LG webOS, entry Android TV) throttle heavy canvas + blur
      if (cores >= 8 && (memory === null || memory >= 4)) {
        tier = 'high';
      } else if (cores >= 6 && (memory === null || memory >= 3)) {
        tier = 'medium';
      } else {
        tier = 'low';
      }
    } else if (isMobileOrTablet) {
      if (cores <= 4 || (memory !== null && memory <= 3)) {
        tier = 'low';
      } else if (cores >= 8 && (memory === null || memory >= 6)) {
        tier = 'high';
      } else {
        tier = 'medium';
      }
    } else {
      // Desktop / Laptop
      if (cores <= 2 || (memory !== null && memory <= 2)) {
        tier = 'low';
      } else if (cores >= 8 && (memory === null || memory >= 8)) {
        tier = 'high';
      } else {
        tier = 'medium';
      }
    }
  }

  if (tier === 'low') {
    return {
      tier: 'low',
      isSmartTv,
      isMobileOrTablet,
      reduceBlur: true,
      fireworksMaxDpr: 1,
      fireworksParticlesPerBurst: 22,
      fireworksMaxParticles: 110,
      fireworksMaxRockets: 3,
      fireworksSpawnChance: 0.035,
      fireworksTargetFps: 30,
      bgMaxDpr: 1,
      bgStarCount: 45,
      bgSparkCount: 12,
      bgEnableAurora: false,
      bgEnableMeteors: false,
      bgTargetFps: 30,
    };
  }

  if (tier === 'medium') {
    return {
      tier: 'medium',
      isSmartTv,
      isMobileOrTablet,
      reduceBlur: isSmartTv,
      fireworksMaxDpr: 1.15,
      fireworksParticlesPerBurst: 34,
      fireworksMaxParticles: 185,
      fireworksMaxRockets: 5,
      fireworksSpawnChance: 0.048,
      fireworksTargetFps: 60,
      bgMaxDpr: 1.25,
      bgStarCount: 85,
      bgSparkCount: 22,
      bgEnableAurora: true,
      bgEnableMeteors: true,
      bgTargetFps: 45,
    };
  }

  return {
    tier: 'high',
    isSmartTv,
    isMobileOrTablet,
    reduceBlur: false,
    fireworksMaxDpr: 1.25,
    fireworksParticlesPerBurst: 48,
    fireworksMaxParticles: 280,
    fireworksMaxRockets: 6,
    fireworksSpawnChance: 0.06,
    fireworksTargetFps: 60,
    bgMaxDpr: 1.5,
    bgStarCount: 130,
    bgSparkCount: 34,
    bgEnableAurora: true,
    bgEnableMeteors: true,
    bgTargetFps: 60,
  };
};
