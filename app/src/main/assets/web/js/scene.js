// scene.js — Sharp Three.js r188 renderer + optional subtle postprocessing 6.39.6 bloom (HIGH only)
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';

export class GameScene {
  constructor(canvas, perfManager) {
    this.canvas = canvas;
    this.perf = perfManager;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090c);
    // Subtle deep exponential atmospheric falloff (keeps foreground/midground razor sharp!)
    this.scene.fog = new THREE.FogExp2(0x070a0d, 0.032);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 85);
    this.scene.add(this.camera);

    const preset = this.perf.getPreset();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.composer = null;
    this.useComposer = false;
    this.setupPostprocessing(preset);

    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
  }

  setupPostprocessing(preset) {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.useComposer = false;

    if (preset.useComposer) {
      try {
        const composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
        composer.addPass(new RenderPass(this.scene, this.camera));
        // Subtle crisp high-threshold bloom ONLY on bright fluorescent tubes, EXIT signs & ECG monitors
        const bloom = new BloomEffect({
          intensity: 0.24,
          luminanceThreshold: 0.92,
          luminanceSmoothing: 0.16,
          mipmapBlur: true,
        });
        const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
        composer.addPass(new EffectPass(this.camera, bloom, tone));
        this.composer = composer;
        this.useComposer = true;
      } catch (err) {
        console.warn('Postprocessing fallback to direct WebGLRenderer:', err);
        this.useComposer = false;
      }
    }
  }

  applyQuality(preset, playerFlashlight, texLib) {
    this.renderer.shadowMap.enabled = preset.shadows;
    if (playerFlashlight) {
      playerFlashlight.castShadow = preset.shadows;
      if (preset.shadows && playerFlashlight.shadow.mapSize.x !== preset.shadowSize) {
        playerFlashlight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
        if (playerFlashlight.shadow.map) {
          playerFlashlight.shadow.map.dispose();
          playerFlashlight.shadow.map = null;
        }
      }
    }
    if (texLib) {
      const maxA = Math.min(this.renderer.capabilities.getMaxAnisotropy(), preset.anisotropyCap);
      texLib.setAnisotropy(maxA);
    }
    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.setupPostprocessing(preset);
    if (this.composer) {
      this.composer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const preset = this.perf.getPreset();
    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
  }

  render() {
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    if (this.composer) this.composer.dispose();
    this.renderer.dispose();
  }
}
