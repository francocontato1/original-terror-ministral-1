import * as THREE from 'three';
import { fixAOChannel } from './materials.js';

const WALL_H = 3.0;
const T = 0.16;

export class Level {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.colliders = [];
    this.wallMeshes = [];
    this.doors = [];
    this.interactables = [];
    this.lamps = [];
    this.windows = [];
    this.navNodes = [];
    this.navEdges = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  addCollider(minX, maxX, minZ, maxZ, tag = '?') {
    const c = { minX, maxX, minZ, maxZ, tag };
    this.colliders.push(c);
    return c;
  }

  _box(w, h, d, mat, x, y, z, { collide = true, los = true, ry = 0, tag = 'box' } = {}) {
    const g = fixAOChannel(new THREE.BoxGeometry(w, h, d));
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    this.group.add(m);
    if (collide) {
      const hw = (Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d) / 2;
      const hd = (Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d) / 2;
      this.addCollider(x - hw, x + hw, z - hd, z + hd, tag);
    }
    if (los) this.wallMeshes.push(m);
    return m;
  }

  _wallX(x1, x2, z, mat, gaps = []) {
    let cursor = x1;
    const segs = [...gaps].sort((a, b) => a[0] - b[0]);
    for (const [g1, g2] of segs) {
      if (g1 > cursor) this._box(g1 - cursor, WALL_H, T, mat, (cursor + g1) / 2, WALL_H / 2, z, { tag: `wallX-seg[${g1}-${g2}]` });
      cursor = g2;
    }
    if (cursor < x2) this._box(x2 - cursor, WALL_H, T, mat, (cursor + x2) / 2, WALL_H / 2, z, { tag: `wallX-end[${cursor}-${x2}]` });
  }

  _wallZ(z1, z2, x, mat, gaps = []) {
    let cursor = z1;
    const segs = [...gaps].sort((a, b) => a[0] - b[0]);
    for (const [g1, g2] of segs) {
      if (g1 > cursor) this._box(T, WALL_H, g1 - cursor, mat, x, WALL_H / 2, (cursor + g1) / 2, { tag: `wallZ-seg[${g1}-${g2}]` });
      cursor = g2;
    }
    if (cursor < z2) this._box(T, WALL_H, z2 - cursor, mat, x, WALL_H / 2, (cursor + z2) / 2, { tag: `wallZ-end[${cursor}-${z2}]` });
  }

  _floor(x1, x2, z1, z2, mat) {
    const g = fixAOChannel(new THREE.BoxGeometry(x2 - x1, 0.1, z2 - z1));
    const m = new THREE.Mesh(g, mat);
    m.position.set((x1 + x2) / 2, -0.05, (z1 + z2) / 2);
    this.group.add(m);
    return m;
  }

  _ceiling(x1, x2, z1, z2, mat) {
    const g = fixAOChannel(new THREE.BoxGeometry(x2 - x1, 0.1, z2 - z1));
    const m = new THREE.Mesh(g, mat);
    m.position.set((x1 + x2) / 2, WALL_H + 0.05, (z1 + z2) / 2);
    this.group.add(m);
    this.wallMeshes.push(m);
    return m;
  }

