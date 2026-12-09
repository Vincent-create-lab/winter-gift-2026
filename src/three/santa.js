import * as THREE from "three";

// 第 1 幕：夜空明月 + 金色光影线条与光粒构成圣诞老人与麋鹿雪橇 + 星尘尾迹 + 抛物线投递礼物
export class SantaStage {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.glowTex = glowTexture;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.sleighGroup = new THREE.Group();
    this.giftParcel = new THREE.Group();
    this.trailParticles = [];
    this.elapsed = 0;
    this.duration = 7.2;
    this.dropped = false;
    this.landed = false;
    this.onGiftDropped = null;
    this.onComplete = null;

    this._buildMoon();
    this._buildLuminousSantaSleigh();
    this._buildGiftParcel();
  }

  _buildMoon() {
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, 10.5, -24);

    const moonGeo = new THREE.CircleGeometry(4.4, 48);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c8,
      transparent: true,
      opacity: 0.92
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moonGroup.add(moon);

    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffd680,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(22, 22, 1);
    halo.position.z = -0.2;
    moonGroup.add(halo);

    this.moonGroup = moonGroup;
    this.group.add(moonGroup);
  }

  _addGlowingCurve(points2d, zOffset = 0, color = 0xffe299, addParticles = true) {
    const vecs = points2d.map(([x, y]) => new THREE.Vector3(x, y, zOffset));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const sampled = curve.getPoints(32);

    const lineGeo = new THREE.BufferGeometry().setFromPoints(sampled);
    const lineMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92
    });
    this.sleighGroup.add(new THREE.Line(lineGeo, lineMat));

    if (addParticles) {
      const pGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(18));
      const pMat = new THREE.PointsMaterial({
        map: this.glowTex,
        color: 0xfff0c2,
        size: 0.42,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.sleighGroup.add(new THREE.Points(pGeo, pMat));
    }
  }

  _buildLuminousSantaSleigh() {
    // 雪橇底弧滑橇
    this._addGlowingCurve([
      [-2.8, -0.8], [-1.8, -0.95], [0.2, -0.95], [1.4, -0.82], [1.85, -0.35], [1.55, -0.1]
    ]);
    // 雪橇车身流线
    this._addGlowingCurve([
      [-2.5, -0.2], [-2.35, 0.55], [-1.5, 0.45], [-0.4, 0.15], [0.8, 0.25], [1.35, 0.55], [1.0, -0.65], [-2.1, -0.65], [-2.5, -0.2]
    ]);
    // 圣诞老人剪影（帽子 + 身体 + 挥手）
    this._addGlowingCurve([
      [-1.35, 0.45], [-1.3, 1.05], [-0.8, 1.25], [-0.45, 0.95], [-0.55, 0.45]
    ], 0.05, 0xffd478);
    // 圣诞帽尖垂下小球
    this._addGlowingCurve([
      [-1.05, 1.22], [-1.35, 1.55], [-1.72, 1.38]
    ], 0.05, 0xffeaaf);
    // 缰绳连接雪橇与麋鹿
    this._addGlowingCurve([
      [0.8, 0.65], [2.4, 0.55], [4.2, 0.72], [5.8, 0.78]
    ], 0, 0xf2c976, false);

    // 两只奔跑中的金色光影麋鹿
    [3.8, 5.7].forEach((ox, idx) => {
      const oy = idx === 0 ? 0.15 : 0.35;
      // 身体与脖颈
      this._addGlowingCurve([
        [ox - 0.7, oy], [ox - 0.1, oy + 0.15], [ox + 0.55, oy + 0.2], [ox + 0.85, oy + 0.85], [ox + 1.15, oy + 0.95]
      ]);
      // 前后奔跑腿
      this._addGlowingCurve([
        [ox - 0.5, oy], [ox - 0.85, oy - 0.55], [ox - 1.05, oy - 0.7]
      ], 0, 0xffe09c, false);
      this._addGlowingCurve([
        [ox + 0.45, oy + 0.15], [ox + 0.85, oy - 0.4], [ox + 1.1, oy - 0.52]
      ], 0, 0xffe09c, false);
      // 鹿角分叉
      this._addGlowingCurve([
        [ox + 0.9, oy + 1.0], [ox + 0.78, oy + 1.45], [ox + 0.58, oy + 1.68]
      ], 0, 0xffefbd, false);
      this._addGlowingCurve([
        [ox + 0.82, oy + 1.25], [ox + 1.08, oy + 1.52]
      ], 0, 0xffefbd, false);
    });

    // 领头鹿红金微光鼻尖
    const nose = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xff7b72,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    }));
    nose.scale.set(0.75, 0.75, 1);
    nose.position.set(6.95, 1.3, 0.1);
    this.sleighGroup.add(nose);

    this.sleighGroup.scale.setScalar(1.15);
    this.group.add(this.sleighGroup);
  }

  _buildGiftParcel() {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x99182c,
        emissive: 0x3b0610,
        roughness: 0.35,
        metalness: 0.25
      })
    );
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xf4d284,
      emissive: 0x805d1c,
      metalness: 0.9,
      roughness: 0.15
    });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.94, 0.18), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.94, 0.94), ribbonMat);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffe19c,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    glow.scale.set(3.2, 3.2, 1);

    this.giftParcel.add(box, r1, r2, glow);
    this.giftParcel.visible = false;
    this.group.add(this.giftParcel);
  }

  _spawnTrailParticle(pos, count = 2, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex,
        color: Math.random() > 0.3 ? 0xffe092 : 0xfff6d8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const s = 0.25 + Math.random() * 0.45;
      sp.scale.set(s, s, 1);
      sp.position.copy(pos).add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.5
      ));
      sp.userData = {
        vel: new THREE.Vector3(
          (-0.8 - Math.random() * 1.4) * speedScale,
          (-0.2 + (Math.random() - 0.5) * 0.8) * speedScale,
          (Math.random() - 0.5) * 0.5
        ),
        life: 0,
        maxLife: 0.9 + Math.random() * 0.9,
        baseScale: s
      };
      this.group.add(sp);
      this.trailParticles.push(sp);
    }
  }

  enter(onGiftDropped, onComplete) {
    this.onGiftDropped = onGiftDropped;
    this.onComplete = onComplete;
    this.elapsed = 0;
    this.dropped = false;
    this.landed = false;
    this.giftParcel.visible = false;
    this.sleighGroup.visible = true;
    this.sleighGroup.position.set(-28, 8.5, -10);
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

  update(dt) {
    if (!this.group.visible) return;
    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / this.duration);

    // 雪橇自左向右弧线飞过明月前
    const x = THREE.MathUtils.lerp(-28, 30, t);
    const y = 9.2 + Math.sin(t * Math.PI) * 3.4 + Math.sin(t * 14) * 0.25;
    const z = THREE.MathUtils.lerp(-14, -8, Math.sin(t * Math.PI));
    this.sleighGroup.position.set(x, y, z);
    this.sleighGroup.rotation.z = Math.cos(t * Math.PI) * 0.14;

    if (t < 0.92) {
      this._spawnTrailParticle(new THREE.Vector3(x - 2.6, y - 0.4, z), 2, 1.0);
    }

    // 飞到中央附近时投下礼物盒
    if (!this.dropped && t >= 0.43) {
      this.dropped = true;
      this.giftParcel.visible = true;
      this.giftParcel.position.set(x - 1.0, y - 0.8, z);
      this.dropStartTime = this.elapsed;
      this.dropStartPos = this.giftParcel.position.clone();
      if (this.onGiftDropped) this.onGiftDropped();
    }

    if (this.dropped && !this.landed) {
      const dropProgress = Math.min(1, (this.elapsed - this.dropStartTime) / 2.2);
      const ease = 1 - Math.pow(1 - dropProgress, 2);
      const targetPos = new THREE.Vector3(0, -9.2, 4.2);
      this.giftParcel.position.lerpVectors(this.dropStartPos, targetPos, ease);
      this.giftParcel.position.y += Math.sin(dropProgress * Math.PI) * 2.2;
      this.giftParcel.rotation.y += dt * 3.2;
      this.giftParcel.rotation.z = Math.sin(dropProgress * Math.PI * 2) * 0.2;
      this._spawnTrailParticle(this.giftParcel.position, 2, 0.35);

      if (dropProgress >= 1) {
        this.landed = true;
        this._spawnTrailParticle(targetPos, 24, 1.6);
      }
    }

    // 更新星尘粒子寿命
    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const p = this.trailParticles[i];
      p.userData.life += dt;
      if (p.userData.life >= p.userData.maxLife) {
        this.group.remove(p);
        p.material.dispose();
        this.trailParticles.splice(i, 1);
      } else {
        const k = 1 - p.userData.life / p.userData.maxLife;
        p.position.addScaledVector(p.userData.vel, dt);
        p.material.opacity = k * 0.9;
        const s = p.userData.baseScale * (0.4 + 0.6 * k);
        p.scale.set(s, s, 1);
      }
    }

    if (t >= 1 && this.landed && this.onComplete) {
      const cb = this.onComplete;
      this.onComplete = null;
      cb();
    }
  }
}
