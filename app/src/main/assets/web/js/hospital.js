// hospital.js — Exact 2D floor plan converted into full 3D PBR architecture, rooms, doors, colliders & AI nav graph
import * as THREE from 'three';

export const CEILING_H = 3.4;
export const WALL_T = 0.28;

// Room registry (exact floor plan coordinates, meters)
// -Z = North (Top of plan), +Z = South (Pintu Utama / Bottom)
// -X = West (Left wing), +X = East (Right wing)
export const ROOM_DEFS = [
  { id: 'toilet_w', name: 'Toilet Barat', x1: -19.0, z1: -14.0, x2: -13.4, z2: -9.2, floor: 'toilet' },
  { id: 'vestibule_w', name: 'Koridor NW', x1: -13.4, z1: -12.6, x2: -11.0, z2: -8.0, floor: 'corridor' },
  { id: 'dokter', name: 'Ruang Dokter', x1: -11.0, z1: -14.0, x2: -4.2, z2: -8.0, floor: 'room' },
  { id: 'operasi', name: 'Ruang Operasi', x1: -4.2, z1: -14.0, x2: 4.2, z2: -8.0, floor: 'or' },
  { id: 'farmasi', name: 'Ruang Farmasi', x1: 4.2, z1: -14.0, x2: 11.0, z2: -8.0, floor: 'room' },
  { id: 'vestibule_e', name: 'Koridor NE', x1: 11.0, z1: -12.6, x2: 13.4, z2: -8.0, floor: 'corridor' },
  { id: 'toilet_e', name: 'Toilet Timur', x1: 13.4, z1: -14.0, x2: 19.0, z2: -9.2, floor: 'toilet' },

  { id: 'pasien_1', name: 'Kamar Pasien 1', x1: -19.0, z1: -9.2, x2: -12.0, z2: -4.0, floor: 'room' },
  { id: 'pasien_2', name: 'Kamar Pasien 2', x1: -19.0, z1: -4.0, x2: -12.0, z2: 1.2, floor: 'room' },
  { id: 'pasien_3', name: 'Kamar Pasien 3', x1: -19.0, z1: 1.2, x2: -12.0, z2: 6.4, floor: 'room' },

  { id: 'pasien_4', name: 'Kamar Pasien 4', x1: 12.0, z1: -9.2, x2: 19.0, z2: -4.0, floor: 'room' },
  { id: 'pasien_5', name: 'Kamar Pasien 5', x1: 12.0, z1: -4.0, x2: 19.0, z2: 1.2, floor: 'room' },
  { id: 'pasien_6', name: 'Kamar Pasien 6', x1: 12.0, z1: 1.2, x2: 19.0, z2: 6.4, floor: 'room' },

  { id: 'admin', name: 'Ruang Administrasi', x1: -19.0, z1: 6.4, x2: -8.8, z2: 12.6, floor: 'room' },
  { id: 'igd', name: 'Ruang IGD', x1: 8.8, z1: 6.4, x2: 19.0, z2: 12.6, floor: 'room' },

  // Central corridor wrapping around Reception / Waiting Room
  { id: 'koridor_n', name: 'Koridor Utara', x1: -12.0, z1: -8.0, x2: 12.0, z2: -3.2, floor: 'corridor' },
  { id: 'koridor_w', name: 'Koridor Barat', x1: -12.0, z1: -3.2, x2: -6.4, z2: 6.4, floor: 'corridor' },
  { id: 'koridor_e', name: 'Koridor Timur', x1: 6.4, z1: -3.2, x2: 12.0, z2: 6.4, floor: 'corridor' },
  { id: 'koridor_sw', name: 'Koridor SW', x1: -8.8, z1: 6.4, x2: -2.4, z2: 12.6, floor: 'corridor' },
  { id: 'koridor_se', name: 'Koridor SE', x1: 2.4, z1: 6.4, x2: 8.8, z2: 12.6, floor: 'corridor' },

  // Central Island
  { id: 'resepsionis', name: 'Resepsionis & Ruang Tunggu', x1: -6.4, z1: -3.2, x2: 6.4, z2: 8.8, floor: 'corridor' },
  { id: 'entrance', name: 'Pintu Utama', x1: -2.4, z1: 8.8, x2: 2.4, z2: 12.6, floor: 'corridor' },
];

export class HospitalBuilder {
  constructor(scene, texLib, furniture) {
    this.scene = scene;
    this.texLib = texLib;
    this.m = texLib.materials;
    this.furniture = furniture;

    this.group = new THREE.Group();
    scene.add(this.group);

    this.colliders = [];      // { minX, maxX, minZ, maxZ, active, tag, isDoor, doorId }
    this.doors = [];          // Interactive hinged/double doors
    this.pickups = [];        // Collectible items
    this.interactables = [];  // Raycast targets (doors, pickups, breaker, exit)
    this.lightAnchors = [];   // Positions for fluorescent ceiling fixtures
    this.breakerRef = null;
    this.navNodes = [];
    this.navEdges = {};
  }

  addCollider(x1, z1, x2, z2, meta = {}) {
    const c = {
      minX: Math.min(x1, x2),
      maxX: Math.max(x1, x2),
      minZ: Math.min(z1, z2),
      maxZ: Math.max(z1, z2),
      active: true,
      ...meta,
    };
    this.colliders.push(c);
    return c;
  }

  buildWallSegment(x1, z1, x2, z2, opts = {}) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const h = opts.height ?? CEILING_H;
    const y0 = opts.y0 ?? 0;
    const thick = opts.thick ?? WALL_T;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const angle = Math.atan2(dz, dx);

