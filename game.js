import * as THREE from 'three';

/* ==========================================================================
   TSUNAMI BLOCK TYCOON
   A zero-build Three.js game. Everything visual is procedural (canvas + Web Audio).
   ========================================================================== */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const SAVE_KEY = 'tsunami-block-tycoon-save-v1';
const SAVE_VERSION = 1;

const RARITIES = [
  {
    id: 'common', name: 'Common', rate: 5, color: '#9ca3af', css: '#aeb6bf', accent: '#c9a27a',
    carrySlow: 0.04, beam: 0.13, glow: 0.14, emoji: '🪨', blurb: 'Dirt & cobblestone',
  },
  {
    id: 'rare', name: 'Rare', rate: 25, color: '#3b82f6', css: '#58a0ff', accent: '#93c5fd',
    carrySlow: 0.10, beam: 0.21, glow: 0.32, emoji: '🔷', blurb: 'Iron & lapis lazuli',
  },
  {
    id: 'epic', name: 'Epic', rate: 100, color: '#a855f7', css: '#b96dff', accent: '#e9d5ff',
    carrySlow: 0.16, beam: 0.3, glow: 0.55, emoji: '🔮', blurb: 'Gold & amethyst',
  },
  {
    id: 'legendary', name: 'Legendary', rate: 500, color: '#22d3ee', css: '#39e2f5', accent: '#fbbf24',
    carrySlow: 0.22, beam: 0.38, glow: 0.75, emoji: '💎', blurb: 'Diamond & emerald',
  },
  {
    id: 'mythic', name: 'Mythic', rate: 2500, color: '#ff3b5c', css: '#ff506b', accent: '#ffb347',
    carrySlow: 0.28, beam: 0.48, glow: 1.0, emoji: '❤️‍🔥', blurb: 'Netherite & ruby',
  },
  {
    id: 'secret', name: 'Secret', rate: 15000, color: '#ff4df0', css: '#ff7df3', accent: '#5ef2ff',
    carrySlow: 0.35, beam: 0.6, glow: 1.25, emoji: '🌌', blurb: 'Glitch & cosmic bedrock',
  },
];

const ZONES = [
  {
    id: 0, name: 'Sunny Shallows', short: 'SHALLOWS', from: 0, to: 60, color: '#38bdf8',
    tagline: 'Common grounds', odds: [0.80, 0.17, 0.03, 0.0, 0.0, 0.0],
  },
  {
    id: 1, name: 'Iron Trench', short: 'IRON TRENCH', from: 60, to: 120, color: '#5b9bff',
    tagline: 'Rare finds', odds: [0.50, 0.38, 0.10, 0.02, 0.0, 0.0],
  },
  {
    id: 2, name: 'Amethyst Ridge', short: 'AMETHYST RIDGE', from: 120, to: 180, color: '#c084fc',
    tagline: 'Epic finds', odds: [0.20, 0.45, 0.28, 0.065, 0.005, 0.0],
  },
  {
    id: 3, name: 'Diamond Deep', short: 'DIAMOND DEEP', from: 180, to: 240, color: '#2fe0f2',
    tagline: 'Legendary finds', odds: [0.05, 0.20, 0.40, 0.28, 0.07, 0.0],
  },
  {
    id: 4, name: 'Cosmic Abyss', short: 'COSMIC ABYSS', from: 240, to: 300, color: '#ff7ab8',
    tagline: 'Mythic + Secret finds', odds: [0.0, 0.04, 0.20, 0.36, 0.30, 0.10],
  },
];

// World layout — the Safe Base is a tight 34 x 22 pad (x -17..17, z -9.5..12.5)
const SAFE_Z = -9.0;
const BASE_X = 16.8;                 // playable half-width inside the slab edge (17.0)
const BASE_Z_MAX = 11.8;             // playable back edge inside the slab (12.5)
const BASE_HALF_W = 17.0;            // green slab half-width
const BASE_Z_NEAR = -9.5;            // slab front edge (meets the runway)
const BASE_Z_FAR = 12.5;             // slab back edge
const CORRIDOR_HALF_W = 10.2;
const BUNKER_BACK_X = 14.0;
const CORRIDOR_END_Z = -299.0;
const WAVE_START_Z = -320;
const WAVE_STOP_Z = -9.6;
const SPAWN_POINT = new THREE.Vector3(0, 0, 9.0);
const SPEED_PAD = { x: -8.9, z: 6.9, r: 2.05 };
const PEDESTAL_POSITIONS = [
  { x: -13.8, z: 1.8 }, { x: -9.2, z: 1.8 }, { x: -4.6, z: 1.8 },
  { x: 4.6, z: 1.8 }, { x: 9.2, z: 1.8 }, { x: 13.8, z: 1.8 },
];
const BUNKERS = [
  { z: -54, side: 1 }, { z: -100, side: -1 }, { z: -146, side: 1 },
  { z: -192, side: -1 }, { z: -238, side: 1 }, { z: -282, side: -1 },
].map((b, i) => ({
  ...b, id: i, zMin: b.z - 3.0, zMax: b.z + 3.0, openMin: b.z - 3.45, openMax: b.z + 3.45,
}));

// Speed progression
const MAX_SPEED_LEVEL = 15;
const BASE_SPEED = 10.0;
const SPEED_PER_LEVEL = 0.85;

function speedBase(level = state.speedLevel) {
  return BASE_SPEED + (level - 1) * SPEED_PER_LEVEL;
}
function carryPenaltyFactor(level = state.speedLevel) {
  return Math.max(0.2, 1 - 0.09 * (level - 1));
}
function speedUpgradeCost(level = state.speedLevel) {
  if (level >= MAX_SPEED_LEVEL) return Infinity;
  return Math.round(100 * Math.pow(1.58, level - 1));
}

// Timings (seconds — always real wall-clock seconds, independent of frame rate)
const WAVE_WARNING_TIME = 6.0;    // siren lead time before the wave launches
const WAVE_BASE_SPEED = 25.0;    // m/s, creeps up slightly every wave
const WAVE_IDLE_FIRST = 25.0;    // build phase before the first tsunami
const WAVE_IDLE = 22.0;          // breathing room between waves
const WAVE_DISSOLVE_TIME = 2.0;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function formatMoney(value) {
  const n = Math.max(0, Math.floor(value));
  return '$' + n.toLocaleString('en-US');
}
function formatRate(rate) {
  return '$' + rate.toLocaleString('en-US') + '/sec';
}
function formatCash(value) {
  return '$' + Math.max(0, Math.floor(value)).toLocaleString('en-US');
}
function distanceLabel(z) {
  return Math.max(0, Math.round(-z));
}
function zoneForZ(z) {
  return clamp(Math.floor(-z / 60), 0, ZONES.length - 1);
}
function rollRarity(zoneIndex) {
  const odds = ZONES[zoneIndex].odds;
  let roll = Math.random();
  for (let i = 0; i < odds.length; i++) {
    roll -= odds[i];
    if (roll <= 0) return i;
  }
  return 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function bunkerAtZ(z, x = null) {
  for (const b of BUNKERS) {
    if (z < b.zMin || z > b.zMax) continue;
    // When x is supplied, only match bunkers on the same side of the runway as the player.
    if (x !== null && x * b.side <= 0) continue;
    return b;
  }
  return null;
}
function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ---------------------------------------------------------------------------
// Persistent game state
// ---------------------------------------------------------------------------
const state = {
  started: false,
  wipeout: false,
  wipeoutTimer: 0,
  cash: 0,
  speedLevel: 1,
  pedestals: [null, null, null, null, null, null],
  muted: false,
  waveCount: 0,
  totalEarned: 0,
  carrying: null,
  uiBlocked: false,
  shopOpen: false,
  helpOpen: false,
  zoneIndex: -1,
  inBase: true,
  inBunker: false,
  onPad: false,
  onPadLatched: false,
  pickupCooldown: 0,
  lastSaved: 0,
  hasSave: false,
  cameraShake: 0,
};

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return;
    state.hasSave = true;
    state.cash = Number.isFinite(data.cash) ? Math.max(0, data.cash) : 0;
    state.speedLevel = clamp(Math.floor(Number(data.speedLevel) || 1), 1, MAX_SPEED_LEVEL);
    if (Array.isArray(data.pedestals)) {
      for (let i = 0; i < 6; i++) {
        const idx = data.pedestals[i];
        state.pedestals[i] = Number.isInteger(idx) && idx >= 0 && idx < RARITIES.length ? idx : null;
      }
    }
    state.muted = Boolean(data.muted);
    if (Number.isFinite(data.totalEarned)) state.totalEarned = data.totalEarned;
  } catch (err) {
    console.warn('Could not read save:', err);
  }
}

let saveTimer = 0;
function saveGame(force = false) {
  if (suppressSave || (!state.started && !force)) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: SAVE_VERSION,
      cash: Math.round(state.cash * 100) / 100,
      speedLevel: state.speedLevel,
      pedestals: state.pedestals.slice(),
      muted: state.muted,
      totalEarned: Math.round(state.totalEarned),
    }));
    state.lastSaved = performance.now();
    state.hasSave = true;
  } catch (err) {
    // Storage can be unavailable in private mode; the game still works.
  }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------
const dom = {
  loading: $('loading-screen'), loadingText: $('loading-text'),
  startScreen: $('start-screen'), startNote: $('start-save-note'),
  hud: $('hud'), dangerVignette: $('danger-vignette'), baseGlow: $('base-glow'),
  cash: $('cash-value'), income: $('income-value'), distance: $('distance-value'),
  hudZoneDot: $('hud-zone-dot'), hudZoneName: $('hud-zone-name'),
  pedestalCount: $('pedestal-count'), pedestalChips: $('pedestal-chips'), pedestalIncome: $('pedestal-income'),
  waveStatus: $('wave-status'), waveIcon: $('wave-icon'), waveLabel: $('wave-label'), waveSub: $('wave-sub'),
  waveProgressFill: $('wave-progress-fill'), waveAlert: $('wave-alert'),
  baseBanner: $('base-banner'), toastContainer: $('toast-container'),
  carrySlot: $('carry-slot'), carryCube: $('carry-cube'), carryLabel: $('carry-label'),
  carryName: $('carry-name'), carryMeta: $('carry-meta'), carryRate: $('carry-rate'),
  speedCard: $('btn-speed-shop'), hudSpeedLevel: $('hud-speed-level'), hudSpeedValue: $('hud-speed-value'),
  hudSpeedNext: $('hud-speed-next'), muteBtn: $('btn-mute'), muteIcon: $('mute-icon'), muteLabel: $('mute-label'),
  helpBtn: $('btn-help'), startBtn: $('btn-start'), startHelpBtn: $('btn-start-help'),
  startRarityStrip: $('start-rarity-strip'),
  touchControls: $('touch-controls'), touchStick: $('touch-stick'), touchRing: $('touch-stick-ring'),
  touchNub: $('touch-stick-nub'), touchJump: $('touch-btn-jump'), touchDrop: $('touch-btn-drop'),
  wipeoutOverlay: $('wipeout-overlay'), wipeoutText: $('wipeout-text'),
  shopModal: $('shop-modal'), shopClose: $('shop-close'), shopLevel: $('shop-level'),
  shopLevelTrack: $('shop-level-track'), shopCurrentSpeed: $('shop-current-speed'), shopNextSpeed: $('shop-next-speed'),
  shopNextNote: $('shop-next-note'), shopPenaltyValue: $('shop-penalty-value'), shopPenaltyFill: $('shop-penalty-fill'),
  shopPenaltyNote: $('shop-penalty-note'), shopCash: $('shop-cash'), buyBtn: $('btn-buy-speed'),
  buyMain: $('buy-main'), buyCost: $('buy-cost'), shopFoot: $('shop-foot'),
  helpModal: $('help-modal'), helpClose: $('help-close'), helpOk: $('btn-help-ok'),
  helpRarities: $('help-rarities'), resetSave: $('btn-reset-save'),
};

// ---------------------------------------------------------------------------
// Procedural Web Audio
// ---------------------------------------------------------------------------
class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.roar = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch (err) {
        return null;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
      this.buildNoise();
      this.buildRoar();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  buildNoise() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.7 + white * 0.18;
    }
    this.noiseBuffer = buffer;
  }

  buildRoar() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    lp.Q.value = 0.8;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 45;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(lp).connect(hp).connect(gain).connect(this.master);
    src.start();
    // A low sub oscillator gives the wave some weight.
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 46;
    const subGain = ctx.createGain();
    subGain.gain.value = 0;
    sub.connect(subGain).connect(this.master);
    sub.start();
    this.roar = { gain, subGain, lp, src, sub };
  }

  setRoar(level, cutoff = 320) {
    if (!this.ctx || !this.roar) return;
    const t = this.ctx.currentTime;
    this.roar.gain.gain.setTargetAtTime(level, t, 0.22);
    this.roar.subGain.gain.setTargetAtTime(level * 0.33, t, 0.3);
    this.roar.lp.frequency.setTargetAtTime(cutoff, t, 0.25);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(muted ? 0 : 0.6, t, 0.03);
    }
  }

  tone(freq, startOffset, dur, type = 'sine', vol = 0.18, endFreq = null, destination = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(destination || this.master);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  noiseHit(startOffset, dur, vol, filterFreq, filterType = 'lowpass', q = 0.8) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(filterFreq, t);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 1.2, dur + 0.1);
  }

  playHorn() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = 3.5;
    const curve = [158, 180, 220, 272, 322, 326, 296, 246, 196, 166, 182, 224, 275, 324, 326, 294, 242, 190, 160, 148];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.24, t + 0.1);
    out.gain.setValueAtTime(0.24, t + dur - 0.45);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, t);
    filter.frequency.linearRampToValueAtTime(1400, t + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(620, t + dur);
    filter.Q.value = 1.8;
    filter.connect(out).connect(this.master);
    [{ type: 'sawtooth', detune: -7, gain: 0.62 }, { type: 'sawtooth', detune: 8, gain: 0.46 }, { type: 'square', detune: -1200, gain: 0.22 }].forEach((cfg) => {
      const osc = ctx.createOscillator();
      osc.type = cfg.type;
      osc.detune.value = cfg.detune;
      osc.frequency.setValueCurveAtTime(new Float32Array(curve), t, dur);
      const g = ctx.createGain();
      g.gain.value = cfg.gain;
      osc.connect(g).connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    this.noiseHit(0.05, 0.5, 0.06, 900, 'bandpass', 0.9);
  }

  playPickup(rarityIndex) {
    const base = 440 * Math.pow(1.0595, rarityIndex * 3);
    const notes = 2 + rarityIndex;
    const scale = [0, 4, 7, 12, 16, 19, 24, 28, 31];
    for (let i = 0; i < notes; i++) {
      const semis = scale[i % scale.length] + Math.floor(i / scale.length) * 12;
      const freq = base * Math.pow(2, semis / 12);
      this.tone(freq, i * 0.055, 0.24, rarityIndex >= 3 ? 'triangle' : 'sine', 0.16 + rarityIndex * 0.012);
      this.tone(freq * 2, i * 0.055, 0.13, 'sine', 0.05);
    }
    if (rarityIndex >= 4) {
      this.tone(1760, 0.25, 0.45, 'sine', 0.08);
      this.tone(2637, 0.32, 0.5, 'sine', 0.05);
    }
  }

  playBank(rarityIndex = 0) {
    const base = 392 * Math.pow(1.05, rarityIndex);
    [0, 4, 7, 12].forEach((semi, i) => {
      this.tone(base * Math.pow(2, semi / 12), 0.05 + i * 0.07, 0.38, 'triangle', 0.17);
    });
    this.tone(base * 4, 0.36, 0.3, 'sine', 0.09);
    this.noiseHit(0.02, 0.22, 0.05, 3600, 'highpass', 0.7);
  }

  playUpgrade() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.tone(220, 0, 0.42, 'sawtooth', 0.11, 880);
    this.tone(330, 0.04, 0.42, 'triangle', 0.11, 1320);
    this.noiseHit(0, 0.45, 0.07, 2400, 'bandpass', 1.2);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, 0.28 + i * 0.065, 0.36, 'triangle', 0.17);
    });
    this.tone(2093, 0.62, 0.55, 'sine', 0.07);
  }

  playDenied() {
    this.tone(180, 0, 0.13, 'square', 0.08, 140);
    this.tone(140, 0.11, 0.17, 'square', 0.07, 110);
  }

  playDrop() {
    this.tone(320, 0, 0.16, 'triangle', 0.1, 170);
  }

  playWipeout() {
    this.tone(140, 0, 0.85, 'sawtooth', 0.18, 38);
    this.tone(92, 0.02, 1.0, 'sine', 0.22, 30);
    this.noiseHit(0, 1.0, 0.3, 1400, 'lowpass', 0.6);
    this.noiseHit(0.05, 0.65, 0.14, 5200, 'highpass', 0.8);
  }

  playSplash() {
    this.noiseHit(0, 0.8, 0.26, 1100, 'lowpass', 0.7);
    this.noiseHit(0.03, 0.5, 0.12, 4800, 'highpass', 0.8);
    this.tone(70, 0, 0.5, 'sine', 0.18, 34);
  }

  playClick() {
    this.tone(620, 0, 0.06, 'triangle', 0.07);
  }
}

const audio = new GameAudio();
audio.muted = state.muted;

// ---------------------------------------------------------------------------
// Renderer, scene, camera & lighting
// ---------------------------------------------------------------------------
const container = $('game-container');
// Phones/tablets get a lighter render target so the game stays smooth on mobile GPUs.
const IS_COARSE_POINTER = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const IS_TOUCH_CAPABLE = IS_COARSE_POINTER || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
const MAX_PIXEL_RATIO = IS_COARSE_POINTER ? 1.5 : 2;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  dom.loadingText.textContent = 'WebGL is not available in this browser. Please enable hardware acceleration or try another browser.';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);
renderer.domElement.setAttribute('tabindex', '0');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9fd9f3, 60, 240);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(0, 6.5, 23);
camera.lookAt(0, 2, 2);

const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0x3c6b54, 1.45);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff0cf, 2.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(IS_COARSE_POINTER ? 1024 : 2048, IS_COARSE_POINTER ? 1024 : 2048);
sunLight.shadow.camera.left = -26;
sunLight.shadow.camera.right = 26;
sunLight.shadow.camera.top = 26;
sunLight.shadow.camera.bottom = -26;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 95;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.035;
scene.add(sunLight);
scene.add(sunLight.target);

const rimLight = new THREE.DirectionalLight(0x78c9ff, 0.55);
rimLight.position.set(-18, 12, -30);
scene.add(rimLight);

// Gradient sky dome that follows the camera.
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(480, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#135aa8') },
      uMid: { value: new THREE.Color('#5db9ef') },
      uHorizon: { value: new THREE.Color('#f6d9b4') },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.34, -0.84).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, -0.15, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.04, 0.24, h));
        col = mix(col, uTop, smoothstep(0.2, 0.82, h));
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(sunAmt, 220.0) * 1.5;
        col += vec3(1.0, 0.68, 0.42) * pow(sunAmt, 12.0) * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }),
);
skyDome.renderOrder = -20;
scene.add(skyDome);

// ---------------------------------------------------------------------------
// Font redraw registry (canvas labels look extra crisp once Google Fonts arrive)
// ---------------------------------------------------------------------------
const fontRedraws = [];
function registerFontRedraw(fn) {
  fontRedraws.push(fn);
  return fn;
}
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    for (const fn of fontRedraws) {
      try { fn(); } catch (err) { /* non fatal */ }
    }
  }).catch(() => {});
}

// ---------------------------------------------------------------------------
// Procedural 16x16 Minecraft-style block textures (HTML canvas)
// ---------------------------------------------------------------------------
function px(ctx, x, y, color, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function fillMosaic(ctx, rng, colors) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      px(ctx, x, y, colors[Math.floor(rng() * colors.length)]);
    }
  }
}
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawCommonFace(ctx, isTop, rng) {
  const dirtCols = ['#6d5039', '#7b5c42', '#866548', '#5f4632', '#917054', '#775940'];
  fillMosaic(ctx, rng, dirtCols);
  if (isTop) {
    const pebbles = [[3, 3, 4, 3], [9, 2, 4, 3], [6, 7, 5, 4], [2, 9, 4, 4], [10, 10, 4, 3], [6, 12, 3, 2]];
    for (const [x, y, w, h] of pebbles) {
      px(ctx, x, y, '#45474a', w, h);
      px(ctx, x + 1, y + 1, '#8d9194', w - 2, h - 2);
      px(ctx, x + 1, y + 1, '#b2b5b8', Math.max(1, w - 3), 1);
      px(ctx, x + w - 2, y + h - 2, '#6c7073', 1, 1);
    }
    px(ctx, 1, 1, '#73924c'); px(ctx, 14, 6, '#73924c'); px(ctx, 12, 14, '#73924c'); px(ctx, 2, 14, '#8f6f50');
  } else {
    const cobbles = [[1, 1, 6, 4], [8, 1, 6, 4], [1, 6, 5, 4], [7, 6, 7, 4], [1, 11, 4, 4], [6, 11, 4, 4], [11, 11, 3, 4]];
    for (const [x, y, w, h] of cobbles) {
      px(ctx, x, y, '#44474a', w, h);
      px(ctx, x + 1, y + 1, '#8d9194', w - 2, h - 2);
      px(ctx, x + 1, y + 1, '#b4b7b9', Math.max(1, w - 3), 1);
      px(ctx, x + 1, y + 2, '#9da1a4', 1, Math.max(1, h - 3));
      px(ctx, x + w - 2, y + h - 2, '#6c7073', 1, 1);
      if (w >= 5 && h >= 4) { px(ctx, x + 2, y + 2, '#6f7376'); px(ctx, x + w - 3, y + 2, '#787c7f'); }
    }
    px(ctx, 7, 3, '#a58a63'); px(ctx, 5, 6, '#9a7b57'); px(ctx, 9, 10, '#b1956f'); px(ctx, 4, 14, '#a58a63'); px(ctx, 10, 5, '#4b4e50');
  }
}

function drawRareFace(ctx, isTop, rng) {
  const blues = ['#1e3a8a', '#1e40af', '#1d4ed8', '#2563eb', '#3b82f6', '#1e40af', '#2b5fd9'];
  if (isTop) {
    fillMosaic(ctx, rng, blues);
    const rings = ['#0f1f52', '#1d4ed8', '#2563eb', '#60a5fa', '#bfdbfe', '#93c5fd', '#60a5fa', '#2563eb', '#1d4ed8'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d < 6.6) px(ctx, x, y, rings[Math.min(rings.length - 1, Math.floor(d))]);
        else if (d < 7.3) px(ctx, x, y, '#0b1640');
      }
    }
    px(ctx, 7, 7, '#f0f9ff', 2, 2);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { px(ctx, x, y, '#e2e8f0', 2, 2); px(ctx, x + 1, y + 1, '#94a3b8'); }
  } else {
    fillMosaic(ctx, rng, blues);
    px(ctx, 0, 0, '#dbe4ee', 16, 1); px(ctx, 0, 15, '#8492a6', 16, 1);
    px(ctx, 0, 0, '#cbd5e1', 1, 16); px(ctx, 15, 0, '#8492a6', 1, 16);
    px(ctx, 1, 1, '#0b1640', 14, 1); px(ctx, 1, 14, '#0b1640', 14, 1);
    px(ctx, 1, 1, '#0b1640', 1, 14); px(ctx, 14, 1, '#0b1640', 1, 14);
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        const c = blues[Math.floor(rng() * blues.length)];
        px(ctx, x, y, (x + y) % 5 === 0 ? '#477ff0' : c);
      }
    }
    // pixel rune
    const rune = [[7, 4], [8, 4], [6, 5], [9, 5], [5, 6], [10, 6], [6, 7], [9, 7], [7, 8], [8, 8], [6, 9], [9, 9], [5, 10], [10, 10], [7, 11], [8, 11]];
    for (const [x, y] of rune) px(ctx, x, y, '#93c5fd');
    px(ctx, 7, 5, '#f0f9ff', 2, 2); px(ctx, 7, 8, '#f0f9ff', 2, 2);
    for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { px(ctx, x, y, '#f1f5f9'); px(ctx, x === 2 ? x + 1 : x - 1, y, '#94a3b8'); }
  }
}

