import * as THREE from 'three';
import type { CharacterProfile } from './types';
import { createContactShadowTexture, createIndonesianFlagTexture, createWoodSignTexture } from './textures';

export interface HikerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  pole: THREE.Group;
  flashlightLight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  flashlightLens: THREE.Mesh;
  beamCone: THREE.Mesh;
}

/**
 * Composite 14+ part articulated 3D Indonesian hiker character with hiking backpack,
 * rolled sleeping mat, trekking pole, beanie/hat, and working flashlight beam.
 */
export function buildHikerRig(profile: CharacterProfile, castShadow: boolean): HikerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({ color: profile.jacketColor, roughness: 0.72, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: profile.pantsColor, roughness: 0.85, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: profile.skinColor, roughness: 0.65, metalness: 0.0 });
  const packMat = new THREE.MeshStandardMaterial({ color: profile.packColor, roughness: 0.88, metalness: 0.05 });
  const hatMat = new THREE.MeshStandardMaterial({ color: profile.hatColor, roughness: 0.82, metalness: 0.0 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.78, metalness: 0.05 });
  const matRollMat = new THREE.MeshStandardMaterial({ color: '#55626d', roughness: 0.85, metalness: 0.02 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', roughness: 0.25, metalness: 0.85 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.9, metalness: 0.02 });

  const enableShadow = (m: THREE.Object3D) => {
    m.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = castShadow;
        c.receiveShadow = true;
      }
    });
  };

  // Contact shadow disc grounded directly below feet
  const contactTex = createContactShadowTexture();
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 16),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Legs
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 6, 10), pantsMat);
    thigh.position.y = -0.19;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 6, 10), pantsMat);
    shin.position.y = -0.52;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.24), bootMat);
    boot.position.set(0, -0.76, -0.04);
    leg.add(boot);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.185, 0.58, 12), jacketMat);
  torso.position.set(0, 1.12, 0);
  torso.scale.set(1.08, 1, 0.72);
  bodyPivot.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.035, 8, 16), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.42, 0);
  bodyPivot.add(collar);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.06, 0.28), strapMat);
  belt.position.set(0, 0.88, 0);
  bodyPivot.add(belt);

  // Large expedition backpack (carrier bag) facing +Z (behind hiker facing -Z)
  const pack = new THREE.Group();
  pack.position.set(0, 1.18, 0.24);
  const packMain = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.26), packMat);
  pack.add(packMain);
  const packTop = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 10), packMat);
  packTop.rotation.z = Math.PI / 2;
  packTop.position.set(0, 0.31, 0);
  pack.add(packTop);
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.08), jacketMat);
  packPocket.position.set(0, 0.02, 0.15);
  pack.add(packPocket);
  // Rolled sleeping mat strapped at bottom
  const sleepMat = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 12), matRollMat);
  sleepMat.rotation.z = Math.PI / 2;
  sleepMat.position.set(0, -0.34, 0.06);
  pack.add(sleepMat);
  // Shoulder straps
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.54, 0.04), strapMat);
  strapL.position.set(-0.14, 0.02, -0.26);
  const strapR = strapL.clone();
  strapR.position.x = 0.14;
  pack.add(strapL, strapR);
  // Accent yellow reflector strip
  const reflector = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.035, 0.015),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.35, roughness: 0.35 })
  );
  reflector.position.set(0, 0.22, 0.14);
  pack.add(reflector);
  bodyPivot.add(pack);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.46, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
  neck.position.y = 0.02;
  headPivot.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
  head.position.y = 0.16;
  headPivot.add(head);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hatMat);
  hat.position.set(0, 0.18, 0.01);
  headPivot.add(hat);
  // Headlamp
  const headlampBand = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.012, 6, 18), strapMat);
  headlampBand.rotation.x = Math.PI / 2;
  headlampBand.position.y = 0.21;
  headPivot.add(headlampBand);
  const flashlightLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.04, 0.03),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fde047', emissiveIntensity: 0.0, roughness: 0.2 })
  );
  flashlightLens.position.set(0, 0.21, -0.148);
  headPivot.add(flashlightLens);
  bodyPivot.add(headPivot);

  // Arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.26, 1.35, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 5, 8), jacketMat);
    upper.position.y = -0.15;
    arm.add(upper);
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 5, 8), jacketMat);
    lower.position.set(0, -0.4, -0.06);
    lower.rotation.x = 0.35;
    arm.add(lower);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), strapMat);
    hand.position.set(0, -0.53, -0.14);
    arm.add(hand);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Trekking pole in right hand
  const pole = new THREE.Group();
  pole.position.set(0.02, -0.52, -0.16);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 1.05, 8), metalMat);
  shaft.position.y = -0.35;
  pole.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), strapMat);
  pole.add(grip);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 10), strapMat);
  basket.position.y = -0.8;
  pole.add(basket);
  rightArm.add(pole);

  // Flashlight SpotLight & volumetric beam cone
  const flashlightLight = new THREE.SpotLight('#fff6d1', 0, 28, Math.PI / 5.5, 0.45, 1.2);
  flashlightLight.position.set(0, 0.21, -0.18);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, -0.5, -10);
  headPivot.add(flashlightLight, flashlightTarget);
  flashlightLight.target = flashlightTarget;

  const beamGeo = new THREE.ConeGeometry(2.2, 8.5, 14, 1, true);
  beamGeo.translate(0, -4.25, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamCone = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: '#fff6c2',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beamCone.position.set(0, 0.2, -0.18);
  headPivot.add(beamCone);

  enableShadow(root);

  return {
    root,
    bodyPivot,
    headPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    pole,
    flashlightLight,
    flashlightTarget,
    flashlightLens,
    beamCone,
  };
}

