import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { GIFT_CONFIG } from "../config.js";
import { GiftAudio } from "./audio.js";
import { createGlowTexture } from "./textures.js";
import { MediaVision } from "./media.js";
import {
  compressImageFile,
  loadSavedPhotos,
  savePhoto,
  deletePhoto,
  clearSavedPhotos
} from "./photoStore.js";
import { SantaStage } from "./three/santa.js";
import { TreeStage } from "./three/tree.js";
import { WishStage } from "./three/wish.js";
import { GiftBoxStage } from "./three/gift.js";
import { ScarfStage } from "./three/scarf.js";

const STAGES = [
  "OPENING",
  "SANTA",
  "TREE",
  "WISH",
  "GIFT",
  "SCARF",
  "LETTER",
  "FREE_PLAY"
];

const STAGE_ORDER = ["SANTA", "TREE", "WISH", "GIFT", "SCARF", "LETTER"];

const STAGE_QUERY_MAP = {
  santa: "SANTA",
  tree: "TREE",
  wish: "WISH",
  gift: "GIFT",
  scarf: "SCARF",
  letter: "LETTER"
};

const DEFAULT_CAMERA_POS = new THREE.Vector3(0, 1.5, 44);
const DARK_BG = new THREE.Color(0x050711);
const DARK_FOG = new THREE.FogExp2(0x050711, 0.008);

// DOM references
const webcamEl = document.getElementById("webcam");
const canvasContainer = document.getElementById("canvas-container");
const openingScreen = document.getElementById("opening-screen");
const openingRecipient = document.getElementById("opening-recipient");
const openingLine = document.getElementById("opening-line");
const btnStart = document.getElementById("btn-start");

const topHud = document.getElementById("top-hud");
const mainTitle = document.getElementById("main-title");
const stagePills = Array.from(document.querySelectorAll("#stage-pills .pill"));
const btnPhotoManager = document.getElementById("btn-photo-manager");
const photoModal = document.getElementById("photo-modal");
const photoGrid = document.getElementById("photo-grid");
const photoCountEl = document.getElementById("photo-count");
const btnClearPhotos = document.getElementById("btn-clear-photos");
const btnClosePhotos = document.getElementById("btn-close-photos");
const fileInput = document.getElementById("file-input");
const btnCameraSwitch = document.getElementById("btn-camera-switch");
const btnVisionStatus = document.getElementById("btn-vision-status");
const btnMute = document.getElementById("btn-mute");
const btnFullscreen = document.getElementById("btn-fullscreen");

const bottomHud = document.getElementById("bottom-hud");
const statusBanner = document.getElementById("status-banner");
const unwrapBar = document.getElementById("unwrap-bar");
const unwrapTrack = document.getElementById("unwrap-track");
const unwrapFill = document.getElementById("unwrap-fill");
const unwrapHandle = document.getElementById("unwrap-handle");
const blowMeterWrap = document.getElementById("blow-meter-wrap");
const blowMeterFill = document.getElementById("blow-meter-fill");
const hudControls = document.getElementById("hud-controls");

const polaroidModal = document.getElementById("polaroid-modal");
const polaroidImg = document.getElementById("polaroid-img");
const btnRetake = document.getElementById("btn-retake");
const btnDownloadPolaroid = document.getElementById("btn-download-polaroid");
const btnToLetter = document.getElementById("btn-to-letter");

const letterOverlay = document.getElementById("letter-overlay");
const letterTitle = document.getElementById("letter-title");
const letterBody = document.getElementById("letter-body");
const letterSign = document.getElementById("letter-sign");
const letterActions = document.getElementById("letter-actions");
const btnFreePlay = document.getElementById("btn-free-play");
const btnReplay = document.getElementById("btn-replay");
const debugPanel = document.getElementById("debug-panel");

// URL parameters
const urlParams = new URLSearchParams(window.location.search);
const debugMode = urlParams.get("debug") === "1";
const requestedStageKey = (urlParams.get("stage") || "").toLowerCase();
const initialOverrideStage = STAGE_QUERY_MAP[requestedStageKey] || null;

// Apply personalized copy from GIFT_CONFIG
openingRecipient.textContent = `To ${GIFT_CONFIG.recipientName}`;
openingLine.textContent = GIFT_CONFIG.openingLine;
mainTitle.textContent = GIFT_CONFIG.themeTitle;
document.title = GIFT_CONFIG.themeTitle;

if (debugMode) {
  debugPanel.classList.remove("hidden");
}

// Core Three.js renderer, scene, camera, lighting, and postprocessing
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ReinhardToneMapping;
renderer.toneMappingExposure = 2.0;
canvasContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = DARK_BG;
scene.fog = DARK_FOG;

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);
camera.position.copy(DEFAULT_CAMERA_POS);
camera.lookAt(0, DEFAULT_CAMERA_POS.y, 0);

const pmremGenerator = new THREE.PMREMGenerator(renderer);

const hemiLight = new THREE.HemisphereLight(0xfff1d6, 0x161a30, 0.72);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffe0a3, 2.2);
keyLight.position.set(14, 22, 24);
scene.add(keyLight);

