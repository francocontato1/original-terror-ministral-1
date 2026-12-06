import * as THREE from 'three';

const WALK_SPEED = 1.7;
const HUNT_SPEED = 3.6;

export class Monster {
  constructor(scene, level, mats, audio) {
    this.scene = scene;
    this.level = level;
    this.audio = audio;
    this.state = 'dormant';
    this.pos = new THREE.Vector3(0, 0, 24);
    this.target = new THREE.Vector3();
    this.path = [];
    this.pathIdx = 0;
    this.speed = WALK_SPEED;
    this.lastSeen = 0;
    this.stepAccum = 0;
    this.attackTimer = 0;
    this.twitchT = 0;
    this.active = false;

    this.group = new THREE.Group();
    this._buildBody();
    this.group.visible = false;
    scene.add(this.group);
  }

  _buildBody() {
    const skin = this.level.mats.monsterSkin;
    const g = this.group;

    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.12, 6, 12), skin);
    pelvis.position.y = 0.95;
    g.add(pelvis);

    this.spine = new THREE.Group();
    this.spine.position.y = 1.02;
    g.add(this.spine);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.5, 8, 14), skin);
    torso.position.y = 0.28;
    torso.scale.set(0.82, 1, 0.62);
    this.spine.add(torso);

    const ribs = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.3, 6, 10), skin);
    ribs.position.set(0.02, 0.42, 0.03);
    ribs.scale.set(0.75, 1, 0.5);
    this.spine.add(ribs);

    this.headPivot = new THREE.Group();
    this.headPivot.position.y = 0.62;
    this.spine.add(this.headPivot);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 8), skin);
    neck.position.y = 0.03;
    this.headPivot.add(neck);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), skin);
    skull.position.y = 0.16;
    skull.scale.set(0.85, 1.18, 0.92);
    this.headPivot.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.08), skin);
    jaw.position.set(0, 0.075, 0.055);
    jaw.rotation.x = 0.25;
    this.headPivot.add(jaw);
    for (const sx of [-0.038, 0.038]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), this.level.mats.eye);
      eye.position.set(sx, 0.185, 0.085);
      this.headPivot.add(eye);
    }

    this.arms = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.17, 0.5, 0);
      this.spine.add(shoulder);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.34, 6, 10), skin);
      upper.position.y = -0.2;
      shoulder.add(upper);
      const fore = new THREE.Group();
      fore.position.y = -0.4;
      shoulder.add(fore);
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.34, 6, 10), skin);
      forearm.position.y = -0.2;
      fore.add(forearm);
      const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.1, 6, 8), skin);
      hand.position.y = -0.44;
      hand.scale.set(0.7, 1, 0.5);
      fore.add(hand);
      this.arms.push({ shoulder, fore });
    }

    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, 0.95, 0);
      g.add(hip);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.4, 6, 10), skin);
      thigh.position.y = -0.24;
      hip.add(thigh);
      const shin = new THREE.Group();
      shin.position.y = -0.5;
      hip.add(shin);
      const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.4, 6, 10), skin);
      sh.position.y = -0.24;
      shin.add(sh);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.2), skin);
      foot.position.set(0, -0.5, 0.05);
      shin.add(foot);
      this.legs.push({ hip, shin });
    }
  }

  spawnFarFrom(playerPos) {
    const nodes = this.level.navNodes;
    let best = nodes[0], bd = -1;
    for (const n of nodes) {
      const d = (n.x - playerPos.x) ** 2 + (n.z - playerPos.z) ** 2;
      if (d > bd) { bd = d; best = n; }
    }
    this.pos.set(best.x, 0, best.z);
    this.group.visible = true;
    this.active = true;
    this.state = 'wander';
    this._pickWanderTarget();
  }

  _pickWanderTarget() {
    const n = this.level.navNodes[Math.floor(Math.random() * this.level.navNodes.length)];
    this.path = this.level.pathTo(this.pos, n.id);
    this.pathIdx = 0;
  }

  hearNoise(playerPos, noiseLevel) {
    if (!this.active || this.state === 'hunting') return;
    const d = this.pos.distanceTo(playerPos);
    const hearing = 8 * noiseLevel;
    if (d < hearing) {
      this.state = 'investigate';
      this.target.copy(playerPos);
      this.path = this.level.pathTo(this.pos, this.level.nearestNode(playerPos).id);
      this.pathIdx = 0;
      this.speed = WALK_SPEED * 1.25;
      this.audio.playBuffer('door_handle', { gain: 0.25, rate: 0.8, pos: this.pos.clone().setY(1.5) });
    }
  }

  update(dt, player, fearRef, time) {
    if (!this.active) return;
    const pPos = player.pos;

    const canSee = this._checkSight(player);
    if (canSee && (this.state === 'wander' || this.state === 'investigate' || this.state === 'hunting')) {
      if (this.state !== 'hunting') {
        this.state = 'hunting';
        this.audio.growl(this.pos.clone().setY(1.5));
        this.audio.staticBurst(0.25);
        if (fearRef) fearRef.jump(0.5);
      }
      this.lastSeen = time;
      this.target.copy(pPos);
    }

    if (this.state === 'hunting') {
      this.speed = HUNT_SPEED;
      if (time - this.lastSeen > 10) {
        this.state = 'wander';
        this._pickWanderTarget();
      } else {
        const distToPlayer = Math.hypot(this.pos.x - pPos.x, this.pos.z - pPos.z);
        if (distToPlayer < 3.5) {
          this.path = [];
          this.target.copy(pPos);
        } else if (this.path.length === 0 || this.pathIdx >= this.path.length) {
          this.path = this.level.pathTo(this.pos, this.level.nearestNode(pPos).id);
          this.pathIdx = 0;
        }
      }
    }

    let dest = null;
    if (this.state === 'hunting' && Math.hypot(this.pos.x - pPos.x, this.pos.z - pPos.z) < 3.5) {
      dest = this.target;
    } else if (this.path.length > 0 && this.pathIdx < this.path.length) {
      const node = this.path[this.pathIdx];
      dest = new THREE.Vector3(node.x, 0, node.z);
      if (new THREE.Vector2(this.pos.x - dest.x, this.pos.z - dest.z).length() < 0.5) {
        this.pathIdx++;
      }
    } else if (this.state === 'wander' || this.state === 'investigate') {
      if (this.state === 'investigate' && this.pos.distanceTo(this.target) < 1.2) {
        this.state = 'wander';
        this.speed = WALK_SPEED;
      }
      if (!this.target || this.pos.distanceTo(this.target) < 1.0) {
        this._pickWanderTarget();
        if (this.path.length === 0) this.speed = WALK_SPEED;
      }
      dest = this.target;
    }

    if (dest) {
      const dir = new THREE.Vector3(dest.x - this.pos.x, 0, dest.z - this.pos.z);
      const dist = dir.length();
      if (dist > 0.05) {
        dir.normalize();
        const step = this.speed * dt;
        const nx = this.pos.x + dir.x * step;
        const nz = this.pos.z + dir.z * step;
        if (!this._blocked(nx, nz)) {
          this.pos.x = nx; this.pos.z = nz;
        } else if (!this._blocked(nx, this.pos.z)) {
          this.pos.x = nx;
        } else if (!this._blocked(this.pos.x, nz)) {
          this.pos.z = nz;
        } else {
          this.path = [];
          this._pickWanderTarget();
        }
        const targetYaw = Math.atan2(dir.x, dir.z);
        let dy = targetYaw - this.group.rotation.y;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.group.rotation.y += dy * Math.min(dt * 5, 1);
      }
      this.stepAccum += this.speed * dt;
      if (this.stepAccum > 1.1) {
        this.stepAccum = 0;
        this.audio.playBuffer('dull_thud', {
          gain: this.state === 'hunting' ? 0.5 : 0.3,
          rate: 0.55 + Math.random() * 0.15,
          pos: this.pos.clone().setY(0.1),
        });
      }
    }

    const distToPlayer = Math.hypot(this.pos.x - pPos.x, this.pos.z - pPos.z);
    if (distToPlayer < 1.15) {
      return 'caught';
    }

    this._animate(dt, time);
    this.group.position.copy(this.pos);
  }

  _blocked(x, z) {
    const r = 0.3;
    for (const c of this.level.colliders) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
    }
    return false;
  }

  _checkSight(player) {
    const eyePos = this.pos.clone().setY(1.6);
    const camPos = player.pos.clone();
    const dir = camPos.clone().sub(eyePos);
    const dist = dir.length();
    if (dist > 16) return false;
    dir.normalize();
    const fwd = new THREE.Vector3(Math.sin(this.group.rotation.y), 0, Math.cos(this.group.rotation.y));
    if (dir.dot(fwd) < 0.25 && dist > 2.5) return false;
    this._ray.set(eyePos, dir);
    this._ray.far = dist - 0.3;
    const hits = this._ray.intersectObjects(this.level.wallMeshes, false);
    return hits.length === 0;
  }

  _animate(dt, time) {
    const hunting = this.state === 'hunting';
    const s = time * (hunting ? 9 : 4.5);
    this.legs[0].hip.rotation.x = Math.sin(s) * 0.5;
    this.legs[1].hip.rotation.x = Math.sin(s + Math.PI) * 0.5;
    this.legs[0].shin.rotation.x = Math.max(0, Math.sin(s + 0.6)) * 0.7;
    this.legs[1].shin.rotation.x = Math.max(0, Math.sin(s + Math.PI + 0.6)) * 0.7;
    this.arms[0].shoulder.rotation.x = Math.sin(s + Math.PI) * 0.35 - 0.1;
    this.arms[1].shoulder.rotation.x = Math.sin(s) * 0.35 - 0.1;
    this.arms[0].fore.rotation.x = -0.35 - Math.sin(s) * 0.15;
    this.arms[1].fore.rotation.x = -0.35 - Math.sin(s + Math.PI) * 0.15;
    this.spine.rotation.x = hunting ? 0.35 : 0.14;
    this.spine.rotation.z = Math.sin(s * 0.5) * 0.04;

    this.twitchT -= dt;
    if (this.twitchT <= 0) {
      this.twitchT = 0.4 + Math.random() * (hunting ? 1.2 : 3.5);
      this.headPivot.rotation.z = (Math.random() - 0.5) * 0.9;
      this.headPivot.rotation.x = (Math.random() - 0.5) * 0.4;
    } else {
      this.headPivot.rotation.z *= Math.exp(-dt * 6);
    }
  }
}

Object.assign(Monster.prototype, {
  _ray: new THREE.Raycaster(),
});
