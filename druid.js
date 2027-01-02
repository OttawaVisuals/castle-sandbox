// Castle sandbox: what druids do in a battle. They heal the men around them and call up mist that arrows get lost in.
// `A` is what army.js shares, `war` the battle, `h` a few of battle.js's own helpers (live: who is alive, far: how far a shooter reaches).
// The numbers are in units.js (DRUID).
import * as THREE from 'three';
import { MEN, DRUID } from './units.js';
import { heightAt, inside } from './land.js';

const R = (a, b) => a + (b - a) * Math.random(), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), DISCS = 18;

export function createDruids(A, war, h) {
  const { w } = A, mists = [], free = [], mx = new THREE.Matrix4(), pos = new THREE.Vector3(), rot = new THREE.Quaternion(), siz = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); let slow = 0, told = [0, 0];
  /* mists: { m the druid (it drifts after him), s side, x y z, t age, fade, mesh, discs } */
  const helpers = s => h.live[s].filter(m => (MEN[m.t].aid === 1 || MEN[m.t].aid === 'healer') && !m.dead && !m.up && !m.hop);
  /* Is he hidden from the other side? */
  const hidden = q => mists.length > 0 && mists.some(f => f.s === q.s && f.t > 1 && f.t < DRUID.last && Math.abs(f.y - q.y) < 4 && apart(f, q) < DRUID.r);

  // ---------- each step ----------
  function heal(s, dt) {
    const l = helpers(s); if (!l.length) return; for (const m of h.live[s]) { const k = MEN[m.t]; if (m.dead || m.up || !(m.hp < k.hp) || !l.some(q => q !== m && Math.abs(q.y - m.y) < 3 && apart(q, m) < DRUID.near)) continue; m.hp = Math.min(k.hp, m.hp + DRUID.heal / war.tough * dt * (m.big ? 4 : 1)); if (Math.random() < .3) w.fx().puff(m.x + R(-.2, .2), m.y + (k.tall || 1) * R(.5, 1), m.z + R(-.2, .2), R(.08, .15), w.fx().shade(0x9fd06a), [0, R(.5, 1), 0], R(.6, 1)); }
    for (const m of l) if (MEN[m.t].aid === 1 && war.t > (m.rest || 0) && !mists.some(f => f.s === s && f.t < DRUID.last && apart(f, m) < DRUID.r * 1.3) && h.live[1 - s].reduce((n, q) => n + (MEN[q.t].shot && !q.dead && !q.up && apart(q, m) < h.far(q, m) + 1 ? 1 : 0), 0) >= DRUID.foes && h.live[s].reduce((n, q) => n + (q !== m && apart(q, m) < DRUID.r ? 1 : 0), 0) >= DRUID.friends) call(m);
  }
  function call(m) { m.rest = war.t + DRUID.last + DRUID.rest; m.lunge = 1; const discs = Array.from({ length: DISCS }, (_, i) => ({ a: i * 2.4 + R(-.4, .4), r: Math.sqrt((i + .4) / DISCS) * DRUID.r * .82, y: R(.2, 1.35), s: R(4.2, 7), v: R(.03, .1) * (i % 2 ? 1 : -1), turn: R(0, 6) })); mists.push({ m, s: m.s, x: m.x, y: m.y, z: m.z, t: 0, mesh: null, discs }); if (!told[m.s]) war.tell(`A druid of ${A.SIDES[m.s]} calls up mist: most arrows go wide.`); told[m.s] = 1; }
  function tick(dt) { slow += dt; if (slow < .5) return; heal(0, slow); heal(1, slow); slow = 0; }
  /* Also runs when the battle is over, so the last mist can clear. */
  function drift(dt) {
    for (let i = mists.length - 1; i >= 0; i--) { const f = mists[i], m = f.m; f.t += dt; if (f.t > DRUID.last + 2.5) { if (f.mesh) { f.mesh.visible = false; free.push(f.mesh); } mists.splice(i, 1); continue; } if (!m.dead) { const k = Math.min(1, dt * .8); f.x += (m.x - f.x) * k; f.y += (m.y - f.y) * k; f.z += (m.z - f.z) * k; } }
  }

  // ---------- drawing ----------
  /* Soft flat patches, one above the other, that slowly turn around each other. */
  let tex = null; const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function cloud() {
    if (free.length) return free.pop(); if (!tex) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 34, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 16 + (i * 7) % 13, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } tex = new THREE.CanvasTexture(c); }
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xe9eeec, alphaMap: tex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), DISCS); m.frustumCulled = false; m.renderOrder = 3; w.scene.add(m); return m;
  }
  function draw() {
    for (const f of mists) {
      const m = f.mesh ||= cloud(); m.visible = true; m.material.opacity = .36 * Math.min(1, f.t / 1.6) * Math.min(1, Math.max(0, (DRUID.last + 2.5 - f.t) / 2.5));
      f.discs.forEach((d, i) => { const a = d.a + f.t * d.v, x = f.x + Math.sin(a) * d.r, z = f.z + Math.cos(a) * d.r, g = inside(x, z) ? heightAt(x, z) : f.y, s = d.s * (.7 + .3 * Math.min(1, f.t / 3)); m.setMatrixAt(i, mx.compose(pos.set(x, (Math.abs(g - f.y) < 2 ? g : f.y) + d.y, z), rot.setFromAxisAngle(up, d.turn + a), siz.set(s, 1, s))); }); m.instanceMatrix.needsUpdate = true;
    }
  }
  function clear() { for (const f of mists) if (f.mesh) { f.mesh.visible = false; free.push(f.mesh); } mists.length = 0; told = [0, 0]; }
  return { tick, drift, draw, clear, hidden, mists, stop() { for (const f of mists) f.t = Math.max(f.t, DRUID.last); } };
}
