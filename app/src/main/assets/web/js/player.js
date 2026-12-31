// player.js — First-person human movement, stamina, crouch, flashlight & camera controller
import * as THREE from 'three';
import { PlayerPhysics } from './playerPhysics.js';
import { PlayerAnimation } from './playerAnimation.js';

export class PlayerController {
  constructor(camera, colliders, audio, onNoise) {
    this.camera = camera;
    this.physics = new PlayerPhysics(colliders);
    this.anim = new PlayerAnimation();
    this.audio = audio;
    this.onNoise = onNoise;

    this.position = new THREE.Vector3(0, 0, 6.9); // Starts inside Ruang Tunggu facing Resepsionis
    this.velocity = new THREE.Vector3();
    this.yaw = 0;      // 0 = looking -Z (North toward Reception counter)
    this.pitch = -0.02;

    this.stamina = 1.0;
    this.battery = 1.0;
    this.isRunning = false;
    this.isCrouching = false;
    this.flashlightOn = true;

    this.moveInput = { x: 0, y: 0 };
    this.wantRun = false;
    this._turnDX = 0;
    this._turnDY = 0;

    this.flashlight = null;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightGroup = new THREE.Group();
    this.initFlashlight();
  }

  initFlashlight() {
    this.flashlight = new THREE.SpotLight(0xfff1d6, 38, 24, Math.PI * 0.24, 0.52, 1.35);
    this.flashlight.castShadow = false; // Enabled dynamically on MEDIUM/HIGH
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.bias = -0.0005;
    this.flashlight.shadow.camera.near = 0.25;
    this.flashlight.shadow.camera.far = 24;
    this.flashlightGroup.add(this.flashlight);
    this.flashlightTarget.position.set(0, -0.05, -8);
    this.flashlightGroup.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Gentle short-range fill around player's hand so nearby walls never clip pitch-black
    this.handBounce = new THREE.PointLight(0xffdfb0, 1.6, 5.5, 2.0);
    this.handBounce.position.set(0.18, -0.15, -0.45);
    this.flashlightGroup.add(this.handBounce);

    this.camera.add(this.flashlightGroup);
  }

  reset() {
    this.position.set(0, 0, 6.9);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.02;
    this.stamina = 1.0;
    this.battery = 1.0;
    this.isRunning = false;
    this.isCrouching = false;
    this.flashlightOn = true;
    this.moveInput.x = 0;
    this.moveInput.y = 0;
    this.wantRun = false;
    this.applyCamera();
  }

  addLookDelta(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.28, 1.28);
    this._turnDX = dx;
    this._turnDY = dy;
  }

  toggleFlashlight() {
    if (this.battery <= 0.01 && !this.flashlightOn) return;
    this.flashlightOn = !this.flashlightOn;
    this.audio?.playClick();
  }

  toggleCrouch() {
    this.isCrouching = !this.isCrouching;
  }

  update(dt, enabled = true) {
    if (!enabled) {
      this._turnDX = 0;
      this._turnDY = 0;
      return;
    }

    const inputLen = Math.hypot(this.moveInput.x, this.moveInput.y);
    const hasMove = inputLen > 0.08;

    // Stamina management
    this.isRunning = hasMove && this.wantRun && !this.isCrouching && this.stamina > 0.05;
    if (this.isRunning) {
      this.stamina = Math.max(0, this.stamina - dt * 0.24);
    } else {
      const regen = hasMove ? 0.10 : 0.20;
      this.stamina = Math.min(1, this.stamina + dt * regen);
    }

    // Slow battery drain + subtle low-battery flicker
    if (this.flashlightOn) {
      this.battery = Math.max(0.08, this.battery - dt * 0.0028); // stays playable, eerie dim dip near end
      const flicker = this.battery < 0.2 && Math.sin(performance.now() * 0.04) > 0.7 ? 0.35 : 1.0;
      this.flashlight.intensity = 38 * flicker * (0.65 + 0.35 * this.battery);
      this.handBounce.intensity = 1.6 * flicker;
    } else {
      this.flashlight.intensity = 0;
      this.handBounce.intensity = 0;
    }

    // Compute world-space movement vector relative to yaw
    const maxSpeed = this.isRunning ? 5.2 : this.isCrouching ? 1.55 : 2.95;
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const mx = hasMove ? this.moveInput.x / Math.max(1, inputLen) : 0;
    const my = hasMove ? this.moveInput.y / Math.max(1, inputLen) : 0;
    const desiredVX = (rightX * mx + forwardX * my) * maxSpeed;
    const desiredVZ = (rightZ * mx + forwardZ * my) * maxSpeed;

    const accel = hasMove ? 14.0 : 12.0;
    this.velocity.x += (desiredVX - this.velocity.x) * Math.min(1, dt * accel);
    this.velocity.z += (desiredVZ - this.velocity.z) * Math.min(1, dt * accel);

    this.physics.resolveHorizontal(this.position, this.velocity.x * dt, this.velocity.z * dt);
    this.physics.resolveVertical(this.position, this.velocity, dt);

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.anim.update(dt, {
      speed: horizSpeed,
      isRunning: this.isRunning,
      isCrouching: this.isCrouching,
      turnDeltaX: this._turnDX,
      turnDeltaY: this._turnDY,
    });
    this._turnDX *= Math.max(0, 1 - dt * 16);
    this._turnDY *= Math.max(0, 1 - dt * 16);

    if (this.anim.stepTriggered) {
      this.audio?.playFootstep(this.isRunning, this.isCrouching);
      const loudness = this.isRunning ? 1.15 : this.isCrouching ? 0.18 : 0.45;
      this.onNoise?.(this.position.x, this.position.z, loudness);
    }

    this.applyCamera();
  }

  applyCamera() {
    this.camera.position.set(
      this.position.x + this.anim.bobX,
      this.position.y + this.anim.eyeHeight + this.anim.bobY,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = this.anim.roll;

    // Slight handheld offset + smooth lag for realistic flashlight beam
    this.flashlightGroup.position.set(0.19, -0.17, 0.08);
    this.flashlightGroup.rotation.y = THREE.MathUtils.clamp(this.anim.swayYaw * 2.5, -0.18, 0.18);
    this.flashlightGroup.rotation.x = THREE.MathUtils.clamp(this.anim.swayPitch * 2.5, -0.18, 0.18);
  }
}