function drawEpicFace(ctx, isTop, rng) {
  const purples = ['#3b0f5e', '#4c1d95', '#5b21b6', '#6d28d9', '#7c3aed', '#4a148c'];
  fillMosaic(ctx, rng, purples);
  const gold = '#f5b82e', goldDark = '#a6630a', goldLight = '#ffe08a';
  if (isTop) {
    const rings = ['#2e0a4e', '#d99a1c', '#f7c948', '#ffe08a', '#6d28d9', '#a855f7', '#d8b4fe', '#a855f7', '#6d28d9'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d < 6.7) px(ctx, x, y, rings[Math.min(rings.length - 1, Math.floor(d * 0.95))]);
        else if (d < 7.4) px(ctx, x, y, '#26083f');
      }
    }
    px(ctx, 6, 6, '#f5d0fe', 2, 2); px(ctx, 8, 8, '#e879f9', 2, 2); px(ctx, 6, 9, '#c084fc', 2, 2);
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) { px(ctx, x, y, goldLight, 2, 2); px(ctx, x + 1, y + 1, goldDark); }
  } else {
    px(ctx, 0, 0, '#3b0f5e', 16, 16);
    // golden frame
    px(ctx, 0, 0, gold, 16, 1); px(ctx, 0, 15, goldDark, 16, 1);
    px(ctx, 0, 0, gold, 1, 16); px(ctx, 15, 0, goldDark, 1, 16);
    px(ctx, 1, 1, goldLight, 14, 1); px(ctx, 1, 14, goldDark, 14, 1); px(ctx, 1, 1, goldLight, 1, 14); px(ctx, 14, 1, gold, 1, 14);
    // amethyst inner field
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        const t = (x + y) / 28;
        const c = t < 0.32 ? '#3b0f5e' : t < 0.48 ? '#5b21b6' : t < 0.62 ? '#7c3aed' : t < 0.76 ? '#a855f7' : '#c084fc';
        px(ctx, x, y, (x - y + 14) % 6 === 0 ? '#d8b4fe' : c);
      }
    }
    // central amethyst crystal
    const crystal = [[7, 4], [8, 4], [6, 5], [7, 5], [8, 5], [9, 5], [6, 6], [7, 6], [8, 6], [9, 6], [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7],
      [6, 8], [7, 8], [8, 8], [9, 8], [6, 9], [7, 9], [8, 9], [9, 9], [7, 10], [8, 10], [7, 11], [8, 11]];
    for (const [x, y] of crystal) px(ctx, x, y, '#a855f7');
    px(ctx, 7, 5, '#f3e8ff', 2, 4); px(ctx, 6, 7, '#e9d5ff', 1, 3); px(ctx, 9, 8, '#7e22ce', 1, 2); px(ctx, 7, 9, '#d8b4fe', 2, 2);
    for (const [x, y] of [[2, 2], [12, 2], [2, 12], [12, 12]]) { px(ctx, x, y, goldLight, 2, 2); px(ctx, x + 1, y + 1, goldDark); }
    px(ctx, 7, 1, '#7c3aed'); px(ctx, 8, 14, '#7c3aed');
  }
}

function drawLegendaryFace(ctx, isTop, rng) {
  const teals = ['#083344', '#0e4f63', '#155e75', '#0e7490', '#0891b2', '#164e63'];
  fillMosaic(ctx, rng, teals);
  const gold = '#fbbf24', goldDark = '#b45309', goldLight = '#fef08a', emerald = '#10b981', emeraldLight = '#6ee7b7';
  if (isTop) {
    const colors = ['#062a38', '#f59e0b', '#fde68a', '#0e7490', '#22d3ee', '#a5f3fc', '#ecfeff', '#a5f3fc', '#22d3ee', '#0e7490'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        if (d < 10.8) px(ctx, x, y, colors[Math.min(colors.length - 1, Math.floor(d * 0.95))]);
        else px(ctx, x, y, '#05202b');
      }
    }
    px(ctx, 7, 7, '#ffffff', 2, 2); px(ctx, 7, 5, '#ecfeff', 2, 2); px(ctx, 7, 9, '#a5f3fc', 2, 2);
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) { px(ctx, x, y, emerald, 2, 2); px(ctx, x, y, emeraldLight, 1, 1); }
    px(ctx, 7, 0, gold, 2, 1); px(ctx, 7, 15, gold, 2, 1); px(ctx, 0, 7, gold, 1, 2); px(ctx, 15, 7, gold, 1, 2);
  } else {
    px(ctx, 0, 0, '#062a38', 16, 16);
    // ornate gold frame
    px(ctx, 0, 0, gold, 16, 1); px(ctx, 0, 15, goldDark, 16, 1); px(ctx, 0, 0, gold, 1, 16); px(ctx, 15, 0, goldDark, 1, 16);
    px(ctx, 1, 1, goldLight, 14, 1); px(ctx, 1, 14, gold, 14, 1); px(ctx, 1, 1, goldLight, 1, 14); px(ctx, 14, 1, gold, 1, 14);
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) { px(ctx, x, y, emerald, 2, 2); px(ctx, x, y, emeraldLight); }
    // diamond + emerald facets
    for (let y = 2; y < 14; y++) {
      for (let x = 2; x < 14; x++) {
        const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        let c;
        if (d < 1.6) c = '#f0fdff';
        else if (d < 3.1) c = '#cffafe';
        else if (d < 4.6) c = (x + y) % 2 === 0 ? '#67e8f9' : '#22d3ee';
        else if (d < 6.1) c = (x - y + 16) % 3 === 0 ? '#06b6d4' : '#0e7490';
        else if (d < 7.8) c = (x + y) % 4 === 0 ? '#34d399' : '#0f766e';
        else c = '#083344';
        px(ctx, x, y, c);
      }
    }
    px(ctx, 7, 7, '#ffffff', 2, 2);
    px(ctx, 5, 5, '#ecfeff'); px(ctx, 6, 4, '#ecfeff'); px(ctx, 10, 10, '#a5f3fc');
    px(ctx, 10, 4, '#6ee7b7'); px(ctx, 4, 10, '#6ee7b7');
  }
}

function drawMythicFace(ctx, isTop, rng) {
  const darks = ['#1a0808', '#240b0b', '#2c1010', '#351212', '#1f0a0a', '#3a1414'];
  fillMosaic(ctx, rng, darks);
  const ruby = '#ef4444', rubyDark = '#991b1b', rubyLight = '#fca5a5', lava = '#ff9d2e', whiteHot = '#fff3c4', nether = '#4a2a2a', netherLight = '#6b3d3d';
  if (isTop) {
    const rings = ['#120506', '#4a2a2a', '#2a0b0b', '#991b1b', '#ef4444', '#f87171', '#fecaca', '#ff9d2e', '#fff3c4'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
        if (d < 6.9) px(ctx, x, y, rings[Math.min(rings.length - 1, Math.floor(d * 1.15))]);
        else if (d < 7.7) px(ctx, x, y, '#0e0303');
      }
    }
    px(ctx, 7, 7, whiteHot, 2, 2); px(ctx, 6, 6, lava); px(ctx, 9, 9, lava); px(ctx, 9, 6, '#fca5a5'); px(ctx, 6, 9, '#fca5a5');
    for (const [x, y] of [[1, 1], [13, 1], [1, 13], [13, 13]]) { px(ctx, x, y, netherLight, 2, 2); px(ctx, x + 1, y + 1, '#1a0808'); }
  } else {
    // netherite brick frame
    px(ctx, 0, 0, '#3b1d1d', 16, 16);
    for (let x = 0; x < 16; x += 4) { px(ctx, x, 0, '#0d0303', 1, 3); px(ctx, x + 2, 13, '#0d0303', 1, 3); }
    px(ctx, 0, 0, netherLight, 16, 1); px(ctx, 0, 1, '#5a3232', 16, 2);
    px(ctx, 0, 13, '#2a1212', 16, 3); px(ctx, 0, 2, nether, 2, 12); px(ctx, 14, 2, '#2a1212', 2, 12);
    for (let y = 2; y < 13; y++) for (let x = 2; x < 14; x++) px(ctx, x, y, darks[Math.floor(rng() * darks.length)]);
    // ruby crystals
    const shards = [
      { pts: [[7, 3], [8, 3], [6, 4], [7, 4], [8, 4], [9, 4], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [10, 5]], c: '#ef4444' },
      { pts: [[4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [11, 6], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7], [11, 7], [12, 7],
        [4, 8], [5, 8], [6, 8], [7, 8], [8, 8], [9, 8], [10, 8], [11, 8], [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9], [9, 9], [10, 9], [11, 9], [12, 9],
        [4, 10], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10], [11, 10], [7, 11], [8, 11]], c: '#b91c1c' },
    ];
    for (const s of shards) for (const [x, y] of s.pts) px(ctx, x, y, s.c);
    px(ctx, 7, 4, '#fecaca', 2, 2); px(ctx, 7, 5, '#ffffff', 2, 1);
    px(ctx, 5, 8, '#f87171', 2, 1); px(ctx, 9, 9, '#7f1d1d', 2, 1); px(ctx, 5, 10, '#7f1d1d', 2, 1); px(ctx, 9, 7, '#f87171', 2, 1);
    // glowing lava cracks
    for (const [x, y] of [[3, 5], [4, 5], [11, 4], [12, 5], [2, 10], [3, 11], [12, 11], [13, 10], [7, 2], [8, 2], [7, 12], [8, 12], [2, 7], [13, 8]]) px(ctx, x, y, lava);
    px(ctx, 7, 2, whiteHot); px(ctx, 8, 12, whiteHot);
  }
}

function drawSecretFace(ctx, isTop, phase) {
  // Animated cosmic glitch / bedrock kaleidoscope (rainbow neon pulsing)
  ctx.clearRect(0, 0, 16, 16);
  const shift = Math.floor(phase * 360);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const nx = isTop ? y : x;
      const ny = isTop ? x : y;
      const hue = (nx * 24 + ny * 41 + shift + Math.floor(phase * 7) * 13) % 360;
      const tile = ((nx >> 1) + (ny >> 1) + Math.floor(phase * 8)) % 3;
      let light = tile === 0 ? 56 : tile === 1 ? 40 : 68;
      if ((nx * 3 + ny * 5 + Math.floor(phase * 9)) % 11 === 0) light = 86;
      px(ctx, x, y, `hsl(${hue}, 96%, ${light}%)`);
    }
  }
  // glitch scanlines
  const bandA = 3 + Math.floor((Math.sin(phase * 6.283) * 0.5 + 0.5) * 5);
  const bandB = 11 - Math.floor((Math.cos(phase * 6.283) * 0.5 + 0.5) * 4);
  for (let x = 0; x < 16; x++) {
    px(ctx, x, bandA, `hsl(${(shift + x * 30) % 360}, 100%, 78%)`);
    px(ctx, x, bandB, `hsl(${(shift + 180 + x * 30) % 360}, 100%, 72%)`);
  }
  // bedrock chunks (dark cosmic stone) with neon rims
  const chunks = isTop
    ? [[1, 1, 3, 2], [11, 2, 3, 3], [2, 11, 3, 3], [10, 11, 4, 2]]
    : [[1, 1, 3, 2], [12, 1, 2, 3], [1, 12, 2, 2], [11, 11, 4, 3]];
  for (const [x, y, w, h] of chunks) {
    px(ctx, x, y, '#11101f', w, h);
    px(ctx, x, y, '#262445', w, 1);
    px(ctx, x + 1, y + 1, '#0a0914', Math.max(1, w - 2), Math.max(1, h - 2));
    px(ctx, x + w - 1, y + h - 1, `hsl(${(shift + x * 40) % 360}, 100%, 65%)`);
  }
  // central portal glyph
  px(ctx, 7, 5, '#070611', 2, 6); px(ctx, 5, 7, '#070611', 6, 2);
  px(ctx, 7, 7, `hsl(${(shift + 90) % 360}, 100%, 82%)`, 2, 2);
  px(ctx, 5, 7, `hsl(${(shift + 200) % 360}, 100%, 70%)`); px(ctx, 10, 8, `hsl(${(shift + 300) % 360}, 100%, 70%)`);
}

const SECRET_ANIM_SPEED = 0.22; // cycles per second

function createBlockTextureSet(index) {
  const defs = [
    drawCommonFace, drawRareFace, drawEpicFace, drawLegendaryFace, drawMythicFace,
  ];
  const sideCanvas = document.createElement('canvas');
  const topCanvas = document.createElement('canvas');
  sideCanvas.width = sideCanvas.height = 16;
  topCanvas.width = topCanvas.height = 16;
  const sideCtx = sideCanvas.getContext('2d');
  const topCtx = topCanvas.getContext('2d');
  sideCtx.imageSmoothingEnabled = false;
  topCtx.imageSmoothingEnabled = false;

  if (index < 5) {
    drawFn(index, sideCtx, false, mulberry32(1337 + index * 97));
    drawFn(index, topCtx, true, mulberry32(7331 + index * 53));
  } else {
    drawSecretFace(sideCtx, false, 0.0);
    drawSecretFace(topCtx, true, 0.37);
  }

  function drawFn(i, ctx, isTop, rng) { defs[i](ctx, isTop, rng); }

  const sideTex = new THREE.CanvasTexture(sideCanvas);
  const topTex = new THREE.CanvasTexture(topCanvas);
  for (const tex of [sideTex, topTex]) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
  }
  return { sideCanvas, topCanvas, sideCtx, topCtx, sideTex, topTex };
}

// Build texture sets + shared block materials
const blockTextureSets = [];
const rarityMaterials = [];
const EMISSIVE_BASE = [0.0, 0.1, 0.2, 0.28, 0.42, 0.58];
const RARITY_METAL = [0.0, 0.18, 0.24, 0.34, 0.42, 0.32];
const RARITY_ROUGH = [0.86, 0.58, 0.5, 0.38, 0.36, 0.28];

for (let i = 0; i < RARITIES.length; i++) {
  const set = createBlockTextureSet(i);
  blockTextureSets.push(set);
  const emissiveOn = i >= 1;
  const sideMat = new THREE.MeshStandardMaterial({
    map: set.sideTex, roughness: RARITY_ROUGH[i], metalness: RARITY_METAL[i],
    emissive: emissiveOn ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
    emissiveMap: emissiveOn ? set.sideTex : null,
    emissiveIntensity: EMISSIVE_BASE[i],
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: set.topTex, roughness: RARITY_ROUGH[i], metalness: RARITY_METAL[i],
    emissive: emissiveOn ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
    emissiveMap: emissiveOn ? set.topTex : null,
    emissiveIntensity: EMISSIVE_BASE[i],
  });
  rarityMaterials.push({ sideMat, topMat, materials: [sideMat, sideMat, topMat, topMat, sideMat, sideMat] });
}

const blockGeo = new THREE.BoxGeometry(1.35, 1.35, 1.35);
const beamGeo = new THREE.CylinderGeometry(0.075, 0.14, 7.5, 6, 1, true);
const glowTextureCache = {};
function getGlowTexture(colorHex) {
  if (glowTextureCache[colorHex]) return glowTextureCache[colorHex];
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.22, hexToRgba(colorHex, 0.85));
  g.addColorStop(0.55, hexToRgba(colorHex, 0.3));
  g.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowTextureCache[colorHex] = tex;
  return tex;
}

const glowSpriteMats = RARITIES.map((r) => new THREE.SpriteMaterial({
  map: getGlowTexture(r.color), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, opacity: 0.38 + r.glow * 0.25, fog: false, toneMapped: false,
}));
const beamMats = RARITIES.map((r) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(r.color), transparent: true, opacity: r.beam,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
}));

// ---------------------------------------------------------------------------
// Floating rarity labels (3D sprites) + canvas helpers
// ---------------------------------------------------------------------------
const DISPLAY_FONT = '"Luckiest Guy", "Arial Black", Impact, sans-serif';
const BODY_FONT = 'Nunito, "Trebuchet MS", sans-serif';

function drawRarityLabel(ctx, index) {
  const r = RARITIES[index];
  const W = 512, H = 148;
  ctx.clearRect(0, 0, W, H);

  // soft outer glow
  ctx.save();
  ctx.shadowColor = r.color;
  ctx.shadowBlur = 26;
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 28);
  ctx.fillStyle = 'rgba(4,11,22,0.94)';
  ctx.fill();
  ctx.restore();

  const bg = ctx.createLinearGradient(0, 8, 0, H - 8);
  bg.addColorStop(0, hexToRgba(r.color, 0.34));
  bg.addColorStop(0.55, 'rgba(7,17,31,0.92)');
  bg.addColorStop(1, 'rgba(4,11,22,0.96)');
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 28);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.lineWidth = 7;
  ctx.strokeStyle = r.color;
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 28);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  roundRectPath(ctx, 19, 19, W - 38, H - 38, 21);
  ctx.stroke();

  // mini block icon
  ctx.save();
  roundRectPath(ctx, 30, 46, 52, 52, 11);
  ctx.clip();
  const ig = ctx.createLinearGradient(30, 46, 82, 98);
  ig.addColorStop(0, r.accent);
  ig.addColorStop(0.5, r.color);
  ig.addColorStop(1, hexToRgba(r.color, 0.72));
  ctx.fillStyle = ig;
  ctx.fillRect(30, 46, 52, 52);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(30, 46, 52, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(30, 84, 52, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  for (let k = 0; k < 4; k++) ctx.fillRect(30 + k * 13 + 4, 58 + (k % 2) * 4, 7, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(38, 56, 5, 5);
  ctx.restore();
  roundRectPath(ctx, 30, 46, 52, 52, 11);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();

  // rarity name
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 47px ${DISPLAY_FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText(r.name, 98, 68);
  if (index === 5) {
    const tg = ctx.createLinearGradient(98, 26, 390, 74);
    tg.addColorStop(0, '#ff6ad5');
    tg.addColorStop(0.25, '#ffd23f');
    tg.addColorStop(0.5, '#5ef2a0');
    tg.addColorStop(0.75, '#5ef2ff');
    tg.addColorStop(1, '#b58cff');
    ctx.fillStyle = tg;
  } else {
    ctx.fillStyle = r.css;
  }
  ctx.fillText(r.name, 98, 68);

  // $/sec
  const rateText = formatRate(r.rate);
  ctx.font = `900 35px ${BODY_FONT}`;
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(rateText, 99, 114);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(rateText, 99, 114);
}

function createRarityLabelMaterial(index) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 148;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const redraw = () => { drawRarityLabel(ctx, index); tex.needsUpdate = true; };
  redraw();
  registerFontRedraw(redraw);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  return mat;
}
const rarityLabelMats = RARITIES.map((_, i) => createRarityLabelMaterial(i));
const LABEL_W = 4.45, LABEL_H = 1.29;
const LABEL_LOCAL_Y = 1.72;

function createChildLabelSprite(material, scale = 1) {
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(LABEL_W * scale, LABEL_H * scale, 1);
  sprite.position.set(0, LABEL_LOCAL_Y * scale, 0);
  sprite.renderOrder = 6;
  return sprite;
}

// Generic canvas-drawn hologram / badge texture
function createHoloTexture(opts) {
  const {
    width = 512, height = 160, eyebrow = '', title = '', subtitle = '',
    accent = '#ffd23f', bgTop = 'rgba(11,32,54,0.94)', bgBottom = 'rgba(5,15,28,0.96)',
    titleSize = 58, subtitleSize = 26, eyebrowSize = 17, icon = '', align = 'center',
    titleGradient = null, borderWidth = 6, radius = 28,
  } = opts;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    const pad = 8;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    roundRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, radius);
    ctx.fillStyle = bgBottom;
    ctx.fill();
    ctx.restore();

    const g = ctx.createLinearGradient(0, pad, 0, height - pad);
    g.addColorStop(0, bgTop);
    g.addColorStop(1, bgBottom);
    roundRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, radius);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = accent;
    roundRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, radius);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    roundRectPath(ctx, pad + 9, pad + 9, width - pad * 2 - 18, height - pad * 2 - 18, Math.max(4, radius - 7));
    ctx.stroke();

    // accent shine strip
    const shine = ctx.createLinearGradient(0, pad, 0, pad + height * 0.45);
    shine.addColorStop(0, hexToRgba(accent, 0.22));
    shine.addColorStop(1, hexToRgba(accent, 0));
    roundRectPath(ctx, pad + 3, pad + 3, width - pad * 2 - 6, height - pad * 2 - 6, radius - 2);
    ctx.fillStyle = shine;
    ctx.fill();

    const cx = align === 'center' ? width / 2 : pad + 34;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    // layout vertically based on which lines exist
    const lines = [];
    if (eyebrow) lines.push({ text: eyebrow, size: eyebrowSize, font: `900 ${eyebrowSize}px ${BODY_FONT}`, color: accent, spacing: 3, kind: 'eyebrow' });
    if (title) lines.push({ text: title, size: titleSize, font: `400 ${titleSize}px ${DISPLAY_FONT}`, color: '#ffffff', kind: 'title' });
    if (subtitle) lines.push({ text: subtitle, size: subtitleSize, font: `900 ${subtitleSize}px ${BODY_FONT}`, color: '#cfe6fa', kind: 'sub' });

    const gap = 8;
    const total = lines.reduce((sum, l) => sum + l.size, 0) + gap * Math.max(0, lines.length - 1);
    let y = height / 2 - total / 2;
    for (const line of lines) {
      const lineCenter = y + line.size / 2 + (line.kind === 'title' ? 2 : 0);
      let x = cx;
      if (icon && line.kind === 'title') {
        // measure title to center icon + title together
        ctx.font = line.font;
        const tw = ctx.measureText(line.text).width;
        const iw = titleSize * 0.95;
        const startX = align === 'center' ? (width - (tw + iw + 14)) / 2 : cx;
        ctx.textAlign = 'left';
        ctx.font = `${Math.round(titleSize * 0.85)}px ${BODY_FONT}`;
        ctx.fillText(icon, startX, lineCenter);
        x = startX + iw + 10;
        ctx.textAlign = 'left';
      }
      ctx.font = line.font;
      ctx.lineJoin = 'round';
      if (line.kind === 'title') {
        ctx.lineWidth = Math.max(4, titleSize * 0.11);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeText(line.text, x, lineCenter);
        if (titleGradient) {
          const grad = ctx.createLinearGradient(x, y, x + ctx.measureText(line.text).width, y + line.size);
          titleGradient.forEach((c, i) => grad.addColorStop(i / (titleGradient.length - 1), c));
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = line.color;
        }
        ctx.fillText(line.text, x, lineCenter);
      } else if (line.kind === 'eyebrow') {
        ctx.fillStyle = line.color;
        if ('letterSpacing' in ctx) ctx.letterSpacing = `${line.spacing}px`;
        ctx.fillText(line.text, x, lineCenter);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      } else {
        ctx.fillStyle = line.color;
        ctx.fillText(line.text, x, lineCenter);
      }
      y += line.size + gap;
    }
    tex.needsUpdate = true;
  };
  draw();
  registerFontRedraw(draw);
  return { canvas, ctx, tex, draw };
}

