// Procedural first-person weapon models (built from primitives) + execution gauntlets.
import * as THREE from 'three';

function mk(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylZ = (r, len, seg = 12, r2) => new THREE.CylinderGeometry(r2 ?? r, r, len, seg).rotateX(Math.PI / 2);

function muzzleFlash() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.3, 'rgba(255,150,50,0.8)'); g.addColorStop(1, 'rgba(255,60,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,200,120,0.9)'; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(32 + Math.cos(a) * 30, 32 + Math.sin(a) * 30); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const g2 = new THREE.Group();
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); g2.add(p1);
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.6), mat); p2.rotation.x = Math.PI / 2; p2.position.z = -0.4; g2.add(p2);
  const p3 = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.6), mat); p3.rotation.set(Math.PI / 2, Math.PI / 2, 0); p3.position.z = -0.4; g2.add(p3);
  g2.visible = false;
  return g2;
}

function gauntlet(M, parent, x, y, z, side = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  mk(g, box(0.085, 0.075, 0.13), M.black, 0, 0, 0);
  mk(g, box(0.09, 0.03, 0.1), M.iron, 0, 0.045, 0);
  mk(g, new THREE.ConeGeometry(0.012, 0.04, 4), M.gold, side * 0.03, 0.07, -0.02, 0, 0, 0);
  return g;
}

export function buildHellbreaker(M) {
  const g = new THREE.Group();
  mk(g, box(0.085, 0.12, 0.34), M.iron, 0, 0, 0);
  mk(g, box(0.09, 0.02, 0.3), M.gold, 0, 0.065, 0.0);
  mk(g, cylZ(0.031, 0.74), M.iron, 0, 0.035, -0.53);
  mk(g, cylZ(0.024, 0.58), M.black, 0, -0.03, -0.44);
  mk(g, cylZ(0.036, 0.03), M.gold, 0, 0.035, -0.62);
  mk(g, cylZ(0.036, 0.03), M.gold, 0, 0.035, -0.82);
  const brake = mk(g, box(0.1, 0.1, 0.12), M.iron, 0, 0.015, -0.9);
  void brake;
  mk(g, new THREE.ConeGeometry(0.018, 0.12, 5), M.gold, 0.05, 0.06, -0.92, -1.2, 0, -0.5);
  mk(g, new THREE.ConeGeometry(0.018, 0.12, 5), M.gold, -0.05, 0.06, -0.92, -1.2, 0, 0.5);
  mk(g, new THREE.SphereGeometry(0.03, 8, 6), M.bone, 0.046, 0.0, -0.02);
  mk(g, box(0.006, 0.018, 0.2), M.runeGlow, 0.044, -0.03, 0.0);
  mk(g, box(0.006, 0.018, 0.2), M.runeGlow, -0.044, -0.03, 0.0);
  const pump = new THREE.Group(); pump.position.set(0, -0.03, -0.4); g.add(pump);
  mk(pump, box(0.08, 0.075, 0.2), M.wood, 0, 0, 0);
  mk(pump, box(0.084, 0.079, 0.02), M.gold, 0, 0, -0.07);
  mk(pump, box(0.084, 0.079, 0.02), M.gold, 0, 0, 0.07);
  gauntlet(M, pump, 0, -0.06, 0, -1).rotation.z = 0.2;
  mk(g, box(0.065, 0.11, 0.3), M.wood, 0, -0.05, 0.3, -0.12, 0, 0);
  mk(g, box(0.07, 0.02, 0.3), M.gold, 0, 0.005, 0.3, -0.12, 0, 0);
  mk(g, box(0.045, 0.12, 0.06), M.wood, 0, -0.1, 0.11, 0.35, 0, 0);
  gauntlet(M, g, 0, -0.14, 0.13, 1);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.03, -0.98); g.add(muzzle);
  const flash = muzzleFlash(); flash.scale.setScalar(0.35); muzzle.add(flash);
  return { group: g, muzzle, flash, pump };
}

export function buildSoulreaver(M) {
  const g = new THREE.Group();
  const sword = new THREE.Group(); g.add(sword);
  const s = new THREE.Shape();
  const pts = [[-0.055, 0], [-0.075, 0.22], [-0.062, 0.55], [-0.085, 0.72], [-0.05, 0.8], [-0.06, 0.98], [0, 1.22], [0.06, 0.98], [0.05, 0.8], [0.09, 0.66], [0.062, 0.42], [0.072, 0.18], [0.055, 0]];
  s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  const bg = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.01, bevelSegments: 1 });
  bg.translate(0, 0.04, -0.008);
  const bladeMat = M.iron.clone(); bladeMat.color = new THREE.Color(0x6a6460); bladeMat.metalness = 0.9; bladeMat.roughness = 0.35;
  mk(sword, bg, bladeMat);
  const runeMat = M.runeGlow.clone();
  const rune = mk(sword, box(0.016, 0.82, 0.03), runeMat, 0, 0.52, 0);
  mk(sword, box(0.36, 0.05, 0.07), M.gold, 0, 0.02, 0);
  mk(sword, new THREE.ConeGeometry(0.025, 0.14, 5), M.gold, 0.19, 0.07, 0, 0, 0, -0.6);
  mk(sword, new THREE.ConeGeometry(0.025, 0.14, 5), M.gold, -0.19, 0.07, 0, 0, 0, 0.6);
  mk(sword, new THREE.SphereGeometry(0.04, 8, 6), M.bone, 0, 0.03, 0.035);
  mk(sword, new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8), M.black, 0, -0.12, 0);
  mk(sword, new THREE.SphereGeometry(0.042, 8, 6), M.gold, 0, -0.26, 0);
  gauntlet(M, sword, 0, -0.1, 0.0, 1).rotation.set(0, 0, Math.PI / 2);
  sword.rotation.order = 'YXZ';
  return { group: g, sword, rune, runeMat, muzzle: new THREE.Object3D() };
}

