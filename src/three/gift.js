import * as THREE from "three";

// 第 4 幕：精致 3D 天鹅绒礼物盒（支持双手推开手势或手指滑动丝带拉开，盒盖弹开并绽放光芒）
export class GiftBoxStage {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.glowTex = glowTexture;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.boxGroup = new THREE.Group();
    this.lidGroup = new THREE.Group();
    this.bowGroup = new THREE.Group();
    this.ribbonEnds = [];
    this.sparkles = [];

    this.progress = 0; // 0..1
    this.opened = false;
    this.openTimer = 0;
    this.elapsed = 0;
    this.onOpened = null;

    this._buildGiftBox();
  }

  _buildGiftBox() {
    const velvetMat = new THREE.MeshStandardMaterial({
      color: 0x7b1224,
      roughness: 0.72,
      metalness: 0.1,
      emissive: 0x220309,
      emissiveIntensity: 0.45
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4cf76,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0x5c3f0a,
      emissiveIntensity: 0.35
    });

    // 盒身
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 5.6), velvetMat);
    base.position.y = -0.3;
    this.boxGroup.add(base);

    // 盒身竖向金色丝带
    const sideRibbon1 = new THREE.Mesh(new THREE.BoxGeometry(5.72, 4.24, 0.75), goldMat);
    sideRibbon1.position.y = -0.3;
    const sideRibbon2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.24, 5.72), goldMat);
    sideRibbon2.position.y = -0.3;
    this.boxGroup.add(sideRibbon1, sideRibbon2);

    // 盒内发光核心
    this.innerGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.15,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    this.innerGlow.scale.set(9, 9, 1);
    this.innerGlow.position.y = 1.6;
    this.boxGroup.add(this.innerGlow);

    // 盒盖铰链枢轴（位于盒背上方边缘）
    this.lidGroup.position.set(0, 1.85, -2.9);
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.15, 6.0), velvetMat);
    lidMesh.position.set(0, 0.45, 2.9);
    const lidRibbon1 = new THREE.Mesh(new THREE.BoxGeometry(6.08, 1.22, 0.78), goldMat);
    lidRibbon1.position.set(0, 0.46, 2.9);
    const lidRibbon2 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.22, 6.08), goldMat);
    lidRibbon2.position.set(0, 0.46, 2.9);
    this.lidGroup.add(lidMesh, lidRibbon1, lidRibbon2);

    // 盒顶立体蝴蝶结（可随拆封进度松开并向两边拉开）
    this.bowGroup.position.set(0, 1.2, 2.9);
    const loopGeo = new THREE.TorusGeometry(0.82, 0.18, 14, 28);
    const loopL = new THREE.Mesh(loopGeo, goldMat);
    loopL.position.set(-0.75, 0.35, 0);
    loopL.rotation.set(0.35, 0.45, 0.3);
    const loopR = new THREE.Mesh(loopGeo, goldMat);
    loopR.position.set(0.75, 0.35, 0);
    loopR.rotation.set(0.35, -0.45, -0.3);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), goldMat);
    knot.position.y = 0.2;

    const tailL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.36), goldMat);
    tailL.position.set(-1.1, -0.05, 0.4);
    tailL.rotation.set(0.1, -0.35, -0.2);
    const tailR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.36), goldMat);
    tailR.position.set(1.1, -0.05, 0.4);
    tailR.rotation.set(0.1, 0.35, 0.2);

    this.ribbonEnds = [loopL, loopR, tailL, tailR];
    this.bowGroup.add(loopL, loopR, knot, tailL, tailR);
    this.lidGroup.add(this.bowGroup);

    this.boxGroup.add(this.lidGroup);
    this.boxGroup.position.set(0, -1.2, 18);
    this.group.add(this.boxGroup);
  }

  enter(onOpened) {
    this.onOpened = onOpened;
    this.progress = 0;
    this.opened = false;
    this.openTimer = 0;
    this.elapsed = 0;
    this.lidGroup.rotation.x = 0;
    this.bowGroup.visible = true;
    this.bowGroup.scale.setScalar(1);
    this.boxGroup.scale.setScalar(0.05);
    this.group.visible = true;
    this._applyRibbonProgress(0);
    this._clearSparkles();
  }

  exit() {
    this.group.visible = false;
    this._clearSparkles();
  }

  _clearSparkles() {
    while (this.sparkles.length) {
      const s = this.sparkles.pop();
      this.group.remove(s);
      s.material.dispose();
    }
  }

  setProgress(p) {
    if (this.opened) return;
    this.progress = Math.max(0, Math.min(1, p));
    this._applyRibbonProgress(this.progress);
    if (this.progress >= 0.96) {
      this._triggerOpen();
    }
  }

  _applyRibbonProgress(p) {
    const [loopL, loopR, tailL, tailR] = this.ribbonEnds;
    loopL.position.x = -0.75 - p * 1.9;
    loopR.position.x = 0.75 + p * 1.9;
    tailL.position.x = -1.1 - p * 2.4;
    tailR.position.x = 1.1 + p * 2.4;
    this.bowGroup.position.y = 1.2 + p * 0.7;
    this.innerGlow.material.opacity = 0.18 + p * 0.65;
    this.lidGroup.rotation.x = -p * 0.14;
  }

  _triggerOpen() {
    if (this.opened) return;
    this.opened = true;
    this.openTimer = 0;
    this.bowGroup.visible = false;

    for (let i = 0; i < 42; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex,
        color: i % 2 === 0 ? 0xffe4a0 : 0xf4a89d,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const sc = 0.4 + Math.random() * 0.65;
      sp.scale.set(sc, sc, 1);
      sp.position.set((Math.random() - 0.5) * 3, 1.0, 18 + (Math.random() - 0.5) * 3);
      sp.userData = {
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          3.5 + Math.random() * 6.5,
          (Math.random() - 0.5) * 6
        ),
        life: 0,
        maxLife: 1.5 + Math.random() * 0.6,
        baseScale: sc
      };
      this.group.add(sp);
      this.sparkles.push(sp);
    }
  }

  update(dt) {
    if (!this.group.visible) return;
    this.elapsed += dt;

    this.boxGroup.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 5));

    if (!this.opened) {
      this.boxGroup.rotation.y = Math.sin(this.elapsed * 0.9) * 0.18;
      this.boxGroup.position.y = -1.2 + Math.sin(this.elapsed * 2.1) * 0.18;
    } else {
      this.openTimer += dt;
      const t = Math.min(1, this.openTimer / 1.1);
      const easeOutBack = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
      this.lidGroup.rotation.x = -1.85 * Math.min(1.12, easeOutBack);
      this.innerGlow.scale.lerp(new THREE.Vector3(16, 16, 1), Math.min(1, dt * 4));
      this.innerGlow.material.opacity = 0.95;

      if (this.openTimer >= 1.55 && this.onOpened) {
        const cb = this.onOpened;
        this.onOpened = null;
        cb();
      }
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.userData.life += dt;
      if (s.userData.life >= s.userData.maxLife) {
        this.group.remove(s);
        s.material.dispose();
        this.sparkles.splice(i, 1);
      } else {
        const k = 1 - s.userData.life / s.userData.maxLife;
        s.userData.vel.y -= 2.4 * dt;
        s.position.addScaledVector(s.userData.vel, dt);
        s.material.opacity = k;
        const sc = s.userData.baseScale * (0.4 + 0.6 * k);
        s.scale.set(sc, sc, 1);
      }
    }
  }
}
