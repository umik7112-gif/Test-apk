// enemyModel.js — Anatomically sculpted non-blocky supernatural humanoid ("Subject 09") with skeletal hierarchy & AnimationMixer
import * as THREE from 'three';

function makeLimbSegment(rTop, rBot, len, mat) {
  const geo = new THREE.CapsuleGeometry((rTop + rBot) * 0.5, Math.max(0.05, len - (rTop + rBot)), 6, 12);
  // Subtle anatomical taper from top to bottom
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y + len / 2) / len, 0, 1);
    const scale = THREE.MathUtils.lerp(rBot / ((rTop + rBot) * 0.5), rTop / ((rTop + rBot) * 0.5), t);
    pos.setX(i, pos.getX(i) * scale);
    pos.setZ(i, pos.getZ(i) * scale * 0.92);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeSculptedHand(mat, side = 1) {
  const g = new THREE.Group();
  const palmGeo = new THREE.SphereGeometry(0.048, 10, 8);
  palmGeo.scale(0.85, 1.35, 0.42);
  const palm = new THREE.Mesh(palmGeo, mat);
  palm.position.y = -0.04;
  palm.castShadow = true;
  g.add(palm);

  // 5 elongated curved skeletal fingers
  const fingerLens = [0.065, 0.115, 0.132, 0.12, 0.095];
  const fingerX = [-0.036 * side, -0.024, -0.004, 0.016, 0.034];
  fingerLens.forEach((fl, i) => {
    const f = new THREE.Group();
    f.position.set(fingerX[i], i === 0 ? -0.04 : -0.09, i === 0 ? 0.01 : 0);
    f.rotation.z = i === 0 ? -0.55 * side : (i - 2) * 0.06;
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -fl * 0.5, 0.015),
      new THREE.Vector3(0, -fl, 0.036),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const fGeo = new THREE.TubeGeometry(curve, 6, i === 0 ? 0.010 : 0.008, 6, false);
    const fm = new THREE.Mesh(fGeo, mat);
    fm.castShadow = true;
    f.add(fm);
    g.add(f);
  });
  return g;
}

