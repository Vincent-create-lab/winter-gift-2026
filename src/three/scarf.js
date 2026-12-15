import * as THREE from "three";
import { createScarfTextures, SCARF_STYLES } from "../textures.js";

// 第 5 & 6 幕：实拍同款暖驼三线格纹羊绒围巾 → 顶部三角翻折双流苏 3D 展示 / AR 立体绕颈试戴 → Lookbook 拍立得画报
export class ScarfStage {
  constructor(scene, glowTexture, config) {
    this.scene = scene;
    this.glowTex = glowTexture;
    this.config = config;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.currentStyle = SCARF_STYLES[config.scarfStyle] ? config.scarfStyle : "camel";
    this.scarfTexCtrl = createScarfTextures({
      customSrc: config.scarfTexture || "",
      monogram: config.scarfMonogram || "Forever · 2026",
      style: this.currentStyle
    });
    this.plaidTex = this.scarfTexCtrl.plaidTex;
    this.panelTex = this.scarfTexCtrl.panelTex;
    this.bumpTex = this.scarfTexCtrl.bumpTex;
    this.panelCanvas = this.scarfTexCtrl.panelCanvas;

    this.phase = "INTRO"; // 'INTRO' | 'AR' | 'SHOWCASE'
    this.cameraAvailable = false;
    this.elapsed = 0;
    this.noFaceTimer = 0;
    this.arDetectedEver = false;
    this.fallbackNotified = false;
    this.trailParticles = [];

    this.manualOffsetX = 0;
    this.manualOffsetY = 0;
    this.manualScale = 1.0;
    this.showcaseManualYaw = 0;

    this.prevFaceX = null;
    this.prevFaceYaw = 0;
    this.swayImpulse = 0;
    this._targetVec = new THREE.Vector3();

    const stylePalette = SCARF_STYLES[this.currentStyle] || SCARF_STYLES.camel;
    this.fringeMat = new THREE.MeshStandardMaterial({
      color: stylePalette.fringeColor,
      roughness: 0.88,
      metalness: 0.0
    });

    this._buildShowcaseScarf();
    this._buildArNeckScarf();
  }

  getStyle() {
    return this.currentStyle;
  }

  setStyle(styleKey) {
    if (!SCARF_STYLES[styleKey]) return this.currentStyle;
    this.currentStyle = styleKey;
    this.scarfTexCtrl.setStyle(styleKey);
    const palette = SCARF_STYLES[styleKey];
    this.fringeMat.color.setHex(palette.fringeColor);
    return this.currentStyle;
  }