const fillLight = new THREE.PointLight(0xf4a89d, 1.5, 90);
fillLight.position.set(-18, 6, 20);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0xffd275, 1.8, 95);
rimLight.position.set(0, 18, -16);
scene.add(rimLight);

const frontWarmLight = new THREE.PointLight(0xfff0d8, 1.2, 70);
frontWarmLight.position.set(0, 3, 36);
scene.add(frontWarmLight);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.52,
  0.45,
  0.82
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Subsystems & 3D stages
const audio = new GiftAudio(GIFT_CONFIG.bgmUrl);
const vision = new MediaVision(webcamEl);
const glowTexture = createGlowTexture();

const santaStage = new SantaStage(scene, glowTexture);
let treeStage = null;
let wishStage = null;
let giftStage = null;
let scarfStage = null;

function getTreeStage() {
  if (!treeStage) {
    treeStage = new TreeStage(scene, glowTexture);
    treeStage.setVisible(false);
    syncTreePhotos();
  }
  return treeStage;
}

function getWishStage() {
  if (!wishStage) {
    wishStage = new WishStage(scene, glowTexture);
  }
  return wishStage;
}

function getGiftStage() {
  if (!giftStage) {
    giftStage = new GiftBoxStage(scene, glowTexture);
  }
  return giftStage;
}

function getScarfStage() {
  if (!scarfStage) {
    scarfStage = new ScarfStage(scene, glowTexture, GIFT_CONFIG);
  }
  return scarfStage;
}

// Runtime state
let currentStage = "OPENING";
let hasStarted = false;
let cameraAvailable = false;
let cameraInitStarted = false;
let cameraInitRunning = false;
let handReady = false;
let faceReady = false;
let faceLoadPromise = null;
let lastVisionTick = 0;

let savedPhotos = [];
let handVelX = 0;
let handVelY = 0;
let lastHandPalmAt = 0;

function getBaseCameraZ(stage = currentStage) {
  const base = stage === "WISH" ? 42 : DEFAULT_CAMERA_POS.z;
  if (camera.aspect < 1) {
    return Math.min(68, base / Math.max(0.64, camera.aspect * 1.15));
  }
  return base;
}

function clampCameraZoom(z) {
  const base = getBaseCameraZ();
  return THREE.MathUtils.clamp(z, base * 0.55, base * 1.45);
}

function renderPhotoManagerGrid() {
  if (!photoGrid || !photoCountEl) return;
  photoCountEl.textContent = `已添加 ${savedPhotos.length} 张照片，会挂载到圣诞树上`;
  photoGrid.innerHTML = "";

  savedPhotos.forEach((item) => {
    const thumb = document.createElement("div");
    thumb.className = "photo-thumb";

    const img = document.createElement("img");
    img.src = item.dataUrl;
    img.alt = item.name || "回忆照片";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "photo-del";
    delBtn.textContent = "×";
    delBtn.title = "删除照片";
    delBtn.addEventListener("click", async () => {
      await deletePhoto(item.id);
      savedPhotos = savedPhotos.filter((p) => p.id !== item.id);
      syncTreePhotos();
    });

    thumb.append(img, delBtn);
    photoGrid.appendChild(thumb);
  });
}

function syncTreePhotos() {
  if (treeStage) {
    const configPhotos = Array.isArray(GIFT_CONFIG.photos) ? GIFT_CONFIG.photos : [];
    const uploaded = savedPhotos.map((p) => ({ src: p.dataUrl, caption: p.name }));
    treeStage.loadPhotos([...configPhotos, ...uploaded]);
  }
  renderPhotoManagerGrid();
}

const treeRotation = { x: 0, y: 0 };
let cameraTargetZ = getBaseCameraZ("OPENING");
camera.position.z = cameraTargetZ;
let unwrapProgress = 0;
let unwrapAudioPlayed = false;
let twoHandBaseline = null;
let lastGestureActionAt = 0;
let lastHandResult = {
  handCount: 0,
  gesture: "NONE",
  primaryPalm: null,
  palmDelta: { x: 0, y: 0 },
  twoHandsDistance: null
};
let lastFaceResult = { detected: false };
let letterAnimToken = 0;

// Pointer / touch interaction state
let isPointerDown = false;
let pointerMoved = false;
let pointerDownTime = 0;
let pointerDownX = 0;
let pointerDownY = 0;
let lastPointerX = 0;
let lastPointerY = 0;
let activePointers = new Map();
let lastPinchDist = null;
let isDraggingUnwrapBar = false;

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

function setBanner(text) {
  statusBanner.textContent = text || "";
}

function createControlButton(label, onClick, ghost = false) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = ghost ? "gold-btn ghost" : "gold-btn";
  btn.textContent = label;
  btn.addEventListener("click", onClick);
  return btn;
}

