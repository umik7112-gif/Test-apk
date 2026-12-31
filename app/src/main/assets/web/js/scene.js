// scene.js — Optimized Three.js r188 renderer (no postprocessing, linear fog culling, Snapdragon 680 ready)
import * as THREE from 'three';

export class GameScene {
  constructor(canvas, perfManager) {
    this.canvas = canvas;
    this.perf = perfManager;

    const preset = this.perf.getPreset();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090c);
    // Linear fog matches short camera.far culling plane for fast per-pixel cost & crisp nearby visibility
    this.scene.fog = new THREE.Fog(0x070a0d, preset.fogNear, preset.fogFar);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, preset.cameraFar);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: preset.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.autoUpdate = preset.shadows;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
  }

  applyQuality(preset, player, texLib) {
    // Shadows
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.autoUpdate = preset.shadows;
    if (player) {
      if (player.flashlight) {
        player.flashlight.castShadow = preset.shadows;
        if (preset.shadows && player.flashlight.shadow.mapSize.x !== preset.shadowSize) {
          player.flashlight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
          if (player.flashlight.shadow.map) {
            player.flashlight.shadow.map.dispose();
            player.flashlight.shadow.map = null;
          }
        }
      }
      if (player.handBounce) {
        player.handBounce.visible = preset.useHandBounce;
      }
    }

    // Short view distance + matching linear fog
    this.camera.far = preset.cameraFar;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog && this.scene.fog.isFog) {
      this.scene.fog.near = preset.fogNear;
      this.scene.fog.far = preset.fogFar;
    } else {
      this.scene.fog = new THREE.Fog(0x070a0d, preset.fogNear, preset.fogFar);
    }

    if (texLib) {
      const maxA = Math.min(this.renderer.capabilities.getMaxAnisotropy(), preset.anisotropyCap);
      texLib.setAnisotropy(maxA);
    }

    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const preset = this.perf.getPreset();
    this.renderer.setPixelRatio(this.perf.getTargetPixelRatio(preset));
    this.renderer.setSize(w, h, false);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  }
}
