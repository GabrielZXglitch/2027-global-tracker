// Singleton AudioContext, Master Gain, Compressor, and AnalyserNode
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let compressor: DynamicsCompressorNode | null = null;
let analyser: AnalyserNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

export const initAudio = () => {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1.65; // Perceived loudness boost for mobile & TV speakers

      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, audioCtx.currentTime);
      compressor.knee.setValueAtTime(12, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(6, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.15, audioCtx.currentTime);

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;

      // Chain: Sound Sources -> masterGain -> compressor -> analyser -> destination
      masterGain.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return { audioCtx, analyser, inputNode: masterGain };
};

export const unlockAudio = async (): Promise<boolean> => {
  const { audioCtx: ctx } = initAudio();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
};

export const isAudioUnlocked = (): boolean => {
  return Boolean(audioCtx && audioCtx.state === 'running');
};

export const getAnalyser = () => analyser;

// --- Helper: Create White Noise Buffer (Lazy loaded) ---
const getNoiseBuffer = (ctx: AudioContext) => {
  if (!noiseBuffer) {
    const bufferSize = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  return noiseBuffer;
};

// --- Sound Effects ---

export const playCountdownBeep = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.45, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);

    osc.connect(gain);
    gain.connect(inputNode);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.17);
  } catch {
    // ignore
  }
};

export const playTick = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1350, ctx.currentTime);

    gain.gain.setValueAtTime(0.32, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);

    osc.connect(gain);
    gain.connect(inputNode);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.06);
  } catch {
    // ignore
  }
};

export const playSparkle = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      const freq = 1400 + Math.random() * 1900;
      osc.frequency.setValueAtTime(freq, now + i * 0.045);

      gain.gain.setValueAtTime(0, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.22, now + i * 0.045 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);

      osc.connect(gain);
      gain.connect(inputNode);

      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.23);
    }
  } catch {
    // ignore
  }
};

export const playWhoosh = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return;

    const buffer = getNoiseBuffer(ctx);
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    const now = ctx.currentTime;

    filter.frequency.setValueAtTime(350, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 1.1);

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.35);
    gain.gain.linearRampToValueAtTime(0, now + 1.2);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(inputNode);

    source.start(now);
    source.stop(now + 1.25);
  } catch {
    // ignore
  }
};

export const playPop = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buffer = getNoiseBuffer(ctx);

    // 1. Mid-low boom punch (audible on TV & phone speakers)
    const boomSource = ctx.createBufferSource();
    boomSource.buffer = buffer;

    const boomFilter = ctx.createBiquadFilter();
    boomFilter.type = 'lowpass';
    boomFilter.frequency.setValueAtTime(1400, now);
    boomFilter.frequency.exponentialRampToValueAtTime(180, now + 0.16);

    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.85, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    boomSource.connect(boomFilter);
    boomFilter.connect(boomGain);
    boomGain.connect(inputNode);

    boomSource.start(now);
    boomSource.stop(now + 0.19);

    // 2. Crisp mid-high crackle snap so smartphone speakers cut through clearly
    const crackleSource = ctx.createBufferSource();
    crackleSource.buffer = buffer;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.setValueAtTime(2200, now);
    crackleFilter.Q.value = 0.9;

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.55, now);
    crackleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    crackleSource.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(inputNode);

    crackleSource.start(now);
    crackleSource.stop(now + 0.12);
  } catch {
    // ignore
  }
};

export const playCelebrationSound = () => {
  try {
    const { audioCtx: ctx, inputNode } = initAudio();
    if (!ctx || !inputNode || ctx.state !== 'running') return false;

    const now = ctx.currentTime;

    // 1. Rich Major Fanfare Chord (C5, E5, G5, C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);

      gain.gain.setValueAtTime(0, now + i * 0.05);
      gain.gain.linearRampToValueAtTime(0.34, now + i * 0.05 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 3.6);

      osc.connect(gain);
      gain.connect(inputNode);

      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 3.7);
    });

    // 2. Initial Multi-Burst Fireworks Salvo
    playPop();
    window.setTimeout(() => {
      playPop();
      playSparkle();
    }, 180);
    window.setTimeout(() => {
      playPop();
      playSparkle();
    }, 450);

    return true;
  } catch {
    return false;
  }
};

export const playRandomEffect = () => {
  const r = Math.random();
  if (r < 0.45) playPop();
  else if (r < 0.82) playSparkle();
  else playWhoosh();
};