function makeHoloPlane(opts, width, height) {
  const holo = createHoloTexture(opts);
  const mat = new THREE.MeshBasicMaterial({ map: holo.tex, transparent: true, toneMapped: false, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 4;
  return mesh;
}

// Empty pedestal placeholder labels
function createSlotLabelTexture(slotNumber) {
  const canvas = document.createElement('canvas');
  canvas.width = 448; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    ctx.clearRect(0, 0, 448, 128);
    roundRectPath(ctx, 8, 10, 432, 108, 24);
    ctx.fillStyle = 'rgba(5,16,30,0.72)';
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(166, 214, 250, 0.55)';
    roundRectPath(ctx, 8, 10, 432, 108, 24);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `400 38px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#d3e9fb';
    ctx.fillText(`SLOT ${slotNumber}`, 224, 48);
    ctx.font = `900 24px ${BODY_FONT}`;
    ctx.fillStyle = '#8fb6d6';
    ctx.fillText('EMPTY  •  BANK A BLOCK', 224, 88);
    tex.needsUpdate = true;
  };
  draw();
  registerFontRedraw(draw);
  return tex;
}
const slotLabelMats = Array.from({ length: 6 }, (_, i) => new THREE.SpriteMaterial({
  map: createSlotLabelTexture(i + 1), transparent: true, depthWrite: false, fog: false, toneMapped: false,
}));

// ---------------------------------------------------------------------------
// World textures & shared materials
// ---------------------------------------------------------------------------
function createTileMaterial({ seed = 1, palette, grout, repeat = [1, 1], transparent = false }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(seed);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const row = Math.floor(y / 8);
      const bx = (x + row * 4) % 8;
      let color = palette[Math.floor(rng() * palette.length)];
      if (y % 8 === 0 || bx === 0) color = grout;
      else if (y % 8 === 1 && bx > 1 && rng() > 0.35) color = palette[0];
      else if (y % 8 === 7 && bx > 0 && rng() > 0.55) color = palette[palette.length - 1];
      px(ctx, x, y, color);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0.02, transparent });
}

function createStudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3c9a4c';
  ctx.fillRect(0, 0, 64, 64);
  // subtle tile shading
  const bg = ctx.createLinearGradient(0, 0, 64, 64);
  bg.addColorStop(0, 'rgba(255,255,255,0.06)');
  bg.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(18, 74, 33, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 62, 62);
  // Roblox-style stud
  const stud = ctx.createRadialGradient(24, 23, 3, 32, 32, 20);
  stud.addColorStop(0, '#79dc88');
  stud.addColorStop(0.55, '#54bd65');
  stud.addColorStop(1, '#2e7f3e');
  ctx.beginPath();
  ctx.arc(32, 32, 18, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12, 58, 25, 0.55)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(32, 30, 18, 0, Math.PI * 2);
  ctx.fillStyle = stud;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 70, 30, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createOceanTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 0, 64);
  base.addColorStop(0, '#1771b8');
  base.addColorStop(0.5, '#1d82ca');
  base.addColorStop(1, '#1668ad');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 64, 64);
  const rng = mulberry32(4242);
  // tile-safe wave flecks
  for (let i = 0; i < 24; i++) {
    const x = Math.floor(rng() * 64);
    const y = Math.floor(rng() * 64);
    const len = 6 + Math.floor(rng() * 12);
    ctx.fillStyle = rng() > 0.45 ? 'rgba(120, 205, 245, 0.36)' : 'rgba(10, 58, 120, 0.32)';
    ctx.fillRect(x, y, len, 1);
    if (x + len > 64) ctx.fillRect(0, y, x + len - 64, 1);
    ctx.fillStyle = 'rgba(190, 235, 255, 0.22)';
    ctx.fillRect((x + 3) % 64, (y + 1) % 64, Math.max(2, len - 6), 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(38, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

const oceanTex = createOceanTexture();
const MAT = {
  baseSand: new THREE.MeshStandardMaterial({ color: 0xd9c29a, roughness: 0.9 }),
  baseFoundation: createTileMaterial({
    seed: 11, palette: ['#d8c39d', '#cfb68d', '#e1cdaa', '#c7ac83'], grout: '#a48860', repeat: [12, 3],
  }),
  greenTop: new THREE.MeshStandardMaterial({ map: createStudTexture(), roughness: 0.82, metalness: 0.02 }),
  corridorFloor: createTileMaterial({
    seed: 23, palette: ['#6e8196', '#62758a', '#7a8da2', '#586b80'], grout: '#33455a', repeat: [8, 112],
  }),
  corridorBase: new THREE.MeshStandardMaterial({ color: 0x394b60, roughness: 0.92 }),
  corridorWall: createTileMaterial({
    seed: 31, palette: ['#c7d3e1', '#bac8d8', '#d3deea', '#aebdce'], grout: '#7f91a6', repeat: [14, 1.2],
  }),
  corridorCap: new THREE.MeshStandardMaterial({ color: 0xe2ebf3, roughness: 0.65 }),
  bunkerWall: createTileMaterial({
    seed: 47, palette: ['#536a82', '#485e75', '#60778f', '#3e5268'], grout: '#293a4e', repeat: [2.4, 2.4],
  }),
  bunkerFloor: createTileMaterial({
    seed: 51, palette: ['#28465a', '#213d51', '#2f5066', '#1b3447'], grout: '#142838', repeat: [2, 3.5],
  }),
  bunkerRoof: createTileMaterial({
    seed: 57, palette: ['#3a4c62', '#33445a', '#455871', '#2c3c50'], grout: '#1d2a3b', repeat: [3, 4],
  }),
  gateStone: createTileMaterial({
    seed: 67, palette: ['#e2d8c3', '#d4c8b0', '#efe6d4', '#c8bba2'], grout: '#93856d', repeat: [2, 2],
  }),
  gateDark: new THREE.MeshStandardMaterial({ color: 0x263b52, roughness: 0.55, metalness: 0.25 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffc43d, roughness: 0.32, metalness: 0.6, emissive: 0x5a3400, emissiveIntensity: 0.35 }),
  goldDark: new THREE.MeshStandardMaterial({ color: 0xb47c14, roughness: 0.4, metalness: 0.55 }),
  stoneLight: new THREE.MeshStandardMaterial({ color: 0xdbe6ef, roughness: 0.78 }),
  stoneMid: new THREE.MeshStandardMaterial({ color: 0x90a4b8, roughness: 0.82 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x33465c, roughness: 0.88 }),
  navy: new THREE.MeshStandardMaterial({ color: 0x17324d, roughness: 0.45, metalness: 0.35 }),
  pedestalTop: new THREE.MeshStandardMaterial({ color: 0xa9d8ef, roughness: 0.35, metalness: 0.3, emissive: 0x1a6b8c, emissiveIntensity: 0.45 }),
  hazardYellow: new THREE.MeshStandardMaterial({ color: 0xffcf3f, roughness: 0.55, emissive: 0x5c3c00, emissiveIntensity: 0.35 }),
  hazardDark: new THREE.MeshStandardMaterial({ color: 0x243247, roughness: 0.6 }),
  glowGreen: new THREE.MeshStandardMaterial({ color: 0x7dffb0, emissive: 0x2fe07a, emissiveIntensity: 1.7, roughness: 0.4 }),
  glowCyan: new THREE.MeshStandardMaterial({ color: 0x9beeff, emissive: 0x27c7ff, emissiveIntensity: 1.7, roughness: 0.35 }),
  glowWarm: new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffb23e, emissiveIntensity: 1.7, roughness: 0.45 }),
  glowRed: new THREE.MeshStandardMaterial({ color: 0xff8e8e, emissive: 0xff2a3d, emissiveIntensity: 1.7, roughness: 0.4 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x91613a, roughness: 0.9 }),
  trunkDark: new THREE.MeshStandardMaterial({ color: 0x6f4728, roughness: 0.9 }),
  leafA: new THREE.MeshStandardMaterial({ color: 0x2fa85a, roughness: 0.8 }),
  leafB: new THREE.MeshStandardMaterial({ color: 0x1f8a4c, roughness: 0.8 }),
  rockA: new THREE.MeshStandardMaterial({ color: 0x65788c, roughness: 0.92, flatShading: true }),
  rockB: new THREE.MeshStandardMaterial({ color: 0x8a8068, roughness: 0.94, flatShading: true }),
  rockC: new THREE.MeshStandardMaterial({ color: 0x4c5f73, roughness: 0.9, flatShading: true }),
};

const world = new THREE.Group();
scene.add(world);
const animated = {
  padRingMats: [],
  padTopMat: null,
  padHolo: null,
  gateBeacons: [],
  shieldMat: null,
  shieldMesh: null,
  bunkerBeacons: [],
  oceanMat: null,
  clouds: [],
  zoneStrips: [],
};
const cameraColliders = [];
function addCameraCollider(mesh) { cameraColliders.push(mesh); return mesh; }

function addBox(parent, w, h, d, material, x, y, z, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.castShadow !== false;
  mesh.receiveShadow = opts.receiveShadow !== false;
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  if (opts.rotX) mesh.rotation.x = opts.rotX;
  if (opts.rotZ) mesh.rotation.z = opts.rotZ;
  parent.add(mesh);
  if (opts.cameraCollider) addCameraCollider(mesh);
  return mesh;
}

// ---------------------------------------------------------------------------
// Ocean, sky friends & distant scenery
// ---------------------------------------------------------------------------
function buildOceanAndClouds() {
  const oceanMat = new THREE.MeshStandardMaterial({
    map: oceanTex, color: 0xffffff, roughness: 0.32, metalness: 0.16,
  });
  animated.oceanMat = oceanMat;
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(460, 520), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, -1.08, -140);
  ocean.receiveShadow = false;
  world.add(ocean);

  // chunky Roblox-ish clouds
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8fb9d8, emissiveIntensity: 0.3, fog: true });
  const cloudDefs = [
    [-56, 36, -36, 1.5], [42, 42, -72, 1.2], [-34, 47, -128, 1.8], [64, 38, -168, 1.35],
    [-70, 44, -218, 1.6], [28, 52, -262, 1.9], [-12, 40, -305, 1.25], [84, 48, -110, 1.5],
  ];
  for (const [x, y, z, s] of cloudDefs) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const parts = [[0, 0, 0, 5.2, 1.9, 3.1], [-4.1, -0.3, 0.3, 3.6, 1.5, 2.5], [4.0, -0.2, -0.2, 3.8, 1.6, 2.5], [1.4, 0.9, 0.1, 3.2, 1.5, 2.2], [-1.7, 0.75, -0.1, 2.7, 1.3, 2.0]];
    for (const [pxx, pyy, pzz, w, h, d] of parts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cloudMat);
      m.position.set(pxx, pyy, pzz);
      g.add(m);
    }
    g.scale.setScalar(s);
    world.add(g);
    animated.clouds.push({ group: g, speed: 0.25 + Math.random() * 0.35, baseX: x, phase: Math.random() * 6.28 });
  }
}

function makePalm(scale = 1, castShadow = true) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 4.8, 7), MAT.trunk);
  trunk.position.y = 2.4;
  trunk.rotation.z = 0.07;
  trunk.castShadow = castShadow;
  g.add(trunk);
  // trunk rings
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.025, 0.34 - i * 0.025, 0.15, 7), MAT.trunkDark);
    ring.position.set(-(i + 1) * 0.035, 0.7 + i * 1.05, 0);
    ring.rotation.z = 0.07;
    g.add(ring);
  }
  const crown = new THREE.Group();
  crown.position.set(-0.33, 4.82, 0);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.13, 0.7), i % 2 ? MAT.leafA : MAT.leafB);
    leaf.position.set(1.3, 0, 0);
    leaf.rotation.z = -0.34;
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 7) * Math.PI * 2 + 0.25;
    pivot.rotation.z = (i % 2 ? 0.08 : -0.05);
    leaf.castShadow = castShadow;
    pivot.add(leaf);
    // lifted leaf tip
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.58), i % 2 ? MAT.leafB : MAT.leafA);
    tip.position.set(2.25, 0.76, 0);
    tip.rotation.z = -0.8;
    pivot.add(tip);
    crown.add(pivot);
  }
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), MAT.trunkDark);
    nut.position.set(Math.cos(i * 2.1) * 0.32, -0.2, Math.sin(i * 2.1) * 0.32);
    crown.add(nut);
  }
  g.add(crown);
  g.scale.setScalar(scale);
  return g;
}

function buildDistantScenery() {
  const rng = mulberry32(98765);
  const rockGeos = [new THREE.DodecahedronGeometry(1, 0), new THREE.IcosahedronGeometry(1, 0)];
  const rockMats = [MAT.rockA, MAT.rockB, MAT.rockC];
  // Every rock keeps clear of the Safe Base (|x| <= 17, z -9.5..12.5) and of the runway +
  // bunker strip (|x| <= 16) by more than the rock's bounding radius (s * 1.03), so no
  // boulder can ever lean into the base, over the Speed Pad/pedestals or through a bunker.
  const spots = [
    [-31, 5, 11], [31, 4, 11], [-29, 21, 9], [29, 21, 9],
    [-33, -24, 14], [31, -52, 12], [-33.5, -76, 15], [31, -116, 13],
    [-34, -144, 16], [32, -172, 14], [-33, -212, 15], [31, -246, 12],
    [-35, -268, 16], [34, -300, 16],
    [-48, -60, 18], [50, -140, 20], [-52, -240, 18],
  ];
  const reef = new THREE.Group();
  for (const [x, z, s] of spots) {
    const rock = new THREE.Mesh(rockGeos[Math.floor(rng() * rockGeos.length)], rockMats[Math.floor(rng() * rockMats.length)]);
    const sy = s * (0.28 + rng() * 0.16);
    rock.scale.set(s * (0.72 + rng() * 0.3), sy, s * (0.68 + rng() * 0.28));
    rock.position.set(x, -1.1 + sy * 0.58, z);
    rock.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.35);
    // keep distant rocks cheap: no shadow casting
    rock.castShadow = false;
    rock.receiveShadow = false;
    reef.add(rock);
    if (rng() > 0.42) {
      const small = new THREE.Mesh(rockGeos[Math.floor(rng() * rockGeos.length)], rockMats[Math.floor(rng() * rockMats.length)]);
      small.scale.set(s * 0.3, sy * 0.6, s * 0.32);
      small.position.set(x + (rng() > 0.5 ? 1 : -1) * s * 0.55, -0.5 + sy * 0.25, z + (rng() - 0.5) * s * 0.5);
      small.rotation.y = rng() * 3;
      reef.add(small);
      if (rng() > 0.45) {
        const palm = makePalm(0.8 + rng() * 0.45, false);
        palm.position.set(x + (rng() - 0.5) * s * 0.3, -1.1 + sy * 1.05, z + (rng() - 0.5) * s * 0.3);
        palm.rotation.y = rng() * 6.28;
        reef.add(palm);
      }
    }
  }
  world.add(reef);

  // Safe Base corner palms — the two back palms grow out of the corner planters
  const basePalms = [[-15.4, 11.6, 0.96, 0.3], [15.4, 11.6, 0.9, -0.4], [15.7, -6.2, 0.84, 0.9], [-15.7, -6.2, 0.88, 2.1]];
  for (const [x, z, s, ry] of basePalms) {
    const palm = makePalm(s, true);
    palm.position.set(x, 0, z);
    palm.rotation.y = ry;
    world.add(palm);
  }
}

// ---------------------------------------------------------------------------
// Safe Base: platform, spawn decal, speed pad, tsunami barrier arch
// ---------------------------------------------------------------------------
function createSpawnDecalTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  roundRectPath(ctx, 12, 12, 232, 232, 44);
  ctx.fillStyle = 'rgba(240, 248, 252, 0.93)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.stroke();
  // classic spawn sun emblem
  ctx.save();
  ctx.translate(128, 108);
  ctx.fillStyle = '#7c8fa3';
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    roundRectPath(ctx, -18, -70, 36, 44, 10);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#8ea2b7';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#eef5fa';
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#6d8196';
  ctx.font = `900 34px ${BODY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPAWN', 128, 208);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createSpeedPadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const bg = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  bg.addColorStop(0, '#1b5f9d');
  bg.addColorStop(0.62, '#0f3c70');
  bg.addColorStop(1, '#071d3a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(88, 220, 255, 0.85)';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(128, 128, 108, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 210, 63, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.arc(128, 128, 90, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // chevrons
  ctx.fillStyle = 'rgba(94, 224, 255, 0.7)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(104, 34 + i * 10); ctx.lineTo(128, 46 + i * 10); ctx.lineTo(152, 34 + i * 10);
    ctx.lineTo(152, 42 + i * 10); ctx.lineTo(128, 54 + i * 10); ctx.lineTo(104, 42 + i * 10); ctx.closePath();
    ctx.fill();
  }
  // lightning bolt
  ctx.save();
  ctx.translate(128, 130);
  ctx.shadowColor = 'rgba(255, 196, 40, 0.85)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#5a3700';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(14, -68); ctx.lineTo(-38, 10); ctx.lineTo(-4, 10); ctx.lineTo(-20, 68);
  ctx.lineTo(42, -16); ctx.lineTo(6, -16); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function buildBase() {
  const base = new THREE.Group();

  // Foundation & green studded top slab (compact footprint: x -17..17, z -9.5..12.5)
  const baseW = BASE_HALF_W * 2;
  const baseD = BASE_Z_FAR - BASE_Z_NEAR;
  const baseCz = (BASE_Z_FAR + BASE_Z_NEAR) / 2;
  const foundation = addBox(base, baseW + 1.6, 2.2, baseD + 1.6, MAT.baseFoundation, 0, -1.55, baseCz, { castShadow: false });
  foundation.receiveShadow = false;
  const edgeMats = [MAT.baseSand, MAT.baseSand, MAT.greenTop, MAT.baseSand, MAT.baseSand, MAT.baseSand];
  const slab = new THREE.Mesh(new THREE.BoxGeometry(baseW, 0.6, baseD), edgeMats);
  slab.position.set(0, -0.3, baseCz); // top at y = 0
  slab.receiveShadow = true;
  slab.castShadow = false;
  base.add(slab);

  // Gold trim around the base sides
  const trimY = -0.05;
  addBox(base, baseW + 0.25, 0.12, 0.3, MAT.gold, 0, trimY, BASE_Z_FAR + 0.12, { castShadow: false });
  addBox(base, 0.3, 0.12, baseD + 0.2, MAT.gold, -BASE_HALF_W - 0.1, trimY, baseCz, { castShadow: false });
  addBox(base, 0.3, 0.12, baseD + 0.2, MAT.gold, BASE_HALF_W + 0.1, trimY, baseCz, { castShadow: false });

  // Spawn decal
  const decalMat = new THREE.MeshBasicMaterial({ map: createSpawnDecalTexture(), transparent: true, depthWrite: false, toneMapped: false });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), decalMat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(SPAWN_POINT.x, 0.025, SPAWN_POINT.z);
  decal.renderOrder = 1;
  base.add(decal);

  // Soft decorative planters at the back corners (non-colliding, out of the way).
  // The two back palm trees rise out of these planters.
  for (const sx of [-1, 1]) {
    addBox(base, 2.6, 0.5, 1.2, MAT.stoneLight, sx * 15.4, 0.25, 11.6, { castShadow: true });
    addBox(base, 2.2, 0.22, 0.85, new THREE.MeshStandardMaterial({ color: sx > 0 ? 0x4d9b62 : 0x3f8b58, roughness: 0.9 }), sx * 15.4, 0.58, 11.6, { castShadow: false });
  }

  // (No freestanding welcome sign: the arch already announces the Safe Base, and keeping
  // the deck clear keeps the compact base readable from every camera angle.)

  world.add(base);
}

function buildSpeedPad() {
  const g = new THREE.Group();
  g.position.set(SPEED_PAD.x, 0, SPEED_PAD.z);

  const baseCyl = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.32, 0.16, 40), MAT.navy);
  baseCyl.position.y = 0.08;
  baseCyl.receiveShadow = true;
  baseCyl.castShadow = true;
  g.add(baseCyl);

  const topTex = createSpeedPadTexture();
  const padTopMat = new THREE.MeshBasicMaterial({ map: topTex, transparent: false, toneMapped: false });
  animated.padTopMat = padTopMat;
  const topDisc = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), padTopMat);
  topDisc.rotation.x = -Math.PI / 2;
  topDisc.position.y = 0.168;
  g.add(topDisc);
  animated.padTopDisc = topDisc;

  const ringMatA = new THREE.MeshStandardMaterial({ color: 0x9df2ff, emissive: 0x25c8ff, emissiveIntensity: 1.8, roughness: 0.3, metalness: 0.3 });
  const ringMatB = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb01f, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 });
  animated.padRingMats.push(ringMatA, ringMatB);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.085, 10, 64), ringMatA);
  ringA.rotation.x = Math.PI / 2;
  ringA.position.y = 0.2;
  g.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.045, 8, 56), ringMatB);
  ringB.rotation.x = Math.PI / 2;
  ringB.position.y = 0.22;
  g.add(ringB);
  animated.padRings = [ringA, ringB];

  // floating holo badge
  const holo = createHoloTexture({
    width: 640, height: 190, eyebrow: '⚡ UPGRADE PAD', title: 'SPEED LAB',
    subtitle: 'Step on the pad to upgrade your speed', accent: '#ffd23f',
    titleSize: 68, subtitleSize: 25, eyebrowSize: 22, titleGradient: ['#fff5c2', '#ffd23f', '#ffae1a'],
  });
  const holoMat = new THREE.SpriteMaterial({ map: holo.tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const holoSprite = new THREE.Sprite(holoMat);
  holoSprite.scale.set(4.7, 1.4, 1);
  holoSprite.position.set(0, 4.15, 0);
  holoSprite.renderOrder = 5;
  g.add(holoSprite);
  animated.padHolo = holoSprite;

  // small energized pylons flanking the pad
  for (const sx of [-1, 1]) {
    const pylon = new THREE.Group();
    pylon.position.set(sx * 2.55, 0, 0.55 * sx);
    addBox(pylon, 0.34, 1.0, 0.34, MAT.gateDark, 0, 0.5, 0, { castShadow: true });
    addBox(pylon, 0.42, 0.14, 0.42, MAT.gold, 0, 1.05, 0, { castShadow: true });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), ringMatA);
    orb.position.y = 1.42;
    orb.castShadow = false;
    pylon.add(orb);
    g.add(pylon);
  }

  world.add(g);
}

