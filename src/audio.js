// 双段立体声八音盒合成 + Web Audio 双轨无缝交叉淡入淡出（iOS Safari 全兼容）+ 吹蜡烛麦克风感应

const SYNTH_SAMPLE_RATE = 22050;
const isIOSAudio =
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

// 立体声八音盒 + 雪橇铃铛离散采样合成，返回 { sampleRate, left: Float32Array, right: Float32Array }
function renderMelodyChannels(kind = "christmas") {
  const sampleRate = SYNTH_SAMPLE_RATE;

  // 音符定义：f 主音，harmony 和声，bass 低音，d 时值(秒)，bell 是否叠加轻柔雪橇铃
  const christmasNotes = [
    // Pickup: We...
    { f: 392.0, harmony: 0, bass: 196.0, d: 0.45, bell: false },
    // ...wish you a Merry Christmas
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 0.45, bell: true },
    { f: 523.25, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 587.33, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 523.25, harmony: 0, bass: 196.0, d: 0.225, bell: false },
    { f: 493.88, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 440.0, harmony: 523.25, bass: 174.61, d: 0.45, bell: true },
    { f: 440.0, harmony: 0, bass: 261.63, d: 0.45, bell: false },
    { f: 440.0, harmony: 0, bass: 0, d: 0.45, bell: false },

    // We wish you a Merry Christmas
    { f: 587.33, harmony: 698.46, bass: 293.66, d: 0.45, bell: true },
    { f: 587.33, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 659.25, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 587.33, harmony: 0, bass: 220.0, d: 0.225, bell: false },
    { f: 523.25, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 493.88, harmony: 587.33, bass: 196.0, d: 0.45, bell: true },
    { f: 392.0, harmony: 0, bass: 246.94, d: 0.45, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.45, bell: false },

    // We wish you a Merry Christmas
    { f: 659.25, harmony: 783.99, bass: 329.63, d: 0.45, bell: true },
    { f: 659.25, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 698.46, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 659.25, harmony: 0, bass: 261.63, d: 0.225, bell: false },
    { f: 587.33, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 523.25, harmony: 659.25, bass: 220.0, d: 0.45, bell: true },
    { f: 440.0, harmony: 0, bass: 261.63, d: 0.45, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.225, bell: false },

    // And a Happy New Year
    { f: 440.0, harmony: 523.25, bass: 174.61, d: 0.45, bell: true },
    { f: 587.33, harmony: 698.46, bass: 293.66, d: 0.45, bell: false },
    { f: 493.88, harmony: 587.33, bass: 196.0, d: 0.45, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 0.9, bell: true },
    { f: 392.0, harmony: 0, bass: 196.0, d: 0.45, bell: false },

    // Good tidings we bring to you and your kin
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 0.45, bell: true },
    { f: 523.25, harmony: 0, bass: 329.63, d: 0.45, bell: false },
    { f: 523.25, harmony: 0, bass: 261.63, d: 0.45, bell: false },
    { f: 493.88, harmony: 587.33, bass: 196.0, d: 0.9, bell: true },
    { f: 493.88, harmony: 0, bass: 246.94, d: 0.45, bell: false },
    { f: 523.25, harmony: 659.25, bass: 220.0, d: 0.45, bell: false },
    { f: 493.88, harmony: 0, bass: 246.94, d: 0.45, bell: false },
    { f: 440.0, harmony: 523.25, bass: 293.66, d: 0.45, bell: false },
    { f: 392.0, harmony: 493.88, bass: 196.0, d: 0.9, bell: true },
    { f: 587.33, harmony: 0, bass: 293.66, d: 0.45, bell: false },

    // Good tidings for Christmas and a Happy New Year!
    { f: 659.25, harmony: 783.99, bass: 261.63, d: 0.45, bell: true },
    { f: 587.33, harmony: 0, bass: 329.63, d: 0.45, bell: false },
    { f: 523.25, harmony: 0, bass: 261.63, d: 0.45, bell: false },
    { f: 783.99, harmony: 659.25, bass: 196.0, d: 0.45, bell: true },
    { f: 392.0, harmony: 0, bass: 246.94, d: 0.45, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.225, bell: false },
    { f: 440.0, harmony: 523.25, bass: 174.61, d: 0.45, bell: true },
    { f: 587.33, harmony: 698.46, bass: 293.66, d: 0.45, bell: false },
    { f: 493.88, harmony: 587.33, bass: 196.0, d: 0.45, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 1.45, bell: true }
  ];

  const birthdayNotes = [
    { f: 392.0, harmony: 0, bass: 196.0, d: 0.44, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.44, bell: false },
    { f: 440.0, harmony: 523.25, bass: 261.63, d: 0.78, bell: true },
    { f: 392.0, harmony: 493.88, bass: 329.63, d: 0.78, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 0.78, bell: false },
    { f: 493.88, harmony: 587.33, bass: 246.94, d: 1.32, bell: true },

    { f: 329.63, harmony: 0, bass: 196.0, d: 0.46, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.46, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 0.88, bell: false },

    { f: 392.0, harmony: 0, bass: 196.0, d: 0.44, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.44, bell: false },
    { f: 440.0, harmony: 587.33, bass: 293.66, d: 0.78, bell: true },
    { f: 392.0, harmony: 493.88, bass: 246.94, d: 0.78, bell: false },
    { f: 587.33, harmony: 698.46, bass: 293.66, d: 0.78, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 1.32, bell: true },

    { f: 293.66, harmony: 0, bass: 196.0, d: 0.46, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.46, bell: false },
    { f: 493.88, harmony: 587.33, bass: 246.94, d: 0.88, bell: false },

    { f: 392.0, harmony: 523.25, bass: 261.63, d: 0.44, bell: false },
    { f: 392.0, harmony: 0, bass: 0, d: 0.44, bell: false },
    { f: 783.99, harmony: 659.25, bass: 329.63, d: 0.78, bell: true },
    { f: 659.25, harmony: 523.25, bass: 261.63, d: 0.78, bell: false },
    { f: 523.25, harmony: 659.25, bass: 174.61, d: 0.78, bell: false },
    { f: 493.88, harmony: 587.33, bass: 220.0, d: 0.78, bell: false },
    { f: 440.0, harmony: 523.25, bass: 174.61, d: 1.18, bell: true },

    { f: 698.46, harmony: 523.25, bass: 174.61, d: 0.44, bell: false },
    { f: 698.46, harmony: 0, bass: 0, d: 0.44, bell: false },
    { f: 659.25, harmony: 523.25, bass: 261.63, d: 0.78, bell: false },
    { f: 523.25, harmony: 392.0, bass: 196.0, d: 0.78, bell: false },
    { f: 587.33, harmony: 493.88, bass: 246.94, d: 0.78, bell: false },
    { f: 523.25, harmony: 659.25, bass: 261.63, d: 1.54, bell: true }
  ];

  const notes = kind === "christmas" ? christmasNotes : birthdayNotes;
  const totalSec = notes.reduce((acc, n) => acc + n.d, 0);
  const totalSamples = Math.floor(totalSec * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const addVoice = (startSec, freq, amp, decaySec, pan = 0, brightness = 0.22) => {
    const startIdx = Math.floor(startSec * sampleRate);
    const len = Math.floor(decaySec * sampleRate);
    const w1 = 2 * Math.PI * freq;
    const w2 = 2 * Math.PI * freq * 2;
    const w3 = 2 * Math.PI * freq * 3;
    const damp = 3.15 / decaySec;
    const gainL = amp * Math.cos((pan + 1) * Math.PI * 0.25);
    const gainR = amp * Math.sin((pan + 1) * Math.PI * 0.25);

    for (let i = 0; i < len; i++) {
      const idx = startIdx + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.011) * Math.exp(-t * damp);
      const wave =
        Math.sin(w1 * t) * 0.74 +
        Math.sin(w2 * t) * brightness * Math.exp(-t * 2.5) +
        Math.sin(w3 * t) * 0.05 * Math.exp(-t * 5.2);
      const sample = wave * env;
      left[idx] += sample * gainL;
      right[idx] += sample * gainR;
    }
  };

  // 轻柔雪橇铃铛点缀（仅做高频温和微光，不刺耳）
  const addSleighShimmer = (startSec, pan = 0.25) => {
    const startIdx = Math.floor(startSec * sampleRate);
    const len = Math.floor(0.24 * sampleRate);
    const f1 = 2637.02;
    const f2 = 3520.0;
    const f3 = 4186.0;
    const gainL = 0.042 * Math.cos((pan + 1) * Math.PI * 0.25);
    const gainR = 0.042 * Math.sin((pan + 1) * Math.PI * 0.25);
    for (let i = 0; i < len; i++) {
      const idx = startIdx + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 15);
      const shimmer =
        (Math.sin(2 * Math.PI * f1 * t) * 0.5 +
          Math.sin(2 * Math.PI * f2 * t) * 0.32 +
          Math.sin(2 * Math.PI * f3 * t) * 0.18) *
        env;
      left[idx] += shimmer * gainL;
      right[idx] += shimmer * gainR;
    }
  };

  let cursorSec = 0;
  notes.forEach((n, idx) => {
    const panMelody = (idx % 2 === 0 ? -0.14 : 0.14);
    addVoice(cursorSec, n.f, 0.36, Math.min(1.25, n.d + 0.52), panMelody, 0.24);
    if (n.harmony > 0) {
      addVoice(cursorSec + 0.015, n.harmony, 0.13, Math.min(1.05, n.d + 0.42), -panMelody * 1.4, 0.14);
    }
    if (n.bass > 0) {
      addVoice(cursorSec, n.bass, 0.16, Math.min(1.45, n.d + 0.65), -0.22, 0.12);
      // 柔和琶音五度
      addVoice(cursorSec + Math.min(0.18, n.d * 0.42), n.bass * 1.5, 0.085, 0.68, 0.22, 0.1);
    }
    if (n.bell && kind === "christmas") {
      addSleighShimmer(cursorSec, idx % 4 === 0 ? 0.42 : -0.42);
    }
    cursorSec += n.d;
  });

  // 头尾平滑余弦淡入淡出，避免循环接缝咔哒声
  const edgeSamples = Math.floor(0.04 * sampleRate);
  for (let i = 0; i < edgeSamples; i++) {
    const k = 0.5 - 0.5 * Math.cos((Math.PI * i) / edgeSamples);
    left[i] *= k;
    right[i] *= k;
    left[totalSamples - 1 - i] *= k;
    right[totalSamples - 1 - i] *= k;
  }

  return { sampleRate, left, right };
}

