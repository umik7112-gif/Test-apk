// playerPhysics.js — Stable delta-independent collision detection, gravity, sliding & ground check
export class PlayerPhysics {
  constructor(colliders) {
    this.colliders = colliders;
    this.radius = 0.34;
    this.gravity = -19.6;
  }

  collidesAt(x, z) {
    const r = this.radius;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (!c.active) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  resolveHorizontal(pos, dx, dz) {
    // Axis-separated sliding so player glides naturally along walls and door frames
    let nx = pos.x + dx;
    let nz = pos.z;
    if (this.collidesAt(nx, nz)) {
      nx = pos.x;
    }

    nz = pos.z + dz;
    if (this.collidesAt(nx, nz)) {
      nz = pos.z;
    }

    // Clamp safety boundary inside hospital exterior footprint
    nx = Math.max(-18.6, Math.min(18.6, nx));
    nz = Math.max(-13.6, Math.min(16.0, nz));

    pos.x = nx;
    pos.z = nz;
  }

  resolveVertical(pos, vel, dt) {
    vel.y += this.gravity * dt;
    pos.y += vel.y * dt;
    const floorY = 0;
    if (pos.y <= floorY) {
      pos.y = floorY;
      vel.y = 0;
      return true;
    }
    return false;
  }
}
