import * as THREE from 'three';

// Builds the auditorium: room, screen with the video, seats, lighting.
// Returns the scene plus the screen mesh so the player can keep it in sync.
export function buildTheatre(video) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);
  scene.fog = new THREE.Fog(0x04050a, 32, 72);

  // room shell (inside-out box)
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(30, 13, 44),
    new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 1, side: THREE.BackSide })
  );
  room.position.set(0, 6.5, 8);
  scene.add(room);

  // carpeted floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 44),
    new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.95 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, 8);
  scene.add(floor);

  // screen
  // the playing <video> is sampled straight onto the theatre screen each frame
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(17, 9.5625),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
  );
  screen.position.set(0, 6.6, -13.84);
  scene.add(screen);

  // screen frame + side curtains
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.8, metalness: 0.2 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(17.8, 10.36, 0.3), darkMat);
  frame.position.set(0, 6.6, -14);
  scene.add(frame);

  const curtainMat = new THREE.MeshStandardMaterial({ color: 0x3d1119, roughness: 1 });
  [-9.6, 9.6].forEach(x => {
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(2, 10.8, 0.35), curtainMat);
    curtain.position.set(x, 6.6, -13.7);
    scene.add(curtain);
  });

  // stage lip
  const stage = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 2.4), darkMat);
  stage.position.set(0, 0.25, -12.4);
  scene.add(stage);

  // seats
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x4c1b25, roughness: 0.9 });
  const cushionGeo = new THREE.BoxGeometry(1.15, 0.25, 1.15);
  const backGeo = new THREE.BoxGeometry(1.15, 1.05, 0.22);
  for (let row = 0; row < 7; row++) {
    const z = 1 + row * 2.1;
    [-1, 1].forEach(side => {
      for (let i = 0; i < 4; i++) {
        const x = side * (1.4 + i * 1.4);
        const cushion = new THREE.Mesh(cushionGeo, seatMat);
        cushion.position.set(x, 0.95, z);
        const back = new THREE.Mesh(backGeo, seatMat);
        back.position.set(x, 1.5, z + 0.5);
        scene.add(cushion, back);
      }
    });
  }

  // aisle floor lights
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x1a1206, emissive: 0xffb066, emissiveIntensity: 0.9 });
  for (let row = 0; row < 8; row++) {
    const z = 0.2 + row * 2.1;
    [-8.3, -0.75, 0.75, 8.3].forEach(x => {
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), lightMat);
      bulb.position.set(x, 0.06, z);
      scene.add(bulb);
    });
  }

  // ceiling light strips
  const stripMat = new THREE.MeshStandardMaterial({ color: 0x100c08, emissive: 0xffc78a, emissiveIntensity: 0.7 });
  [-1, 1].forEach(side => {
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.5), stripMat);
      strip.position.set(side * 5.5, 12.9, -4 + i * 5);
      scene.add(strip);
    }
  });

  // wall sconces
  const sconceMat = new THREE.MeshStandardMaterial({ color: 0x1a1206, emissive: 0xffc78a, emissiveIntensity: 1.1 });
  [-1, 1].forEach(side => {
    for (let i = 0; i < 3; i++) {
      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.28), sconceMat);
      sconce.position.set(side * 14.85, 5.6, -6 + i * 8);
      scene.add(sconce);
    }
  });

  // exit sign above the back wall
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.5, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x0b1f12, emissive: 0x2fd07a, emissiveIntensity: 1.2 })
  );
  exitSign.position.set(0, 3.6, 29.8);
  scene.add(exitSign);

  // lighting
  scene.add(new THREE.AmbientLight(0x44536f, 2.8));
  scene.add(new THREE.HemisphereLight(0x506485, 0x0b0a0c, 1.1));
  const screenGlow = new THREE.PointLight(0xa8c6ff, 70, 40, 2);
  screenGlow.position.set(0, 6.6, -11);
  scene.add(screenGlow);
  [-6, 6].forEach(x => {
    const warm = new THREE.PointLight(0xffb066, 10, 26, 2);
    warm.position.set(x, 11.6, 7);
    scene.add(warm);
  });
  [-1, 1].forEach(side => {
    const wall = new THREE.PointLight(0xffb066, 8, 20, 2);
    wall.position.set(side * 13, 6, 2);
    scene.add(wall);
  });

  // warm key light over the stage and a soft fill off the screen
  const stageSpot = new THREE.SpotLight(0xffd9a8, 60, 32, Math.PI / 7, 0.65, 1.6);
  stageSpot.position.set(0, 12.4, -2);
  stageSpot.target.position.set(0, 6.4, -13.8);
  scene.add(stageSpot, stageSpot.target);

  const fill = new THREE.PointLight(0xc3d6ff, 34, 30, 2);
  fill.position.set(0, 3.2, -6);
  scene.add(fill);

  return { scene, screen, texture };
}
