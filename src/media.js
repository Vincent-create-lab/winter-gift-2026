import { FilesetResolver, HandLandmarker, FaceLandmarker } from "@mediapipe/tasks-vision";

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
    this.facingMode = "user"; // iPad 支架横屏优先前置摄像头
    this.vision = null;
    this.handLandmarker = null;
    this.faceLandmarker = null;
    this.lastVideoTime = -1;
    this.prevPalm = null;
    this.waveAccumulator = 0;
    this.lastWaveTime = 0;
    this.smoothedNeck = null;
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
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: this.facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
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

  async _ensureVision() {
    if (this.vision) return this.vision;
    this.vision = await withTimeout(
      FilesetResolver.forVisionTasks("./vendor/mediapipe/wasm"),
      15000,
      "MediaPipe WASM"
    );
    return this.vision;
  }

  async initHandLandmarker() {
    if (this.handLandmarker) return true;
    try {
      const vision = await this._ensureVision();
      try {
        this.handLandmarker = await withTimeout(
          HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "./vendor/mediapipe/models/hand_landmarker.task",
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2
          }),
          15000,
          "HandLandmarker GPU"
        );
      } catch {
        this.handLandmarker = await withTimeout(
          HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "./vendor/mediapipe/models/hand_landmarker.task",
              delegate: "CPU"
            },
            runningMode: "VIDEO",
            numHands: 2
          }),
          15000,
          "HandLandmarker CPU"
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  async initFaceLandmarker() {
    if (this.faceLandmarker) return true;
    try {
      const vision = await this._ensureVision();
      try {
        this.faceLandmarker = await withTimeout(
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "./vendor/mediapipe/models/face_landmarker.task",
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numFaces: 1
          }),
          15000,
          "FaceLandmarker GPU"
        );
      } catch {
        this.faceLandmarker = await withTimeout(
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: "./vendor/mediapipe/models/face_landmarker.task",
              delegate: "CPU"
            },
            runningMode: "VIDEO",
            numFaces: 1
          }),
          15000,
          "FaceLandmarker CPU"
        );
      }
      return true;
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
    const res = this.handLandmarker.detectForVideo(this.video, now);
    const hands = res?.landmarks || [];
    if (!hands.length) {
      this.prevPalm = null;
      this.waveAccumulator *= 0.85;
      return { handCount: 0, gesture: "NONE", primaryPalm: null, twoHandsDistance: null };
    }

    const lm = hands[0];
    // 镜像自拍下翻转 X，使手向右挥动对应画面向右
    const palmX = (1 - lm[9].x - 0.5) * 2;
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
      this.waveAccumulator = this.waveAccumulator * 0.72 + movement;
    } else {
      this.waveAccumulator *= 0.6;
    }

    let gesture = "NONE";
    if (isOk) {
      gesture = "OK";
    } else if (curledCount >= 3) {
      gesture = "FIST";
    } else if (this.waveAccumulator > 0.28 && now - this.lastWaveTime > 900) {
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

    return {
      handCount: hands.length,
      gesture,
      primaryPalm,
      twoHandsDistance
    };
  }

  detectFaceNeck(now) {
    if (!this.faceLandmarker || !this.isVideoReady()) {
      return { detected: false };
    }
    const res = this.faceLandmarker.detectForVideo(this.video, now);
    const face = res?.faceLandmarks?.[0];
    if (!face) {
      return { detected: false };
    }

    const chin = face[152];
    const forehead = face[10];
    const leftCheek = face[234];
    const rightCheek = face[454];

    const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
    const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y);

    // 颈部中心位于下巴下方约 0.36 * 脸高（镜像前置视图需 1 - x）
    const isMirrored = this.facingMode === "user";
    const rawNeckX = isMirrored ? 1 - chin.x : chin.x;
    const rawNeckY = chin.y + faceHeight * 0.36;
    const rawRoll = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (isMirrored ? -1 : 1);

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

    return {
      detected: true,
      ...this.smoothedNeck
    };
  }
}