function buildBaseArch() {
  const archZ = SAFE_Z - 0.15;
  const colW = 1.3, colH = 9.2, colD = 1.6;
  for (const sx of [-1, 1]) {
    const col = addBox(world, colW, colH, colD, MAT.gateStone, sx * 11.75, colH / 2, archZ, { cameraCollider: true });
    col.name = 'archColumn';
    // gold bands
    addBox(world, colW + 0.18, 0.35, colD + 0.18, MAT.gold, sx * 11.75, 2.6, archZ, { castShadow: false });
    addBox(world, colW + 0.18, 0.35, colD + 0.18, MAT.gold, sx * 11.75, 6.6, archZ, { castShadow: false });
    // cyan inlay strip facing base
    addBox(world, 0.22, 3.2, 0.08, MAT.glowCyan, sx * 11.75, 4.6, archZ + colD / 2 + 0.03, { castShadow: false });
    addBox(world, 0.5, 0.5, colD + 0.2, MAT.gateDark, sx * 11.75, colH + 0.1, archZ, { castShadow: true });
    // rotating-ish beacon
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff9da3, emissive: 0xff2437, emissiveIntensity: 0.3, roughness: 0.35 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), beaconMat);
    beacon.position.set(sx * 11.75, colH + 0.65, archZ);
    world.add(beacon);
    animated.gateBeacons.push(beaconMat);
  }
  const beam = addBox(world, 25.4, 1.75, 1.7, MAT.gateDark, 0, 10.12, archZ, { cameraCollider: true });
  beam.name = 'archBeam';
  addBox(world, 25.9, 0.22, 2.0, MAT.gold, 0, 11.05, archZ, { castShadow: false });

  const signOpts = {
    width: 1024, height: 220, eyebrow: 'TSUNAMI BARRIER  •  NO WAVE ZONE',
    title: 'SAFE BASE', subtitle: 'Tsunamis crash here and never enter',
    accent: '#ffd23f', titleSize: 92, subtitleSize: 27, eyebrowSize: 21,
    titleGradient: ['#ffffff', '#fff2b0', '#ffcf3a'],
    bgTop: 'rgba(9,38,56,0.97)', bgBottom: 'rgba(4,18,31,0.98)', radius: 30,
  };
  const signFront = makeHoloPlane(signOpts, 15.5, 3.35);
  signFront.position.set(0, 9.9, archZ + 0.9);
  world.add(signFront);
  const signBack = makeHoloPlane(signOpts, 15.5, 3.35);
  signBack.position.set(0, 9.9, archZ - 0.9);
  signBack.rotation.y = Math.PI;
  world.add(signBack);

  // threshold warning line on the floor
  addBox(world, 21.6, 0.035, 0.34, MAT.glowCyan, 0, 0.03, SAFE_Z - 0.05, { castShadow: false, receiveShadow: false });
  addBox(world, 21.6, 0.035, 0.18, MAT.glowGreen, 0, 0.03, SAFE_Z + 0.55, { castShadow: false, receiveShadow: false });

  // Emergency energy shield that flares when the tsunami hits the barrier
  const shieldCanvas = document.createElement('canvas');
  shieldCanvas.width = 256; shieldCanvas.height = 256;
  const sctx = shieldCanvas.getContext('2d');
  const sg = sctx.createLinearGradient(0, 256, 0, 0);
  sg.addColorStop(0, 'rgba(120, 240, 255, 0.72)');
  sg.addColorStop(0.35, 'rgba(60, 180, 255, 0.28)');
  sg.addColorStop(1, 'rgba(90, 200, 255, 0.02)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 256, 256);
  sctx.strokeStyle = 'rgba(190, 248, 255, 0.55)';
  sctx.lineWidth = 2;
  for (let i = 0; i <= 16; i++) {
    sctx.beginPath(); sctx.moveTo(i * 16, 256); sctx.lineTo(i * 16 + 60, 0); sctx.stroke();
  }
  sctx.fillStyle = 'rgba(160, 240, 255, 0.2)';
  for (let y = 20; y < 256; y += 28) sctx.fillRect(0, y, 256, 5);
  const shieldTex = new THREE.CanvasTexture(shieldCanvas);
  shieldTex.colorSpace = THREE.SRGBColorSpace;
  const shieldMat = new THREE.MeshBasicMaterial({
    map: shieldTex, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
  });
  animated.shieldMat = shieldMat;
  const shieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(21.8, 26), shieldMat);
  shieldMesh.position.set(0, 12.6, WAVE_STOP_Z - 0.15);
  shieldMesh.renderOrder = 9;
  shieldMesh.visible = false;
  world.add(shieldMesh);
  animated.shieldMesh = shieldMesh;
}

// ---------------------------------------------------------------------------
// The Tsunami Danger Zone — runway, walls, zone gates, safe bunkers, lamps
// ---------------------------------------------------------------------------
function describeTopOdds(zone) {
  return zone.odds
    .map((p, i) => ({ p, name: RARITIES[i].name }))
    .filter((o) => o.p >= 0.03)
    .sort((a, b) => b.p - a.p)
    .slice(0, 3)
    .map((o) => `${o.name} ${Math.round(o.p * 100)}%`)
    .join('  •  ');
}

function createDashTexture() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 16, 64);
  roundRectPath(ctx, 4, 8, 8, 48, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 46);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCorridor() {
  const corridor = new THREE.Group();

  // Long stone runway from z = -9.4 to z = -312 (playable to z = -299)
  const floorLen = 302.6, floorCenterZ = -9.4 - floorLen / 2;
  const floorMats = [MAT.corridorBase, MAT.corridorBase, MAT.corridorFloor, MAT.corridorBase, MAT.corridorBase, MAT.corridorBase];
  const floor = new THREE.Mesh(new THREE.BoxGeometry(21.6, 1.1, floorLen), floorMats);
  floor.position.set(0, -0.55, floorCenterZ);
  floor.receiveShadow = true;
  corridor.add(floor);

  // Subtle dashed centre line
  const dashMat = new THREE.MeshBasicMaterial({ map: createDashTexture(), transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
  const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 292), dashMat);
  dash.rotation.x = -Math.PI / 2;
  dash.position.set(0, 0.022, -155.5);
  dash.renderOrder = 1;
  corridor.add(dash);

  // Coloured zone edge lights
  for (const zone of ZONES) {
    const zNear = zone.id === 0 ? -9.75 : -zone.from;
    const zFar = zone.id === ZONES.length - 1 ? -311.5 : -zone.to;
    const len = zNear - zFar;
    const mat = new THREE.MeshBasicMaterial({ color: zone.color, transparent: true, opacity: 0.8, toneMapped: false });
    animated.zoneStrips.push(mat);
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.3, len), mat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(sx * 9.48, 0.024, (zNear + zFar) / 2);
      strip.renderOrder = 1;
      corridor.add(strip);
    }
  }

  // Side parapet walls with gaps for the bunkers
  for (const side of [-1, 1]) {
    const gaps = BUNKERS.filter((b) => b.side === side)
      .map((b) => ({ zNear: b.z + 3.45, zFar: b.z - 3.45 }))
      .sort((a, b) => b.zNear - a.zNear);
    const addWall = (zA, zB) => {
      const len = zA - zB;
      if (len < 0.4) return;
      addBox(corridor, 0.55, 1.3, len, MAT.corridorWall, side * 11.15, 0.65, (zA + zB) / 2, { castShadow: true, cameraCollider: true });
      addBox(corridor, 0.68, 0.13, len, MAT.corridorCap, side * 11.15, 1.36, (zA + zB) / 2, { castShadow: false });
    };
    let cursor = -9.4;
    for (const gap of gaps) {
      addWall(cursor, gap.zNear);
      cursor = gap.zFar;
    }
    addWall(cursor, -312);
  }

  // Warm lantern posts along the walls
  for (let i = 0; i < 13; i++) {
    const z = -20 - i * 22;
    if (BUNKERS.some((b) => Math.abs(b.z - z) < 5.2)) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * 11.15;
    addBox(corridor, 0.18, 1.85, 0.18, MAT.gateDark, x, 2.34, z, { castShadow: false });
    addBox(corridor, 0.52, 0.18, 0.52, MAT.gateDark, x, 3.28, z, { castShadow: false });
    addBox(corridor, 0.34, 0.42, 0.34, MAT.glowWarm, x, 3.56, z, { castShadow: false });
    addBox(corridor, 0.46, 0.1, 0.46, MAT.gold, x, 3.82, z, { castShadow: false });
  }

  world.add(corridor);
}

function buildZoneGate(zone) {
  if (zone.id === 0) return;
  const z = -zone.from;
  const accent = zone.color;
  const accentMat = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  for (const sx of [-1, 1]) {
    addBox(world, 0.7, 9.3, 0.7, MAT.gateDark, sx * 11.4, 4.65, z, { castShadow: true, cameraCollider: true });
    addBox(world, 0.2, 5.2, 0.08, accentMat, sx * 11.4, 4.5, z + 0.37, { castShadow: false });
    addBox(world, 0.82, 0.32, 0.82, MAT.gold, sx * 11.4, 9.42, z, { castShadow: false });
  }
  addBox(world, 23.5, 3.3, 0.62, MAT.gateStone, 0, 8.3, z, { castShadow: true, cameraCollider: true });
  addBox(world, 23.8, 0.22, 0.86, MAT.gold, 0, 9.98, z, { castShadow: false });

  const opts = {
    width: 1024, height: 176,
    eyebrow: `DISTANCE ${zone.from}m – ${zone.to}m`,
    title: `ZONE ${zone.id + 1}  •  ${zone.name.toUpperCase()}`,
    subtitle: `${zone.tagline.toUpperCase()}  •  ${describeTopOdds(zone)}`,
    accent, titleSize: 62, subtitleSize: 24, eyebrowSize: 19, radius: 24, borderWidth: 5,
    bgTop: 'rgba(9,27,45,0.97)', bgBottom: 'rgba(4,15,27,0.98)',
    titleGradient: ['#ffffff', '#d9f4ff', accent],
  };
  const front = makeHoloPlane(opts, 19.4, 3.33);
  front.position.set(0, 8.3, z + 0.36);
  world.add(front);
  const back = makeHoloPlane(opts, 19.4, 3.33);
  back.position.set(0, 8.3, z - 0.36);
  back.rotation.y = Math.PI;
  world.add(back);
}

function buildFinishGate() {
  const z = -300.35;
  for (const sx of [-1, 1]) {
    addBox(world, 0.7, 9.3, 0.7, MAT.gateDark, sx * 11.4, 4.65, z, { castShadow: true, cameraCollider: true });
    addBox(world, 0.2, 5.2, 0.08, MAT.glowRed, sx * 11.4, 4.5, z + 0.37, { castShadow: false });
    addBox(world, 0.82, 0.32, 0.82, MAT.gold, sx * 11.4, 9.42, z, { castShadow: false });
  }
  addBox(world, 23.5, 3.3, 0.62, MAT.gateStone, 0, 8.3, z, { castShadow: true, cameraCollider: true });
  addBox(world, 23.8, 0.22, 0.86, MAT.gold, 0, 9.98, z, { castShadow: false });
  const opts = {
    width: 1024, height: 176, eyebrow: 'ZONE 5  •  COSMIC ABYSS',
    title: 'END OF RUNWAY', subtitle: 'Secret blocks lurk just before the edge  •  turn back before the wave!',
    accent: '#ff8fa3', titleSize: 62, subtitleSize: 24, eyebrowSize: 19, radius: 24, borderWidth: 5,
    bgTop: 'rgba(44,12,28,0.97)', bgBottom: 'rgba(18,7,18,0.98)',
    titleGradient: ['#ffffff', '#ffd0d9', '#ff5e7d'],
  };
  const front = makeHoloPlane(opts, 19.4, 3.33);
  front.position.set(0, 8.3, z + 0.36);
  world.add(front);
  const back = makeHoloPlane(opts, 19.4, 3.33);
  back.position.set(0, 8.3, z - 0.36);
  back.rotation.y = Math.PI;
  world.add(back);
}

function buildBunker(b) {
  const s = b.side, zc = b.z;

  // floor at walkway height
  addBox(world, 5.0, 0.42, 7.3, MAT.bunkerFloor, s * 13.05, -0.2, zc, { castShadow: false });
  // glowing entry + floor strips
  addBox(world, 0.16, 0.045, 5.7, MAT.glowGreen, s * 10.86, 0.028, zc, { castShadow: false });
  addBox(world, 0.16, 0.045, 5.7, MAT.glowGreen, s * 14.35, 0.028, zc, { castShadow: false });

  // back wall & side walls
  addBox(world, 0.6, 4.65, 7.84, MAT.bunkerWall, s * 15.32, 2.325, zc, { cameraCollider: true });
  addBox(world, 5.0, 4.65, 0.52, MAT.bunkerWall, s * 13.0, 2.325, zc + 3.66, { cameraCollider: true });
  addBox(world, 5.0, 4.65, 0.52, MAT.bunkerWall, s * 13.0, 2.325, zc - 3.66, { cameraCollider: true });

  // roof slab
  addBox(world, 5.75, 0.65, 7.86, MAT.bunkerRoof, s * 12.8, 4.975, zc, { cameraCollider: true });
  // roof trim
  addBox(world, 5.8, 0.2, 0.12, MAT.hazardYellow, s * 12.8, 5.04, zc + 3.94, { castShadow: false });
  addBox(world, 0.12, 0.2, 7.9, MAT.hazardYellow, s * 9.9, 5.04, zc, { castShadow: false });
  addBox(world, 5.5, 0.08, 7.5, MAT.gateDark, s * 12.8, 5.34, zc, { castShadow: false });

  // ceiling light bar
  addBox(world, 0.3, 0.1, 4.9, MAT.glowCyan, s * 13.2, 4.6, zc, { castShadow: false });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 1.2), MAT.glowWarm);
  bulb.position.set(s * 12.6, 4.55, zc);
  world.add(bulb);

  // beacon material (pulses)
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xa9ffc9, emissive: 0x2fe07a, emissiveIntensity: 1.4, roughness: 0.35 });
  animated.bunkerBeacons.push({ mat: beaconMat, phase: b.id * 1.1 });
  // entrance corner light strips
  addBox(world, 0.14, 3.3, 0.14, beaconMat, s * 10.76, 1.72, zc - 3.3, { castShadow: false });
  addBox(world, 0.14, 3.3, 0.14, beaconMat, s * 10.76, 1.72, zc + 3.3, { castShadow: false });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), beaconMat);
  orb.position.set(s * 10.15, 5.6, zc + 3.55);
  world.add(orb);

  // roof-top sign facing runners approaching from base
  const arrow = s > 0 ? '→' : '←';
  const signOpts = {
    width: 640, height: 176, eyebrow: `SHELTER ${b.id + 1}  •  ${distanceLabel(zc)}m`,
    title: s > 0 ? `SAFE BUNKER  ${arrow}` : `${arrow}  SAFE BUNKER`,
    subtitle: 'Step inside — fully protected from the wave',
    accent: '#7dffb0', titleSize: 57, subtitleSize: 22, eyebrowSize: 19, radius: 24, borderWidth: 5,
    bgTop: 'rgba(7,48,38,0.97)', bgBottom: 'rgba(3,24,20,0.98)',
    titleGradient: ['#ffffff', '#c8ffe0', '#5df2a4'],
  };
  const sign = makeHoloPlane(signOpts, 5.5, 1.51);
  sign.position.set(s * 12.75, 5.98, zc + 3.82);
  world.add(sign);
  addBox(world, 0.14, 0.9, 0.14, MAT.gateDark, s * 12.75 + 2.1, 5.2, zc + 3.72, { castShadow: false });
  addBox(world, 0.14, 0.9, 0.14, MAT.gateDark, s * 12.75 - 2.1, 5.2, zc + 3.72, { castShadow: false });

  // interior back-wall sign
  const inside = makeHoloPlane({
    width: 512, height: 160, eyebrow: `BUNKER ${b.id + 1}`, title: 'SAFE ZONE',
    subtitle: 'The wave passes right over', accent: '#7dffb0', titleSize: 62, subtitleSize: 23, eyebrowSize: 22,
    bgTop: 'rgba(7,40,34,0.95)', bgBottom: 'rgba(3,20,18,0.97)',
  }, 3.5, 1.09);
  inside.position.set(s * 14.99, 3.0, zc);
  inside.rotation.y = -s * Math.PI / 2;
  world.add(inside);

  // a small supply crate beyond the player's reach
  addBox(world, 0.7, 0.8, 1.4, MAT.goldDark, s * 14.62, 0.4, zc - 1.6, { castShadow: false });
  addBox(world, 0.72, 0.12, 1.42, MAT.hazardYellow, s * 14.62, 0.72, zc - 1.6, { castShadow: false });
}

function buildBunkers() {
  for (const b of BUNKERS) buildBunker(b);
}

// ---------------------------------------------------------------------------
// Pedestals (6 slots on the Safe Base)
// ---------------------------------------------------------------------------
const pedestals = [];

function buildPedestals() {
  PEDESTAL_POSITIONS.forEach((pos, index) => {
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 0.3, 28), MAT.stoneLight);
    base.position.y = 0.15;
    base.castShadow = true; base.receiveShadow = true;
    g.add(base);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.17, 0.075, 8, 36), MAT.gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.32;
    g.add(trim);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.96, 0.44, 24), MAT.stoneMid);
    stem.position.y = 0.56;
    stem.castShadow = true; stem.receiveShadow = true;
    g.add(stem);

    const capMat = new THREE.MeshStandardMaterial({ color: 0xa9d8ef, emissive: 0x1a6b8c, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.3 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.16, 32), capMat);
    cap.position.y = 0.86;
    cap.castShadow = true; cap.receiveShadow = true;
    g.add(cap);

    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.045, 8, 36), MAT.gold);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 0.95;
    g.add(topRing);

    // Glowing halo ring around the block position
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x99e7ff, emissive: 0x2ac8ff, emissiveIntensity: 1.3, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.038, 8, 44), ringMat);
    ring.rotation.order = 'YXZ';
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.2;
    ring.visible = false;
    g.add(ring);

    // Ghost placeholder block
    const ghost = new THREE.Group();
    ghost.position.y = 2.2;
    const ghostCube = new THREE.Mesh(blockGeo, new THREE.MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.09, depthWrite: false }));
    ghostCube.scale.setScalar(0.9);
    ghost.add(ghostCube);
    const ghostEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.25, 1.25, 1.25)),
      new THREE.LineBasicMaterial({ color: 0xc7ecff, transparent: true, opacity: 0.55 }),
    );
    ghost.add(ghostEdges);
    g.add(ghost);

    const label = new THREE.Sprite(slotLabelMats[index]);
    label.scale.set(3.2, 0.92, 1); // sized to sit cleanly between the tighter 4.6 m pedestal spacing
    label.position.set(0, 3.95, 0);
    label.renderOrder = 5;
    g.add(label);

    world.add(g);

    pedestals.push({
      index, x: pos.x, z: pos.z, group: g, ghost, ghostLabel: label, ring, ringMat, capMat,
      entity: null, pop: 0, phase: index * 1.13,
    });
  });
}

// ---------------------------------------------------------------------------
// Player character — articulated blocky Roblox-style hero
// ---------------------------------------------------------------------------
function createFaceTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#ffce4f';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f2b93b';
  ctx.fillRect(0, 56, 64, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, 64, 6);
  // eyes
  ctx.fillStyle = '#1b2233';
  ctx.fillRect(15, 22, 9, 11);
  ctx.fillRect(40, 22, 9, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(17, 24, 3, 3);
  ctx.fillRect(42, 24, 3, 3);
  // eyebrows
  ctx.fillStyle = '#8c5a16';
  ctx.fillRect(13, 17, 12, 3);
  ctx.fillRect(39, 17, 12, 3);
  // cheeks
  ctx.fillStyle = 'rgba(255, 110, 110, 0.42)';
  ctx.fillRect(8, 38, 9, 5);
  ctx.fillRect(47, 38, 9, 5);
  // smile
  ctx.strokeStyle = '#6b2a1c';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(32, 38, 10, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTorsoFrontTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#1f7ae6';
  ctx.fillRect(0, 0, 64, 64);
  // hood shading
  ctx.fillStyle = '#155fbe';
  ctx.fillRect(0, 0, 64, 7);
  ctx.fillRect(0, 0, 5, 64);
  ctx.fillRect(59, 0, 5, 64);
  ctx.fillStyle = '#2b8cf5';
  ctx.fillRect(7, 9, 50, 3);
  // hoodie strings
  ctx.fillStyle = '#eaf6ff';
  ctx.fillRect(21, 8, 3, 16);
  ctx.fillRect(40, 8, 3, 16);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(20, 22, 5, 3);
  ctx.fillRect(39, 22, 5, 3);
  // pocket
  ctx.strokeStyle = '#1253a8';
  ctx.lineWidth = 3;
  ctx.strokeRect(21, 44, 22, 11);
  // lightning badge
  ctx.fillStyle = '#0d3f86';
  ctx.beginPath(); ctx.arc(32, 33, 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#6cd3ff';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(32, 33, 12, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(34, 24); ctx.lineTo(26, 34); ctx.lineTo(31, 34); ctx.lineTo(29, 42); ctx.lineTo(39, 31); ctx.lineTo(33, 31); ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const player = {
  group: new THREE.Group(),
  model: new THREE.Group(),
  legL: null, legR: null, armL: null, armR: null,
  carryPivot: new THREE.Group(),
  x: SPAWN_POINT.x, y: 0, z: SPAWN_POINT.z,
  vy: 0, grounded: true,
  yaw: Math.PI, targetYaw: Math.PI,
  walkPhase: 0, moveAmount: 0, currentSpeed: 0,
  legAmp: 0,
};

function buildPlayer() {
  const g = player.group;
  const model = player.model;
  g.add(model);

  const shirtSide = new THREE.MeshStandardMaterial({ color: 0x1f7ae6, roughness: 0.74 });
  const shirtBack = new THREE.MeshStandardMaterial({ color: 0x1b6bd0, roughness: 0.74 });
  const shirtFront = new THREE.MeshStandardMaterial({ map: createTorsoFrontTexture(), roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffce4f, roughness: 0.66 });
  const faceFront = new THREE.MeshStandardMaterial({ map: createFaceTexture(), roughness: 0.66 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x243a75, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fb, roughness: 0.6 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xd63b4a, roughness: 0.6 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xe83d4d, roughness: 0.72 });
  const capBrimMat = new THREE.MeshStandardMaterial({ color: 0xc22d3d, roughness: 0.72 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });

  function makePart(geo, mats, x, y, z, parent = model) {
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  }

  // Legs (pivot at hip, y = 1.08)
  function makeLeg(sideX) {
    const pivot = new THREE.Group();
    pivot.position.set(sideX * 0.33, 1.08, 0);
    makePart(new THREE.BoxGeometry(0.52, 1.0, 0.6), pantsMat, 0, -0.5, 0, pivot);
    // rolled cuff
    makePart(new THREE.BoxGeometry(0.56, 0.13, 0.64), new THREE.MeshStandardMaterial({ color: 0x33509a, roughness: 0.78 }), 0, -0.92, 0, pivot);
    makePart(new THREE.BoxGeometry(0.56, 0.22, 0.76), shoeMat, 0, -1.0, 0.07, pivot);
    makePart(new THREE.BoxGeometry(0.58, 0.08, 0.78), soleMat, 0, -1.095, 0.07, pivot);
    model.add(pivot);
    return pivot;
  }
  player.legL = makeLeg(1);
  player.legR = makeLeg(-1);

  // Torso (front is +Z)
  const torsoMats = [shirtSide, shirtSide, shirtSide, shirtSide, shirtFront, shirtBack];
  makePart(new THREE.BoxGeometry(1.2, 1.28, 0.68), torsoMats, 0, 1.74, 0);
  // waist belt
  makePart(new THREE.BoxGeometry(1.24, 0.14, 0.72), new THREE.MeshStandardMaterial({ color: 0x152c5c, roughness: 0.72 }), 0, 1.12, 0);
  // hood behind neck
  makePart(new THREE.BoxGeometry(0.86, 0.26, 0.28), shirtBack, 0, 2.28, -0.28);

  // Head
  const headMats = [skinMat, skinMat, skinMat, skinMat, faceFront, skinMat];
  makePart(new THREE.BoxGeometry(0.88, 0.86, 0.84), headMats, 0, 2.86, 0);
  // cap
  makePart(new THREE.BoxGeometry(0.94, 0.25, 0.9), capMat, 0, 3.33, 0);
  makePart(new THREE.BoxGeometry(0.82, 0.1, 0.52), capBrimMat, 0, 3.235, 0.66);
  makePart(new THREE.BoxGeometry(0.28, 0.18, 0.05), whiteMat, 0, 3.34, 0.465);
  const capBtn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), whiteMat);
  capBtn.position.set(0, 3.48, 0);
  capBtn.castShadow = true;
  model.add(capBtn);

  // Arms (pivot at shoulder, y = 2.28)
  function makeArm(sideX) {
    const pivot = new THREE.Group();
    pivot.position.set(sideX * 0.86, 2.28, 0);
    makePart(new THREE.BoxGeometry(0.48, 0.86, 0.6), shirtSide, 0, -0.4, 0, pivot);
    makePart(new THREE.BoxGeometry(0.5, 0.16, 0.62), new THREE.MeshStandardMaterial({ color: 0x155fbe, roughness: 0.75 }), 0, -0.79, 0, pivot);
    makePart(new THREE.BoxGeometry(0.44, 0.36, 0.52), skinMat, 0, -0.99, 0, pivot);
    // shoulder patch
    makePart(new THREE.BoxGeometry(0.5, 0.17, 0.64), new THREE.MeshStandardMaterial({ color: 0x2b8cf5, roughness: 0.74 }), 0, -0.02, 0, pivot);
    model.add(pivot);
    return pivot;
  }
  player.armL = makeArm(1);
  player.armR = makeArm(-1);

  // Carry pivot — holds the block over the head
  player.carryPivot.position.set(0, 4.16, 0.06);
  model.add(player.carryPivot);

  // subtle character glow ring under the feet
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.92, 32),
    new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  g.add(ring);

  g.position.set(player.x, 0, player.z);
  g.rotation.y = player.yaw;
  scene.add(g);
}

