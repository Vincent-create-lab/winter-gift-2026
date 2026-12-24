import { GIFT_CONFIG } from "../config.js";
import { GiftAudio } from "./audio.js?v=20261224b";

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

const SCARF_STYLE_OPTIONS = [
  { key: "camel", label: "暖驼格纹", swatch: "#cfa977" },
  { key: "burgundy", label: "圣诞酒红", swatch: "#7c1d28" },
  { key: "oatmeal", label: "静奢燕麦", swatch: "#e2d7c5" }
];

const HAND_BONE_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

const RING_CIRCUMFERENCE = 119.38;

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

const handCursorEl = document.getElementById("hand-cursor");
const handCursorProgressEl = document.getElementById("hand-cursor-progress");
const handCursorLabelEl = document.getElementById("hand-cursor-label");
const handPipEl = document.getElementById("hand-pip");
const handPipCanvas = document.getElementById("hand-pip-canvas");
const btnClosePip = document.getElementById("btn-close-pip");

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
const MAX_UPLOADED_PHOTOS = 12;
const photoUploadEnabled = GIFT_CONFIG.showUploadButton || urlParams.get("upload") === "1";

// Apply personalized copy immediately (<10ms)
openingRecipient.textContent = `To ${GIFT_CONFIG.recipientName}`;
openingLine.textContent = GIFT_CONFIG.openingLine;
mainTitle.textContent = GIFT_CONFIG.themeTitle;
document.title = GIFT_CONFIG.themeTitle;

if (debugMode) {
  debugPanel.classList.remove("hidden");
}
if (!photoUploadEnabled && btnPhotoManager) {
  btnPhotoManager.classList.add("hidden");
}

// Audio subsystem (instantiated immediately so tap unlock is 100% synchronous)
const audio = new GiftAudio(GIFT_CONFIG);

// Lazy-loaded 3D & vision singletons
let THREE = null;
let renderer = null;
let scene = null;
let camera = null;
let pmremGenerator = null;
let composer = null;
let bloomPass = null;
let DARK_BG = null;
let DARK_FOG = null;
let DEFAULT_CAMERA_POS = null;
let glowTexture = null;
let raycaster = null;
let pointerNdc = null;

let santaStage = null;
let treeStage = null;
let wishStage = null;
let giftStage = null;
let scarfStage = null;
let vision = null;
let photoStoreMod = null;

let enginePromise = null;
let treePromise = null;
let wishPromise = null;
let giftPromise = null;
let scarfPromise = null;
let visionModulePromise = null;
let photoStorePromise = null;

// Runtime state
let currentStage = "OPENING";
let hasStarted = false;
let stageTransitionToken = 0;
let loopRunning = false;
let rafId = null;

let cameraAvailable = false;
let cameraInitStarted = false;
let cameraInitRunning = false;
let handReady = false;
let faceReady = false;
let faceLoadPromise = null;
let lastVisionTick = 0;
let pipOpen = false;

let savedPhotos = [];
let photosLoadedFromDb = false;
let handVelX = 0;
let handVelY = 0;
let lastHandPalmAt = 0;