export function createEnemyModel() {
  const root = new THREE.Group();
  root.name = 'enemy_root';

  // Realistic organic PBR materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x9aa09a,
    roughness: 0.72,
    metalness: 0.04,
  });
  const skinDarkMat = new THREE.MeshStandardMaterial({
    color: 0x454946,
    roughness: 0.85,
  });
  const gownMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d4d,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const stainMat = new THREE.MeshStandardMaterial({
    color: 0x3d1316,
    roughness: 0.52,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd3a1,
    emissive: 0xff6b35,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  // Hierarchical articulated rig
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.y = 1.06;
  root.add(hips);

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), gownMat);
  pelvis.scale.set(1.08, 0.78, 0.76);
  hips.add(pelvis);

  // Tattered knee-length hospital gown skirt attached to hips
  const skirtPts = [
    new THREE.Vector2(0.15, 0.06),
    new THREE.Vector2(0.19, -0.18),
    new THREE.Vector2(0.24, -0.45),
    new THREE.Vector2(0.27, -0.68),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPts, 20);
  // Subtle jagged tattered hem displacement
  const sPos = skirtGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const sy = sPos.getY(i);
    if (sy < -0.55) {
      const ang = Math.atan2(sPos.getZ(i), sPos.getX(i));
      sPos.setY(i, sy - Math.sin(ang * 7) * 0.045 - Math.cos(ang * 4) * 0.03);
    }
  }
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, gownMat);
  skirt.castShadow = true;
  hips.add(skirt);

  // Lower crimson stain band along hem
  const stain = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.27, 0.22, 16, 1, true), stainMat);
  stain.position.y = -0.56;
  hips.add(stain);

  // Spine & gaunt sculpted torso
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.y = 0.08;
  hips.add(spine);

  const torsoPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.135, 0.04),
    new THREE.Vector2(0.125, 0.22),
    new THREE.Vector2(0.175, 0.44),
    new THREE.Vector2(0.205, 0.56),
    new THREE.Vector2(0.145, 0.65),
    new THREE.Vector2(0.0, 0.66),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), gownMat);
  torso.scale.set(1.06, 1.0, 0.72);
  torso.castShadow = true;
  spine.add(torso);

  // Subtle shoulder collar / drape
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.025, 8, 18), skinDarkMat);
  collar.rotation.x = Math.PI / 2 + 0.14;
  collar.position.set(0, 0.63, 0.02);
  spine.add(collar);

  // Chest stain
  const chestStain = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), stainMat);
  chestStain.scale.set(1.1, 1.35, 0.28);
  chestStain.position.set(0.03, 0.42, 0.125);
  spine.add(chestStain);

  // Neck & Sculpted Uncanny Head
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.64, 0.03);
  spine.add(neck);

  const neckMesh = makeLimbSegment(0.052, 0.068, 0.18, skinMat);
  neckMesh.position.set(0, 0.07, 0.01);
  neckMesh.rotation.x = 0.22;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.18, 0.045);
  neck.add(head);

  // Anatomically deformed cranium + narrow jawline
  const skullGeo = new THREE.SphereGeometry(0.125, 18, 14);
  const hPos = skullGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    let nx = x * 0.86;
    let ny = y * 1.18;
    let nz = z * 0.96;
    if (y < -0.02 && z > 0) {
      // Narrow chin / elongated eerie jaw
      nx *= 0.72;
      ny -= 0.04;
      nz += 0.025;
    }
    if (Math.abs(x) > 0.02 && Math.abs(x) < 0.07 && y > 0.0 && y < 0.06 && z > 0.06) {
      // Recessed dark eye sockets
      nz -= 0.028;
    }
    hPos.setXYZ(i, nx, ny, nz);
  }
  skullGeo.computeVertexNormals();
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Sunken dark orbital cavities + faintly glowing eerie pupils
  [-0.042, 0.042].forEach((ex) => {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skinDarkMat);
    socket.scale.set(1.0, 0.82, 0.55);
    socket.position.set(ex, 0.032, 0.098);
    head.add(socket);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
    pupil.position.set(ex, 0.032, 0.11);
    head.add(pupil);
  });

  // Subtle dark mouth slit
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), new THREE.MeshStandardMaterial({ color: 0x160b0b, roughness: 0.95 }));
  mouth.scale.set(1.05, 0.52, 0.45);
  mouth.position.set(0, -0.068, 0.095);
  head.add(mouth);

  // Wispy dark hair strands over crown
  for (let i = 0; i < 9; i++) {
    const ang = -0.9 + (i / 8) * 1.8;
    const strandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(ang) * 0.04, 0.135, Math.cos(ang) * 0.01 - 0.02),
      new THREE.Vector3(Math.sin(ang) * 0.105, 0.08, -0.08),
      new THREE.Vector3(Math.sin(ang) * 0.115, -0.08, -0.105),
    ]);
    const strand = new THREE.Mesh(new THREE.TubeGeometry(strandCurve, 6, 0.011, 5, false), new THREE.MeshStandardMaterial({ color: 0x181715, roughness: 0.95 }));
    head.add(strand);
  }

  // Elongated eerie Arms + Hands
  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'arm_l' : 'arm_r';
    shoulder.position.set(side * 0.23, 0.56, 0.01);
    spine.add(shoulder);

    const upper = makeLimbSegment(0.056, 0.042, 0.42, gownMat);
    upper.position.y = -0.2;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.name = side < 0 ? 'elbow_l' : 'elbow_r';
    elbow.position.y = -0.4;
    shoulder.add(elbow);

    const forearm = makeLimbSegment(0.04, 0.028, 0.42, skinMat);
    forearm.position.y = -0.2;
    elbow.add(forearm);

    const hand = makeSculptedHand(skinMat, side);
    hand.position.y = -0.39;
    elbow.add(hand);
    return { shoulder, elbow };
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Articulated Legs & Feet (grounded cleanly at y = 0!)
  const buildLeg = (side) => {
    const hipJ = new THREE.Group();
    hipJ.name = side < 0 ? 'leg_l' : 'leg_r';
    hipJ.position.set(side * 0.105, -0.04, 0);
    hips.add(hipJ);

    const thigh = makeLimbSegment(0.078, 0.058, 0.52, skinDarkMat);
    thigh.position.y = -0.25;
    hipJ.add(thigh);

    const knee = new THREE.Group();
    knee.name = side < 0 ? 'knee_l' : 'knee_r';
    knee.position.y = -0.5;
    hipJ.add(knee);

    const calf = makeLimbSegment(0.056, 0.036, 0.50, skinMat);
    calf.position.y = -0.24;
    knee.add(calf);

    const footGeo = new THREE.SphereGeometry(0.058, 10, 8);
    footGeo.scale(0.82, 0.52, 1.95);
    const foot = new THREE.Mesh(footGeo, skinDarkMat);
    foot.position.set(0, -0.49, 0.06);
    foot.castShadow = true;
    knee.add(foot);
    return { hipJ, knee };
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // Build genuine THREE.AnimationClip tracks driven by AnimationMixer
  const mixer = new THREE.AnimationMixer(root);
  const quatTrack = (name, times, eulerAngles) => {
    const vals = [];
    const q = new THREE.Quaternion();
    const e = new THREE.Euler(0, 0, 0, 'XYZ');
    eulerAngles.forEach(([x, y, z]) => {
      e.set(x, y, z);
      q.setFromEuler(e);
      vals.push(q.x, q.y, q.z, q.w);
    });
    return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, vals);
  };

  // IDLE clip (breathing hunch + unsettling head tilt)
  const idleClip = new THREE.AnimationClip('idle', 2.8, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1.4, 2.8], [0, 1.06, 0, 0, 1.03, 0, 0, 1.06, 0]),
    quatTrack('spine', [0, 1.4, 2.8], [[0.14, 0, 0], [0.21, 0, 0.03], [0.14, 0, 0]]),
    quatTrack('head', [0, 0.9, 1.9, 2.8], [[0.0, 0, 0.14], [-0.08, 0.25, -0.18], [0.04, -0.22, 0.22], [0.0, 0, 0.14]]),
    quatTrack('arm_l', [0, 1.4, 2.8], [[0.08, 0, -0.08], [0.14, 0, -0.12], [0.08, 0, -0.08]]),
    quatTrack('arm_r', [0, 1.4, 2.8], [[0.06, 0, 0.08], [0.15, 0, 0.12], [0.06, 0, 0.08]]),
    quatTrack('elbow_l', [0, 2.8], [[-0.22, 0, 0], [-0.22, 0, 0]]),
    quatTrack('elbow_r', [0, 2.8], [[-0.22, 0, 0], [-0.22, 0, 0]]),
  ]);

  // WALK clip (slow creeping stalker stride)
  const walkClip = new THREE.AnimationClip('walk', 1.4, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 0.35, 0.7, 1.05, 1.4], [0, 1.05, 0, 0, 1.01, 0, 0, 1.06, 0, 0, 1.00, 0, 0, 1.05, 0]),
    quatTrack('spine', [0, 0.7, 1.4], [[0.19, -0.08, 0.04], [0.22, 0.08, -0.04], [0.19, -0.08, 0.04]]),
    quatTrack('head', [0, 0.7, 1.4], [[0.0, 0.06, 0.16], [-0.06, -0.06, -0.12], [0.0, 0.06, 0.16]]),
    quatTrack('leg_l', [0, 0.35, 0.7, 1.05, 1.4], [[0.38, 0, 0], [0.0, 0, 0], [-0.36, 0, 0], [0.0, 0, 0], [0.38, 0, 0]]),
    quatTrack('leg_r', [0, 0.35, 0.7, 1.05, 1.4], [[-0.36, 0, 0], [0.0, 0, 0], [0.38, 0, 0], [0.0, 0, 0], [-0.36, 0, 0]]),
    quatTrack('knee_l', [0, 0.35, 0.7, 1.05, 1.4], [[0.08, 0, 0], [0.42, 0, 0], [0.16, 0, 0], [0.05, 0, 0], [0.08, 0, 0]]),
    quatTrack('knee_r', [0, 0.35, 0.7, 1.05, 1.4], [[0.16, 0, 0], [0.05, 0, 0], [0.08, 0, 0], [0.42, 0, 0], [0.16, 0, 0]]),
    quatTrack('arm_l', [0, 0.7, 1.4], [[-0.22, 0, -0.10], [0.30, 0, -0.12], [-0.22, 0, -0.10]]),
    quatTrack('arm_r', [0, 0.7, 1.4], [[0.30, 0, 0.12], [-0.22, 0, 0.10], [0.30, 0, 0.12]]),
    quatTrack('elbow_l', [0, 1.4], [[-0.28, 0, 0], [-0.28, 0, 0]]),
    quatTrack('elbow_r', [0, 1.4], [[-0.28, 0, 0], [-0.28, 0, 0]]),
  ]);

  // CHASE / RUN clip (aggressive forward lean, outstretched reaching arms!)
  const runClip = new THREE.AnimationClip('run', 0.68, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 0.17, 0.34, 0.51, 0.68], [0, 1.02, 0, 0, 0.94, 0, 0, 1.03, 0, 0, 0.94, 0, 0, 1.02, 0]),
    quatTrack('spine', [0, 0.34, 0.68], [[0.42, -0.14, 0.06], [0.42, 0.14, -0.06], [0.42, -0.14, 0.06]]),
    quatTrack('head', [0, 0.34, 0.68], [[-0.28, 0.10, 0.08], [-0.24, -0.10, -0.08], [-0.28, 0.10, 0.08]]),
    quatTrack('leg_l', [0, 0.17, 0.34, 0.51, 0.68], [[0.72, 0, 0], [0.0, 0, 0], [-0.68, 0, 0], [0.1, 0, 0], [0.72, 0, 0]]),
    quatTrack('leg_r', [0, 0.17, 0.34, 0.51, 0.68], [[-0.68, 0, 0], [0.1, 0, 0], [0.72, 0, 0], [0.0, 0, 0], [-0.68, 0, 0]]),
    quatTrack('knee_l', [0, 0.17, 0.34, 0.51, 0.68], [[0.14, 0, 0], [0.75, 0, 0], [0.22, 0, 0], [0.12, 0, 0], [0.14, 0, 0]]),
    quatTrack('knee_r', [0, 0.17, 0.34, 0.51, 0.68], [[0.22, 0, 0], [0.12, 0, 0], [0.14, 0, 0], [0.75, 0, 0], [0.22, 0, 0]]),
    quatTrack('arm_l', [0, 0.34, 0.68], [[-0.95, 0, -0.22], [-0.62, 0, -0.14], [-0.95, 0, -0.22]]),
    quatTrack('arm_r', [0, 0.34, 0.68], [[-0.62, 0, 0.14], [-0.95, 0, 0.22], [-0.62, 0, 0.14]]),
    quatTrack('elbow_l', [0, 0.68], [[-0.35, 0, 0], [-0.35, 0, 0]]),
    quatTrack('elbow_r', [0, 0.68], [[-0.35, 0, 0], [-0.35, 0, 0]]),
  ]);

  // SEARCH clip (sweeping upper body looking for hidden player)
  const searchClip = new THREE.AnimationClip('search', 2.6, [
    quatTrack('spine', [0, 0.85, 1.75, 2.6], [[0.18, 0, 0], [0.24, 0.45, 0.08], [0.24, -0.45, -0.08], [0.18, 0, 0]]),
    quatTrack('head', [0, 0.85, 1.75, 2.6], [[0, 0, 0], [0.05, 0.55, 0.16], [0.05, -0.55, -0.16], [0, 0, 0]]),
    quatTrack('arm_l', [0, 1.3, 2.6], [[-0.35, 0, -0.2], [-0.5, 0, -0.32], [-0.35, 0, -0.2]]),
    quatTrack('arm_r', [0, 1.3, 2.6], [[-0.35, 0, 0.2], [-0.5, 0, 0.32], [-0.35, 0, 0.2]]),
  ]);

  const actions = {
    idle: mixer.clipAction(idleClip),
    walk: mixer.clipAction(walkClip),
    run: mixer.clipAction(runClip),
    search: mixer.clipAction(searchClip),
  };
  let currentAction = actions.idle;
  currentAction.play();

  const setAnim = (name, timeScale = 1.0) => {
    const next = actions[name];
    if (!next) return;
    next.setEffectiveTimeScale(timeScale);
    if (next !== currentAction) {
      next.reset().fadeIn(0.24).play();
      currentAction.fadeOut(0.24);
      currentAction = next;
    }
  };

  return { root, mixer, actions, setAnim, armL, armR, legL, legR, head, spine };
}