function updatePlayerAnimation(dt, time) {
  const moving = player.currentSpeed > 0.25;
  const carry = Boolean(state.carrying);
  const targetAmp = !player.grounded ? 0.26 : moving ? Math.min(0.88, 0.28 + player.currentSpeed * 0.055) : 0;
  player.legAmp = damp(player.legAmp, targetAmp, 10, dt);
  const speedRatio = clamp(player.currentSpeed / Math.max(1, speedBase()), 0, 1.6);
  if (player.grounded && moving) player.walkPhase += dt * (5.4 + speedRatio * 5.6);
  const s = Math.sin(player.walkPhase);
  const c = Math.cos(player.walkPhase);

  let legLTarget, legRTarget, armLX, armRX, armLZ, armRZ;
  if (!player.grounded) {
    legLTarget = 0.42; legRTarget = -0.32;
    if (carry) { armLX = -2.96; armRX = -2.96; armLZ = -0.17; armRZ = 0.17; }
    else { armLX = -0.95; armRX = -0.55; armLZ = 0.32; armRZ = -0.32; }
  } else if (carry) {
    legLTarget = s * player.legAmp; legRTarget = -s * player.legAmp;
    const armBob = moving ? Math.sin(player.walkPhase * 2) * 0.045 : Math.sin(time * 2.4) * 0.035;
    armLX = -2.98 + armBob; armRX = -2.98 + armBob; armLZ = -0.17; armRZ = 0.17;
  } else {
    legLTarget = s * player.legAmp; legRTarget = -s * player.legAmp;
    const swing = -s * Math.min(0.9, player.legAmp * 0.95);
    armLX = swing; armRX = -swing; armLZ = 0.06; armRZ = -0.06;
  }

  const k = 14;
  player.legL.rotation.x = damp(player.legL.rotation.x, legLTarget, k, dt);
  player.legR.rotation.x = damp(player.legR.rotation.x, legRTarget, k, dt);
  player.armL.rotation.x = damp(player.armL.rotation.x, armLX, k, dt);
  player.armR.rotation.x = damp(player.armR.rotation.x, armRX, k, dt);
  player.armL.rotation.z = damp(player.armL.rotation.z, armLZ, k, dt);
  player.armR.rotation.z = damp(player.armR.rotation.z, armRZ, k, dt);

  // model bob, waddle & lean
  const bob = player.grounded
    ? (moving ? Math.abs(s) * 0.075 : Math.sin(time * 2.1) * 0.018)
    : 0.05;
  player.model.position.y = damp(player.model.position.y, bob, 14, dt);
  const lean = player.grounded && moving ? 0.055 + speedRatio * 0.03 : (!player.grounded ? -0.06 : 0);
  player.model.rotation.x = damp(player.model.rotation.x, lean, 8, dt);
  const roll = player.grounded && moving ? c * 0.035 : 0;
  player.model.rotation.z = damp(player.model.rotation.z, roll, 8, dt);
  // head gentle bob/turn
  // (head is part of the model, so body bob moves it naturally)

  // carried block hovers and spins above the head
  if (state.carrying) {
    const ent = state.carrying;
    ent.group.position.set(0, Math.sin(time * 3.2) * 0.06, 0);
    ent.group.rotation.y += dt * 0.9;
    ent.group.rotation.z = Math.sin(time * 2.4) * 0.045;
  }
}

// ---------------------------------------------------------------------------
// Block entities, runway anchors & pedestal economy
// ---------------------------------------------------------------------------
const anchors = [];
const entityPool = [];
let entityCounter = 0;

function applyRarityToEntity(ent, rarityIndex) {
  ent.rarityIndex = rarityIndex;
  ent.cube.material = rarityMaterials[rarityIndex].materials;
  ent.glow.material = glowSpriteMats[rarityIndex];
  ent.glow.scale.setScalar(4.0 + rarityIndex * 0.38);
  ent.beam.material = beamMats[rarityIndex];
  ent.beam.visible = true;
  ent.beam.scale.set(0.85 + rarityIndex * 0.08, 1 + rarityIndex * 0.13, 0.85 + rarityIndex * 0.08);
  ent.label.material = rarityLabelMats[rarityIndex];
  ent.phase = Math.random() * Math.PI * 2;
  ent.spin = 0.72 + rarityIndex * 0.13;
}

function createBlockEntity(rarityIndex) {
  let ent = entityPool.pop();
  if (!ent) {
    const group = new THREE.Group();
    const cube = new THREE.Mesh(blockGeo, rarityMaterials[rarityIndex].materials);
    cube.castShadow = true;
    cube.receiveShadow = false;
    group.add(cube);

    const glow = new THREE.Sprite(glowSpriteMats[rarityIndex]);
    glow.scale.set(4.2, 4.2, 1);
    glow.renderOrder = 3;
    group.add(glow);

    const beam = new THREE.Mesh(beamGeo, beamMats[rarityIndex]);
    beam.position.y = 4.85;
    beam.renderOrder = 2;
    beam.castShadow = false;
    group.add(beam);

    const label = createChildLabelSprite(rarityLabelMats[rarityIndex], 1);
    group.add(label);

    ent = {
      id: ++entityCounter, group, cube, glow, beam, label,
      rarityIndex, active: false, location: 'none', anchor: null,
      phase: 0, spin: 0.8, baseX: 0, baseZ: 0,
    };
  }
  applyRarityToEntity(ent, rarityIndex);
  ent.group.scale.setScalar(1);
  ent.group.rotation.set(0, Math.random() * Math.PI * 2, 0);
  ent.group.visible = true;
  return ent;
}

function releaseEntity(ent) {
  if (!ent) return;
  ent.group.removeFromParent();
  ent.active = false;
  ent.location = 'none';
  ent.anchor = null;
  ent.group.scale.setScalar(1);
  if (!entityPool.includes(ent)) entityPool.push(ent);
}

function placeEntityInWorld(ent, anchor, x, z, rarityIndex) {
  ent.group.removeFromParent();
  applyRarityToEntity(ent, rarityIndex);
  ent.active = true;
  ent.location = 'world';
  ent.anchor = anchor;
  ent.baseX = x;
  ent.baseZ = z;
  ent.group.scale.setScalar(1);
  ent.group.position.set(x, 1.35, z);
  ent.group.rotation.set(0, Math.random() * Math.PI * 2, 0);
  ent.group.visible = true;
  world.add(ent.group);
  return ent;
}

function buildAnchors() {
  const rng = mulberry32(20261225);
  for (let z = -15; z >= -295; z -= 11.5) {
    if (BUNKERS.some((b) => Math.abs(b.z - z) < 4.8)) continue;
    let x = (rng() * 2 - 1) * 7.3;
    if (Math.abs(x) < 2.0) x = x < 0 ? -2.6 : 2.6;
    anchors.push({
      id: anchors.length, x, z, zone: zoneForZ(z),
      entity: null, respawnTimer: 0, respawnDelay: 0,
    });
  }
}

function spawnEntityAtAnchor(anchor, rarityIndex) {
  const ent = createBlockEntity(rarityIndex);
  anchor.entity = ent;
  anchor.respawnTimer = 0;
  placeEntityInWorld(ent, anchor, anchor.x, anchor.z, rarityIndex);
  return ent;
}

function initialiseAnchors() {
  anchors.forEach((anchor, index) => {
    let rarity;
    if (index === 0) rarity = 0;
    else if (index === 1) rarity = 0;
    else if (index === 2) rarity = 1;
    else rarity = rollRarity(anchor.zone);
    spawnEntityAtAnchor(anchor, rarity);
  });
}

function updateAnchors(dt) {
  for (const anchor of anchors) {
    if (anchor.entity) continue;
    if (anchor.respawnTimer > 0) {
      anchor.respawnTimer -= dt;
      if (anchor.respawnTimer <= 0) {
        anchor.respawnTimer = 0;
        spawnEntityAtAnchor(anchor, rollRarity(anchor.zone));
      }
    }
  }
}

function updateWorldBlocks(dt, time) {
  for (const anchor of anchors) {
    const ent = anchor.entity;
    if (!ent || ent.location !== 'world') continue;
    ent.group.position.y = 1.35 + Math.sin(time * 2.05 + ent.phase) * 0.17;
    ent.group.rotation.y += dt * ent.spin;
    // gentle pulse on the additive beam
    const pulse = 0.88 + 0.12 * Math.sin(time * 3.1 + ent.phase);
    ent.group.scale.setScalar(pulse * 0.02 + 0.98);
  }
}

function getCarrySlow(ent) {
  if (!ent) return 0;
  return RARITIES[ent.rarityIndex].carrySlow * carryPenaltyFactor();
}

function getPlayerMoveSpeed() {
  const base = speedBase();
  if (state.carrying) return base * (1 - getCarrySlow(state.carrying));
  return base;
}

function getPassiveIncome() {
  let total = 0;
  for (const p of pedestals) if (p.entity) total += RARITIES[p.entity.rarityIndex].rate;
  return total;
}

function getPedestalCount() {
  let count = 0;
  for (const p of pedestals) if (p.entity) count++;
  return count;
}

function applySlotVisual(slot) {
  if (slot.entity) {
    const r = RARITIES[slot.entity.rarityIndex];
    slot.ghost.visible = false;
    slot.ghostLabel.visible = false;
    slot.ring.visible = true;
    slot.ringMat.color.set(r.color);
    slot.ringMat.emissive.set(r.color);
    slot.ringMat.emissiveIntensity = 1.25;
    slot.capMat.color.set(r.color);
    slot.capMat.emissive.set(r.color);
    slot.capMat.emissiveIntensity = 0.55;
  } else {
    slot.ghost.visible = true;
    slot.ghostLabel.visible = true;
    slot.ring.visible = false;
    slot.ringMat.color.set(0x99e7ff);
    slot.ringMat.emissive.set(0x2ac8ff);
    slot.capMat.color.set(0xa9d8ef);
    slot.capMat.emissive.set(0x1a6b8c);
    slot.capMat.emissiveIntensity = 0.45;
  }
}

function attachEntityToPedestal(slot, ent, animatePop = true) {
  ent.group.removeFromParent();
  ent.active = false;
  ent.location = 'pedestal';
  ent.anchor = null;
  ent.group.scale.setScalar(animatePop ? 0.01 : 1);
  ent.group.position.set(0, 2.2, 0);
  ent.group.rotation.set(0, Math.random() * Math.PI * 2, 0);
  ent.group.visible = true;
  ent.beam.visible = true;
  slot.group.add(ent.group);
  slot.entity = ent;
  slot.spawnT = animatePop ? 0 : 1;
  slot.popPulse = animatePop ? 1 : 0;
  state.pedestals[slot.index] = ent.rarityIndex;
  applySlotVisual(slot);
}

function initialisePedestalsFromState() {
  for (const slot of pedestals) {
    const rarity = state.pedestals[slot.index];
    if (rarity !== null && rarity !== undefined && RARITIES[rarity]) {
      const ent = createBlockEntity(rarity);
      attachEntityToPedestal(slot, ent, false);
    } else {
      slot.entity = null;
      state.pedestals[slot.index] = null;
      applySlotVisual(slot);
    }
  }
}

function updatePedestals(dt, time) {
  for (const slot of pedestals) {
    // ghost placeholder idle
    if (!slot.entity) {
      slot.ghost.position.y = 2.2 + Math.sin(time * 1.8 + slot.phase) * 0.1;
      slot.ghost.rotation.y += dt * 0.4;
      continue;
    }
    const ent = slot.entity;
    if (slot.spawnT < 1) {
      slot.spawnT = Math.min(1, slot.spawnT + dt * 2.4);
      const s = Math.max(0.02, easeOutBack(slot.spawnT));
      ent.group.scale.setScalar(s);
    } else {
      ent.group.scale.setScalar(1);
    }
    ent.group.position.y = 2.2 + Math.sin(time * 1.9 + slot.phase) * 0.085;
    ent.group.rotation.y += dt * 0.72;
    ent.group.rotation.z = Math.sin(time * 1.3 + slot.phase) * 0.035;
    slot.ring.rotation.y += dt * 0.8;
    slot.ringMat.emissiveIntensity = 1.15 + Math.sin(time * 2.8 + slot.phase) * 0.4;
    if (slot.popPulse > 0) slot.popPulse = Math.max(0, slot.popPulse - dt * 2.2);
  }
}

function pickupBlock(ent) {
  const anchor = ent.anchor;
  const rarityIndex = ent.rarityIndex;
  const rarity = RARITIES[rarityIndex];
  ent.group.removeFromParent();
  ent.active = false;
  ent.location = 'carried';
  ent.anchor = anchor;
  ent.group.scale.setScalar(0.88);
  ent.group.position.set(0, 0, 0);
  ent.group.rotation.set(0, 0.4, 0);
  ent.beam.visible = false; // the tall world beam would poke through the sky when carried
  player.carryPivot.add(ent.group);
  state.carrying = ent;
  if (anchor) {
    anchor.entity = null;
    anchor.respawnDelay = rand(5.5, 8.5) + (anchor.zone >= 3 ? 1.5 : 0);
    anchor.respawnTimer = anchor.respawnDelay;
  }
  audio.playPickup(rarityIndex);
  const slow = getCarrySlow(ent);
  const slowText = slow > 0.005 ? ` · -${Math.round(slow * 100)}% speed` : '';
  toast(`${rarity.emoji} Picked up <b>${rarity.name}</b> — ${formatRate(rarity.rate)}${slowText}`, 'good', 2300);
  updateCarryHud();
  updateHud(true);
}

function restoreEntityToAnchor(ent, x, z) {
  const anchor = ent.anchor;
  if (!anchor) { releaseEntity(ent); return; }
  if (anchor.entity && anchor.entity !== ent) releaseEntity(anchor.entity);
  anchor.respawnTimer = 0;
  anchor.entity = ent;
  placeEntityInWorld(ent, anchor, clamp(x, -8.8, 8.8), clamp(z, CORRIDOR_END_Z + 1.2, -11.6), ent.rarityIndex);
}

function bankCarriedBlock() {
  const ent = state.carrying;
  if (!ent) return;
  const rarityIndex = ent.rarityIndex;
  const rarity = RARITIES[rarityIndex];
  ent.group.removeFromParent();
  state.carrying = null;

  let slot = pedestals.find((p) => !p.entity);
  let replacedEntity = null;
  if (!slot) {
    // All six pedestals are full: replace the lowest-earning block.
    slot = pedestals[0];
    for (const p of pedestals) {
      if (p.entity && p.entity.rarityIndex < slot.entity.rarityIndex) slot = p;
    }
    replacedEntity = slot.entity;
    const oldRarity = replacedEntity.rarityIndex;
    releaseEntity(replacedEntity);
    slot.entity = null;
    attachEntityToPedestal(slot, ent, true);
    audio.playBank(rarityIndex);
    spawnBurst(new THREE.Vector3(slot.x, 2.5, slot.z), RARITIES[rarityIndex].color, 34);
    spawnBurst(new THREE.Vector3(slot.x, 2.5, slot.z), RARITIES[oldRarity].color, 14);
    toast(`${rarity.emoji} <b>${rarity.name}</b> (${formatRate(rarity.rate)}) swapped with <b>${RARITIES[oldRarity].name}</b> on Pedestal ${slot.index + 1}`, 'zone', 3400);
  } else {
    attachEntityToPedestal(slot, ent, true);
    audio.playBank(rarityIndex);
    spawnBurst(new THREE.Vector3(slot.x, 2.5, slot.z), rarity.color, 34);
    toast(`${rarity.emoji} <b>${rarity.name}</b> banked on Pedestal ${slot.index + 1} · +${formatRate(rarity.rate)}`, 'good', 3100);
  }
  flashPedChip(slot.index);
  state.zoneIndex = -1; // refresh zone line
  updateCarryHud();
  refreshPedestalHud();
  saveGame();
}

function dropCarriedBlock() {
  const ent = state.carrying;
  if (!ent || state.wipeout) return;
  const rarity = RARITIES[ent.rarityIndex];
  // Drop it a little ahead of the hero so it visibly lands on the runway.
  const fx = player.x + Math.sin(player.yaw) * 2.3;
  const fz = player.z + Math.cos(player.yaw) * 2.3;
  ent.group.removeFromParent();
  state.carrying = null;
  state.pickupCooldown = 0.9; // don't instantly re-grab the block we just dropped
  restoreEntityToAnchor(ent, fx, fz);
  audio.playDrop();
  toast(`Dropped <b>${rarity.name}</b> — it's waiting on the runway`, 'warn', 1900);
  updateCarryHud();
  updateHud(true);
}

function dropCarriedForWipeout() {
  const ent = state.carrying;
  if (!ent) return null;
  const rarityIndex = ent.rarityIndex;
  ent.group.removeFromParent();
  state.carrying = null;
  restoreEntityToAnchor(ent, player.x, player.z);
  updateCarryHud();
  return rarityIndex;
}

function tryPickupNearby() {
  if (state.carrying || state.wipeout || state.uiBlocked || state.pickupCooldown > 0) return;
  for (const anchor of anchors) {
    const ent = anchor.entity;
    if (!ent || ent.location !== 'world') continue;
    const dx = player.x - ent.baseX;
    const dz = player.z - ent.baseZ;
    if (dx * dx + dz * dz < 2.15 * 2.15) {
      pickupBlock(ent);
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Floating particles (bursts, splashes) — simple pooled cubes
// ---------------------------------------------------------------------------
const particleGeo = new THREE.BoxGeometry(1, 1, 1);
const particles = [];

function spawnParticle(opts) {
  if (particles.length > 260) return;
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(opts.color), transparent: true, opacity: opts.opacity ?? 1,
    toneMapped: false, depthWrite: false, fog: opts.fog ?? true,
  });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.position.copy(opts.pos);
  mesh.scale.setScalar(opts.size ?? 0.3);
  mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  scene.add(mesh);
  particles.push({
    mesh, mat,
    vx: opts.vx ?? 0, vy: opts.vy ?? 4, vz: opts.vz ?? 0,
    gravity: opts.gravity ?? 14, drag: opts.drag ?? 0.6,
    life: opts.life ?? 1.0, maxLife: opts.life ?? 1.0,
    spinX: rand(-6, 6), spinY: rand(-6, 6),
    size: opts.size ?? 0.3, shrink: opts.shrink ?? true,
    baseOpacity: opts.opacity ?? 1,
  });
}

function spawnBurst(pos, color, count = 24, power = 1) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = rand(1.5, 5.5) * power;
    spawnParticle({
      pos: new THREE.Vector3(pos.x + rand(-0.35, 0.35), pos.y + rand(-0.25, 0.7), pos.z + rand(-0.35, 0.35)),
      color, vx: Math.cos(angle) * speed, vy: rand(2.5, 7.5) * power, vz: Math.sin(angle) * speed,
      gravity: 15, drag: 0.4, life: rand(0.55, 1.1), size: rand(0.14, 0.34) * (0.85 + power * 0.2),
      opacity: 0.95, fog: false,
    });
  }
}