const treeRotation = { x: 0, y: 0 };
let cameraTargetZ = 44;
let unwrapProgress = 0;
let unwrapAudioPlayed = false;
let twoHandBaseline = null;
let lastGestureActionAt = 0;
let lastHandResult = {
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

function clampVal(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getBaseCameraZ(stage = currentStage) {
  const base = stage === "WISH" ? 42 : 44;
  const aspect = camera ? camera.aspect : window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect < 1) {
    return Math.min(68, base / Math.max(0.64, aspect * 1.15));
  }
  return base;
}

function clampCameraZoom(z) {
  const base = getBaseCameraZ();
  return clampVal(z, base * 0.55, base * 1.45);
}

// 异步初始化 Three.js 渲染引擎与第一幕雪橇场景（不阻塞开启页首屏）
async function ensureEngineReady() {
  if (renderer) return;
  if (enginePromise) return enginePromise;

  enginePromise = (async () => {
    const [
      threeMod,
      { RoomEnvironment },
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass },
      { createGlowTexture },
      { SantaStage }
    ] = await Promise.all([
      import("three"),
      import("three/addons/environments/RoomEnvironment.js"),
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js"),
      import("./textures.js"),
      import("./three/santa.js")
    ]);

    THREE = threeMod;
    DEFAULT_CAMERA_POS = new THREE.Vector3(0, 1.5, 44);
    DARK_BG = new THREE.Color(0x050711);
    DARK_FOG = new THREE.FogExp2(0x050711, 0.008);

    renderer = new THREE.WebGLRenderer({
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

    scene = new THREE.Scene();
    scene.background = DARK_BG;
    scene.fog = DARK_FOG;

    camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      200
    );
    cameraTargetZ = getBaseCameraZ(currentStage);
    camera.position.set(DEFAULT_CAMERA_POS.x, DEFAULT_CAMERA_POS.y, cameraTargetZ);
    camera.lookAt(0, DEFAULT_CAMERA_POS.y, 0);

    pmremGenerator = new THREE.PMREMGenerator(renderer);

    const hemiLight = new THREE.HemisphereLight(0xfff1d6, 0x161a30, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffe0a3, 2.2);
    keyLight.position.set(14, 22, 24);
    const fillLight = new THREE.PointLight(0xf4a89d, 1.5, 90);
    fillLight.position.set(-18, 6, 20);
    const rimLight = new THREE.PointLight(0xffd275, 1.8, 95);
    rimLight.position.set(0, 18, -16);
    const frontWarmLight = new THREE.PointLight(0xfff0d8, 1.2, 70);
    frontWarmLight.position.set(0, 3, 36);
    scene.add(hemiLight, keyLight, fillLight, rimLight, frontWarmLight);

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.52,
      0.45,
      0.82
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    raycaster = new THREE.Raycaster();
    pointerNdc = new THREE.Vector2();
    glowTexture = createGlowTexture();
    santaStage = new SantaStage(scene, glowTexture);

    // 错峰生成环境反射贴图
    setTimeout(() => {
      if (scene && pmremGenerator && !scene.environment) {
        scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      }
    }, 100);
  })();

  return enginePromise;
}

async function ensurePhotoStore() {
  if (photoStoreMod) return photoStoreMod;
  if (!photoStorePromise) {
    photoStorePromise = import("./photoStore.js").then((m) => {
      photoStoreMod = m;
      return m;
    });
  }
  const mod = await photoStorePromise;
  if (!photosLoadedFromDb) {
    photosLoadedFromDb = true;
    try {
      savedPhotos = await mod.loadSavedPhotos();
    } catch {
      savedPhotos = [];
    }
  }
  return mod;
}

async function ensureTreeStage() {
  await ensureEngineReady();
  if (treeStage) return treeStage;
  if (!treePromise) {
    treePromise = Promise.all([import("./three/tree.js?v=20261224b"), ensurePhotoStore()]).then(
      ([{ TreeStage }]) => {
        if (!treeStage) {
          treeStage = new TreeStage(scene, glowTexture);
          treeStage.setVisible(false);
          syncTreePhotos();
        }
        return treeStage;
      }
    );
  }
  return treePromise;
}

async function ensureWishStage() {
  await ensureEngineReady();
  if (wishStage) return wishStage;
  if (!wishPromise) {
    wishPromise = import("./three/wish.js").then(({ WishStage }) => {
      if (!wishStage) wishStage = new WishStage(scene, glowTexture);
      return wishStage;
    });
  }
  return wishPromise;
}

async function ensureGiftStage() {
  await ensureEngineReady();
  if (giftStage) return giftStage;
  if (!giftPromise) {
    giftPromise = import("./three/gift.js").then(({ GiftBoxStage }) => {
      if (!giftStage) giftStage = new GiftBoxStage(scene, glowTexture);
      return giftStage;
    });
  }
  return giftPromise;
}

async function ensureScarfStage() {
  await ensureEngineReady();
  if (scarfStage) return scarfStage;
  if (!scarfPromise) {
    scarfPromise = import("./three/scarf.js").then(({ ScarfStage }) => {
      if (!scarfStage) scarfStage = new ScarfStage(scene, glowTexture, GIFT_CONFIG);
      return scarfStage;
    });
  }
  return scarfPromise;
}

async function ensureVision() {
  if (vision) return vision;
  if (!visionModulePromise) {
    visionModulePromise = import("./media.js?v=20261224b").then(({ MediaVision }) => {
      if (!vision) vision = new MediaVision(webcamEl);
      return vision;
    });
  }
  return visionModulePromise;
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
      const store = await ensurePhotoStore();
      await store.deletePhoto(item.id);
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

function hideHandVisuals() {
  if (handCursorEl) handCursorEl.classList.add("hidden");
  if (handCursorProgressEl) {
    handCursorProgressEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
  }
}

function updateHandVisuals(result) {
  const showStage =
    currentStage === "TREE" || currentStage === "FREE_PLAY" || currentStage === "GIFT";

  if (!handReady || !showStage || !result || result.handCount === 0 || !result.screenPoint) {
    hideHandVisuals();
    if (pipOpen && handPipCanvas) {
      const ctx = handPipCanvas.getContext("2d");
      ctx.clearRect(0, 0, handPipCanvas.width, handPipCanvas.height);
    }
    return;
  }

  const x = result.screenPoint.x * window.innerWidth;
  const y = result.screenPoint.y * window.innerHeight;
  handCursorEl.classList.remove("hidden");
  handCursorEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

  const prog = result.holdProgress || 0;
  handCursorProgressEl.style.strokeDashoffset = String(
    RING_CIRCUMFERENCE * (1 - clampVal(prog, 0, 1))
  );

  let label = "";
  if (currentStage === "GIFT") {
    label = result.handCount >= 2 ? "🙌 向两侧推开" : "🎀 向右拉丝带";
  } else if (result.candidateGesture === "FIST") {
    label = prog >= 1 ? "🎄 已聚拢" : "✊ 保持聚树…";
  } else if (result.candidateGesture === "OK") {
    label = prog >= 1 ? "🖼️ 切换照片" : "👌 保持看照…";
  } else if (result.gesture === "WAVE") {
    label = treeStage?.mode === "FOCUS" ? "👋 下一张" : "✨ 散成繁星";
  } else if (result.gesture === "PALM") {
    label = "🖐️ 旋转";
  }
  handCursorLabelEl.textContent = label;

  if (pipOpen && handPipCanvas && result.landmarks2D) {
    const ctx = handPipCanvas.getContext("2d");
    const w = handPipCanvas.width;
    const h = handPipCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const pts = result.landmarks2D;
    ctx.strokeStyle = "rgba(240, 207, 133, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const [a, b] of HAND_BONE_LINKS) {
      ctx.moveTo(pts[a].x * w, pts[a].y * h);
      ctx.lineTo(pts[b].x * w, pts[b].y * h);
    }
    ctx.stroke();

    ctx.fillStyle = "#fff4d4";
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x * w, pts[i].y * h, i === 9 ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

async function initVisionAsync(forceRetry = false, requestAudio = true) {
  if (cameraInitRunning) return;
  if (cameraInitStarted && !forceRetry) return;
  cameraInitStarted = true;
  cameraInitRunning = true;

  setVisionStatus("📷 请求权限…", false);
  try {
    const v = await ensureVision();
    // 与摄像头授权/启动完全并行加载手势模型，避免串行等待
    const handWarmPromise = v.initHandLandmarker();
    const res = await v.initCamera(false, requestAudio);
    if (audio.started && !audio.muted) {
      audio.resumeIfNeeded();
      setTimeout(() => {
        if (audio.started && !audio.muted) audio.resumeIfNeeded();
      }, 260);
    }
    cameraAvailable = res.ok;
    if (res.ok) {
      webcamEl.style.transform = v.facingMode === "user" ? "scaleX(-1)" : "none";
      btnCameraSwitch.classList.remove("hidden");
      if (currentStage === "SCARF" && scarfStage) {
        scarfStage.enableArCamera();
        refreshScarfControls();
      }

      if (!v.handLandmarker) {
        setVisionStatus("✋ 加载手势模型…", false);
      }
      handReady = await handWarmPromise;
      if (handReady) {
        setVisionStatus("✋ 手势就绪", true);
        setTimeout(() => ensureFaceLandmarker(), 1500);
      } else {
        setVisionStatus("📷 AR 就绪（手势离线）", false);
      }
      if (currentStage === "TREE" || currentStage === "FREE_PLAY") {
        refreshTreeControls();
      } else if (currentStage === "GIFT") {
        setBanner(
          handReady
            ? "双手推开或单手向右拉丝带，也可滑动屏幕拆开礼物"
            : "向右滑动丝带，或横向滑动屏幕拆开礼物"
        );
      }
    } else {
      const permissionDenied = res.reason === "denied";
      setVisionStatus(permissionDenied ? "📷 摄像头未授权" : "📷 摄像头不可用", false);
      if (currentStage === "TREE" || currentStage === "FREE_PLAY") {
        setBanner(
          permissionDenied
            ? "摄像头未授权，仍可用触摸/鼠标操作圣诞树；点击顶部摄像头按钮可重试"
            : "摄像头暂不可用，仍可用触摸/鼠标操作；点击顶部摄像头按钮可重试"
        );
        refreshTreeControls();
      }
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
  faceLoadPromise = ensureVision()
    .then((v) => v.initFaceLandmarker())
    .then((ok) => {
      faceReady = ok;
      faceLoadPromise = null;
    })
    .catch(() => {
      faceLoadPromise = null;
    });
}

function setGiftProgress(p) {
  if (!giftStage) return;
  const clamped = Math.max(0, Math.min(1, p));
  unwrapProgress = clamped;
  unwrapFill.style.width = `${Math.round(clamped * 100)}%`;
  giftStage.setProgress(clamped);

  if (!giftStage.opened && clamped > 0.02) {
    audio.setBgmDucking(1 - clamped * 0.42, 0.14);
  }

  if (giftStage.opened && !unwrapAudioPlayed) {
    unwrapAudioPlayed = true;
    audio.playUnwrap();
    audio.switchTrack("birthday", 1.8);
    unwrapHandle.textContent = "✨ 礼物已开启 · 生日快乐…";
    setBanner("金光绽放，《生日快乐歌》随星光为你响起…");
  }
}

function refreshTreeControls() {
  if ((currentStage !== "TREE" && currentStage !== "FREE_PLAY") || !treeStage) return;
  const tree = treeStage;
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
    createControlButton("＋ 照片", async () => {
      await ensurePhotoStore();
      renderPhotoManagerGrid();
      photoModal.classList.remove("hidden");
    }, true)
  );

  if (currentStage === "TREE") {
    hudControls.appendChild(createControlButton("去许愿 →", () => setStage("WISH")));
  } else {
    hudControls.appendChild(
      createControlButton("戴上围巾试一试", () => setStage("SCARF"), true)
    );
    hudControls.appendChild(
      createControlButton("重读信件", () => setStage("LETTER"), true)
    );
    hudControls.appendChild(createControlButton("重新播放", () => resetAndReplay()));
  }

  if (tree.mode === "FOCUS") {
    setBanner("轻触屏幕返回 · 轻挥手或点「下一张回忆」切换照片");
  } else if (currentStage === "TREE") {
    setBanner(
      handReady
        ? "🖐️ 移动手掌旋转 · 👋 快速往返挥手散繁星 · ✊ 握拳蓄力聚树 · 👌 OK 看照片"
        : "单指拖动旋转，双指缩放 · 轻触屏幕可放大回忆照片"
    );
  } else {
    setBanner(
      handReady
        ? "自由欣赏：🖐️ 移动手掌旋转 · 👋 往返挥手散繁星 · ✊ 握拳聚树 · 👌 OK 看照片"
        : "自由欣赏时光：拖动旋转、双指缩放圣诞树与星空"
    );
  }
}

function refreshScarfControls() {
  if (currentStage !== "SCARF" || !scarfStage) return;
  const scarf = scarfStage;
  hudControls.innerHTML = "";

  hudControls.appendChild(
    createControlButton("拍一张", () => {
      audio.playShutter();
      renderFrame();
      const dataUrl = scarf.capturePolaroid(
        webcamEl,
        renderer.domElement,
        vision ? vision.facingMode === "user" : true
      );
      polaroidImg.src = dataUrl;
      btnDownloadPolaroid.href = dataUrl;
      polaroidModal.classList.remove("hidden");
    })
  );

  // 3 款冬日羊绒配色快捷胶囊
  const activeStyle = scarf.getStyle();
  SCARF_STYLE_OPTIONS.forEach((opt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `gold-btn ghost scarf-style-pill${activeStyle === opt.key ? " is-active" : ""}`;
    const dot = document.createElement("span");
    dot.className = "swatch-dot";
    dot.style.backgroundColor = opt.swatch;
    const text = document.createElement("span");
    text.textContent = opt.label;
    btn.append(dot, text);
    btn.addEventListener("click", () => {
      scarf.setStyle(opt.key);
      audio.playSparkle();
      refreshScarfControls();
    });
    hudControls.appendChild(btn);
  });

  if (cameraAvailable) {
    if (scarf.phase !== "INTRO") {
      const toggleText = scarf.phase === "AR" ? "切换 3D 礼盒橱窗" : "开启 AR 试戴";
      hudControls.appendChild(
        createControlButton(
          toggleText,
          () => {
            const next = scarf.toggleArOrShowcase();
            setBanner(
              next === "AR"
                ? "把脸对准镜头即可佩戴围巾 · 单指拖动 / 双指缩放微调"
                : "为你展开礼盒羊绒围巾 · 左右拖动旋转细看织唛"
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
        "📷 开启摄像头 / AR 试戴",
        async () => {
          await initVisionAsync(true, false);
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
  audio.setBgmDucking(1.0, 0.18);
  if (santaStage) santaStage.exit();
  if (wishStage) wishStage.exit();
  if (giftStage) giftStage.exit();
  if (scarfStage) scarfStage.exit();

  hideHandVisuals();
  unwrapBar.classList.add("hidden");
  blowMeterWrap.classList.add("hidden");
  blowMeterFill.style.width = "0%";
  polaroidModal.classList.add("hidden");
  photoModal.classList.add("hidden");
  letterOverlay.classList.add("hidden");
  webcamEl.classList.remove("ar-visible");
  hudControls.innerHTML = "";
}

function startRenderLoop() {
  if (loopRunning) return;
  loopRunning = true;
  lastFrameTime = performance.now();
  rafId = requestAnimationFrame(animate);
}

function stopRenderLoop() {
  loopRunning = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export async function setStage(nextStage) {
  if (!STAGES.includes(nextStage)) return;
  const transitionId = ++stageTransitionToken;

  exitAllStages();
  currentStage = nextStage;
  updateStagePills(nextStage);

  if (nextStage === "OPENING") {
    openingScreen.classList.remove("hidden");
    topHud.classList.add("hidden");
    bottomHud.classList.add("hidden");
    if (treeStage) treeStage.setVisible(false);
    setBanner("");
    stopRenderLoop();
    return;
  }

  openingScreen.classList.add("hidden");
  topHud.classList.remove("hidden");
  bottomHud.classList.remove("hidden");

  // 根据所处阶段同步圣诞曲 / 生日曲
  if (nextStage === "SCARF" || nextStage === "LETTER" || nextStage === "FREE_PLAY") {
    audio.switchTrack("birthday", 1.5);
  } else {
    audio.switchTrack("christmas", 1.2);
  }

  await ensureEngineReady();
  if (transitionId !== stageTransitionToken) return;
  startRenderLoop();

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

    // 在雪橇开场期间仅兜底预热手势模型与圣诞树（避免提前构建后续重幕抢占首屏性能）
    setTimeout(() => {
      if (currentStage !== "OPENING") {
        ensureVision().then((v) => v.warmupHandLandmarker()).catch(() => {});
        ensureTreeStage().catch(() => {});
      }
    }, 180);
  } else if (nextStage === "TREE") {
    const tree = await ensureTreeStage();
    if (transitionId !== stageTransitionToken) return;
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.startGrowth();
    treeRotation.x = 0;
    treeRotation.y = 0;
    cameraTargetZ = getBaseCameraZ("TREE");
    audio.playSparkle();
    refreshTreeControls();
    if (!cameraAvailable && !cameraInitRunning) {
      initVisionAsync(false, false);
    }
    setTimeout(() => {
      if (currentStage === "TREE") ensureWishStage().catch(() => {});
    }, 2500);
  } else if (nextStage === "WISH") {
    const [tree, wish] = await Promise.all([ensureTreeStage(), ensureWishStage()]);
    if (transitionId !== stageTransitionToken) return;
    tree.setVisible(true);
    tree.setMode("TREE");
    tree.setStarVisible(false);
    treeRotation.x = 0;
    cameraTargetZ = getBaseCameraZ("WISH");
    setTimeout(() => {
      if (currentStage === "WISH") ensureGiftStage().catch(() => {});
    }, 800);

    blowMeterWrap.classList.remove("hidden");
    blowMeterFill.style.width = "0%";
    setBanner("闭上眼睛许个愿吧；可授权麦克风吹气，也可轻触蜡烛熄灭");
    hudControls.appendChild(createControlButton("吹灭蜡烛", () => wish.extinguish()));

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

    audio
      .startMicBlowDetector(
        () => wish.extinguish(),
        (energy) => {
          wish.setBlowEnergy(energy);
          blowMeterFill.style.width = `${Math.round(energy * 100)}%`;
        }
      )
      .then((micOk) => {
        if (micOk && currentStage === "WISH" && !wish.extinguished) {
          setBanner("对着麦克风吹气，或轻触蜡烛熄灭");
        } else if (!micOk && currentStage === "WISH" && !wish.extinguished) {
          blowMeterWrap.classList.add("hidden");
          setBanner("未启用麦克风；轻触蜡烛或点击按钮即可继续");
        }
      });
  } else if (nextStage === "GIFT") {
    const [tree, gift] = await Promise.all([ensureTreeStage(), ensureGiftStage()]);
    if (transitionId !== stageTransitionToken) return;
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.setMode("STARS");
    cameraTargetZ = getBaseCameraZ("GIFT");
    setTimeout(() => {
      if (currentStage === "GIFT") ensureScarfStage().catch(() => {});
    }, 400);

    unwrapProgress = 0;
    unwrapAudioPlayed = false;
    twoHandBaseline = null;
    unwrapFill.style.width = "0%";
    unwrapHandle.textContent = "🎀 向右拖动丝带拆开";
    unwrapBar.classList.remove("hidden");

    setBanner(
      handReady
        ? "双手推开或单手向右拉丝带，也可滑动屏幕拆开礼物"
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
    const [tree, scarf] = await Promise.all([ensureTreeStage(), ensureScarfStage()]);
    if (transitionId !== stageTransitionToken) return;
    tree.setVisible(true);
    tree.setStarVisible(true);
    tree.setMode("TREE");
    cameraTargetZ = getBaseCameraZ("SCARF");

    setBanner("一条为你织好的冬日羊绒围巾正在从礼盒飞出…");
    ensureFaceLandmarker();

    scarf.enter({
      cameraAvailable,
      onPhaseChange: (phase) => {
        if (currentStage !== "SCARF") return;
        if (phase === "AR") {
          setBanner("对准镜头即可佩戴围巾 · 单指拖动 / 双指缩放微调");
        } else if (phase === "AR_FALLBACK") {
          setBanner("暂未锁定人脸：可对准镜头，或直接单指拖动 / 双指缩放围巾后拍照");
        } else {
          setBanner("为你展开礼盒羊绒围巾 · 左右拖动旋转细看织唛");
        }
        refreshScarfControls();
      }
    });
  } else if (nextStage === "LETTER") {
    const tree = await ensureTreeStage();
    if (transitionId !== stageTransitionToken) return;
    tree.setVisible(true);
    tree.setStarVisible(false);
    tree.setMode("STARS");
    cameraTargetZ = getBaseCameraZ("LETTER");
    setBanner("");
    startLetterReveal();
  } else if (nextStage === "FREE_PLAY") {
    const tree = await ensureTreeStage();
    if (transitionId !== stageTransitionToken) return;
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
btnPhotoManager.addEventListener("click", async () => {
  if (!photoUploadEnabled) return;
  await ensurePhotoStore();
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
  try {
    const store = await ensurePhotoStore();
    await store.clearSavedPhotos();
    savedPhotos = [];
    syncTreePhotos();
    setBanner("已清空自选照片，恢复默认纪念卡片");
  } catch {
    setBanner("清理照片失败，请刷新页面后重试");
  }
});

fileInput.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  fileInput.value = "";
  if (!files.length) return;

  const store = await ensurePhotoStore();
  const room = MAX_UPLOADED_PHOTOS - savedPhotos.length;
  if (room <= 0) {
    setBanner(`最多添加 ${MAX_UPLOADED_PHOTOS} 张照片，请先删除一些再添加`);
    return;
  }
  const acceptedFiles = files.slice(0, room);
  let added = 0;
  let failed = 0;
  for (const file of acceptedFiles) {
    try {
      const dataUrl = await store.compressImageFile(file, 1024, 0.85);
      const saved = await store.savePhoto(dataUrl, file.name);
      if (!saved.persisted) {
        failed++;
        continue;
      }
      savedPhotos.push(saved);
      added++;
    } catch {
      failed++;
    }
  }

  if (added > 0) {
    syncTreePhotos();
    audio.playSparkle();
    const skipped = files.length - acceptedFiles.length;
    const messages = [`已添加 ${added} 张回忆照片到圣诞树上`];
    if (skipped) messages.push(`因最多 ${MAX_UPLOADED_PHOTOS} 张限制，跳过 ${skipped} 张`);
    if (failed) messages.push(`${failed} 张保存失败，请检查图片格式或浏览器存储空间`);
    setBanner(messages.join("；"));
  } else if (failed) {
    setBanner("照片未能保存，请检查图片格式或浏览器存储空间后重试");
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
  const v = await ensureVision();
  const res = await v.switchCamera();
  cameraAvailable = res.ok;
  if (res.ok) {
    webcamEl.style.transform = v.facingMode === "user" ? "scaleX(-1)" : "none";
  }
});

btnVisionStatus.addEventListener("click", () => {
  if (!cameraAvailable || !handReady) {
    initVisionAsync(true, false);
    return;
  }
  pipOpen = !pipOpen;
  handPipEl.classList.toggle("hidden", !pipOpen);
});

if (btnClosePip) {
  btnClosePip.addEventListener("click", () => {
    pipOpen = false;
    handPipEl.classList.add("hidden");
  });
}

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

// Opening start button：同步解锁双段音频并进入体验
function handleStartExperience(e) {
  if (e && e.type === "touchend") {
    e.preventDefault();
  }
  if (hasStarted) return;
  hasStarted = true;

  const targetStage = initialOverrideStage || "SANTA";
  const initialTrack =
    targetStage === "SCARF" || targetStage === "LETTER" ? "birthday" : "christmas";
  audio.unlock(initialTrack);
  updateMuteButton();
  setStage(targetStage);
  // 在点击开启的同一次用户手势内补发摄像头+麦克风合并授权（页面加载时已拿到就跳过）
  if (!cameraAvailable && !cameraInitRunning) {
    initVisionAsync(true, true);
  }
}

btnStart.disabled = false;
btnStart.textContent = "轻触开启";
btnStart.addEventListener("click", handleStartExperience);
btnStart.addEventListener("touchend", handleStartExperience, { passive: false });

// 后台切回前台时暂停/恢复渲染与 iOS 音频
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    stopRenderLoop();
  } else if (currentStage !== "OPENING") {
    audio.resumeIfNeeded();
    if (renderer) startRenderLoop();
  }
});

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

  if ((currentStage !== "TREE" && currentStage !== "FREE_PLAY") || !treeStage) return;
  const tree = treeStage;

  if (tree.mode === "FOCUS") {
    tree.setMode("TREE");
    audio.playSparkle();
    refreshTreeControls();
    return;
  }

  tree.growing = false;
  tree.growthProgress = 1;

  if (raycaster && pointerNdc && renderer && camera) {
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
  }

  tree.focusNextPhoto();
  audio.playSparkle();
  refreshTreeControls();
}

const resumeAudioOnGesture = () => {
  if (audio.started && !audio.muted) {
    audio.resumeIfNeeded();
  }
};
document.addEventListener("pointerdown", resumeAudioOnGesture, { passive: true });
document.addEventListener("touchend", resumeAudioOnGesture, { passive: true });
document.addEventListener("click", resumeAudioOnGesture, { passive: true });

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
    treeRotation.x = clampVal(treeRotation.x + dy * 0.0045, -0.55, 0.55);
  } else if (currentStage === "GIFT") {
    const deltaProgress = Math.abs(dx) / Math.max(220, window.innerWidth * 0.42);
    setGiftProgress(unwrapProgress + deltaProgress);
  } else if (currentStage === "SCARF" && scarfStage) {
    if (scarfStage.isCameraPreviewActive()) {
      scarfStage.nudgeArScarf(dx * 0.032, -dy * 0.032);
    } else if (scarfStage.phase === "SHOWCASE") {
      scarfStage.rotateShowcase(dx);
    }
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

window.addEventListener("resize", () => {
  if (!renderer || !camera || !composer || !bloomPass) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  cameraTargetZ = clampCameraZoom(getBaseCameraZ());
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
});

// Vision & gesture processing per frame（30ms 节流 + One-Euro + 蓄力光标）
function processVisionFrame(now) {
  if (!vision || !vision.isVideoReady()) return;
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
    hideHandVisuals();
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

    updateHandVisuals(lastHandResult);

    if (lastHandResult.gesture !== "NONE") {
      const gestureNameMap = {
        WAVE: "往返挥手✨",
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
      if (lastHandResult.gesture === "WAVE" && now - lastGestureActionAt > 850) {
        lastGestureActionAt = now;
        if (treeStage.mode === "FOCUS") {
          treeStage.focusNextPhoto();
        } else {
          treeStage.setMode("STARS");
        }
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.confirmedGesture === "FIST" && now - lastGestureActionAt > 450) {
        lastGestureActionAt = now;
        treeStage.setMode("TREE");
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.confirmedGesture === "OK" && now - lastGestureActionAt > 450) {
        lastGestureActionAt = now;
        treeStage.setMode(treeStage.mode === "FOCUS" ? "TREE" : "FOCUS");
        audio.playSparkle();
        refreshTreeControls();
      } else if (lastHandResult.gesture === "PALM" && lastHandResult.palmDelta && !isPointerDown) {
        lastHandPalmAt = now;
        const vx = clampVal((lastHandResult.palmDelta.x * 3.8) / 0.032, -8, 8);
        const vy = clampVal((lastHandResult.palmDelta.y * 1.35) / 0.032, -4, 4);
        handVelY = handVelY * 0.45 + vx * 0.55;
        handVelX = handVelX * 0.45 + vy * 0.55;
      }
    } else if (currentStage === "GIFT") {
      if (lastHandResult.twoHandsDistance !== null) {
        if (twoHandBaseline === null) {
          twoHandBaseline = Math.min(lastHandResult.twoHandsDistance, 0.24);
        }
        const mapped = (lastHandResult.twoHandsDistance - twoHandBaseline) / 0.36;
        setGiftProgress(Math.max(unwrapProgress, mapped));
      } else if (lastHandResult.handCount === 1 && lastHandResult.palmDelta?.x > 0.006) {
        // 单手向右滑拉丝带（回手不倒退进度）
        setGiftProgress(unwrapProgress + lastHandResult.palmDelta.x * 0.72);
      }
    }
  } else {
    hideHandVisuals();
  }
}

// Render helper respecting critical AR alpha rule
function renderFrame() {
  if (!renderer || !scene || !camera || !composer) return;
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
  if (!loopRunning) return;
  rafId = requestAnimationFrame(animate);

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

  if (!renderer || !camera) return;

  camera.position.z += (cameraTargetZ - camera.position.z) * Math.min(1, dt * 6);
  camera.lookAt(0, DEFAULT_CAMERA_POS.y, 0);

  processVisionFrame(now);

  if (currentStage === "SANTA" && santaStage) {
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
      treeRotation.x = clampVal(treeRotation.x + handVelX * dt, -0.55, 0.55);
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
      `cam: ${cameraAvailable ? vision?.facingMode : "off"}`,
      `handReady: ${handReady} | hands: ${lastHandResult.handCount} (${lastHandResult.gesture})`,
      `faceReady: ${faceReady} | face: ${Boolean(lastFaceResult?.detected)}`,
      `scarfPhase: ${scarfStage?.phase || "-"} | style: ${scarfStage?.getStyle() || "-"}`,
      `treeMode: ${treeStage?.mode || "-"} | camZ: ${camera.position.z.toFixed(1)}`,
      `unwrap: ${(unwrapProgress * 100).toFixed(0)}% | blow: ${((wishStage?.blowEnergy || 0) * 100).toFixed(0)}%`
    ].join("\n");
  }
}

// 一进入页面立即请求摄像头 + 麦克风合并授权（恢复 ac35aaa 的提速修复），并与授权并行加载手势模型；
// 3D 渲染核心错峰静默预热，不阻塞首屏点击
if (initialOverrideStage) {
  setStage(initialOverrideStage);
  initVisionAsync(false, true);
} else {
  initVisionAsync(false, true);
  setTimeout(() => {
    ensureEngineReady()
      .then(() => ensureTreeStage())
      .then(() => {
        if (renderer && scene && camera) {
          renderer.compile(scene, camera);
        }
      })
      .catch(() => {});
  }, 60);
}