function encodeStereoWavUrl(channels) {
  const { sampleRate, left, right } = channels;
  const totalSamples = left.length;
  const numChannels = 2;
  const dataBytes = totalSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-0.96, Math.min(0.96, left[i]));
    const r = Math.max(-0.96, Math.min(0.96, right[i]));
    view.setInt16(offset, Math.round(l * 32767), true);
    view.setInt16(offset + 2, Math.round(r * 32767), true);
    offset += 4;
  }

  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

export function createPreviewMusicWavUrl(kind = "christmas") {
  return encodeStereoWavUrl(renderMelodyChannels(kind));
}

export class GiftAudio {
  constructor(configOrBgmUrl = "") {
    const cfg =
      typeof configOrBgmUrl === "string"
        ? { bgmUrl: configOrBgmUrl }
        : configOrBgmUrl || {};

    this.urls = {
      christmas: cfg.christmasBgmUrl || cfg.bgmUrl || "",
      birthday: cfg.birthdayBgmUrl || cfg.bgmUrl || ""
    };

    this.ctx = null;
    this.masterGain = null;
    this.bgmDuckGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.started = false;
    this.micStream = null;
    this.micTimer = null;

    this.currentTrackKey = "christmas";
    this.desiredTrackKey = "christmas";
    this.synthCache = { christmas: null, birthday: null };
    this.decodedBuffers = { christmas: null, birthday: null };
    this.decodePromises = { christmas: null, birthday: null };
    this.trackState = {
      christmas: { gain: null, source: null, stopTimer: null, playing: false, fallbackEl: null },
      birthday: { gain: null, source: null, stopTimer: null, playing: false, fallbackEl: null }
    };

    this.fallbackWavUrls = { christmas: null, birthday: null };
    this.useHtmlBgm = isIOSAudio;
    this.bgmEl = null;
    this._htmlBgmUrl = "";
    this.switchToken = 0;
    this.bgmFadeTimer = null;
    this.activeBgmSource = null;
    this.pendingStartTimer = null;
    this.bgmPrewarmed = false;

    // 预合成双曲音频采样并启动外部音频预取，不阻塞首屏渲染
    setTimeout(() => this.ensureBgmReady(), 40);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.started && !this.muted) {
          this.resumeIfNeeded();
        }
      });
    }
  }

  _getSynthChannels(key) {
    if (!this.synthCache[key]) {
      this.synthCache[key] = renderMelodyChannels(key);
    }
    return this.synthCache[key];
  }

  _getSynthAudioBuffer(key) {
    if (!this.ctx) return null;
    const ch = this._getSynthChannels(key);
    const buf = this.ctx.createBuffer(2, ch.left.length, ch.sampleRate);
    buf.copyToChannel(ch.left, 0);
    buf.copyToChannel(ch.right, 1);
    return buf;
  }

  ensureBgmReady() {
    if (this.bgmPrewarmed) return;
    this.bgmPrewarmed = true;
    this._getSynthChannels("christmas");
    this._getSynthChannels("birthday");

    if (this.useHtmlBgm) {
      if (!this.fallbackWavUrls.christmas) {
        this.fallbackWavUrls.christmas = encodeStereoWavUrl(this._getSynthChannels("christmas"));
      }
      if (!this.fallbackWavUrls.birthday) {
        this.fallbackWavUrls.birthday = encodeStereoWavUrl(this._getSynthChannels("birthday"));
      }
    }

    if (this.urls.christmas) {
      this._prefetchTrackBuffer("christmas");
    }
    if (this.urls.birthday) {
      if (this.urls.birthday === this.urls.christmas && this.decodePromises.christmas) {
        this.decodePromises.birthday = this.decodePromises.christmas;
      } else {
        this._prefetchTrackBuffer("birthday");
      }
    }
  }

  async _prefetchTrackBuffer(key) {
    const url = this.urls[key];
    if (!url) return null;
    if (this.decodedBuffers[key]) return this.decodedBuffers[key];
    if (this.decodePromises[key]) return this.decodePromises[key];

    this.decodePromises[key] = (async () => {
      try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const arrayBuf = await resp.arrayBuffer();
        if (!this.ctx) {
          // AudioContext 尚未就绪时暂存原始字节待 unlock 解码
          return { pendingArrayBuffer: arrayBuf };
        }
        const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
        this.decodedBuffers[key] = decoded;
        return decoded;
      } catch {
        return null;
      }
    })();

    return this.decodePromises[key];
  }

  async _resolveTrackBuffer(key) {
    if (this.decodedBuffers[key]) return this.decodedBuffers[key];
    const url = this.urls[key];
    if (url) {
      const res = await this._prefetchTrackBuffer(key);
      if (res?.pendingArrayBuffer && this.ctx) {
        try {
          const decoded = await this.ctx.decodeAudioData(res.pendingArrayBuffer.slice(0));
          this.decodedBuffers[key] = decoded;
          return decoded;
        } catch {
          // 降级到内置立体声合成
        }
      }
      if (res && typeof res.duration === "number") {
        this.decodedBuffers[key] = res;
        return res;
      }
    }
    return this._getSynthAudioBuffer(key);
  }

  _ensureAudioGraph() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.92;
      this.masterGain.connect(this.ctx.destination);

      this.bgmDuckGain = this.ctx.createGain();
      this.bgmDuckGain.gain.value = 1.0;
      this.bgmDuckGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.masterGain);

      ["christmas", "birthday"].forEach((key) => {
        const g = this.ctx.createGain();
        g.gain.value = 0.0001;
        g.connect(this.bgmDuckGain);
        this.trackState[key].gain = g;
      });

      this.ctx.addEventListener?.("statechange", () => {
        if (this.started && !this.muted && this.ctx && this.ctx.state !== "running") {
          this.ctx.resume().catch(() => {});
        }
      });
    }
    return true;
  }

  _ensureHtmlBgmEl() {
    if (!this.bgmEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");
      el.addEventListener("error", () => {
        const key = this.currentTrackKey || "christmas";
        if (!this.fallbackWavUrls[key]) {
          this.fallbackWavUrls[key] = encodeStereoWavUrl(this._getSynthChannels(key));
        }
        if (this._htmlBgmUrl !== this.fallbackWavUrls[key]) {
          this._htmlBgmUrl = this.fallbackWavUrls[key];
          el.src = this._htmlBgmUrl;
          if (this.started && !this.muted) {
            el.play().catch(() => {});
          }
        }
      });
      this.bgmEl = el;
    }
    return this.bgmEl;
  }

  _getTrackHtmlUrl(key) {
    if (!this.fallbackWavUrls[key]) {
      this.fallbackWavUrls[key] = encodeStereoWavUrl(this._getSynthChannels(key));
    }
    return this.urls[key] || this.fallbackWavUrls[key];
  }

  _playHtmlBgmTrack(key, restart = false) {
    if (this.bgmFadeTimer) {
      clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
    const el = this._ensureHtmlBgmEl();
    const targetUrl = this._getTrackHtmlUrl(key);
    const urlChanged = this._htmlBgmUrl !== targetUrl;

    if (urlChanged || restart) {
      try {
        el.pause();
      } catch {
        // Ignore pause error
      }
      if (urlChanged) {
        this._htmlBgmUrl = targetUrl;
        el.src = targetUrl;
      }
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek error before metadata ready
      }
    }

    el.muted = this.muted;
    el.volume = 0.78;
    this.currentTrackKey = key;
    this.trackState.christmas.playing = key === "christmas";
    this.trackState.birthday.playing = key === "birthday";
    el.play().catch(() => {});
  }

  _hardStopAllWebAudioTracks() {
    if (this.pendingStartTimer) {
      clearTimeout(this.pendingStartTimer);
      this.pendingStartTimer = null;
    }
    const now = this.ctx ? this.ctx.currentTime : 0;
    ["christmas", "birthday"].forEach((key) => {
      const st = this.trackState[key];
      if (!st) return;
      if (st.stopTimer) {
        clearTimeout(st.stopTimer);
        st.stopTimer = null;
      }
      if (st.source) {
        try {
          st.source.stop();
          st.source.disconnect();
        } catch {
          // Ignore already stopped
        }
        st.source = null;
      }
      if (st.gain && this.ctx) {
        try {
          st.gain.gain.cancelScheduledValues(now);
          st.gain.gain.setValueAtTime(0.0001, now);
        } catch {
          // Ignore gain reset error
        }
      }
      st.playing = false;
    });
    this.activeBgmSource = null;
  }

  unlock(initialTrack = this.desiredTrackKey) {
    this.started = true;
    this.desiredTrackKey = initialTrack || "christmas";
    this.ensureBgmReady();

    try {
      const hasWebAudio = this._ensureAudioGraph();
      if (hasWebAudio) {
        if (this.ctx.state !== "running") {
          this.ctx
            .resume()
            .then(() => {
              if (!this.started || this.muted || !this.ctx || this.useHtmlBgm) return;
              const st = this.trackState[this.currentTrackKey];
              if (st?.gain && st.playing) {
                const t = this.ctx.currentTime;
                st.gain.gain.cancelScheduledValues(t);
                st.gain.gain.setTargetAtTime(0.78, t, 0.12);
              }
            })
            .catch(() => {});
        }
        // 播放 1 帧无声缓冲完成 iOS Safari Web Audio 同步解锁（供音效使用）
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const silentSrc = this.ctx.createBufferSource();
        silentSrc.buffer = silent;
        silentSrc.connect(this.ctx.destination);
        silentSrc.start(0);
      }

      if (this.useHtmlBgm || !hasWebAudio) {
        this._hardStopAllWebAudioTracks();
        this._playHtmlBgmTrack(this.desiredTrackKey, false);
        return true;
      }

      const activeState = this.trackState[this.desiredTrackKey];
      const otherKey = this.desiredTrackKey === "christmas" ? "birthday" : "christmas";
      if (this.trackState[otherKey]?.source || this.trackState[otherKey]?.playing) {
        this._hardStopAllWebAudioTracks();
      }
      if (!activeState.playing) {
        this._startTrackImmediate(this.desiredTrackKey, 0.35);
      }
    } catch {
      this._playHtmlBgmTrack(this.desiredTrackKey, false);
    }

    return true;
  }

  resumeIfNeeded() {
    if (this.ctx && this.ctx.state !== "running") {
      this.ctx
        .resume()
        .then(() => {
          if (!this.started || this.muted || !this.ctx || this.useHtmlBgm) return;
          const st = this.trackState[this.currentTrackKey];
          if (st?.gain && st.playing) {
            const t = this.ctx.currentTime;
            st.gain.gain.cancelScheduledValues(t);
            st.gain.gain.setTargetAtTime(0.78, t, 0.12);
          }
        })
        .catch(() => {});
    }
    if (this.bgmEl && this.started && !this.muted && this.bgmEl.paused) {
      this.bgmEl.play().catch(() => {});
    }
    const el = this.trackState[this.currentTrackKey]?.fallbackEl;
    if (el && !this.muted && el.paused) {
      el.play().catch(() => {});
    }
  }

  _startHtmlFallbackTrack(key) {
    const state = this.trackState[key];
    if (!state) return;
    if (!state.fallbackEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = "auto";
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");
      const customUrl = this.urls[key];
      if (!this.fallbackWavUrls[key]) {
        this.fallbackWavUrls[key] = encodeStereoWavUrl(this._getSynthChannels(key));
      }
      el.src = customUrl || this.fallbackWavUrls[key];
      el.addEventListener(
        "error",
        () => {
          if (el.src !== this.fallbackWavUrls[key]) {
            el.src = this.fallbackWavUrls[key];
            if (this.started && !this.muted) el.play().catch(() => {});
          }
        },
        { once: true }
      );
      state.fallbackEl = el;
    }
    state.fallbackEl.muted = this.muted;
    state.fallbackEl.volume = 0.76;
    state.playing = true;
    state.fallbackEl.play().catch(() => {});
  }

  _startTrackImmediate(key, fadeInSec = 0.35) {
    if (!this.ctx) return;
    const state = this.trackState[key];
    if (!state) return;

    if (state.stopTimer) {
      clearTimeout(state.stopTimer);
      state.stopTimer = null;
    }

    const customUrl = this.urls[key];
    const hasCustomReady = Boolean(this.decodedBuffers[key]);

    // 若未配置外部音频，或外部音频已经解码完成，同步在当前用户手势帧启动
    if (!customUrl || hasCustomReady) {
      const buf = hasCustomReady ? this.decodedBuffers[key] : this._getSynthAudioBuffer(key);
      this._playBufferOnTrack(key, buf, fadeInSec);
      return;
    }

    // 配置了外部音频但仍在下载解码：异步解码后无缝启播，失败则使用内置立体声合成
    this._resolveTrackBuffer(key).then((buf) => {
      if (this.desiredTrackKey !== key || !this.started || !this.ctx) return;
      if (buf) {
        this._playBufferOnTrack(key, buf, fadeInSec);
      } else {
        this._playBufferOnTrack(key, this._getSynthAudioBuffer(key), fadeInSec);
      }
    });
  }

  _playBufferOnTrack(key, audioBuffer, fadeInSec = 0.4) {
    if (!this.ctx || !audioBuffer || this.useHtmlBgm) return;
    // 确保绝不残留另一轨音频，严格单轨先后顺序播放
    const otherKey = key === "christmas" ? "birthday" : "christmas";
    const otherState = this.trackState[otherKey];
    if (otherState?.stopTimer) {
      clearTimeout(otherState.stopTimer);
      otherState.stopTimer = null;
    }
    if (otherState?.source) {
      try {
        otherState.source.stop();
        otherState.source.disconnect();
      } catch {
        // Ignore already stopped
      }
      otherState.source = null;
    }
    if (otherState?.gain) {
      otherState.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      otherState.gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    }
    if (otherState) otherState.playing = false;

    const state = this.trackState[key];
    if (state.source) {
      try {
        state.source.stop();
        state.source.disconnect();
      } catch {
        // Ignore already stopped
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.loop = true;
    src.connect(state.gain);

    const now = this.ctx.currentTime;
    state.gain.gain.cancelScheduledValues(now);
    state.gain.gain.setValueAtTime(0.0001, now);
    state.gain.gain.linearRampToValueAtTime(0.78, now + Math.max(0.08, fadeInSec));
    src.start(now);

    state.source = src;
    state.playing = true;
    this.activeBgmSource = src;
    this.currentTrackKey = key;
  }

  _stopTrackWithFade(key, fadeOutSec = 1.8) {
    const state = this.trackState[key];
    if (!state) return;
    if (state.fallbackEl) {
      state.fallbackEl.pause();
      state.playing = false;
    }
    if (!this.ctx || !state.source || !state.playing) return;

    const now = this.ctx.currentTime;
    const oldSrc = state.source;
    state.gain.gain.cancelScheduledValues(now);
    state.gain.gain.setValueAtTime(Math.max(0.0001, state.gain.gain.value), now);
    state.gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.1, fadeOutSec));
    state.playing = false;

    if (state.stopTimer) clearTimeout(state.stopTimer);
    state.stopTimer = setTimeout(() => {
      try {
        oldSrc.stop();
        oldSrc.disconnect();
      } catch {
        // Ignore
      }
      if (state.source === oldSrc) {
        state.source = null;
      }
      state.stopTimer = null;
    }, Math.ceil(fadeOutSec * 1000) + 120);
  }

  setBgmDucking(duckFactor = 1.0, rampSec = 0.18) {
    const clamped = Math.max(0.25, Math.min(1.0, duckFactor));
    if (this.bgmEl) {
      this.bgmEl.volume = 0.78 * clamped;
    }
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    this.bgmDuckGain.gain.cancelScheduledValues(now);
    this.bgmDuckGain.gain.setTargetAtTime(clamped, now, Math.max(0.04, rampSec * 0.4));
  }

  switchTrack(trackKey, crossfadeSec = 1.8) {
    if (trackKey !== "christmas" && trackKey !== "birthday") return;
    this.desiredTrackKey = trackKey;
    this.setBgmDucking(1.0, 0.25);

    if (!this.started) return;

    // 若用户通过旧版 bgmUrl 配置了同一首全流程歌曲，不中断重放
    if (
      this.urls.christmas &&
      this.urls.christmas === this.urls.birthday &&
      this.trackState[this.currentTrackKey]?.playing
    ) {
      return;
    }

    const token = ++this.switchToken;

    if (this.useHtmlBgm || !this.ctx) {
      this._hardStopAllWebAudioTracks();
      if (this.currentTrackKey === trackKey && this.bgmEl && !this.bgmEl.paused && this._htmlBgmUrl) {
        this.bgmEl.muted = this.muted;
        this.bgmEl.volume = 0.78;
        return;
      }
      this._playHtmlBgmTrack(trackKey, true);
      return;
    }

    const otherKey = trackKey === "christmas" ? "birthday" : "christmas";
    const otherState = this.trackState[otherKey];
    const targetState = this.trackState[trackKey];

    if (this.pendingStartTimer) {
      clearTimeout(this.pendingStartTimer);
      this.pendingStartTimer = null;
    }

    if (this.ctx.state !== "running") {
      this.resumeIfNeeded();
    }

    if (targetState.playing && this.currentTrackKey === trackKey) {
      if (otherState?.stopTimer) {
        clearTimeout(otherState.stopTimer);
        otherState.stopTimer = null;
      }
      if (otherState?.source) {
        try {
          otherState.source.stop();
          otherState.source.disconnect();
        } catch {
          // Ignore
        }
        otherState.source = null;
      }
      if (otherState?.gain) {
        const now = this.ctx.currentTime;
        otherState.gain.gain.cancelScheduledValues(now);
        otherState.gain.gain.setValueAtTime(0.0001, now);
      }
      if (otherState) otherState.playing = false;

      if (targetState.gain) {
        const now = this.ctx.currentTime;
        targetState.gain.gain.cancelScheduledValues(now);
        targetState.gain.gain.setTargetAtTime(0.78, now, 0.15);
      }
      return;
    }

    const otherIsActive = Boolean(otherState?.playing || otherState?.source);
    if (!otherIsActive) {
      this._hardStopAllWebAudioTracks();
      this._startTrackImmediate(trackKey, 0.3);
      return;
    }

    // 严格先后顺序：先短淡出旧曲（0.22s）并彻底停止，再启动新曲
    this._stopTrackWithFade(otherKey, 0.22);
    this.pendingStartTimer = setTimeout(() => {
      this.pendingStartTimer = null;
      if (token !== this.switchToken || !this.started || this.desiredTrackKey !== trackKey) return;
      this._hardStopAllWebAudioTracks();
      this._startTrackImmediate(trackKey, 0.3);
    }, 240);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.bgmEl) {
      this.bgmEl.muted = this.muted;
      if (!this.muted && this.started && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
    }
    ["christmas", "birthday"].forEach((key) => {
      const el = this.trackState[key]?.fallbackEl;
      if (el) {
        el.muted = this.muted;
        if (!this.muted && this.started && this.currentTrackKey === key && el.paused) {
          el.play().catch(() => {});
        }
      }
    });
    if (this.masterGain && this.ctx) {
      if (!this.muted && this.ctx.state !== "running") {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _playCelestaNote(freq, peakGain = 0.34, decay = 1.2) {
    if (!this.ctx || !this.sfxGain) return;
    if (this.ctx.state !== "running") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.22, now);
    osc2.connect(g2);
    g2.connect(gain);
    osc1.connect(gain);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    gain.connect(this.sfxGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.05);
    osc2.stop(now + decay + 0.05);
  }

  playSleighBells() {
    if (!this.ctx || this.muted) return;
    [1318.5, 1567.98, 2093.0, 2637.02].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.32, 0.75), i * 85);
    });
  }

  playSparkle() {
    if (!this.ctx || this.muted) return;
    [784, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.3, 0.65), i * 55);
    });
  }

  playBlowOut() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(650, now);
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }

  playFirework() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.6);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.55);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);

    [1046.5, 1318.5, 1568].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.3, 0.9), 80 + i * 70);
    });
  }

  playUnwrap() {
    if (!this.ctx || this.muted) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.36, 1.15), i * 65);
    });
  }

  playShutter() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // 麦克风吹气检测（HTTP 或拒绝授权时静默返回 false）
  async startMicBlowDetector(onBlow, onEnergy) {
    this.stopMicBlowDetector();
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!this.ctx) this.unlock(this.desiredTrackKey);
      const source = this.ctx.createMediaStreamSource(this.micStream);
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let baseline = 18;
      let samples = 0;
      let sustainMs = 0;
      let lastT = performance.now();

      this.micTimer = setInterval(() => {
        if (!this.micStream) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 2; i < 32; i++) sum += data[i];
        const avg = sum / 30;
        samples++;
        if (samples < 15) {
          baseline = baseline * 0.8 + avg * 0.2;
        }
        const level = Math.max(0, (avg - baseline) / 48);
        const clamped = Math.min(1, level);
        if (onEnergy) onEnergy(clamped);

        const now = performance.now();
        const dt = now - lastT;
        lastT = now;

        if (avg > Math.max(46, baseline * 2.15)) {
          sustainMs += dt;
          if (sustainMs >= 200) {
            this.stopMicBlowDetector();
            onBlow();
          }
        } else {
          sustainMs = Math.max(0, sustainMs - dt * 1.4);
        }
      }, 45);
      return true;
    } catch {
      return false;
    }
  }

  stopMicBlowDetector() {
    if (this.micTimer) {
      clearInterval(this.micTimer);
      this.micTimer = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
      if (this.started && !this.muted) {
        this.resumeIfNeeded();
        setTimeout(() => {
          if (this.started && !this.muted) this.resumeIfNeeded();
        }, 220);
      }
    }
  }
}
