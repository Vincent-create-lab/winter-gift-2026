// MediaPipe Vision：本地/高速 CDN 智能双源竞速预热 + One-Euro 自适应滤波 + 3D 骨骼夹角手势识别

const host = typeof window !== "undefined" ? window.location.hostname : "";
const isLocalHost =
  !host ||
  host === "localhost" ||
  host === "127.0.0.1" ||
  /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);

const isIOS =
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

const isMobile =
  typeof navigator !== "undefined" &&
  (isIOS || /Mobi|Android/i.test(navigator.userAgent));

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms))
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function dist3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function jointAngleDeg(a, b, c) {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = (a.z || 0) - (b.z || 0);
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = (c.z || 0) - (b.z || 0);
  const mag1 = Math.hypot(bax, bay, baz);
  const mag2 = Math.hypot(bcx, bcy, bcz);
  if (mag1 < 1e-6 || mag2 < 1e-6) return 180;
  const cos = clamp((bax * bcx + bay * bcy + baz * bcz) / (mag1 * mag2), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

class OneEuroFilter {
  constructor(minCutoff = 1.6, beta = 0.05, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  _alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / Math.max(1e-4, dt));
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  filter(x, tMs) {
    const t = tMs / 1000;
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = t;
      return x;
    }
    const dt = Math.max(0.008, Math.min(0.2, t - this.tPrev));
    this.tPrev = t;

    const dx = (x - this.xPrev) / dt;
    const aD = this._alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    this.dxPrev = dxHat;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this._alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    return xHat;
  }
}

const MP_CACHE_NAME = "winter-gift-mp-v1";

async function openMpCache() {
  if (typeof caches === "undefined") return null;
  try {
    return await caches.open(MP_CACHE_NAME);
  } catch {
    return null;
  }
}

async function fetchArrayBufferCached(cacheKey, urls, timeoutMs = 45000, hedgeDelayMs = 900) {
  const cache = await openMpCache();
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit && hit.ok) {
        return new Uint8Array(await hit.arrayBuffer());
      }
    } catch {
      // 忽略缓存读取异常，回退到网络请求
    }
  }

  let data;
  if (urls.length === 1) {
    const resp = await withTimeout(fetch(urls[0]), timeoutMs, urls[0]);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    data = new Uint8Array(await resp.arrayBuffer());
  } else {
    const controllers = urls.map(() => new AbortController());
    const startFetch = async (url, idx) => {
      const resp = await withTimeout(
        fetch(url, { signal: controllers[idx].signal }),
        timeoutMs,
        url
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = new Uint8Array(await resp.arrayBuffer());
      controllers.forEach((ctrl, j) => {
        if (j !== idx) ctrl.abort();
      });
      return buf;
    };

    data = await new Promise((resolve, reject) => {
      let settled = false;
      let failedCount = 0;
      const errors = [];
      const started = new Set();
      let hedgeTimer = null;

      const launch = (idx) => {
        if (settled || started.has(idx)) return;
        started.add(idx);
        startFetch(urls[idx], idx).then(
          (buf) => {
            if (settled) return;
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve(buf);
          },
          (err) => {
            errors[idx] = err;
            failedCount++;
            if (idx === 0 && !settled) {
              if (hedgeTimer) {
                clearTimeout(hedgeTimer);
                hedgeTimer = null;
              }
              for (let j = 1; j < urls.length; j++) launch(j);
            }
            if (!settled && failedCount === urls.length) {
              settled = true;
              reject(new AggregateError(errors, "All MediaPipe sources failed"));
            }
          }
        );
      };

      launch(0);
      hedgeTimer = setTimeout(() => {
        hedgeTimer = null;
        for (let j = 1; j < urls.length; j++) launch(j);
      }, hedgeDelayMs);
    });
  }

  if (cache && data?.byteLength) {
    try {
      cache
        .put(
          cacheKey,
          new Response(data.slice(0), {
            headers: { "Content-Type": "application/octet-stream" }
          })
        )
        .catch(() => {});
    } catch {
      // 忽略配额或隐私模式缓存写入异常
    }
  }

  return data;
}

