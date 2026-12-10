import * as THREE from "three";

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

let cachedTwillPattern = null;

function getTwillPattern(ctx) {
  if (cachedTwillPattern) {
    return ctx.createPattern(cachedTwillPattern, "repeat");
  }
  const tile = document.createElement("canvas");
  tile.width = 16;
  tile.height = 16;
  const tctx = tile.getContext("2d");
  tctx.strokeStyle = "rgba(255, 250, 242, 0.08)";
  tctx.lineWidth = 1;
  tctx.beginPath();
  tctx.moveTo(0, 16);
  tctx.lineTo(16, 0);
  tctx.moveTo(-8, 8);
  tctx.lineTo(8, -8);
  tctx.moveTo(8, 24);
  tctx.lineTo(24, 8);
  tctx.stroke();

  tctx.strokeStyle = "rgba(120, 82, 42, 0.05)";
  tctx.beginPath();
  tctx.moveTo(0, 8);
  tctx.lineTo(8, 16);
  tctx.moveTo(8, 0);
  tctx.lineTo(16, 8);
  tctx.stroke();
  cachedTwillPattern = tile;
  return ctx.createPattern(tile, "repeat");
}

// 绘制精细驼色×奶白斜向经典羊绒格纹（512×512 极速绘制），可选在右下角下摆绘制米白织唛铭牌
function paintCamelCashmereCanvas(canvas, img = null, monogram = "Forever · 2026", withPatch = false) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const scale = W / 1024;

  if (img) {
    const ratio = Math.max(W / img.width, H / img.height);
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    // 1. 温暖驼色 / 燕麦米底色渐变
    const baseGrad = ctx.createLinearGradient(0, 0, W, H);
    baseGrad.addColorStop(0, "#dcc098");
    baseGrad.addColorStop(0.5, "#d6b384");
    baseGrad.addColorStop(1, "#cfa977");
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. 45° 斜向格纹编织（等比缩放至 512 画布）
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.PI / 4);
    const span = Math.ceil(Math.hypot(W, H) * 1.3);
    const step = 300 * scale;

    ctx.fillStyle = "rgba(176, 132, 82, 0.24)";
    for (let x = -span; x < span; x += step) {
      ctx.fillRect(x - 16 * scale, -span, 32 * scale, span * 2);
      ctx.fillRect(-span, x - 16 * scale, span * 2, 32 * scale);
    }

    for (let x = -span; x < span; x += step) {
      ctx.fillStyle = "rgba(251, 245, 236, 0.58)";
      ctx.fillRect(x + 92 * scale, -span, 30 * scale, span * 2);
      ctx.fillRect(x + 148 * scale, -span, 30 * scale, span * 2);
      ctx.fillRect(-span, x + 92 * scale, span * 2, 30 * scale);
      ctx.fillRect(-span, x + 148 * scale, span * 2, 30 * scale);

      ctx.fillStyle = "rgba(255, 251, 244, 0.72)";
      ctx.fillRect(x + 131 * scale, -span, 6 * scale, span * 2);
      ctx.fillRect(-span, x + 131 * scale, span * 2, 6 * scale);

      ctx.fillStyle = "rgba(255, 250, 242, 0.42)";
      ctx.fillRect(x + 68 * scale, -span, 7 * scale, span * 2);
      ctx.fillRect(x + 194 * scale, -span, 7 * scale, span * 2);
      ctx.fillRect(-span, x + 68 * scale, span * 2, 7 * scale);
      ctx.fillRect(-span, x + 194 * scale, span * 2, 7 * scale);
    }
    ctx.restore();

    // 3. 缓存 16×16 图案平铺羊绒斜纹质感（零循环开销）
    const pat = getTwillPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // 4. 参考图右下角下摆经典米白织唛贴标 + 深蓝精致字样/徽章
  if (withPatch) {
    const pw = Math.round(W * 0.25);
    const ph = Math.round(H * 0.145);
    const px = Math.round(W * 0.61);
    const py = Math.round(H * 0.765);

    ctx.save();
    ctx.shadowColor = "rgba(68, 44, 18, 0.24)";
    ctx.shadowBlur = 8 * scale;
    ctx.shadowOffsetY = 2;

    ctx.fillStyle = "#dfd9ce";
    ctx.beginPath();
    drawRoundedRect(ctx, px, py, pw, ph, Math.max(2, 4 * scale));
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(154, 140, 122, 0.85)";
    ctx.lineWidth = Math.max(1, 2.5 * scale);
    ctx.setLineDash([4 * scale, 3 * scale]);
    const inset = Math.round(7 * scale);
    ctx.strokeRect(px + inset, py + inset, pw - inset * 2, ph - inset * 2);
    ctx.setLineDash([]);

    ctx.fillStyle = "#16264a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.max(10, Math.round(pw * 0.11))}px "Georgia", "Songti SC", serif`;
    ctx.fillText(monogram, px + pw / 2, py + ph * 0.3);

    const cx = px + pw / 2;
    const cy = py + ph * 0.65;
    const r = 16 * scale;
    const d = 10 * scale;
    ctx.strokeStyle = "#2b4170";
    ctx.lineWidth = Math.max(1, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx - d, cy - d);
    ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d);
    ctx.lineTo(cx - d, cy + d);
    ctx.stroke();

    ctx.fillStyle = "#22345c";
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, 4 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// 返回双纹理：{ plaidTex (领圈/背面纯格纹), panelTex (主垂坠前片带右下角织唛标牌) }
export function createScarfTextures(customSrc = "", monogram = "Forever · 2026") {
  const plaidCanvas = document.createElement("canvas");
  plaidCanvas.width = 512;
  plaidCanvas.height = 512;
  const plaidTex = new THREE.CanvasTexture(plaidCanvas);
  plaidTex.colorSpace = THREE.SRGBColorSpace;
  plaidTex.wrapS = THREE.RepeatWrapping;
  plaidTex.wrapT = THREE.RepeatWrapping;

  const panelCanvas = document.createElement("canvas");
  panelCanvas.width = 512;
  panelCanvas.height = 512;
  const panelTex = new THREE.CanvasTexture(panelCanvas);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  panelTex.wrapS = THREE.ClampToEdgeWrapping;
  panelTex.wrapT = THREE.ClampToEdgeWrapping;

  const renderAll = (img = null) => {
    paintCamelCashmereCanvas(plaidCanvas, img, monogram, false);
    paintCamelCashmereCanvas(panelCanvas, img, monogram, true);
    plaidTex.needsUpdate = true;
    panelTex.needsUpdate = true;
  };

  renderAll(null);

  if (customSrc) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => renderAll(img);
    img.src = customSrc;
  }

  return { plaidTex, panelTex };
}

export function createScarfTexture(customSrc = "", monogram = "Forever · 2026") {
  return createScarfTextures(customSrc, monogram).panelTex;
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