function updateStagePills(stage) {
  const activeStage = stage === "FREE_PLAY" ? "LETTER" : stage;
  const activeIdx = STAGE_ORDER.indexOf(activeStage);

  stagePills.forEach((pill) => {
    const pillStage = pill.dataset.stage;
    const pillIdx = STAGE_ORDER.indexOf(pillStage);
    pill.classList.remove("active", "done");

    if (stage === "FREE_PLAY") {
      pill.classList.add("done");
    } else if (pillStage === stage) {
      pill.classList.add("active");
    } else if (activeIdx > -1 && pillIdx > -1 && pillIdx < activeIdx) {
      pill.classList.add("done");
    }
  });
}

function updateMuteButton() {
  btnMute.textContent = audio.muted ? "🔇 静音" : "🔊 音乐";
}

function tryEnterFullscreen() {
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } catch {
    // Ignore on iPad Safari or restricted contexts
  }
}

function toggleFullscreen() {
  try {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fsEl) {
      tryEnterFullscreen();
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch {
    // Ignore fullscreen errors
  }
}

function setVisionStatus(text, isGreen = false) {
  if (!btnVisionStatus) return;
  btnVisionStatus.textContent = text;
  btnVisionStatus.classList.toggle("active-green", Boolean(isGreen));
}

async function initVisionAsync(forceRetry = false, requestAudio = true) {
  if (cameraInitRunning) return;
  if (cameraInitStarted && !forceRetry) return;
  cameraInitStarted = true;
  cameraInitRunning = true;

  setVisionStatus("📷 请求权限…", false);
  try {
    const res = await vision.initCamera(false, requestAudio);
    cameraAvailable = res.ok;
    if (res.ok) {
      webcamEl.style.transform = vision.facingMode === "user" ? "scaleX(-1)" : "none";
      btnCameraSwitch.classList.remove("hidden");
      if (currentStage === "SCARF" && scarfStage) {
        scarfStage.enableArCamera();
        refreshScarfControls();
      }

      setVisionStatus("✋ 加载手势模型…", false);
      handReady = await vision.initHandLandmarker();
      if (handReady) {
        setVisionStatus("✋ 手势就绪", true);
        // 提前在后台预热 FaceLandmarker，进入围巾 AR 幕时即刻锁定颈部
        ensureFaceLandmarker();
      } else {
        setVisionStatus("📷 AR 就绪（手势离线）", false);
      }
      if (currentStage === "TREE" || currentStage === "FREE_PLAY") {
        refreshTreeControls();
      } else if (currentStage === "GIFT") {
        setBanner(
          handReady
            ? "双手向两侧推开，或向右滑动丝带拆开礼物"
            : "向右滑动丝带，或横向滑动屏幕拆开礼物"
        );
      }
    } else {
      setVisionStatus("📷 点击开启手势/AR", false);
      if (currentStage === "SCARF") {
        refreshScarfControls();
      }
    }
  } finally {
    cameraInitRunning = false;
  }
}

function ensureFaceLandmarker() {
  if (!cameraAvailable || faceReady || faceLoadPromise) return;
  faceLoadPromise = vision.initFaceLandmarker().then((ok) => {
    faceReady = ok;
    faceLoadPromise = null;
  });
}

function setGiftProgress(p) {
  const gift = getGiftStage();
  const clamped = Math.max(0, Math.min(1, p));
  unwrapProgress = clamped;
  unwrapFill.style.width = `${Math.round(clamped * 100)}%`;
  gift.setProgress(clamped);

  if (gift.opened && !unwrapAudioPlayed) {
    unwrapAudioPlayed = true;
    audio.playUnwrap();
    unwrapHandle.textContent = "✨ 礼物已开启…";
    setBanner("金光绽放，你的礼物正在缓缓展开…");
  }
}

function refreshTreeControls() {
  if (currentStage !== "TREE" && currentStage !== "FREE_PLAY") return;
  const tree = getTreeStage();
  hudControls.innerHTML = "";

  const toggleLabel = tree.mode === "STARS" ? "聚拢圣诞树" : "散成繁星";
  hudControls.appendChild(
    createControlButton(toggleLabel, () => {
      const next = tree.mode === "STARS" ? "TREE" : "STARS";
      if (next !== "TREE") {
        tree.growing = false;
        tree.growthProgress = 1;
      }
      tree.setMode(next);
      audio.playSparkle();
      refreshTreeControls();
    }, true)
  );

  if (tree.mode === "FOCUS") {
    hudControls.appendChild(
      createControlButton("下一张回忆", () => {
        tree.focusNextPhoto();
        audio.playSparkle();
        refreshTreeControls();
      })
    );
    hudControls.appendChild(
      createControlButton("返回圣诞树", () => {
        tree.setMode("TREE");
        audio.playSparkle();
        refreshTreeControls();
      }, true)
    );
  } else {
    hudControls.appendChild(
      createControlButton("查看回忆", () => {
        tree.focusNextPhoto();
        audio.playSparkle();
        refreshTreeControls();
      }, true)
    );
  }

  hudControls.appendChild(
    createControlButton("＋ 照片", () => {
      renderPhotoManagerGrid();
      photoModal.classList.remove("hidden");
    }, true)
  );

  if (currentStage === "TREE") {
    hudControls.appendChild(
      createControlButton("去许愿 →", () => setStage("WISH"))
    );
  } else {
    hudControls.appendChild(
      createControlButton("戴上围巾试一试", () => setStage("SCARF"), true)
    );
    hudControls.appendChild(
      createControlButton("重读信件", () => setStage("LETTER"), true)
    );
    hudControls.appendChild(
      createControlButton("重新播放", () => resetAndReplay())
    );
  }

  if (tree.mode === "FOCUS") {
    setBanner("轻触屏幕返回 · 点击「下一张回忆」切换照片");
  } else if (currentStage === "TREE") {
    setBanner(
      handReady
        ? "🖐️ 移动手掌旋转 · 👋 快速挥手散繁星 · ✊ 握拳聚树 · 👌 OK 看照片"
        : "单指拖动旋转，双指缩放 · 轻触屏幕可放大回忆照片"
    );
  } else {
    setBanner(
      handReady
        ? "自由欣赏：🖐️ 移动手掌旋转 · 👋 挥手散繁星 · ✊ 握拳聚树 · 👌 OK 看照片"
        : "自由欣赏时光：拖动旋转、双指缩放圣诞树与星空"
    );
  }
}

function refreshScarfControls() {
  if (currentStage !== "SCARF") return;
  const scarf = getScarfStage();
  hudControls.innerHTML = "";
  hudControls.appendChild(
    createControlButton("拍一张", () => {
      audio.playShutter();
      renderFrame();
      const dataUrl = scarf.capturePolaroid(
        webcamEl,
        renderer.domElement,
        vision.facingMode === "user"
      );
      polaroidImg.src = dataUrl;
      btnDownloadPolaroid.href = dataUrl;
      polaroidModal.classList.remove("hidden");
    })
  );

  if (cameraAvailable) {
    if (scarf.phase !== "INTRO") {
      const toggleText = scarf.phase === "AR" ? "切换 3D 展示" : "开启 AR 试戴";
      hudControls.appendChild(
        createControlButton(
          toggleText,
          () => {
            const next = scarf.toggleArOrShowcase();
            setBanner(
              next === "AR"
                ? "把脸对准镜头即可佩戴围巾 · 单指拖动微调位置"
                : "为你展开专属冬日围巾 · 拍一张纪念照吧"
            );
            refreshScarfControls();
          },
          true
        )
      );
    }
  } else {
    hudControls.appendChild(
      createControlButton(
        "📷 开启摄像头 AR 试戴",
        async () => {
          await initVisionAsync(true);
        },
        true
      )
    );
  }

  hudControls.appendChild(
    createControlButton("打开信件 →", () => setStage("LETTER"), true)
  );
}

function startLetterReveal() {
  const token = ++letterAnimToken;
  letterTitle.textContent = GIFT_CONFIG.letterTitle;
  letterBody.innerHTML = "";
  letterSign.textContent = "";
  letterActions.classList.add("hidden");
  letterOverlay.classList.remove("hidden");

  const lines = Array.isArray(GIFT_CONFIG.letterLines) ? GIFT_CONFIG.letterLines : [];
  let lineIdx = 0;
  let charIdx = 0;
  let currentP = null;

  const step = () => {
    if (token !== letterAnimToken || currentStage !== "LETTER") return;
    if (lineIdx >= lines.length) {
      letterSign.textContent = `—— ${GIFT_CONFIG.senderName}`;
      letterActions.classList.remove("hidden");
      return;
    }

    const line = lines[lineIdx];
    if (!currentP) {
      currentP = document.createElement("p");
      letterBody.appendChild(currentP);
    }

    if (charIdx < line.length) {
      currentP.textContent += line[charIdx];
      charIdx++;
      setTimeout(step, 42);
    } else {
      lineIdx++;
      charIdx = 0;
      currentP = null;
      setTimeout(step, 260);
    }
  };

  setTimeout(step, 320);
}

function exitAllStages() {
  audio.stopMicBlowDetector();
  santaStage.exit();
  if (wishStage) wishStage.exit();
  if (giftStage) giftStage.exit();
  if (scarfStage) scarfStage.exit();

  unwrapBar.classList.add("hidden");
  blowMeterWrap.classList.add("hidden");
  blowMeterFill.style.width = "0%";
  polaroidModal.classList.add("hidden");
  photoModal.classList.add("hidden");
  letterOverlay.classList.add("hidden");
  webcamEl.classList.remove("ar-visible");
  hudControls.innerHTML = "";
}

export function setStage(nextStage) {
  if (!STAGES.includes(nextStage)) return;

  letterAnimToken++;
  exitAllStages();
  currentStage = nextStage;
  updateStagePills(nextStage);

  if (nextStage === "OPENING") {
    openingScreen.classList.remove("hidden");
    topHud.classList.add("hidden");
    bottomHud.classList.add("hidden");
    if (treeStage) treeStage.setVisible(false);
    setBanner("");
    return;
  }

  openingScreen.classList.add("hidden");
  topHud.classList.remove("hidden");
  bottomHud.classList.remove("hidden");

  if (nextStage === "SANTA") {
    if (treeStage) treeStage.setVisible(false);
    cameraTargetZ = getBaseCameraZ("SANTA");
    camera.position.set(DEFAULT_CAMERA_POS.x, DEFAULT_CAMERA_POS.y, cameraTargetZ);
    setBanner("夜空深处，麋鹿雪橇正踏着星尘飞来…");
    hudControls.appendChild(
      createControlButton("跳过动画 →", () => setStage("TREE"), true)
    );
    santaStage.enter(
      () => {
        audio.playSleighBells();
        setBanner("圣诞老人为你投下一份冬日礼物…");
      },
      () => {
        if (currentStage === "SANTA") {
          setStage("TREE");
        }
      }
    );
  } else if (nextStage === "TREE") {
    const tree = getTreeStage();
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.startGrowth();
    treeRotation.x = 0;
    treeRotation.y = 0;
    cameraTargetZ = getBaseCameraZ("TREE");
    audio.playSparkle();
    refreshTreeControls();
  } else if (nextStage === "WISH") {
    const tree = getTreeStage();
    const wish = getWishStage();
    tree.setVisible(true);
    tree.setMode("TREE");
    tree.setStarVisible(false);
    treeRotation.x = 0;
    cameraTargetZ = getBaseCameraZ("WISH");

    blowMeterWrap.classList.remove("hidden");
    blowMeterFill.style.width = "0%";
    setBanner("闭上眼睛许个愿吧，对着麦克风吹气或轻触蜡烛熄灭");
    hudControls.appendChild(
      createControlButton("吹灭蜡烛", () => wish.extinguish())
    );

    wish.enter({
      onExtinguished: () => {
        audio.playBlowOut();
        audio.stopMicBlowDetector();
        blowMeterWrap.classList.add("hidden");
        setBanner("心愿已随星火升空，生日快乐 & 圣诞快乐！");
        hudControls.innerHTML = "";
      },
      onFireworkBoom: () => {
        audio.playFirework();
      },
      onComplete: () => {
        if (currentStage === "WISH") {
          setStage("GIFT");
        }
      }
    });

    audio.startMicBlowDetector(
      () => wish.extinguish(),
      (energy) => {
        wish.setBlowEnergy(energy);
        blowMeterFill.style.width = `${Math.round(energy * 100)}%`;
      }
    ).then((micOk) => {
      if (!micOk && currentStage === "WISH" && !wish.extinguished) {
        blowMeterWrap.classList.add("hidden");
        setBanner("默许下心愿，轻触蜡烛或点击按钮吹灭它");
      }
    });
  } else if (nextStage === "GIFT") {
    const tree = getTreeStage();
    const gift = getGiftStage();
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.setMode("STARS");
    cameraTargetZ = getBaseCameraZ("GIFT");

    unwrapProgress = 0;
    unwrapAudioPlayed = false;
    twoHandBaseline = null;
    unwrapFill.style.width = "0%";
    unwrapHandle.textContent = "🎀 向右拖动丝带拆开";
    unwrapBar.classList.remove("hidden");

    setBanner(
      handReady
        ? "双手向两侧推开，或向右滑动丝带拆开礼物"
        : "向右滑动丝带，或横向滑动屏幕拆开礼物"
    );

    hudControls.appendChild(
      createControlButton("直接拆开礼物 🎁", () => setGiftProgress(1), true)
    );

    gift.enter(() => {
      if (currentStage === "GIFT") {
        setStage("SCARF");
      }
    });
  } else if (nextStage === "SCARF") {
    const tree = getTreeStage();
    const scarf = getScarfStage();
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.setMode("TREE");
    cameraTargetZ = getBaseCameraZ("SCARF");

    setBanner("一条为你织好的冬日围巾正在从礼盒飞出…");
    ensureFaceLandmarker();

    scarf.enter({
      cameraAvailable,
      onPhaseChange: (phase) => {
        if (currentStage !== "SCARF") return;
        if (phase === "AR") {
          setBanner("对准镜头即可佩戴围巾 · 也可单指拖动 / 双指缩放微调");
        } else if (phase === "AR_FALLBACK") {
          setBanner("暂未锁定人脸：可对准镜头，或直接单指拖动 / 双指缩放围巾后拍照");
        } else {
          setBanner("为你展开专属冬日围巾 · 拍一张纪念照吧");
        }
        refreshScarfControls();
      }
    });
  } else if (nextStage === "LETTER") {
    const tree = getTreeStage();
    tree.setVisible(true);
    tree.setStarVisible(false);
    tree.setMode("STARS");
    cameraTargetZ = getBaseCameraZ("LETTER");
    setBanner("");
    startLetterReveal();
  } else if (nextStage === "FREE_PLAY") {
    const tree = getTreeStage();
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.setMode("TREE");
    cameraTargetZ = getBaseCameraZ("FREE_PLAY");
    audio.playSparkle();
    refreshTreeControls();
  }
}

export function resetAndReplay() {
  setStage("SANTA");
}

// Photo manager & upload handler（压缩 + IndexedDB 持久化）
btnPhotoManager.addEventListener("click", () => {
  renderPhotoManagerGrid();
  photoModal.classList.remove("hidden");
});

btnClosePhotos.addEventListener("click", () => {
  photoModal.classList.add("hidden");
  if (savedPhotos.length > 0 && (currentStage === "TREE" || currentStage === "FREE_PLAY")) {
    setBanner(`已挂载 ${savedPhotos.length} 张你的照片 · 轻触屏幕或点「查看回忆」即可放大查看`);
  }
});

btnClearPhotos.addEventListener("click", async () => {
  await clearSavedPhotos();
  savedPhotos = [];
  syncTreePhotos();
  setBanner("已清空自选照片，恢复默认纪念卡片");
});

fileInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  fileInput.value = "";
  if (!files.length) return;

  let added = 0;
  for (const file of files) {
    try {
      const dataUrl = await compressImageFile(file, 1024, 0.85);
      const saved = await savePhoto(dataUrl, file.name);
      savedPhotos.push(saved);
      added++;
    } catch {
      // Skip invalid image
    }
  }

  if (added > 0) {
    syncTreePhotos();
    audio.playSparkle();
    setBanner(`已添加 ${added} 张回忆照片到圣诞树上`);
  }
});

