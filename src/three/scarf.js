import * as THREE from "three";
import { createScarfTextures } from "../textures.js";

// 第 5 & 6 幕：驼色斜纹羊绒围巾绕树飘出 → 飞向镜头 → 前置摄像头竖屏 AR 时尚垂坠试戴（带米白织唛标与流苏）→ 拍立得纪念照
export class ScarfStage {
  constructor(scene, glowTexture, config) {
    this.scene = scene;
    this.glowTex = glowTexture;
    this.config = config;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    const { plaidTex, panelTex } = createScarfTextures(config.scarfTexture, config.scarfMonogram);
    this.plaidTex = plaidTex;
    this.panelTex = panelTex;

    this.phase = "INTRO"; // 'INTRO' | 'AR' | 'SHOWCASE'
    this.cameraAvailable = false;
    this.elapsed = 0;
    this.noFaceTimer = 0;
    this.arDetectedEver = false;
    this.fallbackNotified = false;
    this.trailParticles = [];

    // 允许用户在 AR 画面上手指微调围巾位置和大小
    this.manualOffsetX = 0;
    this.manualOffsetY = 0;
    this.manualScale = 1.0;

    this._buildShowcaseScarf();
    this._buildArNeckScarf();
  }

  _buildShowcaseScarf() {
    // 1) 绕树过场用飘带
    this.introGeo = new THREE.PlaneGeometry(10.8, 2.2, 48, 8);
    this.introBasePos = Float32Array.from(this.introGeo.attributes.position.array);
    const introMat = new THREE.MeshStandardMaterial({
      map: this.plaidTex,
      color: 0xa68f72,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    this.introScarf = new THREE.Mesh(this.introGeo, introMat);
    this.group.add(this.introScarf);

    // 2) 保底 3D 展示：竖直垂坠羊绒围巾主体（匹配参考图 1 竖向格纹+右下织唛+奶油流苏）
    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.visible = false;

    this.showcaseGeo = new THREE.PlaneGeometry(2.5, 7.6, 16, 36);
    this.showcaseBasePos = Float32Array.from(this.showcaseGeo.attributes.position.array);
    const panelMat = new THREE.MeshStandardMaterial({
      map: this.panelTex,
      color: 0xa68f72,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const showcaseMesh = new THREE.Mesh(this.showcaseGeo, panelMat);
    this.showcaseGroup.add(showcaseMesh);

    const fringeMat = new THREE.MeshStandardMaterial({ color: 0xafa390, roughness: 0.92, metalness: 0.0 });
    this.showcaseTassels = [];
    for (let i = -7; i <= 7; i++) {
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.017, 0.68, 6), fringeMat);
      tassel.position.set(i * 0.158, -4.12, 0);
      tassel.userData = { baseX: i * 0.158, phase: i * 0.45 };
      this.showcaseGroup.add(tassel);
      this.showcaseTassels.push(tassel);
    }

    this.group.add(this.showcaseGroup);
  }

  _buildArNeckScarf() {
    // AR 佩戴专用围巾：宽幅舒展羊绒披肩造型（肩部环绕宽披肩 + 右前展开宽格纹主片与织唛 + 左侧舒展斜搭片 + 饱满流苏）
    this.arGroup = new THREE.Group();
    this.arGroup.visible = false;

    const plaidMat = new THREE.MeshStandardMaterial({
      map: this.plaidTex,
      color: 0xd4c2a8,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const panelMat = new THREE.MeshStandardMaterial({
      map: this.panelTex,
      color: 0xd4c2a8,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide
    });

    // 1. 宽幅舒展绕肩披领（横跨双肩、柔和褶皱包裹锁骨）
    const shawlGeo = new THREE.PlaneGeometry(3.85, 1.35, 28, 12);
    const sPos = shawlGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const bx = sPos.getX(i);
      const by = sPos.getY(i);
      const u = (bx + 1.925) / 3.85;
      const v = (by + 0.675) / 1.35;
      const angle = (u - 0.5) * Math.PI * 0.92;
      const x = bx * 0.95;
      const z = Math.cos(angle) * 0.72 - 0.14 + Math.sin(v * Math.PI * 2.5) * 0.06;
      const y = by - Math.cos(angle) * 0.22 + Math.sin(v * Math.PI * 3.5) * 0.08;
      sPos.setXYZ(i, x, y, z);
    }
    shawlGeo.computeVertexNormals();
    const shawlMesh = new THREE.Mesh(shawlGeo, plaidMat);
    shawlMesh.position.set(0, 0.12, 0.28);
    shawlMesh.rotation.x = -0.22;
    this.arGroup.add(shawlMesh);

    const fringeMat = new THREE.MeshStandardMaterial({
      color: 0xefe3cf,
      roughness: 0.9,
      metalness: 0.0
    });

    // 2. 左侧肩部舒展垂片 + 14 根奶油流苏
    const leftGroup = new THREE.Group();
    leftGroup.position.set(-0.96, -1.5, 0.65);
    leftGroup.rotation.set(0.06, 0.08, 0.13);
    this.arGroup.add(leftGroup);

    this.backTailGeo = new THREE.PlaneGeometry(1.48, 2.5, 14, 22);
    this.backTailBase = Float32Array.from(this.backTailGeo.attributes.position.array);
    this.backTail = new THREE.Mesh(this.backTailGeo, plaidMat);
    leftGroup.add(this.backTail);

    this.arBackTassels = [];
    for (let i = 0; i < 14; i++) {
      const u = i / 13 - 0.5;
      const x = u * 1.52;
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.012, 0.38, 6), fringeMat);
      tassel.position.set(x, -1.42, 0.02);
      tassel.userData = { baseX: x, phase: i * 0.45 + 1.0 };
      leftGroup.add(tassel);
      this.arBackTassels.push(tassel);
    }

    // 3. 右前主垂坠宽幅格纹片（下摆自然外扩、织唛清晰展示）+ 18 根奶油流苏
    const frontGroup = new THREE.Group();
    frontGroup.position.set(0.42, -1.85, 0.95);
    frontGroup.rotation.set(0.04, -0.04, -0.05);
    this.arGroup.add(frontGroup);

    this.frontPanelGeo = new THREE.PlaneGeometry(1.9, 3.25, 18, 28);
    this.frontPanelBase = Float32Array.from(this.frontPanelGeo.attributes.position.array);
    this.frontPanel = new THREE.Mesh(this.frontPanelGeo, panelMat);
    frontGroup.add(this.frontPanel);

    this.arFrontTassels = [];
    for (let i = 0; i < 18; i++) {
      const u = i / 17 - 0.5;
      const x = u * 2.02;
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.013, 0.45, 6), fringeMat);
      tassel.position.set(x, -1.84, 0.02);
      tassel.userData = { baseX: x, phase: i * 0.42 };
      frontGroup.add(tassel);
      this.arFrontTassels.push(tassel);
    }

