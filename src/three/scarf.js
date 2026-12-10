import * as THREE from "three";
import { createScarfTexture } from "../textures.js";

// 第 5 & 6 幕：围巾从礼物盒飘出绕圣诞树盘旋 → 飞向镜头 → 前置摄像头 AR 戴到脖子上（无阻塞保底 + 手指微调）→ 拍立得纪念照
export class ScarfStage {
  constructor(scene, glowTexture, config) {
    this.scene = scene;
    this.glowTex = glowTexture;
    this.config = config;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.scarfTex = createScarfTexture(config.scarfTexture, config.scarfMonogram);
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
    this.introGeo = new THREE.PlaneGeometry(11.5, 2.1, 48, 8);
    this.introBasePos = Float32Array.from(this.introGeo.attributes.position.array);

    const mat = new THREE.MeshStandardMaterial({
      map: this.scarfTex,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
      emissive: 0x22080d,
      emissiveIntensity: 0.25
    });

    this.introScarf = new THREE.Mesh(this.introGeo, mat);
    this.group.add(this.introScarf);
  }

  _buildArNeckScarf() {
    this.arGroup = new THREE.Group();
    this.arGroup.visible = false;

    const scarfMat = new THREE.MeshStandardMaterial({
      map: this.scarfTex,
      roughness: 0.74,
      metalness: 0.06,
      side: THREE.DoubleSide
    });

    const collarPoints = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 1.35 - Math.PI * 0.675;
      collarPoints.push(new THREE.Vector3(Math.sin(a) * 1.12, -Math.cos(a) * 0.16, Math.cos(a) * 0.88));
    }
    const collarCurve = new THREE.CatmullRomCurve3(collarPoints);
    const collarMesh = new THREE.Mesh(new THREE.TubeGeometry(collarCurve, 32, 0.36, 16, false), scarfMat);
    this.arGroup.add(collarMesh);

    this.tailLeftGeo = new THREE.PlaneGeometry(0.92, 2.75, 8, 22);
    this.tailLeftBase = Float32Array.from(this.tailLeftGeo.attributes.position.array);
    this.tailLeft = new THREE.Mesh(this.tailLeftGeo, scarfMat);
    this.tailLeft.position.set(-0.52, -1.45, 0.92);
    this.tailLeft.rotation.z = 0.08;
    this.arGroup.add(this.tailLeft);

    this.tailRightGeo = new THREE.PlaneGeometry(0.95, 2.25, 8, 18);
    this.tailRightBase = Float32Array.from(this.tailRightGeo.attributes.position.array);
    this.tailRight = new THREE.Mesh(this.tailRightGeo, scarfMat);
    this.tailRight.position.set(0.46, -1.2, 1.08);
    this.tailRight.rotation.z = -0.1;
    this.arGroup.add(this.tailRight);