  _scalePlaneUvs(geo, widthMeters, heightMeters, tileMeters = 2.45) {
    const uv = geo.attributes.uv;
    const rx = widthMeters / tileMeters;
    const ry = heightMeters / tileMeters;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
    }
    uv.needsUpdate = true;
  }

  _createSlenderTassel(length = 0.54, radiusTop = 0.012, radiusBottom = 0.008) {
    const tGroup = new THREE.Group();
    const knot = new THREE.Mesh(new THREE.SphereGeometry(radiusTop * 1.35, 6, 6), this.fringeMat);
    const strand = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 6),
      this.fringeMat
    );
    strand.position.y = -length * 0.5;
    tGroup.add(knot, strand);
    return tGroup;
  }

  _buildShowcaseScarf() {
    // 1) 绕树过场飘带
    this.introGeo = new THREE.PlaneGeometry(11.2, 2.45, 52, 10);
    this._scalePlaneUvs(this.introGeo, 11.2, 2.45, 2.45);
    this.introBasePos = Float32Array.from(this.introGeo.attributes.position.array);
    const introMat = new THREE.MeshPhysicalMaterial({
      map: this.plaidTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.03,
      color: 0xb49f86,
      roughness: 0.9,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xfff0d8),
      side: THREE.DoubleSide
    });
    this.introScarf = new THREE.Mesh(this.introGeo, introMat);
    this.group.add(this.introScarf);

    // 2) 高定展示陈列：对标实拍图 2（顶部斜三角翻折领 + 1:2 主片 + 右侧微探次级短尾双流苏 + 礼盒托衬）
    this.showcaseGroup = new THREE.Group();
    this.showcaseGroup.visible = false;

    const showcasePanelMat = new THREE.MeshPhysicalMaterial({
      map: this.panelTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.032,
      color: 0xb7a48c,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.48,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xfff4e0),
      side: THREE.DoubleSide
    });
    const showcasePlaidMat = new THREE.MeshPhysicalMaterial({
      map: this.plaidTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.032,
      color: 0xa8947c,
      roughness: 0.9,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0xfff4e0),
      side: THREE.DoubleSide
    });

    // 下方微倾托衬烫金丝绒礼盒（位置下沉，不遮挡竖版织唛与双排流苏）
    const boxGroup = new THREE.Group();
    boxGroup.position.set(0, -3.55, -0.95);
    boxGroup.rotation.set(0.22, -0.14, 0.02);

    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x260c14,
      roughness: 0.86,
      metalness: 0.08
    });
    const boxGoldMat = new THREE.MeshStandardMaterial({
      color: 0xedd085,
      metalness: 0.9,
      roughness: 0.22
    });
    const liningMat = new THREE.MeshStandardMaterial({
      color: 0xdfd1b8,
      roughness: 0.78,
      emissive: 0x2b1d0c,
      emissiveIntensity: 0.3
    });

    const boxBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 2.9), velvetMat);
    const boxRim = new THREE.Mesh(new THREE.BoxGeometry(4.48, 0.12, 2.98), boxGoldMat);
    boxRim.position.y = 0.54;
    const boxLining = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.6), liningMat);
    boxLining.rotation.x = -Math.PI / 2;
    boxLining.position.y = 0.58;
    boxGroup.add(boxBase, boxRim, boxLining);

    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.28, 3.04), velvetMat);
    lidMesh.position.set(-0.28, 1.48, -1.55);
    lidMesh.rotation.set(-0.78, 0.12, 0.06);
    lidMesh.add(new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.07, 0.32), boxGoldMat));
    boxGroup.add(lidMesh);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x0e331e, roughness: 0.78 });
    for (let i = 0; i < 4; i++) {
      const sprig = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 7), pineMat);
      sprig.position.set(-1.95 + i * 0.24, 0.62, 1.25 - i * 0.14);
      sprig.rotation.set(0.92, 0.3 * i, 0.65 - i * 0.2);
      boxGroup.add(sprig);
    }
    for (let i = 0; i < 3; i++) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), boxGoldMat);
      berry.position.set(-1.74 + i * 0.2, 0.74 + (i % 2) * 0.08, 1.38 - i * 0.1);
      boxGroup.add(berry);
    }
    this.showcaseGroup.add(boxGroup);

    // 右侧背后微斜探出的次级短下摆 + 第二排错落细流苏
    this.showcaseBackGroup = new THREE.Group();
    this.showcaseBackGroup.position.set(0.68, 0.52, -0.18);
    this.showcaseBackGroup.rotation.set(0.02, -0.04, 0.08);

    const backPanelGeo = new THREE.PlaneGeometry(1.78, 4.15, 14, 24);
    this._scalePlaneUvs(backPanelGeo, 1.78, 4.15, 2.45);
    const bPos = backPanelGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = bPos.getX(i);
      const by = bPos.getY(i);
      const u = bx / 0.89;
      bPos.setZ(i, Math.cos(u * 2.2) * 0.04 - Math.pow(Math.abs(u), 2.4) * 0.06);
    }
    backPanelGeo.computeVertexNormals();
    this.showcaseBackGroup.add(new THREE.Mesh(backPanelGeo, showcasePlaidMat));

    this.showcaseBackTassels = [];
    for (let i = 0; i < 16; i++) {
      const x = (i / 15 - 0.5) * 1.7;
      const tassel = this._createSlenderTassel(0.5, 0.011, 0.0075);
      tassel.position.set(x, -2.08, 0.01);
      tassel.userData = { baseX: x, phase: i * 0.42 + 0.8 };
      this.showcaseBackGroup.add(tassel);
      this.showcaseBackTassels.push(tassel);
    }
    this.showcaseGroup.add(this.showcaseBackGroup);

    // 主垂坠宽幅羊绒片（严格 1:2 比例 2.45×4.90，清晰展示驼白三线格纹与右下竖版骑士织唛）
    this.showcaseFrontGroup = new THREE.Group();
    this.showcaseFrontGroup.position.set(-0.08, 0.16, 0.42);
    this.showcaseGroup.add(this.showcaseFrontGroup);

    this.showcaseGeo = new THREE.PlaneGeometry(2.45, 4.9, 20, 36);
    this.showcaseBasePos = Float32Array.from(this.showcaseGeo.attributes.position.array);
    const showcaseMesh = new THREE.Mesh(this.showcaseGeo, showcasePanelMat);
    this.showcaseFrontGroup.add(showcaseMesh);

    // 24 根纤细、根根分明的浅驼奶白流苏须
    this.showcaseTassels = [];
    for (let i = 0; i < 24; i++) {
      const x = (i / 23 - 0.5) * 2.36;
      const tassel = this._createSlenderTassel(0.58 + (i % 3) * 0.025, 0.0115, 0.0075);
      tassel.position.set(x, -2.45, 0.02);
      tassel.userData = { baseX: x, phase: i * 0.36 };
      this.showcaseFrontGroup.add(tassel);
      this.showcaseTassels.push(tassel);
    }

    // 顶部标志性「斜向三角翻折领片」（复刻实拍图 2 左上三角翻折立体感）
    const flapGeo = new THREE.PlaneGeometry(2.72, 1.48, 22, 14);
    const fPos = flapGeo.attributes.position;
    const fUv = flapGeo.attributes.uv;
    for (let i = 0; i < fPos.count; i++) {
      const u = (fPos.getX(i) + 1.36) / 2.72; // 0..1 左到右
      const v = (fPos.getY(i) + 0.74) / 1.48; // 0..1 底边到顶边

      // 顶部保持饱满宽幅斜角，底部收拢形成右上微斜的三角折片轮廓
      const topX = THREE.MathUtils.lerp(-1.42, 1.24, u);
      const topY = THREE.MathUtils.lerp(0.68, 0.38, u);
      const tipX = 0.06;
      const tipY = -0.78;
      const x = THREE.MathUtils.lerp(tipX + (u - 0.5) * 0.25, topX, v);
      const y = THREE.MathUtils.lerp(tipY, topY, v);
      // 翻折上缘蓬松凸起，下尖微贴合主片形成折痕阴影感
      const z = Math.sin(v * Math.PI * 0.85) * 0.26 + Math.sin(u * Math.PI) * 0.09;
      fPos.setXYZ(i, x, y, z);
      fUv.setXY(i, (x + 1.42) / 2.45, (y + 0.78) / 2.45);
    }
    flapGeo.computeVertexNormals();
    const flapMesh = new THREE.Mesh(flapGeo, showcasePlaidMat);
    flapMesh.position.set(-0.08, 2.26, 0.62);
    flapMesh.rotation.set(0.06, 0.04, 0.02);
    this.showcaseGroup.add(flapMesh);

    this.group.add(this.showcaseGroup);
  }

  _buildArNeckScarf() {
    // 对标实拍图 2 右图真人佩戴：自然斜搭折叠蓬松领圈 + 胸前平整宽幅主片 + 竖版骑士标 + 纤细流苏
    this.arGroup = new THREE.Group();
    this.arGroup.visible = false;

    const arCollarMat = new THREE.MeshPhysicalMaterial({
      map: this.plaidTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.036,
      color: 0xd9c8b2,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.5,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xfff4e2),
      vertexColors: true,
      side: THREE.DoubleSide
    });
    const arPlaidMat = new THREE.MeshPhysicalMaterial({
      map: this.plaidTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.036,
      color: 0xd5c4ae,
      roughness: 0.89,
      metalness: 0.0,
      sheen: 0.48,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color(0xfff4e2),
      side: THREE.DoubleSide
    });
    const arPanelMat = new THREE.MeshPhysicalMaterial({
      map: this.panelTex,
      bumpMap: this.bumpTex,
      bumpScale: 0.036,
      color: 0xdccbb6,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0xfff4e2),
      side: THREE.DoubleSide
    });

    // 1. 自然斜搭折叠环颈羊绒领圈（带颈窝接触阴影 AO 与均匀格纹比例）
    const collarGeo = new THREE.PlaneGeometry(3.85, 1.38, 34, 16);
    this._scalePlaneUvs(collarGeo, 3.85, 1.38, 1.85);
    const cPos = collarGeo.attributes.position;
    const cColors = new Float32Array(cPos.count * 3);
    for (let i = 0; i < cPos.count; i++) {
      const bx = cPos.getX(i);
      const by = cPos.getY(i);
      const u = (bx + 1.925) / 3.85;
      const v = (by + 0.69) / 1.38;
      const angle = (u - 0.5) * Math.PI * 1.02;

      const puff = Math.sin(v * Math.PI);
      const foldRipple = Math.sin(v * Math.PI * 2.8 + u * 4.2) * 0.07 * puff;
      const x = Math.sin(angle) * 1.42 + (u - 0.5) * 0.58;
      const z = Math.cos(angle) * 0.82 - 0.16 + puff * 0.22 + foldRipple;
      const y = by * 0.86 - Math.cos(angle) * 0.24 - (u - 0.5) * 0.28;
      cPos.setXYZ(i, x, y, z);

      const ao = 0.74 + 0.26 * puff;
      cColors[i * 3] = ao;
      cColors[i * 3 + 1] = ao * 0.98;
      cColors[i * 3 + 2] = ao * 0.96;
    }
    collarGeo.setAttribute("color", new THREE.BufferAttribute(cColors, 3));
    collarGeo.computeVertexNormals();

    const collarMesh = new THREE.Mesh(collarGeo, arCollarMat);
    collarMesh.position.set(0, 0.14, 0.22);
    collarMesh.rotation.set(-0.18, 0, -0.06);
    this.arGroup.add(collarMesh);

    // 2. 左侧内层斜搭垂片 + 14 根纤细流苏
    this.leftGroup = new THREE.Group();
    this.leftGroup.position.set(-0.74, -1.36, 0.54);
    this.leftGroup.rotation.set(0.04, 0.08, 0.12);
    this.arGroup.add(this.leftGroup);

    this.backTailGeo = new THREE.PlaneGeometry(1.36, 2.35, 16, 20);
    this._scalePlaneUvs(this.backTailGeo, 1.36, 2.35, 1.85);
    this.backTailBase = Float32Array.from(this.backTailGeo.attributes.position.array);
    this.backTail = new THREE.Mesh(this.backTailGeo, arPlaidMat);
    this.leftGroup.add(this.backTail);

    this.arBackTassels = [];
    for (let i = 0; i < 14; i++) {
      const x = (i / 13 - 0.5) * 1.32;
      const tassel = this._createSlenderTassel(0.42 + (i % 3) * 0.025, 0.011, 0.0075);
      tassel.position.set(x, -1.18, 0.01);
      tassel.userData = { baseX: x, phase: i * 0.45 + 1.0 };
      this.leftGroup.add(tassel);
      this.arBackTassels.push(tassel);
    }

    // 3. 右前主垂坠宽幅格纹前片（1.82×3.56 贴近 1:2 无拉伸比例，平整垂顺露出竖版骑士织唛）+ 22 根纤细流苏
    this.frontGroup = new THREE.Group();
    this.frontGroup.position.set(0.38, -1.88, 0.94);
    this.frontGroup.rotation.set(0.03, -0.04, -0.035);
    this.arGroup.add(this.frontGroup);

    this.frontPanelGeo = new THREE.PlaneGeometry(1.82, 3.56, 20, 32);
    this.frontPanelBase = Float32Array.from(this.frontPanelGeo.attributes.position.array);
    this.frontPanel = new THREE.Mesh(this.frontPanelGeo, arPanelMat);
    this.frontGroup.add(this.frontPanel);

    this.arFrontTassels = [];
    for (let i = 0; i < 22; i++) {
      const x = (i / 21 - 0.5) * 1.76;
      const tassel = this._createSlenderTassel(0.5 + (i % 3) * 0.025, 0.0115, 0.0075);
      tassel.position.set(x, -1.78, 0.01);
      tassel.userData = { baseX: x, phase: i * 0.38 };
      this.frontGroup.add(tassel);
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
    this.showcaseManualYaw = 0;
    this.prevFaceX = null;
    this.prevFaceYaw = 0;
    this.swayImpulse = 0;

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

  rotateShowcase(deltaX) {
    this.showcaseManualYaw = THREE.MathUtils.clamp(
      this.showcaseManualYaw + deltaX * 0.0085,
      -0.85,
      0.85
    );
  }

  _deformIntroScarf(t) {
    const pos = this.introGeo.attributes.position;
    const base = this.introBasePos;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const u = (bx + 5.6) / 11.2;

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

  _deformShowcaseScarf(camera, dt) {
    const pos = this.showcaseGeo.attributes.position;
    const base = this.showcaseBasePos;
    let bottomShiftX = 0;
    let bottomShiftZ = 0;

    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const v = (2.45 - by) / 4.9; // 0 顶部 -> 1 底端
      const u = bx / 1.225;

      // 保持正面格纹与竖版骑士织唛平整清晰，仅施加柔和自然垂感与微幅摆动
      const drapeZ = Math.sin(v * Math.PI * 1.15 - this.elapsed * 1.2) * 0.14 * v;
      const foldZ = Math.cos(u * Math.PI * 1.5) * 0.055;
      const edgeCurl = -Math.pow(Math.abs(u), 2.5) * 0.065;
      const swayX = Math.sin(v * Math.PI + this.elapsed * 1.1) * 0.075 * v;
      const flareX = bx * (1 + v * 0.03);

      pos.setXYZ(i, flareX + swayX, by, drapeZ + foldZ + edgeCurl);
      if (i === pos.count - 1) {
        bottomShiftX = swayX;
        bottomShiftZ = drapeZ;
      }
    }
    pos.needsUpdate = true;
    this.showcaseGeo.computeVertexNormals();

    this.showcaseTassels.forEach((tassel) => {
      tassel.rotation.z = Math.sin(this.elapsed * 2.0 + tassel.userData.phase) * 0.075;
      tassel.position.x = tassel.userData.baseX + bottomShiftX * 0.9;
      tassel.position.z = 0.02 + bottomShiftZ;
    });

    this.showcaseBackTassels.forEach((tassel) => {
      tassel.rotation.z = Math.sin(this.elapsed * 1.85 + tassel.userData.phase) * 0.065;
    });

    const isPortrait = camera.aspect < 1;
    this.showcaseGroup.position.set(0, 0.35, camera.position.z - (isPortrait ? 23.5 : 19.5));
    const idleYaw = Math.sin(this.elapsed * 0.55) * 0.14;
    this.showcaseGroup.rotation.y = THREE.MathUtils.lerp(
      this.showcaseGroup.rotation.y,
      this.showcaseManualYaw + idleYaw,
      Math.min(1, dt * 6)
    );
    this.showcaseGroup.rotation.x = -0.04;
  }

  _deformArPanels(dt) {
    this.swayImpulse *= Math.pow(0.12, dt);

    const fPos = this.frontPanelGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const bx = this.frontPanelBase[i * 3];
      const by = this.frontPanelBase[i * 3 + 1];
      const drop = Math.max(0, (1.78 - by) / 3.56);
      const u = bx / 0.91;
      const flareX = bx * (1 + drop * 0.04);
      const edgeCurl = -Math.pow(Math.abs(u), 2.4) * 0.07;
      const foldZ = Math.cos(bx * 2.6) * 0.05;
      const swayZ = Math.sin(this.elapsed * 1.9 + by * 1.4) * 0.07 * drop;
      const swayX =
        (Math.cos(this.elapsed * 1.5 + by * 1.15) * 0.035 + this.swayImpulse * 0.65) * drop;
      fPos.setXYZ(i, flareX + swayX, by, foldZ + edgeCurl + swayZ);
    }
    fPos.needsUpdate = true;
    this.frontPanelGeo.computeVertexNormals();

    const bPos = this.backTailGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = this.backTailBase[i * 3];
      const by = this.backTailBase[i * 3 + 1];
      const drop = Math.max(0, (1.175 - by) / 2.35);
      const u = bx / 0.68;
      const flareX = bx * (1 + drop * 0.04);
      const edgeCurl = -Math.pow(Math.abs(u), 2.4) * 0.06;
      const foldZ = Math.cos(bx * 2.8) * 0.045;
      const swayZ = Math.sin(this.elapsed * 1.8 + by * 1.4 + 1.1) * 0.06 * drop;
      const swayX = this.swayImpulse * 0.42 * drop;
      bPos.setXYZ(i, flareX + swayX, by, foldZ + edgeCurl + swayZ);
    }
    bPos.needsUpdate = true;
    this.backTailGeo.computeVertexNormals();

    this.arFrontTassels.forEach((tassel) => {
      tassel.rotation.z =
        Math.sin(this.elapsed * 2.3 + tassel.userData.phase) * 0.08 + this.swayImpulse * 0.45;
    });
    this.arBackTassels.forEach((tassel) => {
      tassel.rotation.z =
        Math.sin(this.elapsed * 2.0 + tassel.userData.phase) * 0.07 + this.swayImpulse * 0.35;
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
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xffe4a0,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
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

        if (this.prevFaceX !== null) {
          const dx = faceResult.neckX - this.prevFaceX;
          const dyaw = (faceResult.yaw || 0) - this.prevFaceYaw;
          this.swayImpulse = THREE.MathUtils.clamp(
            this.swayImpulse + (-dx * 16 - dyaw * 0.6),
            -0.55,
            0.55
          );
        }
        this.prevFaceX = faceResult.neckX;
        this.prevFaceYaw = faceResult.yaw || 0;

        const k = Math.min(1, dt * 11);
        this._targetVec.set(targetX, targetY, planeZ);
        this.arGroup.position.lerp(this._targetVec, k);
        const curS = this.arGroup.scale.x;
        this.arGroup.scale.setScalar(THREE.MathUtils.lerp(curS, targetScale, k));
        this.arGroup.rotation.z = THREE.MathUtils.lerp(
          this.arGroup.rotation.z,
          faceResult.roll * 0.85,
          k
        );
        this.arGroup.rotation.y = THREE.MathUtils.lerp(
          this.arGroup.rotation.y,
          THREE.MathUtils.clamp(faceResult.yaw || 0, -0.45, 0.45),
          k
        );
        this.arGroup.rotation.x = THREE.MathUtils.lerp(
          this.arGroup.rotation.x,
          THREE.MathUtils.clamp((faceResult.pitch || 0) * 0.45, -0.22, 0.22),
          k
        );
      } else {
        this.prevFaceX = null;
        this.noFaceTimer += dt;
        const defaultScale = (isPortrait ? 2.15 : 2.45) * this.manualScale;
        this._targetVec.set(
          this.manualOffsetX,
          -1.9 + this.manualOffsetY + Math.sin(this.elapsed * 1.4) * 0.12,
          planeZ
        );
        this.arGroup.position.lerp(this._targetVec, Math.min(1, dt * 6));
        const curS = this.arGroup.scale.x;
        this.arGroup.scale.setScalar(THREE.MathUtils.lerp(curS, defaultScale, Math.min(1, dt * 6)));
        this.arGroup.rotation.z = THREE.MathUtils.lerp(this.arGroup.rotation.z, 0, Math.min(1, dt * 6));
        this.arGroup.rotation.y = THREE.MathUtils.lerp(this.arGroup.rotation.y, 0, Math.min(1, dt * 6));
        this.arGroup.rotation.x = THREE.MathUtils.lerp(this.arGroup.rotation.x, 0, Math.min(1, dt * 6));

        if (!this.fallbackNotified && this.noFaceTimer >= 3.0) {
          this.fallbackNotified = true;
          if (this.onPhaseChange) this.onPhaseChange("AR_FALLBACK");
        }
      }
      this._deformArPanels(dt);
    } else {
      this.arGroup.visible = false;
      this.introScarf.visible = false;
      this.showcaseGroup.visible = true;
      this._deformShowcaseScarf(camera, dt);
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

  // 高定杂志 Lookbook 拍立得纪念画报（900×1240：主留影 + 右下角竖版骑士织唛微距卡 + 左下角火漆印章）
  capturePolaroid(videoEl, rendererEl, isMirrored = true) {
    const out = document.createElement("canvas");
    out.width = 900;
    out.height = 1240;
    const ctx = out.getContext("2d");

    const cardGrad = ctx.createLinearGradient(0, 0, 900, 1240);
    cardGrad.addColorStop(0, "#fdf9f1");
    cardGrad.addColorStop(0.55, "#f7efe0");
    cardGrad.addColorStop(1, "#ede0c9");
    ctx.fillStyle = cardGrad;
    ctx.fillRect(0, 0, 900, 1240);

    ctx.strokeStyle = "rgba(186, 145, 72, 0.34)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 852, 1192);
    ctx.strokeStyle = "rgba(186, 145, 72, 0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(32, 32, 836, 1176);

    ctx.textAlign = "center";
    ctx.fillStyle = "#a37b3b";
    ctx.font = '600 16px "Georgia", "Songti SC", serif';
    ctx.fillText(`WINTER LOOKBOOK  ·  NO. ${this.config.year || "2026"}`, 450, 56);

    const frameX = 68;
    const frameY = 78;
    const frameW = 764;
    const frameH = 850;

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

    const vig = ctx.createRadialGradient(
      frameX + frameW / 2,
      frameY + frameH / 2,
      frameW * 0.28,
      frameX + frameW / 2,
      frameY + frameH / 2,
      frameW * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(18, 10, 4, 0.24)");
    ctx.fillStyle = vig;
    ctx.fillRect(frameX, frameY, frameW, frameH);
    ctx.restore();

    ctx.strokeStyle = "rgba(212, 174, 98, 0.52)";
    ctx.lineWidth = 3;
    ctx.strokeRect(frameX, frameY, frameW, frameH);

    // 右下角微倾「羊绒面料与竖版骑士织唛微距特写小卡」
    if (this.panelCanvas) {
      ctx.save();
      ctx.translate(722, 822);
      ctx.rotate(-0.065);

      const swW = 192;
      const swH = 216;
      ctx.shadowColor = "rgba(18, 10, 4, 0.42)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;

      ctx.fillStyle = "#fffcf5";
      ctx.fillRect(-swW / 2, -swH / 2, swW, swH);

      ctx.shadowColor = "transparent";
      const srcW = this.panelCanvas.width;
      const srcH = this.panelCanvas.height;
      // 精准裁取 768×1536 下半部含竖版骑士织唛的区域
      ctx.drawImage(
        this.panelCanvas,
        srcW * 0.41,
        srcH * 0.73,
        srcW * 0.54,
        srcH * 0.26,
        -swW / 2 + 10,
        -swH / 2 + 10,
        swW - 20,
        swH - 42
      );

      // 小卡底边纤细流苏须
      ctx.strokeStyle = "#e8dcc9";
      ctx.lineWidth = 1.6;
      for (let i = -11; i <= 11; i++) {
        const tx = i * 7.2;
        ctx.beginPath();
        ctx.moveTo(tx, swH / 2 - 32);
        ctx.lineTo(tx + (i % 2 === 0 ? 1 : -1), swH / 2 - 14);
        ctx.stroke();
      }

      ctx.fillStyle = "#8a6630";
      ctx.font = '600 10px "Georgia", serif';
      ctx.textAlign = "center";
      ctx.fillText("100% WINTER CASHMERE", 0, swH / 2 - 8);
      ctx.restore();
    }

    // 左下角酒红烫金冬日火漆印章
    ctx.save();
    ctx.translate(142, 1076);
    ctx.rotate(-0.14);
    ctx.shadowColor = "rgba(44, 16, 12, 0.3)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;

    ctx.fillStyle = "#7e1d26";
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 46 + (i % 2 === 0 ? 3 : -2);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(245, 214, 146, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#f9e4ae";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 12px "Georgia", serif';
    ctx.fillText("✦ GIFT ✦", 0, -9);
    ctx.font = '600 14px "Georgia", serif';
    ctx.fillText(String(this.config.year || "2026"), 0, 10);
    ctx.restore();

    // 底部杂志级文案排印
    ctx.textAlign = "center";
    ctx.fillStyle = "#7d5618";
    ctx.font = '600 32px "Songti SC", "Georgia", serif';
    ctx.fillText(`${this.config.themeTitle} · ${this.config.year}`, 470, 1020);

    ctx.fillStyle = "#553b14";
    ctx.font = '400 23px "Songti SC", "Georgia", serif';
    ctx.fillText(this.config.scarfQuote, 470, 1080);

    ctx.fillStyle = "#96743d";
    ctx.font = 'italic 400 20px "Songti SC", "Georgia", serif';
    ctx.fillText(`To ${this.config.recipientName}  ·  From ${this.config.senderName}`, 470, 1138);

    return out.toDataURL("image/png");
  }
}
