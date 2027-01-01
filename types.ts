export type SubRegionKey =
  | 'east'
  | 'central'
  | 'mountain'
  | 'west'
  | 'alaska'
  | 'hawaii'
  | 'chatham'
  | 'azores'
  | 'manaus'
  | 'noronha'
  | 'acre'
  | 'perth'
  | 'adelaide'
  | 'darwin'
  | 'brisbane'
  | 'kaliningrad'
  | 'yekaterinburg'
  | 'novosibirsk'
  | 'vladivostok'
  | 'kamchatka'
  | 'vancouver'
  | 'edmonton'
  | 'winnipeg'
  | 'toronto'
  | 'halifax'
  | 'stJohns'
  | 'tijuana'
  | 'cancun'
  | 'makassar'
  | 'jayapura'
  | 'canary'
  | 'saoPaulo';

export interface TimeZoneData {
  zone: string;
  country: string;
  code: string; // ISO 3166-1 alpha-2 country code
  continent: string;
  offset: number; // nominal offset in minutes (computed accurately at runtime for NY 2028)
  cities: string[];
  subRegionKey?: SubRegionKey;
}

export interface TransitionStatus {
  zone: string;
  country: string; // localized display name
  rawCountry: string; // original English reference name
  code: string;
  continent: string;
  cities: string[];
  isIn2028: boolean;
  localTime: string;
  timeTo2028: number; // in milliseconds (negative if already in 2028)
  offset: number; // exact offset in minutes at NY 2028
}

export interface CelebrationInsight {
  country: string;
  tradition: string;
  greeting: string;
  funFact: string;
}

export interface AppTranslations {
  appTitle: string;
  liveUpdates: string;
  countriesIn2028: string;
  heroTitle: string;
  heroSubtitle: string;
  globalTransition: string;
  localTime: string;
  localHorizon: string;
  happyNewYear: string;
  fireworksTitle: string;
  fireworksDismissHint: string;
  in2028: string;
  days: string;
  hrs: string;
  min: string;
  sec: string;
  hourShort: string;
  minuteShort: string;
  nextArrival: string;
  nextBadge: string;
  remaining: string;
  globalStatus: string;
  remainingCount: string;
  learnTraditions: string;
  addToCalendar: string;
  searchPlaceholder: string;
  welcome: string;
  celebrating: string;
  countdownTitle: string;
  awaiting: string;
  noResults: string;
  footerText: string;
  poweredBy: string;
  disclaimer: string;
  cardLocalTime: string;
  cardStatus: string;
  cardCountdown: string;
  cardLive: string;
  cardToGo: string;
  insightTitle: string;
  insightCountry: string;
  insightGreeting: string;
  insightTradition: string;
  insightFunFact: string;
  insightGenerated: string;
  dayShort: string;
  timelineTitle: string;
  timelineSubtitle: string;
  zones: string;
  toggleTheme: string;
  selectLanguage: string;
  calendarEventTitle: string;
  calendarEventDesc: string;
  autoLanguageLabel: string;
  castToTv: string;
  castModalTitle: string;
  castModalSubtitle: string;
  castDirectBtn: string;
  castStopBtn: string;
  castConnecting: string;
  castActiveLabel: string;
  castMirrorBtn: string;
  castScanning: string;
  castDevicesFound: string;
  castNoDevicesFound: string;
  castNotSupportedNote: string;
  castErrorMsg: string;
  castErrorNoScreens: string;
  castErrorBlocked: string;
  castErrorUnsupported: string;
  castCopyTvLink: string;
  castCopiedTvLink: string;
  castGuideChromecast: string;
  castGuideMiracast: string;
  castGuideAirplay: string;
  castGuideTvBrowser: string;
  tvModeExit: string;
  tvModeFullscreen: string;
  tvFullscreenUnsupported: string;
  tvFullscreenBlocked: string;
  tvRecentlyArrived: string;
  tvLocalCountdown: string;
  tvProgressLabel: string;
  tvAllArrived: string;
  tvCastBadge: string;
  subRegions: Record<SubRegionKey, string>;
}