function spawnSplash(pos, count = 50) {
  const palette = ['#ffffff', '#d6f5ff', '#7fdcff', '#38b6ff', '#d6f5ff'];
  for (let i = 0; i < count; i++) {
    const spread = rand(-1, 1) * 6;
    spawnParticle({
      pos: new THREE.Vector3(pos.x + rand(-2.2, 2.2), pos.y + rand(0.2, 2.2), pos.z + rand(-1.2, 2.4)),
      color: palette[Math.floor(Math.random() * palette.length)],
      vx: spread, vy: rand(4, 12), vz: rand(1, 8),
      gravity: 17, drag: 0.35, life: rand(0.7, 1.45), size: rand(0.22, 0.65), opacity: 0.92, fog: true,
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mat.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vy -= p.gravity * dt;
    const drag = Math.max(0, 1 - p.drag * dt);
    p.vx *= drag; p.vz *= drag;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    if (p.mesh.position.y < 0.08) { p.mesh.position.y = 0.08; p.vy *= -0.28; p.vx *= 0.7; p.vz *= 0.7; }
    p.mesh.rotation.x += p.spinX * dt;
    p.mesh.rotation.y += p.spinY * dt;
    const t = p.life / p.maxLife;
    p.mat.opacity = Math.min(1, t * 1.6) * p.baseOpacity;
    if (p.shrink) p.mesh.scale.setScalar(p.size * (0.35 + 0.65 * t));
  }
}

// ---------------------------------------------------------------------------
// The Tsunami wave — shader water wall + white foam blocks + instanced crest
// ---------------------------------------------------------------------------
const WAVE_BODY_DEPTH = 3.6;
const WAVE_FRONT_OFFSET = 2.2; // foam protrudes this far ahead of the group origin
const wave = {
  state: 'idle',
  timer: WAVE_IDLE_FIRST,
  phaseDuration: WAVE_IDLE_FIRST,
  frontZ: WAVE_START_Z,
  speed: WAVE_BASE_SPEED,
  hitPlayer: false,
  safeNotified: false,
  shieldFlash: 0,
  group: new THREE.Group(),
  bodyMat: null,
  foam: null,
  foamData: [],
  light: null,
  pointLight: null,
};

function buildWave() {
  const g = wave.group;
  g.visible = false;
  scene.add(g);

  const bodyGeo = new THREE.BoxGeometry(21.6, 24, WAVE_BODY_DEPTH, 24, 16, 1);
  const bodyMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float bulge = sin(uv.y * 6.5 + uTime * 2.1 + uv.x * 4.5);
        p.z += bulge * 0.34 * smoothstep(0.05, 1.0, uv.y);
        p.x += sin(uv.y * 4.0 + uv.x * 7.0 + uTime * 1.4) * 0.08 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uFade;
      varying vec2 vUv;
      void main() {
        float y = vUv.y;
        float swirl = sin(vUv.x * 19.0 + uTime * 2.1 + sin(vUv.y * 9.0 + uTime * 1.3) * 1.7);
        float swirl2 = sin(vUv.y * 27.0 - uTime * 4.2 + vUv.x * 8.0);
        float swirl3 = sin(vUv.x * 44.0 - uTime * 5.0 + vUv.y * 15.0);
        vec3 deep = vec3(0.015, 0.18, 0.50);
        vec3 mid = vec3(0.05, 0.46, 0.86);
        vec3 light = vec3(0.34, 0.80, 1.0);
        vec3 foam = vec3(0.94, 0.985, 1.0);
        float t = smoothstep(0.0, 1.0, y);
        vec3 col = mix(deep, mid, clamp(t * 0.9 + swirl * 0.07, 0.0, 1.0));
        col = mix(col, light, smoothstep(0.3, 0.96, y) * 0.62 + 0.12 * swirl2);
        float streak = smoothstep(0.58, 0.93, swirl * 0.5 + 0.5) * smoothstep(0.1, 0.8, y);
        col = mix(col, foam, streak * 0.58);
        float streakB = smoothstep(0.8, 0.98, swirl3 * 0.5 + 0.5) * smoothstep(0.22, 0.95, y);
        col = mix(col, foam, streakB * 0.55);
        float cap = smoothstep(0.88, 0.965, y + swirl2 * 0.022);
        col = mix(col, foam, cap * 0.94);
        float alpha = mix(0.6, 0.86, t) + streak * 0.16 + streakB * 0.1 + cap * 0.1;
        alpha = clamp(alpha, 0.0, 0.97) * uFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  wave.bodyMat = bodyMat;
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 11.5;
  body.renderOrder = 12;
  body.frustumCulled = false;
  g.add(body);

  // an extra translucent inner swell adds depth
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x51c9ff, transparent: true, opacity: 0.16, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide,
  });
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(20.8, 21.5), innerMat);
  inner.position.set(0, 11.0, 2.25);
  inner.renderOrder = 13;
  g.add(inner);
  wave.innerMat = innerMat;

  // white foam blocks (instanced cubes)
  const foamMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.5, metalness: 0.0, emissive: 0xb9e6ff, emissiveIntensity: 0.32,
    transparent: true, opacity: 0.98,
  });
  const FOAM_COUNT = 72;
  const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), foamMaterial, FOAM_COUNT);
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  foam.frustumCulled = false;
  foam.renderOrder = 11;
  foam.castShadow = false;
  g.add(foam);
  wave.foam = foam;
  wave.foamMat = foamMaterial;
  const rng = mulberry32(777123);
  const foamData = [];
  // massive rolling crown of foam blocks along the top
  for (let i = 0; i < 34; i++) {
    const x = -10.2 + (i / 33) * 20.4 + (rng() - 0.5) * 0.5;
    const arch = Math.cos(clamp(x / 10.2, -1, 1) * Math.PI * 0.5);
    foamData.push({
      kind: 'top', x, y: 21.6 + arch * 2.6 + rng() * 1.5, z: (rng() - 0.5) * 3.2 + 0.4,
      sx: 1.15 + rng() * 1.75, sy: 0.9 + rng() * 1.85, sz: 1.25 + rng() * 1.45,
      phase: rng() * 6.28, wobble: 0.5 + rng() * 0.9, bobAmp: 0.25 + rng() * 0.45, bobSpeed: 1.4 + rng() * 1.6,
      ry: rng() * 6.28, spinY: (rng() - 0.5) * 0.8, rx: rng() * 0.5, rz: rng() * 0.5,
    });
  }
  // foamy chunks tumbling down the leading face
  for (let i = 0; i < 24; i++) {
    foamData.push({
      kind: 'front', x: -9.6 + rng() * 19.2, y: 12.5 + rng() * 10.4, z: 1.7 + rng() * 0.75,
      sx: 0.65 + rng() * 1.15, sy: 0.5 + rng() * 0.95, sz: 0.6 + rng() * 0.9,
      phase: rng() * 6.28, wobble: 1.2 + rng() * 1.2, bobAmp: 0.25 + rng() * 0.5, bobSpeed: 2.0 + rng() * 2.4,
      ry: rng() * 6.28, spinY: (rng() - 0.5) * 1.6, rx: rng() * 1.2, rz: rng() * 1.2,
    });
  }
  // churning white foam skirt at the waterline
  for (let i = 0; i < 14; i++) {
    foamData.push({
      kind: 'skirt', x: -10.2 + (i / 13) * 20.4 + (rng() - 0.5) * 0.7, y: 0.35 + rng() * 0.65, z: 1.6 + rng() * 0.7,
      sx: 0.6 + rng() * 1.25, sy: 0.35 + rng() * 0.6, sz: 0.6 + rng() * 1.0,
      phase: rng() * 6.28, wobble: 1.8 + rng() * 1.6, bobAmp: 0.12 + rng() * 0.22, bobSpeed: 2.8 + rng() * 2.5,
      ry: rng() * 6.28, spinY: (rng() - 0.5) * 2.0, rx: rng() * 1.0, rz: rng() * 1.0,
    });
  }
  wave.foamData = foamData;

  const light = new THREE.PointLight(0x55c8ff, 0, 58, 2);
  light.position.set(0, 9.5, 5.5);
  g.add(light);
  wave.pointLight = light;

  // initial hidden transform
  g.position.set(0, -28, WAVE_START_Z - WAVE_FRONT_OFFSET);
  updateFoamInstances(0);
}

const foamDummy = new THREE.Object3D();
function updateFoamInstances(time) {
  if (!wave.foam) return;
  const data = wave.foamData;
  for (let i = 0; i < data.length; i++) {
    const f = data[i];
    foamDummy.position.set(
      f.x + Math.sin(time * f.wobble + f.phase) * 0.32,
      f.y + Math.sin(time * f.bobSpeed + f.phase) * f.bobAmp,
      f.z + Math.cos(time * f.wobble * 0.8 + f.phase) * 0.22,
    );
    foamDummy.rotation.set(
      f.rx + time * f.wobble * 0.35,
      f.ry + time * f.spinY,
      f.rz + Math.sin(time * f.wobble + f.phase) * 0.45,
    );
    foamDummy.scale.set(f.sx, f.sy, f.sz);
    foamDummy.updateMatrix();
    wave.foam.setMatrixAt(i, foamDummy.matrix);
  }
  wave.foam.instanceMatrix.needsUpdate = true;
}

function waveProgress() {
  if (wave.state === 'surge') return clamp((wave.frontZ - WAVE_START_Z) / (WAVE_STOP_Z - WAVE_START_Z), 0, 1);
  if (wave.state === 'dissolve') return 1;
  if (wave.state === 'warning') return 1 - clamp(wave.timer / WAVE_WARNING_TIME, 0, 1);
  return 1 - clamp(wave.timer / Math.max(0.01, wave.phaseDuration), 0, 1);
}

function startWaveWarning() {
  wave.state = 'warning';
  wave.timer = WAVE_WARNING_TIME;
  wave.phaseDuration = WAVE_WARNING_TIME;
  wave.frontZ = WAVE_START_Z;
  wave.speed = Math.min(34, WAVE_BASE_SPEED + state.waveCount * 0.7);
  wave.hitPlayer = false;
  wave.safeNotified = false;
  wave.shieldFlash = 0;
  wave.group.visible = true;
  wave.group.scale.set(1, 1, 1);
  wave.group.position.set(0, -28, WAVE_START_Z - WAVE_FRONT_OFFSET);
  wave.bodyMat.uniforms.uFade.value = 1;
  wave.foamMat.opacity = 0.98;
  wave.innerMat.opacity = 0.16;
  audio.playHorn();
  showWaveAlert('warning', '⚠ TSUNAMI WARNING ⚠', 3300);
  // Touch players already see the big full-width warning pill at the top; an
  // extra toast would only cover the action.
  if (!touch.enabled) {
    if (!state.inBase) {
      toast('🚨 Siren! Get inside a <b>Safe Bunker</b> on the side of the runway!', 'bad', 3400);
    } else {
      toast('🚨 Tsunami warning! Next wave is charging at the far end.', 'warn', 2800);
    }
  }
}

function startWaveSurge() {
  wave.state = 'surge';
  wave.timer = 0;
  wave.frontZ = WAVE_START_Z;
  wave.group.position.y = 0;
  state.waveCount++;
  if (isPlayerSheltered() && !state.inBase) {
    // Already tucked inside a bunker: don't tell them to run — they're exactly where they should be.
    showWaveAlert('safe', '🛡️ BUNKER HOLDING — STAY INSIDE!', 2400);
  } else {
    showWaveAlert('surge', '🌊 TSUNAMI INCOMING — RUN OR HIDE!', 2400);
  }
}

function startWaveDissolve() {
  wave.state = 'dissolve';
  wave.timer = WAVE_DISSOLVE_TIME;
  wave.phaseDuration = WAVE_DISSOLVE_TIME;
  wave.frontZ = WAVE_STOP_Z;
  wave.shieldFlash = 1;
  state.cameraShake = Math.max(state.cameraShake, 0.65);
  audio.playSplash();
  // big splash against the tsunami barrier
  for (let i = 0; i < 3; i++) {
    spawnSplash(new THREE.Vector3(rand(-7, 7), 2.0 + i * 3.2, WAVE_STOP_Z + 0.8), 26);
  }
  showWaveAlert('safe', '🛡️ TSUNAMI BLOCKED BY THE SAFE BASE', 2300);
  if (!touch.enabled) toast('The tsunami crashed harmlessly against the Safe Base barrier.', 'zone', 2600);
}

function isPlayerSheltered() {
  if (player.z >= SAFE_Z - 0.001) return true;
  if (Math.abs(player.x) > CORRIDOR_HALF_W + 0.05 && bunkerAtZ(player.z, player.x)) return true;
  return false;
}

function triggerWipeout() {
  if (state.wipeout) return;
  const droppedRarity = dropCarriedForWipeout();
  state.wipeout = true;
  state.wipeoutTimer = 1.65;
  state.wipeoutTeleported = false;
  state.cameraShake = 1.0;
  player.group.visible = false;
  player.vy = 0;
  keys.forward = keys.back = keys.left = keys.right = keys.jump = false;
  audio.playWipeout();
  spawnSplash(new THREE.Vector3(player.x, 1.4, player.z), 64);
  dom.wipeoutText.innerHTML = droppedRarity !== null
    ? `You dropped your <b>${RARITIES[droppedRarity].name}</b> block on the runway. Respawn at the Safe Base…`
    : 'The tsunami swept you all the way back to the Safe Base…';
  dom.wipeoutOverlay.classList.add('show');
  dom.dangerVignette.className = '';
  hideWaveAlertSoon(650);
}

function teleportPlayerToSpawn() {
  player.x = SPAWN_POINT.x; player.y = 0; player.z = SPAWN_POINT.z;
  player.vy = 0; player.grounded = true;
  player.yaw = Math.PI; player.targetYaw = Math.PI;
  player.currentSpeed = 0; player.legAmp = 0;
  player.group.visible = true;
  player.group.position.set(player.x, player.y, player.z);
  player.group.rotation.y = player.yaw;
  cameraSnapRequested = true;
  state.zoneIndex = -1;
  state.wipeoutTeleported = true;
}

function updateWipeout(dt) {
  if (!state.wipeout) return;
  state.wipeoutTimer -= dt;
  if (!state.wipeoutTeleported && state.wipeoutTimer <= 0.62) {
    teleportPlayerToSpawn();
    dom.wipeoutOverlay.classList.remove('show');
    toast('🏠 Respawned at the Safe Base — your pedestals kept earning while you were away.', 'zone', 2800);
  }
  if (state.wipeoutTimer <= 0) {
    state.wipeout = false;
    state.wipeoutTimer = 0;
  }
}

function updateWave(dt, time) {
  // Idle countdown
  if (wave.state === 'idle') {
    if (state.started) {
      wave.timer -= dt;
      if (wave.timer <= 0) startWaveWarning();
    }
  } else if (wave.state === 'warning') {
    wave.timer -= dt;
    const p = 1 - clamp(wave.timer / WAVE_WARNING_TIME, 0, 1);
    const rise = clamp((p - 0.18) / 0.82, 0, 1);
    const eased = 1 - Math.pow(1 - rise, 3);
    wave.group.position.y = lerp(-28, 0, eased);
    wave.group.position.z = WAVE_START_Z - WAVE_FRONT_OFFSET;
    wave.frontZ = WAVE_START_Z;
    if (wave.timer <= 0) startWaveSurge();
  } else if (wave.state === 'surge') {
    wave.frontZ += wave.speed * dt;
    wave.group.position.y = 0;
    if (wave.frontZ >= WAVE_STOP_Z) {
      wave.frontZ = WAVE_STOP_Z;
      startWaveDissolve();
    }
    // Sweep check: outside the base and outside a bunker = wiped out
    if (!wave.hitPlayer && !state.wipeout && wave.frontZ >= player.z && !isPlayerSheltered()) {
      wave.hitPlayer = true;
      triggerWipeout();
    }
  } else if (wave.state === 'dissolve') {
    wave.timer -= dt;
    const p = 1 - clamp(wave.timer / WAVE_DISSOLVE_TIME, 0, 1);
    const eased = p * p;
    wave.frontZ = WAVE_STOP_Z - eased * 3.2;
    wave.bodyMat.uniforms.uFade.value = Math.max(0, 1 - p * 1.05);
    wave.innerMat.opacity = 0.16 * (1 - p);
    wave.foamMat.opacity = 0.98 * (1 - p);
    wave.group.scale.y = 1 - eased * 0.78;
    if (wave.timer <= 0) {
      wave.state = 'idle';
      wave.timer = WAVE_IDLE;
      wave.phaseDuration = WAVE_IDLE;
      wave.group.visible = false;
      wave.group.scale.set(1, 1, 1);
      wave.group.position.y = -28;
      wave.bodyMat.uniforms.uFade.value = 1;
      wave.innerMat.opacity = 0.16;
      wave.foamMat.opacity = 0.98;
      wave.frontZ = WAVE_START_Z;
    }
  }

  // Shared wave visuals
  const active = wave.group.visible;
  if (active) {
    wave.group.position.x = wave.state === 'dissolve' ? Math.sin(time * 34) * 0.07 * (wave.timer / WAVE_DISSOLVE_TIME) : 0;
    wave.group.position.z = wave.frontZ - WAVE_FRONT_OFFSET;
    wave.bodyMat.uniforms.uTime.value = time;
    updateFoamInstances(time);
  }

  // Point light spilling from the wave
  let lightTarget = 0;
  if (wave.state === 'warning') lightTarget = 0;
  else if (wave.state === 'surge') {
    const d = Math.max(0, camera.position.z - wave.frontZ);
    lightTarget = clamp(1 - d / 70, 0, 1) * 240;
  } else if (wave.state === 'dissolve') {
    lightTarget = 180 * (wave.timer / WAVE_DISSOLVE_TIME);
  }
  wave.pointLight.intensity = damp(wave.pointLight.intensity, lightTarget, 5, dt);

  // Barrier shield flare
  wave.shieldFlash = Math.max(0, wave.shieldFlash - dt * 1.4);
  let shieldTarget = 0;
  if (wave.state === 'surge') {
    const d = Math.max(0, WAVE_STOP_Z - wave.frontZ);
    shieldTarget = 0.36 * Math.pow(1 - clamp(d / 55, 0, 1), 2);
  }
  shieldTarget = Math.max(shieldTarget, wave.shieldFlash * 0.85);
  if (animated.shieldMat) {
    animated.shieldMat.opacity = damp(animated.shieldMat.opacity, shieldTarget, 9, dt);
    animated.shieldMesh.visible = animated.shieldMat.opacity > 0.012;
  }

  // Wave audio roar
  let roar = 0, cutoff = 280;
  if (wave.state === 'warning') {
    roar = 0.1 + 0.08 * waveProgress();
    cutoff = 280 + waveProgress() * 220;
  } else if (wave.state === 'surge') {
    const d = Math.max(0, camera.position.z - wave.frontZ);
    const k = clamp(1 - d / 140, 0.08, 1);
    roar = 0.08 + 0.36 * k;
    cutoff = 260 + k * 1050;
  } else if (wave.state === 'dissolve') {
    const k = wave.timer / WAVE_DISSOLVE_TIME;
    roar = 0.4 * k * k;
    cutoff = 300 + 900 * k;
  }
  audio.setRoar(roar, cutoff);

  // Gate beacons & bunker beacons
  const alertLevel = wave.state === 'warning' ? 0.6 + 0.4 * Math.sin(time * 11)
    : wave.state === 'surge' ? 0.65 + 0.35 * Math.sin(time * 15)
      : 0;
  for (const m of animated.gateBeacons) {
    m.emissiveIntensity = 0.15 + Math.max(0, alertLevel) * 3.4;
  }
  for (const b of animated.bunkerBeacons) {
    b.mat.emissiveIntensity = 1.2 + Math.sin(time * 2.6 + b.phase) * 0.5;
  }
}

function resetWaveForNewGame() {
  wave.state = 'idle';
  wave.timer = WAVE_IDLE_FIRST;
  wave.phaseDuration = WAVE_IDLE_FIRST;
  wave.frontZ = WAVE_START_Z;
  wave.hitPlayer = false;
  wave.safeNotified = false;
  wave.shieldFlash = 0;
  wave.group.visible = false;
  wave.group.position.set(0, -28, WAVE_START_Z - WAVE_FRONT_OFFSET);
  wave.group.scale.set(1, 1, 1);
  wave.bodyMat.uniforms.uFade.value = 1;
  wave.pointLight.intensity = 0;
  if (animated.shieldMat) { animated.shieldMat.opacity = 0; animated.shieldMesh.visible = false; }
  state.waveCount = 0;
  audio.setRoar(0, 280);
}

// ---------------------------------------------------------------------------
// Input, player physics & collision
// ---------------------------------------------------------------------------
const keys = { forward: false, back: false, left: false, right: false, jump: false };
const KEY_ACTIONS = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump',
};
const GRAVITY = 28;
const JUMP_VELOCITY = 9.4;

// --- Touch controls (phones & tablets) --------------------------------------
const touch = {
  stickId: null,
  jumpId: null,
  moveX: 0,   // -1..1, camera-relative right
  moveY: 0,   // -1..1, camera-relative forward
  enabled: false,
};

function enableTouchUi() {
  if (touch.enabled) return;
  touch.enabled = true;
  document.documentElement.classList.add('touch-device');
}

function resetTouchStick() {
  touch.stickId = null;
  touch.moveX = 0;
  touch.moveY = 0;
  if (dom.touchNub) dom.touchNub.style.transform = 'translate(0px, 0px)';
  if (dom.touchStick) dom.touchStick.classList.remove('active');
}

function resetTouchButtons() {
  touch.jumpId = null;
  if (dom.touchJump) dom.touchJump.classList.remove('pressed');
  if (dom.touchDrop) dom.touchDrop.classList.remove('pressed');
}

function performDropAction() {
  if (!state.started || anyModalOpen() || state.wipeout) return;
  if (state.carrying) {
    dropCarriedBlock();
  } else {
    audio.playDenied();
    toast('🎒 You are not carrying a block.', 'info', 1400);
  }
}

function setupTouchControls() {
  // Show the touch UI right away on phones/tablets, or at the first finger tap.
  const hoverNone = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
  if (IS_COARSE_POINTER || (IS_TOUCH_CAPABLE && hoverNone)) enableTouchUi();
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') enableTouchUi(); }, { capture: true, passive: true });
  window.addEventListener('touchstart', enableTouchUi, { capture: true, passive: true });
  // Stop iOS pinch / double-tap page zoom from fighting the game.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => { if (e.target === renderer.domElement) e.preventDefault(); });

  const stick = dom.touchStick;
  if (!stick) return;

  const updateStickFromPointer = (e) => {
    const rect = dom.touchRing.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const maxR = rect.width * 0.30;
    const len = Math.hypot(dx, dy);
    if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
    dom.touchNub.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    let mx = dx / maxR;
    let my = -dy / maxR;
    const mag = Math.hypot(mx, my);
    if (mag < 0.18) { mx = 0; my = 0; }       // dead zone in the very centre
    else if (mag > 1) { mx /= mag; my /= mag; }
    touch.moveX = mx;
    touch.moveY = my;
  };

  stick.addEventListener('pointerdown', (e) => {
    if (touch.stickId !== null) return;
    if (!state.started || anyModalOpen() || state.wipeout || state.uiBlocked) return;
    e.preventDefault();
    touch.stickId = e.pointerId;
    stick.classList.add('active');
    try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    audio.ensure();
    updateStickFromPointer(e);
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch.stickId) return;
    e.preventDefault();
    updateStickFromPointer(e);
  });
  const endStick = (e) => {
    if (e.pointerId !== touch.stickId) return;
    resetTouchStick();
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);
  stick.addEventListener('lostpointercapture', endStick);
  stick.addEventListener('contextmenu', (e) => e.preventDefault());

  const jumpBtn = dom.touchJump;
  if (jumpBtn) {
    const pressJump = (e) => {
      if (touch.jumpId !== null) return;
      if (!state.started || anyModalOpen() || state.wipeout || state.uiBlocked) return;
      e.preventDefault();
      touch.jumpId = e.pointerId;
      jumpBtn.classList.add('pressed');
      try { jumpBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      keys.jump = true;
      audio.ensure();
    };
    const releaseJump = (e) => {
      if (e.pointerId !== touch.jumpId) return;
      touch.jumpId = null;
      jumpBtn.classList.remove('pressed');
      keys.jump = false;
    };
    jumpBtn.addEventListener('pointerdown', pressJump);
    jumpBtn.addEventListener('pointerup', releaseJump);
    jumpBtn.addEventListener('pointercancel', releaseJump);
    jumpBtn.addEventListener('lostpointercapture', releaseJump);
    jumpBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  const dropBtn = dom.touchDrop;
  if (dropBtn) {
    dropBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dropBtn.classList.add('pressed');
      window.setTimeout(() => dropBtn.classList.remove('pressed'), 140);
      performDropAction();
      audio.ensure();
    });
    dropBtn.addEventListener('pointerup', () => dropBtn.classList.remove('pressed'));
    dropBtn.addEventListener('pointercancel', () => dropBtn.classList.remove('pressed'));
    dropBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

function releaseAllKeys() {
  keys.forward = keys.back = keys.left = keys.right = keys.jump = false;
  resetTouchStick();
  resetTouchButtons();
}

function anyModalOpen() {
  return state.shopOpen || state.helpOpen;
}

function movePlayerWithCollision(dx, dz) {
  // X axis
  if (dx !== 0) {
    let nx = player.x + dx;
    if (player.z >= SAFE_Z) {
      nx = clamp(nx, -BASE_X, BASE_X);
    } else {
      // A bunker alcove only opens on its own side of the runway; the far wall stays solid.
      const b = bunkerAtZ(player.z, player.x);
      const limit = b ? BUNKER_BACK_X : CORRIDOR_HALF_W;
      nx = clamp(nx, -limit, limit);
    }
    player.x = nx;
  }
  // Z axis
  if (dz !== 0) {
    let nz = player.z + dz;
    if (player.z >= SAFE_Z) {
      // In the base: can only leave through the corridor mouth (|x| <= corridor half width)
      if (Math.abs(player.x) > CORRIDOR_HALF_W) nz = clamp(nz, SAFE_Z, BASE_Z_MAX);
      else nz = clamp(nz, CORRIDOR_END_Z, BASE_Z_MAX);
    } else {
      if (Math.abs(player.x) > CORRIDOR_HALF_W) {
        // Inside a bunker: the side walls keep us between zMin and zMax until we step back out
        const b = bunkerAtZ(player.z, player.x);
        if (b) {
          nz = clamp(nz, b.zMin, b.zMax);
        } else {
          player.x = clamp(player.x, -CORRIDOR_HALF_W, CORRIDOR_HALF_W);
          nz = clamp(nz, CORRIDOR_END_Z, BASE_Z_MAX);
        }
      } else {
        nz = clamp(nz, CORRIDOR_END_Z, BASE_Z_MAX);
      }
    }
    player.z = nz;
  }
}

function updatePlayerMovement(dt) {
  const locked = !state.started || state.uiBlocked || state.wipeout || anyModalOpen();
  let moveX = 0, moveZ = 0;
  let inputMag = 1;

  if (!locked) {
    let ix = 0, iz = 0;
    if (keys.forward) iz += 1;
    if (keys.back) iz -= 1;
    if (keys.right) ix += 1;
    if (keys.left) ix -= 1;
    // Analog joystick (touch screens): camera-relative, partial tilt = slower walk
    ix += touch.moveX;
    iz += touch.moveY;
    if (ix !== 0 || iz !== 0) {
      const len = Math.hypot(ix, iz);
      inputMag = Math.min(1, len);
      ix /= len; iz /= len;
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
      const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
      moveX = fx * iz + rx * ix;
      moveZ = fz * iz + rz * ix;
      player.targetYaw = Math.atan2(moveX, moveZ);
    }
  }

  const moving = moveX !== 0 || moveZ !== 0;
  const targetSpeed = moving ? getPlayerMoveSpeed() * inputMag : 0;
  player.currentSpeed = damp(player.currentSpeed, targetSpeed, moving ? 13 : 18, dt);
  if (!moving && player.currentSpeed < 0.02) player.currentSpeed = 0;

  if (moving) {
    let diff = player.targetYaw - player.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    player.yaw += diff * (1 - Math.exp(-14 * dt));
  }
  player.group.rotation.y = player.yaw;

  if (state.started && !state.wipeout && !state.uiBlocked) {
    movePlayerWithCollision(moveX * player.currentSpeed * dt, moveZ * player.currentSpeed * dt);
  }

  // Jump & gravity
  if (!locked && keys.jump && player.grounded) {
    player.vy = JUMP_VELOCITY;
    player.grounded = false;
    keys.jump = false;
    audio.ensure();
    audio.tone(340, 0, 0.12, 'triangle', 0.06, 520);
  }
  if (!player.grounded || player.y > 0) {
    player.vy -= GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.grounded = true;
    }
  }
  player.group.position.set(player.x, Math.max(0, player.y), player.z);
}

