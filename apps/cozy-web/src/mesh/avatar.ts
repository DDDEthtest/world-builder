import * as THREE from "three";
import { cachedToon } from "./materials";

/** Procedural chibi rabbit. */
export function createAvatar(): THREE.Group {
  const g = new THREE.Group();
  g.name = "avatar";

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 12),
    cachedToon("#fff5f0"),
  );
  body.scale.set(1, 1.15, 0.9);
  body.position.y = 0.38;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 12),
    cachedToon("#fff5f0"),
  );
  head.position.y = 0.85;
  head.castShadow = true;
  g.add(head);

  const earL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.05, 0.45, 8),
    cachedToon("#fff5f0"),
  );
  earL.position.set(-0.14, 1.25, 0);
  earL.rotation.z = 0.15;
  earL.castShadow = true;
  earL.name = "earL";
  g.add(earL);

  const earR = earL.clone();
  earR.position.x = 0.14;
  earR.rotation.z = -0.15;
  earR.name = "earR";
  g.add(earR);

  const innerL = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.025, 0.28, 6),
    cachedToon("#f2a0c0"),
  );
  innerL.position.set(-0.14, 1.25, 0.02);
  innerL.rotation.z = 0.15;
  g.add(innerL);

  const innerR = innerL.clone();
  innerR.position.x = 0.14;
  innerR.rotation.z = -0.15;
  g.add(innerR);

  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.06, 8, 16),
    cachedToon("#e07070"),
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.62;
  g.add(scarf);

  const eyeMat = cachedToon("#3a2a28");
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
  eyeL.position.set(-0.1, 0.88, 0.28);
  g.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  g.add(eyeR);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 8),
    cachedToon("#f2a0c0"),
  );
  nose.position.set(0, 0.8, 0.3);
  g.add(nose);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);

  return g;
}

export function animateAvatar(
  avatar: THREE.Group,
  t: number,
  moving: boolean,
): void {
  const bob = moving ? Math.sin(t * 12) * 0.06 : Math.sin(t * 2.5) * 0.02;
  avatar.position.y = bob;
  const earL = avatar.getObjectByName("earL");
  const earR = avatar.getObjectByName("earR");
  const wobble = moving ? Math.sin(t * 10) * 0.12 : Math.sin(t * 2) * 0.04;
  if (earL) earL.rotation.x = wobble;
  if (earR) earR.rotation.x = -wobble;
}
