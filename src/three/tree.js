import * as THREE from "three";
import { createCandyCaneTexture, createMemoryCardTexture } from "../textures.js";

// 第 2 幕 & 第 7 幕：圣诞树生长点亮（InstancedMesh 合批渲染）+ 柔和雪花 + 挥手散落成繁星与 3D 爱心星座 + 握拳聚拢成树
export class TreeStage {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.glowTex = glowTexture;

    this.root = new THREE.Group();
    this.mainGroup = new THREE.Group();
    this.snowGroup = new THREE.Group();
    this.bgStarGroup = new THREE.Group();
    this.photoMeshGroup = new THREE.Group();
    this.heartLines = null;
    this.treeStar = null;

    this.root.add(this.bgStarGroup);
    this.root.add(this.snowGroup);
    this.root.add(this.mainGroup);
    this.mainGroup.add(this.photoMeshGroup);
    this.scene.add(this.root);

    this.instancedMeshes = [];
    this.instancedParticles = [];
    this.photoParticles = [];
    this.mode = "TREE"; // 'TREE' | 'STARS' | 'FOCUS'
    this.focusTarget = null;
    this.focusIndex = -1;
    this.photoLoadToken = 0;
    this.growthProgress = 0;
    this.growing = false;
    this.heartLineOpacity = 0;
    this.elapsed = 0;

    // 复用矩阵与临时向量，避免帧内 GC 抖动
    this._dummy = new THREE.Object3D();
    this._tmpTarget = new THREE.Vector3();
    this._tmpScale = new THREE.Vector3();
    this._invMain = new THREE.Matrix4();
    this._desiredFocusWorld = new THREE.Vector3();

    this.config = {
      treeHeight: 20,
      treeRadius: 6.8,
      ornamentCount: 520,
      dustCount: 420,
      snowCount: 850
    };