    const mat = opts.mat || this.texLib.getScaledWallMaterial(len, h);
    const geo = new THREE.BoxGeometry(len, h, thick);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, y0 + h / 2, cz);
    mesh.rotation.y = -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Baseboard trim along floor contact
    if (y0 === 0 && !opts.noBaseboard) {
      const bb = new THREE.Mesh(new THREE.BoxGeometry(len + 0.01, 0.14, thick + 0.03), this.m.baseboard);
      bb.position.set(cx, 0.07, cz);
      bb.rotation.y = -angle;
      bb.receiveShadow = true;
      this.group.add(bb);
    }

    if (!opts.noCollider) {
      const isHoriz = Math.abs(dx) >= Math.abs(dz);
      if (isHoriz) {
        this.addCollider(x1, cz - thick / 2, x2, cz + thick / 2, { tag: opts.tag || 'wall' });
      } else {
        this.addCollider(cx - thick / 2, z1, cx + thick / 2, z2, { tag: opts.tag || 'wall' });
      }
    }
    return mesh;
  }

  // Wall along X or Z with optional doorway or glass window openings
  buildWallWithOpenings(x1, z1, x2, z2, openings = []) {
    const isHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const start = isHoriz ? Math.min(x1, x2) : Math.min(z1, z2);
    const end = isHoriz ? Math.max(x1, x2) : Math.max(z1, z2);
    const fixed = isHoriz ? z1 : x1;

    const sorted = [...openings].sort((a, b) => a.pos - b.pos);
    let cursor = start;

    for (const op of sorted) {
      const a = op.pos - op.width / 2;
      const b = op.pos + op.width / 2;
      if (a > cursor + 0.04) {
        if (isHoriz) this.buildWallSegment(cursor, fixed, a, fixed);
        else this.buildWallSegment(fixed, cursor, fixed, a);
      }

      if (op.type === 'window') {
        const sill = op.sill ?? 1.05;
        const top = op.top ?? 2.45;
        if (isHoriz) {
          this.buildWallSegment(a, fixed, b, fixed, { y0: 0, height: sill });
          this.buildWallSegment(a, fixed, b, fixed, { y0: top, height: CEILING_H - top, noCollider: true });
          this.buildWindowFrame((a + b) / 2, fixed, op.width, top - sill, sill, 0, op.frosted);
        } else {
          this.buildWallSegment(fixed, a, fixed, b, { y0: 0, height: sill });
          this.buildWallSegment(fixed, a, fixed, b, { y0: top, height: CEILING_H - top, noCollider: true });
          this.buildWindowFrame(fixed, (a + b) / 2, op.width, top - sill, sill, Math.PI / 2, op.frosted);
        }
      } else if (op.type === 'door' || op.type === 'double_door' || op.type === 'arch') {
        const dh = op.height ?? 2.32;
        if (isHoriz) {
          this.buildWallSegment(a, fixed, b, fixed, { y0: dh, height: CEILING_H - dh, noCollider: true });
        } else {
          this.buildWallSegment(fixed, a, fixed, b, { y0: dh, height: CEILING_H - dh, noCollider: true });
        }
        const frameRot = isHoriz ? 0 : Math.PI / 2;
        const cx = isHoriz ? op.pos : fixed;
        const cz = isHoriz ? fixed : op.pos;
        this.buildDoorFrame(cx, cz, op.width, dh, frameRot);

        if (op.type === 'door' || op.type === 'double_door') {
          this.createInteractiveDoor({
            id: op.id,
            label: op.label || 'Door',
            x: cx,
            z: cz,
            width: op.width,
            height: dh,
            rotationY: frameRot,
            isDouble: op.type === 'double_door',
            surgical: !!op.surgical,
            glass: !!op.glass,
            locked: !!op.locked,
            lockKey: op.lockKey || null,
            lockPower: !!op.lockPower,
            isExit: !!op.isExit,
          });
        }
      }
      cursor = b;
    }

    if (end > cursor + 0.04) {
      if (isHoriz) this.buildWallSegment(cursor, fixed, end, fixed);
      else this.buildWallSegment(fixed, cursor, fixed, end);
    }
  }

  buildWindowFrame(x, z, w, h, sillY, rotY, frosted = false) {
    const g = new THREE.Group();
    g.position.set(x, sillY + h / 2, z);
    g.rotation.y = rotY;
    // Aluminum frame bars
    const thick = 0.06;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, thick, WALL_T + 0.04), this.m.doorFrame);
    topBar.position.y = h / 2 - thick / 2;
    g.add(topBar);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(w, thick + 0.02, WALL_T + 0.06), this.m.doorFrame);
    botBar.position.y = -h / 2 + thick / 2;
    g.add(botBar);
    [-w / 2 + thick / 2, w / 2 - thick / 2, 0].forEach((mx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(thick * (mx === 0 ? 0.65 : 1), h, WALL_T + 0.02), this.m.doorFrame);
      m.position.x = mx;
      g.add(m);
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), frosted ? this.m.glassFrosted : this.m.glass);
    g.add(pane);
    this.group.add(g);
  }

  buildDoorFrame(x, z, w, h, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const jambT = 0.08;
    [-w / 2 + jambT / 2, w / 2 - jambT / 2].forEach((jx) => {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambT, h, WALL_T + 0.06), this.m.doorFrame);
      jamb.position.set(jx, h / 2, 0);
      jamb.castShadow = true;
      g.add(jamb);
    });
    const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, WALL_T + 0.07), this.m.doorFrame);
    header.position.set(0, h + 0.02, 0);
    g.add(header);
    this.group.add(g);
  }

  createInteractiveDoor(cfg) {
    const root = new THREE.Group();
    root.position.set(cfg.x, 0, cfg.z);
    root.rotation.y = cfg.rotationY;
    this.group.add(root);

    const doorMat = cfg.surgical ? this.m.doorSurgical : cfg.glass ? this.m.doorFrame : this.m.doorWood;
    const pivots = [];
    const innerW = cfg.width - 0.16;

    const makeLeaf = (w, side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * (innerW / 2), 0, 0);
      const leafGrp = new THREE.Group();
      const offsetX = -side * (w / 2);

      if (cfg.glass) {
        // Framed glass entrance door
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.16, 0.055), this.m.darkMetal);
        topRail.position.set(offsetX, cfg.height - 0.09, 0);
        leafGrp.add(topRail);
        const botRail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.24, 0.055), this.m.darkMetal);
        botRail.position.set(offsetX, 0.12, 0);
        leafGrp.add(botRail);
        [-w / 2 + 0.06, w / 2 - 0.06].forEach((sx) => {
          const stile = new THREE.Mesh(new THREE.BoxGeometry(0.10, cfg.height - 0.02, 0.055), this.m.darkMetal);
          stile.position.set(offsetX + sx, cfg.height / 2, 0);
          leafGrp.add(stile);
        });
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.2, cfg.height - 0.42), this.m.glass);
        pane.position.set(offsetX, cfg.height / 2 + 0.04, 0);
        leafGrp.add(pane);
        // Vertical push bar handle
        const hx = offsetX + side * (w / 2 - 0.16) * -1;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.65, 10), this.m.steel);
        bar.position.set(hx, 1.05, 0.065);
        leafGrp.add(bar);
        const barB = bar.clone();
        barB.position.z = -0.065;
        leafGrp.add(barB);
      } else {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, cfg.height - 0.04, 0.06), doorMat);
        panel.position.set(offsetX, cfg.height / 2, 0);
        panel.castShadow = true;
        panel.receiveShadow = true;
        leafGrp.add(panel);

        // Upper frosted glass vision window
        const visionW = Math.min(0.32, w * 0.42);
        const vision = new THREE.Mesh(new THREE.PlaneGeometry(visionW, 0.62), this.m.glassFrosted);
        vision.position.set(offsetX, 1.56, 0.032);
        leafGrp.add(vision);
        const visionB = vision.clone();
        visionB.position.z = -0.032;
        visionB.rotation.y = Math.PI;
        leafGrp.add(visionB);

        // Stainless steel kickplate
        const kick = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.26, 0.068), this.m.steel);
        kick.position.set(offsetX, 0.15, 0);
        leafGrp.add(kick);

        // Sculpted lever door handles on both sides
        const hx = offsetX - side * (w / 2 - 0.14);
        [-0.055, 0.055].forEach((hz) => {
          const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 10), this.m.steel);
          rose.rotation.x = Math.PI / 2;
          rose.position.set(hx, 1.02, hz);
          leafGrp.add(rose);
          const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), this.m.steel);
          lever.rotation.z = Math.PI / 2;
          lever.position.set(hx + side * 0.05, 1.02, hz + Math.sign(hz) * 0.025);
          leafGrp.add(lever);
        });
      }

      // Lock indicator LED for locked doors
      let lockLed = null;
      if (cfg.locked || cfg.lockPower || cfg.isExit) {
        const ledMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), ledMat);
        led.position.set(offsetX, 1.25, 0.048);
        leafGrp.add(led);
        const ledB = led.clone();
        ledB.position.z = -0.048;
        leafGrp.add(ledB);
        lockLed = ledMat;
      }

      pivot.add(leafGrp);
      root.add(pivot);
      pivots.push({ pivot, side, lockLed });
    };

    if (cfg.isDouble) {
      makeLeaf(innerW / 2, -1);
      makeLeaf(innerW / 2, 1);
    } else {
      makeLeaf(innerW, -1);
    }

    // Closed-state collider
    const isHoriz = Math.abs(Math.cos(cfg.rotationY)) > 0.5;
    const hw = isHoriz ? cfg.width / 2 : 0.16;
    const hd = isHoriz ? 0.16 : cfg.width / 2;
    const col = this.addCollider(cfg.x - hw, cfg.z - hd, cfg.x + hw, cfg.z + hd, {
      tag: 'door',
      isDoor: true,
      doorId: cfg.id,
    });

    const doorObj = {
      ...cfg,
      root,
      pivots,
      collider: col,
      isOpen: false,
      angle: 0,
      targetAngle: 0,
      meshForRay: root,
    };
    this.doors.push(doorObj);

    const interactData = {
      type: 'door',
      id: cfg.id,
      door: doorObj,
      position: new THREE.Vector3(cfg.x, 1.2, cfg.z),
      maxDist: 2.9,
      object: root,
    };
    this.interactables.push(interactData);
    return doorObj;
  }

  addRoomSign(text, subtitle, x, y, z, rotY, opts = {}) {
    const tex = this.texLib.createSignTexture(text, subtitle, opts);
    const w = opts.w ?? 1.15;
    const h = opts.h ?? 0.36;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.04), this.m.darkMetal);
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    this.group.add(frame);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: opts.emissive ? tex : null,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissive ? 0.85 : 0,
      roughness: 0.4,
    }));
    face.position.set(0, 0, 0.022);
    frame.add(face);
  }

  addCeilingFixture(x, z, rotY = 0, roomId = '', flicker = false) {
    const g = new THREE.Group();
    g.position.set(x, CEILING_H - 0.03, z);
    g.rotation.y = rotY;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.38), this.m.darkMetal);
    g.add(housing);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xe6f2f5,
      emissive: 0xdff5ff,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });
    [-0.08, 0.08].forEach((tz) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.24, 8), tubeMat);
      tube.rotation.z = Math.PI / 2;
      tube.position.set(0, -0.028, tz);
      g.add(tube);
    });
    this.group.add(g);
    this.lightAnchors.push({ x, y: CEILING_H - 0.28, z, roomId, tubeMat, flicker });
  }

  addVentGrille(x, y, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.03), this.m.steel);
    g.add(frame);
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.04), this.m.darkMetal);
      slat.position.y = i * 0.035;
      slat.rotation.x = 0.35;
      g.add(slat);
    }
    this.group.add(g);
  }

  placeProp(mesh, x, y, z, rotY = 0, colliderSize = null, tag = 'furniture') {
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.group.add(mesh);
    if (colliderSize) {
      const [w, d] = colliderSize;
      const cos = Math.abs(Math.cos(rotY));
      const sin = Math.abs(Math.sin(rotY));
      const ex = (w * cos + d * sin) / 2;
      const ez = (w * sin + d * cos) / 2;
      this.addCollider(x - ex, z - ez, x + ex, z + ez, { tag });
    }
    return mesh;
  }

  addPickup(id, kind, label, x, y, z, extra = {}) {
    let mesh;
    if (kind === 'key') mesh = this.furniture.createKeyPickup(extra.color || 0xd9b355);
    else if (kind === 'fuse') mesh = this.furniture.createFusePickup();
    else if (kind === 'keycard') mesh = this.furniture.createKeycardPickup();
    else mesh = this.furniture.createDocumentPickup();

    mesh.position.set(x, y, z);
    mesh.rotation.y = extra.rotY || 0;
    this.group.add(mesh);

    const pickup = {
      id,
      kind,
      label,
      mesh,
      baseY: y,
      collected: false,
      docTitle: extra.docTitle,
      docBody: extra.docBody,
    };
    this.pickups.push(pickup);
    this.interactables.push({
      type: 'pickup',
      id,
      pickup,
      position: new THREE.Vector3(x, y + 0.15, z),
      maxDist: 2.7,
      object: mesh,
    });
    return pickup;
  }

  build() {
    this.buildFloorsAndCeilings();
    this.buildAllWalls();
    this.buildExteriorEntrySteps();
    this.populateFurniture();
    this.populateSignageAndDetails();
    this.populatePickups();
    this.buildNavGraph();
  }

  buildFloorsAndCeilings() {
    ROOM_DEFS.forEach((r) => {
      const w = r.x2 - r.x1;
      const d = r.z2 - r.z1;
      const cx = (r.x1 + r.x2) / 2;
      const cz = (r.z1 + r.z2) / 2;

      const fMat = this.texLib.getScaledFloorMaterial(r.floor, w, d);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), fMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0, cz);
      floor.receiveShadow = true;
      this.group.add(floor);

      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.m.ceiling);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, CEILING_H, cz);
      this.group.add(ceil);
    });

    // Nightground courtyard outside Pintu Utama
    const extGround = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 60),
      new THREE.MeshStandardMaterial({ color: 0x161a1f, roughness: 0.96 })
    );
    extGround.rotation.x = -Math.PI / 2;
    extGround.position.set(0, -0.05, 18);
    this.group.add(extGround);
  }

  buildExteriorEntrySteps() {
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 2.2), this.m.baseboard);
    step1.position.set(0, -0.08, 13.8);
    this.group.add(step1);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.28, 3.0), this.m.wallOuter);
    canopy.position.set(0, 3.05, 14.1);
    this.group.add(canopy);
    [-2.9, 2.9].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.1, 12), this.m.steel);
      col.position.set(px, 1.5, 15.1);
      this.group.add(col);
    });
  }

  buildAllWalls() {
    // ---- OUTER PERIMETER ----
    // West Toilet top & left walls
    this.buildWallWithOpenings(-19.0, -14.0, -13.4, -14.0, [{ type: 'window', pos: -16.2, width: 1.6, sill: 1.55, top: 2.35, frosted: true }]);
    this.buildWallSegment(-19.0, -14.0, -19.0, -9.2);
    // NW Vestibule top wall (matches recessed alcove in floor plan)
    this.buildWallSegment(-13.4, -12.6, -11.0, -12.6);
    // North wing (Dokter, Operasi, Farmasi)
    this.buildWallWithOpenings(-11.0, -14.0, -4.2, -14.0, [{ type: 'window', pos: -7.6, width: 2.6 }]);
    this.buildWallWithOpenings(-4.2, -14.0, 4.2, -14.0, [{ type: 'window', pos: 0.0, width: 2.8, frosted: true }]);
    this.buildWallWithOpenings(4.2, -14.0, 11.0, -14.0, [{ type: 'window', pos: 7.6, width: 2.6 }]);
    // NE Vestibule top wall
    this.buildWallSegment(11.0, -12.6, 13.4, -12.6);
    // East Toilet top & right walls
    this.buildWallWithOpenings(13.4, -14.0, 19.0, -14.0, [{ type: 'window', pos: 16.2, width: 1.6, sill: 1.55, top: 2.35, frosted: true }]);
    this.buildWallSegment(19.0, -14.0, 19.0, -9.2);

    // West outer wall (3 Patient Rooms + Admin)
    this.buildWallWithOpenings(-19.0, -9.2, -19.0, 6.4, [
      { type: 'window', pos: -6.6, width: 2.2 },
      { type: 'window', pos: -1.4, width: 2.2 },
      { type: 'window', pos: 3.8, width: 2.2 },
    ]);
    this.buildWallSegment(-19.0, 6.4, -19.0, 12.6);

    // East outer wall (3 Patient Rooms + IGD)
    this.buildWallWithOpenings(19.0, -9.2, 19.0, 6.4, [
      { type: 'window', pos: -6.6, width: 2.2 },
      { type: 'window', pos: -1.4, width: 2.2 },
      { type: 'window', pos: 3.8, width: 2.2 },
    ]);
    this.buildWallSegment(19.0, 6.4, 19.0, 12.6);

    // South outer wall (Admin, Koridor SW, Pintu Utama, Koridor SE, IGD)
    this.buildWallWithOpenings(-19.0, 12.6, -2.4, 12.6, [
      { type: 'window', pos: -13.0, width: 2.8 },
      { type: 'window', pos: -5.6, width: 2.4 },
    ]);
    this.buildWallWithOpenings(-2.4, 12.6, 2.4, 12.6, [
      { type: 'double_door', pos: 0.0, width: 2.4, height: 2.45, glass: true, locked: true, lockKey: 'exit_keycard', isExit: true, id: 'main_exit', label: 'Pintu Utama (EXIT)' },
    ]);
    this.buildWallWithOpenings(2.4, 12.6, 19.0, 12.6, [
      { type: 'window', pos: 5.6, width: 2.4 },
      { type: 'window', pos: 13.0, width: 2.8 },
    ]);

    // ---- INTERIOR WALLS: NORTH WING ----
    this.buildWallWithOpenings(-13.4, -14.0, -13.4, -9.2, [
      { type: 'door', pos: -10.6, width: 1.2, id: 'door_toilet_w', label: 'Toilet Barat' },
    ]);
    this.buildWallSegment(-19.0, -9.2, -13.4, -9.2);
    this.buildWallSegment(-11.0, -14.0, -11.0, -8.0);
    this.buildWallSegment(-4.2, -14.0, -4.2, -8.0);
    this.buildWallSegment(4.2, -14.0, 4.2, -8.0);
    this.buildWallSegment(11.0, -14.0, 11.0, -8.0);
    this.buildWallWithOpenings(13.4, -14.0, 13.4, -9.2, [
      { type: 'door', pos: -10.6, width: 1.2, id: 'door_toilet_e', label: 'Toilet Timur' },
    ]);
    this.buildWallSegment(13.4, -9.2, 19.0, -9.2);

    // South walls of Dokter, Operasi, Farmasi facing North Corridor
    this.buildWallWithOpenings(-11.0, -8.0, -4.2, -8.0, [
      { type: 'door', pos: -9.5, width: 1.26, id: 'door_dokter', label: 'Ruang Dokter' },
    ]);
    this.buildWallWithOpenings(-4.2, -8.0, 4.2, -8.0, [
      { type: 'window', pos: -2.4, width: 1.6, sill: 1.1, top: 2.25, frosted: false },
      { type: 'double_door', pos: 0.0, width: 1.9, height: 2.38, surgical: true, locked: true, lockPower: true, id: 'door_operasi', label: 'Ruang Operasi' },
      { type: 'window', pos: 2.4, width: 1.6, sill: 1.1, top: 2.25, frosted: false },
    ]);
    this.buildWallWithOpenings(4.2, -8.0, 11.0, -8.0, [
      { type: 'door', pos: 9.5, width: 1.26, id: 'door_farmasi', label: 'Ruang Farmasi' },
    ]);

    // ---- INTERIOR WALLS: WEST & EAST PATIENT ROOMS ----
    // West room dividers
    this.buildWallSegment(-19.0, -4.0, -12.0, -4.0);
    this.buildWallSegment(-19.0, 1.2, -12.0, 1.2);
    this.buildWallSegment(-19.0, 6.4, -12.0, 6.4);
    this.buildWallWithOpenings(-12.0, -9.2, -12.0, 6.4, [
      { type: 'door', pos: -6.6, width: 1.24, id: 'door_p1', label: 'Kamar Pasien 1' },
      { type: 'door', pos: -1.4, width: 1.24, id: 'door_p2', label: 'Kamar Pasien 2' },
      { type: 'door', pos: 3.8, width: 1.24, id: 'door_p3', label: 'Kamar Pasien 3' },
    ]);

    // East room dividers
    this.buildWallSegment(12.0, -4.0, 19.0, -4.0);
    this.buildWallSegment(12.0, 1.2, 19.0, 1.2);
    this.buildWallSegment(12.0, 6.4, 19.0, 6.4);
    this.buildWallWithOpenings(12.0, -9.2, 12.0, 6.4, [
      { type: 'door', pos: -6.6, width: 1.24, id: 'door_p4', label: 'Kamar Pasien 4' },
      { type: 'door', pos: -1.4, width: 1.24, id: 'door_p5', label: 'Kamar Pasien 5' },
      { type: 'door', pos: 3.8, width: 1.24, id: 'door_p6', label: 'Kamar Pasien 6' },
    ]);

    // ---- ADMIN & IGD WALLS ----
    this.buildWallWithOpenings(-12.0, 6.4, -8.8, 6.4, [
      { type: 'door', pos: -10.4, width: 1.26, locked: true, lockKey: 'admin_key', id: 'door_admin', label: 'Ruang Administrasi' },
    ]);
    this.buildWallSegment(-8.8, 6.4, -8.8, 12.6);

    this.buildWallWithOpenings(8.8, 6.4, 12.0, 6.4, [
      { type: 'door', pos: 10.4, width: 1.26, id: 'door_igd', label: 'Ruang IGD' },
    ]);
    this.buildWallSegment(8.8, 6.4, 8.8, 12.6);

    // ---- CENTRAL ISLAND: RESEPSIONIS & RUANG TUNGGU ----
    // North wall with wide observation glass + open double glass archway for loop-around stealth gameplay
    this.buildWallWithOpenings(-6.4, -3.2, 6.4, -3.2, [
      { type: 'window', pos: -3.6, width: 2.8, sill: 1.1, top: 2.45 },
      { type: 'arch', pos: 0.0, width: 2.4, height: 2.42 },
      { type: 'window', pos: 3.6, width: 2.8, sill: 1.1, top: 2.45 },
    ]);
    // West & East walls with observation windows and side doors to corridors
    this.buildWallWithOpenings(-6.4, -3.2, -6.4, 8.8, [
      { type: 'window', pos: 0.2, width: 3.0, sill: 1.1, top: 2.45 },
      { type: 'door', pos: 5.4, width: 1.32, glass: true, id: 'door_wait_w', label: 'Pintu Ruang Tunggu Barat' },
    ]);
    this.buildWallWithOpenings(6.4, -3.2, 6.4, 8.8, [
      { type: 'window', pos: 0.2, width: 3.0, sill: 1.1, top: 2.45 },
      { type: 'door', pos: 5.4, width: 1.32, glass: true, id: 'door_wait_e', label: 'Pintu Ruang Tunggu Timur' },
    ]);
    // Stepped lower Waiting Room walls framing Pintu Utama foyer
    this.buildWallSegment(-6.4, 8.8, -2.4, 8.8);
    this.buildWallSegment(2.4, 8.8, 6.4, 8.8);
    this.buildWallSegment(-2.4, 8.8, -2.4, 12.6);
    this.buildWallSegment(2.4, 8.8, 2.4, 12.6);
  }

  populateFurniture() {
    // ---- CENTRAL RECEPTION & WAITING ROOM ----
    this.placeProp(this.furniture.createReceptionCounter(), 0, 0, 0.2, 0, [5.4, 2.0], 'reception');
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), 0, 0, -0.55, 0, [0.6, 0.6]);

    // 4 connected rows of blue waiting chairs (exact 2x2x4 layout from floor plan!)
    this.placeProp(this.furniture.createWaitingRow(4), -2.45, 0, 3.6, 0, [2.4, 0.72]);
    this.placeProp(this.furniture.createWaitingRow(4), 2.45, 0, 3.6, 0, [2.4, 0.72]);
    this.placeProp(this.furniture.createWaitingRow(4), -2.45, 0, 5.15, 0, [2.4, 0.72]);
    this.placeProp(this.furniture.createWaitingRow(4), 2.45, 0, 5.15, 0, [2.4, 0.72]);

    // Water dispenser, wall clock, info board, potted plants, wheelchair
    this.placeProp(this.furniture.createWaterDispenser(), 5.55, 0, 7.6, -Math.PI / 2, [0.45, 0.45]);
    this.placeProp(this.furniture.createWallClock(), 0, 2.75, 8.62, Math.PI);
    this.placeProp(this.furniture.createInfoBoard(), -4.5, 1.45, 8.62, Math.PI);
    this.placeProp(this.furniture.createPottedPlant(1.05), -5.4, 0, -2.1, 0, [0.5, 0.5]);
    this.placeProp(this.furniture.createPottedPlant(1.05), 5.4, 0, -2.1, 0, [0.5, 0.5]);
    this.placeProp(this.furniture.createWheelchair(), -4.4, 0, 7.55, 0.7, [0.7, 0.8]);

    // ---- NORTH CORRIDOR PLANTS (flanking Operating Room just like floor plan) ----
    this.placeProp(this.furniture.createPottedPlant(1.15), -4.9, 0, -7.25, 0.4, [0.55, 0.55]);
    this.placeProp(this.furniture.createPottedPlant(1.15), 4.9, 0, -7.25, -0.6, [0.55, 0.55]);

    // Corridor atmosphere props (abandoned wheelchair & IV stand)
    this.placeProp(this.furniture.createWheelchair(), -9.8, 0, 1.8, -0.5, [0.7, 0.8]);
    this.placeProp(this.furniture.createIVStand(), 9.4, 0, -0.8, 0.2, [0.5, 0.5]);
    this.placeProp(this.furniture.createStretcher(), -5.6, 0, 10.6, Math.PI / 2, [0.8, 1.9]);
    this.placeProp(this.furniture.createWheelchair(), 6.8, 0, 10.8, -2.1, [0.7, 0.8]);

    // ---- SIX PATIENT ROOMS (Beds, IV stands, monitors, plants, chairs, bedside tables) ----
    const westZ = [-6.6, -1.4, 3.8];
    westZ.forEach((pz, i) => {
      this.placeProp(this.furniture.createPatientBed(), -17.35, 0, pz, 0, [2.1, 1.0]);
      this.placeProp(this.furniture.createDesk(0.65, 0.55, 0.68), -18.2, 0, pz - 1.25, 0, [0.68, 0.58]);
      this.placeProp(this.furniture.createPottedPlant(0.95), -18.2, 0, pz - 2.0, i, [0.5, 0.5]);
      this.placeProp(this.furniture.createIVStand(), -16.9, 0, pz + 0.95, 0, [0.45, 0.45]);
      this.placeProp(this.furniture.createMedicalMonitor(), -17.7, 0, pz + 1.15, 0.7, [0.5, 0.5]);
      if (i === 0) this.placeProp(this.furniture.createOfficeChair(this.m.chairBlue), -14.8, 0, pz - 0.8, -0.6, [0.55, 0.55]);
      if (i === 2) this.placeProp(this.furniture.createWheelchair(), -14.6, 0, pz + 1.3, 1.2, [0.7, 0.75]);
    });

    const eastZ = [-6.6, -1.4, 3.8];
    eastZ.forEach((pz, i) => {
      this.placeProp(this.furniture.createPatientBed(), 17.35, 0, pz, Math.PI, [2.1, 1.0]);
      this.placeProp(this.furniture.createDesk(0.65, 0.55, 0.68), 18.2, 0, pz + 1.25, Math.PI, [0.68, 0.58]);
      this.placeProp(this.furniture.createPottedPlant(0.95), 18.2, 0, pz - 2.0, -i, [0.5, 0.5]);
      this.placeProp(this.furniture.createIVStand(), 16.9, 0, pz - 0.95, Math.PI, [0.45, 0.45]);
      this.placeProp(this.furniture.createMedicalMonitor(), 17.7, 0, pz - 1.15, -2.2, [0.5, 0.5]);
      if (i === 1) this.placeProp(this.furniture.createOfficeChair(this.m.chairBlue), 14.8, 0, pz + 0.8, 2.4, [0.55, 0.55]);
    });

    // ---- RUANG DOKTER ----
    this.placeProp(this.furniture.createDesk(2.1, 0.98, 0.78), -7.7, 0, -11.3, 0, [2.1, 1.0]);
    this.placeProp(this.furniture.createDesktopComputer(), -7.1, 0.78, -11.35, -0.2);
    this.placeProp(this.furniture.createDeskLamp(), -8.45, 0.78, -11.45, 0.4);
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), -7.7, 0, -12.35, 0, [0.6, 0.6]);
    this.placeProp(this.furniture.createMedicalCabinet(1.8, 2.1, 0.48), -4.62, 0, -11.0, -Math.PI / 2, [1.8, 0.52]);
    this.placeProp(this.furniture.createPottedPlant(1.0), -5.85, 0, -13.1, 0, [0.5, 0.5]);
    this.placeProp(this.furniture.createOfficeChair(this.m.chairBlue), -8.1, 0, -10.1, Math.PI + 0.2, [0.55, 0.55]);

    // ---- RUANG OPERASI ----
    this.placeProp(this.furniture.createOperatingTable(), -0.2, 0, -11.0, 0, [2.1, 0.9]);
    this.placeProp(this.furniture.createSurgicalLamp(CEILING_H), -0.2, 0, -11.0, 0);
    // Surgical instrument trolley & monitors
    this.placeProp(this.furniture.createDesk(0.75, 1.35, 0.88, this.m.steel), 1.75, 0, -11.0, 0, [0.8, 1.4]);
    this.placeProp(this.furniture.createMedicalMonitor(), -2.9, 0, -10.3, 0.8, [0.55, 0.55]);
    this.placeProp(this.furniture.createMedicalMonitor(), 2.9, 0, -12.4, -2.3, [0.55, 0.55]);
    this.placeProp(this.furniture.createIVStand(), -1.5, 0, -12.1, 0, [0.45, 0.45]);
    this.placeProp(this.furniture.createOxygenTank(), 3.25, 0, -9.8, -Math.PI / 2, [0.45, 0.45]);
    this.placeProp(this.furniture.createMedicalCabinet(1.8, 2.0, 0.48), -3.75, 0, -12.6, Math.PI / 2, [1.8, 0.52]);

    // ---- RUANG FARMASI ----
    this.placeProp(this.furniture.createMedicalCabinet(2.4, 2.1, 0.52), 4.65, 0, -11.0, Math.PI / 2, [2.4, 0.56]);
    this.placeProp(this.furniture.createMedicalCabinet(2.6, 2.0, 0.52), 7.6, 0, -13.48, 0, [2.6, 0.56]);
    this.placeProp(this.furniture.createDesk(2.0, 0.82, 0.92, this.m.plasticWhite), 7.6, 0, -11.2, 0, [2.0, 0.86]);
    this.placeProp(this.furniture.createDesktopComputer(), 7.0, 0.92, -11.2, 0);
    // Green medical cross emblem on east wall
    const crossG = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.05), this.m.crossGreen);
    this.placeProp(crossG, 10.8, 1.85, -11.4, -Math.PI / 2);

    // ---- RUANG ADMINISTRASI ----
    this.placeProp(this.furniture.createDesk(2.8, 1.25, 0.78), -14.8, 0, 9.6, 0, [2.8, 1.3]);
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), -15.4, 0, 8.45, 0, [0.6, 0.6]);
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), -14.2, 0, 8.45, 0, [0.6, 0.6]);
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), -15.4, 0, 10.75, Math.PI, [0.6, 0.6]);
    this.placeProp(this.furniture.createOfficeChair(this.m.plasticDark), -14.2, 0, 10.75, Math.PI, [0.6, 0.6]);
    this.placeProp(this.furniture.createMedicalCabinet(3.0, 2.0, 0.52), -18.5, 0, 9.6, Math.PI / 2, [3.0, 0.56]);
    this.placeProp(this.furniture.createDesktopComputer(), -14.8, 0.78, 9.6, 0.3);
    this.placeProp(this.furniture.createPottedPlant(1.05), -9.6, 0, 11.7, 0, [0.55, 0.55]);

    // ---- RUANG IGD (Emergency Room + Main Breaker Panel!) ----
    this.placeProp(this.furniture.createStretcher(), 14.6, 0, 11.15, 0, [2.0, 0.8]);
    this.placeProp(this.furniture.createMedicalCabinet(1.9, 2.0, 0.48), 18.5, 0, 9.6, -Math.PI / 2, [1.9, 0.52]);
    this.placeProp(this.furniture.createOxygenTank(), 16.4, 0, 11.4, -0.8, [0.45, 0.45]);
    this.placeProp(this.furniture.createMedicalMonitor(), 12.8, 0, 11.3, 0.5, [0.55, 0.55]);
    this.placeProp(this.furniture.createIVStand(), 13.7, 0, 10.3, 0, [0.45, 0.45]);
    const crossR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.05), this.m.crossRed);
    this.placeProp(crossR, 18.8, 1.9, 7.6, -Math.PI / 2);

    // Interactive electrical breaker panel mounted on IGD west wall!
    const breaker = this.furniture.createBreakerBox();
    this.placeProp(breaker, 9.02, 1.12, 9.4, Math.PI / 2);
    this.breakerRef = breaker;
    this.interactables.push({
      type: 'breaker',
      id: 'main_breaker',
      breaker,
      position: new THREE.Vector3(9.2, 1.45, 9.4),
      maxDist: 2.9,
      object: breaker,
    });

    // ---- TOILETS (West & East) ----
    // West Toilet
    this.placeProp(this.furniture.createToilet(), -18.0, 0, -13.1, 0, [0.6, 0.8]);
    this.placeProp(this.furniture.createSinkAssembly(), -15.6, 0, -13.62, 0, [0.8, 0.5]);
    this.placeProp(this.furniture.createFloorDrain(), -16.8, 0, -11.4, 0);
    // East Toilet (Mirror!)
    this.placeProp(this.furniture.createToilet(), 18.0, 0, -13.1, 0, [0.6, 0.8]);
    this.placeProp(this.furniture.createSinkAssembly(), 15.6, 0, -13.62, 0, [0.8, 0.5]);
    this.placeProp(this.furniture.createFloorDrain(), 16.8, 0, -11.4, 0);
  }

  populateSignageAndDetails() {
    // Room plaque signs above every doorway!
    this.addRoomSign('RUANG DOKTER', 'DR. HENDRA', -9.5, 2.68, -7.82, 0);
    this.addRoomSign('RUANG OPERASI', 'RESTRICTED — POWER REQ.', 0, 2.75, -7.82, 0, { accent: '#38bdf8', emissive: 0x1e6080, w: 1.55 });
    this.addRoomSign('RUANG FARMASI', 'PHARMACY', 9.5, 2.68, -7.82, 0, { accent: '#22c55e' });
    this.addRoomSign('KAMAR PASIEN 1', 'WARD 01', -11.82, 2.65, -6.6, Math.PI / 2, { w: 1.05 });
    this.addRoomSign('KAMAR PASIEN 2', 'WARD 02', -11.82, 2.65, -1.4, Math.PI / 2, { w: 1.05 });
    this.addRoomSign('KAMAR PASIEN 3', 'WARD 03', -11.82, 2.65, 3.8, Math.PI / 2, { w: 1.05 });
    this.addRoomSign('KAMAR PASIEN 4', 'WARD 04', 11.82, 2.65, -6.6, -Math.PI / 2, { w: 1.05 });
    this.addRoomSign('KAMAR PASIEN 5', 'WARD 05', 11.82, 2.65, -1.4, -Math.PI / 2, { w: 1.05 });
    this.addRoomSign('KAMAR PASIEN 6', 'WARD 06', 11.82, 2.65, 3.8, -Math.PI / 2, { w: 1.05 });
    this.addRoomSign('ADMINISTRASI', 'KEY REQUIRED', -10.4, 2.65, 6.22, Math.PI, { accent: '#eab308' });
    this.addRoomSign('RUANG IGD', 'EMERGENCY / BREAKER', 10.4, 2.65, 6.22, Math.PI, { accent: '#ef4444' });
    this.addRoomSign('RESEPSIONIS', 'INFORMATION', 0, 2.75, -3.02, 0, { w: 1.35 });

    // Glowing EXIT sign above Pintu Utama!
    this.addRoomSign('EXIT', 'PINTU UTAMA', 0, 2.76, 12.42, Math.PI, {
      bg: '#06331e', fg: '#a7f3d0', accent: '#22c55e', emissive: 0x34d399, w: 1.35, h: 0.42,
    });

    // Ventilation grilles
    this.addVentGrille(-6.0, 2.95, -7.82, 0);
    this.addVentGrille(6.0, 2.95, -7.82, 0);
    this.addVentGrille(-11.82, 2.95, 1.0, Math.PI / 2);
    this.addVentGrille(11.82, 2.95, 1.0, -Math.PI / 2);

    // Ceiling fluorescent fixtures across all rooms & corridors
    this.addCeilingFixture(0, -5.6, 0, 'koridor_n', true);
    this.addCeilingFixture(-7.8, -5.6, 0, 'koridor_n', false);
    this.addCeilingFixture(7.8, -5.6, 0, 'koridor_n', true);
    this.addCeilingFixture(-9.2, 1.2, Math.PI / 2, 'koridor_w', true);
    this.addCeilingFixture(9.2, 1.2, Math.PI / 2, 'koridor_e', false);
    this.addCeilingFixture(0, 1.5, 0, 'resepsionis', true);
    this.addCeilingFixture(0, 6.2, 0, 'resepsionis', false);
    this.addCeilingFixture(0, 10.6, 0, 'entrance', true);
    this.addCeilingFixture(-7.6, -11.0, 0, 'dokter', false);
    this.addCeilingFixture(0, -11.0, 0, 'operasi', false);
    this.addCeilingFixture(7.6, -11.0, 0, 'farmasi', false);
    this.addCeilingFixture(-14.2, 9.6, 0, 'admin', false);
    this.addCeilingFixture(14.2, 9.6, 0, 'igd', true);
    this.addCeilingFixture(-15.5, -6.6, 0, 'pasien_1', false);
    this.addCeilingFixture(-15.5, -1.4, 0, 'pasien_2', true);
    this.addCeilingFixture(-15.5, 3.8, 0, 'pasien_3', false);
    this.addCeilingFixture(15.5, -6.6, 0, 'pasien_4', false);
    this.addCeilingFixture(15.5, -1.4, 0, 'pasien_5', false);
    this.addCeilingFixture(15.5, 3.8, 0, 'pasien_6', true);
    this.addCeilingFixture(-16.2, -11.6, 0, 'toilet_w', true);
    this.addCeilingFixture(16.2, -11.6, 0, 'toilet_e', false);
  }

  populatePickups() {
    // 3 Fuses to restore hospital power at IGD breaker box
    this.addPickup('fuse_1', 'fuse', 'Fuse #1 (15A)', -18.2, 0.69, -2.65); // Kamar Pasien 2 bedside table
    this.addPickup('fuse_2', 'fuse', 'Fuse #2 (15A)', 7.9, 0.93, -11.2);   // Ruang Farmasi counter
    this.addPickup('fuse_3', 'fuse', 'Fuse #3 (15A)', -14.2, 0.79, 9.35);  // Ruang Administrasi conference table

    // Admin room brass key inside Ruang Dokter
    this.addPickup('admin_key', 'key', 'Administration Key', -7.85, 0.79, -11.15, { color: 0xeab308 });

    // Master Exit Keycard inside Ruang Operasi (unlocked after restoring power!)
    this.addPickup('exit_keycard', 'keycard', 'Master Exit Keycard', 1.75, 0.89, -11.0);

    // 5 Atmospheric Story Documents
    this.addPickup('doc_1', 'doc', 'Night Shift Memo', 0.4, 1.11, 0.25, {
      docTitle: 'NIGHT SHIFT PROTOCOL — 03:17 AM',
      docBody: 'Power failed across all wards at 03:17. Electronic locks sealed the Operating Room and Pintu Utama. Locate 3 backup fuses (Ward 02, Pharmacy, Administration) and install them in the IGD Breaker Box.',
    });
    this.addPickup('doc_2', 'doc', 'Dr. Hendra Log', -8.0, 0.79, -11.6, {
      docTitle: 'DR. HENDRA — INCIDENT LOG',
      docBody: 'Subject 09 escaped Ward 03 after lights dropped. It hunts by sight and heavy footsteps — crouch behind beds or loop around the central reception island to lose it. I locked the spare fuse inside Administration.',
    });
    this.addPickup('doc_3', 'doc', 'Ward 01 Chart', -18.2, 0.69, -7.85, {
      docTitle: 'PATIENT CHART #104',
      docBody: 'Repeated complaint: "Something tall stands in the north corridor whenever the fluorescent tube clicks off." Security dismissed it as sleep deprivation. Three nurses resigned last night.',
    });
    this.addPickup('doc_4', 'doc', 'Ward 05 Note', 18.2, 0.69, -0.15, {
      docTitle: 'TORN SCRIBBLE',
      docBody: 'Turn your flashlight off if it gets close! It cannot see straight through closed doors — listen for its breathing getting louder, then stay crouched.',
    });
    this.addPickup('doc_5', 'doc', 'IGD Engineer Note', 14.6, 0.86, 11.15, {
      docTitle: 'MAINTENANCE NOTICE',
      docBody: 'Breaker panel on the west wall of IGD controls the Operating Room maglock. Master Exit Keycard is stored on the stainless instrument trolley inside Ruang Operasi.',
    });
  }

  buildNavGraph() {
    // Waypoints strictly placed inside corridors and exact doorway centers (zero wall intersections!)
    const nodes = [
      // Central ring loop
      { id: 'c_n_w', x: -9.2, z: -5.6 },
      { id: 'c_n_ml', x: -4.8, z: -5.6 },
      { id: 'c_n_c', x: 0.0, z: -5.6 },
      { id: 'c_n_mr', x: 4.8, z: -5.6 },
      { id: 'c_n_e', x: 9.2, z: -5.6 },

      { id: 'c_w_1', x: -9.2, z: -1.4 },
      { id: 'c_w_2', x: -9.2, z: 3.8 },
      { id: 'c_w_s', x: -9.2, z: 5.4 },

      { id: 'c_e_1', x: 9.2, z: -1.4 },
      { id: 'c_e_2', x: 9.2, z: 3.8 },
      { id: 'c_e_s', x: 9.2, z: 5.4 },

      // Reception & Waiting Room interior
      { id: 'r_n', x: 0.0, z: -1.8 },
      { id: 'r_w', x: -4.4, z: 1.8 },
      { id: 'r_e', x: 4.4, z: 1.8 },
      { id: 'r_s_w', x: -4.8, z: 5.4 },
      { id: 'r_s_c', x: 0.0, z: 7.1 },
      { id: 'r_s_e', x: 4.8, z: 5.4 },

      // Side room doorways + interior centers
      { id: 'dokter_d', x: -9.5, z: -9.4 },
      { id: 'farmasi_d', x: 9.5, z: -9.4 },
      { id: 'p1_in', x: -14.2, z: -6.6 },
      { id: 'p2_in', x: -14.2, z: -1.4 },
      { id: 'p3_in', x: -14.2, z: 3.8 },
      { id: 'p4_in', x: 14.2, z: -6.6 },
      { id: 'p5_in', x: 14.2, z: -1.4 },
      { id: 'p6_in', x: 14.2, z: 3.8 },
      { id: 'igd_in', x: 10.4, z: 8.6 },
      { id: 'admin_in', x: -10.4, z: 8.6 },
    ];

    const pairs = [
      ['c_n_w', 'c_n_ml'], ['c_n_ml', 'c_n_c'], ['c_n_c', 'c_n_mr'], ['c_n_mr', 'c_n_e'],
      ['c_n_w', 'c_w_1'], ['c_w_1', 'c_w_2'], ['c_w_2', 'c_w_s'],
      ['c_n_e', 'c_e_1'], ['c_e_1', 'c_e_2'], ['c_e_2', 'c_e_s'],
      // Loop through central waiting room
      ['c_n_c', 'r_n'], ['r_n', 'r_w'], ['r_n', 'r_e'],
      ['r_w', 'r_s_w'], ['r_e', 'r_s_e'], ['r_s_w', 'r_s_c'], ['r_s_e', 'r_s_c'],
      ['c_w_s', 'r_s_w'], ['c_e_s', 'r_s_e'],
      // Room spurs
      ['c_n_w', 'dokter_d'], ['c_n_e', 'farmasi_d'],
      ['c_n_w', 'p1_in'], ['c_w_1', 'p2_in'], ['c_w_2', 'p3_in'],
      ['c_n_e', 'p4_in'], ['c_e_1', 'p5_in'], ['c_e_2', 'p6_in'],
      ['c_e_s', 'igd_in'], ['c_w_s', 'admin_in'],
    ];

    this.navNodes = nodes;
    this.navEdges = {};
    nodes.forEach((n) => { this.navEdges[n.id] = []; });
    pairs.forEach(([a, b]) => {
      this.navEdges[a].push(b);
      this.navEdges[b].push(a);
    });
  }

  getClosestNavNode(x, z) {
    let best = this.navNodes[0];
    let bestD = Infinity;
    for (const n of this.navNodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  findPath(ax, az, bx, bz) {
    const start = this.getClosestNavNode(ax, az);
    const goal = this.getClosestNavNode(bx, bz);
    if (start.id === goal.id) return [{ x: bx, z: bz }];

    const queue = [start.id];
    const cameFrom = { [start.id]: null };
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === goal.id) break;
      for (const nxt of this.navEdges[cur] || []) {
        if (!(nxt in cameFrom)) {
          cameFrom[nxt] = cur;
          queue.push(nxt);
        }
      }
    }
    if (!(goal.id in cameFrom)) return [{ x: goal.x, z: goal.z }];

    const path = [];
    let cur = goal.id;
    while (cur && cur !== start.id) {
      const n = this.navNodes.find((it) => it.id === cur);
      if (n) path.unshift({ x: n.x, z: n.z });
      cur = cameFrom[cur];
    }
    return path;
  }
}
