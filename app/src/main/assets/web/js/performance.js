// performance.js — FPS monitor, graphics quality presets (LOW/MEDIUM/HIGH/AUTO), adaptive scaling
export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'LOW',
    pixelRatioCap: 0.85,
    shadows: false,
    shadowSize: 512,
    useComposer: false,
    maxLights: 6,
    dustCount: 90,
    antialias: false,
    envIntensity: 0.45,
    anisotropyCap: 2,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    pixelRatioCap: 1.25,
    shadows: true,
    shadowSize: 1024,
    useComposer: false,
    maxLights: 10,
    dustCount: 180,
    antialias: true,
    envIntensity: 0.65,
    anisotropyCap: 4,
  },
  high: {
    id: 'high',
    label: 'HIGH',
    pixelRatioCap: 1.75,
    shadows: true,
    shadowSize: 2048,
    useComposer: true,
    maxLights: 14,
    dustCount: 280,
    antialias: true,
    envIntensity: 0.85,
    anisotropyCap: 8,
  },
};

export class PerformanceManager {
  constructor() {
    this.mode = 'auto'; // 'auto' | 'low' | 'medium' | 'high'
    this.activeQuality = this.detectInitialQuality();
    this.resolutionScale = 1.0;
    this.fps = 60;
    this.frameTimeMs = 16.6;
    this._frames = 0;
    this._elapsed = 0;
    this._lowStreak = 0;
    this._highStreak = 0;
    this._listeners = new Set();
  }

  detectInitialQuality() {
    const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const cores = navigator.hardwareConcurrency || 4;
    if (isMobile && cores <= 4) return 'low';
    if (isMobile) return 'medium';
    return 'high';
  }

  getPreset() {
    return QUALITY_PRESETS[this.activeQuality] || QUALITY_PRESETS.medium;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'auto' && QUALITY_PRESETS[mode]) {
      this.activeQuality = mode;
      this.resolutionScale = 1.0;
      this._lowStreak = 0;
      this._highStreak = 0;
    } else if (mode === 'auto') {
      this.activeQuality = this.detectInitialQuality();
      this.resolutionScale = 1.0;
    }
    this.emit();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  emit() {
    const preset = this.getPreset();
    this._listeners.forEach((fn) => fn(preset, this));
  }

  tick(dt) {
    this._frames++;
    this._elapsed += dt;
    if (this._elapsed >= 0.75) {
      this.fps = Math.round(this._frames / this._elapsed);
      this.frameTimeMs = (this._elapsed / this._frames) * 1000;
      this._frames = 0;
      this._elapsed = 0;

      if (this.mode === 'auto') {
        if (this.fps < 28) {
          this._lowStreak++;
          this._highStreak = 0;
          if (this._lowStreak >= 2) {
            this._lowStreak = 0;
            if (this.resolutionScale > 0.72) {
              this.resolutionScale = Math.max(0.7, this.resolutionScale - 0.14);
              this.emit();
            } else if (this.activeQuality === 'high') {
              this.activeQuality = 'medium';
              this.resolutionScale = 1.0;
              this.emit();
            } else if (this.activeQuality === 'medium') {
              this.activeQuality = 'low';
              this.resolutionScale = 1.0;
              this.emit();
            }
          }
        } else if (this.fps > 54) {
          this._highStreak++;
          this._lowStreak = 0;
          if (this._highStreak >= 5 && this.resolutionScale < 1.0) {
            this._highStreak = 0;
            this.resolutionScale = Math.min(1.0, this.resolutionScale + 0.1);
            this.emit();
          }
        } else {
          this._lowStreak = Math.max(0, this._lowStreak - 1);
          this._highStreak = Math.max(0, this._highStreak - 1);
        }
      }
    }
  }

  getTargetPixelRatio(preset = this.getPreset()) {
    const dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    return Math.max(0.6, dpr * this.resolutionScale);
  }

  static disposeObject(root) {
    if (!root) return;
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((k) => {
            if (m[k]) m[k].dispose();
          });
          m.dispose();
        });
      }
    });
  }
}