// Top HUD buttons
btnMute.addEventListener("click", () => {
  audio.unlock();
  audio.toggleMute();
  updateMuteButton();
});

btnFullscreen.addEventListener("click", () => {
  toggleFullscreen();
});

btnCameraSwitch.addEventListener("click", async () => {
  const res = await vision.switchCamera();
  cameraAvailable = res.ok;
  if (res.ok) {
    webcamEl.style.transform = vision.facingMode === "user" ? "scaleX(-1)" : "none";
  }
});

// Polaroid & Letter modal actions
btnRetake.addEventListener("click", () => {
  polaroidModal.classList.add("hidden");
});

btnToLetter.addEventListener("click", () => {
  polaroidModal.classList.add("hidden");
  setStage("LETTER");
});

btnFreePlay.addEventListener("click", () => {
  letterOverlay.classList.add("hidden");
  setStage("FREE_PLAY");
});

btnReplay.addEventListener("click", () => {
  resetAndReplay();
});

btnVisionStatus.addEventListener("click", () => {
  if (!cameraAvailable || !handReady) {
    initVisionAsync(true);
  }
});

// Opening start button（全模块就绪后启用；同时页面加载即请求摄像头与麦克风权限，若被拦截则在点击开启时再次触发）
function handleStartExperience(e) {
  if (e && e.type === "touchend") {
    e.preventDefault();
  }
  if (hasStarted) return;
  hasStarted = true;
  audio.unlock();
  updateMuteButton();
  setStage(initialOverrideStage || "SANTA");
  if (!cameraAvailable && !cameraInitRunning) {
    initVisionAsync(true, true);
  }
}

