// Castle sandbox: what you are told on the screen while you play one man yourself: from where you are being shot at, who is worth hitting, whose blow is coming, which arrow you have, and your short goal.
// E is the battle's half from eyes.js (with E.bow from archer.js, E.goals from goals.js, E.lifts from blade.js), h what the page lends.
import * as THREE from 'three';
import { MEN, ARCHER } from './units.js';
import { worth, ARROWS } from './archer.js';

const MOST = 40, FAR = 60, CREW = 0xffa23c, CHIEF = 0xffe58a, GOAL = 0xffc93a, RED = 0xff4a2e, WARN = 0xffb13c, OPEN = 0x9ff07a;
export function createSigns(E, h) {
  const { scene, army, camera } = h, $ = id => document.getElementById(id), svg = $('danger'), arcs = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), put = (el, t) => { if (el.textContent !== t) el.textContent = t; }, hide = (el, v) => { if (el.hidden !== v) el.hidden = v; };
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: .92, toneMapped: false }), MOST); mesh.setColorAt(0, C); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; scene.add(mesh); let done = 0, shown = false;
  for (let i = 0; i < 10; i++) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M -15 -75 A 76.5 76.5 0 0 1 15 -75 L 0 -84 Z'); p.setAttribute('opacity', 0); svg.append(p); arcs.push({ p, a: 0, o: 0 }); }

  /* Where it comes from: a mark at the edge of the view for every direction, brighter as the arrow gets near, red when it hurt. */
  function danger(yaw) {
    const m = E.me, now = army.war.t, by = new Map(), ca = Math.cos(yaw), sa = Math.sin(yaw); for (const q of E.bow.danger) { const dx = q.x - m.x, dz = q.z - m.z, a = Math.atan2(dz * sa - dx * ca, dx * sa + dz * ca), left = q.t - now, o = q.hurt ? Math.max(0, left / .7) : left < 0 ? 1 + left * 4 : Math.max(.3, 1 - left * .45), k = Math.round(a / .28), e = by.get(k); if (!e || q.hurt > (e.hurt || 0) || o > e.o) by.set(k, { a, o, hurt: q.hurt || e?.hurt }); }
    const l = [...by.values()].sort((a, b) => b.o - a.o); arcs.forEach((s, i) => { const q = l[i], o = q ? Math.round(q.o * 20) / 20 : 0; if (o) { const a = Math.round(q.a * 57.3); if (a !== s.a) s.p.setAttribute('transform', `rotate(${s.a = a})`); const f = q.hurt ? '#e0331c' : '#ffb04a'; if (f !== s.f) s.p.setAttribute('fill', s.f = f); } if (o !== s.o) s.p.setAttribute('opacity', s.o = o); });
  }
  /* Small marks over heads. close: you look closer, so you see who matters. */
  function marks(close, sword) {
    const m = E.me, now = army.war.t, l = []; for (const q of army.men) {
      if (q.s === m.s || q.dead || q.up || q.deep || q.air || q.lurk || q.unseen) continue; const d = Math.hypot(q.x - m.x, q.z - m.z); if (d > FAR) continue; let c = 0, s = 1, v = 0;
      if (sword && q.lift) { const u = q.lift.t / q.lift.T; c = (1 - u) * q.lift.T < .34 ? RED : WARN; s = 1.1 + .9 * u; v = 4; } else if (sword && q.reel > now) { c = OPEN; s = 1.3; v = 3; } else if (E.goals.wants(q)) { c = GOAL; s = 1.15; v = 2; } else if (close && !sword && worth(q)) { c = q.e ? CREW : CHIEF; v = 1; } if (c) l.push([v * 100 - d, q, c, s, d]);
    }
    l.sort((a, b) => b[0] - a[0]); const n = Math.min(l.length, ARCHER.marks, MOST), z = camera.fov / 62; for (let i = 0; i < n; i++) { const [, q, c, s] = l[i]; P.set(q.x, q.y + (q.big ? MEN[q.t].tall || 1.6 : MEN[q.t].hero ? 1.3 : 1.05) + .35, q.z); const r = Math.max(.09, Math.min(.6, camera.position.distanceTo(P) * .0125 * z)) * s; P.y += r; mesh.setMatrixAt(i, M.compose(P, Q, S.set(r * .62, r, r * .62))); mesh.setColorAt(i, C.setHex(c)); }
    mesh.count = n; mesh.visible = n > 0; if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
  /* Every picture. look: whom you look at, if anybody. */
  function draw(dt, yaw, close, sword, look, fallen) {
    shown = true; danger(yaw); fallen ? mesh.visible = false : marks(close, sword); const touch = h.touch(), m = E.me; put($('who'), close && !sword && look?.t !== undefined ? worth(look) : '');
    const hunted = !sword && E.bow.hunted && !fallen; hide($('aimed'), !hunted); if (hunted) put($('aimed'), `Their archers aim at you: ${E.high(m) || m.post ? touch ? 'duck or move' : 'duck (Shift) or move' : 'move'}`);
    done = Math.max(0, done - dt); const line = done ? 'Done! Some health and arrows back.' : fallen ? '' : E.goals.line, g = $('goal'); hide(g, !line); if (line) put(g, done ? line : (touch ? '' : 'Goal: ') + line); g.classList.toggle('done', done > 0);
    const k = sword ? [] : E.bow.kinds(m), b = $('arrows'); hide(b, k.length < 2); if (k.length > 1) { const now = E.bow.loaded(m), n = E.bow.left(m, now), t = `Arrow: ${(now === 'plain' && !k.includes('fire') ? 'Fire' : ARROWS[now]).toLowerCase()}${n < 99 ? ' ' + n : ''}`; if (b.firstChild.data !== t) b.firstChild.data = t; }
    const t = $('third'); t.classList.toggle('dim', !sword && (!E.bow.ready(m) || !E.bow.below(m).length));
  }
  function off() { if (!shown) return; shown = false; mesh.visible = false; done = 0; for (const s of arcs) s.p.setAttribute('opacity', s.o = 0); hide($('aimed'), true); hide($('goal'), true); put($('who'), ''); }
  return { draw, off, done() { done = 2.6; } };
}
