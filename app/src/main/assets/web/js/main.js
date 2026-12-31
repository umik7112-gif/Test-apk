// main.js — Entry point orchestrating Hospital Nightmare systems, game loop, menus, and Android lifecycle
import { PerformanceManager } from './performance.js';
import { GameScene } from './scene.js';
import { TextureLibrary } from './textures.js';
import { FurnitureFactory } from './hospitalFurniture.js';
import { HospitalBuilder } from './hospital.js';
import { LightingSystem } from './lighting.js';
import { createEnemyModel } from './enemyModel.js';
import { EnemyAI } from './enemyAI.js';
import { PlayerController } from './player.js';
import { SpatialAudio } from './audio.js';
import { Inventory } from './inventory.js';
import { Objectives } from './objectives.js';
import { InteractionSystem } from './interaction.js';
import { InputControls } from './mobileControls.js';
import { UIController } from './ui.js';

class HospitalNightmareApp {
  constructor() {
    this.state = 'MENU'; // 'MENU' | 'PLAYING' | 'PAUSED' | 'INVENTORY' | 'DOC' | 'GAMEOVER' | 'ESCAPED'
    this.clockTime = 0;
    this.lastFrame = performance.now();
    this.menuAngle = 0;

    this.perf = new PerformanceManager();
    this.canvas = document.getElementById('game-canvas');
    this.gameScene = new GameScene(this.canvas, this.perf);
    this.audio = new SpatialAudio();
    this.texLib = new TextureLibrary(Math.min(this.gameScene.renderer.capabilities.getMaxAnisotropy(), this.perf.getPreset().anisotropyCap));
    this.furniture = new FurnitureFactory(this.texLib);

    this.hospital = new HospitalBuilder(this.gameScene.scene, this.texLib, this.furniture);
    this.hospital.build();

    this.lighting = new LightingSystem(this.gameScene.scene, this.hospital);
    this.lighting.setQuality(this.perf.getPreset());

    this.inventory = new Inventory();
    this.objectives = new Objectives();

    this.enemyModel = createEnemyModel();
    this.gameScene.scene.add(this.enemyModel.root);
    this.enemy = new EnemyAI(this.hospital, this.enemyModel, this.audio);

    this.player = new PlayerController(
      this.gameScene.camera,
      this.hospital.colliders,
      this.audio,
      (x, z, loudness) => this.enemy.hearSound(x, z, loudness)
    );
    this.gameScene.applyQuality(this.perf.getPreset(), this.player, this.texLib);

    this.interaction = new InteractionSystem(
      this.gameScene.camera,
      this.hospital,
      this.inventory,
      this.objectives,
      this.lighting,
      this.audio,
      {
        onToast: (m) => this.ui.showToast(m),
        onDocument: (t, b) => this.openDocument(t, b),
        onNoise: (x, z, l) => this.enemy.hearSound(x, z, l),
        onEscape: () => this.triggerEscape(),
        onStateChange: () => {},
      }
    );

    this.ui = new UIController({
      onStart: () => this.startGame(),
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onRestart: () => this.restartGame(),
      onMainMenu: () => this.returnToMenu(),
      onToggleInventory: () => this.toggleInventory(),
      onToggleMute: () => {
        this.audio.unlock();
        const next = !this.audio.muted;
        this.audio.setMuted(next);
        return next;
      },
      onQualityChange: (mode) => this.perf.setMode(mode),
    });
    this.ui.highlightQuality(this.perf.mode);

    this.input = new InputControls(this.player, {
      onInteract: () => this.interaction.interact(),
      onPause: () => this.pauseGame(),
      onInventory: () => this.toggleInventory(),
    });

    this.perf.onChange((preset) => {
      this.gameScene.applyQuality(preset, this.player, this.texLib);
      this.lighting.setQuality(preset);
    });

    // Android WebView lifecycle bridges
    window.__hospitalPause = () => {
      if (this.state === 'PLAYING') this.pauseGame();
    };
    window.__hospitalResume = () => {
      if (this.audio.ctx && this.audio.ctx.state === 'suspended') this.audio.ctx.resume().catch(() => {});
    };

    this.ui.showScreen('menu');
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  startGame() {
    this.audio.unlock();
    this.resetWorld();
    this.state = 'PLAYING';
    this.ui.showScreen('hud');
    this.input.setActive(true);
    this.enemy.startHunt();
    this.ui.showToast('Power failed at 03:17. Find 3 fuses to unlock Ruang Operasi.');
  }

  restartGame() {
    this.startGame();
  }

  resetWorld() {
    this.inventory.reset();
    this.objectives.reset();
    this.lighting.setPowerRestored(false);
    this.player.reset();
    this.enemy.reset();

    // Reset all doors & locks
    for (const d of this.hospital.doors) {
      d.isOpen = false;
      d.angle = 0;
      d.targetAngle = 0;
      d.collider.active = true;
      if (d.id === 'door_admin' || d.id === 'door_operasi' || d.id === 'main_exit') {
        d.locked = true;
        d.pivots.forEach((pv) => {
          if (pv.lockLed) {
            pv.lockLed.color.setHex(0xef4444);
            pv.lockLed.emissive.setHex(0xef4444);
          }
        });
      }
    }
    // Reset breaker box visual
    if (this.hospital.breakerRef) {
      if (this.hospital.breakerRef.userData.fuseLights) {
        this.hospital.breakerRef.userData.fuseLights.forEach((m) => {
          m.color.setHex(0xef4444);
          m.emissive.setHex(0xef4444);
        });
      }
      if (this.hospital.breakerRef.userData.lever) this.hospital.breakerRef.userData.lever.rotation.z = 0;
    }
    // Restore pickups
    for (const p of this.hospital.pickups) {
      p.collected = false;
      p.mesh.visible = true;
    }
  }

  pauseGame() {
    if (this.state !== 'PLAYING' && this.state !== 'INVENTORY' && this.state !== 'DOC') return;
    this.state = 'PAUSED';
    this.input.setActive(false);
    this.ui.showScreen('pause');
  }

  resumeGame() {
    if (this.state === 'MENU' || this.state === 'GAMEOVER' || this.state === 'ESCAPED') return;
    this.state = 'PLAYING';
    this.ui.showScreen('hud');
    this.input.setActive(true);
  }

  toggleInventory() {
    if (this.state === 'PLAYING') {
      this.state = 'INVENTORY';
      this.input.setActive(false);
      this.ui.renderInventory(this.inventory);
      this.ui.showScreen('inventory');
    } else if (this.state === 'INVENTORY') {
      this.resumeGame();
    }
  }

  openDocument(title, body) {
    this.state = 'DOC';
    this.input.setActive(false);
    this.ui.showDocument(title, body);
  }

  returnToMenu() {
    this.resetWorld();
    this.state = 'MENU';
    this.input.setActive(false);
    this.ui.showScreen('menu');
  }

  triggerGameOver() {
    this.state = 'GAMEOVER';
    this.input.setActive(false);
    this.audio.setTension(0);
    this.ui.showScreen('gameover');
  }

  triggerEscape() {
    this.state = 'ESCAPED';
    this.input.setActive(false);
    this.audio.setTension(0);
    this.ui.showScreen('escape');
  }

  loop(now) {
    requestAnimationFrame(this.loop);

    // Frame-rate cap for rock-solid, cool 30 FPS on Rendah (Snapdragon 680)
    const preset = this.perf.getPreset();
    const minInterval = 1000 / preset.targetFps - 1.5;
    const elapsedMs = now - this.lastFrame;
    if (elapsedMs < minInterval) return;

    const rawDt = elapsedMs / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.clockTime += dt;

    this.perf.tick(dt);
    const focusPos = this.state === 'PLAYING' ? this.player.position : this.gameScene.camera.position;
    this.lighting.update(dt, this.clockTime, focusPos);
    this.interaction.updateDoors(dt);

    // Subtle bob on uncollected key/fuse pickups
    for (const p of this.hospital.pickups) {
      if (!p.collected) {
        p.mesh.position.y = p.baseY + Math.sin(this.clockTime * 2.6 + p.mesh.position.x) * 0.025;
        if (p.kind !== 'doc') p.mesh.rotation.y += dt * 1.1;
      }
    }

    if (this.state === 'MENU') {
      // Live atmospheric cinematic camera sweep inside the dark hospital corridor
      this.menuAngle += dt * 0.14;
      this.gameScene.camera.position.set(
        Math.sin(this.menuAngle) * 2.8,
        1.78 + Math.sin(this.clockTime * 0.6) * 0.06,
        -4.2 + Math.cos(this.menuAngle) * 0.9
      );
      this.gameScene.camera.lookAt(0, 1.35, -10.5);
      this.enemyModel.mixer.update(dt);
    } else if (this.state === 'PLAYING') {
      this.player.update(dt, true);
      this.enemy.update(dt, this.player, () => this.triggerGameOver());
      this.audio.updateListener(this.player.position, this.player.yaw);
      this.audio.tick(dt);

      const prompt = this.interaction.update(this.player.position);
      const objective = this.objectives.getCurrentObjective(this.inventory);
      this.ui.updateHUD(dt, {
        player: this.player,
        enemy: this.enemy,
        objective,
        prompt,
        fps: this.perf.fps,
        qualityLabel: preset.label,
        hospital: this.hospital,
        powerRestored: this.objectives.powerRestored,
      });
    }

    this.gameScene.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HospitalNightmareApp();
});