/**
 * Wooden trail signpost matching the reference aesthetic ("POS 2 · 1.5 KM" / "PUNCAK · 3.5 KM").
 */
export function buildTrailSignpost(topText: string, subText: string, maxAniso: number, castShadow: boolean): THREE.Group {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#4c3826', roughness: 0.92, metalness: 0.02 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.1, 8), postMat);
  post.position.y = 1.0;
  post.castShadow = castShadow;
  post.receiveShadow = true;
  group.add(post);

  const boardTex = createWoodSignTexture(topText, subText, maxAniso);
  const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, color: 0xffffff, roughness: 0.85, metalness: 0.02 });
  const sideMat = new THREE.MeshStandardMaterial({ color: '#3b2b1d', roughness: 0.92 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.62, 0.08),
    [sideMat, sideMat, sideMat, sideMat, boardMat, boardMat]
  );
  // Mount cleanly in front of vertical post so text is completely unobstructed
  board.position.set(0.28, 1.62, 0.12);
  board.castShadow = castShadow;
  board.receiveShadow = true;
  group.add(board);

  // Small top weather cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 4), postMat);
  cap.position.y = 2.09;
  cap.rotation.y = Math.PI / 4;
  group.add(cap);

  return group;
}

/**
 * Pos Pendakian wooden shelter with deep stone plinth foundation & waving Indonesian Merah Putih flag.
 */
export function buildPosShelter(castShadow: boolean): { group: THREE.Group; flagMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5b422d', roughness: 0.88, metalness: 0.02 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#5b5349', roughness: 0.96, metalness: 0.02 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#2b3d34', roughness: 0.65, metalness: 0.2 });
  const benchMat = new THREE.MeshStandardMaterial({ color: '#705136', roughness: 0.84 });

  // Deep stone foundation plinth hugged beneath deck so shelter grounds solidly even on steep volcanic slopes
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(3.48, 2.6, 2.68), stoneMat);
  foundation.position.y = -0.98;
  foundation.receiveShadow = true;
  group.add(foundation);

  // Wooden platform deck above foundation
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.58, 0.2, 2.78), woodMat);
  deck.position.y = 0.4;
  deck.receiveShadow = true;
  group.add(deck);

  // Timber corner posts
  const postGeo = new THREE.CylinderGeometry(0.09, 0.1, 2.4, 8);
  for (const px of [-1.45, 1.45]) {
    for (const pz of [-1.05, 1.05]) {
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(px, 1.55, pz);
      p.castShadow = castShadow;
      p.receiveShadow = true;
      group.add(p);
    }
  }

  // Pitched roof
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.12, 1.85), roofMat);
  roofL.position.set(0, 2.95, 0.74);
  roofL.rotation.x = 0.36;
  roofL.castShadow = castShadow;
  const roofR = roofL.clone();
  roofR.position.z = -0.74;
  roofR.rotation.x = -0.36;
  group.add(roofL, roofR);

  // Bench inside
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.5), benchMat);
  bench.position.set(0, 0.9, -0.65);
  group.add(bench);

  // Indonesian Merah Putih flagpole placed cleanly to the left-rear of shelter
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.045, 5.2, 8),
    new THREE.MeshStandardMaterial({ color: '#d0d5da', roughness: 0.3, metalness: 0.8 })
  );
  pole.position.set(-2.35, 2.25, -0.9);
  pole.castShadow = castShadow;
  group.add(pole);

  const flagGeo = new THREE.PlaneGeometry(1.55, 1.0, 12, 6);
  flagGeo.translate(0.775, 0, 0);
  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      map: createIndonesianFlagTexture(),
      color: 0xffffff,
      roughness: 0.7,
      side: THREE.DoubleSide,
    })
  );
  flagMesh.position.set(-2.32, 4.35, -0.9);
  group.add(flagMesh);

  return { group, flagMesh };
}

