// Web Audio 八音盒背景音乐 + 关键节点音效 + 麦克风吹蜡烛感应
export class GiftAudio {
  constructor(bgmUrl = "") {
    this.bgmUrl = bgmUrl;
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.started = false;
    this.bgmTimer = null;
    this.bgmEl = null;
    this.micStream = null;
    this.micTimer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this._startBgm();
    }
    return true;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
    if (this.bgmEl) {
      this.bgmEl.muted = this.muted;
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _startBgm() {
    if (this.bgmUrl) {
      const audio = new Audio(this.bgmUrl);
      audio.loop = true;
      audio.volume = 0.45;
      audio.muted = this.muted;
      audio.play().catch(() => this._startMusicBoxLoop());
      this.bgmEl = audio;
      return;
    }
    this._startMusicBoxLoop();
  }

  _startMusicBoxLoop() {
    // 温暖柔和的八音盒循环旋律（融合冬夜摇篮曲与生日祝福音程，C 大调）
    const notes = [
      // 小节 1: G4 G4 A4 G4 C5 B4
      { f: 392.0, d: 0.42 }, { f: 392.0, d: 0.42 }, { f: 440.0, d: 0.78 },
      { f: 392.0, d: 0.78 }, { f: 523.25, d: 0.78 }, { f: 493.88, d: 1.35 },
      // 柔和分解和弦呼吸
      { f: 329.63, d: 0.48 }, { f: 392.0, d: 0.48 }, { f: 523.25, d: 0.9 },
      // 小节 2: G4 G4 A4 G4 D5 C5
      { f: 392.0, d: 0.42 }, { f: 392.0, d: 0.42 }, { f: 440.0, d: 0.78 },
      { f: 392.0, d: 0.78 }, { f: 587.33, d: 0.78 }, { f: 523.25, d: 1.35 },
      { f: 293.66, d: 0.48 }, { f: 392.0, d: 0.48 }, { f: 493.88, d: 0.95 },
      // 小节 3: G4 G4 G5 E5 C5 B4 A4
      { f: 392.0, d: 0.42 }, { f: 392.0, d: 0.42 }, { f: 783.99, d: 0.78 },
      { f: 659.25, d: 0.78 }, { f: 523.25, d: 0.78 }, { f: 493.88, d: 0.78 }, { f: 440.0, d: 1.25 },
      // 小节 4: F5 F5 E5 C5 D5 C5
      { f: 698.46, d: 0.42 }, { f: 698.46, d: 0.42 }, { f: 659.25, d: 0.78 },
      { f: 523.25, d: 0.78 }, { f: 587.33, d: 0.78 }, { f: 523.25, d: 1.65 }
    ];

    let idx = 0;
    const step = () => {
      if (!this.ctx || !this.started) return;
      const n = notes[idx % notes.length];
      idx++;
      if (!this.muted && this.ctx.state === "running") {
        this._playCelestaNote(n.f, 0.11, 1.55);
        if (idx % 3 === 1) {
          this._playCelestaNote(n.f * 0.5, 0.05, 1.9);
        }
      }
      this.bgmTimer = setTimeout(step, n.d * 1000);
    };
    this.bgmTimer = setTimeout(step, 350);
  }

  _playCelestaNote(freq, peakGain = 0.14, decay = 1.4) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.18, now);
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
      setTimeout(() => this._playCelestaNote(f, 0.09, 0.7), i * 85);
    });
  }

  playSparkle() {
    if (!this.ctx || this.muted) return;
    [784, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.08, 0.6), i * 55);
    });
  }

  playBlowOut() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.45;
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
    gain.gain.linearRampToValueAtTime(0.24, now + 0.06);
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
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    [1046.5, 1318.5, 1568].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.08, 0.9), 80 + i * 70);
    });
  }

  playUnwrap() {
    if (!this.ctx || this.muted) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      setTimeout(() => this._playCelestaNote(f, 0.12, 1.15), i * 65);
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
    gain.gain.setValueAtTime(0.18, now);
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
        // 吹气主要集中在低中频（bin 2 ~ 32）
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