btnStart.disabled = false;
btnStart.textContent = "轻触开启";
btnStart.addEventListener("click", handleStartExperience);
btnStart.addEventListener("touchend", handleStartExperience, { passive: false });

// 一进入页面立即请求摄像头 + 麦克风权限
initVisionAsync(false, true);

// 首屏按钮立即就绪后，后台错峰预热各幕 3D 对象与环境反射贴图
setTimeout(() => {
  if (!scene.environment) {
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  }
}, 120);
setTimeout(() => getTreeStage(), 250);
setTimeout(() => getWishStage(), 900);
setTimeout(() => getGiftStage(), 1400);
setTimeout(() => getScarfStage(), 1900);

// Unwrap slider pointer drag
function updateUnwrapFromPointer(clientX) {
  const rect = unwrapTrack.getBoundingClientRect();
  if (rect.width <= 0) return;
  const ratio = (clientX - rect.left) / rect.width;
  setGiftProgress(Math.max(unwrapProgress, ratio));
}

unwrapTrack.addEventListener("pointerdown", (e) => {
  if (currentStage !== "GIFT") return;
  isDraggingUnwrapBar = true;
  unwrapTrack.setPointerCapture?.(e.pointerId);
  updateUnwrapFromPointer(e.clientX);
});

unwrapTrack.addEventListener("pointermove", (e) => {
  if (!isDraggingUnwrapBar || currentStage !== "GIFT") return;
  updateUnwrapFromPointer(e.clientX);
});