// ---------------------------------------------------------------------------
// Environment interactions: banking, zones, safe bunker state, speed pad
// ---------------------------------------------------------------------------
function updateEnvironmentInteractions() {
  const wasInBase = state.inBase;
  const nowInBase = player.z >= SAFE_Z;
  state.inBase = nowInBase;

  // Bank carried blocks the moment we step onto the green base
  if (nowInBase && state.carrying && !state.wipeout) {
    bankCarriedBlock();
  }
  if (nowInBase && !wasInBase) {
    state.zoneIndex = -1;
    state.lastZoneToastAt = -100;
    if (wave.state === 'warning' || wave.state === 'surge') {
      showWaveAlert('safe', '🛡️ SAFE IN THE BASE', 1600);
    }
  }

  // Bunker safety (must be past the wall line AND on the bunker's own side)
  const inBunker = !nowInBase && Math.abs(player.x) > CORRIDOR_HALF_W + 0.05 && Boolean(bunkerAtZ(player.z, player.x));
  state.inBunker = inBunker;
  if (inBunker && (wave.state === 'warning' || wave.state === 'surge') && !wave.safeNotified && state.started && !state.wipeout) {
    wave.safeNotified = true;
    showWaveAlert('safe', '🛡️ SAFE — BUNKER SHELTER', 1800);
    audio.tone(659.25, 0, 0.16, 'sine', 0.1);
    audio.tone(987.77, 0.1, 0.24, 'sine', 0.09);
  }

  // Zone announcements
  if (nowInBase) {
    if (state.zoneIndex !== -1) state.zoneIndex = -1;
  } else {
    const zi = zoneForZ(player.z);
    if (zi !== state.zoneIndex) {
      const firstVisit = state.zoneIndex === -1;
      state.zoneIndex = zi;
      const now = performance.now() / 1000;
      if (state.started && !state.wipeout && (firstVisit || now - (state.lastZoneToastAt || 0) > 2.5)) {
        state.lastZoneToastAt = now;
        const zone = ZONES[zi];
        const unlocked = zi >= 2 ? ` · ${zi === 4 ? 'Secret' : zi === 3 ? 'Mythic' : 'Legendary'} possible!` : '';
        toast(`📍 <b>ZONE ${zi + 1}: ${zone.name}</b> — ${zone.tagline}${unlocked}`, 'zone', 2900);
      }
    }
  }

  // Speed pad proximity (opens the shop once per step-on)
  const padDist = Math.hypot(player.x - SPEED_PAD.x, player.z - SPEED_PAD.z);
  const onPad = nowInBase && padDist <= SPEED_PAD.r && player.y < 0.8;
  if (onPad && !state.onPad && state.started && !state.uiBlocked && !state.shopOpen && !state.helpOpen && !state.onPadLatched) {
    openSpeedShop(true);
  }
  if (!onPad) state.onPadLatched = false;
  state.onPad = onPad;
}

// ---------------------------------------------------------------------------
// Third-person chase camera (orbit with mouse drag, zoom with wheel)
// ---------------------------------------------------------------------------
const cam = {
  yaw: 0, pitch: 0.33, dist: 10.4,
  target: new THREE.Vector3(SPAWN_POINT.x, 2.25, SPAWN_POINT.z),
  pos: new THREE.Vector3(0, 6.2, 22),
  look: new THREE.Vector3(SPAWN_POINT.x, 2.25, SPAWN_POINT.z),
  dragging: false, pointerId: null, lastX: 0, lastY: 0, dragMoved: 0,
};
let cameraSnapRequested = true;
const cameraRaycaster = new THREE.Raycaster();
cameraRaycaster.near = 0;
const _camDesired = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();

function updateCamera(dt, time) {
  if (!state.started) {
    // Cinematic orbit for the title screen
    const a = time * 0.085 + 0.6;
    const r = 30.5;
    camera.position.set(Math.sin(a) * r, 12.2 + Math.sin(time * 0.22) * 1.1, 6.2 + Math.cos(a) * r * 0.86);
    camera.lookAt(0, 2.4, 1.0);
    camera.fov = 56;
    camera.updateProjectionMatrix();
    return;
  }

  if (camera.fov !== 60) {
    camera.fov = damp(camera.fov, 60, 5, dt);
    camera.updateProjectionMatrix();
  }

  _camOrigin.set(player.x, player.y * 0.55 + 2.3, player.z);
  cam.target.x = damp(cam.target.x, _camOrigin.x, 12, dt);
  cam.target.y = damp(cam.target.y, _camOrigin.y, 10, dt);
  cam.target.z = damp(cam.target.z, _camOrigin.z, 12, dt);
  if (cameraSnapRequested) cam.target.copy(_camOrigin);

  const horiz = Math.cos(cam.pitch) * cam.dist;
  const vert = Math.sin(cam.pitch) * cam.dist;
  _camDesired.set(
    cam.target.x + Math.sin(cam.yaw) * horiz,
    cam.target.y + vert + 0.25,
    cam.target.z + Math.cos(cam.yaw) * horiz,
  );

  // Raycast against level geometry so the chase camera doesn't clip through roofs/walls.
  _camDir.copy(_camDesired).sub(cam.target);
  const maxDist = _camDir.length();
  if (maxDist > 0.001) {
    _camDir.multiplyScalar(1 / maxDist);
    cameraRaycaster.set(cam.target, _camDir);
    cameraRaycaster.far = maxDist + 0.3;
    const hits = cameraRaycaster.intersectObjects(cameraColliders, false);
    if (hits.length > 0) {
      const d = Math.max(1.35, hits[0].distance - 0.4);
      _camDesired.copy(cam.target).addScaledVector(_camDir, d);
    }
  }
  _camDesired.y = Math.max(_camDesired.y, 0.95);

  if (cameraSnapRequested) {
    cam.pos.copy(_camDesired);
    cam.look.copy(cam.target);
    cameraSnapRequested = false;
  } else {
    cam.pos.x = damp(cam.pos.x, _camDesired.x, 11, dt);
    cam.pos.y = damp(cam.pos.y, _camDesired.y, 9, dt);
    cam.pos.z = damp(cam.pos.z, _camDesired.z, 11, dt);
    cam.look.x = damp(cam.look.x, cam.target.x, 15, dt);
    cam.look.y = damp(cam.look.y, cam.target.y, 12, dt);
    cam.look.z = damp(cam.look.z, cam.target.z, 15, dt);
  }

  camera.position.copy(cam.pos);
  if (state.cameraShake > 0.001) {
    const s = state.cameraShake * state.cameraShake;
    camera.position.x += (Math.random() - 0.5) * s * 0.95;
    camera.position.y += (Math.random() - 0.5) * s * 0.7;
    camera.position.z += (Math.random() - 0.5) * s * 0.55;
  }
  camera.lookAt(cam.look);
}

function updateSunAndSky(time) {
  const fx = state.started ? cam.target.x : 0;
  const fz = state.started ? cam.target.z : 2;
  sunLight.position.set(fx + 22, 40, fz + 20);
  sunLight.target.position.set(fx, 0, fz);
  sunLight.target.updateMatrixWorld();
  skyDome.position.set(camera.position.x, 0, camera.position.z);

  // ocean drift
  oceanTex.offset.x = time * 0.011;
  oceanTex.offset.y = time * 0.016;

  // drifting blocky clouds
  for (const c of animated.clouds) {
    c.group.position.x = ((c.baseX + time * c.speed + 130) % 260) - 130;
    c.group.position.y += Math.sin(time * 0.35 + c.phase) * 0.0025;
  }
}

// ---------------------------------------------------------------------------
// HUD helpers, toasts & wave alerts
// ---------------------------------------------------------------------------
const textCache = new WeakMap();
function setText(el, value) {
  if (!el) return;
  if (textCache.get(el) !== value) {
    textCache.set(el, value);
    el.textContent = value;
  }
}
function setHtml(el, value) {
  if (!el) return;
  if (textCache.get(el) !== value) {
    textCache.set(el, value);
    el.innerHTML = value;
  }
}

