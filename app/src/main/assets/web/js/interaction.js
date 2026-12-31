// interaction.js — Raycast & proximity target detector for doors, pickups, breaker box, and Pintu Utama exit
import * as THREE from 'three';

export class InteractionSystem {
  constructor(camera, hospital, inventory, objectives, lighting, audio, callbacks) {
    this.camera = camera;
    this.hospital = hospital;
    this.inventory = inventory;
    this.objectives = objectives;
    this.lighting = lighting;
    this.audio = audio;
    this.cb = callbacks || {};
    this.current = null;
    this._dir = new THREE.Vector3();
    this._to = new THREE.Vector3();
  }

  update(playerPos) {
    this.camera.getWorldDirection(this._dir);
    let best = null;
    let bestScore = Infinity;

    for (const item of this.hospital.interactables) {
      if (item.type === 'pickup' && item.pickup.collected) continue;

      this._to.copy(item.position).sub(this.camera.position);
      const dist = this._to.length();
      if (dist > item.maxDist) continue;
      this._to.normalize();
      const dot = this._dir.dot(this._to);
      if (dot < 0.72) continue;

      const score = dist * (1.25 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }

    this.current = best;
    return this.getPrompt();
  }

  getPrompt() {
    if (!this.current) return null;
    const it = this.current;
    if (it.type === 'pickup') {
      const icon = it.pickup.kind === 'doc' ? 'READ' : 'TAKE';
      return { action: icon, label: it.pickup.label };
    }
    if (it.type === 'breaker') {
      if (this.objectives.powerRestored) return { action: 'POWER ON', label: 'Breaker Panel Active' };
      if (this.inventory.fuses < 3) return { action: 'INSPECT', label: `Breaker Box (${this.inventory.fuses}/3 Fuses)` };
      return { action: 'RESTORE', label: 'Activate Backup Power' };
    }
    if (it.type === 'door') {
      const d = it.door;
      if (d.isExit) {
        return this.inventory.hasKey('exit_keycard')
          ? { action: 'ESCAPE', label: 'Unlock Pintu Utama' }
          : { action: 'LOCKED', label: 'Need Master Exit Keycard' };
      }
      if (d.lockPower && !this.objectives.powerRestored) {
        return { action: 'NO POWER', label: `${d.label} (Restore Power in IGD)` };
      }
      if (d.locked && d.lockKey && !this.inventory.hasKey(d.lockKey)) {
        return { action: 'LOCKED', label: `${d.label} (Admin Key Req.)` };
      }
      return { action: d.isOpen ? 'CLOSE' : 'OPEN', label: d.label };
    }
    return null;
  }

  interact() {
    if (!this.current) return false;
    const it = this.current;

    if (it.type === 'pickup') {
      const p = it.pickup;
      if (p.collected) return false;
      p.collected = true;
      p.mesh.visible = false;
      this.inventory.addPickup(p);
      this.audio?.playPickup();
      if (p.kind === 'doc') {
        this.cb.onDocument?.(p.docTitle || p.label, p.docBody || '');
      } else {
        this.cb.onToast?.(`Collected: ${p.label}`);
      }
      this.cb.onStateChange?.();
      return true;
    }

    if (it.type === 'breaker') {
      if (this.objectives.powerRestored) {
        this.cb.onToast?.('Backup generator humming steadily.');
        return true;
      }
      if (this.inventory.fuses < 3) {
        this.audio?.playDoorLocked();
        this.cb.onToast?.(`Need ${3 - this.inventory.fuses} more fuse(s).`);
        return true;
      }
      this.objectives.powerRestored = true;
      this.lighting.setPowerRestored(true);
      this.audio?.playPowerRestore();
      // Update breaker visual LEDs green + throw lever upward
      if (it.breaker.userData.fuseLights) {
        it.breaker.userData.fuseLights.forEach((mat) => {
          mat.color.setHex(0x22c55e);
          mat.emissive.setHex(0x22c55e);
        });
      }
      if (it.breaker.userData.lever) it.breaker.userData.lever.rotation.z = 0.7;
      // Unlock Operating Room electronic maglock LEDs
      const orDoor = this.hospital.doors.find((d) => d.id === 'door_operasi');
      if (orDoor) {
        orDoor.locked = false;
        orDoor.pivots.forEach((pv) => {
          if (pv.lockLed) {
            pv.lockLed.color.setHex(0x22c55e);
            pv.lockLed.emissive.setHex(0x22c55e);
          }
        });
      }
      this.cb.onToast?.('Power restored! Ruang Operasi unlocked.');
      this.cb.onNoise?.(it.position.x, it.position.z, 1.8); // loud generator noise alerts monster!
      this.cb.onStateChange?.();
      return true;
    }

    if (it.type === 'door') {
      const d = it.door;
      if (d.isExit) {
        if (!this.inventory.hasKey('exit_keycard')) {
          this.audio?.playDoorLocked();
          this.cb.onToast?.('Main exit requires Master Exit Keycard.');
          return true;
        }
        this.audio?.playDoorCreak(it.position);
        this.cb.onEscape?.();
        return true;
      }
      if (d.lockPower && !this.objectives.powerRestored) {
        this.audio?.playDoorLocked();
        this.cb.onToast?.('Electronic lock offline. Restore power in Ruang IGD.');
        return true;
      }
      if (d.locked && d.lockKey) {
        if (!this.inventory.hasKey(d.lockKey)) {
          this.audio?.playDoorLocked();
          this.cb.onToast?.('Locked. Find the Administration Key in Ruang Dokter.');
          return true;
        }
        d.locked = false;
        d.pivots.forEach((pv) => {
          if (pv.lockLed) {
            pv.lockLed.color.setHex(0x22c55e);
            pv.lockLed.emissive.setHex(0x22c55e);
          }
        });
        this.cb.onToast?.(`${d.label} unlocked.`);
      }
      d.isOpen = !d.isOpen;
      d.targetAngle = d.isOpen ? Math.PI * 0.48 : 0;
      d.collider.active = !d.isOpen;
      this.audio?.playDoorCreak(it.position);
      this.cb.onNoise?.(it.position.x, it.position.z, 0.72);
      return true;
    }
    return false;
  }

  updateDoors(dt) {
    for (const d of this.hospital.doors) {
      d.angle += (d.targetAngle - d.angle) * Math.min(1, dt * 6.5);
      d.pivots.forEach((pv) => {
        pv.pivot.rotation.y = d.isDouble ? pv.side * d.angle : d.angle;
      });
    }
  }
}