    this._buildSkyBackdrop();
    this._buildSnow();
    this._buildTreeParticles();
    this._buildHeartConstellationLines();
  }

  _buildSkyBackdrop() {
    const count = 320;
    const positions = [];
    const colors = [];
    for (let i = 0; i < count; i++) {
      const r = 45 + Math.random() * 55;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta) * 0.7 + 10,
        -Math.abs(r * Math.cos(phi)) - 10
      );
      const warm = Math.random() > 0.35;
      colors.push(warm ? 1.0 : 0.82, warm ? 0.91 : 0.9, warm ? 0.72 : 1.0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      size: 0.85,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.bgStarGroup.add(new THREE.Points(geo, mat));
  }

  _buildSnow() {
    const geo = new THREE.BufferGeometry();
    const verts = [];
    for (let i = 0; i < this.config.snowCount; i++) {
      verts.push(
        (Math.random() - 0.5) * 90,
        (Math.random() - 0.5) * 70,
        (Math.random() - 0.5) * 70
      );
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xfff8eb,
      size: 0.55,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowGroup.add(this.snowPoints);
  }

  _buildTreeParticles() {
    const caneTex = createCandyCaneTexture();
    const sphereGeo = new THREE.SphereGeometry(0.42, 14, 14);
    const boxGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const crystalGeo = new THREE.OctahedronGeometry(0.36, 0);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.45, 0),
      new THREE.Vector3(0, 0.25, 0),
      new THREE.Vector3(0.1, 0.45, 0),
      new THREE.Vector3(0.28, 0.35, 0)
    ]);
    const candyGeo = new THREE.TubeGeometry(curve, 14, 0.07, 8, false);
    const fairyGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const dustGeo = new THREE.OctahedronGeometry(0.09, 0);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4cf76,
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 1.8,
      emissive: 0x3b2a06,
      emissiveIntensity: 0.35
    });
    const roseGoldMat = new THREE.MeshStandardMaterial({
      color: 0xeeb09b,
      metalness: 0.88,
      roughness: 0.2,
      emissive: 0x331410,
      emissiveIntensity: 0.25
    });
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x0a3018,
      metalness: 0.22,
      roughness: 0.65,
      emissive: 0x03180a,
      emissiveIntensity: 0.35
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xa61428,
      metalness: 0.35,
      roughness: 0.16,
      envMapIntensity: 1.6,
      emissive: 0x2c0308,
      emissiveIntensity: 0.35
    });
    const candyMat = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffe5a8 });
    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b6,
      transparent: true,
      opacity: 0.85
    });

    const buckets = {
      HEART_STAR: { geo: crystalGeo, mat: lightMat, records: [] },
      BOX: { geo: boxGeo, mat: greenMat, records: [] },
      GOLD_BOX: { geo: boxGeo, mat: goldMat, records: [] },
      GOLD_SPHERE: { geo: sphereGeo, mat: goldMat, records: [] },
      ROSE_SPHERE: { geo: sphereGeo, mat: roseGoldMat, records: [] },
      RED: { geo: sphereGeo, mat: redMat, records: [] },
      CANE: { geo: candyGeo, mat: candyMat, records: [] },
      FAIRY: { geo: fairyGeo, mat: fairyMat, records: [] },
      DUST: { geo: dustGeo, mat: dustMat, records: [] }
    };

    // 生成螺旋爱心星座上的关键坐标（54 颗星星连成浪漫爱心）
    this.heartVertices = [];
    const heartCount = 54;
    for (let i = 0; i < heartCount; i++) {
      const a = (i / heartCount) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(a), 3);
      const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      this.heartVertices.push(new THREE.Vector3(hx * 0.62, hy * 0.62 + 3.2, Math.sin(a * 3) * 1.4));
    }

    for (let i = 0; i < this.config.ornamentCount; i++) {
      const r = Math.random();
      let type;
      if (i < heartCount) {
        type = "HEART_STAR";
      } else if (r < 0.34) {
        type = "BOX";
      } else if (r < 0.58) {
        type = "GOLD_BOX";
      } else if (r < 0.78) {
        type = "GOLD_SPHERE";
      } else if (r < 0.9) {
        type = "ROSE_SPHERE";
      } else if (r < 0.96) {
        type = "RED";
      } else {
        type = "CANE";
      }

      const scale = type === "HEART_STAR" ? 0.52 : 0.38 + Math.random() * 0.45;
      const record = this._createParticleRecord(type, scale, i < heartCount ? i : -1, false, i * 0.618);
      record.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      buckets[type].records.push(record);
    }

    // 围绕树身的螺旋暖金灯带（140 颗小灯珠）
    const fairyCount = 140;
    for (let i = 0; i < fairyCount; i++) {
      const t = i / (fairyCount - 1);
      const y = t * this.config.treeHeight - this.config.treeHeight / 2;
      const radius = this.config.treeRadius * (1 - t) + 0.35;
      const angle = t * Math.PI * 14;
      const record = this._createParticleRecord("FAIRY", 1.0, -1, false, i * 0.41);
      record.posTree.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      record.position.copy(record.posTree);
      buckets.FAIRY.records.push(record);
    }

    // 光尘粒子
    for (let i = 0; i < this.config.dustCount; i++) {
      const s = 0.6 + Math.random() * 0.9;
      const record = this._createParticleRecord("DUST", s, -1, true, i * 0.73);
      buckets.DUST.records.push(record);
    }

    // 为每类粒子创建单一 InstancedMesh，把 ~1080 次 Draw Call 压缩到 <= 9 次
    Object.values(buckets).forEach((bucket) => {
      const count = bucket.records.length;
      if (!count) return;
      const instMesh = new THREE.InstancedMesh(bucket.geo, bucket.mat, count);
      instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      instMesh.frustumCulled = false;

      bucket.records.forEach((rec, idx) => {
        rec.instancedMesh = instMesh;
        rec.instanceId = idx;
        this._dummy.position.copy(rec.position);
        this._dummy.rotation.copy(rec.rotation);
        this._dummy.scale.setScalar(rec.scale);
        this._dummy.updateMatrix();
        instMesh.setMatrixAt(idx, this._dummy.matrix);
        this.instancedParticles.push(rec);
      });

      instMesh.instanceMatrix.needsUpdate = true;
      this.mainGroup.add(instMesh);
      this.instancedMeshes.push(instMesh);
    });

    // 树顶八角星
    const starGeo = new THREE.OctahedronGeometry(1.25, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe89e,
      emissive: 0xffb833,
      emissiveIntensity: 1.15,
      metalness: 0.95,
      roughness: 0.05
    });
    this.treeStar = new THREE.Mesh(starGeo, starMat);
    this.treeStar.position.set(0, this.config.treeHeight / 2 + 1.35, 0);
    this.mainGroup.add(this.treeStar);
  }

  _createParticleRecord(type, baseScale, heartIdx = -1, isDust = false, phaseSeed = 0) {
    const h = this.config.treeHeight;
    const halfH = h / 2;
    const t = Math.pow(Math.random(), 0.82);
    const y = t * h - halfH;
    let rMax = this.config.treeRadius * (1.0 - t);
    if (rMax < 0.45) rMax = 0.45;
    const angle = t * 48 * Math.PI + Math.random() * Math.PI;
    const r = rMax * (0.78 + Math.random() * 0.42);
    const posTree = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);

    let posStars;
    if (heartIdx >= 0 && this.heartVertices[heartIdx]) {
      posStars = this.heartVertices[heartIdx].clone();
    } else {
      const sr = isDust ? 18 + Math.random() * 24 : 14 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      posStars = new THREE.Vector3(
        sr * Math.sin(phi) * Math.cos(theta) * 1.35,
        sr * Math.sin(phi) * Math.sin(theta) * 0.85 + 2.5,
        sr * Math.cos(phi) - 6
      );
    }

    return {
      mesh: null,
      instancedMesh: null,
      instanceId: -1,
      type,
      isDust,
      isHeartStar: heartIdx >= 0,
      phaseSeed,
      baseScale,
      scale: baseScale,
      position: posTree.clone(),
      rotation: new THREE.Euler(0, 0, 0),
      posTree,
      posStars,
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 1.4
      )
    };
  }

  _buildHeartConstellationLines() {
    const pts = [];
    for (let i = 0; i < this.heartVertices.length; i++) {
      const a = this.heartVertices[i];
      const b = this.heartVertices[(i + 1) % this.heartVertices.length];
      pts.push(a, b);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xf4cf76,
      transparent: true,
      opacity: 0
    });
    this.heartLines = new THREE.LineSegments(geo, mat);
    this.mainGroup.add(this.heartLines);
  }

  loadPhotos(photoConfigs = []) {
    const token = ++this.photoLoadToken;

    for (let i = this.photoParticles.length - 1; i >= 0; i--) {
      this.photoMeshGroup.remove(this.photoParticles[i].mesh);
    }
    this.photoParticles = [];
    this.focusTarget = null;
    this.focusIndex = -1;
    if (this.mode === "FOCUS") {
      this.mode = "TREE";
    }

    if (!photoConfigs.length) {
      const defaults = [
        { title: "HAPPY", sub: "BIRTHDAY", color: "#f0cf85" },
        { title: "MERRY", sub: "CHRISTMAS", color: "#e9a79d" },
        { title: "2026", sub: "FOR YOU", color: "#ffe7ab" }
      ];
      defaults.forEach((d) => {
        this.addPhotoTexture(createMemoryCardTexture(d.title, d.sub, d.color), 1);
      });
      return;
    }

    photoConfigs.forEach((item) => {
      const src = typeof item === "string" ? item : item.src;
      if (!src) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (token !== this.photoLoadToken) return;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
        this.addPhotoTexture(tex, aspect);
      };
      img.src = src;
    });
  }

  addPhotoTexture(texture, aspect = 1) {
    const safeAspect = Math.max(0.45, Math.min(2.2, aspect || 1));
    const maxPhoto = 1.32;
    const pw = safeAspect >= 1 ? maxPhoto : maxPhoto * safeAspect;
    const ph = safeAspect >= 1 ? maxPhoto / safeAspect : maxPhoto;
    const fw = pw + 0.22;
    const fh = ph + 0.34;

    const frameGeo = new THREE.BoxGeometry(fw, fh, 0.06);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xf0cf85,
      metalness: 0.92,
      roughness: 0.14
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);

    const photoGeo = new THREE.PlaneGeometry(pw, ph);
    const photoMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xbcb8b0,
      side: THREE.DoubleSide
    });
    const photo = new THREE.Mesh(photoGeo, photoMat);
    photo.position.set(0, 0.05, 0.04);

    const group = new THREE.Group();
    group.add(frame, photo);
    group.scale.setScalar(this.growing ? 0.01 : 0.82);

    this.photoMeshGroup.add(group);
    const record = this._createParticleRecord("PHOTO", 0.82, -1, false, Math.random() * 6);
    record.mesh = group;
    record.frameWidth = fw;
    record.frameHeight = fh;

    const t = 0.22 + Math.random() * 0.52;
    const y = t * this.config.treeHeight - this.config.treeHeight / 2;
    const r = this.config.treeRadius * (1 - t) + 0.55;
    const a = Math.random() * Math.PI * 2;
    record.posTree.set(Math.cos(a) * r, y, Math.sin(a) * r);
    if (this.growing) {
      group.position.set(record.posTree.x, -10, record.posTree.z);
    } else {
      group.position.copy(record.posTree);
    }
    this.photoParticles.push(record);
  }

  focusNextPhoto() {
    if (!this.photoParticles.length) return false;
    this.growing = false;
    this.growthProgress = 1;
    this.focusIndex = (this.focusIndex + 1) % this.photoParticles.length;
    this.mode = "FOCUS";
    this.focusTarget = this.photoParticles[this.focusIndex].mesh;
    return true;
  }

  startGrowth() {
    this.mode = "TREE";
    this.focusTarget = null;
    this.growthProgress = 0;
    this.growing = true;
    this.heartLineOpacity = 0;

    for (const p of this.instancedParticles) {
      p.position.set(p.posTree.x * 0.3, -10, p.posTree.z * 0.3);
      p.scale = 0.01;
      this._dummy.position.copy(p.position);
      this._dummy.rotation.copy(p.rotation);
      this._dummy.scale.setScalar(0.01);
      this._dummy.updateMatrix();
      p.instancedMesh.setMatrixAt(p.instanceId, this._dummy.matrix);
    }
    for (const inst of this.instancedMeshes) {
      inst.instanceMatrix.needsUpdate = true;
    }

    for (const p of this.photoParticles) {
      p.mesh.position.set(p.posTree.x * 0.3, -10, p.posTree.z * 0.3);
      p.mesh.scale.setScalar(0.01);
    }
    if (this.treeStar) {
      this.treeStar.scale.setScalar(0.01);
      this.treeStar.visible = true;
    }
  }

  setMode(mode) {
    if (mode === "STARS") {
      this.mode = "STARS";
      this.focusTarget = null;
    } else if (mode === "TREE") {
      this.mode = "TREE";
      this.focusTarget = null;
    } else if (mode === "FOCUS") {
      this.focusNextPhoto();
    }
  }

  setStarVisible(visible) {
    if (this.treeStar) {
      this.treeStar.visible = visible;
    }
  }

  setVisible(visible) {
    this.root.visible = visible;
  }

  update(dt, camera, rotation, autoRotateSpeed = 0.25) {
    if (!this.root.visible) return;
    this.elapsed += dt;

    if (this.growing) {
      this.growthProgress = Math.min(1, this.growthProgress + dt / 2.2);
      if (this.growthProgress >= 1) this.growing = false;
    }
    const growEase = 1 - Math.pow(1 - this.growthProgress, 3);

    this.mainGroup.rotation.y = rotation.y;
    this.mainGroup.rotation.x = rotation.x;
    if (this.mode === "STARS") {
      if (autoRotateSpeed !== 0) {
        rotation.y += (0 - rotation.y) * Math.min(1, dt * 1.8);
        rotation.x += (0 - rotation.x) * Math.min(1, dt * 1.8);
      }
    } else if (this.mode !== "FOCUS" && autoRotateSpeed !== 0) {
      rotation.y += autoRotateSpeed * dt;
    }

    this.mainGroup.updateMatrixWorld(true);
    this._invMain.copy(this.mainGroup.matrixWorld).invert();
    const focusDist = 18;
    this._desiredFocusWorld.set(0, 1.5, camera.position.z - focusDist);

    const growLerp = Math.min(1, 7.2 * dt);
    const stdLerp = Math.min(1, 4.2 * dt);
    const scaleLerp = Math.min(1, 5 * dt);
    const rotLerp = Math.min(1, 2 * dt);

    // 1) 更新 1080 个 InstancedMesh 粒子（零堆分配）
    for (let i = 0; i < this.instancedParticles.length; i++) {
      const p = this.instancedParticles[i];
      if (this.growing) {
        const yTarget = THREE.MathUtils.lerp(-10, p.posTree.y, growEase);
        const xzScale = 0.2 + 0.8 * growEase;
        this._tmpTarget.set(p.posTree.x * xzScale, yTarget, p.posTree.z * xzScale);
      } else if (this.mode === "STARS" || this.mode === "FOCUS") {
        this._tmpTarget.copy(p.posStars);
      } else {
        this._tmpTarget.copy(p.posTree);
      }

      p.position.lerp(this._tmpTarget, this.growing ? growLerp : stdLerp);

      if (this.mode === "STARS") {
        p.rotation.x += p.spin.x * dt;
        p.rotation.y += p.spin.y * dt;
      } else {
        p.rotation.x = THREE.MathUtils.lerp(p.rotation.x, 0, rotLerp);
        p.rotation.z = THREE.MathUtils.lerp(p.rotation.z, 0, rotLerp);
        p.rotation.y += 0.45 * dt;
      }

      let s = p.baseScale;
      if (this.growing) {
        s = p.baseScale * growEase;
      } else if (p.isDust) {
        s = p.baseScale * (0.7 + 0.5 * Math.sin(this.elapsed * 3.5 + p.phaseSeed));
        if (this.mode === "TREE") s *= 0.65;
      } else if (p.isHeartStar && this.mode === "STARS") {
        s = p.baseScale * (1.25 + 0.25 * Math.sin(this.elapsed * 4 + p.phaseSeed));
      } else if (this.mode === "FOCUS") {
        s = p.baseScale * 0.7;
      }
      p.scale += (s - p.scale) * scaleLerp;

      this._dummy.position.copy(p.position);
      this._dummy.rotation.copy(p.rotation);
      this._dummy.scale.setScalar(p.scale);
      this._dummy.updateMatrix();
      p.instancedMesh.setMatrixAt(p.instanceId, this._dummy.matrix);
    }

    for (let i = 0; i < this.instancedMeshes.length; i++) {
      this.instancedMeshes[i].instanceMatrix.needsUpdate = true;
    }

    // 2) 更新照片相框粒子
    for (let i = 0; i < this.photoParticles.length; i++) {
      const p = this.photoParticles[i];
      const isFocused = this.mode === "FOCUS" && p.mesh === this.focusTarget;
      if (this.growing) {
        const yTarget = THREE.MathUtils.lerp(-10, p.posTree.y, growEase);
        const xzScale = 0.2 + 0.8 * growEase;
        this._tmpTarget.set(p.posTree.x * xzScale, yTarget, p.posTree.z * xzScale);
      } else if (isFocused) {
        this._tmpTarget.copy(this._desiredFocusWorld).applyMatrix4(this._invMain);
      } else if (this.mode === "STARS" || this.mode === "FOCUS") {
        this._tmpTarget.copy(p.posStars);
      } else {
        this._tmpTarget.copy(p.posTree);
      }

      const speed = this.growing ? 7.2 : isFocused ? 11.0 : 4.2;
      p.mesh.position.lerp(this._tmpTarget, Math.min(1, speed * dt));

      if (this.mode === "STARS") {
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
      } else if (isFocused) {
        p.mesh.lookAt(camera.position);
      } else {
        p.mesh.rotation.x = THREE.MathUtils.lerp(p.mesh.rotation.x, 0, rotLerp);
        p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, rotLerp);
        p.mesh.rotation.y += 0.45 * dt;
      }

      let s = p.baseScale;
      if (this.growing) {
        s = p.baseScale * growEase;
      } else if (this.mode === "STARS") {
        s = p.baseScale * 1.9;
      } else if (this.mode === "FOCUS") {
        if (isFocused) {
          const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * focusDist;
          const visW = visH * camera.aspect;
          const maxScaleW = (visW * 0.78) / (p.frameWidth || 1.54);
          const maxScaleH = (visH * 0.62) / (p.frameHeight || 1.66);
          s = Math.min(4.0, maxScaleW, maxScaleH);
        } else {
          s = p.baseScale * 0.7;
        }
      }
      this._tmpScale.set(s, s, s);
      p.mesh.scale.lerp(this._tmpScale, scaleLerp);
    }

    if (this.treeStar) {
      const starTargetScale = this.mode === "STARS" ? 0.01 : growEase;
      this._tmpScale.set(starTargetScale, starTargetScale, starTargetScale);
      this.treeStar.scale.lerp(this._tmpScale, Math.min(1, 4 * dt));
      this.treeStar.rotation.y += dt * 1.1;
    }

    if (this.heartLines) {
      const lineTarget = this.mode === "STARS" ? 0.62 : 0;
      this.heartLineOpacity += (lineTarget - this.heartLineOpacity) * Math.min(1, dt * 2.2);
      this.heartLines.material.opacity = this.heartLineOpacity;
      this.heartLines.visible = this.heartLineOpacity > 0.01;
    }

    const posArr = this.snowPoints.geometry.attributes.position.array;
    for (let i = 0; i < posArr.length; i += 3) {
      posArr[i + 1] -= dt * (1.1 + ((i % 7) * 0.2));
      posArr[i] += Math.sin(i * 0.07 + this.elapsed * 1.5) * dt * 0.35;
      if (posArr[i + 1] < -35) {
        posArr[i + 1] = 35;
        posArr[i] = (Math.random() - 0.5) * 90;
        posArr[i + 2] = (Math.random() - 0.5) * 70;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;
    this.bgStarGroup.rotation.y = Math.sin(this.elapsed * 0.06) * 0.05;
  }
}
