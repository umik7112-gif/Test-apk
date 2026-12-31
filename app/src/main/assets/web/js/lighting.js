// lighting.js — Optimized horror lighting capped at max 4 local lights on Rendah (3 closest ceiling + 1 flashlight)
import * as THREE from 'three';

export class LightingSystem {
  constructor(scene, hospital) {
    this.scene = scene;
    this.hospital = hospital;
    this.powerRestored = false;
    this.maxCeilingLights = 3;
    this.lightCandidates = [];
    this.activePool = [];
    this.dustPoints = null;
    this.blackoutTimer = 18.0;
    this.blackoutActive = 0;

    this.initBaseAmbient();
    this.initCeilingLights();
  }

  initBaseAmbient() {
    // Low moody fill so corridors stay eerie yet readable with zero extra PointLights
    this.hemiLight = new THREE.HemisphereLight(0x526b7d, 0x1a1e22, 0.48);
    this.scene.add(this.hemiLight);
  }

  initCeilingLights() {
    const keyRooms = new Set([
      'koridor_n', 'koridor_w', 'koridor_e', 'resepsionis', 'entrance',
      'operasi', 'igd', 'dokter', 'farmasi', 'admin',
    ]);

    const seen = new Set();
    this.hospital.lightAnchors.forEach((a) => {
      if (!keyRooms.has(a.roomId)) return;
      if (a.roomId === 'koridor_n' && seen.has('koridor_n') && Math.abs(a.x) > 1) return;
      seen.add(a.roomId);

      const isEmergency = a.roomId === 'igd' || a.roomId === 'entrance';
      const baseColor = isEmergency ? 0xff7b66 : a.roomId === 'operasi' ? 0xc2f0ff : 0xcde4e8;
      this.lightCandidates.push({
        anchor: a,
        baseColor,
        isEmergency,
        baseIntensity: isEmergency ? 9.5 : 8.5,
        phase: Math.random() * 100,
      });
    });

    // Allocate a fixed reusable pool of PointLights so shader uniform count stays tiny (max 3 on Rendah!)
    for (let i = 0; i < 7; i++) {
      const l = new THREE.PointLight(0xcde4e8, 0, 14.0, 1.5);
      l.castShadow = false;
      l.visible = false;
      this.scene.add(l);
      this.activePool.push(l);
    }

    this.applyPowerState();
  }

  initDustMotes(count) {
    if (this.dustPoints) {
      this.scene.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
      this.dustPoints.material.dispose();
      this.dustPoints = null;
    }
    if (count <= 0) return;

    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 36;
      pos[i * 3 + 1] = 0.25 + Math.random() * 2.95;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 25;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xd8e2e6,
      size: 0.032,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  setQuality(preset) {
    this.maxCeilingLights = Math.min(preset.maxCeilingLights, this.activePool.length);
    this.initDustMotes(preset.dustCount);
    this.activePool.forEach((l, idx) => {
      if (idx >= this.maxCeilingLights) {
        l.visible = false;
        l.intensity = 0;
      }
    });
  }

  setPowerRestored(val) {
    this.powerRestored = val;
    this.applyPowerState();
  }

  applyPowerState() {
    if (this.powerRestored) {
      this.hemiLight.intensity = 0.85;
      this.hospital.lightAnchors.forEach((a) => {
        a.tubeMat.emissive.setHex(a.roomId === 'operasi' ? 0xb5f3ff : 0xdff5ff);
        a.tubeMat.emissiveIntensity = 1.65;
      });
    } else {
      this.hemiLight.intensity = 0.48;
      this.hospital.lightAnchors.forEach((a) => {
        if (a.roomId === 'igd' || a.roomId === 'entrance') {
          a.tubeMat.emissive.setHex(0xff5240);
          a.tubeMat.emissiveIntensity = 1.25;
        } else if (a.roomId === 'koridor_n' || a.roomId === 'resepsionis') {
          a.tubeMat.emissive.setHex(0xb8dce0);
          a.tubeMat.emissiveIntensity = 0.65;
        } else {
          a.tubeMat.emissive.setHex(0x28383d);
          a.tubeMat.emissiveIntensity = 0.14;
        }
      });
    }
  }

  update(dt, time, focusPos) {
    // Occasional brief hospital electrical surge dip
    if (!this.powerRestored) {
      this.blackoutTimer -= dt;
      if (this.blackoutTimer <= 0) {
        this.blackoutActive = 0.8 + Math.random() * 0.9;
        this.blackoutTimer = 19 + Math.random() * 14;
      }
    }
    const surgeMult = this.blackoutActive > 0 ? (Math.sin(time * 38) > 0.35 ? 0.25 : 0.72) : 1.0;
    if (this.blackoutActive > 0) this.blackoutActive -= dt;

    // Pick only the N closest ceiling fixtures to the camera/player so active lights stay <= maxCeilingLights
    const fx = focusPos ? focusPos.x : 0;
    const fz = focusPos ? focusPos.z : 0;
    const ranked = this.lightCandidates
      .map((c) => {
        const dx = c.anchor.x - fx;
        const dz = c.anchor.z - fz;
        return { c, d2: dx * dx + dz * dz };
      })
      .sort((a, b) => a.d2 - b.d2);

    for (let i = 0; i < this.activePool.length; i++) {
      const light = this.activePool[i];
      if (i >= this.maxCeilingLights || i >= ranked.length) {
        light.visible = false;
        continue;
      }
      const cl = ranked[i].c;
      let mult = this.powerRestored
        ? 1.55
        : cl.isEmergency
          ? 0.95
          : cl.anchor.roomId === 'koridor_n' || cl.anchor.roomId === 'resepsionis'
            ? 0.45
            : 0.22;
      if (cl.anchor.flicker) {
        const wave = Math.sin(time * 7.3 + cl.phase) * Math.sin(time * 19.1 + cl.phase * 0.7);
        if (wave > 0.72) mult *= 0.2;
        else if (wave > 0.55) mult *= 0.65;
      }
      light.visible = true;
      light.position.set(cl.anchor.x, cl.anchor.y - 0.1, cl.anchor.z);
      light.intensity = cl.baseIntensity * mult * surgeMult;
      light.color.setHex(
        this.powerRestored
          ? cl.anchor.roomId === 'operasi' ? 0xbef2ff : 0xdeeff2
          : cl.baseColor
      );
    }

    // Gentle upward drift of suspended hospital dust particles (skipped entirely on Rendah)
    if (this.dustPoints) {
      const pos = this.dustPoints.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.04 + (i % 5) * 0.01);
        if (y > 3.2) y = 0.2;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
  }
}
