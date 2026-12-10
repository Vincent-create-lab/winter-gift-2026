// Web Audio + 原生 <audio> PCM WAV 八音盒循环（确保 iPad/iPhone Safari 轻触即响）+ 吹蜡烛麦克风感应

function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function createMusicBoxWavUrl() {
  const sampleRate = 11025;
  // ~18 秒无缝循环的温暖八音盒旋律（11025Hz 快速合成，移动端仅需 <20ms）
  const notes = [
    { f: 392.0, bass: 196.0, d: 0.44 },
    { f: 392.0, bass: 0, d: 0.44 },
    { f: 440.0, bass: 261.63, d: 0.78 },
    { f: 392.0, bass: 329.63, d: 0.78 },
    { f: 523.25, bass: 261.63, d: 0.78 },
    { f: 493.88, bass: 246.94, d: 1.32 },

    { f: 329.63, bass: 196.0, d: 0.46 },
    { f: 392.0, bass: 0, d: 0.46 },
    { f: 523.25, bass: 261.63, d: 0.88 },

    { f: 392.0, bass: 196.0, d: 0.44 },
    { f: 392.0, bass: 0, d: 0.44 },
    { f: 440.0, bass: 293.66, d: 0.78 },
    { f: 392.0, bass: 246.94, d: 0.78 },
    { f: 587.33, bass: 293.66, d: 0.78 },
    { f: 523.25, bass: 261.63, d: 1.32 },

    { f: 293.66, bass: 196.0, d: 0.46 },
    { f: 392.0, bass: 0, d: 0.46 },
    { f: 493.88, bass: 246.94, d: 0.88 },

    { f: 392.0, bass: 261.63, d: 0.44 },
    { f: 392.0, bass: 0, d: 0.44 },
    { f: 783.99, bass: 329.63, d: 0.78 },
    { f: 659.25, bass: 261.63, d: 0.78 },
    { f: 523.25, bass: 174.61, d: 0.78 },
    { f: 493.88, bass: 220.0, d: 0.78 },
    { f: 440.0, bass: 174.61, d: 1.18 },

    { f: 698.46, bass: 174.61, d: 0.44 },
    { f: 698.46, bass: 0, d: 0.44 },
    { f: 659.25, bass: 261.63, d: 0.78 },
    { f: 523.25, bass: 196.0, d: 0.78 },
    { f: 587.33, bass: 246.94, d: 0.78 },
    { f: 523.25, bass: 261.63, d: 1.54 }
  ];

  const totalSec = notes.reduce((acc, n) => acc + n.d, 0);
  const totalSamples = Math.floor(totalSec * sampleRate);
  const mix = new Float32Array(totalSamples);

  const addCelestaVoice = (startSec, freq, amp, decaySec) => {
    const startIdx = Math.floor(startSec * sampleRate);
    const len = Math.floor(decaySec * sampleRate);
    const w1 = 2 * Math.PI * freq;
    const w2 = 2 * Math.PI * freq * 2;
    const damp = 3.2 / decaySec;

    for (let i = 0; i < len; i++) {
      const idx = startIdx + i;
      if (idx >= totalSamples) break;
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.012) * Math.exp(-t * damp);
      const wave = Math.sin(w1 * t) * 0.78 + Math.sin(w2 * t) * 0.22 * Math.exp(-t * 2.8);
      mix[idx] += wave * amp * env;
    }
  };

  let cursorSec = 0;
  for (const n of notes) {
    addCelestaVoice(cursorSec, n.f, 0.4, Math.min(1.05, n.d + 0.45));
    if (n.bass > 0) {
      addCelestaVoice(cursorSec, n.bass, 0.16, Math.min(1.2, n.d + 0.55));
    }
    cursorSec += n.d;
  }

  // 头尾平滑淡入淡出，避免循环接缝咔哒声
  const edgeSamples = Math.floor(0.03 * sampleRate);
  for (let i = 0; i < edgeSamples; i++) {
    const k = i / edgeSamples;
    mix[i] *= k;
    mix[totalSamples - 1 - i] *= k;
  }

  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const sample = Math.max(-0.96, Math.min(0.96, mix[i]));
    view.setInt16(offset, Math.round(sample * 32767), true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

export class GiftAudio {
  constructor(bgmUrl = "") {
    this.bgmUrl = bgmUrl;
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.started = false;
    this.micStream = null;
    this.micTimer = null;

    this.fallbackWavUrl = null;
    this.bgmReady = false;
    this.bgmEl = new Audio();
    this.bgmEl.loop = true;
    this.bgmEl.preload = "auto";
    this.bgmEl.volume = 0.72;
    this.bgmEl.setAttribute("playsinline", "");
    this.bgmEl.setAttribute("webkit-playsinline", "");

    // 首屏渲染后再后台预生成八音盒 WAV，避免阻塞页面启动
    setTimeout(() => this.ensureBgmReady(), 80);
  }

  ensureBgmReady() {
    if (this.bgmReady) return;
    this.bgmReady = true;
    this.fallbackWavUrl = createMusicBoxWavUrl();

    if (this.bgmUrl) {
      this.bgmEl.src = this.bgmUrl;
      this.bgmEl.addEventListener(
        "error",
        () => {
          if (this.bgmEl.src !== this.fallbackWavUrl) {
            this.bgmEl.src = this.fallbackWavUrl;
            if (this.started && !this.muted) {
              this.bgmEl.play().catch(() => {});
            }
          }
        },
        { once: true }
      );
    } else {
      this.bgmEl.src = this.fallbackWavUrl;
    }
  }

  unlock() {
    this.started = true;
    this.ensureBgmReady();

    // 1) 同步播放原生 <audio> 八音盒（iOS Safari 静音键之外最稳妥的通道）
    try {
      this.bgmEl.muted = this.muted;
      const playPromise = this.bgmEl.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {});
      }
    } catch {
      // Ignore
    }

    // 2) 同步解锁 Web Audio 上下文用于实时音效
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return true;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.92;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      // 播放 1 帧无声缓冲完成 iOS Web Audio 解锁
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore
    }

    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.bgmEl) {
      this.bgmEl.muted = this.muted;
      if (!this.muted && this.started && this.bgmEl.paused) {
        this.bgmEl.play().catch(() => {});
      }
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _playCelestaNote(freq, peakGain = 0.34, decay = 1.2) {
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === "suspended") {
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

    gain.connect(this.masterGain);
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
    gain.connect(this.masterGain);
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
    gain.connect(this.masterGain);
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
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // 麦克风吹气检测（HTTP 或拒绝授权时静默返回 false）
  async startMicBlowDetector(onBlow, onEnergy) {
    this.stopMicBlowDetector();
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!this.ctx) this.unlock();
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
    }
  }
}
