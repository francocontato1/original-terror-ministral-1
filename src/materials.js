import * as THREE from 'three';

const TEX_BASE = 'textures/';
const ANISO = 8;

function loadTex(loader, file, { repeat = 1, srgb = false } = {}) {
  const tex = loader.load(TEX_BASE + file);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = ANISO;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterials(loader) {
  const sets = {
    concrete: { id: 'concrete_floor_worn_001', repeat: 3 },
    plaster:  { id: 'damaged_plaster', repeat: 2.2 },
    plaster2: { id: 'grey_plaster_02', repeat: 2 },
    ceiling:  { id: 'ceiling_interior', repeat: 2 },
    planks:   { id: 'brown_planks_03', repeat: 1.6 },
    tablewood:{ id: 'wood_table_001', repeat: 1 },
    beamwood: { id: 'fine_grained_wood', repeat: 1.4 },
    rustmetal:{ id: 'rusty_metal_02', repeat: 1 },
    metal:    { id: 'metal_plate', repeat: 1 },
    tiles:    { id: 'dirty_tiles', repeat: 2 },
    halltiles:{ id: 'large_floor_tiles_02', repeat: 2.4 },
    carpet:   { id: 'dirty_carpet', repeat: 2.5 },
    brick:    { id: 'castle_brick_07', repeat: 2 },
    dirt:     { id: 'dirt', repeat: 4 },
  };

  const mats = {};
  for (const [key, s] of Object.entries(sets)) {
    const ext = key === 'concrete' || key === 'plaster' ? 'jpg' : 'jpg';
    const albedo = loadTex(loader, `${s.id}_albedo.${ext}`, { repeat: s.repeat, srgb: true });
    const normal = loadTex(loader, `${s.id}_normal.${ext}`, { repeat: s.repeat });
    const rough  = loadTex(loader, `${s.id}_roughness.${ext}`, { repeat: s.repeat });
    const ao     = loadTex(loader, `${s.id}_ao.${ext}`, { repeat: s.repeat });
    mats[key] = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: normal,
      roughnessMap: rough,
      aoMap: ao,
      aoMapIntensity: 0.85,
      roughness: 1.0,
      metalness: key === 'rustmetal' || key === 'metal' ? 0.55 : 0.0,
      envMapIntensity: 0.15,
    });
  }
  mats.metal.metalness = 0.85;
  mats.metal.roughness = 0.45;

  mats.monsterSkin = new THREE.MeshStandardMaterial({
    color: 0x101013,
    roughness: 0.55,
    metalness: 0.05,
  });
  mats.eye = new THREE.MeshStandardMaterial({
    color: 0xc9c7b6,
    roughness: 0.15,
    metalness: 0.1,
  });
  mats.paper = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.9 });
  mats.darkWood = mats.beamwood;

  return mats;
}

export function fixAOChannel(geometry) {
  if (geometry.attributes.uv && !geometry.attributes.uv1) {
    geometry.setAttribute('uv1', geometry.attributes.uv);
  }
  return geometry;
}
