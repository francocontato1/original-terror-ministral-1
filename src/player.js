import * as THREE from 'three';

const EYE = 1.68;
const RADIUS = 0.32;
const WALK = 2.3;
const RUN = 4.4;
const CROUCH = 1.1;

export class Player {
  constructor(camera, level, audio) {
    this.camera = camera;
    this.level = level;
    this.audio = audio;
    this.pos = new THREE.Vector3(0, EYE, 1.2);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.pitch = 0;
    this.crouching = false;
    this.running = false;
    this.keys = {};
    this.bobPhase = 0;
    this.stepAccum = 0;
    this.battery = 1.0;
    this.flashOn = true;
    this.frozen = false;
    this.noise = 0;
    this.breathT = 0;

    this.headGroup = new THREE.Group();
    camera.add(this.headGroup);

    this.flash = new THREE.SpotLight(0xfff2dc, 0, 26, 0.46, 0.5, 1.5);
    this.flash.castShadow = true;
    this.flash.shadow.mapSize.set(1024, 1024);
    this.flash.shadow.camera.near = 0.2;
    this.flash.shadow.camera.far = 26;
    this.flash.shadow.bias = -0.0004;
    this.flashTarget = new THREE.Object3D();
    this.headGroup.add(this.flash);
    this.headGroup.add(this.flashTarget);
    this.flash.target = this.flashTarget;
    this.flashTarget.position.set(0, 0, -4);

    this.flashPos = new THREE.Vector3(0.16, -0.18, -0.1);
    this.flash.position.copy(this.flashPos);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 7, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff4e0, transparent: true, opacity: 0.028,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 0, -3.4);
    this.cone = cone;
    this.headGroup.add(cone);
  }

  reset() {
    this.pos.set(0, EYE, 1.2);
    this.yaw = Math.PI; this.pitch = 0;
    this.battery = 1.0;
    this.flashOn = true;
    this.frozen = false;
    this.vel.set(0, 0, 0);
  }

  onMouseMove(dx, dy, sens = 0.0021) {
    if (this.frozen) return;
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch));
  }

  toggleFlash() {
    if (this.battery <= 0) return;
    this.flashOn = !this.flashOn;
    this.audio.playBuffer('door_clasp', { gain: 0.12, rate: 1.6, filterFreq: 2400 });
  }

  update(dt, fear) {
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);

    let ix = 0, iz = 0;
    if (!this.frozen) {
      if (this.keys['KeyW']) iz += 1;
      if (this.keys['KeyS']) iz -= 1;
      if (this.keys['KeyA']) ix -= 1;
      if (this.keys['KeyD']) ix += 1;
    }
    this.crouching = !this.frozen && !!this.keys['KeyC'];
    const wantRun = !!this.keys['ShiftLeft'] && !this.crouching && (ix !== 0 || iz !== 0);
    this.running = wantRun;

    const speed = this.crouching ? CROUCH : (wantRun ? RUN : WALK);
    const move = new THREE.Vector3()
      .addScaledVector(forward, iz)
      .addScaledVector(right, ix);
    if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);

    this.vel.lerp(move, 1 - Math.exp(-dt * 10));

    this._moveWithCollision(dt);

    const moving = this.vel.length() > 0.4;
    if (moving) {
      this.stepAccum += this.vel.length() * dt;
      const stride = this.running ? 1.9 : (this.crouching ? 1.4 : 1.55);
      if (this.stepAccum > stride) {
        this.stepAccum = 0;
        const onWood = this._isOnWood();
        this.audio.footstep(this.running, onWood);
        this.noise = this.running ? 1.0 : (this.crouching ? 0.15 : 0.5);
      }
    }
    this.noise = Math.max(this.noise * Math.exp(-dt * 2.2), moving ? 0.06 : 0.015);

    this.bobPhase += this.vel.length() * dt * (this.running ? 2.6 : 2.1);
    const bobY = Math.sin(this.bobPhase * 2) * 0.028 * Math.min(this.vel.length() / WALK, 1.3);
    const bobX = Math.cos(this.bobPhase) * 0.02 * Math.min(this.vel.length() / WALK, 1.3);
    this.breathT += dt * (0.9 + fear * 1.6);
    const breathY = Math.sin(this.breathT * 1.4) * 0.006 * (1 + fear * 3);

    const eyeTarget = this.crouching ? EYE - 0.55 : EYE;
    this.pos.y += (eyeTarget - this.pos.y) * Math.min(dt * 8, 1);

    this.camera.position.set(this.pos.x + bobX, this.pos.y + bobY + breathY, this.pos.z);

    const e = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(e);
    const rollAmt = Math.sin(this.bobPhase) * 0.004 + (this.keys['KeyA'] ? 0.006 : 0) - (this.keys['KeyD'] ? 0.006 : 0);
    this.camera.rotateZ(rollAmt);

    if (this.flashOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - dt / 150);
      if (this.battery <= 0) this.flashOn = false;
    }
    const lowBat = this.battery < 0.22;
    const flick = lowBat
      ? (Math.random() < 0.06 ? 0.15 : (0.75 + Math.sin(performance.now() * 0.02) * 0.25))
      : 1;
    const targetI = this.flashOn && this.battery > 0 ? 85 * flick : 0;
    this.flash.intensity += (targetI - this.flash.intensity) * Math.min(dt * 14, 1);
    this.cone.material.opacity = this.flash.intensity > 1 ? 0.026 * (lowBat ? flick : 1) : 0;

    const sway = performance.now() * 0.0011;
    this.flash.position.x = this.flashPos.x + Math.sin(sway * 0.9) * 0.012;
    this.flash.position.y = this.flashPos.y + Math.sin(sway * 1.3) * 0.01 - bobY * 0.5;
    this.flashTarget.position.x = Math.sin(sway * 0.6) * 0.25;
    this.flashTarget.position.y = Math.sin(sway * 0.8) * 0.2;
  }

  _isOnWood() {
    const x = this.pos.x, z = this.pos.z;
    const planks = [
      [-8.7, -1.3, 2.6, 6.4],
      [-8.7, -1.3, 15.6, 19.4],
      [1.3, 8.7, 3.6, 7.4],
    ];
    return planks.some(([x1, x2, z1, z2]) => x >= x1 && x <= x2 && z >= z1 && z <= z2);
  }

  _moveWithCollision(dt) {
    const p = this.pos;
    const nx = p.x + this.vel.x * dt;
    const nz = p.z + this.vel.z * dt;
    const r = RADIUS;
    let canX = true, canZ = true;
    for (const c of this.level.colliders) {
      if (nx + r > c.minX && nx - r < c.maxX && p.z + r > c.minZ && p.z - r < c.maxZ) canX = false;
      if (p.x + r > c.minX && p.x - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) canZ = false;
    }
    if (canX) p.x = nx; else this.vel.x = 0;
    if (canZ) p.z = nz; else this.vel.z = 0;
  }
}
