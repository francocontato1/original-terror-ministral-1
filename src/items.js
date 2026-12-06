import * as THREE from 'three';

export function createItems(level, mats, audio) {
  const items = [];
  const notes = [];

  function fuse(x, y, z) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 10), new THREE.MeshStandardMaterial({ color: 0x7a1010, roughness: 0.5 }));
    body.rotation.z = Math.PI / 2;
    g.add(body);
    for (const sx of [-0.065, 0.065]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), mats.metal);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx;
      g.add(cap);
    }
    g.position.set(x, y, z);
    level.group.add(g);
    const item = { kind: 'fuse', mesh: g, id: 'fuse', label: 'Pegar fusível', used: false, pos: new THREE.Vector3(x, y, z) };
    g.userData.item = item;
    items.push(item);
    level.interactables.push(item);
    return item;
  }

  function battery(x, y, z) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 10), new THREE.MeshStandardMaterial({ color: 0x1d2b1d, roughness: 0.4, metalness: 0.3 }));
    g.add(body);
    const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), mats.metal);
    nub.position.y = 0.048;
    g.add(nub);
    g.position.set(x, y, z);
    g.rotation.z = Math.PI / 2;
    level.group.add(g);
    const item = { kind: 'battery', mesh: g, id: 'battery', label: 'Pegar pilhas', used: false, pos: new THREE.Vector3(x, y, z) };
    g.userData.item = item;
    items.push(item);
    level.interactables.push(item);
    return item;
  }

  function note(x, y, z, ry, title, text) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 340;
    const c = canvas.getContext('2d');
    c.fillStyle = '#cfc7b0';
    c.fillRect(0, 0, 256, 340);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(90,75,50,${Math.random() * 0.06})`;
      c.fillRect(Math.random() * 256, Math.random() * 340, 2, 2);
    }
    c.fillStyle = '#2a241a';
    c.font = 'bold 20px serif';
    c.fillText(title, 16, 40);
    c.font = '15px serif';
    const words = text.split(' ');
    let line = '', ly = 70;
    for (const w of words) {
      if ((line + w).length > 30) { c.fillText(line, 16, ly); line = w + ' '; ly += 22; }
      else line += w + ' ';
    }
    c.fillText(line, 16, ly);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.28),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.rotation.set(-Math.PI / 2 + 0.12, ry, Math.random() * 0.4 - 0.2, 'YXZ');
    level.group.add(m);
    const item = { kind: 'note', mesh: m, id: 'note', label: 'Ler papel', used: false, pos: new THREE.Vector3(x, y, z), text, title };
    m.userData.item = item;
    items.push(item);
    level.interactables.push(item);
    notes.push(item);
    return item;
  }

  function fusebox(x, y, z, ry) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.14), mats.metal);
    g.add(box);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.54, 0.02), mats.rustmetal);
    door.position.set(-0.22, 0, 0.08);
    door.rotation.y = 0.9;
    g.add(door);
    this.slotLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2200, emissiveIntensity: 1.4 })
    );
    this.slotLight.position.set(0.12, 0.18, 0.08);
    g.add(this.slotLight);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    level.group.add(g);
    const item = { kind: 'fusebox', mesh: g, id: 'fusebox', label: 'Ligar gerador', used: false, pos: new THREE.Vector3(x, y, z) };
    g.userData.item = item;
    items.push(item);
    level.interactables.push(item);
    item.slotLight = this.slotLight;
    return item;
  }

  return { fuse, battery, note, fusebox, items };
}
