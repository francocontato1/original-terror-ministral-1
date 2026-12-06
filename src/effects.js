import * as THREE from 'three';

export class Effects {
  constructor(scene, level, audio, mats) {
    this.scene = scene;
    this.level = level;
    this.audio = audio;
    this.nextThunder = 4 + Math.random() * 8;
    this.nextEvent = 10 + Math.random() * 15;
    this.flashTimer = 0;
    this.flashLights = [];

    this.ambient = new THREE.AmbientLight(0x1a2030, 0.16);
    scene.add(this.ambient);
    this.stormLight = new THREE.DirectionalLight(0xcfe0ff, 0);
    this.stormLight.position.set(3, 10, 12);
    scene.add(this.stormLight);
    for (const w of level.windows) {
      const l = new THREE.PointLight(0xbfd4ff, 0, 7, 2);
      w.mesh.getWorldPosition(l.position);
      scene.add(l);
      this.flashLights.push({ light: l, base: l.position.clone() });
    }

    this._makeDust();
  }

  _makeDust() {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 1] = 0.3 + Math.random() * 2.4;
      positions[i * 3 + 2] = Math.random() * 26;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const c = canvas.getContext('2d');
    const grad = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,250,240,0.85)');
    grad.addColorStop(0.4, 'rgba(255,250,240,0.25)');
    grad.addColorStop(1, 'rgba(255,250,240,0)');
    c.fillStyle = grad;
    c.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(canvas);

    this.dustMat = new THREE.PointsMaterial({
      size: 0.028, map: tex, transparent: true, opacity: 0.5,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.dust.userData.base = positions.slice();
    this.scene.add(this.dust);
  }

  update(dt, player, time) {
    const pos = this.dust.geometry.attributes.position;
    const base = this.dust.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      pos.array[ix] = base[ix] + Math.sin(time * 0.12 + i * 1.7) * 0.35;
      pos.array[ix + 1] = base[ix + 1] + Math.sin(time * 0.09 + i * 2.3) * 0.18;
      pos.array[ix + 2] = base[ix + 2] + Math.cos(time * 0.1 + i * 0.9) * 0.3;
    }
    pos.needsUpdate = true;
    this.dustMat.opacity = 0.28 + Math.min(player.flash.intensity / 95, 1) * 0.3;

    this.nextThunder -= dt;
    if (this.nextThunder <= 0) {
      this.nextThunder = 7 + Math.random() * 16;
      this.flashTimer = 0.55;
      const dist = 0.3 + Math.random() * 0.9;
      setTimeout(() => this.audio.thunder(dist), (300 + dist * 2200));
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      const f = this.flashTimer;
      const bolt = (Math.sin(f * 60) > 0.1 ? 1 : 0.3) * Math.min(f / 0.15, 1) * (Math.random() > 0.1 ? 1 : 0.2);
      this.stormLight.intensity = bolt * 3.2;
      this.ambient.intensity = 0.16 + bolt * 0.5;
      for (const fl of this.flashLights) fl.light.intensity = bolt * 22;
      for (const w of this.level.windows) w.mat.emissiveIntensity = 0.02 + bolt * 5;
    } else {
      this.stormLight.intensity = 0;
      this.ambient.intensity = 0.16;
      for (const fl of this.flashLights) fl.light.intensity = 0;
      for (const w of this.level.windows) w.mat.emissiveIntensity = 0.02;
    }

    for (const lamp of this.level.lamps) {
      if (!lamp.on) { lamp.light.intensity = 0; lamp.bulb.material.emissiveIntensity = 0; continue; }
      let i = 1;
      const n = Math.sin(time * 13 + lamp.phase) * Math.sin(time * 7.3 + lamp.phase * 2.7) * Math.sin(time * 29.7 + lamp.phase);
      if (n > 0.55) i = 0.1;
      else if (n > 0.3) i = 0.55;
      const base = lamp.base * i;
      if (lamp.swing) {
        const a = Math.sin(time * 1.1 + lamp.phase) * 0.35;
        lamp.light.position.x = lamp.x + a * 0.5;
        lamp.light.position.y = 3.0 - 0.62 - Math.abs(a) * 0.1;
        lamp.bulb.position.x = lamp.x + a * 0.55;
        lamp.bulb.position.y = 3.0 - 0.58 - Math.abs(a) * 0.08;
      }
      lamp.light.intensity = base;
      lamp.bulb.material.emissiveIntensity = 2.2 * i;
    }

    this.nextEvent -= dt;
    if (this.nextEvent <= 0) {
      this.nextEvent = 14 + Math.random() * 22;
      this._randomEvent(player);
    }
  }

  _randomEvent(player) {
    const r = Math.random();
    const far = this.level.navNodes[Math.floor(Math.random() * this.level.navNodes.length)];
    const pos = new THREE.Vector3(far.x, 1.2, far.z);
    if (r < 0.3) {
      this.audio.knock(pos);
    } else if (r < 0.5) {
      this.audio.playBuffer('door_handle', { gain: 0.3, rate: 0.85 + Math.random() * 0.2, pos });
    } else if (r < 0.68) {
      this.audio.whisper();
    } else if (r < 0.8) {
      this.audio.babyCry(pos);
    } else if (r < 0.92) {
      this.audio.playBuffer('dull_thud', { gain: 0.55, rate: 0.5, when: 0.2 });
      this.audio.playBuffer('dull_thud', { gain: 0.4, rate: 0.45, when: 0.8 });
    } else {
      this.audio.staticBurst(0.15);
    }
  }
}
