// playerAnimation.js — Realistic first-person head bob, body sway, crouch interpolation & flashlight inertia
export class PlayerAnimation {
  constructor() {
    this.bobPhase = 0;
    this.eyeHeight = 1.66;
    this.bobX = 0;
    this.bobY = 0;
    this.roll = 0;
    this.swayYaw = 0;
    this.swayPitch = 0;
    this.stepTriggered = false;
    this._lastSinSign = 1;
  }

  update(dt, { speed, isRunning, isCrouching, turnDeltaX, turnDeltaY }) {
    const targetEye = isCrouching ? 1.04 : 1.66;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 10);

    const moving = speed > 0.25;
    if (moving) {
      const freq = isRunning ? 13.5 : isCrouching ? 6.2 : 8.8;
      this.bobPhase += dt * freq;
      const ampY = isRunning ? 0.062 : isCrouching ? 0.020 : 0.036;
      const ampX = isRunning ? 0.032 : isCrouching ? 0.011 : 0.019;
      this.bobY = Math.sin(this.bobPhase) * ampY;
      this.bobX = Math.cos(this.bobPhase * 0.5) * ampX;
      this.roll = Math.cos(this.bobPhase * 0.5) * (isRunning ? 0.014 : 0.005);

      const s = Math.sin(this.bobPhase);
      this.stepTriggered = s < -0.65 && this._lastSinSign >= -0.65;
      this._lastSinSign = s;
    } else {
      // Subtle calm idle breathing
      this.bobPhase += dt * 1.4;
      this.bobY += (Math.sin(this.bobPhase) * 0.008 - this.bobY) * Math.min(1, dt * 6);
      this.bobX *= Math.max(0, 1 - dt * 8);
      this.roll *= Math.max(0, 1 - dt * 8);
      this.stepTriggered = false;
    }

    // Subtle handheld flashlight lag/inertia on look turns
    this.swayYaw += (-turnDeltaX * 0.12 - this.swayYaw) * Math.min(1, dt * 12);
    this.swayPitch += (-turnDeltaY * 0.12 - this.swayPitch) * Math.min(1, dt * 12);
  }
}