unwrapTrack.addEventListener("pointerup", () => {
  isDraggingUnwrapBar = false;
});

unwrapTrack.addEventListener("pointercancel", () => {
  isDraggingUnwrapBar = false;
});

// Canvas pointer, tap, drag & pinch-zoom interactions
function handleCanvasTap(clientX, clientY) {
  if (currentStage === "WISH" && wishStage) {
    wishStage.extinguish();
    return;
  }

  if (currentStage !== "TREE" && currentStage !== "FREE_PLAY") return;
  const tree = getTreeStage();

  if (tree.mode === "FOCUS") {
    tree.setMode("TREE");
    audio.playSparkle();
    refreshTreeControls();
    return;
  }

  tree.growing = false;
  tree.growthProgress = 1;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const hits = raycaster.intersectObjects(tree.photoMeshGroup.children, true);
  if (hits.length > 0) {
    let targetGroup = hits[0].object;
    while (targetGroup.parent && targetGroup.parent !== tree.photoMeshGroup) {
      targetGroup = targetGroup.parent;
    }
    if (targetGroup.parent === tree.photoMeshGroup) {
      tree.mode = "FOCUS";
      tree.focusTarget = targetGroup;
      audio.playSparkle();
      refreshTreeControls();
      return;
    }
  }

  tree.focusNextPhoto();
  audio.playSparkle();
  refreshTreeControls();
}

