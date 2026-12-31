// enemyAI.js — State machine AI: IDLE, PATROL, INVESTIGATE, CHASE, SEARCH, RETURN
// Respects hospital walls and doors via BFS waypoint navigation; never teleports or walks through walls.
import * as THREE from 'three';

export const AI_STATES = {
  IDLE: 'IDLE',
  PATROL: 'PATROL',
  INVESTIGATE: 'INVESTIGATE',
  CHASE: 'CHASE',
  SEARCH: 'SEARCH',
  RETURN: 'RETURN',
};

const PATROL_ROUTE = ['c_n_c', 'c_n_w', 'c_w_1', 'c_w_2', 'c_w_s', 'r_s_w', 'r_s_c', 'r_s_e', 'c_e_s', 'c_e_2', 'c_e_1', 'c_n_e', 'c_n_mr'];

export class EnemyAI {
  constructor(hospital, enemyModel, audio) {
    this.hospital = hospital;
    this.model = enemyModel;
    this.audio = audio;

    this.position = new THREE.Vector3(0, 0, -5.6);
    this.model.root.position.copy(this.position);
    this.yaw = 0;

    this.state = AI_STATES.PATROL;
    this.stateTimer = 0;
    this.patrolIndex = 0;
    this.path = [];
    this.lastKnownPos = new THREE.Vector3(0, 0, -5.6);
    this.alertLevel = 0; // 0..1 UI tension indicator
    this.stepTimer = 0;
    this.groanTimer = 4.0;
    this.active = false;
    this.caughtTriggered = false;

    this.walkSpeed = 2.1;
    this.chaseSpeed = 3.9;
    this.investigateSpeed = 2.75;
    this.catchDistance = 1.18;
  }

  reset() {
    this.position.set(0, 0, -5.6);
    this.model.root.position.copy(this.position);
    this.yaw = Math.PI;
    this.model.root.rotation.y = this.yaw;
    this.state = AI_STATES.IDLE;
    this.stateTimer = 1.8;
    this.patrolIndex = 1;
    this.path = [];
    this.alertLevel = 0;
    this.caughtTriggered = false;
    this.active = false;
    this.model.setAnim('idle');
  }

  startHunt() {
    this.active = true;
    this.setState(AI_STATES.PATROL);
  }

  setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.stateTimer = 0;
    if (next === AI_STATES.IDLE) this.model.setAnim('idle');
    else if (next === AI_STATES.PATROL || next === AI_STATES.RETURN) this.model.setAnim('walk', 0.95);
    else if (next === AI_STATES.INVESTIGATE) this.model.setAnim('walk', 1.25);
    else if (next === AI_STATES.CHASE) {
      this.model.setAnim('run', 1.15);
      this.audio?.playEnemyAlert(this.position);
    } else if (next === AI_STATES.SEARCH) {
      this.model.setAnim('search');
    }
  }

  hearSound(x, z, loudness = 1.0) {
    if (!this.active) return;
    const dist = Math.hypot(x - this.position.x, z - this.position.z);
    const maxHear = 16.0 * loudness;
    if (dist <= maxHear && this.state !== AI_STATES.CHASE) {
      this.lastKnownPos.set(x, 0, z);
      this.path = this.hospital.findPath(this.position.x, this.position.z, x, z);
      this.setState(AI_STATES.INVESTIGATE);
    }
  }

  // Segment-vs-AABB intersection to guarantee line-of-sight respects walls and closed doors
  hasLineOfSight(px, pz, playerCrouching, flashlightOn) {
    const dx = px - this.position.x;
    const dz = pz - this.position.z;
    const dist = Math.hypot(dx, dz);
    const maxRange = flashlightOn ? 15.5 : (playerCrouching ? 6.5 : 10.5);
    if (dist > maxRange) return false;

    // Field of view cone (~130 deg front, or 360 deg if super close < 2.6m)
    if (dist > 2.6) {
      const toPlayerAngle = Math.atan2(dx, dz);
      let diff = toPlayerAngle - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 1.15) return false;
    }

    // Ray-step check against active wall & closed-door colliders
    const steps = Math.ceil(dist / 0.45);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = this.position.x + dx * t;
      const sz = this.position.z + dz * t;
      for (const c of this.hospital.colliders) {
        if (!c.active) continue;
        if (c.tag !== 'wall' && !(c.tag === 'door' && c.active)) continue;
        if (sx >= c.minX && sx <= c.maxX && sz >= c.minZ && sz <= c.maxZ) {
          return false;
        }
      }
    }
    return true;
  }

  // Resolve simple solid wall sliding so monster never clips into walls
  moveWithCollision(nx, nz) {
    const r = 0.42;
    let x = this.position.x;
    let z = this.position.z;

    const blocked = (tx, tz) => {
      for (const c of this.hospital.colliders) {
        if (!c.active) continue;
        if (c.tag === 'door' && !c.isExit) continue; // monster opens unlocked doors? handle separately
        if (tx + r > c.minX && tx - r < c.maxX && tz + r > c.minZ && tz - r < c.maxZ) {
          return true;
        }
      }
      return false;
    };

    if (!blocked(nx, z)) x = nx;
    if (!blocked(x, nz)) z = nz;
    this.position.set(x, 0, z);
  }

  followPath(dt, speed, targetX, targetZ) {
    if (this.path.length === 0) {
      this.path = this.hospital.findPath(this.position.x, this.position.z, targetX, targetZ);
    }
    let goal = this.path[0] || { x: targetX, z: targetZ };
    let dx = goal.x - this.position.x;
    let dz = goal.z - this.position.z;
    let dist = Math.hypot(dx, dz);

    if (dist < 0.65 && this.path.length > 0) {
      this.path.shift();
      goal = this.path[0] || { x: targetX, z: targetZ };
      dx = goal.x - this.position.x;
      dz = goal.z - this.position.z;
      dist = Math.hypot(dx, dz);
    }
    if (dist > 0.05) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 6.5);

      const step = Math.min(dist, speed * dt);
      this.moveWithCollision(
        this.position.x + (dx / dist) * step,
        this.position.z + (dz / dist) * step
      );
      return true;
    }
    return false;
  }

  update(dt, player, onCatch) {
    this.model.mixer.update(dt);
    if (!this.active || this.caughtTriggered) {
      this.model.root.position.copy(this.position);
      this.model.root.rotation.y = this.yaw;
      return;
    }

    this.stateTimer += dt;
    const px = player.position.x;
    const pz = player.position.z;
    const distToPlayer = Math.hypot(px - this.position.x, pz - this.position.z);
    const canSee = this.hasLineOfSight(px, pz, player.isCrouching, player.flashlightOn);

    // Push open any unlocked interior door the monster approaches
    for (const d of this.hospital.doors) {
      if (!d.locked && !d.lockPower && !d.isOpen) {
        if (Math.hypot(d.x - this.position.x, d.z - this.position.z) < 1.35) {
          d.isOpen = true;
          d.targetAngle = Math.PI * 0.48;
          d.collider.active = false;
          this.audio?.playDoorCreak(new THREE.Vector3(d.x, 1.2, d.z));
        }
      }
    }

    // Immediate vision trigger
    if (canSee) {
      this.lastKnownPos.set(px, 0, pz);
      this.alertLevel = Math.min(1, this.alertLevel + dt * 2.8);
      if (this.state !== AI_STATES.CHASE) {
        this.path = [];
        this.setState(AI_STATES.CHASE);
      }
    } else {
      this.alertLevel = Math.max(0, this.alertLevel - dt * 0.35);
    }

    let moving = false;
    switch (this.state) {
      case AI_STATES.IDLE: {
        if (this.stateTimer > 2.0) {
          this.setState(AI_STATES.PATROL);
        }
        break;
      }
      case AI_STATES.PATROL: {
        const nodeId = PATROL_ROUTE[this.patrolIndex % PATROL_ROUTE.length];
        const node = this.hospital.navNodes.find((n) => n.id === nodeId);
        if (node) {
          moving = this.followPath(dt, this.walkSpeed, node.x, node.z);
          if (Math.hypot(node.x - this.position.x, node.z - this.position.z) < 0.9) {
            this.patrolIndex = (this.patrolIndex + 1) % PATROL_ROUTE.length;
            this.path = [];
            if (Math.random() < 0.3) this.setState(AI_STATES.IDLE);
          }
        }
        break;
      }
      case AI_STATES.INVESTIGATE: {
        moving = this.followPath(dt, this.investigateSpeed, this.lastKnownPos.x, this.lastKnownPos.z);
        if (Math.hypot(this.lastKnownPos.x - this.position.x, this.lastKnownPos.z - this.position.z) < 1.1 || this.stateTimer > 9.0) {
          this.setState(AI_STATES.SEARCH);
        }
        break;
      }
      case AI_STATES.CHASE: {
        if (canSee) {
          this.stateTimer = 0;
          // Direct pursuit when unobstructed
          if (distToPlayer > 0.25) {
            const dx = px - this.position.x;
            const dz = pz - this.position.z;
            this.yaw = Math.atan2(dx, dz);
            this.moveWithCollision(
              this.position.x + (dx / distToPlayer) * this.chaseSpeed * dt,
              this.position.z + (dz / distToPlayer) * this.chaseSpeed * dt
            );
            moving = true;
          }
        } else {
          moving = this.followPath(dt, this.chaseSpeed * 0.88, this.lastKnownPos.x, this.lastKnownPos.z);
          if (Math.hypot(this.lastKnownPos.x - this.position.x, this.lastKnownPos.z - this.position.z) < 1.1 || this.stateTimer > 5.0) {
            this.setState(AI_STATES.SEARCH);
          }
        }
        break;
      }
      case AI_STATES.SEARCH: {
        if (this.stateTimer > 4.2) {
          this.path = [];
          this.setState(AI_STATES.RETURN);
        }
        break;
      }
      case AI_STATES.RETURN: {
        const nodeId = PATROL_ROUTE[this.patrolIndex % PATROL_ROUTE.length];
        const node = this.hospital.navNodes.find((n) => n.id === nodeId);
        if (node) {
          moving = this.followPath(dt, this.walkSpeed, node.x, node.z);
          if (Math.hypot(node.x - this.position.x, node.z - this.position.z) < 1.1) {
            this.setState(AI_STATES.PATROL);
          }
        }
        break;
      }
    }

    // Spatial heavy monster footsteps
    if (moving) {
      this.stepTimer += dt;
      const interval = this.state === AI_STATES.CHASE ? 0.34 : 0.68;
      if (this.stepTimer >= interval) {
        this.stepTimer = 0;
        this.audio?.playEnemyStep(this.position, this.state === AI_STATES.CHASE);
      }
    }

    // Occasional eerie breathing / groan
    this.groanTimer -= dt;
    if (this.groanTimer <= 0) {
      this.groanTimer = 4.5 + Math.random() * 5.0;
      if (distToPlayer < 18) this.audio?.playEnemyGroan(this.position);
    }

    // Proximity heartbeat intensity
    const prox = THREE.MathUtils.clamp(1 - (distToPlayer - 2.0) / 14.0, 0, 1);
    this.audio?.setTension(Math.max(prox, this.alertLevel));

    // Catch condition
    if (distToPlayer <= this.catchDistance && Math.abs(this.position.y - player.position.y) < 1.5) {
      this.caughtTriggered = true;
      this.audio?.playJumpscare();
      onCatch?.();
    }

    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
  }
}
