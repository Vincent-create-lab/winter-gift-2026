import * as THREE from "three";

export const SCARF_STYLES = {
  camel: {
    key: "camel",
    label: "暖驼格纹",
    swatch: "#d4b080",
    baseStops: ["#dfc095", "#d5b182", "#caa270"],
    darkCheck: "rgba(174, 128, 74, 0.22)",
    triStripe: "rgba(255, 251, 245, 0.56)",
    fineAccent: "rgba(255, 253, 249, 0.34)",
    fringeColor: 0xefe4d2,
    patchBg: "#eef0f3",
    patchBorder: "rgba(150, 160, 178, 0.65)",
    patchInk: "#1b3270",
    patchCrest: "#1b3270"
  },
  burgundy: {
    key: "burgundy",
    label: "圣诞酒红",
    swatch: "#7c1d28",
    baseStops: ["#8c222e", "#761823", "#5d1019"],
    darkCheck: "rgba(20, 48, 30, 0.44)",
    triStripe: "rgba(248, 238, 224, 0.44)",
    fineAccent: "rgba(232, 198, 126, 0.52)",
    fringeColor: 0xead8c4,
    patchBg: "#f2ece2",
    patchBorder: "rgba(168, 134, 82, 0.72)",
    patchInk: "#66141e",
    patchCrest: "#7d202b"
  },
  oatmeal: {
    key: "oatmeal",
    label: "静奢燕麦",
    swatch: "#e2d7c5",
    baseStops: ["#efe7da", "#e5dac7", "#d9cbb4"],
    darkCheck: "rgba(156, 132, 102, 0.2)",
    triStripe: "rgba(255, 253, 249, 0.66)",
    fineAccent: "rgba(148, 120, 86, 0.32)",
    fringeColor: 0xf5efe4,
    patchBg: "#ebe4d8",
    patchBorder: "rgba(148, 126, 98, 0.68)",
    patchInk: "#4d3822",
    patchCrest: "#6b4f32"
  }
};

// 柔和圆形光斑贴图（用于雪花、星尘、烟花、烛光光晕）
export function createGlowTexture(innerHex = "#ffffff", midHex = "#ffdca8") {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, midHex);
  grad.addColorStop(0.65, "rgba(255, 220, 168, 0.16)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCandyCaneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffaf2";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#981624";
  ctx.beginPath();
  for (let i = -128; i < 256; i += 32) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 128);
    ctx.lineTo(i + 16, 128);
    ctx.lineTo(i - 16, 0);
  }
  ctx.fill();
  ctx.strokeStyle = "#e8c574";
  ctx.lineWidth = 2.5;
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
}

let cachedCashmereTile = null;

function getCashmereNapPattern(ctx) {
  if (cachedCashmereTile) {
    return ctx.createPattern(cachedCashmereTile, "repeat");
  }
  const tile = document.createElement("canvas");
  tile.width = 48;
  tile.height = 48;
  const tctx = tile.getContext("2d");

  tctx.strokeStyle = "rgba(255, 250, 242, 0.08)";
  tctx.lineWidth = 1;
  for (let i = -48; i < 96; i += 8) {
    tctx.beginPath();
    tctx.moveTo(i, 48);
    tctx.lineTo(i + 48, 0);
    tctx.stroke();
  }
  tctx.strokeStyle = "rgba(95, 62, 32, 0.05)";
  for (let i = -48; i < 96; i += 8) {
    tctx.beginPath();
    tctx.moveTo(i, 0);
    tctx.lineTo(i + 48, 48);
    tctx.stroke();
  }

  for (let i = 0; i < 160; i++) {
    const x = (i * 29) % 48;
    const y = (i * 17) % 48;
    tctx.fillStyle = i % 2 === 0 ? "rgba(255,252,246,0.04)" : "rgba(70,42,18,0.035)";
    tctx.fillRect(x, y, 2, 1);
  }

  cachedCashmereTile = tile;
  return ctx.createPattern(tile, "repeat");
}

function createCashmereBumpTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  ctx.lineWidth = 1.5;
  for (let i = -size; i < size * 2; i += 6) {
    ctx.strokeStyle = i % 12 === 0 ? "rgba(225, 225, 225, 0.36)" : "rgba(50, 50, 50, 0.32)";
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  for (let i = -size; i < size * 2; i += 10) {
    ctx.strokeStyle = "rgba(185, 185, 185, 0.2)";
    ctx.beginPath();
    ctx.moveTo(i, size);
    ctx.lineTo(i + size, 0);
    ctx.stroke();
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const jitter = ((seed >>> 24) - 128) * 0.24;
    const v = Math.max(0, Math.min(255, data[i] + jitter));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  return tex;
}

// 矢量精绘跃马扬旗骑士剪影刺绣徽章（对标实拍织唛质感）
export function drawEquestrianCrest(ctx, cx, cy, scale = 1, inkColor = "#1b3270") {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = inkColor;
  ctx.strokeStyle = inkColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. 跃马身躯、马衣披风与昂首脖颈（朝左腾跃）
  ctx.beginPath();
  ctx.moveTo(-26, -8); // 胸前
  ctx.quadraticCurveTo(-30, -24, -40, -30); // 脖颈前缘
  ctx.quadraticCurveTo(-48, -32, -52, -23); // 马嘴鼻梁
  ctx.quadraticCurveTo(-45, -18, -40, -20); // 下颌
  ctx.quadraticCurveTo(-36, -12, -32, -3);
  ctx.quadraticCurveTo(-24, 14, -4, 12); // 腹部/披风下摆
  ctx.quadraticCurveTo(16, 16, 30, 8); // 马衣后摆
  ctx.quadraticCurveTo(36, -4, 24, -12); // 臀部
  ctx.quadraticCurveTo(8, -14, -14, -11); // 背部
  ctx.closePath();
  ctx.fill();

  // 马耳与鬃毛刺绣细节
  ctx.beginPath();
  ctx.moveTo(-42, -30);
  ctx.lineTo(-40, -37);
  ctx.lineTo(-37, -30);
  ctx.closePath();
  ctx.fill();

  // 前蹄凌空跃起（两前腿）
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(-26, 2);
  ctx.quadraticCurveTo(-44, 6, -50, 19);
  ctx.moveTo(-21, 5);
  ctx.quadraticCurveTo(-34, 14, -36, 28);
  ctx.stroke();

  // 后蹄蹬地（两后腿）
  ctx.beginPath();
  ctx.moveTo(22, 6);
  ctx.quadraticCurveTo(38, 16, 44, 30);
  ctx.moveTo(15, 8);
  ctx.quadraticCurveTo(26, 20, 27, 32);
  ctx.stroke();

  // 飞扬马尾
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(31, -6);
  ctx.bezierCurveTo(46, -12, 52, 2, 46, 13);
  ctx.stroke();

  // 2. 骑士身躯、头盔羽饰
  ctx.beginPath();
  ctx.moveTo(-10, -11);
  ctx.lineTo(-6, -34);
  ctx.lineTo(5, -34);
  ctx.lineTo(8, -11);
  ctx.closePath();
  ctx.fill();

  // 头盔
  ctx.beginPath();
  ctx.arc(-1, -41, 6.2, 0, Math.PI * 2);
  ctx.fill();
  // 头盔羽饰
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(2, -46);
  ctx.quadraticCurveTo(13, -49, 17, -41);
  ctx.stroke();

  // 3. 长枪斜指前方 + 右侧随风舒展三角旗帜
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-54, -42);
  ctx.lineTo(38, -2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(6, -16);
  ctx.quadraticCurveTo(26, -24, 48, -16);
  ctx.quadraticCurveTo(36, -6, 46, 2);
  ctx.quadraticCurveTo(26, -2, 10, -14);
  ctx.closePath();
  ctx.fill();

  // 旗帜与马衣微弱刺绣针脚高光线
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.quadraticCurveTo(4, 8, 22, 3);
  ctx.moveTo(18, -16);
  ctx.lineTo(37, -14);
  ctx.stroke();

  ctx.restore();
}

// 绘制实拍同款 45° 三线暖驼羊绒格纹与竖版冷白织唛贴标
function paintScarfCanvas(
  canvas,
  { img = null, monogram = "Forever · 2026", style = "camel", withPatch = false, seamless = false }
) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const palette = SCARF_STYLES[style] || SCARF_STYLES.camel;

  if (img) {
    const ratio = Math.max(W / img.width, H / img.height);
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    const pat = getCashmereNapPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    // 1. 温暖饼干驼/酒红/燕麦底色
    const baseGrad = ctx.createLinearGradient(0, 0, W, H);
    baseGrad.addColorStop(0, palette.baseStops[0]);
    baseGrad.addColorStop(0.5, palette.baseStops[1]);
    baseGrad.addColorStop(1, palette.baseStops[2]);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. 45° 斜向三道奶白大格纹（seamless 时采用可无缝平铺周期，panel 时按 768 宽精确等比）
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.PI / 4);
    const span = Math.ceil(Math.hypot(W, H) * 1.25);
    const step = seamless ? W / (2 * Math.SQRT2) : 272 * (W / 768);

    // 柔和深色暗格宽带
    ctx.fillStyle = palette.darkCheck;
    for (let x = -span; x < span; x += step) {
      ctx.fillRect(x - step * 0.08, -span, step * 0.16, span * 2);
      ctx.fillRect(-span, x - step * 0.08, span * 2, step * 0.16);
    }

    // 三道平行奶白条纹组（交叉处呈现 3×3 亮白交织格）
    const sw = step * 0.068;
    const gap = step * 0.115;
    const center = step * 0.48;
    for (let x = -span; x < span; x += step) {
      ctx.fillStyle = palette.triStripe;
      [-gap, 0, gap].forEach((offset) => {
        const pos = x + center + offset - sw / 2;
        ctx.fillRect(pos, -span, sw, span * 2);
        ctx.fillRect(-span, pos, span * 2, sw);
      });

      // 中间道微弱高亮丝线增加羊绒编织层次
      ctx.fillStyle = palette.fineAccent;
      ctx.fillRect(x + center - sw * 0.18, -span, sw * 0.36, span * 2);
      ctx.fillRect(-span, x + center - sw * 0.18, span * 2, sw * 0.36);
    }
    ctx.restore();

    // 3. 羊绒斜纹 + 短纤维微噪质感
    const pat = getCashmereNapPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }

    // 4. 左右锁边轻微压暗，保留织物边缘立体感
    if (!seamless) {
      const selvedge = ctx.createLinearGradient(0, 0, W, 0);
      selvedge.addColorStop(0, "rgba(42, 24, 10, 0.18)");
      selvedge.addColorStop(0.035, "rgba(42, 24, 10, 0.03)");
      selvedge.addColorStop(0.5, "rgba(255, 252, 246, 0.04)");
      selvedge.addColorStop(0.965, "rgba(42, 24, 10, 0.03)");
      selvedge.addColorStop(1, "rgba(42, 24, 10, 0.18)");
      ctx.fillStyle = selvedge;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // 5. 右下角实拍同款「竖版冷白织唛贴标 + 宝蓝铭文 + 跃马骑士刺绣」
  if (withPatch) {
    const pw = Math.round(W * 0.242); // ~186 on 768
    const ph = Math.round(W * 0.342); // ~262 on 768 (竖版长方形)
    const px = Math.round(W * 0.56);
    const py = Math.round(H - ph - W * 0.085);

    ctx.save();
    ctx.shadowColor = "rgba(42, 24, 10, 0.24)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;

    ctx.fillStyle = palette.patchBg;
    ctx.beginPath();
    drawRoundedRect(ctx, px, py, pw, ph, 4);
    ctx.fill();

    ctx.shadowColor = "transparent";
    // 细微缎面织物斜纹
    const pat = getCashmereNapPattern(ctx);
    if (pat) {
      ctx.save();
      ctx.beginPath();
      drawRoundedRect(ctx, px, py, pw, ph, 4);
      ctx.clip();
      ctx.fillStyle = pat;
      ctx.fillRect(px, py, pw, ph);
      ctx.restore();
    }

    // 四周暗压框 + 左右两侧实拍同款竖向锁边针脚
    ctx.strokeStyle = palette.patchBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

    ctx.strokeStyle = "rgba(120, 130, 152, 0.55)";
    ctx.lineWidth = 1.4;
    for (let sy = py + 12; sy < py + ph - 10; sy += 9) {
      ctx.beginPath();
      ctx.moveTo(px + 2, sy);
      ctx.lineTo(px + 7, sy);
      ctx.moveTo(px + pw - 7, sy);
      ctx.lineTo(px + pw - 2, sy);
      ctx.stroke();
    }

    // 上方 1/4：深宝蓝大写衬线铭文
    const label = (monogram || "Forever · 2026").toUpperCase();
    ctx.fillStyle = palette.patchInk;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let fontSize = Math.round(pw * 0.115);
    ctx.font = `700 ${fontSize}px "Georgia", "Times New Roman", "Songti SC", serif`;
    while (fontSize > 10 && ctx.measureText(label).width > pw * 0.82) {
      fontSize -= 1;
      ctx.font = `700 ${fontSize}px "Georgia", "Times New Roman", "Songti SC", serif`;
    }
    ctx.fillText(label, px + pw / 2, py + ph * 0.22);

    // 极细分隔装饰线
    ctx.strokeStyle = palette.patchInk;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.22, py + ph * 0.34);
    ctx.lineTo(px + pw * 0.78, py + ph * 0.34);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 下方 2/3：深宝蓝跃马扬旗骑士刺绣徽章
    drawEquestrianCrest(
      ctx,
      px + pw / 2 + 2,
      py + ph * 0.66,
      pw / 150,
      palette.patchCrest
    );

    ctx.restore();
  }
}