canvasContainer.addEventListener("pointerdown", (e) => {
  if (!audio.started && currentStage !== "OPENING") {
    audio.unlock();
    updateMuteButton();
  }
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 1) {
    isPointerDown = true;
    pointerMoved = false;
    pointerDownTime = performance.now();
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    lastPinchDist = null;
  } else if (activePointers.size === 2) {
    isPointerDown = false;
    const pts = Array.from(activePointers.values());
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

canvasContainer.addEventListener("pointermove", (e) => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null && dist > 0 && lastPinchDist > 0) {
      if (currentStage === "TREE" || currentStage === "FREE_PLAY") {
        const delta = dist - lastPinchDist;
        cameraTargetZ = clampCameraZoom(cameraTargetZ - delta * 0.08);
      } else if (currentStage === "SCARF" && scarfStage && scarfStage.isCameraPreviewActive()) {
        scarfStage.scaleArScarf(dist / lastPinchDist);
      }
    }
    lastPinchDist = dist;
    pointerMoved = true;
    return;
  }

  if (!isPointerDown) return;
  const dx = e.clientX - lastPointerX;
  const dy = e.clientY - lastPointerY;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;

  if (!pointerMoved && Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 14) {
    pointerMoved = true;
  }
  if (!pointerMoved) return;

  if (currentStage === "TREE" || currentStage === "FREE_PLAY") {
    treeRotation.y += dx * 0.0065;
    treeRotation.x = THREE.MathUtils.clamp(treeRotation.x + dy * 0.0045, -0.55, 0.55);
  } else if (currentStage === "GIFT") {
    const deltaProgress = Math.abs(dx) / Math.max(220, window.innerWidth * 0.42);
    setGiftProgress(unwrapProgress + deltaProgress);
  } else if (currentStage === "SCARF" && scarfStage && scarfStage.isCameraPreviewActive()) {
    scarfStage.nudgeArScarf(dx * 0.032, -dy * 0.032);
  }
});

function releasePointer(e) {
  const wasSingleTap =
    activePointers.size === 1 &&
    !pointerMoved &&
    performance.now() - pointerDownTime < 450;

  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) {
    lastPinchDist = null;
  }
  if (activePointers.size === 0) {
    isPointerDown = false;
  }

  if (wasSingleTap) {
    handleCanvasTap(e.clientX, e.clientY);
  }
}

canvasContainer.addEventListener("pointerup", releasePointer);
canvasContainer.addEventListener("pointercancel", releasePointer);

canvasContainer.addEventListener(
  "wheel",
  (e) => {
    if (currentStage !== "TREE" && currentStage !== "FREE_PLAY") return;
    e.preventDefault();
    cameraTargetZ = clampCameraZoom(cameraTargetZ + e.deltaY * 0.03);
  },
  { passive: false }
);

// Resize handling
window.addEventListener("resize", () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  cameraTargetZ = clampCameraZoom(getBaseCameraZ());
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
});

// Vision & gesture processing per frame（节流 30ms，支持流畅跟手旋转）
function processVisionFrame(now) {
  if (!vision.isVideoReady()) return;
  if (now - lastVisionTick < 30) return;
  if (webcamEl.currentTime === vision.lastVideoTime) return;
  lastVisionTick = now;
  vision.lastVideoTime = webcamEl.currentTime;

  if (currentStage === "SCARF" && scarfStage && scarfStage.phase === "AR" && faceReady) {
    try {
      lastFaceResult = vision.detectFaceNeck(now);
    } catch {
      lastFaceResult = { detected: false };
    }
    return;
  }

  if (
    handReady &&
    (currentStage === "TREE" || currentStage === "FREE_PLAY" || currentStage === "GIFT")
  ) {
    try {
      lastHandResult = vision.detectHands(now);
    } catch {
      return;
    }

    if (lastHandResult.gesture !== "NONE") {
      const gestureNameMap = {
        WAVE: "挥手✨",
        FIST: "握拳🎄",
        OK: "OK👌",
        PALM: "手掌旋转🖐️"
      };
      setVisionStatus(`✋ ${gestureNameMap[lastHandResult.gesture] || "手势就绪"}`, true);
    } else if (lastHandResult.handCount > 0) {
      setVisionStatus(`✋ 检测到 ${lastHandResult.handCount} 只手`, true);
    } else {
      setVisionStatus("✋ 手势就绪", true);
    }

    if ((currentStage === "TREE" || currentStage === "FREE_PLAY") && treeStage) {
      if (lastHandResult.gesture === "WAVE" && now - lastGestureActionAt > 750) {
        lastGestureActionAt = now;
        treeStage.setMode("STARS");
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.gesture === "FIST" && now - lastGestureActionAt > 650) {
        lastGestureActionAt = now;
        treeStage.setMode("TREE");
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.gesture === "OK" && now - lastGestureActionAt > 650) {
        lastGestureActionAt = now;
        treeStage.setMode(treeStage.mode === "FOCUS" ? "TREE" : "FOCUS");
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.gesture === "PALM" && lastHandResult.palmDelta && !isPointerDown) {
        lastHandPalmAt = now;
        const vx = THREE.MathUtils.clamp((lastHandResult.palmDelta.x * 3.8) / 0.032, -8, 8);
        const vy = THREE.MathUtils.clamp((lastHandResult.palmDelta.y * 1.35) / 0.032, -4, 4);
        handVelY = handVelY * 0.45 + vx * 0.55;
        handVelX = handVelX * 0.45 + vy * 0.55;
      }
    } else if (currentStage === "GIFT" && lastHandResult.twoHandsDistance !== null) {
      if (twoHandBaseline === null) {
        twoHandBaseline = Math.min(lastHandResult.twoHandsDistance, 0.24);
      }
      const mapped = (lastHandResult.twoHandsDistance - twoHandBaseline) / 0.36;
      setGiftProgress(Math.max(unwrapProgress, mapped));
    }
  }
}

