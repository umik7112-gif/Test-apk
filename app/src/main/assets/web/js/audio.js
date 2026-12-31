// audio.js — Spatial Web Audio API sound engine (zero external audio files needed)
export class SpatialAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambienceGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;
    this.tension = 0;
    this._heartTimer = 0;
    this.listenerPos = { x: 0, y: 1.6, z: 0 };
    this.listenerYaw = 0;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      // Reusable 2s white noise buffer for footsteps, wind, doors, scares
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this.startAmbience();
      this.initialized = true;
    } catch {
      // Ignore Web Audio blocks gracefully
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  updateListener(pos, yaw) {
    this.listenerPos = { x: pos.x, y: pos.y + 1.6, z: pos.z };
    this.listenerYaw = yaw;
    if (this.ctx && this.ctx.listener && this.ctx.listener.positionX) {
      const t = this.ctx.currentTime;
      this.ctx.listener.positionX.setValueAtTime(pos.x, t);
      this.ctx.listener.positionY.setValueAtTime(pos.y + 1.6, t);
      this.ctx.listener.positionZ.setValueAtTime(pos.z, t);
      this.ctx.listener.forwardX.setValueAtTime(-Math.sin(yaw), t);
      this.ctx.listener.forwardY.setValueAtTime(0, t);
      this.ctx.listener.forwardZ.setValueAtTime(-Math.cos(yaw), t);
    }
  }

  makePanner(worldPos, refDist = 3.2, maxDist = 24) {
    if (!this.ctx || !worldPos) return this.master;
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = 1.4;
    p.positionX.value = worldPos.x;
    p.positionY.value = worldPos.y || 1.2;
    p.positionZ.value = worldPos.z;
    p.connect(this.master);
    return p;
  }

  startAmbience() {
    // Low eerie hospital ventilation drone + subtle fluorescent hum
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.09;
    this.ambienceGain.connect(this.master);

    const drone = this.ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.value = 54;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 110;
    drone.connect(filter);
    filter.connect(this.ambienceGain);
    drone.start();

    const hum = this.ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 120;
    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.02;
    hum.connect(hGain);
    hGain.connect(this.master);
    hum.start();
  }

  setTension(val) {
    this.tension = Math.max(0, Math.min(1, val));
  }

  tick(dt) {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.tension > 0.25) {
      this._heartTimer -= dt;
      const beatInterval = 1.05 - this.tension * 0.58;
      if (this._heartTimer <= 0) {
        this._heartTimer = beatInterval;
        this.playHeartbeat(this.tension * 0.35);
      }
    }
  }

  playHeartbeat(vol = 0.25) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.17].forEach((offset, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(vol * (i === 0 ? 1 : 0.7), now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    });
  }

  playFootstep(running = false, crouching = false) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = running ? 650 + Math.random() * 140 : 420 + Math.random() * 120;
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    const vol = running ? 0.20 : crouching ? 0.045 : 0.10;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 1.2, 0.12);
  }

  playEnemyStep(worldPos, chasing = false) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this.makePanner(worldPos, 4.0, 26);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(chasing ? 96 : 72, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(chasing ? 0.42 : 0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playEnemyGroan(worldPos) {
    if (!this.ctx) return;
    const out = this.makePanner(worldPos, 3.5, 22);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.linearRampToValueAtTime(72, now + 0.8);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(f);
    f.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playEnemyAlert(worldPos) {
    if (!this.ctx) return;
    const out = this.makePanner(worldPos, 5.0, 30);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  playDoorCreak(worldPos) {
    if (!this.ctx) return;
    const out = this.makePanner(worldPos, 2.5, 18);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.42);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 520;
    f.Q.value = 4.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(f);
    f.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  playDoorLocked() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.1].forEach((off) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 110;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.10, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.06);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + off);
      osc.stop(now + off + 0.07);
    });
  }

  playClick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 980;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [520, 740].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.16, now + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.25);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.28);
    });
  }

  playPowerRestore() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.4);
  }

  playJumpscare() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.75);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.88);
  }
}
