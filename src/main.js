import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { Level } from './level.js';
import { Player } from './player.js';
import { Monster } from './monster.js';
import { Effects } from './effects.js';
import { createComposer } from './postfx.js';
import { AudioEngine } from './audio.js';
import { createItems } from './items.js';

const QUALITY = {
  baixa: { pixelRatio: 0.75, shadows: false },
  media: { pixelRatio: 1, shadows: true },
  alta:  { pixelRatio: 1.5, shadows: true },
};

class Game {
  constructor() {
    this.state = 'loading';
    this.audio = new AudioEngine();
    this.fear = 0;
    this.fearPulse = 0;
    this.fuses = 0;
    this.powerOn = false;
    this.time = 0;
    this.heartTimer = 0;
    this.monsterSpeedBonus = 0;
    this.deathTimer = 0;
    this.quality = 'media';
  }

  async init() {
    const canvas = document.getElementById('game');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030408);
    this.scene.fog = new THREE.FogExp2(0x04050a, 0.052);

    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 60);
    this.scene.add(this.camera);

    const loader = new THREE.TextureLoader();
    const mats = createMaterials(loader);
    this.level = new Level(this.scene, mats);
    this.level.build();
    this.player = new Player(this.camera, this.level, this.audio);
    this.monster = new Monster(this.scene, this.level, mats, this.audio);
    this.effects = new Effects(this.scene, this.level, this.audio, mats);
    this.items = createItems(this.level, mats, this.audio);
    this._placeItems();

    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * q.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.player.flash.castShadow = q.shadows;
    this.composer = createComposer(this.renderer, this.scene, this.camera);

    addEventListener('resize', () => this._resize());
    this._bindInput();
    this._bindUI();

    document.getElementById('loading').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
    this.state = 'menu';

    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _placeItems() {
    const it = this.items;
    it.fuse(-2.2, 1.02, 9.3);
    it.fuse(4.6, 1.47, 13.9);
    it.fuse(-2.6, 0.05, 18.4);
    it.battery(-0.9, 0.05, 2.6);
    it.battery(6.9, 0.85, 5.1);
    it.battery(-6.2, 0.05, 17.4);
    it.battery(0.9, 0.05, 24.4);
    it.note(-6.5, 0.03, 4.9, 0.4, 'REGISTRO 07',
      'O paciente 13 não dorme. Ele espera a luz apagar. Se ouvir passos molhados, NÃO corra. Ele corre melhor que você.');
    it.note(6.6, 0.82, 4.9, -0.5, 'ORDEM DE SERVIÇO',
      'Fusíveis do quadro principal queimados de novo. Precisamos de 3 para ligar o gerador e abrir a saída. Não saia do corredor depois das 22h.');
    it.note(-3.3, 0.03, 11.9, 1.2, 'RASURADO',
      'ele está no corredor ele está no corredor ele está no corredor ele está');
    this.fusebox = it.fusebox(1.18, 1.5, 7.6, -Math.PI / 2);
  }

  _bindInput() {
    addEventListener('keydown', (e) => {
      this.player.keys[e.code] = true;
      if (e.code === 'KeyF') this.player.toggleFlash();
      if (e.code === 'KeyE') {
        if (this.state === 'reading') {
          const btn = document.querySelector('.note-close');
          if (btn) btn.click();
        } else {
          this._interact();
        }
      }
    });
    addEventListener('keyup', (e) => { this.player.keys[e.code] = false; });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) this.player.onMouseMove(e.movementX, e.movementY);
    });
    document.addEventListener('pointerlockchange', () => {
      if (!document.pointerLockElement && this.state === 'playing') this._pause();
    });
  }

  _bindUI() {
    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-quality]').forEach(b => b.classList.remove('sel'));
        btn.classList.add('sel');
        this.quality = btn.dataset.quality;
      });
    });
    document.getElementById('btn-start').addEventListener('click', () => this._start());
    document.getElementById('btn-resume').addEventListener('click', () => this._resume());
    document.getElementById('btn-restart').addEventListener('click', () => this._restart());
    document.getElementById('btn-again').addEventListener('click', () => this._restart());
  }

  async _start() {
    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * q.pixelRatio);
    this.player.flash.castShadow = q.shadows;
    if (!this.audio.ready) {
      const bar = document.getElementById('load-bar-fill');
      document.getElementById('menu').classList.add('hidden');
      document.getElementById('loading').classList.remove('hidden');
      document.getElementById('game').requestPointerLock();
      await this.audio.init((p) => { bar.style.width = (p * 100).toFixed(0) + '%'; });
      document.getElementById('loading').classList.add('hidden');
    }
    this.audio.resume();
    this.audio.startAmbience();
    this.state = 'playing';
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('objective').textContent = 'Objetivo: encontre 3 fusíveis e ligue o gerador no escritório';
    document.getElementById('overlay').classList.add('hidden');
    document.getElementById('game').requestPointerLock();
  }

  _pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.getElementById('overlay').classList.remove('hidden');
    document.getElementById('pause-menu').classList.remove('hidden');
    document.getElementById('death-menu').classList.add('hidden');
    document.getElementById('win-menu').classList.add('hidden');
  }

  _resume() {
    this.state = 'playing';
    document.getElementById('overlay').classList.add('hidden');
    document.getElementById('game').requestPointerLock();
  }

  _restart() {
    this.state = 'playing';
    this.fear = 0;
    this.fearPulse = 0;
    this.fuses = 0;
    this.powerOn = false;
    this.monsterSpeedBonus = 0;
    this.player.reset();
    this.monster.active = false;
    this.monster.group.visible = false;
    this.monster.state = 'dormant';
    this.level.resetDoors();
    for (const item of this.items.items) {
      item.used = false;
      item.mesh.visible = true;
    }
    this.fusebox.slotLight.material.emissive.set(0xff2200);
    this.composer.horror.uniforms.uFade.value = 1;
    this.audio.killAllLoops();
    this.audio.startAmbience();
    this.audio.setFear(0);
    document.getElementById('overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('objective').textContent = 'Objetivo: encontre 3 fusíveis e ligue o gerador no escritório';
    this.audio.startAmbience();
    document.getElementById('game').requestPointerLock();
  }

  _interact() {
    if (this.state !== 'playing') return;
    const hit = this._raycastInteract();
    if (!hit) return;
    const item = hit.userData.item;
    if (!item || item.used) return;

    if (item.kind === 'door') {
      this.level._toggleDoor(item.door);
      this.audio.playBuffer('door_squeak', { gain: 0.4, rate: 0.9 + Math.random() * 0.3, pos: item.pos.clone() });
      return;
    }
    if (item.kind === 'fuse') {
      item.used = true;
      item.mesh.visible = false;
      this.fuses++;
      this.monsterSpeedBonus = this.fuses * 0.45;
      this.audio.playBuffer('dull_thud', { gain: 0.3, rate: 1.4 });
      this._updateObjective(`Fusíveis: ${this.fuses}/3 — leve ao quadro no escritório`);
      if (this.fuses === 1 && !this.monster.active) {
        this.monster.spawnFarFrom(this.player.pos);
        this.monster.speed += this.monsterSpeedBonus;
        this.audio.babyCry(new THREE.Vector3(0, 1.5, 24));
        this.audio.whisper();
      }
      if (this.fuses >= 3) {
        this._updateObjective('Fusíveis: 3/3 — ligue o gerador no quadro do escritório');
      }
      return;
    }
    if (item.kind === 'battery') {
      item.used = true;
      item.mesh.visible = false;
      this.player.battery = Math.min(1, this.player.battery + 0.5);
      this.audio.playBuffer('door_clasp', { gain: 0.2, rate: 1.8, filterFreq: 3000 });
      return;
    }
    if (item.kind === 'note') {
      this._showNote(item);
      return;
    }
    if (item.kind === 'fusebox') {
      if (this.fuses < 3) {
        this._updateObjective(`Faltam ${3 - this.fuses} fusível(is). Procure nos quartos.`);
        this.audio.staticBurst(0.2);
        return;
      }
      if (!this.powerOn) {
        this.powerOn = true;
        item.slotLight.material.emissive.set(0x22ff44);
        this.audio.playBuffer('door_springlock', { gain: 0.5, rate: 1.1 });
        this.audio.staticBurst(0.5);
        for (const lamp of this.level.lamps) lamp.on = true;
        this._updateObjective('Gerador ligado. CORRA para a saída no fim do corredor!');
        this.monster.hearNoise(this.player.pos, 2.0);
        if (this.monster.active) {
          this.monster.state = 'investigate';
          this.monster.target.copy(this.player.pos);
          this.monster.path = this.level.pathTo(this.monster.pos, this.level.nearestNode(this.player.pos).id);
          this.monster.pathIdx = 0;
          this.monster.speed = 3.2 + this.monsterSpeedBonus;
        }
      }
      return;
    }
  }

  _interactExit() {
    if (this.state !== 'playing') return;
    if (this.powerOn && !this.level.exitDoors[0].open) {
      this.level.openExit();
      this.audio.playBuffer('door_clasp', { gain: 0.7, rate: 0.8, pos: new THREE.Vector3(0, 1.2, 27) });
      this.audio.playBuffer('door_springlock', { gain: 0.5, rate: 0.9, pos: new THREE.Vector3(0, 1.2, 27) });
      this._updateObjective('FUJA!');
    }
  }

  _showNote(item) {
    const v = document.getElementById('note-view');
    v.querySelector('.note-text').textContent = item.text;
    v.querySelector('.note-title').textContent = item.title || '';
    v.classList.remove('hidden');
    this.state = 'reading';
    document.exitPointerLock();
    const close = () => {
      v.classList.add('hidden');
      this.state = 'playing';
      document.getElementById('game').requestPointerLock();
      v.querySelector('.note-close').removeEventListener('click', close);
    };
    v.querySelector('.note-close').addEventListener('click', close);
  }

  _updateObjective(text) {
    document.getElementById('objective').textContent = text;
  }

  _raycastInteract() {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    rc.far = 2.4;
    const meshes = [];
    for (const it of this.level.interactables) {
      if (it.door) meshes.push(it.door.mesh);
      else if (it.kind === 'fusebox') { meshes.push(it.mesh); for (const c of it.mesh.children) meshes.push(c); }
      else meshes.push(it.mesh);
    }
    for (const d of this.level.exitDoors) meshes.push(d.pivot);
    const hits = rc.intersectObjects(meshes, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj && !obj.userData.item) {
      obj = obj.parent;
    }
    return obj;
  }

  _nearExit() {
    return this.player.pos.z > 26.2 && Math.abs(this.player.pos.x) < 1.2;
  }

  _checkExitProximity() {
    if (this.powerOn && !this.level.exitDoors[0].open && this.player.pos.z > 25.4) {
      this._interactExit();
    }
    if (this.level.exitDoors[0].open && this.player.pos.z > 27.6) {
      this._win();
    }
  }

  _win() {
    this.state = 'won';
    document.exitPointerLock();
    this.audio.killAllLoops();
    this.audio.setFear(0);
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('overlay').classList.remove('hidden');
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('death-menu').classList.add('hidden');
    document.getElementById('win-menu').classList.remove('hidden');
    this.composer.horror.uniforms.uFade.value = 0;
  }

  _die() {
    if (this.state !== 'playing') return;
    this.state = 'dying';
    this.deathTimer = 0;
    this.player.frozen = true;
    this.audio.staticBurst(0.8);
    this.audio.playBuffer('baby_cry', { gain: 0.9, rate: 0.55 });
    this.audio.growl(this.player.pos.clone().setY(1.4));
  }

  _finishDeath() {
    this.state = 'dead';
    document.exitPointerLock();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('overlay').classList.remove('hidden');
    document.getElementById('pause-menu').classList.add('hidden');
    document.getElementById('win-menu').classList.add('hidden');
    document.getElementById('death-menu').classList.remove('hidden');
  }

  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;

    if (this.state === 'playing' || this.state === 'dying') {
      const wasPlaying = this.state === 'playing';
      this.player.update(dt, this.fear);
      this.audio.setListener(this.camera.position, this.camera.getWorldDirection(new THREE.Vector3()), new THREE.Vector3(0, 1, 0));

      if (wasPlaying) {
        this.monster.hearNoise(this.player.pos, this.player.noise);
        if (this.monster.active) this.monster.speed = (this.monster.state === 'hunting' ? 3.6 : 1.7) + this.monsterSpeedBonus;
        const caught = this.monster.update(dt, this.player, {
          jump: (v) => { this.fearPulse = Math.max(this.fearPulse, v); },
        }, this.time);
        if (caught === 'caught') this._die();

        const d = this.monster.active ? this.monster.pos.distanceTo(this.player.pos) : 99;
        const visible = this.monster.active && this._monsterInView(d);
        const fearTarget = this.monster.active
          ? Math.max(0, 1 - d / 14) * (visible ? 1 : 0.55) + (1 - this.player.battery) * 0.15
          : 0.05;
        this.fear += (Math.min(1, fearTarget) - this.fear) * Math.min(dt * 1.2, 1);
        this.fearPulse *= Math.exp(-dt * 1.5);

        this.heartTimer -= dt;
        if (this.fear > 0.2 && this.heartTimer <= 0) {
          this.audio.heartbeat(this.fear);
          this.heartTimer = 1.25 - this.fear * 0.75;
        }

        this._checkExitProximity();
        this._updatePrompt();
      }

      this.effects.update(dt, this.player, this.time);

      for (const door of this.level.doors) {
        door.pivot.rotation.y += (door.target - door.pivot.rotation.y) * Math.min(dt * 4, 1);
      }
    }

    const u = this.composer.horror.uniforms;
    u.uTime.value = this.time;
    u.uFear.value = this.state === 'dying' ? 1 : this.fear * 0.7 + this.fearPulse;
    u.uDamage.value = this.state === 'dying' ? Math.min(1, this.deathTimer) : 0;
    if (this.state === 'dying') {
      this.deathTimer += dt;
      const head = this.monster.headPivot.getWorldPosition(new THREE.Vector3());
      const cur = this.camera.position;
      cur.lerp(head.clone().add(new THREE.Vector3(0, -0.15, 0.35).applyQuaternion(this.monster.group.quaternion)), Math.min(dt * 3, 1));
      this.camera.lookAt(head);
      if (this.deathTimer > 1.8) this._finishDeath();
    }
    if (this.state === 'won') {
      u.uFade.value = Math.min(1, u.uFade.value + dt);
    }
    if (this.state === 'menu' || this.state === 'paused') {
      u.uTime.value = this.time;
      this.effects.update(dt, this.player, this.time);
    }

    this.composer.composer.render();
  }

  _monsterInView(dist) {
    if (dist > 20) return false;
    const toM = this.monster.pos.clone().setY(1.4).sub(this.camera.position);
    const fwd = this.camera.getWorldDirection(new THREE.Vector3());
    return toM.normalize().dot(fwd) > 0.35;
  }

  _updatePrompt() {
    const el = document.getElementById('prompt');
    const rc = this._raycastInteract();
    if (!rc || !rc.userData.item) { el.textContent = ''; return; }
    const item = rc.userData.item;
    if (item.kind === 'door') el.textContent = '[E] ' + (item.label || 'Abrir porta');
    else if (item.kind === 'fusebox' && this.fuses < 3) el.textContent = '[E] Quadro de fusíveis — sem fusíveis suficientes';
    else el.textContent = '[E] ' + (item.label || '');
  }

  _resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.composer.setSize(innerWidth, innerHeight);
  }
}

const game = new Game();
game.init();
window.__game = game;