let toastCount = 0;
function toast(message, type = 'info', duration = 2400) {
  if (!dom.toastContainer) return;
  const icons = { good: '✅', warn: '⚠️', bad: '🚨', zone: '🧭', info: '💡' };
  // On phones/tablets the screen is precious: never stack more than two
  // notifications and let them fade out quicker so they don't cover the view.
  const compact = touch.enabled;
  const maxStack = compact ? 2 : 4;
  while (dom.toastContainer.children.length >= maxStack) {
    dom.toastContainer.firstElementChild.remove();
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="t-icon">${icons[type] || icons.info}</span><span>${message}</span>`;
  dom.toastContainer.appendChild(el);
  toastCount++;
  const shownFor = compact ? Math.min(duration, 1800) : duration;
  window.setTimeout(() => {
    el.classList.add('out');
    window.setTimeout(() => el.remove(), 320);
  }, Math.max(600, shownFor));
}

let waveAlertTimer = 0;
let waveAlertHideTimer = 0;
function hideWaveAlertNow() {
  if (!dom.waveAlert) return;
  dom.waveAlert.classList.remove('show');
  dom.hud.classList.remove('alert-on');
}
function showWaveAlert(kind, html, duration = 2200) {
  if (!dom.waveAlert) return;
  window.clearTimeout(waveAlertTimer);
  window.clearTimeout(waveAlertHideTimer);
  dom.waveAlert.className = `wave-alert show ${kind}`;
  dom.waveAlert.innerHTML = html;
  dom.hud.classList.add('alert-on');
  waveAlertTimer = window.setTimeout(hideWaveAlertNow, duration);
}
function hideWaveAlertSoon(delay = 0) {
  window.clearTimeout(waveAlertTimer);
  window.clearTimeout(waveAlertHideTimer);
  if (delay <= 0) { hideWaveAlertNow(); return; }
  waveAlertHideTimer = window.setTimeout(hideWaveAlertNow, delay);
}

function updateWaveStatusUI() {
  let cls = 'idle', icon = '☀️', label = 'BUILD PHASE', sub = '', fill = 0;

  if (state.wipeout) {
    cls = 'danger'; icon = '🌊'; label = 'WIPED OUT — RESPAWNING'; sub = 'The wave swept you back to the Safe Base…';
    fill = waveProgress() * 100;
  } else if (wave.state === 'idle') {
    cls = 'idle'; icon = '☀️'; label = 'BUILD PHASE';
    if (!state.started) {
      sub = 'Press Start to begin your first run';
      fill = 0;
    } else {
      const s = Math.max(0, Math.ceil(wave.timer));
      sub = `Next tsunami in ${s}s  •  ${state.waveCount === 0 ? 'first wave of the day' : `wave #${state.waveCount + 1}`}`;
      fill = clamp(1 - wave.timer / Math.max(0.01, wave.phaseDuration), 0, 1) * 100;
    }
  } else if (wave.state === 'warning') {
    cls = 'warning'; icon = '🚨'; label = 'TSUNAMI WARNING';
    const s = Math.max(0, wave.timer).toFixed(1);
    sub = (state.inBase || state.inBunker)
      ? `Siren sounding  •  wave launches in ${s}s`
      : `Reach a Safe Bunker on the runway side! Launches in ${s}s`;
    fill = (1 - clamp(wave.timer / WAVE_WARNING_TIME, 0, 1)) * 100;
  } else if (wave.state === 'surge') {
    fill = waveProgress() * 100;
    const front = wave.frontZ;
    if (state.inBase) {
      cls = 'safe'; icon = '🛡️'; label = 'SAFE BASE — SHIELD HOLDING';
      sub = `Tsunami front is ${Math.max(0, Math.round(front))}m from base  •  you cannot be hit here`;
    } else if (state.inBunker) {
      cls = 'safe'; icon = '🛡️'; label = 'BUNKER HOLDING — SAFE';
      sub = `Wave passing  •  front ${Math.max(0, Math.round(front))}m from base`;
    } else {
      cls = 'danger'; icon = '🌊'; label = 'TSUNAMI INCOMING — RUN!';
      const distToPlayer = Math.max(0, player.z - front);
      const eta = distToPlayer / Math.max(1, wave.speed);
      sub = `Reaches you in ${eta.toFixed(1)}s  •  ${Math.round(distToPlayer)}m away  •  dive into a side bunker!`;
    }
  } else if (wave.state === 'dissolve') {
    cls = 'safe'; icon = '✅'; label = 'TSUNAMI BLOCKED BY THE SHIELD';
    const next = Math.max(0, Math.ceil(wave.timer + WAVE_IDLE));
    sub = `Safe Base barrier held  •  next tsunami in about ${next}s`;
    fill = 100;
  }

  const statusClass = `wave-status state-${cls}`;
  if (dom.waveStatus.className !== statusClass) dom.waveStatus.className = statusClass;
  setText(dom.waveIcon, icon);
  setText(dom.waveLabel, label);
  setText(dom.waveSub, sub);
  const width = `${clamp(fill, 0, 100).toFixed(1)}%`;
  if (dom.waveProgressFill.style.width !== width) dom.waveProgressFill.style.width = width;

  // Screen edge danger vignette
  let vig = '';
  if (state.started && !state.wipeout) {
    if (wave.state === 'warning' && !state.inBase && !state.inBunker) vig = 'warning';
    else if (wave.state === 'surge') vig = (state.inBase || state.inBunker) ? 'safe' : 'danger';
  }
  if (dom.dangerVignette.dataset.state !== vig) {
    dom.dangerVignette.dataset.state = vig;
    dom.dangerVignette.className = vig;
  }
}

function updateHud(force = false) {
  if (!dom.hud) return;
  // Cash & passive income
  setText(dom.cash, formatCash(state.cash));
  const income = getPassiveIncome();
  setText(dom.income, formatCash(income));
  const dist = distanceLabel(player.z);
  setText(dom.distance, String(dist));

  // Zone line
  if (state.inBase) {
    setText(dom.hudZoneName, 'Safe Base — tsunami proof');
    if (dom.hudZoneDot.style.background !== 'rgb(74, 222, 128)') dom.hudZoneDot.style.background = '#4ade80';
  } else {
    const zone = ZONES[state.zoneIndex >= 0 ? state.zoneIndex : zoneForZ(player.z)];
    setText(dom.hudZoneName, `Zone ${zone.id + 1}: ${zone.name}`);
    if (dom.hudZoneDot.dataset.zone !== String(zone.id)) {
      dom.hudZoneDot.dataset.zone = String(zone.id);
      dom.hudZoneDot.style.background = zone.color;
    }
  }

  dom.baseBanner.classList.toggle('show', state.started && state.inBase && !state.wipeout);
  dom.baseGlow.classList.toggle('on', state.started && state.inBase && !state.wipeout);

  // Speed card
  updateSpeedHud();
  updateWaveStatusUI();
  if (state.shopOpen) updateShopUI();
  if (force) refreshPedestalHud(force);
}

function updateSpeedHud() {
  setText(dom.hudSpeedLevel, `Level ${state.speedLevel}`);
  const base = speedBase();
  if (state.carrying) {
    setText(dom.hudSpeedValue, `${getPlayerMoveSpeed().toFixed(1)} m/s  (base ${base.toFixed(1)})`);
  } else {
    setText(dom.hudSpeedValue, `${base.toFixed(1)} m/s`);
  }
  const maxed = state.speedLevel >= MAX_SPEED_LEVEL;
  const cost = speedUpgradeCost();
  if (maxed) setText(dom.hudSpeedNext, 'MAX LEVEL');
  else if (state.cash >= cost) setText(dom.hudSpeedNext, `Upgrade ready: ${formatCash(cost)}`);
  else setText(dom.hudSpeedNext, `Next: ${formatCash(cost)}`);
  dom.speedCard.classList.toggle('locked', !state.inBase || state.wipeout);
}

function updateCarryHud() {
  const ent = state.carrying;
  if (!ent) {
    dom.carrySlot.className = 'carry-slot empty';
    dom.carrySlot.style.removeProperty('--r-color');
    setText(dom.carryCube, '＋');
    setText(dom.carryLabel, 'HANDS EMPTY');
    setText(dom.carryName, 'Grab a block on the runway!');
    setText(dom.carryMeta, 'Carry limit: 1 block  •  bank blocks in the Safe Base');
    dom.carryRate.innerHTML = '';
    textCache.delete(dom.carryRate);
    if (dom.touchDrop) dom.touchDrop.classList.remove('ready');
    return;
  }
  if (dom.touchDrop) dom.touchDrop.classList.add('ready');
  const r = RARITIES[ent.rarityIndex];
  const glyphs = ['●', '◆', '✦', '★', '♛', '∞'];
  dom.carrySlot.className = 'carry-slot';
  dom.carrySlot.style.setProperty('--r-color', r.color);
  setText(dom.carryCube, glyphs[ent.rarityIndex]);
  setText(dom.carryLabel, `${r.name.toUpperCase()} BLOCK  •  CARRIED`);
  setText(dom.carryName, `${r.emoji} ${r.name} — ${formatRate(r.rate)}`);
  const slow = getCarrySlow(ent);
  setText(dom.carryMeta, slow > 0.005
    ? `Carrying slows you by ${Math.round(slow * 100)}%  •  [Q] drop`
    : 'No carry slowdown  •  [Q] drop');
  updateCarryRateHtml(ent.rarityIndex);
}
function updateCarryRateHtml(rarityIndex) {
  if (!state.carrying) return;
  const r = RARITIES[rarityIndex];
  setHtml(dom.carryRate, `${formatRate(r.rate)}<small>WHEN BANKED</small>`);
}

const pedestalChips = [];
function buildPedestalChips() {
  if (!dom.pedestalChips) return;
  dom.pedestalChips.innerHTML = '';
  pedestalChips.length = 0;
  for (let i = 0; i < 6; i++) {
    const chip = document.createElement('div');
    chip.className = 'ped-chip';
    chip.textContent = String(i + 1);
    dom.pedestalChips.appendChild(chip);
    pedestalChips.push(chip);
  }
}

function refreshPedestalHud(force = false) {
  let count = 0, income = 0;
  for (let i = 0; i < 6; i++) {
    const chip = pedestalChips[i];
    const entity = pedestals[i] ? pedestals[i].entity : null;
    const hasBlock = Boolean(entity);
    const rarityIndex = hasBlock ? entity.rarityIndex : null;
    if (hasBlock) { count++; income += RARITIES[rarityIndex].rate; }
    if (chip) {
      const cls = `ped-chip${hasBlock ? ' filled' : ''}`;
      if (chip.className !== cls) chip.className = cls;
      if (hasBlock) {
        const r = RARITIES[rarityIndex];
        chip.style.setProperty('--chip-color', r.color);
        setText(chip, r.name.slice(0, 2).toUpperCase());
        chip.title = `${r.name} — ${formatRate(r.rate)}`;
      } else {
        chip.style.removeProperty('--chip-color');
        setText(chip, String(i + 1));
        chip.title = `Empty pedestal ${i + 1}`;
      }
    }
  }
  setText(dom.pedestalCount, `${count} / 6`);
  setHtml(dom.pedestalIncome, formatRate(income));
}

function flashPedChip(index) {
  const chip = pedestalChips[index];
  if (!chip) return;
  chip.classList.remove('pop');
  void chip.offsetWidth;
  chip.classList.add('pop');
  window.setTimeout(() => chip.classList.remove('pop'), 650);
}

// ---------------------------------------------------------------------------
// Speed Lab shop, help modal, mute & static UI builders
// ---------------------------------------------------------------------------
let suppressSave = false;
let padFlash = 0;
let secretAnimTick = -1;
let shopSegs = [];

function buildStaticUi() {
  // Rarity strip on the start screen
  if (dom.startRarityStrip) {
    dom.startRarityStrip.innerHTML = '';
    for (const r of RARITIES) {
      const pill = document.createElement('span');
      pill.className = 'rarity-pill';
      pill.style.setProperty('--r-color', r.color);
      pill.innerHTML = `<i></i>${r.name} <b>${formatRate(r.rate)}</b>`;
      dom.startRarityStrip.appendChild(pill);
    }
  }
  // Rarity reference grid in the help modal
  if (dom.helpRarities) {
    dom.helpRarities.innerHTML = '';
    for (const r of RARITIES) {
      const row = document.createElement('div');
      row.className = 'help-rarity';
      row.style.setProperty('--r-color', r.color);
      row.title = `${r.blurb} — carrying slows you by ${Math.round(r.carrySlow * 100)}% before Speed upgrades`;
      row.innerHTML = `<i></i><span style="margin-left:0;color:#e6f2fc;font-weight:800">${r.name}</span><span>${formatRate(r.rate)}</span>`;
      dom.helpRarities.appendChild(row);
    }
  }
  // Speed Lab level track (15 segments)
  if (dom.shopLevelTrack) {
    dom.shopLevelTrack.innerHTML = '';
    shopSegs = [];
    for (let i = 0; i < MAX_SPEED_LEVEL; i++) {
      const seg = document.createElement('div');
      seg.className = 'level-seg';
      dom.shopLevelTrack.appendChild(seg);
      shopSegs.push(seg);
    }
  }
  updateMuteUi();
  updateStartNote();
}

function updateStartNote() {
  if (!dom.startNote) return;
  if (state.hasSave) {
    let filled = 0;
    for (const p of state.pedestals) if (p !== null && p !== undefined) filled++;
    dom.startNote.innerHTML = `💾 Save found — <b>${formatCash(state.cash)}</b> cash  •  Speed Level <b>${state.speedLevel}</b>  •  <b>${filled}/6</b> pedestals filled. Progress saves automatically.`;
  } else {
    dom.startNote.textContent = 'Fresh save — your progress is stored automatically in this browser.';
  }
}

function updateMuteUi() {
  setText(dom.muteIcon, state.muted ? '🔇' : '🔊');
  setText(dom.muteLabel, state.muted ? 'Sound Off' : 'Sound On');
  dom.muteBtn.classList.toggle('off', state.muted);
  dom.muteBtn.setAttribute('aria-pressed', String(state.muted));
}

function toggleMute() {
  state.muted = !state.muted;
  audio.ensure();
  audio.setMuted(state.muted);
  updateMuteUi();
  if (!state.muted) audio.playClick();
  saveGame();
  toast(state.muted ? (touch.enabled ? '🔇 Sound muted — tap the speaker button to unmute' : '🔇 Sound muted — press M to unmute') : '🔊 Sound on', 'info', 1500);
}

// --- Speed Lab modal -------------------------------------------------------
function updateShopUI() {
  const level = state.speedLevel;
  const maxed = level >= MAX_SPEED_LEVEL;
  const cost = speedUpgradeCost(level);
  setText(dom.shopLevel, String(level));

  for (let i = 0; i < shopSegs.length; i++) {
    let cls = 'level-seg';
    if (i < level) cls += ' on';
    else if (i === level && !maxed) cls += ' next';
    if (shopSegs[i].className !== cls) shopSegs[i].className = cls;
  }

  const cur = speedBase(level);
  setText(dom.shopCurrentSpeed, `${cur.toFixed(1)} m/s`);
  if (maxed) {
    setText(dom.shopNextSpeed, 'MAXED');
    setText(dom.shopNextNote, 'Top speed reached');
  } else {
    const next = speedBase(level + 1);
    setText(dom.shopNextSpeed, `${next.toFixed(1)} m/s`);
    setText(dom.shopNextNote, `+${(next - cur).toFixed(2)} m/s  •  Level ${level + 1}`);
  }

  const factor = carryPenaltyFactor(level);
  const factorPct = Math.round(factor * 100);
  setText(dom.shopPenaltyValue, `${factorPct}% of base penalty`);
  const pctWidth = `${Math.round(factor * 100)}%`;
  if (dom.shopPenaltyFill.style.width !== pctWidth) dom.shopPenaltyFill.style.width = pctWidth;
  const secretPenalty = Math.round(RARITIES[5].carrySlow * factor * 100);
  const nextFactor = carryPenaltyFactor(Math.min(MAX_SPEED_LEVEL, level + 1));
  const nextSecretPenalty = Math.round(RARITIES[5].carrySlow * nextFactor * 100);
  setText(dom.shopPenaltyNote, maxed
    ? `Fully upgraded: even a heavy Secret block only slows you by ${secretPenalty}%.`
    : `A Secret block slows you by ${secretPenalty}% right now — next level brings it down to ${nextSecretPenalty}%.`);

  setText(dom.shopCash, formatCash(state.cash));

  const canAfford = !maxed && state.cash >= cost;
  dom.buyBtn.disabled = !canAfford;
  dom.buyBtn.classList.toggle('cant-afford', !maxed && !canAfford);
  setText(dom.buyMain, maxed ? 'MAX SPEED REACHED' : 'UPGRADE SPEED');
  setText(dom.buyCost, maxed ? '✓ MAX' : formatCash(cost));
  setText(dom.shopFoot, maxed
    ? 'Speed Lab mastered! Carry any block with ease.'
    : canAfford
      ? `Permanent upgrade — you will have ${formatCash(state.cash - cost)} left after buying.`
      : `You need ${formatCash(cost - state.cash)} more. Pedestals keep earning while you loot!`);
  dom.shopFoot.style.color = canAfford || maxed ? '#8ff2ae' : '#ffb36b';
}

function openSpeedShop(fromPad = false) {
  if (!state.started || state.wipeout) return;
  if (state.shopOpen) return;
  if (!state.inBase) {
    if (!fromPad) {
      audio.playDenied();
      toast('⚡ The Speed Lab is in the <b>Safe Base</b> — head back to upgrade!', 'warn', 2400);
    }
    return;
  }
  if (state.helpOpen) closeHelp();
  state.shopOpen = true;
  state.uiBlocked = true;
  releaseAllKeys();
  player.currentSpeed = 0;
  if (fromPad) state.onPadLatched = true;
  dom.shopModal.classList.remove('hidden');
  updateShopUI();
  audio.playClick();
}

function closeSpeedShop() {
  if (!state.shopOpen) return;
  state.shopOpen = false;
  state.uiBlocked = anyModalOpen();
  dom.shopModal.classList.add('hidden');
  audio.playClick();
  saveGame();
}

function buySpeedUpgrade() {
  if (!state.started) return;
  if (state.speedLevel >= MAX_SPEED_LEVEL) {
    audio.playDenied();
    return;
  }
  const cost = speedUpgradeCost();
  if (state.cash < cost) {
    audio.playDenied();
    toast(`💸 Not enough cash — you need ${formatCash(cost - state.cash)} more for Speed Level ${state.speedLevel + 1}.`, 'warn', 2300);
    return;
  }
  state.cash -= cost;
  state.speedLevel += 1;
  padFlash = 1;
  audio.playUpgrade();
  const padPos = new THREE.Vector3(SPEED_PAD.x, 1.3, SPEED_PAD.z);
  spawnBurst(padPos, '#ffd23f', 30, 1.15);
  spawnBurst(padPos, '#58d8ff', 22, 1.0);
  spawnBurst(new THREE.Vector3(player.x, 2.6, player.z), RARITIES[2].color, 18, 0.95);
  toast(`⚡ <b>SPEED LEVEL ${state.speedLevel}!</b> Base speed ${speedBase().toFixed(1)} m/s — carrying slows you less.`, 'good', 3200);
  if (state.speedLevel >= MAX_SPEED_LEVEL) {
    toast('🏆 Speed Lab maxed out — you now move at full sprint even with rare blocks!', 'zone', 3600);
  }
  updateShopUI();
  updateSpeedHud();
  updateCarryHud();
  saveGame();
}

// --- Help modal ------------------------------------------------------------
function openHelp() {
  if (state.helpOpen) return;
  if (state.shopOpen) closeSpeedShop();
  state.helpOpen = true;
  state.uiBlocked = true;
  releaseAllKeys();
  player.currentSpeed = 0;
  dom.helpModal.classList.remove('hidden');
  audio.ensure();
  audio.playClick();
}

function closeHelp() {
  if (!state.helpOpen) return;
  state.helpOpen = false;
  state.uiBlocked = anyModalOpen();
  dom.helpModal.classList.add('hidden');
  audio.playClick();
}

function handleResetSave() {
  const ok = window.confirm('Reset your save?\n\nThis erases your cash, Speed Level and all pedestal blocks, and restarts the game.');
  if (!ok) return;
  suppressSave = true;
  state.started = false;
  clearSave();
  try { window.location.reload(); } catch (err) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Starting the run & ambient world animation
// ---------------------------------------------------------------------------
function beginGame() {
  if (state.started) return;
  if (state.helpOpen) closeHelp();
  if (state.shopOpen) closeSpeedShop();
  audio.ensure();
  audio.setMuted(state.muted);

  state.started = true;
  state.wipeout = false;
  state.wipeoutTimer = 0;
  state.wipeoutTeleported = false;
  state.uiBlocked = false;
  state.zoneIndex = -1;
  state.lastZoneToastAt = -100;
  state.inBase = player.z >= SAFE_Z;
  state.inBunker = false;
  state.onPad = false;
  state.onPadLatched = false;
  state.cameraShake = 0;
  state.shopOpen = false;
  state.helpOpen = false;
  releaseAllKeys();

  dom.startScreen.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  dom.wipeoutOverlay.classList.remove('show');
  dom.shopModal.classList.add('hidden');
  dom.helpModal.classList.add('hidden');

  cam.yaw = 0; cam.pitch = 0.33; cam.dist = 10.4;
  cameraSnapRequested = true;

  wave.state = 'idle';
  wave.timer = WAVE_IDLE_FIRST;
  wave.phaseDuration = WAVE_IDLE_FIRST;
  wave.frontZ = WAVE_START_Z;
  wave.hitPlayer = false;
  wave.safeNotified = false;
  wave.group.visible = false;

  audio.playBank(0);
  hideWaveAlertNow();
  toast('🏝️ Welcome to the <b>Safe Base</b>! Sprint down the runway, grab a block and return before the tsunami hits.', 'zone', 4600);
  toast('⚡ Step on the glowing <b>Speed Pad</b> to upgrade speed with cash.', 'info', 4200);

  updateCarryHud();
  updateHud(true);
  refreshPedestalHud(true);
  saveGame();
  try { renderer.domElement.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
}

function updateSecretTextures(time) {
  const phase = (time * SECRET_ANIM_SPEED) % 1;
  const tick = Math.floor(phase * 18);
  if (tick === secretAnimTick) return;
  secretAnimTick = tick;
  const set = blockTextureSets[5];
  if (!set) return;
  drawSecretFace(set.sideCtx, false, phase);
  drawSecretFace(set.topCtx, true, (phase + 0.37) % 1);
  set.sideTex.needsUpdate = true;
  set.topTex.needsUpdate = true;
}

function updateAmbientWorld(dt, time) {
  padFlash = Math.max(0, padFlash - dt * 1.5);

  // Speed Pad machinery
  if (animated.padTopDisc) animated.padTopDisc.rotation.z = time * 0.45;
  if (animated.padRings) {
    animated.padRings[0].rotation.z = time * 0.55;
    animated.padRings[1].rotation.z = -time * 1.05;
  }
  for (let i = 0; i < animated.padRingMats.length; i++) {
    const m = animated.padRingMats[i];
    m.emissiveIntensity = 1.35 + Math.sin(time * (2.6 + i * 0.9) + i * 1.7) * 0.45 + padFlash * 2.4;
  }
  if (animated.padHolo) {
    animated.padHolo.position.y = 4.15 + Math.sin(time * 1.7) * 0.16;
    const s = 1 + padFlash * 0.16;
    animated.padHolo.scale.set(4.7 * s, 1.4 * s, 1);
  }

  // Coloured runway zone edge lights breathe gently
  for (let i = 0; i < animated.zoneStrips.length; i++) {
    animated.zoneStrips[i].opacity = 0.66 + 0.24 * Math.sin(time * 2.1 + i * 1.3);
  }

  // Emissive glow on the high rarities (Mythic pulses red-hot, Secret cycles the rainbow)
  if (rarityMaterials[4]) {
    const pulse = EMISSIVE_BASE[4] * (0.9 + 0.24 * Math.sin(time * 2.7));
    rarityMaterials[4].sideMat.emissiveIntensity = pulse;
    rarityMaterials[4].topMat.emissiveIntensity = pulse;
    const hue = (0.985 + 0.035 * Math.sin(time * 2.1)) % 1;
    rarityMaterials[4].sideMat.emissive.setHSL(hue, 0.8, 0.62);
    rarityMaterials[4].topMat.emissive.setHSL(hue, 0.8, 0.62);
  }
  if (rarityMaterials[5]) {
    const pulse = EMISSIVE_BASE[5] * (0.95 + 0.45 * Math.sin(time * 5.2));
    rarityMaterials[5].sideMat.emissiveIntensity = pulse;
    rarityMaterials[5].topMat.emissiveIntensity = pulse;
    const hue = (time * 0.11) % 1;
    rarityMaterials[5].sideMat.emissive.setHSL(hue, 0.6, 0.74);
    rarityMaterials[5].topMat.emissive.setHSL(hue, 0.6, 0.74);
  }

  // Secret blocks animate their 16x16 canvases (rainbow kaleidoscope)
  updateSecretTextures(time);
}

// ---------------------------------------------------------------------------
// Input: keyboard, camera orbit drag, wheel zoom, resize
// ---------------------------------------------------------------------------
function handleKeyDown(e) {
  const target = e.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

  if (e.code === 'Escape') {
    if (state.shopOpen) { e.preventDefault(); closeSpeedShop(); }
    else if (state.helpOpen) { e.preventDefault(); closeHelp(); }
    return;
  }

  if (e.code === 'KeyM') {
    if (!e.repeat) toggleMute();
    return;
  }

  if (!state.started) {
    if (state.helpOpen) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      beginGame();
    }
    return;
  }

  if (e.code === 'KeyU') {
    if (e.repeat || state.helpOpen) return;
    if (state.shopOpen) closeSpeedShop();
    else openSpeedShop(false);
    return;
  }

  if (e.code === 'KeyQ') {
    if (e.repeat) return;
    performDropAction();
    return;
  }

  const action = KEY_ACTIONS[e.code];
  if (action) {
    if (state.shopOpen || state.helpOpen || state.wipeout) return;
    e.preventDefault();
    if (action === 'jump' && e.repeat) return;
    keys[action] = true;
    if (action === 'jump') audio.ensure();
  }
}

function handleKeyUp(e) {
  const action = KEY_ACTIONS[e.code];
  if (action) {
    keys[action] = false;
    if (state.started && !anyModalOpen()) e.preventDefault();
  }
}

function handleResize() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function setupCameraControls() {
  const el = renderer.domElement;

  el.addEventListener('pointerdown', (e) => {
    if (!state.started || anyModalOpen() || state.wipeout) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cam.dragging = true;
    cam.pointerId = e.pointerId;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.dragMoved = 0;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  el.addEventListener('pointermove', (e) => {
    if (!cam.dragging || e.pointerId !== cam.pointerId) return;
    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.dragMoved += Math.abs(dx) + Math.abs(dy);
    if (!state.started || anyModalOpen() || state.wipeout) return;
    // Fingers have far less travel than a mouse, so touch/pen drags rotate the
    // camera about 2.6x faster than mouse drags (a ~150px swipe ≈ 115°).
    const touchLike = e.pointerType === 'touch' || e.pointerType === 'pen';
    const yawSens = touchLike ? 0.0135 : 0.0052;
    const pitchSens = touchLike ? 0.0080 : 0.0036;
    cam.yaw -= dx * yawSens;
    cam.pitch = clamp(cam.pitch + dy * pitchSens, 0.06, 1.12);
  });

  const endDrag = (e) => {
    if (!cam.dragging) return;
    if (cam.pointerId !== null && e.pointerId !== cam.pointerId) return;
    cam.dragging = false;
    cam.pointerId = null;
    try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  el.addEventListener('lostpointercapture', () => { cam.dragging = false; cam.pointerId = null; });

  el.addEventListener('wheel', (e) => {
    if (!state.started || anyModalOpen()) return;
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    cam.dist = clamp(cam.dist + delta * 0.0075, 6.0, 16.5);
  }, { passive: false });

  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

function setupEventListeners() {
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', releaseAllKeys);
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => window.setTimeout(handleResize, 150));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', handleResize);
  window.addEventListener('beforeunload', () => {
    if (state.started && !suppressSave) saveGame();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      releaseAllKeys();
      if (state.started && !suppressSave) saveGame();
    }
  });

  setupCameraControls();
  setupTouchControls();

  dom.startBtn.addEventListener('click', () => {
    dom.startBtn.blur();
    beginGame();
  });
  dom.startHelpBtn.addEventListener('click', () => {
    dom.startHelpBtn.blur();
    openHelp();
  });
  dom.helpBtn.addEventListener('click', () => {
    dom.helpBtn.blur();
    if (state.started) openHelp();
  });
  dom.helpClose.addEventListener('click', closeHelp);
  dom.helpOk.addEventListener('click', closeHelp);
  dom.helpModal.addEventListener('pointerdown', (e) => {
    if (e.target === dom.helpModal) closeHelp();
  });
  dom.resetSave.addEventListener('click', handleResetSave);

  dom.muteBtn.addEventListener('click', () => {
    dom.muteBtn.blur();
    toggleMute();
  });

  dom.speedCard.addEventListener('click', () => {
    dom.speedCard.blur();
    if (state.started) openSpeedShop(false);
  });
  dom.shopClose.addEventListener('click', closeSpeedShop);
  dom.shopModal.addEventListener('pointerdown', (e) => {
    if (e.target === dom.shopModal) closeSpeedShop();
  });
  dom.buyBtn.addEventListener('click', buySpeedUpgrade);

  // Periodic autosave (banking, upgrades & mute also save immediately)
  window.setInterval(() => {
    if (state.started && !suppressSave) saveGame();
  }, 5000);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
let lastFrameTime = 0;
let elapsedTime = 0;
let hudAccumulator = 0;
// Simulation clock: real elapsed time is collected in an accumulator and spent
// in fixed 1/60 s steps. This keeps one real second equal to exactly one game
// second at any display refresh rate (60/120/144 Hz) and on slow phones too,
// while still keeping movement & wave collision stable.
const FIXED_STEP = 1 / 60;
const MAX_REAL_FRAME = 0.25;      // real seconds; longer gaps (hidden tab etc.) are never fast-forwarded
const MAX_STEPS_PER_FRAME = 24;   // at most 0.4 simulated seconds per rendered frame
let simAccumulator = 0;

function stepSimulation(dt, time) {
  const paused = state.started && (state.shopOpen || state.helpOpen);

  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.35);
  if (state.pickupCooldown > 0) state.pickupCooldown = Math.max(0, state.pickupCooldown - dt);

  if (state.started && !paused) {
    // Passive pedestal income keeps flowing while you play
    const income = getPassiveIncome();
    if (income > 0) {
      const gain = income * dt;
      state.cash += gain;
      state.totalEarned += gain;
    }

    updatePlayerMovement(dt);
    updateEnvironmentInteractions();
    tryPickupNearby();
    updateAnchors(dt);
    updateWipeout(dt);
    updateWave(dt, time);
  } else if (state.started) {
    // Paused by a modal: gameplay freezes, the world behind the panel stays alive.
    if (state.carrying) {
      state.carrying.group.position.y = Math.sin(time * 3.2) * 0.06;
      state.carrying.group.rotation.y += dt * 0.5;
    }
    audio.setRoar(0.04, 240);
  }

  if (!paused) {
    updatePlayerAnimation(dt, time);
    updateWorldBlocks(dt, time);
    updateParticles(dt);
  }
  updatePedestals(dt, time);
  updateAmbientWorld(dt, time);
  updateCamera(dt, time);
  updateSunAndSky(time);

  if (state.started) {
    hudAccumulator += dt;
    if (hudAccumulator >= 0.07) {
      hudAccumulator = 0;
      updateHud();
    }
  }
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  const scale = (window.__tsunami && window.__tsunami.timeScale) || 1;
  let realDt = (nowMs - lastFrameTime) / 1000;
  lastFrameTime = nowMs;
  if (!(realDt > 0)) realDt = 0; // first frame / clock jitter
  if (realDt > MAX_REAL_FRAME) realDt = MAX_REAL_FRAME;
  simAccumulator += realDt * scale;
  try {
    let steps = 0;
    while (simAccumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
      elapsedTime += FIXED_STEP;
      stepSimulation(FIXED_STEP, elapsedTime);
      simAccumulator -= FIXED_STEP;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME) simAccumulator = 0;
    renderer.render(scene, camera);
  } catch (err) {
    // If a single frame throws, log it once instead of spamming the console 60 times a second.
    if (!frame.errorLogged) {
      frame.errorLogged = true;
      console.error('Frame error:', err);
    }
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function init() {
  loadSave();
  audio.muted = state.muted;

  dom.loadingText.textContent = 'Building the Safe Base…';
  buildOceanAndClouds();
  buildDistantScenery();
  buildBase();
  buildSpeedPad();
  buildBaseArch();

  dom.loadingText.textContent = 'Laying the runway…';
  buildCorridor();
  for (const zone of ZONES) buildZoneGate(zone);
  buildFinishGate();
  buildBunkers();

  dom.loadingText.textContent = 'Stacking pedestals & blocks…';
  buildPedestals();
  buildPlayer();
  buildWave();
  buildAnchors();
  initialiseAnchors();
  initialisePedestalsFromState();

  dom.loadingText.textContent = 'Waking up the hero…';
  buildPedestalChips();
  buildStaticUi();
  setupEventListeners();
  handleResize();

  // Clean opening pose on the spawn decal.
  player.x = SPAWN_POINT.x; player.y = 0; player.z = SPAWN_POINT.z;
  player.vy = 0; player.grounded = true;
  player.yaw = Math.PI; player.targetYaw = Math.PI;
  player.currentSpeed = 0; player.legAmp = 0;
  player.group.position.set(player.x, 0, player.z);
  player.group.rotation.y = player.yaw;
  player.group.visible = true;

  resetWaveForNewGame();
  updateCarryHud();
  refreshPedestalHud(true);
  updateHud(true);
  updateStartNote();
  updateCamera(0, 0.001);

  // Warm up shaders/textures so the first visible frame is smooth.
  try { renderer.compile(scene, camera); } catch (err) { /* non fatal */ }
  renderer.render(scene, camera);

  dom.loadingText.textContent = 'Ready!';
  dom.loading.classList.add('hidden');
  dom.startScreen.classList.remove('hidden');
  dom.hud.classList.add('hidden');

  lastFrameTime = performance.now();
  requestAnimationFrame(frame);
  window.__gameBooted = true;

  // Small debug/automation hook (safe to ignore during normal play).
  window.__tsunami = {
    state, player, wave, cam, keys, touch, anchors, pedestals, camera, scene, renderer, audio, timeScale: 1,
    layout: {
      safeZ: SAFE_Z, baseX: BASE_X, baseZMax: BASE_Z_MAX, baseHalfW: BASE_HALF_W,
      baseZNear: BASE_Z_NEAR, baseZFar: BASE_Z_FAR, spawn: SPAWN_POINT, speedPad: SPEED_PAD,
      pedestalPositions: PEDESTAL_POSITIONS, bunkers: BUNKERS,
    },
    beginGame, openSpeedShop, closeSpeedShop, buySpeedUpgrade,
    startWaveWarning, triggerWipeout, teleportPlayerToSpawn,
    bankCarriedBlock, dropCarriedBlock, spawnEntityAtAnchor, spawnBurst,
    toast, showWaveAlert, resetWaveForNewGame,
  };
}

try {
  init();
} catch (err) {
  console.error('Failed to start Tsunami Block Tycoon:', err);
  if (dom.loadingText) {
    dom.loadingText.textContent = `Could not start the game: ${err && err.message ? err.message : err}. Try refreshing the page.`;
  }
  window.__gameError = String((err && err.stack) || err);
}