export class MediaVision {
  constructor(videoEl) {
    this.video = videoEl;
    this.stream = null;
    this.micPermissionGranted = false;
    this.facingMode = "user";
    this.mpModule = null;
    this.mpPromise = null;
    this.vision = null;
    this.visionPromise = null;
    this.handLandmarker = null;
    this.handPromise = null;
    this.faceLandmarker = null;
    this.facePromise = null;
    this.modelBuffers = { hand: null, face: null };
    this.modelPromises = { hand: null, face: null };
    this._warmupCanvas = null;

    this.lastVideoTime = -1;
    this.lastMpTimestamp = 0;
    this.lastHandTick = 0;
    this.lastFaceTick = 0;

    // One-Euro 平滑滤波器
    this.palmFilterX = new OneEuroFilter(1.7, 0.06);
    this.palmFilterY = new OneEuroFilter(1.7, 0.06);
    this.prevFilteredPalm = null;

    this.neckFilters = {
      neckX: new OneEuroFilter(1.8, 0.05),
      neckY: new OneEuroFilter(1.8, 0.05),
      faceWidth: new OneEuroFilter(1.5, 0.03),
      faceHeight: new OneEuroFilter(1.5, 0.03),
      roll: new OneEuroFilter(2.0, 0.04),
      yaw: new OneEuroFilter(2.0, 0.04),
      pitch: new OneEuroFilter(1.8, 0.03)
    };

    // 挥手往返折返检测状态（与单向旋转彻底解耦）
    this.waveStrokeDir = 0;
    this.waveAnchorX = null;
    this.waveReversals = [];
    this.lastWaveTime = 0;
    this.waveMissFrames = 0;
    this.lastWaveStrokeAt = 0;

    // 静态手势 0.24s 蓄力确认状态（FIST / OK）
    this.holdCandidate = "NONE";
    this.holdStartAt = 0;
    this.holdMissFrames = 0;
    this.holdFired = false;

    this.cachedHandResult = {
      handCount: 0,
      gesture: "NONE",
      confirmedGesture: "NONE",
      candidateGesture: "NONE",
      holdProgress: 0,
      primaryPalm: null,
      screenPoint: null,
      palmDelta: { x: 0, y: 0 },
      twoHandsDistance: null,
      landmarks2D: null
    };
    this.cachedFaceResult = { detected: false };
  }

  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  async initCamera(retried = false, requestAudio = false) {
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, reason: "unsupported" };
    }
    try {
      this.stopCamera();
      this.video.setAttribute("playsinline", "");
      this.video.setAttribute("webkit-playsinline", "");
      this.video.muted = true;

      const videoConstraints = {
        facingMode: this.facingMode,
        width: { ideal: isMobile ? 480 : 1280 },
        height: { ideal: isMobile ? 360 : 720 },
        frameRate: { ideal: 30 }
      };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: Boolean(requestAudio)
        });
        if (requestAudio) {
          this.micPermissionGranted = true;
          stream.getAudioTracks().forEach((t) => {
            t.stop();
            stream.removeTrack(t);
          });
        }
      } catch (err) {
        if (requestAudio) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false
          });
        } else {
          throw err;
        }
      }

      this.stream = stream;
      this.video.srcObject = this.stream;
      await this.video.play().catch(() => {});

      const track = this.stream.getVideoTracks()[0];
      const caps = track?.getCapabilities ? track.getCapabilities() : null;
      if (!retried && caps?.facingMode?.length && !caps.facingMode.includes(this.facingMode)) {
        this.facingMode = this.facingMode === "user" ? "environment" : "user";
        return await this.initCamera(true, false);
      }
      return { ok: true };
    } catch (err) {
      const permissionDenied = err?.name === "NotAllowedError" || err?.name === "SecurityError";
      if (!retried && !permissionDenied) {
        this.facingMode = this.facingMode === "user" ? "environment" : "user";
        return await this.initCamera(true, false);
      }
      return { ok: false, reason: permissionDenied ? "denied" : err?.name || "unavailable" };
    }
  }

  async switchCamera() {
    this.facingMode = this.facingMode === "user" ? "environment" : "user";
    return await this.initCamera(false);
  }

  async _loadMediaPipeModule() {
    if (this.mpModule) return this.mpModule;
    if (this.mpPromise) return this.mpPromise;

    this.mpPromise = (async () => {
      if (!isLocalHost) {
        try {
          this.mpModule = await Promise.any([
            withTimeout(import("../vendor/mediapipe/vision_bundle.mjs"), 25000, "local mp"),
            withTimeout(
              import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/vision_bundle.mjs"),
              18000,
              "cdn mp"
            )
          ]);
          return this.mpModule;
        } catch {
          // 回退到显式本地导入
        }
      }
      this.mpModule = await withTimeout(
        import("../vendor/mediapipe/vision_bundle.mjs"),
        30000,
        "MediaPipe local bundle"
      );
      return this.mpModule;
    })();

    return this.mpPromise;
  }

  async _ensureVision() {
    if (this.vision) return this.vision;
    if (this.visionPromise) return this.visionPromise;

    this.visionPromise = (async () => {
      const { FilesetResolver } = await this._loadMediaPipeModule();
      const baseVision = await FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm");

      // 真正预取并持久化缓存 WASM 二进制与加载器（线上支持本地/CDN 延迟对冲竞速）
      try {
        const isSimd = baseVision.wasmBinaryPath.includes("wasm_internal");
        const variant = isSimd ? "wasm_internal" : "wasm_nosimd_internal";
        const loaderFile = `vision_${variant}.js`;
        const wasmFile = `vision_${variant}.wasm`;

        const localBase = "./vendor/mediapipe/wasm";
        const cdnBase = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm";
        const loaderUrls = isLocalHost
          ? [`${localBase}/${loaderFile}`]
          : [`${localBase}/${loaderFile}`, `${cdnBase}/${loaderFile}`];
        const wasmUrls = isLocalHost
          ? [`${localBase}/${wasmFile}`]
          : [`${localBase}/${wasmFile}`, `${cdnBase}/${wasmFile}`];

        const [loaderBytes, wasmBytes] = await Promise.all([
          fetchArrayBufferCached(`mp-wasm/${loaderFile}`, loaderUrls, 30000, 800),
          fetchArrayBufferCached(`mp-wasm/${wasmFile}`, wasmUrls, 45000, 800)
        ]);

        const wasmLoaderPath = URL.createObjectURL(
          new Blob([loaderBytes], { type: "text/javascript" })
        );
        const wasmBinaryPath = URL.createObjectURL(
          new Blob([wasmBytes], { type: "application/wasm" })
        );
        this.vision = { wasmLoaderPath, wasmBinaryPath };
        return this.vision;
      } catch {
        this.vision = baseVision;
        return this.vision;
      }
    })();

    return this.visionPromise;
  }

  async _prefetchModelBuffer(kind, modelFile) {
    if (this.modelBuffers[kind]) return this.modelBuffers[kind];
    if (this.modelPromises[kind]) return this.modelPromises[kind];

    const cdnUrl =
      kind === "hand"
        ? "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
        : "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
    const localUrl = `./vendor/mediapipe/models/${modelFile}`;
    const urls = isLocalHost ? [localUrl] : [localUrl, cdnUrl];

    this.modelPromises[kind] = fetchArrayBufferCached(`mp-model/${modelFile}`, urls, 45000, 900)
      .then((buf) => {
        this.modelBuffers[kind] = buf;
        return buf;
      })
      .catch(() => {
        this.modelPromises[kind] = null;
        return null;
      });

    return this.modelPromises[kind];
  }

  // 在开启页 / 雪橇幕后台静默预热整个手势实例（含 WASM 编译与着色器预热），不申请摄像头权限
  warmupHandLandmarker() {
    return this.initHandLandmarker().catch(() => false);
  }

  preloadHandAssets() {
    this.warmupHandLandmarker();
  }

  _warmupInference(landmarker) {
    if (!landmarker || typeof document === "undefined") return;
    try {
      if (!this._warmupCanvas) {
        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, 64, 64);
        }
        this._warmupCanvas = c;
      }
      landmarker.detectForVideo(this._warmupCanvas, this._nextMpTimestamp(1));
    } catch {
      // 忽略预热帧异常，不影响正常摄像头推理
    }
  }

  async _createLandmarkerWithFallback(LandmarkerClass, optionsBase, kind, modelFile) {
    const [vision, cachedBuf] = await Promise.all([
      this._ensureVision(),
      this._prefetchModelBuffer(kind, modelFile)
    ]);
    const delegates = isIOS ? ["CPU"] : ["GPU", "CPU"];

    if (cachedBuf) {
      for (let i = 0; i < delegates.length; i++) {
        const delegate = delegates[i];
        try {
          const timeoutMs = delegate === "GPU" ? 6000 : 45000;
          const assetBuf = i < delegates.length - 1 ? cachedBuf.slice(0) : cachedBuf;
          const instance = await withTimeout(
            LandmarkerClass.createFromOptions(vision, {
              ...optionsBase,
              baseOptions: {
                modelAssetBuffer: assetBuf,
                delegate
              }
            }),
            timeoutMs,
            `${modelFile} buffer (${delegate})`
          );
          this.modelBuffers[kind] = null;
          this._warmupInference(instance);
          return instance;
        } catch {
          // 尝试下一个 delegate
        }
      }
    }

    const fallbackPath = `./vendor/mediapipe/models/${modelFile}`;
    for (const delegate of delegates) {
      try {
        const timeoutMs = delegate === "GPU" ? 6000 : 45000;
        const instance = await withTimeout(
          LandmarkerClass.createFromOptions(vision, {
            ...optionsBase,
            baseOptions: {
              modelAssetPath: fallbackPath,
              delegate
            }
          }),
          timeoutMs,
          `${modelFile} path (${delegate})`
        );
        this.modelBuffers[kind] = null;
        this._warmupInference(instance);
        return instance;
      } catch {
        // 尝试下一个 delegate
      }
    }
    return null;
  }

  async initHandLandmarker() {
    if (this.handLandmarker) return true;
    if (this.handPromise) return this.handPromise;

    // 立即并行启动模型下载与 JS/WASM 加载，避免串行瀑布
    this._prefetchModelBuffer("hand", "hand_landmarker.task").catch(() => {});
    this.handPromise = (async () => {
      try {
        const { HandLandmarker } = await this._loadMediaPipeModule();
        this.handLandmarker = await this._createLandmarkerWithFallback(
          HandLandmarker,
          { runningMode: "VIDEO", numHands: 2 },
          "hand",
          "hand_landmarker.task"
        );
        if (!this.handLandmarker) {
          this.handPromise = null;
          return false;
        }
        return true;
      } catch {
        this.handPromise = null;
        return false;
      }
    })();

    return this.handPromise;
  }

  async initFaceLandmarker() {
    if (this.faceLandmarker) return true;
    if (this.facePromise) return this.facePromise;

    this._prefetchModelBuffer("face", "face_landmarker.task").catch(() => {});
    this.facePromise = (async () => {
      try {
        const { FaceLandmarker } = await this._loadMediaPipeModule();
        this.faceLandmarker = await this._createLandmarkerWithFallback(
          FaceLandmarker,
          { runningMode: "VIDEO", numFaces: 1 },
          "face",
          "face_landmarker.task"
        );
        if (!this.faceLandmarker) {
          this.facePromise = null;
          return false;
        }
        return true;
      } catch {
        this.facePromise = null;
        return false;
      }
    })();

    return this.facePromise;
  }

  isVideoReady() {
    return Boolean(this.stream && this.video && this.video.readyState >= 2 && this.video.videoWidth > 0);
  }

  _nextMpTimestamp(now) {
    const ts = Math.max(Math.floor(now), this.lastMpTimestamp + 1);
    this.lastMpTimestamp = ts;
    return ts;
  }

  _resetHandMotion() {
    this.palmFilterX.reset();
    this.palmFilterY.reset();
    this.prevFilteredPalm = null;
    this.waveStrokeDir = 0;
    this.waveAnchorX = null;
    this.waveReversals = [];
    this.waveMissFrames = 0;
    this.lastWaveStrokeAt = 0;
    this.holdCandidate = "NONE";
    this.holdStartAt = 0;
    this.holdMissFrames = 0;
    this.holdFired = false;
  }

  detectHands(now) {
    if (!this.handLandmarker || !this.isVideoReady()) {
      return {
        handCount: 0,
        gesture: "NONE",
        confirmedGesture: "NONE",
        candidateGesture: "NONE",
        holdProgress: 0,
        primaryPalm: null,
        screenPoint: null,
        palmDelta: { x: 0, y: 0 },
        twoHandsDistance: null,
        landmarks2D: null
      };
    }
    if (isIOS && now - this.lastHandTick < 30) {
      return { ...this.cachedHandResult, palmDelta: { x: 0, y: 0 }, confirmedGesture: "NONE" };
    }
    this.lastHandTick = now;

    const ts = this._nextMpTimestamp(now);
    const res = this.handLandmarker.detectForVideo(this.video, ts);
    const hands = res?.landmarks || [];
    if (!hands.length) {
      this._resetHandMotion();
      this.cachedHandResult = {
        handCount: 0,
        gesture: "NONE",
        confirmedGesture: "NONE",
        candidateGesture: "NONE",
        holdProgress: 0,
        primaryPalm: null,
        screenPoint: null,
        palmDelta: { x: 0, y: 0 },
        twoHandsDistance: null,
        landmarks2D: null
      };
      return this.cachedHandResult;
    }

    const lm = hands[0];
    const isMirrored = this.facingMode === "user";
    const palmScale = Math.max(0.05, dist3D(lm[0], lm[9]));

    // 1. One-Euro 平滑手掌中心坐标
    const rawNormX = isMirrored ? 1 - lm[9].x : lm[9].x;
    const rawNormY = lm[9].y;
    const smoothNormX = clamp(this.palmFilterX.filter(rawNormX, now), 0, 1);
    const smoothNormY = clamp(this.palmFilterY.filter(rawNormY, now), 0, 1);

    const palmX = (smoothNormX - 0.5) * 2;
    const palmY = (smoothNormY - 0.5) * 2;
    const primaryPalm = { x: palmX, y: palmY };
    const screenPoint = { x: smoothNormX, y: smoothNormY };

    let palmDeltaX = 0;
    let palmDeltaY = 0;
    if (this.prevFilteredPalm) {
      palmDeltaX = palmX - this.prevFilteredPalm.x;
      palmDeltaY = palmY - this.prevFilteredPalm.y;
      if (Math.abs(palmDeltaX) < 0.0025) palmDeltaX = 0;
      if (Math.abs(palmDeltaY) < 0.0025) palmDeltaY = 0;
    }
    this.prevFilteredPalm = primaryPalm;

    // 2. 3D 骨骼向量夹角 + 手掌尺度归一化判定各指伸展/弯曲
    const fingerState = (mcp, pip, dip, tip) => {
      const a1 = jointAngleDeg(lm[mcp], lm[pip], lm[dip]);
      const a2 = jointAngleDeg(lm[pip], lm[dip], lm[tip]);
      const tipDist = dist3D(lm[0], lm[tip]);
      const pipDist = dist3D(lm[0], lm[pip]);
      const mcpDist = dist3D(lm[0], lm[mcp]);
      const extended = a1 > 125 && a2 > 120 && tipDist > pipDist * 1.01;
      const curled = a1 < 125 || tipDist < mcpDist * 1.18;
      return { extended, curled };
    };

    const idxF = fingerState(5, 6, 7, 8);
    const midF = fingerState(9, 10, 11, 12);
    const rngF = fingerState(13, 14, 15, 16);
    const pnkF = fingerState(17, 18, 19, 20);

    const extendedCount = [idxF.extended, midF.extended, rngF.extended, pnkF.extended].filter(Boolean).length;
    const curledCount = [idxF.curled, midF.curled, rngF.curled, pnkF.curled].filter(Boolean).length;

    const pinchRatio = dist3D(lm[4], lm[8]) / palmScale;
    const thumbToMiddleRatio = dist3D(lm[4], lm[12]) / palmScale;
    const isOk =
      pinchRatio < 0.36 &&
      thumbToMiddleRatio > 0.44 &&
      midF.extended &&
      rngF.extended &&
      pnkF.extended;

    const isFist = !isOk && curledCount >= 3 && !idxF.extended && !midF.extended;
    const isOpenPalm =
      !isOk && !isFist && (extendedCount >= 3 || (extendedCount >= 2 && curledCount === 0));

    // 3. 往返挥手判定（使用未平滑 rawPalmX，避免 One-Euro 抹平快速挥手幅度；兼容 iPad 低帧率与单次大幅快挥）
    const rawPalmX = (rawNormX - 0.5) * 2;
    let triggeredWave = false;
    if (isOpenPalm) {
      this.waveMissFrames = 0;
      if (this.waveAnchorX === null) {
        this.waveAnchorX = rawPalmX;
      } else {
        const diff = rawPalmX - this.waveAnchorX;
        const threshold = 0.065;
        if (Math.abs(diff) >= threshold) {
          const dir = diff > 0 ? 1 : -1;
          if (this.waveStrokeDir !== 0 && dir !== this.waveStrokeDir) {
            this.waveReversals.push(now);
            if (Math.abs(diff) >= 0.15 && now - this.lastWaveStrokeAt <= 500) {
              this.waveReversals.push(now);
            }
          }
          this.waveStrokeDir = dir;
          this.waveAnchorX = rawPalmX;
          this.lastWaveStrokeAt = now;
        }
      }
      this.waveReversals = this.waveReversals.filter((t) => now - t <= 1200);
      if (this.waveReversals.length >= 2 && now - this.lastWaveTime > 700) {
        triggeredWave = true;
        this.lastWaveTime = now;
        this.waveReversals = [];
        this.waveStrokeDir = 0;
      }
    } else {
      this.waveMissFrames++;
      if (this.waveMissFrames >= 4) {
        this.waveAnchorX = null;
        this.waveStrokeDir = 0;
        this.waveReversals = [];
        this.lastWaveStrokeAt = 0;
      }
    }

    // 4. 静态姿态（FIST / OK）0.24s 蓄力稳定确认防误触（3 帧容错适应 iPad CPU 帧率）
    const rawStatic = isOk ? "OK" : isFist ? "FIST" : "NONE";
    let confirmedGesture = "NONE";
    let candidateGesture = "NONE";
    let holdProgress = 0;

    if (rawStatic !== "NONE") {
      this.holdMissFrames = 0;
      if (this.holdCandidate !== rawStatic) {
        this.holdCandidate = rawStatic;
        this.holdStartAt = now;
        this.holdFired = false;
      }
      const heldMs = now - this.holdStartAt;
      holdProgress = clamp(heldMs / 240, 0, 1);
      candidateGesture = this.holdCandidate;
      if (holdProgress >= 1 && !this.holdFired) {
        confirmedGesture = this.holdCandidate;
        this.holdFired = true;
      }
    } else if (this.holdCandidate !== "NONE" && this.holdMissFrames < 3) {
      this.holdMissFrames++;
      candidateGesture = this.holdCandidate;
      holdProgress = clamp((now - this.holdStartAt) / 240, 0, 1);
    } else {
      this.holdCandidate = "NONE";
      this.holdStartAt = 0;
      this.holdMissFrames = 0;
      this.holdFired = false;
    }

    let gesture = "NONE";
    if (isOk) gesture = "OK";
    else if (isFist) gesture = "FIST";
    else if (triggeredWave) gesture = "WAVE";
    else if (isOpenPalm) gesture = "PALM";

    let twoHandsDistance = null;
    if (hands.length >= 2) {
      const p0 = hands[0][9];
      const p1 = hands[1][9];
      twoHandsDistance = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    }

    const landmarks2D = lm.map((pt) => ({
      x: isMirrored ? 1 - pt.x : pt.x,
      y: pt.y
    }));

    this.cachedHandResult = {
      handCount: hands.length,
      gesture,
      confirmedGesture,
      candidateGesture,
      holdProgress,
      primaryPalm,
      screenPoint,
      palmDelta: { x: palmDeltaX, y: palmDeltaY },
      twoHandsDistance,
      landmarks2D
    };
    return this.cachedHandResult;
  }

  detectFaceNeck(now) {
    if (!this.faceLandmarker || !this.isVideoReady()) {
      return { detected: false };
    }
    if (isIOS && now - this.lastFaceTick < 30) {
      return this.cachedFaceResult;
    }
    this.lastFaceTick = now;

    const ts = this._nextMpTimestamp(now);
    const res = this.faceLandmarker.detectForVideo(this.video, ts);
    const face = res?.faceLandmarks?.[0];
    if (!face) {
      this.cachedFaceResult = { detected: false };
      return this.cachedFaceResult;
    }

    const chin = face[152];
    const forehead = face[10];
    const leftCheek = face[234];
    const rightCheek = face[454];
    const nose = face[1];

    const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
    const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);

    const isMirrored = this.facingMode === "user";
    const rawNeckX = isMirrored ? 1 - chin.x : chin.x;
    const rawNeckY = chin.y + faceHeight * 0.28;
    const rawRoll =
      Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (isMirrored ? -1 : 1);

    const cheekMidX = (leftCheek.x + rightCheek.x) * 0.5;
    const cheekMidY = (leftCheek.y + rightCheek.y) * 0.5;
    const rawYaw =
      clamp(((nose.x - cheekMidX) / Math.max(0.05, faceWidth)) * 2.1, -0.65, 0.65) *
      (isMirrored ? -1 : 1);
    const rawPitch = clamp(
      ((nose.y - cheekMidY) / Math.max(0.05, faceHeight)) * 1.6 - 0.08,
      -0.45,
      0.45
    );

    this.cachedFaceResult = {
      detected: true,
      neckX: this.neckFilters.neckX.filter(rawNeckX, now),
      neckY: this.neckFilters.neckY.filter(rawNeckY, now),
      faceWidth: this.neckFilters.faceWidth.filter(faceWidth, now),
      faceHeight: this.neckFilters.faceHeight.filter(faceHeight, now),
      roll: this.neckFilters.roll.filter(rawRoll, now),
      yaw: this.neckFilters.yaw.filter(rawYaw, now),
      pitch: this.neckFilters.pitch.filter(rawPitch, now)
    };
    return this.cachedFaceResult;
  }
}