    const fringeMat = new THREE.MeshStandardMaterial({ color: 0xebd08c, roughness: 0.6 });
    [-0.52, 0.46].forEach((tx, idx) => {
      const ty = idx === 0 ? -2.88 : -2.38;
      const tz = idx === 0 ? 0.92 : 1.08;
      for (let f = -3; f <= 3; f++) {
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.32, 6), fringeMat);
        tassel.position.set(tx + f * 0.11, ty, tz);
        this.arGroup.add(tassel);
      }
    });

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
    this.arGroup.visible = false;
    this.arGroup.position.set(0, -2.6, 20);
    this.arGroup.scale.setScalar(2.4);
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

  // 只要处于 AR 阶段且摄像头已就绪，立即开启真实镜像视频预览，不再陷入死锁等待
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
      this.arGroup.visible = true;
      this.arGroup.position.set(this.manualOffsetX, -2.6 + this.manualOffsetY, 20);
      this.arGroup.scale.setScalar(2.4 * this.manualScale);
      if (this.onPhaseChange) this.onPhaseChange("AR");
    }
  }

  toggleArOrShowcase() {
    if (!this.cameraAvailable || this.phase === "INTRO") return this.phase;
    if (this.phase === "AR") {
      this.phase = "SHOWCASE";
      this.arGroup.visible = false;
      this.introScarf.visible = true;
    } else {
      this.phase = "AR";
      this.noFaceTimer = 0;
      this.fallbackNotified = false;
      this.introScarf.visible = false;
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

  _deformIntroScarf(mode, t) {
    const pos = this.introGeo.attributes.position;
    const base = this.introBasePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const u = (bx + 5.75) / 11.5;

      if (mode === "INTRO") {
        const spiralAngle = u * Math.PI * 1.9 + t * Math.PI * 2.2;
        const radius = THREE.MathUtils.lerp(4.6, 2.8, t) + Math.sin(u * Math.PI) * 1.2;
        const height = THREE.MathUtils.lerp(-5.5, 4.0, t) + (u - 0.5) * 4.5;
        const nx = Math.cos(spiralAngle) * radius;
        const nz = Math.sin(spiralAngle) * radius;
        const ny = height + by * 0.85 + Math.sin(u * 6 + this.elapsed * 4) * 0.25;
        pos.setXYZ(i, nx, ny, nz);
      } else {
        const waveZ = Math.sin(u * Math.PI * 2.2 - this.elapsed * 2.1) * 1.15;
        const waveY = Math.cos(u * Math.PI * 1.6 + this.elapsed * 1.5) * 0.55;
        const twist = Math.sin(u * Math.PI + this.elapsed * 0.9) * 0.25;
        pos.setXYZ(i, bx * 0.92, by * Math.cos(twist) + waveY, waveZ + by * Math.sin(twist));
      }
    }
    pos.needsUpdate = true;
    this.introGeo.computeVertexNormals();
  }

  _deformArTails() {
    [
      { geo: this.tailLeftGeo, base: this.tailLeftBase, phase: 0 },
      { geo: this.tailRightGeo, base: this.tailRightBase, phase: 1.4 }
    ].forEach(({ geo, base, phase }) => {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const swayFactor = Math.max(0, 0.5 - by / 2.8);
        const z = Math.sin(this.elapsed * 2.4 + by * 1.8 + phase) * 0.14 * swayFactor;
        const x = bx + Math.cos(this.elapsed * 1.9 + by * 1.5 + phase) * 0.08 * swayFactor;
        pos.setXYZ(i, x, by, z);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    });
  }

  update(dt, faceResult, camera) {
    if (!this.group.visible) return;
    this.elapsed += dt;

    if (this.phase === "INTRO") {
      const t = Math.min(1, this.elapsed / 3.4);
      this._deformIntroScarf("INTRO", t);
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
        if (this.phase === "AR") {
          this.introScarf.visible = false;
          this.arGroup.visible = true;
          this.arGroup.position.set(0, -2.6, 20);
          this.arGroup.scale.setScalar(2.4);
        } else {
          this.introScarf.visible = true;
          this.arGroup.visible = false;
        }
        if (this.onPhaseChange) this.onPhaseChange(this.phase);
      }
    } else if (this.phase === "AR") {
      if (!this.cameraAvailable) {
        this.phase = "SHOWCASE";
        this.arGroup.visible = false;
        this.introScarf.visible = true;
        if (this.onPhaseChange) this.onPhaseChange("SHOWCASE");
        return;
      }

      this.introScarf.visible = false;
      this.arGroup.visible = true;
      const planeZ = 20;

      if (faceResult?.detected) {
        this.noFaceTimer = 0;
        this.fallbackNotified = false;
        this.arDetectedEver = true;

        const dist = camera.position.z - planeZ;
        const vH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
        const vW = vH * camera.aspect;

        const targetX = (faceResult.neckX - 0.5) * vW + this.manualOffsetX;
        const targetY = camera.position.y + (0.5 - faceResult.neckY) * vH + this.manualOffsetY;
        const targetScale =
          Math.max(1.3, Math.min(4.8, faceResult.faceWidth * vW * 0.44)) * this.manualScale;

        const k = Math.min(1, dt * 10);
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
        const targetPos = new THREE.Vector3(
          this.manualOffsetX,
          -2.6 + this.manualOffsetY + Math.sin(this.elapsed * 1.4) * 0.14,
          planeZ
        );
        this.arGroup.position.lerp(targetPos, Math.min(1, dt * 6));
        const curS = this.arGroup.scale.x;
        this.arGroup.scale.setScalar(THREE.MathUtils.lerp(curS, 2.4 * this.manualScale, Math.min(1, dt * 6)));
        this.arGroup.rotation.z = THREE.MathUtils.lerp(this.arGroup.rotation.z, 0, Math.min(1, dt * 6));

        if (!this.fallbackNotified && this.noFaceTimer >= 3.0) {
          this.fallbackNotified = true;
          if (this.onPhaseChange) this.onPhaseChange("AR_FALLBACK");
        }
      }
      this._deformArTails();
    } else {
      this.arGroup.visible = false;
      this.introScarf.visible = true;
      this.introScarf.position.set(0, 1.5, camera.position.z - 22);
      this._deformIntroScarf("SHOWCASE", 1);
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

  capturePolaroid(videoEl, rendererEl, isMirrored = true) {
    const out = document.createElement("canvas");
    out.width = 900;
    out.height = 1120;
    const ctx = out.getContext("2d");

    const cardGrad = ctx.createLinearGradient(0, 0, 900, 1120);
    cardGrad.addColorStop(0, "#fdf9f0");
    cardGrad.addColorStop(1, "#f2e7d3");
    ctx.fillStyle = cardGrad;
    ctx.fillRect(0, 0, 900, 1120);

    const frameX = 48;
    const frameY = 52;
    const frameW = 804;
    const frameH = 824;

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
    ctx.fillText(`${this.config.themeTitle} · ${this.config.year}`, 450, 962);

    ctx.fillStyle = "#5c4218";
    ctx.font = '400 24px "Songti SC", "Georgia", serif';
    ctx.fillText(this.config.scarfQuote, 450, 1022);

    ctx.fillStyle = "#9b7b44";
    ctx.font = 'italic 400 20px "Songti SC", "Georgia", serif';
    ctx.fillText(`To ${this.config.recipientName} · From ${this.config.senderName}`, 450, 1068);

    return out.toDataURL("image/png");
  }
}
