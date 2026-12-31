// textures.js — Crisp procedural PBR textures (albedo, normal, roughness, AO, signage)
import * as THREE from 'three';

// Deterministic PRNG for repeatable, clean procedural surface grain
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, isColor = true, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Convert a height canvas (0..255 grayscale) into a tangent-space normal map canvas
function heightToNormalCanvas(heightCanvas, strength = 1.6) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d');
  const src = hctx.getImageData(0, 0, w, h).data;
  const outCanvas = makeCanvas(w, h);
  const octx = outCanvas.getContext('2d');
  const out = octx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      dst[i] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return outCanvas;
}

export class TextureLibrary {
  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = maxAnisotropy;
    this.cache = new Map();
    this.matCache = new Map();
    this.materials = {};
    this.initMaterials();
  }

  setAnisotropy(val) {
    this.maxAnisotropy = val;
    this.cache.forEach((tex) => {
      if (tex && tex.isTexture) {
        tex.anisotropy = val;
        tex.needsUpdate = true;
      }
    });
  }

  createWallTextures() {
    const sz = 512;
    const rng = mulberry32(101);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const hgt = makeCanvas(sz, sz);
    const hctx = hgt.getContext('2d');
    const rgh = makeCanvas(sz, sz);
    const rctx = rgh.getContext('2d');

    // Upper aged warm-sage/off-white plaster
    const grad = ctx.createLinearGradient(0, 0, 0, sz);
    grad.addColorStop(0, '#c6c4b7');
    grad.addColorStop(0.58, '#b9b8aa');
    grad.addColorStop(0.60, '#5a6868');
    grad.addColorStop(0.615, '#8c8f87');
    grad.addColorStop(0.625, '#4c5e60');
    grad.addColorStop(0.95, '#3b4a4c');
    grad.addColorStop(1, '#262d2f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sz, sz);

    // Base height & roughness
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);
    // Chair rail raised slightly
    hctx.fillStyle = '#c8c8c8';
    hctx.fillRect(0, sz * 0.598, sz, sz * 0.022);

    rctx.fillStyle = '#d4d4d4';
    rctx.fillRect(0, 0, sz, sz * 0.6);
    // Lower vinyl dado slightly semi-gloss
    rctx.fillStyle = '#929292';
    rctx.fillRect(0, sz * 0.6, sz, sz * 0.4);

    // Plaster speckles & aging grime streaks
    for (let i = 0; i < 2400; i++) {
      const x = rng() * sz;
      const y = rng() * sz;
      const r = 0.6 + rng() * 2.2;
      const dark = rng() < 0.5;
      ctx.fillStyle = dark ? `rgba(38,40,35,${0.03 + rng() * 0.05})` : `rgba(225,222,208,${0.02 + rng() * 0.04})`;
      ctx.fillRect(x, y, r, r);
      const hv = dark ? 115 : 140;
      hctx.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
      hctx.fillRect(x, y, r, r);
    }

    // Vertical water stains near top & bottom
    for (let i = 0; i < 16; i++) {
      const x = rng() * sz;
      const w = 8 + rng() * 28;
      const len = 60 + rng() * 160;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(45,42,32,${0.09 + rng() * 0.08})`);
      g.addColorStop(1, 'rgba(45,42,32,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w, len);
    }

    // Subtle hairline cracks
    ctx.strokeStyle = 'rgba(30,28,25,0.48)';
    hctx.strokeStyle = 'rgba(35,35,35,0.75)';
    for (let i = 0; i < 5; i++) {
      let cx = rng() * sz;
      let cy = rng() * sz * 0.55;
      ctx.lineWidth = 0.8 + rng() * 0.8;
      hctx.lineWidth = 1.2;
      ctx.beginPath();
      hctx.beginPath();
      ctx.moveTo(cx, cy);
      hctx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (rng() - 0.5) * 18;
        cy += rng() * 14;
        ctx.lineTo(cx, cy);
        hctx.lineTo(cx, cy);
      }
      ctx.stroke();
      hctx.stroke();
    }

    // Subtle scuff marks along lower dado
    for (let i = 0; i < 24; i++) {
      const x = rng() * sz;
      const y = sz * 0.65 + rng() * sz * 0.28;
      ctx.strokeStyle = `rgba(22,22,22,${0.12 + rng() * 0.14})`;
      ctx.lineWidth = 1 + rng() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6 + rng() * 20, y + (rng() - 0.5) * 8);
      ctx.stroke();
      rctx.fillStyle = 'rgba(220,220,220,0.45)';
      rctx.fillRect(x, y, 16, 4);
    }

    const norm = heightToNormalCanvas(hgt, 1.8);
    return {
      map: finalizeTexture(col, { isColor: true, anisotropy: this.maxAnisotropy }),
      normalMap: finalizeTexture(norm, { isColor: false, anisotropy: this.maxAnisotropy }),
      roughnessMap: finalizeTexture(rgh, { isColor: false, anisotropy: this.maxAnisotropy }),
    };
  }

  createFloorTileTextures(seed, baseHex, groutHex, tiles = 4, roughnessBase = 115, grimeAmt = 0.12) {
    const sz = 512;
    const rng = mulberry32(seed);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const hgt = makeCanvas(sz, sz);
    const hctx = hgt.getContext('2d');
    const rgh = makeCanvas(sz, sz);
    const rctx = rgh.getContext('2d');

    ctx.fillStyle = groutHex;
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#383838';
    hctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#e6e6e6';
    rctx.fillRect(0, 0, sz, sz);

    const step = sz / tiles;
    const gap = Math.max(3, Math.round(sz / (tiles * 42)));
    const baseColor = new THREE.Color(baseHex);

    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const shift = (rng() - 0.5) * 0.06;
        const c = baseColor.clone().offsetHSL(0, (rng() - 0.5) * 0.02, shift);
        const x = tx * step + gap;
        const y = ty * step + gap;
        const w = step - gap * 2;
        const h = step - gap * 2;

        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x, y, w, h);

        hctx.fillStyle = '#d8d8d8';
        hctx.fillRect(x, y, w, h);

        const rv = Math.min(240, Math.max(60, Math.round(roughnessBase + (rng() - 0.5) * 28)));
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x, y, w, h);

        // Micro speckle / stone variation per tile
        for (let k = 0; k < 42; k++) {
          const sx = x + rng() * w;
          const sy = y + rng() * h;
          const sr = 1 + rng() * 3.5;
          ctx.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)';
          ctx.fillRect(sx, sy, sr, sr);
        }

        // Subtle scuff / dirt along tile corners
        const dg = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, w * 0.15, x + w * 0.5, y + h * 0.5, w * 0.72);
        dg.addColorStop(0, 'rgba(30,28,22,0)');
        dg.addColorStop(1, `rgba(38,34,26,${grimeAmt * (0.6 + rng() * 0.8)})`);
        ctx.fillStyle = dg;
        ctx.fillRect(x, y, w, h);
      }
    }

    // Subtle shoe scuffs / dull spots
    for (let i = 0; i < 14; i++) {
      const sx = rng() * sz;
      const sy = rng() * sz;
      const sr = 8 + rng() * 24;
      const sg = rctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
      sg.addColorStop(0, 'rgba(215,215,215,0.5)');
      sg.addColorStop(1, 'rgba(215,215,215,0)');
      rctx.fillStyle = sg;
      rctx.beginPath();
      rctx.arc(sx, sy, sr, 0, Math.PI * 2);
      rctx.fill();
    }

    const norm = heightToNormalCanvas(hgt, 1.5);
    return {
      map: finalizeTexture(col, { isColor: true, anisotropy: this.maxAnisotropy }),
      normalMap: finalizeTexture(norm, { isColor: false, anisotropy: this.maxAnisotropy }),
      roughnessMap: finalizeTexture(rgh, { isColor: false, anisotropy: this.maxAnisotropy }),
    };
  }

  createCeilingTextures() {
    const sz = 512;
    const rng = mulberry32(303);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const hgt = makeCanvas(sz, sz);
    const hctx = hgt.getContext('2d');

    ctx.fillStyle = '#5c605c';
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#4a4a4a';
    hctx.fillRect(0, 0, sz, sz);

    const tiles = 4;
    const step = sz / tiles;
    const gap = 5;
    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const x = tx * step + gap;
        const y = ty * step + gap;
        const w = step - gap * 2;
        const h = step - gap * 2;
        const v = Math.round(178 + (rng() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v},${v - 2},${v - 9})`;
        ctx.fillRect(x, y, w, h);
        hctx.fillStyle = '#d0d0d0';
        hctx.fillRect(x, y, w, h);

        // Acoustic perforations
        ctx.fillStyle = 'rgba(70,68,62,0.22)';
        for (let k = 0; k < 140; k++) {
          ctx.fillRect(x + 4 + rng() * (w - 8), y + 4 + rng() * (h - 8), 2, 2);
        }
        // Occasional water stain
        if (rng() < 0.25) {
          const sx = x + rng() * w;
          const sy = y + rng() * h;
          const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 32 + rng() * 24);
          sg.addColorStop(0, 'rgba(92,80,58,0.38)');
          sg.addColorStop(1, 'rgba(92,80,58,0)');
          ctx.fillStyle = sg;
          ctx.fillRect(x, y, w, h);
        }
      }
    }
    const norm = heightToNormalCanvas(hgt, 1.3);
    return {
      map: finalizeTexture(col, { isColor: true, anisotropy: this.maxAnisotropy }),
      normalMap: finalizeTexture(norm, { isColor: false, anisotropy: this.maxAnisotropy }),
    };
  }

  createWoodTextures(baseHex = '#6b492e', seed = 404) {
    const sz = 512;
    const rng = mulberry32(seed);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const rgh = makeCanvas(sz, sz);
    const rctx = rgh.getContext('2d');
    const hgt = makeCanvas(sz, sz);
    const hctx = hgt.getContext('2d');

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#9e9e9e';
    rctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);

    const base = new THREE.Color(baseHex);
    for (let y = 0; y < sz; y += 2) {
      const wave = Math.sin(y * 0.045) * 0.04 + Math.sin(y * 0.13) * 0.02 + (rng() - 0.5) * 0.05;
      const c = base.clone().offsetHSL(0, 0, wave);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(0, y, sz, 2);

      const rv = Math.round(135 + wave * 250);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, sz, 2);

      const hv = Math.round(128 + wave * 280);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(0, y, sz, 2);
    }

    // Fine grain scratches
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = `rgba(25,14,6,${0.08 + rng() * 0.14})`;
      ctx.fillRect(rng() * sz, rng() * sz, 25 + rng() * 140, 1);
    }

    const norm = heightToNormalCanvas(hgt, 1.0);
    return {
      map: finalizeTexture(col, { isColor: true, anisotropy: this.maxAnisotropy }),
      normalMap: finalizeTexture(norm, { isColor: false, anisotropy: this.maxAnisotropy }),
      roughnessMap: finalizeTexture(rgh, { isColor: false, anisotropy: this.maxAnisotropy }),
    };
  }

  createBrushedMetalTextures() {
    const sz = 256;
    const rng = mulberry32(505);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const rgh = makeCanvas(sz, sz);
    const rctx = rgh.getContext('2d');

    ctx.fillStyle = '#c4ccd2';
    ctx.fillRect(0, 0, sz, sz);
    rctx.fillStyle = '#686868';
    rctx.fillRect(0, 0, sz, sz);

    for (let y = 0; y < sz; y++) {
      const d = (rng() - 0.5) * 26;
      const v = Math.round(196 + d);
      ctx.fillStyle = `rgb(${v - 4},${v},${v + 4})`;
      ctx.fillRect(0, y, sz, 1);
      const rv = Math.round(86 + rng() * 44);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, sz, 1);
    }
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.08 + rng() * 0.15})`;
      ctx.beginPath();
      const y = rng() * sz;
      ctx.moveTo(rng() * sz, y);
      ctx.lineTo(rng() * sz, y + (rng() - 0.5) * 6);
      ctx.stroke();
    }
    return {
      map: finalizeTexture(col, { isColor: true, anisotropy: this.maxAnisotropy }),
      roughnessMap: finalizeTexture(rgh, { isColor: false, anisotropy: this.maxAnisotropy }),
    };
  }

  createFabricTexture(hex, seed = 606) {
    const sz = 256;
    const rng = mulberry32(seed);
    const col = makeCanvas(sz, sz);
    const ctx = col.getContext('2d');
    const hgt = makeCanvas(sz, sz);
    const hctx = hgt.getContext('2d');

    const base = new THREE.Color(hex);
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, sz, sz);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, sz, sz);

    for (let y = 0; y < sz; y += 3) {
      for (let x = 0; x < sz; x += 3) {
        const w = ((x + y) % 6 === 0) ? 0.03 : -0.03;
        const c = base.clone().offsetHSL(0, 0, w + (rng() - 0.5) * 0.025);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x, y, 3, 3);
        const hv = ((x + y) % 6 === 0) ? 148 : 108;
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x, y, 3, 3);
      }
    }
    const norm = heightToNormalCanvas(hgt, 0.9);
    return {
      map: finalizeTexture(col, { isColor: true, repeatX: 3, repeatY: 3, anisotropy: this.maxAnisotropy }),
      normalMap: finalizeTexture(norm, { isColor: false, repeatX: 3, repeatY: 3, anisotropy: this.maxAnisotropy }),
    };
  }

  createSignTexture(title, subtitle = '', { bg = '#132028', fg = '#e8f0f2', accent = '#2e8a7d', width = 512, height = 160 } = {}) {
    const c = makeCanvas(width, height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    // Border frame
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, width - 16, height - 16);
    // Subtle weathering
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = subtitle ? '700 48px "Segoe UI", Arial, sans-serif' : '700 58px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, width / 2, subtitle ? height * 0.42 : height * 0.52);

    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
      ctx.fillText(subtitle, width / 2, height * 0.74);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.cache.set(`sign_${title}_${subtitle}`, tex);
    return tex;
  }

  createMedicalCrossTexture(color = '#b91c1c', bg = '#dde4e8') {
    const sz = 256;
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, sz, sz);
    ctx.strokeStyle = '#6d7a82';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, sz - 16, sz - 16);
    ctx.fillStyle = color;
    ctx.fillRect(sz * 0.38, sz * 0.18, sz * 0.24, sz * 0.64);
    ctx.fillRect(sz * 0.18, sz * 0.38, sz * 0.64, sz * 0.24);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  createMonitorScreenTexture(type = 'ecg') {
    const c = makeCanvas(512, 320);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#071419';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle grid
    ctx.strokeStyle = 'rgba(20,90,100,0.28)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 320); ctx.stroke();
    }
    for (let y = 0; y < 320; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }

    if (type === 'ecg') {
      ctx.strokeStyle = '#3ef5a3';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x < 512; x += 2) {
        let y = 110;
        const p = x % 140;
        if (p > 40 && p < 48) y = 92;
        else if (p >= 56 && p < 62) y = 126;
        else if (p >= 62 && p < 70) y = 42;
        else if (p >= 70 && p < 78) y = 152;
        else if (p >= 78 && p < 86) y = 104;
        else if (p >= 98 && p < 118) y = 92;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x < 512; x += 3) {
        const y = 215 + Math.sin(x * 0.055) * 18 + Math.sin(x * 0.11) * 8;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = '#3ef5a3';
      ctx.font = '700 44px monospace';
      ctx.fillText('74 BPM', 320, 62);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 32px monospace';
      ctx.fillText('SpO2 98%', 320, 290);
      ctx.fillStyle = '#f87171';
      ctx.font = '700 26px monospace';
      ctx.fillText('STABLE', 24, 290);
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 24px monospace';
      ctx.fillText('ST. JUDE MEDICAL TERMINAL', 24, 46);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 18px monospace';
      ctx.fillText('>> POWER GRID: OFFLINE', 24, 96);
      ctx.fillText('>> EMERGENCY LOCK: ENGAGED', 24, 130);
      ctx.fillText('>> SECTOR B CONTAINMENT: BREACHED', 24, 164);
      ctx.fillStyle = '#f87171';
      ctx.fillText('>> ALERT: UNAUTHORIZED MOVEMENT', 24, 214);
      ctx.fillText('   DETECTED IN CENTRAL KORIDOR', 24, 246);
      ctx.fillStyle = '#22c55e';
      ctx.fillText('RESTORE 3 FUSES AT IGD BREAKER', 24, 292);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  createClockFaceTexture() {
    const sz = 256;
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece9df';
    ctx.beginPath();
    ctx.arc(sz / 2, sz / 2, sz / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e2428';
    ctx.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = i % 3 === 0 ? 92 : 102;
      const r2 = 114;
      ctx.beginPath();
      ctx.moveTo(sz / 2 + Math.sin(a) * r1, sz / 2 - Math.cos(a) * r1);
      ctx.lineTo(sz / 2 + Math.sin(a) * r2, sz / 2 - Math.cos(a) * r2);
      ctx.stroke();
    }
    ctx.fillStyle = '#1e2428';
    ctx.font = '700 26px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', 128, 48);
    ctx.fillText('3', 206, 128);
    ctx.fillText('6', 128, 206);
    ctx.fillText('9', 48, 128);
    // Stopped at 03:17 AM!
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(176, 134); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(196, 178); ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.arc(128, 128, 8, 0, Math.PI * 2); ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createInfoBoardTexture() {
    const c = makeCanvas(512, 320);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#8b6f47';
    ctx.fillRect(0, 0, 512, 320);
    // Pinned paper notices
    const notes = [
      { x: 28, y: 26, w: 140, h: 170, col: '#e7e2d0', txt: 'EVACUATION', sub: 'SECTOR A' },
      { x: 190, y: 36, w: 130, h: 110, col: '#f2e8a7', txt: 'NIGHT SHIFT', sub: '03:00 AM' },
      { x: 342, y: 24, w: 144, h: 185, col: '#dde5ea', txt: 'FUSE ORDER', sub: 'CHECK IGD' },
      { x: 54, y: 212, w: 180, h: 86, col: '#e6cfc8', txt: 'DO NOT OPEN', sub: 'WARD 3' },
      { x: 264, y: 172, w: 196, h: 120, col: '#f4efe1', txt: 'MEMO #44', sub: 'KEYCARD IN OR' },
    ];
    notes.forEach((n) => {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(n.x + 4, n.y + 5, n.w, n.h);
      ctx.fillStyle = n.col;
      ctx.fillRect(n.x, n.y, n.w, n.h);
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath(); ctx.arc(n.x + n.w / 2, n.y + 10, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.font = '700 17px Arial, sans-serif';
      ctx.fillText(n.txt, n.x + 12, n.y + 42);
      ctx.font = '600 14px monospace';
      ctx.fillStyle = '#7f1d1d';
      ctx.fillText(n.sub, n.x + 12, n.y + 68);
      ctx.fillStyle = '#6b7280';
      for (let ly = 86; ly < n.h - 14; ly += 12) {
        ctx.fillRect(n.x + 12, n.y + ly, n.w - 26 - (ly % 30), 3);
      }
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    return tex;
  }

  initMaterials() {
    const wallT = this.createWallTextures();
    const corridorT = this.createFloorTileTextures(201, '#b8b6ad', '#62635d', 4, 108, 0.14);
    const roomT = this.createFloorTileTextures(202, '#c5c4bc', '#73746d', 4, 128, 0.10);
    const orT = this.createFloorTileTextures(203, '#8fb2b8', '#4e696f', 4, 92, 0.08);
    const toiletT = this.createFloorTileTextures(204, '#9ea8ae', '#545d63', 8, 86, 0.12);
    const ceilT = this.createCeilingTextures();
    const woodT = this.createWoodTextures('#745032', 404);
    const darkWoodT = this.createWoodTextures('#463222', 405);
    const metalT = this.createBrushedMetalTextures();
    const bedSheetT = this.createFabricTexture('#d2d6d4', 601);
    const blanketT = this.createFabricTexture('#4e7794', 602);
    const blueVinylT = this.createFabricTexture('#284b7a', 603);
    const sofaT = this.createFabricTexture('#334e68', 604);

    // Repeat setup helper
    const rep = (tex, rx, ry) => {
      const c = tex.clone();
      c.repeat.set(rx, ry);
      c.needsUpdate = true;
      return c;
    };

    this.materials = {
      wall: new THREE.MeshStandardMaterial({
        map: wallT.map,
        normalMap: wallT.normalMap,
        roughnessMap: wallT.roughnessMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.92,
        metalness: 0.02,
      }),
      wallOuter: new THREE.MeshStandardMaterial({
        map: rep(wallT.map, 2, 1),
        normalMap: rep(wallT.normalMap, 2, 1),
        color: 0x3b4145,
        roughness: 0.95,
        metalness: 0.05,
      }),
      baseboard: new THREE.MeshStandardMaterial({ color: 0x262b2d, roughness: 0.72, metalness: 0.12 }),
      floorCorridor: new THREE.MeshStandardMaterial({
        map: corridorT.map,
        normalMap: corridorT.normalMap,
        roughnessMap: corridorT.roughnessMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.78,
        metalness: 0.05,
      }),
      floorRoom: new THREE.MeshStandardMaterial({
        map: roomT.map,
        normalMap: roomT.normalMap,
        roughnessMap: roomT.roughnessMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.82,
        metalness: 0.04,
      }),
      floorOR: new THREE.MeshStandardMaterial({
        map: orT.map,
        normalMap: orT.normalMap,
        roughnessMap: orT.roughnessMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.62,
        metalness: 0.08,
      }),
      floorToilet: new THREE.MeshStandardMaterial({
        map: toiletT.map,
        normalMap: toiletT.normalMap,
        roughnessMap: toiletT.roughnessMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.55,
        metalness: 0.08,
      }),
      ceiling: new THREE.MeshStandardMaterial({
        map: ceilT.map,
        normalMap: ceilT.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.96,
        metalness: 0.0,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: woodT.map,
        normalMap: woodT.normalMap,
        roughnessMap: woodT.roughnessMap,
        roughness: 0.58,
        metalness: 0.05,
      }),
      darkWood: new THREE.MeshStandardMaterial({
        map: darkWoodT.map,
        normalMap: darkWoodT.normalMap,
        roughnessMap: darkWoodT.roughnessMap,
        roughness: 0.65,
        metalness: 0.05,
      }),
      steel: new THREE.MeshStandardMaterial({
        map: metalT.map,
        roughnessMap: metalT.roughnessMap,
        color: 0xd0d8de,
        metalness: 0.88,
        roughness: 0.28,
      }),
      darkMetal: new THREE.MeshStandardMaterial({
        color: 0x2a3035,
        metalness: 0.72,
        roughness: 0.42,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: 0xb99a56,
        metalness: 0.85,
        roughness: 0.34,
      }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.9, metalness: 0.02 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xe6ebee, roughness: 0.16, metalness: 0.06 }),
      sheet: new THREE.MeshStandardMaterial({
        map: bedSheetT.map,
        normalMap: bedSheetT.normalMap,
        roughness: 0.92,
        metalness: 0.0,
      }),
      blanket: new THREE.MeshStandardMaterial({
        map: blanketT.map,
        normalMap: blanketT.normalMap,
        roughness: 0.88,
        metalness: 0.0,
      }),
      chairBlue: new THREE.MeshStandardMaterial({
        map: blueVinylT.map,
        normalMap: blueVinylT.normalMap,
        roughness: 0.54,
        metalness: 0.04,
      }),
      sofaFabric: new THREE.MeshStandardMaterial({
        map: sofaT.map,
        normalMap: sofaT.normalMap,
        roughness: 0.85,
        metalness: 0.0,
      }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xc2dce2,
        metalness: 0.05,
        roughness: 0.08,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
      glassFrosted: new THREE.MeshPhysicalMaterial({
        color: 0x9bb2ba,
        metalness: 0.04,
        roughness: 0.45,
        transparent: true,
        opacity: 0.62,
      }),
      mirror: new THREE.MeshStandardMaterial({
        color: 0xcad6dc,
        metalness: 0.96,
        roughness: 0.05,
      }),
      doorWood: new THREE.MeshStandardMaterial({
        map: woodT.map,
        normalMap: woodT.normalMap,
        color: 0x8d7b68,
        roughness: 0.62,
        metalness: 0.06,
      }),
      doorSurgical: new THREE.MeshStandardMaterial({
        color: 0x4c717a,
        metalness: 0.35,
        roughness: 0.44,
      }),
      doorFrame: new THREE.MeshStandardMaterial({ color: 0x2f373a, roughness: 0.52, metalness: 0.45 }),
      plasticWhite: new THREE.MeshStandardMaterial({ color: 0xdce1e4, roughness: 0.42, metalness: 0.04 }),
      plasticDark: new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.52, metalness: 0.1 }),
      plantPot: new THREE.MeshStandardMaterial({ color: 0x6f4f38, roughness: 0.85, metalness: 0.02 }),
      soil: new THREE.MeshStandardMaterial({ color: 0x2e2219, roughness: 0.98 }),
      foliage: new THREE.MeshStandardMaterial({ color: 0x2d5a34, roughness: 0.68, side: THREE.DoubleSide }),
      bloodAccent: new THREE.MeshStandardMaterial({ color: 0x560f12, roughness: 0.28, metalness: 0.08 }),
      oxygenGreen: new THREE.MeshStandardMaterial({ color: 0x1e6b4a, metalness: 0.35, roughness: 0.36 }),
      screenECG: (() => {
        const t = this.createMonitorScreenTexture('ecg');
        return new THREE.MeshStandardMaterial({
          map: t,
          emissiveMap: t,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.85,
          roughness: 0.2,
        });
      })(),
      screenPC: (() => {
        const t = this.createMonitorScreenTexture('pc');
        return new THREE.MeshStandardMaterial({
          map: t,
          emissiveMap: t,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.65,
          roughness: 0.22,
        });
      })(),
      crossRed: new THREE.MeshStandardMaterial({ map: this.createMedicalCrossTexture('#b91c1c', '#dde4e8'), roughness: 0.4 }),
      crossGreen: new THREE.MeshStandardMaterial({ map: this.createMedicalCrossTexture('#15803d', '#dde4e8'), roughness: 0.4 }),
      exitSign: (() => {
        const t = this.createSignTexture('EXIT', 'PINTU UTAMA', { bg: '#072a1c', fg: '#9efad2', accent: '#22c55e', width: 512, height: 180 });
        return new THREE.MeshStandardMaterial({
          map: t,
          emissiveMap: t,
          emissive: new THREE.Color(0x4ade80),
          emissiveIntensity: 0.9,
          roughness: 0.3,
        });
      })(),
      clockFace: new THREE.MeshStandardMaterial({ map: this.createClockFaceTexture(), roughness: 0.28 }),
      infoBoard: new THREE.MeshStandardMaterial({ map: this.createInfoBoardTexture(), roughness: 0.82 }),
    };

    // Clone tiled floor materials with proper world repeat
    this.floorTexSets = { corridorT, roomT, orT, toiletT };
    this.wallBase = wallT;
    this.ceilBase = ceilT;

    Object.entries(this.materials).forEach(([k, m]) => {
      if (m.map) this.cache.set(k + '_map', m.map);
      if (m.normalMap) this.cache.set(k + '_norm', m.normalMap);
      if (m.roughnessMap) this.cache.set(k + '_rough', m.roughnessMap);
    });
  }

  getScaledWallMaterial(length, height = 3.4) {
    const rx = Math.max(0.5, length / 3.6);
    const ry = height / 3.4;
    const key = `wall_${rx.toFixed(1)}_${ry.toFixed(1)}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const m = this.materials.wall.clone();
    m.map = this.wallBase.map.clone();
    m.map.repeat.set(rx, ry);
    m.map.needsUpdate = true;
    m.normalMap = this.wallBase.normalMap.clone();
    m.normalMap.repeat.set(rx, ry);
    m.normalMap.needsUpdate = true;
    m.roughnessMap = this.wallBase.roughnessMap.clone();
    m.roughnessMap.repeat.set(rx, ry);
    m.roughnessMap.needsUpdate = true;
    this.cache.set(key + '_m', m.map);
    this.cache.set(key + '_n', m.normalMap);
    this.cache.set(key + '_r', m.roughnessMap);
    this.matCache.set(key, m);
    return m;
  }

  getScaledFloorMaterial(baseType, width, depth) {
    const tileMeters = baseType === 'toilet' ? 1.6 : 2.6;
    const rx = Math.max(1, Math.round(width / tileMeters));
    const ry = Math.max(1, Math.round(depth / tileMeters));
    const key = `fl_${baseType}_${rx}_${ry}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const src = this.floorTexSets[`${baseType}T`] || this.floorTexSets.roomT;
    const baseMat =
      baseType === 'corridor'
        ? this.materials.floorCorridor
        : baseType === 'or'
          ? this.materials.floorOR
          : baseType === 'toilet'
            ? this.materials.floorToilet
            : this.materials.floorRoom;
    const m = baseMat.clone();
    m.map = src.map.clone();
    m.map.repeat.set(rx, ry);
    m.map.needsUpdate = true;
    m.normalMap = src.normalMap.clone();
    m.normalMap.repeat.set(rx, ry);
    m.normalMap.needsUpdate = true;
    m.roughnessMap = src.roughnessMap.clone();
    m.roughnessMap.repeat.set(rx, ry);
    m.roughnessMap.needsUpdate = true;
    this.cache.set(key + '_m', m.map);
    this.cache.set(key + '_n', m.normalMap);
    this.cache.set(key + '_r', m.roughnessMap);
    this.matCache.set(key, m);
    return m;
  }
}