// 返回无缝平铺格纹 (1024×1024) + 1:2 竖幅主片带竖版骑士织唛 (768×1536) + 凹凸贴图
export function createScarfTextures(
  optionsOrSrc = "",
  legacyMonogram = "Forever · 2026",
  legacyStyle = "camel"
) {
  const opts =
    typeof optionsOrSrc === "object" && optionsOrSrc !== null
      ? optionsOrSrc
      : { customSrc: optionsOrSrc, monogram: legacyMonogram, style: legacyStyle };

  let currentStyle = SCARF_STYLES[opts.style] ? opts.style : "camel";
  let currentImg = null;
  const monogram = opts.monogram || "Forever · 2026";

  const plaidCanvas = document.createElement("canvas");
  plaidCanvas.width = 1024;
  plaidCanvas.height = 1024;
  const plaidTex = new THREE.CanvasTexture(plaidCanvas);
  plaidTex.colorSpace = THREE.SRGBColorSpace;
  plaidTex.wrapS = THREE.RepeatWrapping;
  plaidTex.wrapT = THREE.RepeatWrapping;
  plaidTex.anisotropy = 4;

  const panelCanvas = document.createElement("canvas");
  panelCanvas.width = 768;
  panelCanvas.height = 1536;
  const panelTex = new THREE.CanvasTexture(panelCanvas);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  panelTex.wrapS = THREE.ClampToEdgeWrapping;
  panelTex.wrapT = THREE.ClampToEdgeWrapping;
  panelTex.anisotropy = 4;

  const bumpTex = createCashmereBumpTexture();

  const renderAll = () => {
    paintScarfCanvas(plaidCanvas, {
      img: currentImg,
      monogram,
      style: currentStyle,
      withPatch: false,
      seamless: true
    });
    paintScarfCanvas(panelCanvas, {
      img: currentImg,
      monogram,
      style: currentStyle,
      withPatch: true,
      seamless: false
    });
    plaidTex.needsUpdate = true;
    panelTex.needsUpdate = true;
  };

  const setCustomImage = (src) => {
    if (!src) {
      currentImg = null;
      renderAll();
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      currentImg = img;
      renderAll();
    };
    img.src = src;
  };

  const setStyle = (nextStyle) => {
    if (!SCARF_STYLES[nextStyle]) return;
    currentStyle = nextStyle;
    currentImg = null;
    renderAll();
  };

  renderAll();
  if (opts.customSrc) {
    setCustomImage(opts.customSrc);
  }

  return {
    plaidTex,
    panelTex,
    bumpTex,
    plaidCanvas,
    panelCanvas,
    setStyle,
    setCustomImage,
    getStyle: () => currentStyle
  };
}

export function createScarfTexture(customSrc = "", monogram = "Forever · 2026", style = "camel") {
  return createScarfTextures({ customSrc, monogram, style }).panelTex;
}

export function createMemoryCardTexture(title, subtitle, accent = "#e8c574") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#151a30");
  grad.addColorStop(1, "#080b15");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.strokeStyle = "rgba(240, 207, 133, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, 428, 428);

  ctx.fillStyle = accent;
  ctx.font = '500 44px "Songti SC", "Georgia", serif';
  ctx.textAlign = "center";
  ctx.fillText(title, 256, 228);

  ctx.fillStyle = "rgba(255, 242, 214, 0.82)";
  ctx.font = '400 24px "Songti SC", "Georgia", serif';
  ctx.fillText(subtitle, 256, 294);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