// Render helper respecting critical AR alpha rule
function renderFrame() {
  const isLiveAr = Boolean(scarfStage && scarfStage.isCameraPreviewActive());

  if (isLiveAr) {
    webcamEl.classList.add("ar-visible");
    if (treeStage) treeStage.setVisible(false);
    renderer.setClearAlpha(0);
    scene.background = null;
    scene.fog = null;
    renderer.render(scene, camera);
  } else {
    webcamEl.classList.remove("ar-visible");
    if (currentStage === "SCARF" && treeStage) {
      treeStage.setVisible(true);
    }
    scene.background = DARK_BG;
    scene.fog = DARK_FOG;
    renderer.setClearAlpha(1);
    composer.render();
  }
}

// Main animation loop
let lastFrameTime = performance.now();
let fpsSmooth = 60;
let lastDebugUpdate = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

  camera.position.z += (cameraTargetZ - camera.position.z) * Math.min(1, dt * 6);
  camera.lookAt(0, DEFAULT_CAMERA_POS.y, 0);

  processVisionFrame(now);

  if (currentStage === "SANTA") {
    santaStage.update(dt);
  }
  if (treeStage && treeStage.root.visible) {
    const isHandRotating =
      (currentStage === "TREE" || currentStage === "FREE_PLAY") &&
      handReady &&
      now - lastHandPalmAt < 220 &&
      !isPointerDown;

    if (isHandRotating) {
      treeRotation.y += handVelY * dt;
      treeRotation.x = THREE.MathUtils.clamp(treeRotation.x + handVelX * dt, -0.55, 0.55);
    }
    handVelY *= Math.pow(0.08, dt);
    handVelX *= Math.pow(0.08, dt);

    const autoRot =
      currentStage === "TREE" || currentStage === "FREE_PLAY"
        ? isPointerDown || isHandRotating
          ? 0
          : 0.25
        : 0.16;
    treeStage.update(dt, camera, treeRotation, autoRot);
  }
  if (currentStage === "WISH" && wishStage) {
    wishStage.update(dt);
  }
  if (currentStage === "GIFT" && giftStage) {
    giftStage.update(dt);
  }
  if (currentStage === "SCARF" && scarfStage) {
    scarfStage.cameraAvailable = cameraAvailable;
    scarfStage.update(dt, lastFaceResult, camera);
  }

  renderFrame();

  if (debugMode && now - lastDebugUpdate > 120) {
    lastDebugUpdate = now;
    debugPanel.textContent = [
      `stage: ${currentStage}`,
      `fps: ${fpsSmooth.toFixed(1)}`,
      `cam: ${cameraAvailable ? vision.facingMode : "off"}`,
      `handReady: ${handReady} | hands: ${lastHandResult.handCount} (${lastHandResult.gesture})`,
      `faceReady: ${faceReady} | face: ${Boolean(lastFaceResult?.detected)}`,
      `scarfPhase: ${scarfStage?.phase || "-"} | arLive: ${Boolean(scarfStage?.isLiveArShowing())}`,
      `treeMode: ${treeStage?.mode || "-"} | camZ: ${camera.position.z.toFixed(1)}`,
      `unwrap: ${(unwrapProgress * 100).toFixed(0)}% | blow: ${((wishStage?.blowEnergy || 0) * 100).toFixed(0)}%`
    ].join("\n");
  }
}

loadSavedPhotos().then((items) => {
  savedPhotos = items;
  syncTreePhotos();
});

requestAnimationFrame(animate);

// If URL specifies ?stage=..., enter directly (audio/camera unlock on first interaction)
if (initialOverrideStage) {
  setStage(initialOverrideStage);
  initVisionAsync();
}