    this.group.add(this.arGroup);
  }

  enter({ cameraAvailable, onPhaseChange }) {
    this.cameraAvailable = Boolean(cameraAvailable);
    this.onPhaseChange = onPhaseChange;
    this.phase = "INTRO";
    this.elapsed = 0;
    this.noFaceTimer = 0;
    this.arDetectedEver = false;
    this.fallbackNotified = false;
    this.manualOffsetX = 0;
    this.manualOffsetY = 0;
    this.manualScale = 1.0;

    this.introScarf.visible = true;
    this.showcaseGroup.visible = false;
    this.arGroup.visible = false;
    this.arGroup.position.set(0, -1.9, 20);
    this.arGroup.scale.setScalar(2.15);
    this.arGroup.rotation.set(0, 0, 0);
    this.group.visible = true;
    this._clearTrail();
  }

  exit() {
    this.group.visible = false;
    this._clearTrail();
  }

  _clearTrail() {
    while (this.trailParticles.length) {
      const p = this.trailParticles.pop();
      this.group.remove(p);
      p.material.dispose();
    }
  }

  isCameraPreviewActive() {
    return this.group.visible && this.phase === "AR" && this.cameraAvailable;
  }

  isLiveArShowing() {
    return this.isCameraPreviewActive();
  }

  enableArCamera() {
    this.cameraAvailable = true;
    if (this.phase !== "INTRO") {
      this.phase = "AR";
      this.noFaceTimer = 0;
      this.fallbackNotified = false;
      this.introScarf.visible = false;
      this.showcaseGroup.visible = false;
      this.arGroup.visible = true;
      this.arGroup.position.set(this.manualOffsetX, -1.9 + this.manualOffsetY, 20);
      this.arGroup.scale.setScalar(2.15 * this.manualScale);
      if (this.onPhaseChange) this.onPhaseChange("AR");
    }
  }

  toggleArOrShowcase() {
    if (!this.cameraAvailable || this.phase === "INTRO") return this.phase;
    if (this.phase === "AR") {
      this.phase = "SHOWCASE";
      this.arGroup.visible = false;
      this.introScarf.visible = false;
      this.showcaseGroup.visible = true;
    } else {
      this.phase = "AR";
      this.noFaceTimer = 0;
      this.fallbackNotified = false;
      this.introScarf.visible = false;
      this.showcaseGroup.visible = false;
      this.arGroup.visible = true;
    }
    if (this.onPhaseChange) this.onPhaseChange(this.phase);
    return this.phase;
  }

  nudgeArScarf(dx, dy) {
    this.manualOffsetX = THREE.MathUtils.clamp(this.manualOffsetX + dx, -10, 10);
    this.manualOffsetY = THREE.MathUtils.clamp(this.manualOffsetY + dy, -8, 8);
  }

  scaleArScarf(factor) {
    this.manualScale = THREE.MathUtils.clamp(this.manualScale * factor, 0.55, 2.2);
  }

  _deformIntroScarf(t) {
    const pos = this.introGeo.attributes.position;
    const base = this.introBasePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const u = (bx + 5.4) / 10.8;

      const spiralAngle = u * Math.PI * 1.9 + t * Math.PI * 2.2;
      const radius = THREE.MathUtils.lerp(4.6, 2.8, t) + Math.sin(u * Math.PI) * 1.2;
      const height = THREE.MathUtils.lerp(-5.5, 4.0, t) + (u - 0.5) * 4.5;
      const nx = Math.cos(spiralAngle) * radius;
      const nz = Math.sin(spiralAngle) * radius;
      const ny = height + by * 0.85 + Math.sin(u * 6 + this.elapsed * 4) * 0.25;
      pos.setXYZ(i, nx, ny, nz);
    }
    pos.needsUpdate = true;
    this.introGeo.computeVertexNormals();
  }

  _deformShowcaseScarf(camera) {
    const pos = this.showcaseGeo.attributes.position;
    const base = this.showcaseBasePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const v = (3.8 - by) / 7.6; // 0 顶部 -> 1 底端
      const z = Math.sin(v * Math.PI * 1.6 - this.elapsed * 1.8) * 0.24 + Math.cos(bx * 2.6) * 0.06;
      const x = bx + Math.sin(v * Math.PI + this.elapsed * 1.3) * 0.12 * v;
      pos.setXYZ(i, x, by, z);
    }
    pos.needsUpdate = true;
    this.showcaseGeo.computeVertexNormals();

    this.showcaseTassels.forEach((tassel) => {
      const sway = Math.sin(this.elapsed * 2.2 + tassel.userData.phase) * 0.08;
      tassel.rotation.z = sway;
      tassel.position.x = tassel.userData.baseX + Math.sin(Math.PI + this.elapsed * 1.3) * 0.12;
    });

    const isPortrait = camera.aspect < 1;
    this.showcaseGroup.position.set(0, 0.1, camera.position.z - (isPortrait ? 24 : 20));
    this.showcaseGroup.rotation.y = Math.sin(this.elapsed * 0.7) * 0.26;
    this.showcaseGroup.rotation.x = -0.05;
  }

  _deformArPanels() {
    // 主垂坠前片向底边自然微扩 + 柔顺织物折痕与摆动
    const fPos = this.frontPanelGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const bx = this.frontPanelBase[i * 3];
      const by = this.frontPanelBase[i * 3 + 1];
      const drop = Math.max(0, (1.625 - by) / 3.25);
      const flareX = bx * (1 + drop * 0.12);
      const foldZ = Math.cos(bx * 3.2) * 0.065;
      const swayZ = Math.sin(this.elapsed * 2.1 + by * 1.6) * 0.09 * drop;
      const swayX = Math.cos(this.elapsed * 1.7 + by * 1.3) * 0.05 * drop;
      fPos.setXYZ(i, flareX + swayX, by, foldZ + swayZ);
    }
    fPos.needsUpdate = true;
    this.frontPanelGeo.computeVertexNormals();

    // 左侧肩片自然微扩与柔和随动
    const bPos = this.backTailGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = this.backTailBase[i * 3];
      const by = this.backTailBase[i * 3 + 1];
      const drop = Math.max(0, (1.25 - by) / 2.5);
      const flareX = bx * (1 + drop * 0.08);
      const foldZ = Math.cos(bx * 2.9) * 0.05;
      const swayZ = Math.sin(this.elapsed * 1.9 + by * 1.5 + 1.1) * 0.07 * drop;
      bPos.setXYZ(i, flareX, by, foldZ + swayZ);
    }
    bPos.needsUpdate = true;
    this.backTailGeo.computeVertexNormals();

    this.arFrontTassels.forEach((tassel) => {
      tassel.rotation.z = Math.sin(this.elapsed * 2.4 + tassel.userData.phase) * 0.09;
    });
    this.arBackTassels.forEach((tassel) => {
      tassel.rotation.z = Math.sin(this.elapsed * 2.1 + tassel.userData.phase) * 0.08;
    });
  }

  update(dt, faceResult, camera) {
    if (!this.group.visible) return;
    this.elapsed += dt;

    if (this.phase === "INTRO") {
      const t = Math.min(1, this.elapsed / 3.2);
      this._deformIntroScarf(t);
      this.introScarf.position.set(0, 0, THREE.MathUtils.lerp(4, 18, Math.pow(t, 2)));

      if (Math.random() < 0.6) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xffe4a0,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        }));
        sp.scale.set(0.45, 0.45, 1);
        sp.position.set((Math.random() - 0.5) * 6, THREE.MathUtils.lerp(-5, 4, t), 5);
        sp.userData = { life: 0, maxLife: 1.0 };
        this.group.add(sp);
        this.trailParticles.push(sp);
      }

      if (t >= 1) {
        this.phase = this.cameraAvailable ? "AR" : "SHOWCASE";
        this.noFaceTimer = 0;
        this.fallbackNotified = false;
        this.introScarf.visible = false;
        if (this.phase === "AR") {
          this.showcaseGroup.visible = false;
          this.arGroup.visible = true;
          this.arGroup.position.set(0, -1.9, 20);
          this.arGroup.scale.setScalar(camera.aspect < 1 ? 2.15 : 2.45);
        } else {
          this.arGroup.visible = false;
          this.showcaseGroup.visible = true;
        }
        if (this.onPhaseChange) this.onPhaseChange(this.phase);
      }
    } else if (this.phase === "AR") {
      if (!this.cameraAvailable) {
        this.phase = "SHOWCASE";
        this.arGroup.visible = false;
        this.introScarf.visible = false;
        this.showcaseGroup.visible = true;
        if (this.onPhaseChange) this.onPhaseChange("SHOWCASE");
        return;
      }

      this.introScarf.visible = false;
      this.showcaseGroup.visible = false;
      this.arGroup.visible = true;
      const planeZ = 20;
      const isPortrait = camera.aspect < 1;

      if (faceResult?.detected) {
        this.noFaceTimer = 0;
        this.fallbackNotified = false;
        this.arDetectedEver = true;

        const dist = camera.position.z - planeZ;
        const vH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
        const vW = vH * camera.aspect;

        const targetX = (faceResult.neckX - 0.5) * vW + this.manualOffsetX;
        const targetY = camera.position.y + (0.5 - faceResult.neckY) * vH + this.manualOffsetY;
        const scaleMult = isPortrait ? 0.68 : 0.56;
        const targetScale =
          Math.max(1.35, Math.min(5.2, faceResult.faceWidth * vW * scaleMult)) * this.manualScale;

        const k = Math.min(1, dt * 11);
        this.arGroup.position.lerp(new THREE.Vector3(targetX, targetY, planeZ), k);
        const curS = this.arGroup.scale.x;
        this.arGroup.scale.setScalar(THREE.MathUtils.lerp(curS, targetScale, k));
        this.arGroup.rotation.z = THREE.MathUtils.lerp(
          this.arGroup.rotation.z,
          faceResult.roll * 0.85,
          k
        );
      } else {
        this.noFaceTimer += dt;
        const defaultScale = (isPortrait ? 2.15 : 2.45) * this.manualScale;
        const targetPos = new THREE.Vector3(
          this.manualOffsetX,
          -1.9 + this.manualOffsetY + Math.sin(this.elapsed * 1.4) * 0.12,
          planeZ
        );
        this.arGroup.position.lerp(targetPos, Math.min(1, dt * 6));
        const curS = this.arGroup.scale.x;
        this.arGroup.scale.setScalar(THREE.MathUtils.lerp(curS, defaultScale, Math.min(1, dt * 6)));
        this.arGroup.rotation.z = THREE.MathUtils.lerp(this.arGroup.rotation.z, 0, Math.min(1, dt * 6));

        if (!this.fallbackNotified && this.noFaceTimer >= 3.0) {
          this.fallbackNotified = true;
          if (this.onPhaseChange) this.onPhaseChange("AR_FALLBACK");
        }
      }
      this._deformArPanels();
    } else {
      this.arGroup.visible = false;
      this.introScarf.visible = false;
      this.showcaseGroup.visible = true;
      this._deformShowcaseScarf(camera);
    }

    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const p = this.trailParticles[i];
      p.userData.life += dt;
      if (p.userData.life >= p.userData.maxLife) {
        this.group.remove(p);
        p.material.dispose();
        this.trailParticles.splice(i, 1);
      } else {
        const k = 1 - p.userData.life / p.userData.maxLife;
        p.position.y += dt * 0.8;
        p.material.opacity = k * 0.85;
      }
    }
  }

  // 竖版 900×1180 拍立得纪念照（完美构图竖屏 AR 试戴与羊绒围巾流苏）
  capturePolaroid(videoEl, rendererEl, isMirrored = true) {
    const out = document.createElement("canvas");
    out.width = 900;
    out.height = 1180;
    const ctx = out.getContext("2d");

    const cardGrad = ctx.createLinearGradient(0, 0, 900, 1180);
    cardGrad.addColorStop(0, "#fdf9f0");
    cardGrad.addColorStop(1, "#f2e7d3");
    ctx.fillStyle = cardGrad;
    ctx.fillRect(0, 0, 900, 1180);

    const frameX = 60;
    const frameY = 54;
    const frameW = 780;
    const frameH = 880;

    ctx.fillStyle = "#080b16";
    ctx.fillRect(frameX, frameY, frameW, frameH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(frameX, frameY, frameW, frameH);
    ctx.clip();

    if (this.isCameraPreviewActive() && videoEl && videoEl.videoWidth > 0) {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const scale = Math.max(frameW / vw, frameH / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const dx = frameX + (frameW - dw) / 2;
      const dy = frameY + (frameH - dh) / 2;

      ctx.save();
      ctx.translate(frameX + frameW / 2, frameY + frameH / 2);
      if (isMirrored) ctx.scale(-1, 1);
      ctx.drawImage(videoEl, dx - (frameX + frameW / 2), dy - (frameY + frameH / 2), dw, dh);
      ctx.restore();
    }

    if (rendererEl && rendererEl.width > 0 && rendererEl.height > 0) {
      const cw = rendererEl.width;
      const ch = rendererEl.height;
      const scale = Math.max(frameW / cw, frameH / ch);
      const dw = cw * scale;
      const dh = ch * scale;
      const dx = frameX + (frameW - dw) / 2;
      const dy = frameY + (frameH - dh) / 2;
      ctx.drawImage(rendererEl, dx, dy, dw, dh);
    }

    ctx.restore();

    ctx.strokeStyle = "rgba(184, 142, 62, 0.45)";
    ctx.lineWidth = 3;
    ctx.strokeRect(frameX, frameY, frameW, frameH);

    ctx.textAlign = "center";
    ctx.fillStyle = "#8a6220";
    ctx.font = '600 32px "Songti SC", "Georgia", serif';
    ctx.fillText(`${this.config.themeTitle} · ${this.config.year}`, 450, 1018);

    ctx.fillStyle = "#5c4218";
    ctx.font = '400 24px "Songti SC", "Georgia", serif';
    ctx.fillText(this.config.scarfQuote, 450, 1076);

    ctx.fillStyle = "#9b7b44";
    ctx.font = 'italic 400 20px "Songti SC", "Georgia", serif';
    ctx.fillText(`To ${this.config.recipientName} · From ${this.config.senderName}`, 450, 1126);

    return out.toDataURL("image/png");
  }
}