export function buildJudgement(M) {
  const g = new THREE.Group();
  mk(g, box(0.062, 0.1, 0.2), M.iron, 0, 0, 0);
  mk(g, box(0.066, 0.016, 0.2), M.gold, 0, 0.052, 0);
  mk(g, cylZ(0.033, 0.38, 8), M.iron, 0, 0.025, -0.28);
  mk(g, box(0.02, 0.022, 0.38), M.gold, 0, 0.065, -0.28);
  mk(g, cylZ(0.04, 0.03, 8), M.gold, 0, 0.025, -0.46);
  mk(g, box(0.004, 0.015, 0.26), M.runeGlow, 0.034, 0.02, -0.26);
  mk(g, box(0.004, 0.015, 0.26), M.runeGlow, -0.034, 0.02, -0.26);
  const drum = new THREE.Group(); drum.position.set(0, 0.012, -0.055); g.add(drum);
  mk(drum, cylZ(0.058, 0.11, 6), M.iron);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mk(drum, box(0.012, 0.012, 0.112), M.gold, Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0); }
  mk(g, box(0.022, 0.045, 0.045), M.iron, 0, 0.07, 0.08, -0.4, 0, 0);
  mk(g, box(0.052, 0.15, 0.075), M.bone, 0, -0.1, 0.07, 0.3, 0, 0);
  mk(g, box(0.056, 0.02, 0.08), M.gold, 0, -0.17, 0.09, 0.3, 0, 0);
  gauntlet(M, g, 0, -0.13, 0.1, 1);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.025, -0.5); g.add(muzzle);
  const flash = muzzleFlash(); flash.scale.setScalar(0.5); muzzle.add(flash);
  return { group: g, muzzle, flash, drum };
}

export function buildAbyssal(M) {
  const g = new THREE.Group();
  mk(g, box(0.15, 0.13, 0.42), M.metal, 0, 0, 0);
  mk(g, box(0.155, 0.02, 0.38), M.gold, 0, 0.07, 0);
  mk(g, box(0.06, 0.13, 0.09), M.black, 0, -0.11, 0.1, 0.25, 0, 0);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xd8501a });
  const core = mk(g, new THREE.SphereGeometry(0.026, 12, 10), coreMat, 0, 0.098, -0.02);
  // gyroscopic cage around the void core
  const ringGeo = new THREE.TorusGeometry(0.042, 0.0045, 4, 20);
  mk(g, ringGeo, M.gold, 0, 0.098, -0.02, 0, 0, 0); mk(g, ringGeo, M.gold, 0, 0.098, -0.02, 0, Math.PI / 2, 0);
  mk(g, new THREE.CylinderGeometry(0.03, 0.045, 0.03, 10), M.iron, 0, 0.068, -0.02);
  const heatMat = new THREE.MeshStandardMaterial({ color: 0x110500, emissive: 0xff4010, emissiveIntensity: 0.2, roughness: 0.6 });
  const coils = [];
  for (let i = 0; i < 3; i++) coils.push(mk(g, new THREE.TorusGeometry(0.07, 0.014, 6, 16), heatMat, 0, 0, -0.24 - i * 0.05));
  mk(g, cylZ(0.05, 0.16), M.iron, 0, 0, -0.29);
  const prongs = new THREE.Group(); prongs.position.set(0, 0, -0.38); g.add(prongs);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    const p = mk(prongs, box(0.022, 0.022, 0.16), M.gold, Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0);
    p.rotation.set(-Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0);
  }
  for (let i = 0; i < 3; i++) mk(g, box(0.12, 0.012, 0.025), heatMat, 0, 0.083, 0.06 + i * 0.045);
  mk(g, cylZ(0.03, 0.14, 8), M.ember, 0.085, -0.02, 0.05);
  gauntlet(M, g, 0, -0.15, 0.12, 1);
  gauntlet(M, g, -0.06, -0.07, -0.18, -1).rotation.z = -0.6;
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -0.44); g.add(muzzle);
  const flash = muzzleFlash(); flash.scale.setScalar(0.3); muzzle.add(flash);
  return { group: g, muzzle, flash, core, coreMat, heatMat, coils, prongs };
}

export function buildArms(M) {
  const g = new THREE.Group();
  const arm = (side) => {
    const a = new THREE.Group();
    mk(a, box(0.12, 0.12, 0.5), M.rust, 0, 0, 0.25);
    mk(a, box(0.13, 0.05, 0.3), M.iron, 0, 0.07, 0.2);
    mk(a, box(0.135, 0.135, 0.04), M.gold, 0, 0, 0.05);
    const fist = new THREE.Group(); a.add(fist);
    mk(fist, box(0.14, 0.13, 0.14), M.iron, 0, 0, -0.05);
    for (let i = -1; i <= 1; i++) mk(fist, new THREE.ConeGeometry(0.015, 0.06, 4), M.gold, i * 0.04, 0.03, -0.13, -Math.PI / 2, 0, 0);
    a.userData.side = side;
    a.visible = false;
    g.add(a);
    return a;
  };
  return { group: g, left: arm(-1), right: arm(1) };
}
