// Castle sandbox: everything that flies, falls, smokes or burns for a moment.
// All of it is copies of five small solid shapes, so it stays cheap and keeps the toy look
// (smoke and dust are cotton-wool puffs, not see-through clouds).
import * as THREE from 'three';
import { mats, capture, BUILD, reseed } from './parts.js';
import { grid, cellAt, heightAt, inside, waterY } from './land.js';

const TABLE = -3.3, R = (a, b) => a + (b - a) * Math.random();
const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), siz = new THREE.Vector3(), mx = new THREE.Matrix4();

class Pool {
  constructor(scene, name, max) {
    reseed(name.length * 31); const geo = capture(() => BUILD[name](0)); this.max = max; this.list = [];
    this.meshes = Object.entries(geo).map(([k, g]) => { const m = new THREE.InstancedMesh(g, mats[k], max); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; scene.add(m); return m; });
  }
  add(p) { if (this.list.length >= this.max) this.list.shift(); p.age = p.age || 0; this.list.push(p); return p; }
  draw() {
    for (const m of this.meshes) {
      m.count = this.list.length; if (!m.count) continue;
      this.list.forEach((p, i) => { m.setMatrixAt(i, mx.compose(pos.set(p.x, p.y, p.z), p.q || rot.identity(), siz.set(p.sx * p.k, p.sy * p.k, p.sz * p.k))); m.setColorAt(i, p.c); });
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
}
const WHITE = new THREE.Color(1, 1, 1), spin = new THREE.Quaternion(), axis = new THREE.Vector3();
const shade = (hex, by = .15) => new THREE.Color(hex).multiplyScalar(R(1 - by, 1 + by));

export function createEffects(scene) {
  const pools = { chunk: new Pool(scene, 'chunk', 520), plank: new Pool(scene, 'plank', 320), puff: new Pool(scene, 'puff', 420), lick: new Pool(scene, 'lick', 760), rock: new Pool(scene, 'rock', 24) };
  /* A solid bit that bounces, lies still, then shrinks away. */
  function solid(pool, x, y, z, v, s, c, life = R(1.6, 3.2)) {
    pools[pool].add({ solid: 1, x, y, z, vx: v[0], vy: v[1], vz: v[2], sx: s[0], sy: s[1], sz: s[2], r: Math.min(...s) * .5, k: 1, c, life, g: 19, q: new THREE.Quaternion().random(), ax: R(-1, 1), ay: R(-1, 1), az: R(-1, 1), w: R(3, 11) });
  }
  function puff(x, y, z, s, c, v = [R(-.5, .5), R(.3, 1.1), R(-.5, .5)], life = R(.7, 1.5)) { pools.puff.add({ soft: 1, x, y, z, vx: v[0], vy: v[1], vz: v[2], sx: s, sy: s * .86, sz: s, k: 0, c, life, g: 0, drag: 1.6, q: new THREE.Quaternion().random() }); }
  const HOT = [0xffffff, 0xffe6b0, 0xffc890, 0xffa878];
  function lick(x, y, z, s, up = 1) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R(-.25, .25), R(0, 6), R(-.25, .25))); pools.lick.add({ soft: 2, x, y, z, vx: R(-.2, .2), vy: R(.7, 2.1) * up, vz: R(-.2, .2), sx: s * R(.5, .9), sy: s, sz: s * R(.5, .9), k: 0, c: new THREE.Color(HOT[Math.random() * 4 | 0]).multiplyScalar(.46), life: R(.35, .85), g: 0, q }); }

  /* Breaks a box-shaped volume (centre, half sizes) into bits of a given stuff. */
  const STUFF = {
    stone: [['chunk', 0xffffff, 1]], old: [['chunk', 0xb8b09e, .85], ['chunk', 0x7b8950, .15]], hut: [['chunk', 0xb8b09e, .4], ['plank', 0xe8d6a8, .45], ['plank', 0x8a6a48, .15]], pale: [['chunk', 0xfff4dc, .93], ['chunk', 0xdcb55c, .07]], tiles: [['chunk', 0x87a05a, .8], ['chunk', 0xfff4dc, .2]], slate: [['chunk', 0x7f8ea3, .8], ['plank', 0x9a7a58, .2]], thatch: [['plank', 0xf0e0b8, .8], ['plank', 0x9a7a58, .2]], wood: [['plank', 0xe2d0b2, 1]], burnt: [['plank', 0x3a322b, 1]],
    house: [['chunk', 0xf0e4cc, .45], ['plank', 0x9a7a58, .35], ['chunk', 0xffffff, .2]], leaf: [['puff', 0x55693c, .7], ['plank', 0x7a5b3c, .3]], cloth: [['plank', 0x4a6386, 1]], earth: [['chunk', 0x8a6c48, 1]],
  };
  function burst(x, y, z, h, stuff, n, dir = [0, 0], force = 1) {
    for (let i = 0; i < n; i++) {
      let q = Math.random(), k = 0; const list = STUFF[stuff]; while (k < list.length - 1 && (q -= list[k][2]) > 0) k++;
      const [pool, hex] = list[k], u = R(-1, 1), v = R(-1, 1), w = R(-1, 1), a = h[3] || 0, c = Math.cos(a), s = Math.sin(a), px = u * h[0], pz = w * h[2], X = x + px * c + pz * s, Y = y + v * h[1], Z = z - px * s + pz * c;
      const vel = [(X - x) * R(.4, 1.5) + dir[0] * R(0, 6) * force + R(-1, 1), R(0, 4.5) * force + 1, (Z - z) * R(.4, 1.5) + dir[1] * R(0, 6) * force + R(-1, 1)];
      if (pool === 'puff') puff(X, Y, Z, R(.2, .45), shade(hex), vel.map(e => e * .6), R(.5, 1.1)); else solid(pool, X, Y, Z, vel, pool === 'plank' ? [R(.5, 1.3), .1, R(.1, .2)] : [R(.25, .7), R(.2, .5), R(.22, .6)], shade(hex));
    }
  }
  function dust(x, y, z, r, n, hex = 0xb8a88e) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), d = Math.sqrt(Math.random()) * r; puff(x + Math.cos(a) * d, y + R(0, .5), z + Math.sin(a) * d, R(.3, .85), shade(hex, .1), [Math.cos(a) * R(.5, 3), R(.4, 2), Math.sin(a) * R(.5, 3)], R(.8, 1.8)); } }
  function splash(x, y, z, n = 14) { for (let i = 0; i < n; i++) { const a = R(0, 6.28); pools.puff.add({ solid: 1, wet: 1, x, y: y + .1, z, vx: Math.cos(a) * R(.3, 2.4), vy: R(2.5, 7), vz: Math.sin(a) * R(.3, 2.4), sx: .12, sy: .16, sz: .12, r: 0, k: 1, c: shade(0xd6e4e0, .06), life: 1.4, g: 16, w: 0 }); } }

  /* A drop of something wet; gone when it meets the ground. */
  function drip(x, y, z, v, s, hex) { pools.puff.add({ solid: 1, wet: 1, x, y, z, vx: v[0], vy: v[1], vz: v[2], sx: s, sy: s * 2.4, sz: s, r: 0, k: 1, c: shade(hex, .12), life: 1.6, g: 16, w: 0 }); }

  function step(dt) {
    let live = false;
    for (const name in pools) {
      const pool = pools[name], keep = [];
      for (const p of pool.list) {
        if (p.held) { keep.push(p); live = true; continue; }
        p.age += dt; if (p.age >= p.life) continue; live = true;
        p.vy -= p.g * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vz *= f; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.solid) {
          const on = inside(p.x, p.z), w = on ? grid.wat[cellAt(p.x, p.z)] : 0;
          if (w && p.y < waterY(w)) { if (!p.wet && p.vy < -2) splash(p.x, waterY(w), p.z, 3); continue; }
          const gy = (on ? heightAt(p.x, p.z) : TABLE) + p.r;
          if (p.y < gy) { if (p.wet) continue; p.y = gy; if (p.vy < -2) { p.vy *= -.26; p.vx *= .55; p.vz *= .55; p.w *= .5; } else { p.vy = 0; p.vx *= .8; p.vz *= .8; p.w = 0; } }
          if (p.w) p.q.premultiply(spin.setFromAxisAngle(axis.set(p.ax, p.ay, p.az).normalize(), p.w * dt));
          p.k = Math.min(1, (p.life - p.age) / .4);
        } else { const u = p.age / p.life; p.k = p.soft === 2 ? Math.min(1, u * 5) * (1 - u * u) : Math.min(1, u * 6) * (1 - Math.max(0, u - .35) / .65) * (1 + u * .8); }
        keep.push(p);
      }
      pool.list = keep; pool.draw();
    }
    return live;
  }
  return { pools, solid, puff, lick, burst, dust, splash, drip, step, shade, WHITE, clear() { for (const k in pools) { pools[k].list = []; pools[k].draw(); } } };
}
