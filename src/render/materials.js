import * as THREE from 'three';

// Material library. userData.uvScale = metres per texture repeat for world-projected UVs.
export function createMaterials(tex) {
  const std = (o, uvScale = 4) => { const m = new THREE.MeshStandardMaterial(o); m.userData.uvScale = uvScale; return m; };
  const t = tex;
  const M = {
    stone: std({ map: t.stone.map, normalMap: t.stone.normal, roughness: 0.93, metalness: 0, normalScale: new THREE.Vector2(1.2, 1.2) }, 5),
    stoneDark: std({ map: t.stoneDark.map, normalMap: t.stoneDark.normal, roughness: 0.95, metalness: 0, color: 0xb8b0aa }, 6),
    cracked: std({ map: t.cracked.map, normalMap: t.cracked.normal, emissiveMap: t.cracked.emissive, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.9 }, 5),
    rock: std({ map: t.rock.map, normalMap: t.rock.normal, roughness: 0.96, metalness: 0, normalScale: new THREE.Vector2(1.5, 1.5) }, 9),
    ground: std({ map: t.ground.map, normalMap: t.ground.normal, roughness: 1, metalness: 0 }, 7),
    metal: std({ map: t.metal.map, normalMap: t.metal.normal, roughness: 0.55, metalness: 0.75 }, 2.5),
    wood: std({ map: t.wood.map, normalMap: t.wood.normal, roughness: 0.9, metalness: 0 }, 2.5),
    tiles: std({ map: t.tiles.map, normalMap: t.tiles.normal, roughness: 0.6, metalness: 0.05, color: 0xa89a9a }, 6), // tempered: red tiles under red light
    lava: std({ map: t.lava.map, emissiveMap: t.lava.map, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.7, metalness: 0 }, 14),
    gold: std({ map: t.gold.map, normalMap: t.gold.normal, roughness: 0.38, metalness: 0.9, color: 0xd8b070 }, 1.5),
    bone: std({ map: t.bone.map, normalMap: t.bone.normal, roughness: 0.75, metalness: 0 }, 1.2),
    statue: std({ map: t.statue.map, normalMap: t.statue.normal, roughness: 0.7, metalness: 0.1, color: 0x8a8486 }, 6),
    cloth: std({ map: t.cloth.map, roughness: 0.95, side: THREE.DoubleSide }, 1),
    fabric: std({ map: t.fabric.map, normalMap: t.fabric.normal, roughness: 1, side: THREE.DoubleSide }, 2),
    skin: std({ map: t.skin.map, normalMap: t.skin.normal, roughness: 0.75 }, 1),
    skinPale: std({ map: t.skinPale.map, normalMap: t.skinPale.normal, roughness: 0.7 }, 1),
    hide: std({ map: t.hide.map, normalMap: t.hide.normal, roughness: 0.8 }, 1),
    iron: std({ map: t.metal.map, normalMap: t.metal.normal, roughness: 0.45, metalness: 0.85, color: 0x9a9592 }, 1.5),
    rust: std({ map: t.metal.map, normalMap: t.metal.normal, roughness: 0.8, metalness: 0.4, color: 0xa07560 }, 1.5),
    glass: new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xd8300c, emissiveIntensity: 0.9, roughness: 0.4, side: THREE.DoubleSide }),
    ember: new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff5a10, emissiveIntensity: 3, roughness: 1 }),
    eyeGlow: new THREE.MeshBasicMaterial({ color: 0xffb040 }),
    fireCore: new THREE.MeshBasicMaterial({ color: 0xffc070 }),
    runeGlow: new THREE.MeshStandardMaterial({ map: t.runes.map, emissiveMap: t.runes.map, emissive: 0xffffff, emissiveIntensity: 2.5, color: 0x111111, roughness: 0.8 }),
    blood: new THREE.MeshStandardMaterial({ color: 0x3a0303, roughness: 0.3, metalness: 0.1 }),
    black: new THREE.MeshStandardMaterial({ color: 0x070505, roughness: 0.9 }),
    // distant silhouettes – not fogged, lit dimly
    backdrop: new THREE.MeshStandardMaterial({ color: 0x24140f, roughness: 1, fog: false, map: t.rock.map }),
    backdropDark: new THREE.MeshStandardMaterial({ color: 0x120a08, roughness: 1, fog: false }),
    backdropStatue: new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.9, fog: false, map: t.statue.map, normalMap: t.statue.normal }),
    backdropGlow: new THREE.MeshBasicMaterial({ color: 0xff4a12, fog: false }),
    backdropGlowDim: new THREE.MeshBasicMaterial({ color: 0x9a2006, fog: false }),
  };
  M.backdrop.map = null; // flat colour silhouettes read better at distance
  M.lava.userData.scroll = true;
  M.glass.userData.uvScale = 4; M.ember.userData.uvScale = 1; M.eyeGlow.userData.uvScale = 1;
  M.fireCore.userData.uvScale = 1; M.runeGlow.userData.uvScale = 3; M.blood.userData.uvScale = 1; M.black.userData.uvScale = 2;
  M.backdrop.userData.uvScale = 40; M.backdropDark.userData.uvScale = 40; M.backdropStatue.userData.uvScale = 30;
  M.backdropGlow.userData.uvScale = 10; M.backdropGlowDim.userData.uvScale = 10;
  return M;
}
