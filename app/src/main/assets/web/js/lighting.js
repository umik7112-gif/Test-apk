// lighting.js — Cinematic horror lighting, flickering fluorescents, emergency glow & floating dust motes
import * as THREE from 'three';

export class LightingSystem {
  constructor(scene, hospital) {
    this.scene = scene;
    this.hospital = hospital;
    this.powerRestored = false;
    this.ceilingLights = [];
    this.dustPoints = null;
    this.blackoutTimer = 18.0;
    this.blackoutActive = 0;

    this.initBaseAmbient();
    this.initCeilingLights();
    this.initDustMotes(180);
  }

  initBaseAmbient() {
    // Low moody ambient so corridors are dark and scary, yet architectural silhouettes stay crisp & readable
    this.hemiLight = new THREE.HemisphereLight(0x526b7d, 0x1a1e22, 0.42);
    this.scene.add(this.hemiLight);

    // Subtle cool night moonlight tint coming softly from top windows
    this.ambient = new THREE.AmbientLight(0x283642, 0.36);
    this.scene.add(this.ambient);
  }

  initCeilingLights() {
    // Select key ceiling fixtures to carry real dynamic PointLights (budget-friendly for Android WebView!)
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
      const light = new THREE.PointLight(baseColor, isEmergency ? 9.5 : 8.0, 15.0, 1.5);
      light.position.set(a.x, a.y - 0.1, a.z);
      light.castShadow = false;
      this.scene.add(light);
      this.ceilingLights.push({
        light,
        anchor: a,
        baseColor,
        isEmergency,
        baseIntensity: isEmergency ? 9.5 : 8.5,
        phase: Math.random() * 100,
      });
    });

    this.applyPowerState();
  }

  initDustMotes(count) {
    if (this.dustPoints) {
      this.scene.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
    }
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
      opacity: 0.34,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  setQuality(preset) {
    this.initDustMotes(preset.dustCount);
    this.ceilingLights.forEach((cl, idx) => {
      cl.light.visible = idx < preset.maxLights;
    });
  }

  setPowerRestored(val) {
    this.powerRestored = val;
    this.applyPowerState();
  }

  applyPowerState() {
    if (this.powerRestored) {
      this.hemiLight.intensity = 0.68;
      this.ambient.intensity = 0.55;
      this.hospital.lightAnchors.forEach((a) => {
        a.tubeMat.emissive.setHex(a.roomId === 'operasi' ? 0xb5f3ff : 0xdff5ff);
        a.tubeMat.emissiveIntensity = 1.65;
      });
    } else {
      // Dim creepy post-outage emergency mood
      this.hemiLight.intensity = 0.38;
      this.ambient.intensity = 0.28;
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

  update(dt, time) {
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

    for (const cl of this.ceilingLights) {
      let mult = this.powerRestored ? 1.55 : cl.isEmergency ? 0.95 : (cl.anchor.roomId === 'koridor_n' || cl.anchor.roomId === 'resepsionis' ? 0.42 : 0.16);
      if (cl.anchor.flicker) {
        const wave = Math.sin(time * 7.3 + cl.phase) * Math.sin(time * 19.1 + cl.phase * 0.7);
        if (wave > 0.72) mult *= 0.2;
        else if (wave > 0.55) mult *= 0.65;
      }
      cl.light.intensity = cl.baseIntensity * mult * surgeMult;
      if (this.powerRestored) {
        cl.light.color.setHex(cl.anchor.roomId === 'operasi' ? 0xbef2ff : 0xdeeff2);
      } else {
        cl.light.color.setHex(cl.baseColor);
      }
    }

    // Gentle upward drift of suspended hospital dust particles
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