/**
 * Orange expedition dome tent + sleeping bag inside.
 */
export function buildTentModel(castShadow: boolean): THREE.Group {
  const group = new THREE.Group();
  const flyMat = new THREE.MeshStandardMaterial({ color: '#e66c1f', roughness: 0.52, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#2b3033', roughness: 0.88 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#202428', roughness: 0.35, metalness: 0.75 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#2e3438', roughness: 0.78 });

  const padMat = new THREE.MeshStandardMaterial({ color: '#474136', roughness: 0.96, metalness: 0.0 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.14, 2.2, 2.52), padMat);
  pad.position.y = -1.06;
  pad.receiveShadow = true;
  group.add(pad);

  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 2.6), floorMat);
  floor.position.y = 0.04;
  group.add(floor);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.22, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), flyMat);
  dome.scale.set(0.95, 0.98, 1.15);
  dome.position.y = 0.06;
  dome.castShadow = castShadow;
  dome.receiveShadow = true;
  group.add(dome);

  // Dark zipper entrance flap tucked flush against front dome face
  const door = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.72, 3), doorMat);
  door.position.set(0, 0.36, 1.12);
  door.rotation.x = -0.32;
  door.scale.set(1, 1, 0.14);
  group.add(door);

  // Cross support poles
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.025, 6, 20, Math.PI), poleMat);
  arch.position.y = 0.06;
  arch.rotation.y = Math.PI / 4;
  const arch2 = arch.clone();
  arch2.rotation.y = -Math.PI / 4;
  group.add(arch, arch2);

  // Sleeping bag peeking near entrance
  const bag = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.2, 0.8, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#2c6b8e', roughness: 0.82 })
  );
  bag.rotation.x = Math.PI / 2;
  bag.position.set(0, 0.22, 0.45);
  group.add(bag);

  return group;
}

/**
 * Campfire stone ring + logs + cooking pot + emissive flames + warm PointLight.
 */
export function buildCampfireModel(): {
  group: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#585652', roughness: 0.92 });
  const logMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.95 });

  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 2) * 0.04, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.56, 0.12, Math.sin(a) * 0.56);
    stone.scale.set(1.1, 0.72, 1);
    group.add(stone);
  }

  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.85, 7), logMat);
    log.position.y = 0.12;
    log.rotation.z = Math.PI / 2 - 0.18;
    log.rotation.y = (i / 3) * Math.PI;
    group.add(log);
  }

  // Emissive outer/inner flames (bloom triggers nicely on GPU)
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.78, 8),
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.9 })
  );
  flameOuter.position.y = 0.45;
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.52, 7),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  flameInner.position.y = 0.36;
  group.add(flameInner);

  // Small metal camping pot next to fire
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.15, 0.2, 12),
    new THREE.MeshStandardMaterial({ color: '#8f969e', roughness: 0.35, metalness: 0.82 })
  );
  pot.position.set(0.36, 0.18, 0.25);
  group.add(pot);

  const light = new THREE.PointLight('#ff943d', 9, 16, 1.5);
  light.position.set(0, 0.95, 0);
  group.add(light);

  return { group, flameOuter, flameInner, light };
}

/**
 * Summit monument marker with Indonesian flag & commemorative peak plaque.
 */
export function buildSummitMonument(peakLabel: string, elevationM: number, maxAniso: number, castShadow: boolean): { group: THREE.Group; flagMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: '#565550', roughness: 0.9 });
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.55, 0.42, 8), baseMat);
  mound.position.y = 0.21;
  mound.receiveShadow = true;
  group.add(mound);

  const sign = buildTrailSignpost(peakLabel, `${elevationM.toLocaleString('id-ID')} MDPL`, maxAniso, castShadow);
  sign.position.set(-0.6, 0.35, 0.2);
  group.add(sign);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 5.2, 8),
    new THREE.MeshStandardMaterial({ color: '#d8dde2', roughness: 0.25, metalness: 0.85 })
  );
  pole.position.set(0.45, 2.75, -0.2);
  pole.castShadow = castShadow;
  group.add(pole);

  const flagGeo = new THREE.PlaneGeometry(1.8, 1.15, 14, 6);
  flagGeo.translate(0.9, 0, 0);
  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      map: createIndonesianFlagTexture(),
      color: 0xffffff,
      roughness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  flagMesh.position.set(0.48, 4.72, -0.2);
  group.add(flagMesh);

  return { group, flagMesh };
}
