// performance.js — FPS monitor, Snapdragon 680 graphics presets (Rendah / Sedang, default Rendah)
export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'RENDAH',
    renderScale: 0.75,
    shadows: false,
    shadowSize: 512,
    useComposer: false,
    maxCeilingLights: 3, // + 1 player flashlight = max 4 dynamic local lights
    useHandBounce: false,
    dustCount: 0,
    antialias: false,
    anisotropyCap: 1,
    cameraFar: 22,
    fogNear: 6,
    fogFar: 19,
    targetFps: 30,
  },
  medium: {
    id: 'medium',
    label: 'SEDANG',
    renderScale: 1.0,
    shadows: true,
    shadowSize: 1024,
    useComposer: false,
    maxCeilingLights: 7, // + 1 flashlight + 1 hand bounce = 9 max
    useHandBounce: true,
    dustCount: 90,
    antialias: true,
    anisotropyCap: 4,
    cameraFar: 42,
    fogNear: 10,
    fogFar: 38,
    targetFps: 60,
  },
};

const STORAGE_KEY = 'hn_graphics_mode';

export class PerformanceManager {
  constructor() {
    this.mode = this.loadSavedMode();
    this.activeQuality = this.mode;
    this.fps = QUALITY_PRESETS[this.activeQuality].targetFps;
    this.frameTimeMs = 1000 / this.fps;
    this._frames = 0;
    this._elapsed = 0;
    this._listeners = new Set();
  }

  loadSavedMode() {
    try {
      const saved = window.localStorage?.getItem(STORAGE_KEY);
      if (saved === 'low' || saved === 'medium') return saved;
    } catch {
      // Ignore storage access errors in restricted WebViews
    }
    return 'low';
  }

  saveMode(mode) {
    try {
      window.localStorage?.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage access errors
    }
  }

  getPreset() {
    return QUALITY_PRESETS[this.activeQuality] || QUALITY_PRESETS.low;
  }

  setMode(mode) {
    if (!QUALITY_PRESETS[mode]) return;
    this.mode = mode;
    this.activeQuality = mode;
    this.saveMode(mode);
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
    }
  }

  getTargetPixelRatio(preset = this.getPreset()) {
    // Explicit resolution scale (0.75x on Rendah, 1.0x on Sedang) for steady frame pacing on Snapdragon 680
    return preset.renderScale;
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
