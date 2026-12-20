import * as THREE from "three";
import { cachedLambert } from "./materials";

/** Procedural chibi rabbit. */
export function createAvatar(): THREE.Group {
  const g = new THREE.Group();
  g.name = "avatar";

  const bodyRoot = new THREE.Group();
  bodyRoot.name = "bodyRoot";
  g.add(bodyRoot);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), cachedLambert("#fff5f0"));
  body.scale.set(1, 1.15, 0.9);
  body.position.y = 0.38;
  body.castShadow = true;
  bodyRoot.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), cachedLambert("#fff5f0"));
  head.position.y = 0.85;
  head.castShadow = true;
  head.name = "head";
  bodyRoot.add(head);

  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), cachedLambert("#fff5f0"));
  earL.scale.set(0.7, 2.4, 0.45);
  earL.position.set(-0.14, 1.28, 0);
  earL.rotation.z = 0.15;
  earL.castShadow = true;
  earL.name = "earL";
  bodyRoot.add(earL);

  const earR = earL.clone();
  earR.position.x = 0.14;
  earR.rotation.z = -0.15;
  earR.name = "earR";
  bodyRoot.add(earR);

  const innerL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), cachedLambert("#f2a0c0"));
  innerL.scale.set(0.7, 2.1, 0.4);
  innerL.position.set(-0.14, 1.28, 0.03);
  innerL.rotation.z = 0.15;
  bodyRoot.add(innerL);

  const innerR = innerL.clone();
  innerR.position.x = 0.14;
  innerR.rotation.z = -0.15;
  bodyRoot.add(innerR);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), cachedLambert("#e07070"));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.62;
  bodyRoot.add(scarf);

  const eyeMat = cachedLambert("#3a2a28");
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), eyeMat);
  eyeL.position.set(-0.1, 0.88, 0.28);
  eyeL.name = "eyeL";
  bodyRoot.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  eyeR.name = "eyeR";
  bodyRoot.add(eyeR);

  const blushMat = new THREE.MeshBasicMaterial({ color: "#f2a0c0", transparent: true, opacity: 0.7 });
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), blushMat);
  blushL.scale.set(1.2, 0.6, 0.4);
  blushL.position.set(-0.18, 0.8, 0.24);
  bodyRoot.add(blushL);
  const blushR = blushL.clone();
  blushR.position.x = 0.18;
  bodyRoot.add(blushR);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cachedLambert("#f2a0c0"));
  nose.position.set(0, 0.8, 0.3);
  bodyRoot.add(nose);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.045;
  shadow.name = "shadow";
  g.add(shadow);

  return g;
}

export function animateAvatar(avatar: THREE.Group, t: number, moving: boolean): void {
  const body = avatar.getObjectByName("bodyRoot");
  const hop = moving ? Math.abs(Math.sin(t * 10)) * 0.08 : Math.sin(t * 2.5) * 0.015;
  if (body) body.position.y = hop;

  const shadow = avatar.getObjectByName("shadow");
  if (shadow) shadow.scale.setScalar(moving ? 1 - hop * 1.4 : 1);

  const earL = avatar.getObjectByName("earL");
  const earR = avatar.getObjectByName("earR");
  const wobble = moving ? Math.sin(t * 10) * 0.12 : Math.sin(t * 2) * 0.04;
  if (earL) earL.rotation.x = wobble;
  if (earR) earR.rotation.x = -wobble;

  const blink = t % 3.2 > 3.05 ? 0.15 : 1;
  const eyeL = avatar.getObjectByName("eyeL");
  const eyeR = avatar.getObjectByName("eyeR");
  if (eyeL) eyeL.scale.y = blink;
  if (eyeR) eyeR.scale.y = blink;
}
