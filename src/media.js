// 懒加载 MediaPipe Vision，按域名自动选择高速 CDN（GitHub Pages）或本地离线包（localhost / 自建服务器）

const isGithubPages =
  typeof window !== "undefined" && window.location.hostname.endsWith(".github.io");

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

function isFingerCurled(lm, tipIdx, pipIdx, mcpIdx) {
  const tip = lm[tipIdx];
  const pip = lm[pipIdx];
  const mcp = lm[mcpIdx];
  const wrist = lm[0];
  const tipToWrist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y, tip.z - wrist.z);
  const mcpToWrist = Math.hypot(mcp.x - wrist.x, mcp.y - wrist.y, mcp.z - wrist.z);
  const tipBelowPip = tip.y > pip.y + 0.02;
  return tipToWrist < mcpToWrist * 0.85 || tipBelowPip;
}

export class MediaVision {
  constructor(videoEl) {
    this.video = videoEl;
    this.stream = null;
    this.facingMode = "user"; // iPad / 手机优先前置摄像头
    this.mpModule = null;
    this.vision = null;
    this.handLandmarker = null;
    this.faceLandmarker = null;
    this.lastVideoTime = -1;
    this.prevPalm = null;
    this.waveAccumulator = 0;
    this.lastWaveTime = 0;
    this.smoothedNeck = null;

    this.lastHandTick = 0;
    this.lastFaceTick = 0;
    this.cachedHandResult = {
      handCount: 0,
      gesture: "NONE",
      primaryPalm: null,
      twoHandsDistance: null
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

  async initCamera(retried = false) {
    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, reason: "unsupported" };
    }
    try {
      this.stopCamera();
      this.video.setAttribute("playsinline", "");
      this.video.setAttribute("webkit-playsinline", "");
      this.video.muted = true;

      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: this.facingMode,
          width: { ideal: isMobile ? 640 : 1280 },
          height: { ideal: isMobile ? 480 : 720 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });
      this.video.srcObject = this.stream;
      await this.video.play().catch(() => {});

      const track = this.stream.getVideoTracks()[0];
      const caps = track?.getCapabilities ? track.getCapabilities() : null;
      if (!retried && caps?.facingMode?.length && !caps.facingMode.includes(this.facingMode)) {
        this.facingMode = this.facingMode === "user" ? "environment" : "user";
        return await this.initCamera(true);
      }
      return { ok: true };
    } catch (err) {
      if (!retried) {
        this.facingMode = this.facingMode === "user" ? "environment" : "user";
        return await this.initCamera(true);
      }
      return { ok: false, reason: err?.name || "denied" };
    }
  }

  async switchCamera() {
    this.facingMode = this.facingMode === "user" ? "environment" : "user";
    return await this.initCamera(false);
  }

  async _loadMediaPipeModule() {
    if (this.mpModule) return this.mpModule;
    if (isGithubPages) {
      try {
        this.mpModule = await withTimeout(
          import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/vision_bundle.mjs"),
          18000,
          "MediaPipe CDN bundle"
        );
        return this.mpModule;
      } catch {
        // 回退到仓库本地 vendor 包
      }
    }
    this.mpModule = await withTimeout(
      import("../vendor/mediapipe/vision_bundle.mjs"),
      30000,
      "MediaPipe local bundle"
    );
    return this.mpModule;
  }

  async _ensureVision() {
    if (this.vision) return this.vision;
    const { FilesetResolver } = await this._loadMediaPipeModule();
    if (isGithubPages) {
      try {
        this.vision = await withTimeout(
          FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
          ),
          60000,
          "MediaPipe CDN WASM"
        );
        return this.vision;
      } catch {
        // 回退到本地 wasm
      }
    }
    this.vision = await withTimeout(
      FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm"),
      60000,
      "MediaPipe local WASM"
    );
    return this.vision;
  }

  async _createLandmarkerWithFallback(LandmarkerClass, optionsBase, modelFile) {
    const vision = await this._ensureVision();
    const candidates = isGithubPages
      ? [
          `https://cdn.jsdelivr.net/gh/Vincent-create-lab/winter-gift-2026@main/vendor/mediapipe/models/${modelFile}`,
          `./vendor/mediapipe/models/${modelFile}`
        ]
      : [`./vendor/mediapipe/models/${modelFile}`];

    const delegates = isIOS ? ["CPU"] : ["GPU", "CPU"];

    for (const modelAssetPath of candidates) {
      for (const delegate of delegates) {
        try {
          const timeoutMs = delegate === "GPU" ? 8000 : 60000;
          return await withTimeout(
            LandmarkerClass.createFromOptions(vision, {
              ...optionsBase,
              baseOptions: {
                modelAssetPath,
                delegate
              }
            }),
            timeoutMs,
            `${modelFile} (${delegate})`
          );
        } catch {
          // 尝试下一个 delegate 或模型路径
        }
      }
    }
    return null;
  }

  async initHandLandmarker() {
    if (this.handLandmarker) return true;
    try {
      const { HandLandmarker } = await this._loadMediaPipeModule();
      this.handLandmarker = await this._createLandmarkerWithFallback(
        HandLandmarker,
        { runningMode: "VIDEO", numHands: 2 },
        "hand_landmarker.task"
      );
      return Boolean(this.handLandmarker);
    } catch {
      return false;
    }
  }

  async initFaceLandmarker() {
    if (this.faceLandmarker) return true;
    try {
      const { FaceLandmarker } = await this._loadMediaPipeModule();
      this.faceLandmarker = await this._createLandmarkerWithFallback(
        FaceLandmarker,
        { runningMode: "VIDEO", numFaces: 1 },
        "face_landmarker.task"
      );
      return Boolean(this.faceLandmarker);
    } catch {
      return false;
    }
  }

  isVideoReady() {
    return Boolean(this.stream && this.video && this.video.readyState >= 2 && this.video.videoWidth > 0);
  }

  detectHands(now) {
    if (!this.handLandmarker || !this.isVideoReady()) {
      return { handCount: 0, gesture: "NONE", primaryPalm: null, twoHandsDistance: null };
    }
    if (isIOS && now - this.lastHandTick < 55) {
      return this.cachedHandResult;
    }
    this.lastHandTick = now;

    const res = this.handLandmarker.detectForVideo(this.video, now);
    const hands = res?.landmarks || [];
    if (!hands.length) {
      this.prevPalm = null;
      this.waveAccumulator *= 0.85;
      this.cachedHandResult = {
        handCount: 0,
        gesture: "NONE",
        primaryPalm: null,
        twoHandsDistance: null
      };
      return this.cachedHandResult;
    }

    const lm = hands[0];
    const isMirrored = this.facingMode === "user";
    const palmX = ((isMirrored ? 1 - lm[9].x : lm[9].x) - 0.5) * 2;
    const palmY = (lm[9].y - 0.5) * 2;
    const primaryPalm = { x: palmX, y: palmY };

    const indexCurled = isFingerCurled(lm, 8, 6, 5);
    const middleCurled = isFingerCurled(lm, 12, 10, 9);
    const ringCurled = isFingerCurled(lm, 16, 14, 13);
    const pinkyCurled = isFingerCurled(lm, 20, 18, 17);
    const curledCount = [indexCurled, middleCurled, ringCurled, pinkyCurled].filter(Boolean).length;

    const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y, lm[4].z - lm[8].z);
    const isOk = pinchDist < 0.08 && !middleCurled && !ringCurled && !pinkyCurled;

    let movement = 0;
    if (this.prevPalm) {
      movement = Math.hypot(palmX - this.prevPalm.x, palmY - this.prevPalm.y);
    }
    this.prevPalm = primaryPalm;

    if (curledCount <= 1 && !isOk) {
      this.waveAccumulator = this.waveAccumulator * 0.75 + movement;
    } else {
      this.waveAccumulator *= 0.6;
    }

    let gesture = "NONE";
    if (isOk) {
      gesture = "OK";
    } else if (curledCount >= 3) {
      gesture = "FIST";
    } else if (this.waveAccumulator > 0.17 && now - this.lastWaveTime > 800) {
      this.lastWaveTime = now;
      this.waveAccumulator = 0;
      gesture = "WAVE";
    } else if (curledCount <= 1) {
      gesture = "PALM";
    }

    let twoHandsDistance = null;
    if (hands.length >= 2) {
      const p0 = hands[0][9];
      const p1 = hands[1][9];
      twoHandsDistance = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    }

    this.cachedHandResult = {
      handCount: hands.length,
      gesture,
      primaryPalm,
      twoHandsDistance
    };
    return this.cachedHandResult;
  }

  detectFaceNeck(now) {
    if (!this.faceLandmarker || !this.isVideoReady()) {
      return { detected: false };
    }
    if (isIOS && now - this.lastFaceTick < 55) {
      return this.cachedFaceResult;
    }
    this.lastFaceTick = now;

    const res = this.faceLandmarker.detectForVideo(this.video, now);
    const face = res?.faceLandmarks?.[0];
    if (!face) {
      this.cachedFaceResult = { detected: false };
      return this.cachedFaceResult;
    }

    const chin = face[152];
    const forehead = face[10];
    const leftCheek = face[234];
    const rightCheek = face[454];

    const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
    const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);

    const isMirrored = this.facingMode === "user";
    const rawNeckX = isMirrored ? 1 - chin.x : chin.x;
    const rawNeckY = chin.y + faceHeight * 0.36;
    const rawRoll =
      Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (isMirrored ? -1 : 1);

    const next = {
      neckX: rawNeckX,
      neckY: rawNeckY,
      faceWidth,
      faceHeight,
      roll: rawRoll
    };

    if (!this.smoothedNeck) {
      this.smoothedNeck = { ...next };
    } else {
      const a = 0.28;
      this.smoothedNeck.neckX += (next.neckX - this.smoothedNeck.neckX) * a;
      this.smoothedNeck.neckY += (next.neckY - this.smoothedNeck.neckY) * a;
      this.smoothedNeck.faceWidth += (next.faceWidth - this.smoothedNeck.faceWidth) * a;
      this.smoothedNeck.faceHeight += (next.faceHeight - this.smoothedNeck.faceHeight) * a;
      this.smoothedNeck.roll += (next.roll - this.smoothedNeck.roll) * a;
    }

    this.cachedFaceResult = {
      detected: true,
      ...this.smoothedNeck
    };
    return this.cachedFaceResult;
  }
}
