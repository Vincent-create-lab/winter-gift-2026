import * as THREE from "three";

// 第 3 幕：生日许愿环节 —— 树顶星变为生日蜡烛，支持吹气/点击熄灭并绽放烟花
export class WishStage {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.glowTex = glowTexture;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.candleGroup = new THREE.Group();
    this.candleGroup.position.set(0, 11.4, 0);
    this.group.add(this.candleGroup);

    this.fireworks = [];
    this.smokePuffs = [];
    this.extinguished = false;
    this.blowEnergy = 0;
    this.elapsed = 0;
    this.afterBlowTimer = 0;
    this.onExtinguished = null;
    this.onComplete = null;
    this.onFireworkBoom = null;

    this._buildCandle();
  }

  _buildCandle() {
    // 象牙白金条纹蜡烛柱
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 2.3, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfff5e4,
        roughness: 0.35,
        metalness: 0.05,
        emissive: 0x261a08,
        emissiveIntensity: 0.25
      })
    );
    const goldBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.52, 0.25, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0cf85, metalness: 0.95, roughness: 0.15 })
    );
    goldBase.position.y = -1.15;

    const wick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8),
      new THREE.MeshBasicMaterial({ color: 0x222222 })
    );
    wick.position.y = 1.28;

    // 烛火水滴造型 + 暖光光晕
    this.flameGroup = new THREE.Group();
    this.flameGroup.position.y = 1.65;

    const flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.85, 16),
      new THREE.MeshBasicMaterial({ color: 0xffd275 })
    );
    flameMesh.position.y = 0.25;

    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.5, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff9e2 })
    );
    innerFlame.position.y = 0.18;

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffb84d,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    halo.scale.set(4.5, 4.5, 1);
    halo.position.y = 0.25;

    this.flameLight = new THREE.PointLight(0xffb84d, 4.5, 26);
    this.flameLight.position.y = 0.4;

    this.flameGroup.add(flameMesh, innerFlame, halo, this.flameLight);
    this.candleGroup.add(body, goldBase, wick, this.flameGroup);
  }

  enter({ onExtinguished, onFireworkBoom, onComplete }) {
    this.onExtinguished = onExtinguished;
    this.onFireworkBoom = onFireworkBoom;
    this.onComplete = onComplete;
    this.extinguished = false;
    this.blowEnergy = 0;
    this.elapsed = 0;
    this.afterBlowTimer = 0;
    this.flameGroup.visible = true;
    this.flameGroup.scale.setScalar(1);
    this.candleGroup.scale.setScalar(0.01);
    this.group.visible = true;
    this._clearEffects();
  }

  exit() {
    this.group.visible = false;
    this._clearEffects();
  }

  _clearEffects() {
    while (this.fireworks.length) {
      const p = this.fireworks.pop();
      this.group.remove(p);
      p.material.dispose();
    }
    while (this.smokePuffs.length) {
      const s = this.smokePuffs.pop();
      this.group.remove(s);
      s.material.dispose();
    }
  }

  setBlowEnergy(energy) {
    this.blowEnergy = Math.max(0, Math.min(1, energy));
  }

  extinguish() {
    if (this.extinguished) return;
    this.extinguished = true;
    this.flameGroup.visible = false;
    if (this.onExtinguished) this.onExtinguished();

    // 生成轻柔升起的白色烟雾
    for (let i = 0; i < 12; i++) {
      const smoke = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xd8dce8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      }));
      smoke.position.set(
        (Math.random() - 0.5) * 0.35,
        13.1 + Math.random() * 0.4,
        (Math.random() - 0.5) * 0.35
      );
      const sc = 0.65 + Math.random() * 0.6;
      smoke.scale.set(sc, sc, 1);
      smoke.userData = {
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4),
        life: 0,
        maxLife: 1.5
      };
      this.group.add(smoke);
      this.smokePuffs.push(smoke);
    }

    // 分批绽放 5 朵金色/玫瑰金烟花
    const bursts = [
      { delay: 0.12, pos: new THREE.Vector3(0, 13.5, -2), color: 0xffe299 },
      { delay: 0.45, pos: new THREE.Vector3(-9, 10.5, -6), color: 0xf4a89d },
      { delay: 0.78, pos: new THREE.Vector3(9.5, 11.2, -5), color: 0xfff0c4 },
      { delay: 1.15, pos: new THREE.Vector3(-4.5, 14.5, -7), color: 0xffcc70 },
      { delay: 1.45, pos: new THREE.Vector3(5.2, 14.0, -6), color: 0xf8c3b9 }
    ];
    bursts.forEach((b) => {
      setTimeout(() => {
        if (!this.group.visible) return;
        this._spawnFireworkBurst(b.pos, b.color);
        if (this.onFireworkBoom) this.onFireworkBoom();
      }, b.delay * 1000);
    });
  }

  _spawnFireworkBurst(origin, color) {
    const count = 56;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4.2 + Math.random() * 6.5;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex,
        color,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const s = 0.45 + Math.random() * 0.5;
      sp.scale.set(s, s, 1);
      sp.position.copy(origin);
      sp.userData = {
        vel: new THREE.Vector3(
          speed * Math.sin(phi) * Math.cos(theta),
          speed * Math.sin(phi) * Math.sin(theta),
          speed * Math.cos(phi)
        ),
        life: 0,
        maxLife: 1.35 + Math.random() * 0.55,
        baseScale: s
      };
      this.group.add(sp);
      this.fireworks.push(sp);
    }
  }

  update(dt) {
    if (!this.group.visible) return;
    this.elapsed += dt;
    this.candleGroup.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 6));

    if (!this.extinguished) {
      const wobble = Math.sin(this.elapsed * 14) * 0.08 + this.blowEnergy * 0.55;
      this.flameGroup.rotation.z = wobble;
      const sy = 1 + Math.sin(this.elapsed * 20) * 0.08 - this.blowEnergy * 0.25;
      const sx = 1 + this.blowEnergy * 0.25;
      this.flameGroup.scale.set(sx, Math.max(0.55, sy), sx);
      this.flameLight.intensity = 4.0 + Math.sin(this.elapsed * 17) * 0.8;
    } else {
      this.afterBlowTimer += dt;
      if (this.afterBlowTimer >= 2.85 && this.onComplete) {
        const cb = this.onComplete;
        this.onComplete = null;
        cb();
      }
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const s = this.smokePuffs[i];
      s.userData.life += dt;
      if (s.userData.life >= s.userData.maxLife) {
        this.group.remove(s);
        s.material.dispose();
        this.smokePuffs.splice(i, 1);
      } else {
        const k = 1 - s.userData.life / s.userData.maxLife;
        s.position.addScaledVector(s.userData.vel, dt);
        s.material.opacity = k * 0.4;
        s.scale.addScalar(dt * 0.9);
      }
    }

    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const p = this.fireworks[i];
      p.userData.life += dt;
      if (p.userData.life >= p.userData.maxLife) {
        this.group.remove(p);
        p.material.dispose();
        this.fireworks.splice(i, 1);
      } else {
        const k = 1 - p.userData.life / p.userData.maxLife;
        p.userData.vel.y -= 4.2 * dt;
        p.userData.vel.multiplyScalar(0.985);
        p.position.addScaledVector(p.userData.vel, dt);
        p.material.opacity = k;
        const sc = p.userData.baseScale * (0.35 + 0.65 * k);
        p.scale.set(sc, sc, 1);
      }
    }
  }
}
