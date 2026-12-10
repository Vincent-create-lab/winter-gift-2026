import * as THREE from "three";

// 柔和圆形光斑贴图（用于雪花、星尘、烟花、烛光光晕，告别生硬像素点）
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

// 生成羊绒格纹围巾纹理 + 尾端金色绣字；若提供真实围巾照片则自动贴图并叠加织物光泽与绣字
export function createScarfTexture(customSrc = "", monogram = "Forever · 2026") {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;

  const paintPlaidAndEmbroidery = (img = null) => {
    if (img) {
      // 平铺或等比覆盖真实围巾照片
      const ratio = Math.max(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * ratio;
      const h = img.height * ratio;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    } else {
      // 酒红 + 奶白 + 香槟金经典羊绒格纹
      ctx.fillStyle = "#6c1625";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 奶白宽格纹条带
      ctx.fillStyle = "rgba(244, 232, 212, 0.85)";
      for (let x = 64; x < canvas.width; x += 256) {
        ctx.fillRect(x, 0, 56, canvas.height);
      }
      for (let y = 48; y < canvas.height; y += 256) {
        ctx.fillRect(0, y, canvas.width, 46);
      }

      // 深酒红交错阴影带
      ctx.fillStyle = "rgba(44, 7, 15, 0.35)";
      for (let x = 160; x < canvas.width; x += 256) {
        ctx.fillRect(x, 0, 32, canvas.height);
      }
      for (let y = 148; y < canvas.height; y += 256) {
        ctx.fillRect(0, y, canvas.width, 28);
      }

      // 香槟金细线提亮
      ctx.fillStyle = "rgba(232, 194, 114, 0.82)";
      for (let x = 56; x < canvas.width; x += 256) {
        ctx.fillRect(x, 0, 4, canvas.height);
        ctx.fillRect(x + 68, 0, 4, canvas.height);
      }
      for (let y = 40; y < canvas.height; y += 256) {
        ctx.fillRect(0, y, canvas.width, 4);
        ctx.fillRect(0, y + 58, canvas.width, 4);
      }
    }

    // 细腻斜纹羊绒织物颗粒感
    ctx.strokeStyle = "rgba(255, 250, 240, 0.055)";
    ctx.lineWidth = 1;
    for (let i = -512; i < canvas.width + 512; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 120, canvas.height);
      ctx.stroke();
    }

    // 尾端金色刺绣签名徽章（左右两段各留一处清晰绣字）
    const drawMonogramAt = (cx, cy) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = "rgba(35, 8, 14, 0.42)";
      ctx.strokeStyle = "rgba(245, 212, 138, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      drawRoundedRect(ctx, -140, -34, 280, 68, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'italic 600 30px "Songti SC", "Georgia", serif';
      ctx.fillStyle = "#fce6ac";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(240, 198, 110, 0.6)";
      ctx.shadowBlur = 10;
      ctx.fillText(monogram, 0, 2);
      ctx.restore();
    };

    drawMonogramAt(185, 256);
    drawMonogramAt(835, 256);
    tex.needsUpdate = true;
  };

  paintPlaidAndEmbroidery(null);

  if (customSrc) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => paintPlaidAndEmbroidery(img);
    img.src = customSrc;
  }

  return tex;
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