  _door(wallX, doorZ, side, mat, label) {
    const pivot = new THREE.Group();
    pivot.position.set(wallX, 0, doorZ + 0.525);
    pivot.rotation.y = Math.PI / 2;
    const g = fixAOChannel(new THREE.BoxGeometry(1.0, 2.3, 0.06));
    g.translate(0.5, 1.15, 0);
    const m = new THREE.Mesh(g, mat);
    pivot.add(m);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), this.mats.metal);
    knob.position.set(0.88, 1.05, 0.07);
    pivot.add(knob);
    this.group.add(pivot);
    this.wallMeshes.push(m);

    const collider = this.addCollider(wallX - T / 2, wallX + T / 2, doorZ - 0.475, doorZ + 0.525, `door@${doorZ}`);
    const door = { pivot, mesh: m, open: false, baseYaw: Math.PI / 2, target: Math.PI / 2, collider, side };
    const inter = { door, kind: 'door', label, used: false, pos: new THREE.Vector3(wallX, 1.1, doorZ) };
    pivot.userData.item = inter;
    this.doors.push(door);
    this.interactables.push(inter);
    return door;
  }

  _toggleDoor(door) {
    door.open = !door.open;
    if (door.open) {
      door.target = door.baseYaw + 1.5 * door.side;
      const i = this.colliders.indexOf(door.collider);
      if (i >= 0) this.colliders.splice(i, 1);
    } else {
      door.target = door.baseYaw;
      if (!this.colliders.includes(door.collider)) this.colliders.push(door.collider);
    }
  }

  _window(x, y, z, ry, w = 1.4) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0b0f16, emissive: 0x9db4d4, emissiveIntensity: 0.02,
      roughness: 0.22, metalness: 0.1,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.7), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    this.group.add(m);
    this.windows.push({ mesh: m, mat });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 1.9, 0.1), this.mats.planks);
    frame.position.set(x, y, z);
    frame.rotation.y = ry;
    frame.translateZ(-0.04);
    this.group.add(frame);
  }

  _bed(x, z, ry) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(fixAOChannel(new THREE.BoxGeometry(0.95, 0.12, 2.0)), this.mats.metal);
    frame.position.y = 0.45;
    g.add(frame);
    const mattress = new THREE.Mesh(fixAOChannel(new THREE.BoxGeometry(0.9, 0.14, 1.95)), this.mats.carpet);
    mattress.position.y = 0.58;
    g.add(mattress);
    for (const [lx, lz] of [[-0.42, -0.92], [0.42, -0.92], [-0.42, 0.92], [0.42, 0.92]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.45, 8), this.mats.rustmetal);
      leg.position.set(lx, 0.225, lz);
      g.add(leg);
    }
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    this.wallMeshes.push(frame);
    const hw = (Math.abs(Math.cos(ry)) * 0.95 + Math.abs(Math.sin(ry)) * 2.0) / 2;
    const hd = (Math.abs(Math.sin(ry)) * 0.95 + Math.abs(Math.cos(ry)) * 2.0) / 2;
    this.addCollider(x - hw, x + hw, z - hd, z + hd);
    return g;
  }

  _desk(x, z, ry) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(fixAOChannel(new THREE.BoxGeometry(1.5, 0.06, 0.7)), this.mats.tablewood);
    top.position.y = 0.78;
    g.add(top);
    for (const [lx, lz] of [[-0.68, -0.28], [0.68, -0.28], [-0.68, 0.28], [0.68, 0.28]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 0.06), this.mats.tablewood);
      leg.position.set(lx, 0.39, lz);
      g.add(leg);
    }
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    this.wallMeshes.push(top);
    this.addCollider(x - 0.78, x + 0.78, z - 0.4, z + 0.4);
    return g;
  }

  _shelf(x, z, ry) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Mesh(fixAOChannel(new THREE.BoxGeometry(1.4, 0.04, 0.45)), this.mats.rustmetal);
      sh.position.y = 0.35 + i * 0.55;
      g.add(sh);
    }
    for (const lx of [-0.68, 0.68]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 0.05), this.mats.rustmetal);
      post.position.set(lx, 1.0, 0);
      g.add(post);
    }
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    this.group.add(g);
    this.wallMeshes.push(g.children[0]);
    const hw = (Math.abs(Math.cos(ry)) * 1.4 + Math.abs(Math.sin(ry)) * 0.45) / 2;
    const hd = (Math.abs(Math.sin(ry)) * 1.4 + Math.abs(Math.cos(ry)) * 0.45) / 2;
    this.addCollider(x - hw, x + hw, z - hd, z + hd);
    return { shelfY: (i) => 0.37 + i * 0.55, x, z };
  }

  _sink(x, z) {
    const basin = new THREE.Mesh(fixAOChannel(new THREE.BoxGeometry(0.55, 0.35, 0.45)), this.mats.tiles);
    basin.position.set(x, 0.82, z);
    this.group.add(basin);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.7, 8), this.mats.rustmetal);
    pipe.position.set(x, 0.35, z);
    this.group.add(pipe);
    this.wallMeshes.push(basin);
    this.addCollider(x - 0.3, x + 0.3, z - 0.25, z + 0.25);
  }

  _lamp(x, z, { swing = false } = {}) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6), this.mats.metal);
    wire.position.set(x, WALL_H - 0.275, z);
    this.group.add(wire);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x1a1608, emissive: 0xffdca8, emissiveIntensity: 0 })
    );
    bulb.position.set(x, WALL_H - 0.58, z);
    this.group.add(bulb);
    const light = new THREE.PointLight(0xffd9a0, 0, 9, 2);
    light.position.set(x, WALL_H - 0.62, z);
    this.group.add(light);
    const lamp = { bulb, light, base: 7 + Math.random() * 5, phase: Math.random() * 10, swing, x, z, on: Math.random() < 0.4 };
    this.lamps.push(lamp);
    return lamp;
  }

  build() {
    const m = this.mats;
    const HALL_X = 1.3;

    this._floor(-HALL_X, HALL_X, 0, 27, m.halltiles);
    this._ceiling(-HALL_X, HALL_X, 0, 27, m.ceiling);

    this._floor(8.7, 16, 26, 34, m.dirt);

    this._wallZ(0, 27, -HALL_X, m.plaster, [[4.0, 5.05], [10.0, 11.05], [17.0, 18.05]]);
    this._wallZ(0, 27, HALL_X, m.plaster, [[5.0, 6.05], [12.0, 13.05], [19.0, 20.05]]);

    this._wallX(-8.7, 8.7, 0, m.plaster);
    this._box(1.7, 2.5, 0.12, m.planks, 0, 1.25, 0, { tag: 'entrance-boards' });
    this._box(1.9, 0.16, 0.14, m.planks, 0, 0.75, 0, { collide: false });
    this._box(1.9, 0.16, 0.14, m.planks, 0, 1.55, 0, { collide: false });
    this._box(1.9, 0.16, 0.14, m.planks, 0, 2.15, 0, { collide: false });
    this._wallX(-HALL_X, HALL_X, 27, m.plaster, [[-0.55, 0.55]]);

    const rooms = [
      { x1: -8.7, x2: -HALL_X, z1: 2.6, z2: 6.4,  floor: m.planks, side: 'W' },
      { x1: -8.7, x2: -HALL_X, z1: 8.6, z2: 12.4, floor: m.tiles,  side: 'W' },
      { x1: -8.7, x2: -HALL_X, z1: 15.6, z2: 19.4, floor: m.planks, side: 'W' },
      { x1: HALL_X, x2: 8.7,  z1: 3.6, z2: 7.4,  floor: m.planks,   side: 'E' },
      { x1: HALL_X, x2: 8.7,  z1: 10.6, z2: 14.4, floor: m.concrete, side: 'E' },
      { x1: HALL_X, x2: 8.7,  z1: 17.6, z2: 21.4, floor: m.carpet,   side: 'E' },
    ];

    for (const r of rooms) {
      this._floor(r.x1, r.x2, r.z1, r.z2, r.floor);
      this._ceiling(r.x1, r.x2, r.z1, r.z2, m.ceiling);
      this._wallX(r.x1, r.x2, r.z1, m.plaster2);
      this._wallX(r.x1, r.x2, r.z2, m.plaster2);
      if (r.side === 'W') this._wallZ(r.z1, r.z2, r.x1, m.plaster2);
      else this._wallZ(r.z1, r.z2, r.x2, m.plaster2);
    }

    const winY = 1.9;
    this._window(-8.6, winY, 4.5, Math.PI / 2, 1.8);
    this._window(-8.6, winY, 10.5, Math.PI / 2, 1.4);
    this._window(-8.6, winY, 17.5, Math.PI / 2, 1.8);
    this._window(8.6, winY, 5.5, -Math.PI / 2, 1.8);
    this._window(8.6, winY, 12.5, -Math.PI / 2, 1.4);
    this._window(8.6, winY, 19.5, -Math.PI / 2, 1.8);

    this._door(-HALL_X, 4.5, 1, m.planks, 'Enfermaria A');
    this._door(-HALL_X, 10.5, 1, m.planks, 'Banheiro');
    this._door(-HALL_X, 17.5, 1, m.planks, 'Enfermaria B');
    this._door(HALL_X, 5.5, -1, m.planks, 'Escritório');
    this._door(HALL_X, 12.5, -1, m.metal, 'Depósito');
    this._door(HALL_X, 19.5, -1, m.planks, 'Enfermaria C');

    this.exitDoors = [this._exitDoor(-0.55, 27, 1), this._exitDoor(0.55, 27, -1)];

    this._bed(-6.0, 3.8, 0);
    this._bed(-6.0, 5.7, 0);
    this._bed(-3.4, 4.7, 0);
    this._bed(-6.0, 17.3, 0);
    this._bed(-3.6, 18.1, 0);
    this._desk(-6.6, 11.5, 0.15);
    this._sink(-2.2, 9.3);
    this._sink(-3.4, 9.3);
    this._sink(-2.2, 11.9);
    this._shelf(7.6, 12.0, Math.PI / 2);
    this._shelf(4.6, 13.9, 0);
    this._desk(6.8, 5.0, -Math.PI / 2);
    this._shelf(2.2, 6.9, 0);

    this._lamp(0, 3.2);
    this._lamp(0, 9.0);
    this._lamp(0, 15.0);
    this._lamp(0, 22.0);
    this._lamp(-5.0, 4.5, { swing: true });
    this._lamp(5.0, 12.5);

    this._buildNavGraph();
    return this;
  }

  _exitDoor(hingeX, z, side) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, z);
    const g = fixAOChannel(new THREE.BoxGeometry(0.55, 2.4, 0.09));
    g.translate(side * 0.275, 1.2, 0);
    const panel = new THREE.Mesh(g, this.mats.metal);
    pivot.add(panel);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.08), this.mats.rustmetal);
    bar.position.set(side * 0.3, 1.05, side * 0.06);
    pivot.add(bar);
    this.group.add(pivot);
    this.wallMeshes.push(panel);
    const collider = this.addCollider(
      Math.min(hingeX, hingeX + side * 0.55), Math.max(hingeX, hingeX + side * 0.55),
      z - 0.08, z + 0.08
    );
    return { pivot, open: false, baseYaw: 0, target: 0, side, collider };
  }

  openExit() {
    for (const d of this.exitDoors) {
      d.open = true;
      d.target = -d.side * 1.7;
      const i = this.colliders.indexOf(d.collider);
      if (i >= 0) this.colliders.splice(i, 1);
    }
  }

  resetDoors() {
    for (const d of this.doors) {
      d.open = false;
      d.target = d.baseYaw;
      d.pivot.rotation.y = d.baseYaw;
      if (!this.colliders.includes(d.collider)) this.colliders.push(d.collider);
    }
    for (const d of this.exitDoors) {
      d.open = false;
      d.target = d.baseYaw;
      d.pivot.rotation.y = d.baseYaw;
      if (!this.colliders.includes(d.collider)) this.colliders.push(d.collider);
    }
  }

  _buildNavGraph() {
    const N = [
      { id: 'c1',  x: 0,   z: 2.0 },
      { id: 'c2',  x: 0,   z: 7.0 },
      { id: 'c3',  x: 0,   z: 12.0 },
      { id: 'c4',  x: 0,   z: 17.0 },
      { id: 'c5',  x: 0,   z: 22.0 },
      { id: 'c6',  x: 0,   z: 25.8 },
      { id: 'wardA',  x: -5.0, z: 4.5 },
      { id: 'bath',   x: -5.0, z: 10.5 },
      { id: 'wardB',  x: -5.0, z: 17.5 },
      { id: 'office', x: 5.0,  z: 5.5 },
      { id: 'storage',x: 5.0,  z: 12.5 },
      { id: 'wardC',  x: 5.0,  z: 19.5 },
    ];
    const E = [
      ['c1','c2'],['c2','c3'],['c3','c4'],['c4','c5'],['c5','c6'],
      ['c2','wardA'],['c3','bath'],['c4','wardB'],
      ['c2','office'],['c3','storage'],['c4','wardC'],
    ];
    this.navNodes = N;
    for (const n of N) this.navEdges.set(n.id, []);
    for (const [a, b] of E) {
      this.navEdges.get(a).push(b);
      this.navEdges.get(b).push(a);
    }
  }

  nearestNode(pos) {
    let best = null, bd = Infinity;
    for (const n of this.navNodes) {
      const d = (n.x - pos.x) ** 2 + (n.z - pos.z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  pathTo(fromPos, toId) {
    const start = this.nearestNode(fromPos);
    if (!start) return [];
    const prev = new Map();
    const q = [start.id];
    const seen = new Set([start.id]);
    while (q.length) {
      const cur = q.shift();
      if (cur === toId) break;
      for (const nb of this.navEdges.get(cur) || []) {
        if (!seen.has(nb)) { seen.add(nb); prev.set(nb, cur); q.push(nb); }
      }
    }
    if (!seen.has(toId)) return [];
    const path = [];
    let cur = toId;
    while (cur !== start.id) { path.unshift(this.navNodes.find(n => n.id === cur)); cur = prev.get(cur); }
    path.unshift(start);
    return path;
  }

  nodeById(id) { return this.navNodes.find(n => n.id === id); }
}
