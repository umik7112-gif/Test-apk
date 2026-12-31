// hospitalFurniture.js — Detailed non-blocky procedural AAA hospital furniture & props
import * as THREE from 'three';

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw * 0.9, hh * 0.9);
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

function makeRoundedSlab(w, d, h, r, bevel = 0.015, mat) {
  const shape = roundedRectShape(w, d, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.005, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeTube(points, radius, mat, tubularSegments = 16, radialSegments = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}

function makeCasterWheel(radius, tireMat, steelMat, withBrake = false) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.78, radius * 0.24, 8, 16), tireMat);
  tire.position.y = radius;
  tire.castShadow = true;
  g.add(tire);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, radius * 0.34, 12), steelMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.y = radius;
  g.add(hub);

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.28, radius * 1.15, 8), steelMat);
  fork.position.set(0, radius * 1.55, 0);
  g.add(fork);

  if (withBrake) {
    const pedal = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.032, 4, 6), new THREE.MeshStandardMaterial({ color: 0xaa2b2b, roughness: 0.45 }));
    pedal.rotation.z = Math.PI * 0.36;
    pedal.position.set(radius * 0.7, radius * 1.35, 0);
    g.add(pedal);
  }
  return g;
}

function makePillow(w, h, d, mat) {
  const geo = new THREE.SphereGeometry(0.5, 16, 12);
  geo.scale(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export class FurnitureFactory {
  constructor(texLib) {
    this.m = texLib.materials;
    this.geos = {};
  }

  // ---- PATIENT BED (Tubular frame, caster wheels+brakes, mattress, folded blanket, pillows, side rails) ----
  createPatientBed() {
    const g = new THREE.Group();
    const L = 2.08;
    const W = 0.98;
    const frameY = 0.48;

    // 4 caster wheels with brake pedals
    const wheelOffsets = [
      [-L / 2 + 0.14, -W / 2 + 0.1],
      [L / 2 - 0.14, -W / 2 + 0.1],
      [-L / 2 + 0.14, W / 2 - 0.1],
      [L / 2 - 0.14, W / 2 - 0.1],
    ];
    wheelOffsets.forEach(([x, z], i) => {
      const cw = makeCasterWheel(0.065, this.m.rubber, this.m.steel, i % 2 === 0);
      cw.position.set(x, 0, z);
      g.add(cw);
      // Vertical steel leg post to frame
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, frameY - 0.1, 10), this.m.steel);
      leg.position.set(x, 0.1 + (frameY - 0.1) / 2, z);
      leg.castShadow = true;
      g.add(leg);
    });

    // Under-frame tubular crossbars & mechanical lift cylinder
    [-W / 2 + 0.1, W / 2 - 0.1].forEach((z) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, L - 0.2, 10), this.m.steel);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, frameY, z);
      g.add(rail);
    });
    const liftBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 12), this.m.darkMetal);
    liftBar.position.set(0, 0.29, 0);
    g.add(liftBar);
    const crankArm = makeTube([[0, 0.28, -0.35], [0, 0.28, 0.35]], 0.018, this.m.darkMetal, 6, 8);
    g.add(crankArm);
    // Support deck
    const deck = makeRoundedSlab(L - 0.06, W - 0.06, 0.055, 0.08, 0.012, this.m.darkMetal);
    deck.position.y = frameY + 0.01;
    g.add(deck);

    // Contoured mattress (rounded base + angled upper head section)
    const matBase = makeRoundedSlab(L * 0.62, W - 0.08, 0.16, 0.12, 0.032, this.m.sheet);
    matBase.position.set(L * 0.17, frameY + 0.065, 0);
    g.add(matBase);

    // Adjustable slightly elevated backrest section
    const backGrp = new THREE.Group();
    backGrp.position.set(-L * 0.14, frameY + 0.08, 0);
    backGrp.rotation.z = -0.18;
    const matHead = makeRoundedSlab(L * 0.38, W - 0.08, 0.155, 0.11, 0.03, this.m.sheet);
    matHead.position.set(-L * 0.17, 0, 0);
    backGrp.add(matHead);
    // Pillow resting smoothly on head section
    const pillow = makePillow(0.42, 0.12, 0.68, this.m.sheet);
    pillow.position.set(-L * 0.24, 0.19, 0);
    backGrp.add(pillow);
    g.add(backGrp);

    // Folded blue blanket draped over lower mattress
    const blanket = makeRoundedSlab(L * 0.56, W - 0.02, 0.175, 0.11, 0.038, this.m.blanket);
    blanket.position.set(L * 0.2, frameY + 0.072, 0);
    g.add(blanket);
    // Rolled top fold cuff
    const cuff = makeRoundedSlab(0.18, W, 0.08, 0.06, 0.022, this.m.sheet);
    cuff.position.set(-L * 0.07, frameY + 0.20, 0);
    g.add(cuff);

    // Curved tubular headboard (west/-X side) & footboard (+X side)
    const headTube = makeTube([
      [-L / 2 + 0.06, frameY, -W / 2 + 0.06],
      [-L / 2 + 0.06, 1.08, -W / 2 + 0.06],
      [-L / 2 + 0.06, 1.18, -W / 4],
      [-L / 2 + 0.06, 1.18, W / 4],
      [-L / 2 + 0.06, 1.08, W / 2 - 0.06],
      [-L / 2 + 0.06, frameY, W / 2 - 0.06],
    ], 0.024, this.m.steel, 22, 8);
    g.add(headTube);
    const headPanel = makeRoundedSlab(0.04, W - 0.2, 0.44, 0.07, 0.012, this.m.wood);
    headPanel.rotation.z = Math.PI / 2;
    headPanel.position.set(-L / 2 + 0.29, 0.88, 0);
    // Place headboard cleanly vertical
    g.remove(headPanel);
    const hpGeo = new THREE.ExtrudeGeometry(roundedRectShape(W - 0.18, 0.46, 0.06), {
      depth: 0.032, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2,
    });
    hpGeo.rotateY(Math.PI / 2);
    const hpMesh = new THREE.Mesh(hpGeo, this.m.wood);
    hpMesh.position.set(-L / 2 + 0.044, 0.86, 0);
    hpMesh.castShadow = true;
    g.add(hpMesh);

    const footTube = makeTube([
      [L / 2 - 0.06, frameY, -W / 2 + 0.06],
      [L / 2 - 0.06, 0.86, -W / 2 + 0.06],
      [L / 2 - 0.06, 0.94, 0],
      [L / 2 - 0.06, 0.86, W / 2 - 0.06],
      [L / 2 - 0.06, frameY, W / 2 - 0.06],
    ], 0.022, this.m.steel, 18, 8);
    g.add(footTube);

    // Side safety rails with vertical chrome balusters
    [-W / 2 + 0.02, W / 2 - 0.02].forEach((z) => {
      const topRail = makeTube([
        [-0.58, frameY + 0.08, z],
        [-0.52, frameY + 0.42, z],
        [0.12, frameY + 0.42, z],
        [0.18, frameY + 0.08, z],
      ], 0.014, this.m.steel, 14, 7);
      g.add(topRail);
      for (let bx = -0.44; bx <= 0.06; bx += 0.16) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 6), this.m.steel);
        post.position.set(bx, frameY + 0.25, z);
        g.add(post);
      }
    });

    return g;
  }

  // ---- WHEELCHAIR (Spoked rear wheels, front casters, tubular frame, armrests, footrests) ----
  createWheelchair() {
    const g = new THREE.Group();
    const trackW = 0.56;

    // Large spoked rear wheels
    [-trackW / 2, trackW / 2].forEach((x) => {
      const wGrp = new THREE.Group();
      wGrp.position.set(x, 0.31, -0.14);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.024, 10, 24), this.m.rubber);
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;
      wGrp.add(tire);

      const handRim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.011, 8, 20), this.m.steel);
      handRim.rotation.y = Math.PI / 2;
      handRim.position.x = x > 0 ? 0.03 : -0.03;
      wGrp.add(handRim);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12), this.m.steel);
      hub.rotation.z = Math.PI / 2;
      wGrp.add(hub);

      for (let s = 0; s < 10; s++) {
        const ang = (s / 10) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.56, 4), this.m.steel);
        spoke.rotation.x = ang;
        wGrp.add(spoke);
      }
      g.add(wGrp);

      // Front small caster wheel
      const fc = makeCasterWheel(0.085, this.m.rubber, this.m.steel, false);
      fc.rotation.y = Math.PI / 2;
      fc.position.set(x * 0.84, 0, 0.31);
      g.add(fc);

      // Tubular curved chassis frame
      const frame = makeTube([
        [x * 0.84, 0.16, 0.31],
        [x * 0.84, 0.48, 0.24],
        [x * 0.84, 0.48, -0.18],
        [x * 0.84, 0.96, -0.24],
        [x * 0.84, 0.98, -0.35],
      ], 0.016, this.m.steel, 18, 8);
      g.add(frame);
      // Rubber push handle grip
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), this.m.rubber);
      grip.rotation.x = Math.PI / 2;
      grip.position.set(x * 0.84, 0.98, -0.33);
      g.add(grip);

      // Armrest curve
      const arm = makeTube([
        [x * 0.84, 0.48, 0.22],
        [x * 0.84, 0.69, 0.22],
        [x * 0.84, 0.69, -0.18],
      ], 0.015, this.m.steel, 12, 6);
      g.add(arm);
      const pad = makeRoundedSlab(0.055, 0.28, 0.026, 0.02, 0.008, this.m.rubber);
      pad.position.set(x * 0.84, 0.70, 0.04);
      g.add(pad);

      // Footrest hanger + angled plate
      const footBar = makeTube([
        [x * 0.84, 0.46, 0.25],
        [x * 0.78, 0.14, 0.42],
      ], 0.012, this.m.steel, 6, 6);
      g.add(footBar);
      const plate = makeRoundedSlab(0.16, 0.14, 0.016, 0.02, 0.004, this.m.darkMetal);
      plate.position.set(x * 0.56, 0.12, 0.44);
      g.add(plate);
    });

    // Cross X-braces under seat
    g.add(makeTube([[-0.22, 0.25, 0.04], [0.22, 0.45, 0.04]], 0.011, this.m.steel, 4, 6));
    g.add(makeTube([[0.22, 0.25, 0.04], [-0.22, 0.45, 0.04]], 0.011, this.m.steel, 4, 6));

    // Padded leather/vinyl seat & backrest
    const seat = makeRoundedSlab(0.45, 0.42, 0.045, 0.04, 0.012, this.m.plasticDark);
    seat.position.set(0, 0.49, 0.02);
    g.add(seat);

    const backGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.44, 0.36, 0.04), {
      depth: 0.032, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2,
    });
    const back = new THREE.Mesh(backGeo, this.m.plasticDark);
    back.position.set(0, 0.75, -0.22);
    back.rotation.x = -0.14;
    back.castShadow = true;
    g.add(back);

    return g;
  }

  // ---- ERGONOMIC WAITING ROOM CHAIRS (Connected curved row matching floor plan) ----
  createWaitingRow(count = 4) {
    const g = new THREE.Group();
    const spacing = 0.58;
    const totalW = (count - 1) * spacing;

    // Continuous brushed steel under-beam
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, totalW + 0.32, 10), this.m.darkMetal);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 0.36, 0);
    g.add(beam);

    // Sculpted arched legs at ends (and center if 4+)
    const legPos = count >= 4 ? [-totalW / 2 - 0.04, totalW / 2 + 0.04] : [-totalW / 2, totalW / 2];
    legPos.forEach((lx) => {
      const leg = makeTube([
        [lx, 0.02, -0.24],
        [lx, 0.36, -0.06],
        [lx, 0.36, 0.06],
        [lx, 0.02, 0.24],
      ], 0.022, this.m.steel, 12, 8);
      g.add(leg);
      [-0.24, 0.24].forEach((lz) => {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.025, 10), this.m.rubber);
        cap.position.set(lx, 0.012, lz);
        g.add(cap);
      });
    });

    for (let i = 0; i < count; i++) {
      const cx = -totalW / 2 + i * spacing;
      const chair = new THREE.Group();
      chair.position.set(cx, 0, 0);

      // Curved seat cushion
      const seat = makeRoundedSlab(0.49, 0.46, 0.065, 0.075, 0.018, this.m.chairBlue);
      seat.position.set(0, 0.42, 0.02);
      chair.add(seat);

      // Slightly reclined curved backrest
      const backGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.48, 0.44, 0.08), {
        depth: 0.045, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.016, bevelSegments: 2,
      });
      const back = new THREE.Mesh(backGeo, this.m.chairBlue);
      back.position.set(0, 0.72, -0.22);
      back.rotation.x = -0.16;
      back.castShadow = true;
      back.receiveShadow = true;
      chair.add(back);

      // Steel back spine connecting beam to backrest
      const spine = makeTube([[0, 0.36, -0.02], [0, 0.42, -0.18], [0, 0.68, -0.24]], 0.016, this.m.steel, 10, 6);
      chair.add(spine);

      // Chrome loop armrest on outer ends
      if (i === 0 || i === count - 1) {
        const ax = i === 0 ? -0.27 : 0.27;
        chair.add(makeTube([[ax, 0.38, -0.16], [ax, 0.61, -0.12], [ax, 0.61, 0.16], [ax, 0.43, 0.19]], 0.013, this.m.steel, 12, 6));
      }
      g.add(chair);
    }
    return g;
  }

  // ---- SWIVEL OFFICE CHAIR (5-star caster base, pneumatic cylinder, sculpted seat & curved arms) ----
  createOfficeChair(seatMat = this.m.plasticDark) {
    const g = new THREE.Group();
    // 5-star caster base
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = makeTube([
        [0, 0.12, 0],
        [Math.cos(a) * 0.26, 0.09, Math.sin(a) * 0.26],
      ], 0.016, this.m.steel, 5, 6);
      g.add(arm);
      const cw = makeCasterWheel(0.028, this.m.rubber, this.m.darkMetal);
      cw.position.set(Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27);
      g.add(cw);
    }
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.36, 12), this.m.steel);
    piston.position.y = 0.28;
    g.add(piston);

    const seat = makeRoundedSlab(0.50, 0.48, 0.075, 0.09, 0.022, seatMat);
    seat.position.set(0, 0.46, 0);
    g.add(seat);

    const backGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.46, 0.56, 0.10), {
      depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2,
    });
    const back = new THREE.Mesh(backGeo, seatMat);
    back.position.set(0, 0.80, -0.22);
    back.rotation.x = -0.14;
    back.castShadow = true;
    g.add(back);

    g.add(makeTube([[0, 0.44, -0.04], [0, 0.48, -0.22], [0, 0.72, -0.25]], 0.02, this.m.darkMetal, 10, 6));
    [-0.27, 0.27].forEach((ax) => {
      g.add(makeTube([[ax, 0.47, -0.06], [ax, 0.67, -0.04], [ax, 0.67, 0.16]], 0.015, this.m.darkMetal, 10, 6));
    });
    return g;
  }

  // ---- CURVED U-SHAPED RECEPTION COUNTER (Exact floor plan silhouette!) ----
  createReceptionCounter() {
    const g = new THREE.Group();
    const outerW = 5.4;
    const outerD = 2.0;
    const thick = 0.72;
    const r = 0.52;

    const uShape = new THREE.Shape();
    // Outer contour (opening faces -Z / North so receptionist faces +Z Waiting Room)
    const hw = outerW / 2;
    const hd = outerD / 2;
    uShape.moveTo(-hw, -hd);
    uShape.lineTo(-hw + thick, -hd);
    uShape.lineTo(-hw + thick, hd - thick - 0.15);
    uShape.quadraticCurveTo(-hw + thick, hd - thick, -hw + thick + 0.18, hd - thick);
    uShape.lineTo(hw - thick - 0.18, hd - thick);
    uShape.quadraticCurveTo(hw - thick, hd - thick, hw - thick, hd - thick - 0.15);
    uShape.lineTo(hw - thick, -hd);
    uShape.lineTo(hw, -hd);
    uShape.lineTo(hw, hd - r);
    uShape.quadraticCurveTo(hw, hd, hw - r, hd);
    uShape.lineTo(-hw + r, hd);
    uShape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    uShape.closePath();

    // Base recessed toe-kick
    const baseGeo = new THREE.ExtrudeGeometry(uShape, { depth: 0.10, bevelEnabled: false, curveSegments: 10 });
    baseGeo.rotateX(-Math.PI / 2);
    const base = new THREE.Mesh(baseGeo, this.m.baseboard);
    base.scale.set(0.985, 1, 0.985);
    g.add(base);

    // Main curved oak counter body
    const bodyGeo = new THREE.ExtrudeGeometry(uShape, {
      depth: 0.92, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 12,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, this.m.wood);
    body.position.y = 0.1;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Sleek overhanging countertop
    const topGeo = new THREE.ExtrudeGeometry(uShape, {
      depth: 0.055, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.025, bevelSegments: 2, curveSegments: 12,
    });
    topGeo.rotateX(-Math.PI / 2);
    const top = new THREE.Mesh(topGeo, this.m.darkWood);
    top.position.y = 1.04;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    // Front brass horizontal decorative accent strip
    const brassStrip = new THREE.Mesh(
      new THREE.ExtrudeGeometry(uShape, { depth: 0.035, bevelEnabled: false, curveSegments: 12 }).rotateX(-Math.PI / 2),
      this.m.brass
    );
    brassStrip.position.y = 0.62;
    brassStrip.scale.set(1.006, 1, 1.006);
    g.add(brassStrip);

    // Computers, keyboard, mouse, telephone, desk lamp & documents right on the counter
    const pc1 = this.createDesktopComputer();
    pc1.position.set(1.78, 1.11, -0.15);
    pc1.rotation.y = Math.PI + 0.35;
    g.add(pc1);

    const pc2 = this.createDesktopComputer();
    pc2.position.set(-0.9, 1.11, 0.56);
    pc2.rotation.y = Math.PI - 0.1;
    g.add(pc2);

    const phone = this.createTelephone();
    phone.position.set(0.35, 1.11, 0.55);
    phone.rotation.y = 0.4;
    g.add(phone);

    const lamp = this.createDeskLamp();
    lamp.position.set(-1.95, 1.11, -0.2);
    g.add(lamp);

    const stack = this.createPaperStack(5);
    stack.position.set(-0.1, 1.11, 0.68);
    g.add(stack);

    return g;
  }

  createDesktopComputer() {
    const g = new THREE.Group();
    const base = makeRoundedSlab(0.2, 0.16, 0.018, 0.04, 0.005, this.m.darkMetal);
    g.add(base);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.24, 8), this.m.darkMetal);
    neck.position.set(0, 0.12, -0.04);
    neck.rotation.x = 0.18;
    g.add(neck);
    const frame = makeRoundedSlab(0.50, 0.31, 0.028, 0.025, 0.008, this.m.plasticDark);
    frame.rotation.x = Math.PI / 2;
    frame.position.set(0, 0.30, -0.014);
    g.add(frame);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.26), this.m.screenPC);
    screen.position.set(0, 0.30, 0.018);
    g.add(screen);
    // Low-profile keyboard + ergonomic mouse
    const kb = makeRoundedSlab(0.36, 0.13, 0.016, 0.018, 0.005, this.m.plasticDark);
    kb.position.set(0, 0.0, 0.22);
    g.add(kb);
    const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), this.m.plasticDark);
    mouse.scale.set(0.85, 0.55, 1.35);
    mouse.position.set(0.27, 0.012, 0.22);
    g.add(mouse);
    return g;
  }

  createTelephone() {
    const g = new THREE.Group();
    const body = makeRoundedSlab(0.18, 0.20, 0.055, 0.03, 0.01, this.m.plasticDark);
    g.add(body);
    const handset = makeTube([[-0.06, 0.08, -0.06], [-0.06, 0.095, 0], [-0.06, 0.08, 0.06]], 0.018, this.m.rubber, 10, 8);
    g.add(handset);
    // Coiled cord
    const cordPts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      cordPts.push([-0.08 + Math.sin(t * Math.PI * 6) * 0.016, 0.04 + t * 0.04, 0.09 - t * 0.14]);
    }
    g.add(makeTube(cordPts, 0.005, this.m.rubber, 20, 5));
    return g;
  }

  createDeskLamp() {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.09, 0),
      new THREE.Vector2(0.085, 0.02),
      new THREE.Vector2(0.025, 0.04),
      new THREE.Vector2(0, 0.04),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 16), this.m.brass);
    g.add(base);
    g.add(makeTube([[0, 0.03, 0], [-0.04, 0.28, 0], [0.09, 0.42, 0]], 0.01, this.m.brass, 12, 6));
    const shadePts = [
      new THREE.Vector2(0.015, 0.08),
      new THREE.Vector2(0.05, 0.06),
      new THREE.Vector2(0.095, 0),
      new THREE.Vector2(0.088, 0),
    ];
    const shade = new THREE.Mesh(new THREE.LatheGeometry(shadePts, 16), this.m.darkMetal);
    shade.position.set(0.11, 0.35, 0);
    shade.rotation.z = -0.35;
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffc86b, emissiveIntensity: 1.4 }));
    bulb.position.set(0.105, 0.36, 0);
    g.add(bulb);
    return g;
  }

  createPaperStack(count = 4) {
    const g = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const sheet = makeRoundedSlab(0.22, 0.29, 0.006, 0.005, 0.001, this.m.plasticWhite);
      sheet.position.y = i * 0.007;
      sheet.rotation.y = (i - 2) * 0.06;
      g.add(sheet);
    }
    return g;
  }

  // ---- WOODEN TABLE / DOCTOR DESK / CONFERENCE DESK ----
  createDesk(w = 1.8, d = 0.9, h = 0.76, matTop = this.m.wood) {
    const g = new THREE.Group();
    const top = makeRoundedSlab(w, d, 0.055, 0.06, 0.012, matTop);
    top.position.y = h - 0.055;
    g.add(top);

    // 4 tapered chrome/dark metal legs with rounded foot glides
    const lx = w / 2 - 0.12;
    const lz = d / 2 - 0.1;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, h - 0.055, 10), this.m.darkMetal);
      leg.position.set(x, (h - 0.055) / 2, z);
      leg.castShadow = true;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.02, 10), this.m.rubber);
      foot.position.set(x, 0.01, z);
      g.add(foot);
    });
    // Cross modesty apron bar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, w - 0.28, 8), this.m.darkMetal);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, h * 0.48, -lz + 0.08);
    g.add(bar);
    // Side drawer pedestal with curved brass handles
    const ped = makeRoundedSlab(0.42, d - 0.16, h - 0.16, 0.03, 0.01, this.m.darkWood);
    ped.position.set(w / 2 - 0.34, 0.12, 0);
    g.add(ped);
    [0.30, 0.50].forEach((hy) => {
      const handle = makeTube([[-0.06, hy, d / 2 - 0.06], [0, hy, d / 2 - 0.03], [0.06, hy, d / 2 - 0.06]], 0.008, this.m.brass, 8, 6);
      handle.position.x = w / 2 - 0.34;
      g.add(handle);
    });
    return g;
  }

  // ---- SURGICAL OPERATING TABLE (Hydraulic pedestal, articulated cushions, side rails) ----
  createOperatingTable() {
    const g = new THREE.Group();
    const basePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.40, 0.055),
      new THREE.Vector2(0.16, 0.12),
      new THREE.Vector2(0.12, 0.72),
      new THREE.Vector2(0, 0.72),
    ];
    const pedestal = new THREE.Mesh(new THREE.LatheGeometry(basePts, 20), this.m.steel);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    g.add(pedestal);

    // Three articulated cushioned segments
    const mid = makeRoundedSlab(0.85, 0.62, 0.09, 0.08, 0.022, this.m.doorSurgical);
    mid.position.set(0, 0.76, 0);
    g.add(mid);
    const head = makeRoundedSlab(0.56, 0.58, 0.085, 0.08, 0.02, this.m.doorSurgical);
    head.position.set(-0.74, 0.80, 0);
    head.rotation.z = -0.14;
    g.add(head);
    const legs = makeRoundedSlab(0.68, 0.58, 0.085, 0.08, 0.02, this.m.doorSurgical);
    legs.position.set(0.76, 0.73, 0);
    legs.rotation.z = 0.08;
    g.add(legs);

    // Side steel accessory rails
    [-0.34, 0.34].forEach((z) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.9, 8), this.m.steel);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 0.75, z);
      g.add(rail);
    });
    // Armrest board extended
    const arm = makeRoundedSlab(0.42, 0.16, 0.04, 0.03, 0.01, this.m.doorSurgical);
    arm.position.set(-0.25, 0.74, 0.52);
    g.add(arm);
    return g;
  }

  // ---- OVERHEAD ARTICULATED SURGICAL LAMP ----
  createSurgicalLamp(ceilingY = 3.4) {
    const g = new THREE.Group();
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.08, 16), this.m.steel);
    mount.position.y = ceilingY - 0.04;
    g.add(mount);

    const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 12), this.m.steel);
    drop.position.y = ceilingY - 0.4;
    g.add(drop);

    const arm = makeTube([[0, ceilingY - 0.72, 0], [0.42, ceilingY - 0.92, 0.15], [0.18, ceilingY - 1.25, 0]], 0.028, this.m.steel, 14, 8);
    g.add(arm);

    const domePts = [
      new THREE.Vector2(0, 0.18),
      new THREE.Vector2(0.14, 0.17),
      new THREE.Vector2(0.32, 0.11),
      new THREE.Vector2(0.42, 0.01),
      new THREE.Vector2(0.40, 0),
    ];
    const head = new THREE.Group();
    head.position.set(0.12, ceilingY - 1.32, 0);
    head.rotation.z = -0.14;
    const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 24), this.m.plasticWhite);
    head.add(dome);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), new THREE.MeshStandardMaterial({
      color: 0xeaf8ff, emissive: 0xcff4ff, emissiveIntensity: 1.5, roughness: 0.15,
    }));
    lens.rotation.x = Math.PI / 2;
    lens.position.y = 0.004;
    head.add(lens);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.16, 10), this.m.steel);
    handle.position.y = -0.07;
    head.add(handle);
    g.add(head);
    return g;
  }

  // ---- MEDICAL MONITOR ON ROLLING STAND ----
  createMedicalMonitor() {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(makeTube([[0, 0.14, 0], [Math.cos(a) * 0.25, 0.1, Math.sin(a) * 0.25]], 0.016, this.m.steel, 5, 6));
      const cw = makeCasterWheel(0.032, this.m.rubber, this.m.steel);
      cw.position.set(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
      g.add(cw);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.15, 10), this.m.steel);
    pole.position.y = 0.68;
    pole.castShadow = true;
    g.add(pole);

    const tray = makeRoundedSlab(0.38, 0.28, 0.03, 0.04, 0.008, this.m.plasticWhite);
    tray.position.y = 0.92;
    g.add(tray);

    const body = makeRoundedSlab(0.46, 0.34, 0.12, 0.04, 0.016, this.m.plasticWhite);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 1.32, -0.05);
    g.add(body);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.23), this.m.screenECG);
    screen.position.set(0, 1.35, 0.075);
    g.add(screen);

    // Sensor lead cables hanging gracefully
    const cable = makeTube([
      [0.2, 1.25, 0.02],
      [0.29, 0.98, 0.06],
      [0.24, 0.72, 0.04],
      [0.14, 0.92, 0.09],
    ], 0.007, this.m.rubber, 16, 6);
    g.add(cable);

    // Control buttons strip
    for (let i = -2; i <= 2; i++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8), i === 0 ? this.m.bloodAccent : this.m.darkMetal);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(i * 0.055, 1.19, 0.076);
      g.add(btn);
    }
    return g;
  }

  // ---- IV STAND (5-leg wheel base, telescoping pole, curved hooks, fluid bag & tubing) ----
  createIVStand() {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(makeTube([[0, 0.12, 0], [Math.cos(a) * 0.28, 0.075, Math.sin(a) * 0.28]], 0.014, this.m.steel, 5, 6));
      const cw = makeCasterWheel(0.026, this.m.rubber, this.m.steel);
      cw.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
      g.add(cw);
    }
    const lowerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.15, 10), this.m.steel);
    lowerPole.position.y = 0.68;
    lowerPole.castShadow = true;
    g.add(lowerPole);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 10), this.m.darkMetal);
    collar.position.y = 1.26;
    g.add(collar);
    const upperPole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.78, 8), this.m.steel);
    upperPole.position.y = 1.65;
    g.add(upperPole);

    // Twin curved J-hooks
    [-1, 1].forEach((s) => {
      g.add(makeTube([[0, 2.02, 0], [s * 0.14, 2.04, 0], [s * 0.16, 1.98, 0], [s * 0.12, 1.95, 0]], 0.006, this.m.steel, 12, 6));
    });
    // Translucent hanging saline bag
    const bagGeo = new THREE.SphereGeometry(0.075, 14, 12);
    bagGeo.scale(0.9, 1.6, 0.45);
    const bag = new THREE.Mesh(bagGeo, new THREE.MeshPhysicalMaterial({ color: 0xbde6f5, transparent: true, opacity: 0.72, roughness: 0.15 }));
    bag.position.set(0.14, 1.82, 0);
    g.add(bag);
    // Looping drip tubing
    g.add(makeTube([[0.14, 1.70, 0], [0.14, 1.48, 0.04], [0.06, 1.25, 0.08], [0.02, 1.12, 0.02]], 0.004, this.m.glass, 14, 5));
    return g;
  }

  // ---- EMERGENCY STRETCHER / GURNEY ----
  createStretcher() {
    const g = new THREE.Group();
    const L = 1.92;
    const W = 0.72;
    [[-L / 2 + 0.22, -W / 2 + 0.1], [L / 2 - 0.22, -W / 2 + 0.1], [-L / 2 + 0.22, W / 2 - 0.1], [L / 2 - 0.22, W / 2 - 0.1]].forEach(([x, z]) => {
      const cw = makeCasterWheel(0.075, this.m.rubber, this.m.steel, true);
      cw.position.set(x, 0, z);
      g.add(cw);
    });
    const base = makeRoundedSlab(L - 0.34, W - 0.12, 0.06, 0.06, 0.015, this.m.darkMetal);
    base.position.y = 0.17;
    g.add(base);
    // X-lift frame
    g.add(makeTube([[-0.52, 0.22, -0.22], [0.52, 0.68, -0.22]], 0.022, this.m.steel, 4, 8));
    g.add(makeTube([[0.52, 0.22, -0.22], [-0.52, 0.68, -0.22]], 0.022, this.m.steel, 4, 8));
    g.add(makeTube([[-0.52, 0.22, 0.22], [0.52, 0.68, 0.22]], 0.022, this.m.steel, 4, 8));
    g.add(makeTube([[0.52, 0.22, 0.22], [-0.52, 0.68, 0.22]], 0.022, this.m.steel, 4, 8));

    const deck = makeRoundedSlab(L, W, 0.06, 0.09, 0.015, this.m.steel);
    deck.position.y = 0.69;
    g.add(deck);
    const pad = makeRoundedSlab(L - 0.06, W - 0.04, 0.10, 0.09, 0.026, this.m.chairBlue);
    pad.position.y = 0.745;
    g.add(pad);
    // Side tubular rails
    [-W / 2 - 0.01, W / 2 + 0.01].forEach((z) => {
      g.add(makeTube([[-0.65, 0.75, z], [-0.6, 0.99, z], [0.55, 0.99, z], [0.6, 0.75, z]], 0.014, this.m.steel, 14, 6));
    });
    return g;
  }

  // ---- OXYGEN TANK ON TROLLEY ----
  createOxygenTank() {
    const g = new THREE.Group();
    const tankPts = [
      new THREE.Vector2(0, 0.08),
      new THREE.Vector2(0.115, 0.08),
      new THREE.Vector2(0.115, 1.05),
      new THREE.Vector2(0.10, 1.18),
      new THREE.Vector2(0.05, 1.26),
      new THREE.Vector2(0.028, 1.32),
      new THREE.Vector2(0, 1.32),
    ];
    const tank = new THREE.Mesh(new THREE.LatheGeometry(tankPts, 18), this.m.oxygenGreen);
    tank.castShadow = true;
    g.add(tank);

    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.1, 10), this.m.brass);
    valve.position.y = 1.36;
    g.add(valve);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 12), this.m.ceramic);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0.06, 1.37, 0.02);
    g.add(gauge);

    // Wheeled cradle
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 14), this.m.darkMetal);
    plate.position.y = 0.07;
    g.add(plate);
    [-0.14, 0.14].forEach((x) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14), this.m.rubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.075, -0.06);
      g.add(wheel);
    });
    g.add(makeTube([[-0.12, 0.08, -0.10], [-0.12, 1.15, -0.16], [0, 1.2, -0.18], [0.12, 1.15, -0.16], [0.12, 0.08, -0.10]], 0.012, this.m.steel, 16, 6));
    return g;
  }

  // ---- MEDICAL / PHARMACY CABINET WITH GLASS DOORS, HANDLES & BOTTLES ----
  createMedicalCabinet(w = 1.2, h = 2.0, d = 0.46) {
    const g = new THREE.Group();
    const base = makeRoundedSlab(w, d, 0.08, 0.03, 0.008, this.m.darkMetal);
    g.add(base);
    // Side walls & back (open cavity so shelves + bottles show clearly!)
    const shellT = 0.035;
    [-w / 2 + shellT / 2, w / 2 - shellT / 2].forEach((x) => {
      const side = makeRoundedSlab(shellT, d, h - 0.08, 0.01, 0.006, this.m.plasticWhite);
      side.position.set(x, 0.08, 0);
      g.add(side);
    });
    const back = makeRoundedSlab(w, shellT, h - 0.08, 0.01, 0.006, this.m.plasticWhite);
    back.position.set(0, 0.08, -d / 2 + shellT / 2);
    g.add(back);
    const roof = makeRoundedSlab(w, d, 0.045, 0.025, 0.01, this.m.plasticWhite);
    roof.position.set(0, h - 0.045, 0);
    g.add(roof);

    // 4 internal shelves + colorful lathed medicine bottles
    const bottleMats = [
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25 }),
      this.m.plasticWhite,
    ];
    for (let s = 0; s < 4; s++) {
      const sy = 0.42 + s * 0.39;
      const shelf = makeRoundedSlab(w - 0.08, d - 0.08, 0.025, 0.01, 0.004, this.m.steel);
      shelf.position.set(0, sy, 0);
      g.add(shelf);
      for (let b = 0; b < Math.floor(w * 4.5); b++) {
        const bx = -w / 2 + 0.14 + b * ((w - 0.28) / Math.max(1, Math.floor(w * 4.5) - 1));
        const bm = bottleMats[(s * 3 + b) % bottleMats.length];
        const bottlePts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.036, 0),
          new THREE.Vector2(0.036, 0.12),
          new THREE.Vector2(0.016, 0.16),
          new THREE.Vector2(0.02, 0.185),
          new THREE.Vector2(0, 0.185),
        ];
        const bt = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 10), bm);
        bt.position.set(bx, sy + 0.025, (b % 2 === 0 ? -0.05 : 0.05));
        g.add(bt);
      }
    }

    // Twin glass door panels with slender frames & chrome curved D-handles
    [-w / 4, w / 4].forEach((dx, i) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w / 2 - 0.08, h - 0.2), this.m.glass);
      pane.position.set(dx, h / 2 + 0.04, d / 2 - 0.012);
      g.add(pane);
      const hx = i === 0 ? -0.06 : 0.06;
      g.add(makeTube([[hx, 1.0, d / 2 - 0.01], [hx, 1.02, d / 2 + 0.04], [hx, 1.18, d / 2 + 0.04], [hx, 1.2, d / 2 - 0.01]], 0.008, this.m.steel, 10, 6));
    });
    return g;
  }

  // ---- PORCELAIN TOILET (Lathed contoured bowl, pedestal, tank, oval seat, flush lever) ----
  createToilet() {
    const g = new THREE.Group();
    const bowlPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.12, 0.18),
      new THREE.Vector2(0.19, 0.34),
      new THREE.Vector2(0.21, 0.42),
      new THREE.Vector2(0.15, 0.42),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0, 0.26),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 20), this.m.ceramic);
    bowl.scale.set(0.92, 1, 1.22);
    bowl.position.set(0, 0, 0.12);
    bowl.castShadow = true;
    bowl.receiveShadow = true;
    g.add(bowl);

    // Oval seat rim
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.025, 10, 22), this.m.ceramic);
    seat.rotation.x = Math.PI / 2;
    seat.scale.set(0.95, 1.24, 0.72);
    seat.position.set(0, 0.435, 0.12);
    g.add(seat);

    // Tank with beveled lid
    const tank = makeRoundedSlab(0.42, 0.22, 0.44, 0.05, 0.016, this.m.ceramic);
    tank.position.set(0, 0.40, -0.22);
    g.add(tank);
    const lid = makeRoundedSlab(0.45, 0.25, 0.05, 0.05, 0.014, this.m.ceramic);
    lid.position.set(0, 0.84, -0.22);
    g.add(lid);
    // Chrome flush handle
    g.add(makeTube([[0.18, 0.77, -0.11], [0.22, 0.77, -0.08]], 0.008, this.m.steel, 4, 6));
    return g;
  }

  // ---- HOSPITAL SINK + FAUCET + P-TRAP + MIRROR + SOAP DISPENSER ----
  createSinkAssembly() {
    const g = new THREE.Group();
    const basinPts = [
      new THREE.Vector2(0, 0.06),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.24, 0.18),
      new THREE.Vector2(0.26, 0.23),
      new THREE.Vector2(0.22, 0.23),
      new THREE.Vector2(0.18, 0.14),
      new THREE.Vector2(0, 0.12),
    ];
    const basin = new THREE.Mesh(new THREE.LatheGeometry(basinPts, 20), this.m.ceramic);
    basin.scale.set(1.18, 1, 0.88);
    basin.position.set(0, 0.68, 0.06);
    basin.castShadow = true;
    g.add(basin);

    // Chrome curved P-trap pipe under sink
    g.add(makeTube([[0, 0.74, 0.06], [0, 0.56, 0.06], [0, 0.52, -0.06], [0, 0.58, -0.14], [0, 0.58, -0.24]], 0.02, this.m.steel, 14, 8));
    // Gooseneck faucet
    g.add(makeTube([[0, 0.91, -0.12], [0, 1.09, -0.10], [0, 1.13, 0.02], [0, 1.06, 0.07]], 0.011, this.m.steel, 14, 6));
    // Wall mirror framed in steel
    const mFrame = makeRoundedSlab(0.68, 0.04, 0.86, 0.04, 0.01, this.m.steel);
    mFrame.position.set(0, 1.24, -0.21);
    g.add(mFrame);
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.78), this.m.mirror);
    mirror.position.set(0, 1.67, -0.186);
    g.add(mirror);
    // Soap dispenser
    const soap = makeRoundedSlab(0.11, 0.09, 0.20, 0.02, 0.01, this.m.plasticWhite);
    soap.position.set(0.42, 1.08, -0.18);
    g.add(soap);
    return g;
  }

  // ---- WATER DISPENSER ----
  createWaterDispenser() {
    const g = new THREE.Group();
    const body = makeRoundedSlab(0.36, 0.34, 0.98, 0.05, 0.018, this.m.plasticWhite);
    g.add(body);
    const recess = makeRoundedSlab(0.24, 0.14, 0.24, 0.02, 0.008, this.m.darkMetal);
    recess.position.set(0, 0.56, 0.12);
    g.add(recess);
    // Blue 5-gallon bottle
    const jugPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.05, 0),
      new THREE.Vector2(0.14, 0.12),
      new THREE.Vector2(0.14, 0.38),
      new THREE.Vector2(0.11, 0.44),
      new THREE.Vector2(0, 0.44),
    ];
    const jug = new THREE.Mesh(
      new THREE.LatheGeometry(jugPts, 18),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.62, roughness: 0.12 })
    );
    jug.position.y = 0.98;
    g.add(jug);
    return g;
  }

  // ---- LUSH POTTED HOSPITAL PLANT (Lathed pot + curved organic arched leaves) ----
  createPottedPlant(scale = 1.0) {
    const g = new THREE.Group();
    const potPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.16, 0),
      new THREE.Vector2(0.24, 0.36),
      new THREE.Vector2(0.27, 0.40),
      new THREE.Vector2(0.27, 0.45),
      new THREE.Vector2(0.21, 0.45),
      new THREE.Vector2(0.20, 0.36),
      new THREE.Vector2(0, 0.36),
    ];
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 16), this.m.plantPot);
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);
    const soil = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8), this.m.soil);
    soil.scale.y = 0.25;
    soil.position.y = 0.38;
    g.add(soil);

    // Leaf shape
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.08, 0.14, 0.04, 0.32);
    leafShape.quadraticCurveTo(0, 0.42, 0, 0.46);
    leafShape.quadraticCurveTo(-0.04, 0.32, -0.08, 0.14);
    leafShape.quadraticCurveTo(0, 0, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
    // Curve leaf backward organically
    const pos = leafGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ly = pos.getY(i);
      pos.setZ(i, Math.pow(ly, 1.8) * 0.42);
    }
    leafGeo.computeVertexNormals();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.18;
      const tier = i % 3;
      const stem = makeTube([[0, 0.38, 0], [Math.cos(a) * (0.08 + tier * 0.05), 0.62 + tier * 0.14, Math.sin(a) * (0.08 + tier * 0.05)]], 0.008, this.m.foliage, 6, 5);
      g.add(stem);
      const leaf = new THREE.Mesh(leafGeo, this.m.foliage);
      leaf.position.set(Math.cos(a) * (0.08 + tier * 0.05), 0.62 + tier * 0.14, Math.sin(a) * (0.08 + tier * 0.05));
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      leaf.rotation.x = 0.55 + tier * 0.25;
      const ls = 0.72 + (tier * 0.16);
      leaf.scale.set(ls, ls, ls);
      leaf.castShadow = true;
      g.add(leaf);
    }
    g.scale.setScalar(scale);
    return g;
  }

  // ---- ELECTRICAL BREAKER BOX (Interactive objective prop!) ----
  createBreakerBox() {
    const g = new THREE.Group();
    const box = makeRoundedSlab(0.76, 0.22, 0.94, 0.04, 0.014, this.m.darkMetal);
    g.add(box);
    const door = makeRoundedSlab(0.68, 0.03, 0.86, 0.03, 0.008, new THREE.MeshStandardMaterial({ color: 0x3b444b, metalness: 0.65, roughness: 0.42 }));
    door.position.set(0, 0.04, 0.11);
    g.add(door);

    // Three fuse slots with glowing LED indicators (red = missing, green = restored)
    const fuseLights = [];
    for (let i = -1; i <= 1; i++) {
      const slot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10), this.m.rubber);
      slot.rotation.x = Math.PI / 2;
      slot.position.set(i * 0.16, 0.58, 0.13);
      g.add(slot);
      const ledMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), ledMat);
      led.position.set(i * 0.16, 0.72, 0.13);
      g.add(led);
      fuseLights.push(ledMat);
    }

    // Power throw lever
    const leverGrp = new THREE.Group();
    leverGrp.position.set(0.39, 0.46, 0.02);
    const arm = makeTube([[0, 0, 0], [0.09, 0, 0], [0.09, -0.18, 0]], 0.014, this.m.steel, 8, 6);
    leverGrp.add(arm);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.09, 10), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }));
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0.13, -0.18, 0);
    leverGrp.add(grip);
    g.add(leverGrp);

    g.userData.fuseLights = fuseLights;
    g.userData.lever = leverGrp;
    return g;
  }

  // ---- COLLECTIBLE PROPS ----
  createKeyPickup(colorHex = 0xd9b355) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.9, roughness: 0.25, emissive: colorHex, emissiveIntensity: 0.35 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 18), mat);
    ring.position.y = 0.08;
    g.add(ring);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8), mat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.11, 0.08, 0);
    g.add(shaft);
    [0.14, 0.175].forEach((tx, idx) => {
      const tooth = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, idx === 0 ? 0.045 : 0.032, 6), mat);
      tooth.position.set(tx, 0.055, 0);
      g.add(tooth);
    });
    return g;
  }

  createFusePickup() {
    const g = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.18, 12), new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.35, transparent: true, opacity: 0.85, roughness: 0.15,
    }));
    glass.rotation.z = Math.PI / 2;
    glass.position.y = 0.04;
    g.add(glass);
    [-0.095, 0.095].forEach((cx) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 12), this.m.brass);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(cx, 0.04, 0);
      g.add(cap);
    });
    return g;
  }

  createKeycardPickup() {
    const g = new THREE.Group();
    const card = makeRoundedSlab(0.16, 0.10, 0.012, 0.014, 0.003, new THREE.MeshStandardMaterial({
      color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.4,
    }));
    card.position.y = 0.01;
    g.add(card);
    return g;
  }

  createDocumentPickup() {
    const g = new THREE.Group();
    const folder = makeRoundedSlab(0.28, 0.34, 0.014, 0.01, 0.003, new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.88 }));
    folder.position.y = 0.006;
    g.add(folder);
    const page = makeRoundedSlab(0.24, 0.29, 0.008, 0.006, 0.002, new THREE.MeshStandardMaterial({
      color: 0xf0ebe0, emissive: 0xe2e8f0, emissiveIntensity: 0.12, roughness: 0.9,
    }));
    page.position.set(0.01, 0.02, 0);
    page.rotation.y = 0.08;
    g.add(page);
    return g;
  }

  createWallClock() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 10, 28), this.m.darkMetal);
    g.add(rim);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.23, 28), this.m.clockFace);
    face.position.z = 0.01;
    g.add(face);
    return g;
  }

  createInfoBoard() {
    const g = new THREE.Group();
    const frame = makeRoundedSlab(1.55, 0.06, 0.98, 0.03, 0.01, this.m.wood);
    g.add(frame);
    const cork = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.86), this.m.infoBoard);
    cork.position.set(0, 0.49, 0.032);
    g.add(cork);
    return g;
  }

  createFloorDrain() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 16), this.m.steel);
    ring.position.y = 0.006;
    g.add(ring);
    const grate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 16), this.m.darkMetal);
    grate.position.y = 0.007;
    g.add(grate);
    return g;
  }
}
