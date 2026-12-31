// mobileControls.js — Responsive Android landscape touch controls + full desktop WASD/Mouse support
export class InputControls {
  constructor(player, handlers) {
    this.player = player;
    this.handlers = handlers || {};
    this.keys = new Set();
    this.active = false;

    this.joyId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.joyMaxR = 46;
    this.lookId = null;
    this.lastLook = { x: 0, y: 0 };

    this.joyBase = document.getElementById('joystick-base');
    this.joyKnob = document.getElementById('joystick-knob');
    this.lookZone = document.getElementById('touch-look-zone');

    this.bindTouch();
    this.bindKeyboardMouse();
  }

  setActive(val) {
    this.active = val;
    if (!val) {
      this.keys.clear();
      this.player.moveInput.x = 0;
      this.player.moveInput.y = 0;
      this.player.wantRun = false;
      this.resetJoystick();
      if (document.pointerLockElement) document.exitPointerLock?.();
    }
  }

  resetJoystick() {
    this.joyId = null;
    if (this.joyKnob) this.joyKnob.style.transform = 'translate(0px, 0px)';
  }

  bindTouch() {
    if (this.joyBase) {
      this.joyBase.addEventListener('touchstart', (e) => {
        if (!this.active) return;
        e.preventDefault();
        const t = e.changedTouches[0];
        this.joyId = t.identifier;
        const rect = this.joyBase.getBoundingClientRect();
        this.joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        this.updateJoy(t);
      }, { passive: false });

      this.joyBase.addEventListener('touchmove', (e) => {
        if (!this.active || this.joyId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.joyId) {
            e.preventDefault();
            this.updateJoy(t);
          }
        }
      }, { passive: false });

      const endJoy = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this.joyId) {
            this.resetJoystick();
            this.player.moveInput.x = 0;
            this.player.moveInput.y = 0;
          }
        }
      };
      this.joyBase.addEventListener('touchend', endJoy);
      this.joyBase.addEventListener('touchcancel', endJoy);
    }

    if (this.lookZone) {
      this.lookZone.addEventListener('touchstart', (e) => {
        if (!this.active) return;
        const t = e.changedTouches[0];
        this.lookId = t.identifier;
        this.lastLook = { x: t.clientX, y: t.clientY };
      }, { passive: true });

      this.lookZone.addEventListener('touchmove', (e) => {
        if (!this.active || this.lookId === null) return;
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookId) {
            const dx = t.clientX - this.lastLook.x;
            const dy = t.clientY - this.lastLook.y;
            this.lastLook = { x: t.clientX, y: t.clientY };
            this.player.addLookDelta(dx * 0.0052, dy * 0.0044);
          }
        }
      }, { passive: true });

      const endLook = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this.lookId) this.lookId = null;
        }
      };
      this.lookZone.addEventListener('touchend', endLook);
      this.lookZone.addEventListener('touchcancel', endLook);
    }

    // Touch action buttons
    const runBtn = document.getElementById('btn-run');
    if (runBtn) {
      const startRun = (e) => { e.preventDefault(); this.player.wantRun = true; runBtn.classList.add('is-active'); };
      const stopRun = () => { this.player.wantRun = false; runBtn.classList.remove('is-active'); };
      runBtn.addEventListener('touchstart', startRun, { passive: false });
      runBtn.addEventListener('touchend', stopRun);
      runBtn.addEventListener('touchcancel', stopRun);
      runBtn.addEventListener('mousedown', startRun);
      runBtn.addEventListener('mouseup', stopRun);
      runBtn.addEventListener('mouseleave', stopRun);
    }

    const crouchBtn = document.getElementById('btn-crouch');
    if (crouchBtn) {
      crouchBtn.addEventListener('click', () => {
        if (!this.active) return;
        this.player.toggleCrouch();
        crouchBtn.classList.toggle('is-active', this.player.isCrouching);
      });
    }

    const flashBtn = document.getElementById('btn-flash');
    if (flashBtn) {
      flashBtn.addEventListener('click', () => {
        if (!this.active) return;
        this.player.toggleFlashlight();
        flashBtn.classList.toggle('is-active', this.player.flashlightOn);
      });
    }

    const interactBtn = document.getElementById('btn-interact');
    if (interactBtn) {
      interactBtn.addEventListener('click', () => {
        if (!this.active) return;
        this.handlers.onInteract?.();
      });
    }
  }

  updateJoy(t) {
    const dx = t.clientX - this.joyCenter.x;
    const dy = t.clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, this.joyMaxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    if (this.joyKnob) this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    this.player.moveInput.x = kx / this.joyMaxR;
    this.player.moveInput.y = -ky / this.joyMaxR;
  }

  bindKeyboardMouse() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.active) return;
      this.keys.add(e.code);
      if (e.code === 'KeyF') this.player.toggleFlashlight();
      if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.player.toggleCrouch();
        document.getElementById('btn-crouch')?.classList.toggle('is-active', this.player.isCrouching);
      }
      if (e.code === 'KeyE') this.handlers.onInteract?.();
      if (e.code === 'Escape' || e.code === 'KeyP') this.handlers.onPause?.();
      if (e.code === 'Tab' || e.code === 'KeyI') {
        e.preventDefault();
        this.handlers.onInventory?.();
      }
      this.syncKeyboardMove();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.syncKeyboardMove();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement) {
        this.player.addLookDelta(e.movementX * 0.0024, e.movementY * 0.0022);
      }
    });

    // Click canvas on desktop to lock mouse for smooth FPS aiming
    const canvas = document.getElementById('game-canvas');
    if (canvas) {
      canvas.addEventListener('click', () => {
        if (this.active && !('ontouchstart' in window)) {
          canvas.requestPointerLock?.();
        }
      });
    }
  }

  syncKeyboardMove() {
    if (this.joyId !== null) return;
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    this.player.moveInput.x = x;
    this.player.moveInput.y = y;
    this.player.wantRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }
}
