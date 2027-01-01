// Castle sandbox: painted materials and every part you can place.
// One unit = 2 m in the castle's world. No build step: plain ES module.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as elf from './elven.js';
import * as celt from './celt.js';
import * as more from './more.js';
import * as kin from './kin.js';
import * as elite from './elite.js';
import * as works from './works.js';

// ---------- small helpers ----------
let seed = 7;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1 + 5, y * 2.1 + 9) * .3 + vn(x * 4.3 + 1, y * 4.3 + 7) * .15;
const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));

const reseed = n => { seed = (n * 7919 + 13) | 0; };

const NOISE = `
  float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float f3(vec3 p){ return n3(p)*.5+n3(p*2.1+3.)*.3+n3(p*4.3+7.)*.2; }
  vec3 S(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }`;

// ---------- torch light: one map-wide texture, so any number of torches costs the same ----------
// Each texel holds (strength, strength*height, strength*direction x, strength*direction z).
/* The table comes in three sizes (half width, half depth, in units of 2 m). Everything is laid out for one size when the page
   loads, so opening a map of another size loads the page again; `s` in the list of maps says which. */
const SIZES = [['Standard', 36, 28], ['Large', 54, 42], ['Huge', 72, 56]];
let BIG = 0; try { const q = sessionStorage.getItem('castle.new'), d = JSON.parse(localStorage.getItem('castle.maps') || '{}'); BIG = (q ? JSON.parse(q) : d.list?.find(m => m.id === d.cur) || {}).s | 0; if (!SIZES[BIG]) BIG = 0; } catch { /* the standard size */ }
const HX = SIZES[BIG][1], HZ = SIZES[BIG][2], MAPUV = `(vW.xz+vec2(${HX}.,${HZ}.))/vec2(${2 * HX}.,${2 * HZ}.)`, GL = 5, GW = 2 * HX * GL, GH = 2 * HZ * GL;
const glowF = new Float32Array(GW * GH * 4), glowH = new Uint16Array(GW * GH * 4);
const glowTex = new THREE.DataTexture(glowH, GW, GH, THREE.RGBAFormat, THREE.HalfFloatType);
glowTex.minFilter = glowTex.magFilter = THREE.LinearFilter;
// Soot works the same way: (strength, strength*height) for marks low down, and again for marks high up.
const sootF = new Float32Array(GW * GH * 4), sootH = new Uint16Array(GW * GH * 4), sootTex = new THREE.DataTexture(sootH, GW, GH, THREE.RGBAFormat, THREE.HalfFloatType);
sootTex.minFilter = sootTex.magFilter = THREE.LinearFilter; sootTex.needsUpdate = true;
const glowU = { glowMap: { value: glowTex }, glowK: { value: 0 }, glowT: { value: 0 }, sootMap: { value: sootTex }, flash: { value: new THREE.Vector4(0, 0, 0, 0) } };
/* marks: [x, y, z, radius, strength] */
function bakeSoot(marks) {
  sootF.fill(0);
  for (const [x, y, z, r, p] of marks) {
    const cx = (x + HX) * GL, cz = (z + HZ) * GL, R = r * GL, hi = y > 5.5 ? 2 : 0;
    for (let j = Math.max(0, Math.floor(cz - R)); j < Math.min(GH, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(GW, cx + R); i++) {
      const q = 1 - Math.hypot(cx - i - .5, cz - j - .5) / R - (vn(i * .45, j * .45) - .5) * .5; if (q <= 0) continue;
      const w = p * Math.min(1, q * 1.7), k = (j * GW + i) * 4 + hi; sootF[k] += w; sootF[k + 1] += w * y;
    }
  }
  for (let k = 0; k < sootF.length; k++) sootH[k] = sootF[k] ? THREE.DataUtils.toHalfFloat(sootF[k]) : 0;
  sootTex.needsUpdate = true;
}
function bakeGlow(torches) {
  glowF.fill(0);
  for (const { x, y, z, r, p } of torches) {
    const cx = (x + HX) * GL, cz = (z + HZ) * GL, R = r * GL;
    for (let j = Math.max(0, Math.floor(cz - R)); j < Math.min(GH, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(GW, cx + R); i++) {
      const dx = (cx - i - .5) / GL, dz = (cz - j - .5) / GL, q = 1 - Math.hypot(dx, dz) / r; if (q <= 0) continue;
      const w = p * q * q, k = (j * GW + i) * 4; glowF[k] += w; glowF[k + 1] += w * y; glowF[k + 2] += w * dx; glowF[k + 3] += w * dz;
    }
  }
  for (let k = 0; k < glowF.length; k++) glowH[k] = glowF[k] ? THREE.DataUtils.toHalfFloat(glowF[k]) : 0;
  glowTex.needsUpdate = true;
}
/* Adds torch light to a material, plus optional painted colour (land and water). */
let keyN = 0;
function enhance(mat, o = {}) {
  const key = 'castle' + keyN++; mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, glowU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN;' + (o.vary || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w=vec4(transformed,1.); vec3 n=objectNormal;
        #ifdef USE_INSTANCING
          w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
        #endif
          vW=(modelMatrix*w).xyz; vWN=mat3(modelMatrix)*n; ${o.pass || ''} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN; uniform sampler2D glowMap,sootMap; uniform float glowK,glowT; uniform vec4 flash;' + (o.fragVary || '') + (o.colour ? NOISE : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.colour || '') + (o.clean ? '' : `{ vec4 s=texture2D(sootMap,${MAPUV}); float a=0., d; if(s.r>.01){ d=s.g/s.r-vW.y; a+=s.r*exp(-d*d*.2); } if(s.b>.01){ d=s.a/s.b-vW.y; a+=s.b*exp(-d*d*.2); } diffuseColor.rgb*=1.-.88*clamp(a,0.,1.); }`))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.bump ? `{ vec3 q=vW*${o.bump[1]}; float e=.08, c0=f3(q); vec3 gr=vec3(f3(q+vec3(e,0,0))-c0,f3(q+vec3(0,e,0))-c0,f3(q+vec3(0,0,e))-c0)/e; normal=normalize(normal-(viewMatrix*vec4(gr,0.)).xyz*${o.bump[0]}); }` : ''))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 gu=${MAPUV};
          if(gu.x>0.&&gu.x<1.&&gu.y>0.&&gu.y<1.){ vec4 g=texture2D(glowMap,gu);
            if(g.r>.002){ float dy=g.g/g.r-vW.y; vec3 L=normalize(vec3(g.b/g.r,dy*.8+.3,g.a/g.r)+1e-4); vec3 N=normalize(vWN);
              float nd=clamp(dot(N,L)*.75+.3,0.,1.), fl=1.+.1*sin(glowT*9.+vW.x*.35+vW.z*.5)+.07*sin(glowT*15.3+vW.x*.6);
              totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.47,.15)*(g.r*exp(-dy*dy*.045)*nd*glowK*fl); } }
          if(flash.w>.01){ vec3 d=flash.xyz-vW; float q=dot(d,d); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.55,.2)*flash.w*clamp(dot(normalize(vWN),normalize(d+1e-4))*.7+.35,0.,1.)/(1.+q*.12); } }`);
  };
  return mat;
}

// ---------- painted textures, drawn in code ----------
function tex(size, draw, repeat) {
  const c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = c.height = b.width = b.height = size;
  draw(c.getContext('2d'), b.getContext('2d'), size);
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(c, true), bumpMap: mk(b, false) };
}
const speckle = (c, n, s, a) => { for (let i = 0; i < n; i++) { c.fillStyle = rnd() < .5 ? `rgba(0,0,0,${rnd() * a})` : `rgba(255,250,235,${rnd() * a})`; c.fillRect(rnd() * s, rnd() * s, rr(1, 3), rr(1, 3)); } };
const stoneT = tex(1024, (c, b, s) => {
  c.fillStyle = '#6d675d'; c.fillRect(0, 0, s, s); b.fillStyle = '#222'; b.fillRect(0, 0, s, s);
  const rows = 15, rh = s / rows;
  for (let r = 0; r < rows; r++) {
    let x = 0; const off = rnd() * 60;
    while (x < s - 1) {
      let w = rr(60, 130); if (s - x - w < 50) w = s - x;
      const l = rr(50, 66), hue = rr(32, 44);
      for (const dx of [0, -s]) {
        c.fillStyle = `hsl(${hue} ${rr(7, 13)}% ${l}%)`; c.beginPath(); c.roundRect(x + off + dx + 2, r * rh + 2, w - 4, rh - 4, 7); c.fill();
        c.fillStyle = 'rgba(255,248,230,.16)'; c.fillRect(x + off + dx + 6, r * rh + 4, w - 12, 5);
        const g = 170 + rnd() * 70 | 0; b.fillStyle = `rgb(${g},${g},${g})`; b.beginPath(); b.roundRect(x + off + dx + 3, r * rh + 3, w - 6, rh - 6, 8); b.fill();
      }
      x += w;
    }
  }
  speckle(c, 9000, s, .12); speckle(b, 6000, s, .3);
}, .25);
const woodT = tex(512, (c, b, s) => {
  const n = 8, w = s / n;
  for (let i = 0; i < n; i++) {
    c.fillStyle = `hsl(${rr(24, 32)} ${rr(26, 36)}% ${rr(40, 52)}%)`; c.fillRect(0, i * w, s, w);
    b.fillStyle = '#bbb'; b.fillRect(0, i * w, s, w);
    for (let k = 0; k < 26; k++) { const y = i * w + rnd() * w; c.fillStyle = `rgba(40,22,8,${rnd() * .28})`; c.fillRect(0, y, s, rr(.6, 2)); b.fillStyle = `rgba(0,0,0,${rnd() * .3})`; b.fillRect(0, y, s, 1.4); }
    c.fillStyle = 'rgba(20,10,4,.75)'; c.fillRect(0, i * w, s, 2.5); b.fillStyle = '#000'; b.fillRect(0, i * w, s, 3);
  }
}, .5);
const slateT = tex(512, (c, b, s) => {
  c.fillStyle = '#4b4b4d'; c.fillRect(0, 0, s, s); b.fillStyle = '#000'; b.fillRect(0, 0, s, s);
  const n = 16, h = s / n, w = s / 14;
  for (let r = 0; r < n; r++) for (let i = -1; i < 15; i++) {
    const x = (i + (r % 2) / 2) * w, l = rr(62, 80);
    c.fillStyle = `hsl(${rr(20, 40)} 4% ${l}%)`; c.fillRect(x + 1, r * h + 1, w - 2, h - 2);
    const g = b.createLinearGradient(0, r * h, 0, r * h + h); g.addColorStop(0, '#fff'); g.addColorStop(1, '#444'); b.fillStyle = g; b.fillRect(x + 1, r * h + 1, w - 2, h - 2);
  }
  speckle(c, 3000, s, .15);
}, .4);
const thatchT = tex(512, (c, b, s) => {
  c.fillStyle = '#b39a63'; c.fillRect(0, 0, s, s); b.fillStyle = '#777'; b.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) { const x = rnd() * s, y = rnd() * s, h = rr(12, 44); c.fillStyle = `hsla(${rr(36, 46)} ${rr(25, 45)}% ${rr(28, 72)}% / .5)`; c.fillRect(x, y, 1.6, h); b.fillStyle = `rgba(${rnd() < .5 ? '0,0,0' : '255,255,255'},.35)`; b.fillRect(x, y, 1.6, h); }
}, .5);
const plasterT = tex(256, (c, b, s) => { c.fillStyle = '#e2d6bd'; c.fillRect(0, 0, s, s); b.fillStyle = '#888'; b.fillRect(0, 0, s, s); speckle(c, 5000, s, .09); speckle(b, 5000, s, .4); }, .5);

// smooth pale ashlar for the elven parts, and roof tiles shaped like leaves
const paleT = tex(1024, (c, b, s) => {
  c.fillStyle = '#a89a7e'; c.fillRect(0, 0, s, s); b.fillStyle = '#777'; b.fillRect(0, 0, s, s); const rows = 8, rh = s / rows;
  for (let r = 0; r < rows; r++) { let x = 0; const off = rnd() * 90; while (x < s - 1) { let w = rr(150, 290); if (s - x - w < 110) w = s - x; for (const dx of [0, -s]) { c.fillStyle = `hsl(${rr(36, 44)} ${rr(24, 34)}% ${rr(74, 83)}%)`; c.beginPath(); c.roundRect(x + off + dx + 1.5, r * rh + 1.5, w - 3, rh - 3, 4); c.fill(); b.fillStyle = '#ddd'; b.beginPath(); b.roundRect(x + off + dx + 2, r * rh + 2, w - 4, rh - 4, 5); b.fill(); } x += w; } }
  for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(150,140,115,${rnd() * .16})`; c.lineWidth = rr(1, 3); const x = rnd() * s, y = rnd() * s; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + rr(-80, 80), y + 40, x + rr(-80, 80), y + 90, x + rr(-60, 60), y + 150); c.stroke(); }
  speckle(c, 5000, s, .06);
}, .25);
const leafT = tex(512, (c, b, s) => {
  c.fillStyle = '#3c4a2c'; c.fillRect(0, 0, s, s); b.fillStyle = '#000'; b.fillRect(0, 0, s, s); const n = 12, h = s / n, w = s / 12;
  for (let r = n; r >= -1; r--) for (let i = -1; i < 13; i++) {
    const x = (i + (r % 2 ? .5 : 0)) * w, y = r * h, gold = rnd() < .07; for (const [q, k] of [[c, 0], [b, 1]]) { if (k) { const g = q.createLinearGradient(0, y, 0, y + h * 1.7); g.addColorStop(0, '#333'); g.addColorStop(1, '#fff'); q.fillStyle = g; } else q.fillStyle = gold ? `hsl(${rr(46, 58)} 34% ${rr(48, 56)}%)` : `hsl(${rr(72, 100)} ${rr(17, 27)}% ${rr(34, 48)}%)`; q.beginPath(); q.moveTo(x + 1, y); q.quadraticCurveTo(x + 1, y + h * 1.1, x + w / 2, y + h * 1.7); q.quadraticCurveTo(x + w - 1, y + h * 1.1, x + w - 1, y); q.closePath(); q.fill(); }
    c.strokeStyle = 'rgba(225,235,190,.2)'; c.beginPath(); c.moveTo(x + w / 2, y + 4); c.lineTo(x + w / 2, y + h * 1.5); c.stroke();
  }
  speckle(c, 1500, s, .1);
}, .5);
// old stone: rough slabs stacked without mortar, and stone with a braid cut into it (one tile is one unit, a braid at a quarter and at three quarters)
const ragT = tex(1024, (c, b, s) => {
  c.fillStyle = '#575146'; c.fillRect(0, 0, s, s); b.fillStyle = '#000'; b.fillRect(0, 0, s, s); let y = 0;
  while (y < s - 2) {
    let h = rr(46, 98); if (s - y - h < 44) h = s - y; let x = 0; const off = rnd() * 80;
    while (x < s - 1) {
      let w = rr(60, 210); if (s - x - w < 58) w = s - x; const l = rr(50, 63), hue = rr(34, 66), j = [0, 0, 0, 0].map(() => rr(0, h * .13)), g = 120 + rnd() * 120 | 0;
      for (const dx of [0, -s]) for (const [q, k] of [[c, 0], [b, 1]]) { const X = x + off + dx + 2.5; q.beginPath(); q.moveTo(X + 5, y + 2 + j[0]); q.lineTo(X + w - 8, y + 2 + j[1]); q.lineTo(X + w - 4, y + h * .5); q.lineTo(X + w - 9, y + h - 2 - j[2]); q.lineTo(X + 4, y + h - 2 - j[3]); q.lineTo(X, y + h * .45); q.closePath(); q.fillStyle = k ? `rgb(${g},${g},${g})` : `hsl(${hue} ${rr(5, 12)}% ${l}%)`; q.fill(); if (!k) { q.strokeStyle = 'rgba(255,250,230,.13)'; q.lineWidth = 3; q.stroke(); } }
      x += w;
    }
    y += h;
  }
  for (let i = 0; i < 120; i++) { c.fillStyle = `hsla(${rr(48, 90)} 22% ${rr(55, 75)}% / .22)`; c.beginPath(); c.ellipse(rnd() * s, rnd() * s, rr(4, 18), rr(3, 12), rnd() * 3, 0, 7); c.fill(); }   // lichen
  speckle(c, 9000, s, .16); speckle(b, 9000, s, .45);
}, .25);
const carveT = tex(512, (c, b, s) => {
  c.fillStyle = '#a39c8c'; c.fillRect(0, 0, s, s); b.fillStyle = '#999'; b.fillRect(0, 0, s, s);
  const strand = (q, x, k, w, col, a, z) => { q.strokeStyle = col; q.lineWidth = w; q.beginPath(); for (let y = a; y <= z; y += 4) q[y > a ? 'lineTo' : 'moveTo'](x + Math.sin(y / s * Math.PI * 8) * 42 * k, y); q.stroke(); };
  for (const x of [s / 4, s * 3 / 4]) {
    for (const [q, dark, light] of [[c, '#5d574b', '#c6beac'], [b, '#111', '#fff']]) { for (const e of [-78, 78]) { q.strokeStyle = dark; q.lineWidth = 7; q.beginPath(); q.moveTo(x + e, 0); q.lineTo(x + e, s); q.stroke(); }
      const both = (k, a, z) => { strand(q, x, k, 38, dark, a, z); strand(q, x, k, 24, light, a - 4, z + 4); }; both(1, -8, s + 8); both(-1, -8, s + 8); for (let i = 0; i < 9; i += 2) both(1, i * s / 8 - 26, i * s / 8 + 26); }
  }
  speckle(c, 5000, s, .13); speckle(b, 3000, s, .25);
}, 1);
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, ...o });
const mats = {
  stone: std({ ...stoneT, bumpScale: 3 }),
  timber: std({ ...woodT, bumpScale: 2, roughness: .8 }),
  slate: std({ ...slateT, bumpScale: 2.5, roughness: .7 }),
  thatch: std({ ...thatchT, bumpScale: 3, roughness: 1 }),
  plaster: std({ ...plasterT, bumpScale: .8 }),
  plain: std({}),
  pale: std({ ...paleT, bumpScale: 1, roughness: .72 }),
  leaf: std({ ...leafT, bumpScale: 2.2, roughness: .68, side: THREE.DoubleSide }),
  rag: std({ ...ragT, bumpScale: 2.6, roughness: .95 }),
  bare: std({ ...plasterT, bumpScale: 1.1, roughness: .95 }),
  carve: std({ ...carveT, bumpScale: 3, roughness: .9 }),
  gold: std({ roughness: .32, metalness: .5 }),
  iron: std({ roughness: .45, metalness: .7 }),
  cloth: std({ side: THREE.DoubleSide, roughness: .95 }),
  glow: std({ emissive: 0xffa040, emissiveIntensity: 0, roughness: .4 }),
};

mats.vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, flatShading: true });
mats.smoke = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0xffffff, emissiveIntensity: .035 });   // smooth, and never fully black
mats.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 });   // the painted toy soldiers
// moss on the old stones: in patches, and mostly on what faces the sky
const MOSS = { colour: `{ float a=n3(vW*.75), b=n3(vW*3.3), k=smoothstep(.5,.76,a*.6+b*.26+max(normalize(vWN).y,0.)*.26); float l=dot(diffuseColor.rgb,vec3(.333)); diffuseColor.rgb=mix(diffuseColor.rgb,S(150.,164.,84.)*l*2.6,k*.85); }` };
for (const k in mats) enhance(mats[k], k === 'smoke' ? { clean: 1 } : k === 'rag' || k === 'bare' || k === 'carve' ? MOSS : undefined);
mats.flame = new THREE.MeshBasicMaterial({ vertexColors: true });

// ---------- geometry collector ----------
let bins = null;
function capture(fn) { const b = bins, t = T; bins = {}; T = new THREE.Matrix4(); fn(); const out = {}; for (const k in bins) out[k] = mergeGeometries(bins[k]); bins = b; T = t; return out; }
const col = new THREE.Color();
function prep(g, m, tint = 0xffffff, jit = 0) {
  if (g.index) g = g.toNonIndexed();
  g.applyMatrix4(m);
  const n = g.attributes.position.count, a = new Float32Array(n * 3), f = 1 + (rnd() - .5) * jit;
  col.setHex(tint);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r * f; a[i * 3 + 1] = col.g * f; a[i * 3 + 2] = col.b * f; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
let T = new THREE.Matrix4();
const at = (x, y, z, ry, fn) => { const p = T; T = p.clone().multiply(M(x, y, z, ry)); fn(); T = p; };
const put = (mat, g, x = 0, y = 0, z = 0, o = {}) => (bins[mat] ??= []).push(prep(g, T.clone().multiply(M(x, y, z, o.ry, o.rx, o.rz)), o.c, .14));
function box(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, ox = rnd() * 4;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > .5) uv.setXY(i, p.getZ(i) + ox, p.getY(i));
    else if (Math.abs(n.getY(i)) > .5) uv.setXY(i, p.getX(i) + ox, p.getZ(i));
    else uv.setXY(i, p.getX(i) + ox, p.getY(i));
  }
  return g;
}
function cyl(rt, rb, h, seg = 28) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg), uv = g.attributes.uv, side = (seg + 1) * 2, r = Math.max(rt, rb), wrap = Math.max(4, Math.round(2 * Math.PI * r / 4) * 4);
  for (let i = 0; i < uv.count; i++) i < side ? uv.setXY(i, uv.getX(i) * wrap, uv.getY(i) * h) : uv.setXY(i, uv.getX(i) * r * 2, uv.getY(i) * r * 2);
  return g;
}
function pyramid(r, h) { const g = new THREE.ConeGeometry(r * Math.SQRT2, h, 4, 1, true).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 8, uv.getY(i) * h * 1.4); return g; }
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -depth / 2);

const BLUE = 0x4a6386, RED = 0x9a4238, OAK = 0x9a7a58, DARKWOOD = 0x6b5138, SLATE = 0x7f8ea3, INK = 0x15120f;

function flag(x, y, z, h, c, big = 1) {
  put('timber', cyl(.035, .05, h, 6), x, y + h / 2, z, { c: DARKWOOD });
  const g = new THREE.PlaneGeometry(1.5 * big, .8 * big, 12, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (1.5 * big) + .5; p.setZ(i, Math.sin(u * 7) * .13 * u * big); p.setY(i, p.getY(i) * (1 - u * .35) - u * .12 * big); p.setX(i, u * 1.45 * big); }
  g.computeVertexNormals(); put('cloth', g, x, y + h - .45 * big, z, { ry: .35, c });
}
function window_(x, y, z, ry, w = .42, h = .95) {
  at(x, y, z, ry, () => { put('stone', box(w + .26, h + .26, .1), 0, 0, 0, { c: 0xf2ecdf }); put('glow', box(w, h, .05), 0, 0, .05, { c: 0x2a2620 }); put('stone', box(.05, h, .05), 0, 0, .07); });
}
function house(x, z, ry, w, d, h, o = {}) {
  const stone = o.stone, roof = o.roof || 'thatch', y = o.y ?? 0;
  at(x, y, z, ry, () => {
    put('stone', box(w + .12, 1.2, d + .12), 0, -.3, 0, { c: 0xd0c9bb });
    put(stone ? 'stone' : 'plaster', box(w, h, d), 0, h / 2 + .2, 0);
    const top = h + .2, rise = d * (o.pitch || .62), ang = Math.atan2(rise, d / 2), half = d / 2 + .3, L = half / Math.cos(ang), rc = roof === 'slate' ? (o.rc || SLATE) : 0xf0e0b8;
    for (const s of [-1, 1]) {
      put(roof, box(w + .55, roof === 'thatch' ? .24 : .13, L), 0, top + rise - half / 2 * Math.tan(ang) + .06, s * half / 2, { rx: s * ang, c: rc });
      const g = new THREE.Shape(); g.moveTo(-d / 2, 0); g.lineTo(d / 2, 0); g.lineTo(0, rise); g.closePath();
      put(stone ? 'stone' : 'plaster', extrude(g, .12), s * (w / 2 - .06), top, 0, { ry: Math.PI / 2 });
    }
    put('timber', box(w + .6, .12, .14), 0, top + rise + .1, 0, { c: DARKWOOD });
    if (!stone) {
      const b = .1;
      for (const sz of [-1, 1]) {
        const zz = sz * (d / 2 + .02);
        for (let i = 0; i <= 3; i++) put('timber', box(b, h, .06), -w / 2 + b / 2 + (w - b) * i / 3, h / 2 + .2, zz, { c: DARKWOOD });
        for (const yy of [.25, h * .55 + .2, h + .14]) put('timber', box(w, b, .07), 0, yy, zz, { c: DARKWOOD });
        put('timber', box(b, h * .62, .055), -w / 3, h * .82 - .1, zz, { rz: .8, c: DARKWOOD });
      }
      for (const sx of [-1, 1]) { const xx = sx * (w / 2 + .02); for (const zz of [-d / 2 + b / 2, 0, d / 2 - b / 2]) put('timber', box(.06, h, b), xx, h / 2 + .2, zz, { c: DARKWOOD }); put('timber', box(.07, b, d), xx, h + .16, 0, { c: DARKWOOD }); put('timber', box(.07, rise * .85, b), xx, top + rise * .42, 0, { c: DARKWOOD }); }
    }
    put('timber', box(.5, .95, .08), w * .05, .65, d / 2 + .05, { c: 0x7a5a3c });
    put('glow', box(.3, .32, .06), -w * .28, h * .5 + .2, d / 2 + .04, { c: 0x2c2822 }); put('glow', box(.3, .32, .06), w * .34, h * .5 + .2, d / 2 + .04, { c: 0x2c2822 });
    if (o.chimney !== false) put('stone', box(.42, rise + 1.2, .42), w * .3, top + rise * .55, -d * .18, { c: 0xc9c1b3 });
  });
}
function rough(g, k) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + (hash(Math.round(p.getX(i) * 90), Math.round(p.getY(i) * 90) + Math.round(p.getZ(i) * 90) * 77) - .5) * k; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } return g; }

// ---------- castle parts ----------
const WALL_H = 4.2, DEEP = 14;
/* The two walls (g: 1 on a wall is the tall, wide one), each in stone (also elven and old stone) and in timber. Across the wall + is outside.
   top: where men stand, crest: how high it stops things, rail: what sticks up at its outer edge, half: half its thickness, walk: the strip they can walk on, mid: the middle of it,
   lanes: where you place them, solid: the ground it covers, end: how far that goes past its ends, strong: how much it takes, next to an ordinary wall. */
const WALLS = [
  { top: WALL_H, crest: WALL_H, rail: .75, half: .82, walk: [-.82, .5], mid: -.13, lanes: [.22, -.52], solid: [-.98, 1.02], end: .7, strong: 1 },
  { top: 2.6, crest: 3.6, rail: 0, half: .82, walk: [-.95, .32], mid: -.31, lanes: [.05, -.67], solid: [-1.08, .85], end: .2, strong: .5 },
  { top: 6.4, crest: 6.4, rail: .8, half: 1.25, walk: [-1.2, .95], mid: -.1, lanes: [.58, -.55], solid: [-1.5, 1.6], end: 1.3, strong: 2 },
  { top: 4.2, crest: 4.2, rail: 1.1, half: 1.1, walk: [-1.1, .68], mid: -.2, lanes: [.36, -.66], solid: [-1.35, 1.35], end: .3, strong: 1 }];
const wallOf = o => WALLS[(o.g ? 2 : 0) + (o.m === 1 ? 1 : 0)];
/* What a part is made of (m): 0 stone, 1 timber, 2 elven, 3 old stone. */
const look = m => m === 3 ? { mt: 'rag', c: 0xffffff, base: 0xb9b2a2, trim: 0xece6d8 } : m === 2 ? { mt: 'pale', c: 0xffffff, base: 0xd9d3c1, trim: 0xf6eedb } : m ? { mt: 'timber', c: 0xf0e2cb, base: 0xc4b195, trim: DARKWOOD } : { mt: 'stone', c: 0xffffff, base: 0xd8d2c6, trim: 0xe8e2d6 };
function crenel(l, len, y, z, along = 'x') {
  const n = Math.max(2, Math.round(len / .95)), s = len / n;
  for (let i = 0; i < n; i++) { const u = -len / 2 + s * (i + .5); put(l.mt, along === 'x' ? box(.55, .55, .3) : box(.3, .55, .55), along === 'x' ? u : z, y, along === 'x' ? z : u, { c: l.c }); }
}
const slit = (x, y, z, ry = 0) => put('plain', box(.1, .72, .06), x, y, z, { ry, c: INK });

/* Local x runs along the wall, +z is the outside. chunks: [{u0,u1,y}] with y the ground under that stretch. cut: ends that stop flat against a gate. */
function buildWall(len, chunks, m, broken = [], g = 0, cut = []) {
  const l = look(m), W = wallOf({ m, g }), t = g ? W.half * 2 : W.half * 2 + .01, h = g ? W.top : WALL_H;
  for (const k of chunks) at((k.u0 + k.u1) / 2 - len / 2, k.y, 0, 0, () => {
    const L = k.u1 - k.u0; if (g) return m === 2 ? elf.great(L, W) : m === 3 ? celt.great(L, W) : m ? greatTimber(L, W) : greatStone(l, L, W); if (m === 2) return elf.wall(L, t); if (m === 3) return celt.wall(L, t);
    if (m) {
      const n = Math.max(1, Math.round(L / .33)), s = L / n;
      for (let i = 0; i < n; i++) { const u = -L / 2 + s * (i + .5), top = 3.7 + rr(-.12, .12); put('timber', cyl(.155, .165, top + 4, 6), u, top / 2 - 2, .5, { c: 0xe2d0b2, ry: rnd() * 3 }); put('timber', cyl(.01, .155, .4, 6), u, top + .2, .5, { c: 0xf5e8d0 }); }
      for (const y of [1.1, 2.9]) put('timber', box(L, .13, .12), 0, y, .3, { c: DARKWOOD });
      put('timber', box(L, .1, 1.28), 0, 2.55, -.31, { c: OAK });
      for (let i = 0, q = Math.max(1, Math.round(L / 2)); i < q; i++) put('timber', box(.14, 6.5, .14), -L / 2 + (i + .5) * L / q, -.75, -.82, { c: DARKWOOD });
      return;
    }
    put('stone', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('stone', box(L, DEEP + .55, t + .4), 0, (.55 - DEEP) / 2, 0, { c: l.base });
    put('stone', box(L, .16, t + .2), 0, h - .1, 0, { c: l.trim }); put('stone', box(L, .5, .3), 0, h + .22, t / 2 - .08); crenel(l, L - .1, h + .74, t / 2 - .08);
    for (let u = -L / 2 + 2.4; u < L / 2 - 1.6; u += 3.4) { put('stone', box(.7, h - .7, .5), u, h / 2 - .5, t / 2 + .2, { c: 0xe4ded2 }); slit(u + 1.4, h * .55, t / 2 + .01); }
  });
  [[-len / 2, chunks[0], -1], [len / 2, chunks.at(-1), 1]].forEach(([u, k, sg], q) => {
    if (!broken[q]) return;
    if (m === 1) { for (let i = 0; i < (g ? 8 : 3); i++) { const top = rr(.5, g ? 3 : 2.2); put('timber', cyl(.12, .165, top + 2, 6), u + sg * (.2 + i % 3 * .36), k.y + top / 2 - 1, g ? (i % 2 ? .92 : -.95) + rr(-.2, .2) : .5 + rr(-.15, .15), { rz: rr(-.3, .3), rx: rr(-.25, .25), c: 0xa08a6c }); } return; }
    [.76, .47, .2].forEach((f, i) => { const H = h * f * rr(.85, 1.12), W = rr(.46, .6); put(l.mt, box(W, H + 3, t * rr(.84, .98)), u + sg * (.24 + i * .5), k.y + H / 2 - 1.5, rr(-.05, .05), { c: 0xdcd6ca }); put(l.mt, box(rr(.3, .5), .3, rr(.35, .6)), u + sg * (.24 + i * .5), k.y + H + .1, rr(-.3, .3), { ry: rnd() * 3, rz: rr(-.3, .3) }); });
    for (let i = 0; i < 7; i++) put(l.mt, box(rr(.3, .55), rr(.2, .32), rr(.3, .5)), u + sg * rr(0, .16), k.y + rr(h * .6, h - .1), rr(-.45, .45), { ry: rr(-.15, .15) });
  });
  const r = W.half + (g ? .1 : .16); if (m !== 1) for (const [u, k] of [[-len / 2, chunks[0]], [len / 2, chunks.at(-1)]].filter((_, q) => !broken[q] && !cut[q])) { put(l.mt, cyl(r, r, h + DEEP + .02, 16), u, k.y + (h - DEEP) / 2 + .01, 0); put(l.mt, cyl(r + .12, r + .12, .2, 16), u, k.y + h - .1, 0, { c: l.trim }); }
}
/* The tall wall in stone: a stepped foot, a parapet on brackets, and room for two rows of men behind it. */
function greatStone(l, L, W) {
  const h = W.top, f = W.half, t = f * 2, bays = Math.max(1, Math.round(L / 3.4)), s = L / bays;
  put('stone', box(L, h + DEEP, t), 0, (h - DEEP) / 2, 0); put('stone', box(L, DEEP + .95, t + .5), 0, (.95 - DEEP) / 2, 0, { c: l.base }); put('stone', box(L, .16, t + .58), 0, .98, 0, { c: l.trim });
  put('stone', box(L, .16, t + .18), 0, 3.7, 0, { c: l.trim }); put('stone', box(L, .18, t + .3), 0, h - .1, 0, { c: l.trim });
  for (let i = 0, n = Math.max(2, Math.round(L / .68)); i < n; i++) { const u = -L / 2 + (i + .5) * L / n; put('stone', box(.26, .34, .36), u, h - .34, f + .14, { c: 0xe4ded2 }); put('stone', box(.26, .22, .2), u, h - .6, f + .08, { c: 0xe4ded2 }); }
  put('stone', box(L, .55, .36), 0, h + .24, f + .1); put('stone', box(L, .16, .22), 0, h + .04, -f + .05, { c: l.trim });
  for (let i = 0, n = Math.max(2, Math.round(L / 1.02)); i < n; i++) put(l.mt, box(.6, .6, .36), -L / 2 + (i + .5) * L / n, h + .8, f + .1, { c: l.c });
  for (let i = 0; i < bays; i++) { const u = -L / 2 + (i + .5) * s; put('stone', box(.95, h - 1.5, .5), u, (h - 1.5) / 2, f + .2, { c: 0xe4ded2 }); put('stone', box(.8, h - .6, .3), u, (h - .6) / 2, -f - .1, { c: 0xe4ded2 }); if (s > 2.4) { slit(u + s / 2 - (i === bays - 1 ? .5 : 0), 2.2, f + .02); slit(u - s / 4 - .12, 4.6, f + .02); slit(u + s / 4 + .12, 4.6, f + .02); } }
}
/* The same in timber: two rows of logs with earth between them and planks on top. */
function greatTimber(L, W) {
  const h = W.top, n = Math.max(1, Math.round(L / .36)), s = L / n;
  for (let i = 0; i < n; i++) { const u = -L / 2 + s * (i + .5), top = h + .95 + rr(-.12, .12); put('timber', cyl(.17, .185, top + 4, 6), u, top / 2 - 2, .92, { c: 0xe2d0b2, ry: rnd() * 3 }); put('timber', cyl(.01, .17, .42, 6), u, top + .21, .92, { c: 0xf5e8d0 }); put('timber', cyl(.17, .185, h + 3.8, 6), u, (h - 4.2) / 2, -.95, { c: 0xcdb892, ry: rnd() * 3 }); }
  put('vc', box(L, h + 3.6, 1.66), 0, (h - 4) / 2 - .1, -.02, { c: 0x6e5b42 });
  for (let i = 0, q = Math.max(1, Math.round(L / .42)); i < q; i++) put('timber', box(L / q * .93, .1, 1.95), -L / 2 + (i + .5) * L / q, h - .05, -.2, { c: rnd() < .5 ? OAK : 0xd9c6a8 });
  for (const [y, z] of [[1.1, 1.13], [3.2, 1.13], [1.6, -1.16], [3.5, -1.16]]) put('timber', box(L, .15, .13), 0, y, z, { c: DARKWOOD });
  for (let i = 0, q = Math.max(1, Math.round(L / 2)); i < q; i++) { const u = -L / 2 + (i + .5) * L / q; put('timber', box(.17, .17, 2.75), u, h - .24, 0, { c: DARKWOOD }); put('timber', box(.15, 3.1, .15), u, 1.05, 1.42, { rx: -.2, c: DARKWOOD }); put('timber', box(.15, 2.9, .15), u, 1, -1.38, { rx: .16, c: DARKWOOD }); }
}
/* Local x runs along the bridge; ya and yb are the ground heights at its ends, low is the river bed. */
/* Elven bridges have wide arches: how many, how far apart, half their width (paths.js asks too, for where the piers stand). */
export const ARCH = len => { const n = Math.max(1, Math.round((len - 1.2) / 7)), span = (len - 1.2) / n; return [n, span, Math.min(span / 2 - .22, 3.4)]; };
function buildBridge(len, ya, yb, low, m) {
  const rise = Math.min(.8, len * .07), top = u => ya + (yb - ya) * u + 4 * rise * u * (1 - u) + .12, X = u => (u - .5) * len, W = 2.6;
  if (m === 1) {
    const n = Math.round(len / .34);
    for (let i = 0; i < n; i++) { const u = (i + .5) / n; put('timber', box(len / n * .9, .1, W), X(u), top(u), 0, { rz: Math.atan((top(u + .01) - top(u - .01)) / (len * .02)), c: rnd() < .5 ? 0xf0e2cb : 0xd9c6a8 }); }
    const q = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= q; i++) for (const k of [-1, 1]) { const u = i / q, h = top(u) - low + 1; put('timber', box(.16, h + .8, .16), X(u), top(u) + .8 - (h + .8) / 2, k * W / 2, { c: DARKWOOD }); if (i < q) { const v = (i + 1) / q, d = len / q; put('timber', box(d + .1, .1, .1), (X(u) + X(v)) / 2, (top(u) + top(v)) / 2 + .7, k * W / 2, { rz: Math.atan((top(v) - top(u)) / d), c: OAK }); } }
    return;
  }
  const n = Math.max(1, Math.round((len - 1.2) / 3)), span = (len - 1.2) / n, r = Math.min(span / 2 - .22, 1.6), bot = low - 1.2, s = new THREE.Shape(); if (m === 2) return elf.bridge(len, top, X, low, W);
  s.moveTo(-len / 2, bot); for (let i = 0; i <= 20; i++) s.lineTo(X(i / 20), top(i / 20)); s.lineTo(len / 2, bot);
  for (let i = n - 1; i >= 0; i--) { const cx = -len / 2 + .6 + span * (i + .5), cy = Math.max(bot + .1, top(cx / len + .5) - r - .4); s.lineTo(cx + r, bot); s.lineTo(cx + r, cy); s.absarc(cx, cy, r, 0, Math.PI, false); s.lineTo(cx - r, bot); }
  s.closePath(); if (m === 3) { put('rag', extrude(s, W), 0, 0, 0); return celt.rail(len, top, X, W); } put('stone', extrude(s, W), 0, 0, 0, { c: 0xe6dfd0 });
  const p = new THREE.Shape(); for (let i = 0; i <= 20; i++) p[i ? 'lineTo' : 'moveTo'](X(i / 20), top(i / 20) - .2); for (let i = 20; i >= 0; i--) p.lineTo(X(i / 20), top(i / 20) + .5); p.closePath();
  for (const k of [-1, 1]) put('stone', extrude(p, .26), 0, 0, k * (W / 2 - .05));
}
/* A wooden bridge high up between two towers, or a tower and a wall. x0 x1: where it starts and ends along local x, ya yb: how high, ends: { tower: 1 if it goes in at a door there, face: how far
   the front of the wall is from its end }, pale: the lighter wood the elves use. */
function buildHigh(x0, x1, ya, yb, ends, m) {
  const L = x1 - x0, top = u => ya + (yb - ya) * u + .06, tilt = Math.atan((yb - ya) / L), S = L / Math.cos(tilt), fair = m === 2, oak = fair ? 0xfff4de : OAK, dark = fair ? 0xe2d2ae : DARKWOOD, n = Math.max(2, Math.round(L / .32)), at3 = (u, y) => [x0 + L * u, top(u) + y];
  for (let i = 0; i < n; i++) { const [x, y] = at3((i + .5) / n, -.04); put('timber', box(L / n * .92, .09, 1.74 - rr(0, .08)), x, y, 0, { rz: tilt, c: fair ? 0xfff8ea : rnd() < .5 ? 0xe8d6ba : 0xcdb592 }); }
  const [mx, my] = at3(.5, 0), q = Math.max(2, Math.round(L / 1.5));
  for (const k of [-1, 1]) {
    put('timber', box(S, .2, .16), mx, my - .18, k * .6, { rz: tilt, c: dark }); put('timber', box(S, .09, .1), mx, my + .84, k * .86, { rz: tilt, c: oak }); put('timber', box(S, .06, .06), mx, my + .44, k * .86, { rz: tilt, c: oak });
    for (let i = 0; i <= q; i++) { const [x, y] = at3(Math.min(1 - .06 / L, Math.max(.06 / L, i / q)), .38); put('timber', box(.11, 1.04, .11), x, y, k * .86, { c: dark }); }
    ends.forEach((e, i) => {
      const s = i ? -1 : 1, x = (i ? x1 : x0) + s * (e.face || 0), y = (i ? yb : ya); if (L < 3.4) return; const r = Math.min(1.7, L * .32), a = Math.atan2(1.5, r);
      put('timber', box(Math.hypot(r, 1.5), .15, .15), x + s * r / 2, y - 1.02, k * .6, { rz: s * a + tilt * .5, c: dark }); put('timber', box(.16, 1.9, .16), x + s * .04, y - 1.1, k * .6, { c: dark });
    });
  }
  ends.forEach((e, i) => { if (!e.tower) return; const s = i ? -1 : 1, x = (i ? x1 : x0) + s * (fair ? .22 : .06), y = (i ? yb : ya); for (const k of [-1, 1]) put('timber', box(.52, 1.9, .2), x - s * .16, y + .95, k * .78, { c: dark }); put('timber', box(.56, .24, 1.96), x - s * .16, y + 1.98, 0, { c: dark }); put('plain', box(.06, 1.84, 1.4), x - s * .02, y + .95, 0, { c: 0x17120e }); });
}
/* Cuts an opening in what a wall has standing on top: between x0 and x1, above y0, on the side where z > z0. For a bridge that ends there. */
function notch(g, x0, x1, y0, z0) {
  const names = Object.keys(g.attributes), A = names.map(n => g.attributes[n]), P = names.indexOf('position'), out = names.map(() => []), vert = i => A.map(a => Array.from({ length: a.itemSize }, (_, j) => a.array[i * a.itemSize + j]));
  const emit = l => { for (let i = 1; i + 1 < l.length; i++) for (const v of [l[0], l[i], l[i + 1]]) v.forEach((a, j) => out[j].push(...a)); };
  const cut = (l, ax, v, s) => { const r = []; l.forEach((a, i) => { const b = l[(i + 1) % l.length], p = s * (a[P][ax] - v), q = s * (b[P][ax] - v); if (p >= 0) r.push(a); if (p * q < 0) { const t = p / (p - q); r.push(a.map((w, j) => w.map((c, k) => c + (b[j][k] - c) * t))); } }); return r; };
  const p = A[P].array; for (let i = 0; i < p.length / 9; i++) {
    const o = i * 9, X = [p[o], p[o + 3], p[o + 6]], Y = Math.max(p[o + 1], p[o + 4], p[o + 7]), z = (p[o + 2] + p[o + 5] + p[o + 8]) / 3, l = [0, 1, 2].map(j => vert(i * 3 + j)); if (Math.max(...X) <= x0 || Math.min(...X) >= x1 || Y <= y0 || z <= z0) { emit(l); continue; }
    emit(cut(l, 0, x0, -1)); emit(cut(l, 0, x1, 1)); emit(cut(cut(cut(l, 0, x0, 1), 0, x1, -1), 1, y0, -1));
  }
  const r = new THREE.BufferGeometry(); names.forEach((n, j) => r.setAttribute(n, new THREE.BufferAttribute(new Float32Array(out[j]), A[j].itemSize))); return r;
}
/* A drawbridge: the hinge is at 0 0 0 and the planks reach len along x. Its chain is 4 long, along x. */
function buildLeaf(len) {
  const n = Math.round(len / .32), W = 2.3, H = Math.PI / 2, dark = 0x3a3632; for (let i = 0; i < n; i++) put('timber', box(len / n * .93, .12, W - rr(0, .07)), (i + .5) * len / n, .04, 0, { c: rnd() < .5 ? 0xe8d6ba : 0xcdb592 });
  for (const k of [-1, 1]) { put('timber', box(len - .1, .17, .2), len / 2, -.1, k * .74, { c: OAK }); put('iron', box(len - .2, .03, .08), len / 2, .11, k * .98, { c: dark }); put('iron', new THREE.TorusGeometry(.09, .03, 5, 10), len * .8, .17, k * 1.02, { c: dark }); }
  for (const u of [.18, .5, .82]) put('timber', box(.2, .13, W - .1), len * u, -.13, 0, { c: DARKWOOD }); put('iron', box(.09, .2, W + .06), len - .04, .01, 0, { c: dark }); put('timber', cyl(.12, .12, W + .3, 10), 0, -.03, 0, { rx: H, c: DARKWOOD });
}
const buildChain = () => { for (let i = 0; i < 16; i++) put('iron', box(.29, .045, .12), (i + .5) * .25, 0, 0, { rx: i % 2 ? Math.PI / 2 : 0, c: 0x57524b }); };
const SIZE = { round: [2, 2], square: [1.85, 1.85], keep: [3.3, 3.3], gate: [1.9, 1.7] };
const FLOOR_H = { round: 3.2, square: 3.2, keep: 3.7, gate: 6 };
function floor(kind, m, root) {
  if (m === 2) return elf.floor(kind, root); if (m === 3) return celt.floor(kind, root);
  const l = look(m), h = FLOOR_H[kind], [a, b] = SIZE[kind];
  if (kind === 'round') {
    put(l.mt, cyl(2, 2, h), 0, h / 2, 0, { c: l.c });
    if (root) { put(l.mt, cyl(2.03, 2.45, 1.3), 0, .6, 0, { c: l.base }); put(l.mt, cyl(2.45, 2.45, DEEP), 0, -DEEP / 2, 0, { c: l.base }); } else put(l.mt, cyl(2.09, 2.09, .16), 0, .06, 0, { c: l.trim });
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + .4; slit(Math.sin(q) * 2, 1.9, Math.cos(q) * 2, q); }
    if (m) for (let i = 0; i < 10; i++) { const q = i * Math.PI / 5; put('timber', box(.2, h, .14), Math.sin(q) * 2, h / 2, Math.cos(q) * 2, { ry: q, c: DARKWOOD }); }
    return;
  }
  if (kind === 'gate') {
    const s = new THREE.Shape(); s.moveTo(-a, -.4); s.lineTo(-1, -.4); s.lineTo(-1, 1.8); if (m) { s.lineTo(-.55, 2.75); s.lineTo(.55, 2.75); s.lineTo(1, 1.8); } else s.absarc(0, 1.8, 1, Math.PI, 0, true); s.lineTo(1, -.4); s.lineTo(a, -.4); s.lineTo(a, h); s.lineTo(-a, h); s.closePath();
    put(l.mt, extrude(s, 2 * b), 0, 0, 0, { c: l.c }); put(l.mt, box(2 * a, DEEP, 2 * b), 0, -DEEP / 2 - .03, 0, { c: l.base });
    for (let i = -3; i <= 3; i++) put('iron', box(.07, 1.5, .07), i * .28, 2.15, b - .35, { c: 0x3a3632 }); for (let i = 0; i < 4; i++) put('iron', box(1.96, .07, .07), 0, 1.55 + i * .36, b - .35, { c: 0x3a3632 });
    for (const k of [-1, 1]) put('timber', box(.12, 2.5, 1), k * .92, 1.25, -b + .7, { c: OAK });
    window_(0, 4.6, b + .01, 0, .36, .8); window_(0, 4.6, -b - .01, Math.PI, .36, .8);
    if (m) for (const x of [-a, a]) for (const z of [-b, b]) put('timber', box(.3, h, .3), x, h / 2, z, { c: DARKWOOD });
    return;
  }
  put(l.mt, box(2 * a, h, 2 * b), 0, h / 2, 0, { c: l.c });
  if (root) put(l.mt, box(2 * a + .6, DEEP + .9, 2 * b + .6), 0, (.9 - DEEP) / 2, 0, { c: l.base }); else put(l.mt, box(2 * a + .18, .16, 2 * b + .18), 0, .06, 0, { c: l.trim });
  const cw = kind === 'keep' ? 1.7 : .5, off = kind === 'keep' ? a - .35 : a - .2;
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(l.mt, box(cw, h, cw), x * off, h / 2, z * off, { c: m ? DARKWOOD : 0xf4eee2 });
  for (let k = 0; k < 4; k++) at(0, 0, 0, k * Math.PI / 2, () => {
    if (kind === 'square') return void slit(0, 1.9, a + .01);
    put(l.mt, box(.9, h, .4), 0, h / 2, a + .1, { c: m ? DARKWOOD : 0xe9e3d7 });
    for (const x of [-1.25, 1.25]) window_(x, 2, a + .02, 0, root ? .28 : .5, root ? .8 : 1.3);
    if (root && !k) put('timber', box(.95, 1.6, .1), 0, .8, a + .34, { c: 0x7a5a3c });
  });
}
function battlements(cls, m) {
  if (m === 2) return elf.battlements(cls); if (m === 3) return celt.battlements(cls);
  const l = look(m), [a, b] = SIZE[cls];
  if (cls === 'round') {
    put(l.mt, cyl(2.3, 2, .5), 0, -.15, 0, { c: l.trim });
    const g = new THREE.LatheGeometry([[1.95, 0], [2.3, 0], [2.3, .55], [1.95, .55], [1.95, 0]].map(p => new THREE.Vector2(...p)), 32).toNonIndexed(); g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 2);
    put(l.mt, g, 0, .08, 0, { c: l.c }); put('timber', cyl(1.96, 1.96, .06), 0, .12, 0, { c: OAK });
    for (let i = 0; i < 13; i++) { const q = i / 13 * Math.PI * 2; put(l.mt, box(.52, .55, .34), Math.sin(q) * 2.13, .88, Math.cos(q) * 2.13, { ry: q, c: l.c }); }
    return;
  }
  put('timber', box(2 * a, .06, 2 * b), 0, .06, 0, { c: OAK }); put(l.mt, box(2 * a + .3, .18, 2 * b + .3), 0, -.08, 0, { c: l.trim });
  for (const k of [-1, 1]) { put(l.mt, box(2 * a + .2, .5, .3), 0, .3, k * (b - .05), { c: l.c }); put(l.mt, box(.3, .5, 2 * b + .2), k * (a - .05), .3, 0, { c: l.c }); crenel(l, 2 * a, .82, k * (b - .05)); crenel(l, 2 * b - .5, .82, k * (a - .05), 'z'); }
  if (cls === 'keep') for (const x of [-1, 1]) for (const z of [-1, 1]) at(x * (a - .35), 0, z * (a - .35), 0, () => { put(l.mt, box(1.7, 2.2, 1.7), 0, 1.1, 0, { c: l.c }); put(l.mt, box(2, .3, 2), 0, 2.3, 0, { c: l.trim }); for (const p of [-1, 1]) for (const q of [-1, 1]) put(l.mt, box(.55, .6, .55), p * .72, 2.7, q * .72, { c: l.c }); });
}
const roofH = (cls, onB) => cls === 'round' ? 4 : cls === 'keep' ? (onB ? 2.7 : 4) : 3;
function roof(cls, m, onB) {
  if (m === 2) return elf.roof(cls, onB, roofH(cls, onB)); if (m === 3) return celt.roof(cls, onB, roofH(cls, onB));
  const [a] = SIZE[cls], h = roofH(cls, onB), c = m ? 0xf0e0b8 : SLATE, mt = m ? 'thatch' : 'slate';
  if (cls === 'round') { for (let i = 0; i < 6; i++) { const q = i / 6 * Math.PI * 2; put('timber', box(.14, 1.3, .14), Math.sin(q) * 1.8, -.3, Math.cos(q) * 1.8, { c: DARKWOOD }); } put(mt, cyl(.02, 2.62, h), 0, h / 2 + .1, 0, { c }); }
  else if (cls === 'keep') put(mt, pyramid(onB ? 2.6 : 3.7, h), 0, h / 2 + (onB ? -.9 : 0), 0, { c });
  else { for (const x of [-1, 1]) for (const z of [-1, 1]) put('timber', box(.16, 1.3, .16), x * (a - .3), -.3, z * (a - .3), { c: DARKWOOD }); put(mt, pyramid(a + .5, h), 0, h / 2 + .1, 0, { c }); }
}
/* What is left standing when a floor breaks: a jagged stub. */
function ruin(cls, m, root) {
  const l = look(m), [a, b] = SIZE[cls], c = m === 1 ? 0x7d6a55 : 0xe6e0d4, lean = rnd() * 6.3, bit = (x, z, ry) => { if (rnd() < .1) return; const H = rr(.35, 1) + Math.max(0, Math.cos(Math.atan2(x, z) - lean)) * rr(1, 2.1); put(l.mt, box(.86, H + .3, .5), x, H / 2 - .15, z, { ry, c }); if (rnd() < .5) put(l.mt, box(.4, .3, .4), x, H + .08, z, { ry: ry + rr(-.5, .5), rz: rr(-.3, .3), c }); };
  if (cls === 'round') { for (let i = 0; i < 14; i++) { const q = i / 14 * Math.PI * 2; bit(Math.sin(q) * 1.76, Math.cos(q) * 1.76, q); } if (root) { put(l.mt, cyl(2.12, 2.45, .7), 0, .1, 0, { c: l.base }); put(l.mt, cyl(2.45, 2.45, DEEP), 0, -DEEP / 2 - .2, 0, { c: l.base }); } }
  else {
    for (const k of [-1, 1]) { for (let x = -a + .4; x < a; x += .84) if (cls !== 'gate' || Math.abs(x) > 1) bit(x, k * (b - .25), 0); for (let z = -b + .9; z < b - .5; z += .84) bit(k * (a - .25), z, Math.PI / 2); }
    if (root) put(l.mt, box(2 * a + .6, DEEP + (cls === 'gate' ? 0 : .35), 2 * b + .6), 0, -DEEP / 2 + (cls === 'gate' ? -.03 : .17), 0, { c: l.base });
  }
  for (let i = 0; i < 12; i++) { const q = rnd() * 6.3, d = Math.sqrt(rnd()) * (b - .7); put(l.mt, box(rr(.3, .6), rr(.25, .4), rr(.3, .5)), Math.sin(q) * d, root ? .5 : .12, Math.cos(q) * d, { ry: rnd() * 3, rx: rr(-.5, .5), c }); }
}
/* A toy soldier on a round base, about 1 high, looking along +z. side: 0 red, 1 blue. type: 0 spearman, 1 archer, 2 crew of a siege engine,
   3 knight, 4 crossbowman, 5 swordsman (the numbers are in units.js). */
function soldier(side, type) {
  if (type > 49) return elite.folk(side ? BLUE : RED, type); if (type > 32) return kin.folk(side ? BLUE : RED, type, !!side); if (type > 18) return more.folk(side ? BLUE : RED, type); if (type > 11) return celt.folk(side ? BLUE : RED, type); if (type > 5) return folk(side, type);
  const c = side ? BLUE : RED, met = 0xa9abad, g = THREE, P = (geo, col, x, y, z, ry, rx, rz) => put('paint', geo, x, y, z, { c: col, ry, rx, rz });
  P(new g.CylinderGeometry(.27, .3, .08, 10), 0x2f2a20, 0, .04, 0); for (const k of [-1, 1]) P(new g.BoxGeometry(.1, .32, .12), 0x4a3b2c, k * .08, .23, -k * .03);
  P(new g.CylinderGeometry(.14, .19, .4, 8), c, 0, .55, 0); P(new g.CylinderGeometry(.168, .168, .05, 8, 1, true), 0x3d2c1d, 0, .5, 0); P(new g.SphereGeometry(.095, 7, 5), 0xc79a77, 0, .84, 0);
  if (type === 2) {
    P(new g.SphereGeometry(.115, 8, 4, 0, 6.3, 0, 1.6), 0x7a5a38, 0, .865, 0); P(new g.CylinderGeometry(.135, .14, .03, 8), 0x7a5a38, 0, .87, 0); for (const k of [-1, 1]) P(new g.BoxGeometry(.075, .3, .08), c, k * .17, .62, .1, 0, -1.2);
    P(new g.BoxGeometry(.2, .3, .03), 0x8a6a48, 0, .5, .165); P(new g.BoxGeometry(.035, .2, .02), met, .19, .46, 0); P(new g.BoxGeometry(.09, .03, .04), 0x3d2c1d, .19, .57, 0);
  } else if (type === 3) { // steel from head to foot, a pointed shield with a cross, sword held up
    const steel = 0xc3c7cb, pale = 0xece6da, s = new g.Shape(); s.moveTo(-.15, .16); s.lineTo(.15, .16); s.lineTo(.15, -.02); s.quadraticCurveTo(.13, -.16, 0, -.25); s.quadraticCurveTo(-.13, -.16, -.15, -.02); s.closePath();
    P(new g.CylinderGeometry(.115, .125, .2, 10), steel, 0, .87, 0); P(new g.CylinderGeometry(.08, .115, .05, 10), steel, 0, .995, 0); P(new g.BoxGeometry(.17, .024, .03), 0x1f1c19, 0, .895, .108); P(new g.BoxGeometry(.024, .15, .03), 0xd9b95c, 0, .86, .112);
    P(new g.ConeGeometry(.05, .24, 6), c, 0, 1.12, -.03, 0, -.45); for (const k of [-1, 1]) P(new g.SphereGeometry(.085, 8, 5), steel, k * .165, .715, 0); P(new g.CylinderGeometry(.165, .225, .24, 9), c, 0, .38, 0);
    P(new g.BoxGeometry(.085, .3, .095), steel, .19, .62, .09, 0, -1); P(new g.BoxGeometry(.036, .64, .014), 0xdfe3e6, .2, 1, .28, 0, .22); P(new g.BoxGeometry(.17, .03, .035), 0xd9b95c, .2, .69, .21, 0, .22);
    const e = () => new g.ExtrudeGeometry(s, { depth: .035, bevelEnabled: false, curveSegments: 4 }); P(e(), c, -.17, .56, .17, -.35); P(new g.BoxGeometry(.045, .34, .012), pale, -.183, .54, .208, -.35); P(new g.BoxGeometry(.24, .045, .012), pale, -.183, .6, .208, -.35);
  } else if (type === 4) { // wide-brimmed helmet, crossbow at the shoulder, big shield on his back
    P(new g.SphereGeometry(.105, 9, 4, 0, 6.3, 0, 1.6), met, 0, .875, 0); P(new g.CylinderGeometry(.13, .185, .035, 12), met, 0, .875, 0); for (const k of [-1, 1]) P(new g.BoxGeometry(.075, .3, .08), 0x9c8a63, k * .15, .64, .11, k * -.3, -1.25); P(new g.CylinderGeometry(.18, .215, .16, 8), 0x9c8a63, 0, .38, 0);
    P(new g.BoxGeometry(.05, .055, .5), 0x6b4a2b, .03, .71, .3); for (const k of [-1, 1]) { P(new g.BoxGeometry(.24, .03, .04), 0x4a4742, .03 + k * .115, .725, .47, k * .32); P(new g.BoxGeometry(.24, .01, .01), 0xe0d6bd, .03 + k * .115, .735, .37, k * -.18); } P(new g.CylinderGeometry(.01, .01, .3, 4), 0xc9b48a, .03, .745, .4, 0, Math.PI / 2);
    P(new g.BoxGeometry(.36, .52, .04), c, 0, .56, -.21, 0, .08); P(new g.BoxGeometry(.06, .5, .03), 0xece6da, 0, .56, -.238, 0, .08); P(new g.BoxGeometry(.38, .03, .05), 0x4a3b2c, 0, .81, -.19, 0, .08); P(new g.BoxGeometry(.09, .16, .07), 0x5a4028, .18, .42, -.05);
  } else if (type === 5) { // round helmet with a nose guard, big round shield, short broad sword
    P(new g.SphereGeometry(.115, 9, 5, 0, 6.3, 0, 1.7), met, 0, .865, 0); P(new g.BoxGeometry(.028, .11, .02), met, 0, .84, .108); P(new g.CylinderGeometry(.12, .12, .025, 9), 0xb08d4a, 0, .87, 0); P(new g.CylinderGeometry(.16, .21, .18, 8), 0x8d9094, 0, .39, 0);
    P(new g.BoxGeometry(.08, .3, .09), c, .18, .6, .1, 0, -1.15); P(new g.BoxGeometry(.055, .46, .014), 0xd5d9dc, .19, .8, .3, 0, .5); P(new g.BoxGeometry(.14, .028, .035), 0x6b4a2b, .19, .6, .19, 0, .5);
    P(new g.CylinderGeometry(.235, .235, .04, 14), 0xb08d4a, -.14, .56, .17, -.3, Math.PI / 2); P(new g.CylinderGeometry(.205, .205, .05, 14), c, -.142, .56, .174, -.3, Math.PI / 2); P(new g.BoxGeometry(.4, .05, .012), 0xece6da, -.15, .56, .202, -.3); P(new g.SphereGeometry(.06, 8, 4, 0, 6.3, 0, 1.57), met, -.15, .56, .195, 0, Math.PI / 2);
  } else if (type) {
    P(new g.ConeGeometry(.125, .2, 8), 0x5d5a38, 0, .93, -.02); P(new g.BoxGeometry(.07, .3, .08), c, -.17, .62, .1, 0, -1.1); P(new g.BoxGeometry(.07, .28, .08), c, .16, .6, .05, 0, -.6);
    P(new g.TorusGeometry(.32, .016, 4, 8, 2.4), 0x6b4a2b, -.18, .62, .03, -Math.PI / 2, 0, -1.2); P(new g.CylinderGeometry(.05, .04, .34, 6), 0x5a4028, .06, .62, -.17, 0, .2, .3);
  } else {
    P(new g.SphereGeometry(.112, 8, 4, 0, 6.3, 0, 1.75), met, 0, .86, 0); P(new g.ConeGeometry(.05, .1, 5), met, 0, .99, 0); P(new g.BoxGeometry(.08, .3, .09), c, .18, .58, .05, 0, -.5);
    P(new g.CylinderGeometry(.014, .014, 1.35, 4), 0x7a5b3c, .22, .72, .13); P(new g.ConeGeometry(.035, .15, 5), met, .22, 1.46, .13); P(new g.CylinderGeometry(.19, .19, .045, 10), c, -.15, .56, .17, -.35, Math.PI / 2); P(new g.ConeGeometry(.05, .05, 6), 0xd9c179, -.16, .56, .21, 0, Math.PI / 2);
  }
}
/* The fantasy fighters, same scale: 6 orc, 7 armoured orc, 8 troll (about two and a half men high), 9 elf archer, 10 elf swordsman, 11 dwarf. */
function folk(side, type) {
  const c = side ? BLUE : RED, g = THREE, H = Math.PI / 2, iron = 0x5b5853, dark = 0x3f3e43, gold = 0xd6b968, tan = 0xe2bfa0, P = (geo, col, x, y, z, ry, rx, rz) => put('paint', geo, x, y, z, { c: col, ry, rx, rz });
  const B = (w, h, d) => new g.BoxGeometry(w, h, d), Y = (a, b, h, n = 8, open) => new g.CylinderGeometry(a, b, h, n, 1, !!open), S = (r, a = 9, b = 6, part = Math.PI) => new g.SphereGeometry(r, a, b, 0, 6.3, 0, part), K = (r, h, n = 6) => new g.ConeGeometry(r, h, n), two = fn => { fn(-1); fn(1); };
  const flat = (pts, d = .035) => { const s = new g.Shape(); pts.forEach((p, i) => i ? p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return new g.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 5 }); };
  const size = (k, fn) => { const p = T; T = p.clone().multiply(M(0, 0, 0, 0, 0, 0, k)); fn(); T = p; };
  if (type === 6) { // bent forward, big ears, scrap iron cap, jagged blade
    const skin = 0x74824c, low = 0x5c693c; P(Y(.27, .3, .08, 10), 0x2f2a20, 0, .04, 0);
    two(k => { P(B(.1, .3, .12), low, k * .11, .22, -.03, 0, 0, k * .16); P(B(.12, .06, .19), 0x3d3022, k * .13, .11, .03); }); P(Y(.17, .23, .17, 7), 0x4a3c2a, 0, .37, 0); P(Y(.2, .15, .34, 8), c, 0, .56, .04, 0, .32); P(B(.06, .42, .03), 0x3d2c1d, 0, .57, .215, 0, .3, .75); P(S(.1), 0x4a3c2a, .17, .7, .06);
    P(S(.12), skin, 0, .8, .17); P(B(.14, .06, .1), low, 0, .735, .235); two(k => { P(K(.015, .065, 4), 0xe9e0c4, k * .05, .78, .285); P(K(.036, .19, 4), skin, k * .17, .83, .13, 0, 0, -k * 1.25); P(B(.024, .016, .01), 0xf0cf4a, k * .045, .825, .285); P(B(.08, .36, .085), skin, k * .225, .55, .14, 0, -.75); });
    P(S(.128, 8, 4, 1.5), iron, 0, .83, .155, 0, -.12); P(K(.028, .11, 5), iron, 0, .985, .14, 0, -.1); P(B(.052, .3, .016), 0x8b877c, .24, .62, .34, 0, .42); P(B(.075, .2, .016), 0x8b877c, .24, .83, .46, 0, .85); P(B(.13, .03, .04), 0x3d2c1d, .24, .48, .28, 0, .42);
    P(Y(.2, .2, .04, 7), 0x66503a, -.22, .52, .27, -.3, H); P(B(.36, .07, .014), c, -.228, .52, .297, -.3, 0, .5); P(S(.05, 7, 4, H), iron, -.226, .52, .292, 0, H);
  } else if (type === 7) size(1.12, () => { // black iron, spiked shoulders, crest, tall jagged shield
    const skin = 0x5f6a40; P(Y(.27, .3, .08, 10), 0x2f2a20, 0, .04, 0); two(k => { P(B(.125, .32, .145), dark, k * .1, .22, -.01); P(B(.13, .06, .2), 0x2b2a2e, k * .1, .11, .04); }); P(Y(.19, .26, .2, 8), c, 0, .4, 0); P(Y(.215, .175, .36, 8), dark, 0, .62, .01, 0, .1); P(B(.28, .22, .06), iron, 0, .64, .18, 0, .02); P(B(.045, .24, .03), gold, 0, .64, .208, 0, .02); P(Y(.195, .195, .05, 8, true), 0x3d2c1d, 0, .47, 0);
    two(k => { P(S(.125, 8, 5), iron, k * .24, .77, .01); P(K(.032, .15, 5), 0xb9b2a2, k * .28, .9, 0, 0, 0, -k * .55); P(K(.026, .11, 5), 0xb9b2a2, k * .33, .82, .02, 0, 0, -k * 1.1); P(B(.1, .32, .11), dark, k * .23, .58, .11, 0, -.8); });
    P(Y(.115, .14, .23, 8), dark, 0, .93, .05); P(S(.115, 8, 4, H), dark, 0, 1.04, .05); P(B(.15, .05, .03), skin, 0, .93, .172); two(k => P(B(.03, .016, .012), 0xf0cf4a, k * .038, .935, .19)); P(B(.026, .17, .035), dark, 0, .91, .185); P(B(.028, .15, .3), c, 0, 1.15, .02, 0, -.12); two(k => P(K(.026, .16, 5), 0xb9b2a2, k * .15, 1.06, .05, 0, 0, -k * .7));
    P(B(.05, .2, .05), 0x3d2c1d, .24, .5, .26, 0, .3); P(flat([[-.05, 0], [.05, 0], [.09, .5], [-.02, .62], [-.05, .4], [-.085, .34]], .02), 0xa9a69c, .25, .6, .29, H, 0, 0);
    P(flat([[-.17, .3], [-.06, .24], [.02, .33], [.09, .25], [.18, .31], [.17, -.16], [.06, -.3], [0, -.24], [-.07, -.34], [-.18, -.14]], .04), dark, -.22, .56, .2, -.3); P(flat([[-.12, .2], [-.05, .22], [.13, -.12], [.06, -.18]], .014), c, -.232, .56, .24, -.3); P(flat([[-.02, .22], [.06, .2], [-.03, -.2], [-.09, -.14]], .012), c, -.232, .56, .243, -.3);
  }); else if (type === 8) size(1.12, () => { // a mountain of a creature with a tree trunk; a flag on his back shows the side
    const skin = 0x7f8a7c, pale = 0x98a08c, low = 0x666f64, R = (geo, k = .1) => rough(geo, k); P(Y(.74, .8, .1, 16), 0x2f2a20, 0, .05, 0);
    two(k => { P(R(Y(.25, .27, .8, 9)), low, k * .33, .5, -.05, 0, 0, k * .08); P(R(B(.36, .17, .54)), low, k * .37, .18, .08); for (const i of [-1, 0, 1]) P(S(.065, 6, 4), pale, k * .37 + i * .11, .15, .36); }); P(R(S(.56, 11, 8).scale(1.08, 1.05, .95)), skin, 0, 1.15, .02); P(R(S(.46, 10, 7)), pale, 0, 1.08, .19); P(R(S(.62, 11, 7).scale(1.22, .8, .92)), skin, 0, 1.72, -.05); for (let i = 0; i < 4; i++) P(K(.09, .22, 5), low, 0, 2.18 - i * .16, -.22 - i * .13, 0, -.7 - i * .25);
    P(Y(.52, .6, .32, 10), 0x4a3c2a, 0, .78, .02); P(B(.44, .56, .05), c, 0, .64, .6, 0, -.06); P(B(.5, .5, .05), c, 0, .66, -.57, 0, .08); P(Y(.555, .555, .09, 12, true), 0x2f2318, 0, .93, .02); P(S(.1, 7, 4), iron, 0, .93, .57);
    P(R(S(.29, 10, 7).scale(1, .95, 1.1), .07), skin, 0, 1.92, .56); P(B(.44, .1, .16), low, 0, 2.02, .76, 0, .2); P(R(B(.4, .17, .3), .06), pale, 0, 1.76, .7); P(S(.085, 7, 5), pale, 0, 1.92, .88); two(k => { P(K(.045, .22, 5), 0xe9e0c4, k * .15, 1.9, .84, 0, .1, k * -.12); P(S(.032, 6, 4), 0xf5c93e, k * .12, 1.965, .83); P(K(.085, .34, 4), skin, k * .37, 2.0, .5, 0, 0, -k * 1.2); });
    two(k => { P(R(Y(.21, .18, .78, 9)), skin, k * .82, 1.45, .08, 0, -.25, k * .22); P(R(Y(.17, .22, .68, 9)), skin, k * .92, .98, .4, 0, -1.05); P(R(S(.21, 8, 6)), low, k * .92, .86, .72); });
    P(R(Y(.25, .1, 1.7, 9), .12), 0x6f5236, .92, 1.48, .98, 0, .36); P(Y(.235, .225, .12, 9), iron, .92, 1.9, 1.135, 0, .36); for (let i = 0; i < 7; i++) { const q = i * 2.4, y = 1.75 + (i % 3) * .19; P(K(.045, .2, 5), 0xb9b2a2, .92 + Math.cos(q) * .28, y, .98 + (y - 1.48) * .377 + Math.sin(q) * .28, -q, 0, -H); }
    P(S(.38, 9, 5, H), iron, -.7, 1.72, -.02, 0, 0, .35); P(B(.12, .03, .7), c, -.74, 2.1, -.02, 0, 0, .35); two(k => P(K(.05, .24, 5), 0xb9b2a2, -.82, 2.1, k * .2, 0, k * .4, .5)); P(B(.13, 1.25, .05), 0x3d2c1d, .02, 1.5, .56, 0, -.12, .72);
    P(Y(.03, .035, 1.5, 6), 0x5a4028, .25, 2.45, -.55); P(B(.035, .5, .66), c, .25, 2.88, -.89); P(S(.055, 6, 4), gold, .25, 3.22, -.55);
  }); else if (type === 9) size(1.06, () => { // tall and slim, long hair, a bow almost his own height
    const cloak = 0x66755c, hair = 0xdcc57e; P(Y(.25, .28, .08, 10), 0x2f3324, 0, .04, 0); two(k => P(B(.08, .34, .1), 0x5b4a35, k * .07, .23, -k * .03)); P(Y(.105, .2, .46, 9), c, 0, .53, 0); P(Y(.15, .15, .035, 9, true), gold, 0, .55, 0); P(Y(.07, .15, .08, 9), cloak, 0, .79, -.01); P(B(.035, .4, .02), gold, 0, .5, .165, 0, -.2);
    P(S(.09), tan, 0, .905, .01); P(S(.103, 9, 5, 1.75), hair, 0, .92, -.012); P(B(.15, .26, .045), hair, 0, .82, -.1, 0, .06); P(Y(.105, .105, .018, 10, true), gold, 0, .945, -.005, 0, .08); two(k => { P(K(.018, .11, 4), tan, k * .105, .93, -.01, 0, -.35, -k * .45); P(B(.03, .2, .03), hair, k * .085, .84, .045); }); P(B(.32, .6, .028), cloak, 0, .5, -.185, 0, .13);
    P(B(.062, .32, .07), c, -.165, .72, .15, 0, -1.4); P(B(.062, .28, .07), c, .155, .71, .06, -.5, -1.1); P(B(.075, .09, .08), 0x6b4a2b, -.165, .74, .25, 0, -1.4); P(new g.TorusGeometry(.46, .015, 5, 14, 2.3), 0xcfae6e, -.18, .72, -.1, -H, 0, -1.15); P(B(.006, .84, .006), 0xefe8d2, -.18, .72, .09); two(k => P(K(.018, .09, 4), 0xcfae6e, -.18, .72 + k * .45, .11, 0, k > 0 ? .5 : 2.64));
    P(Y(.048, .036, .38, 6), 0x7a5b34, .08, .68, -.23, 0, .2, .35); for (const i of [0, 1, 2]) P(B(.02, .09, .012), 0xf2ecd8, .0 + i * .022, .895, -.2 - i * .012, 0, .2, .35);
  }); else if (type === 10) size(1.07, () => { // golden scale armour, a tall helmet, a long curved sword
    P(Y(.25, .28, .08, 10), 0x2f3324, 0, .04, 0); two(k => P(B(.085, .32, .1), 0x8a7a4c, k * .075, .22, k * .02)); P(Y(.13, .235, .32, 10), c, 0, .37, 0); P(Y(.15, .175, .1, 10), gold, 0, .52, 0); P(Y(.14, .125, .28, 10), gold, 0, .66, 0); for (const y of [.58, .65, .72]) P(Y(.143, .143, .014, 10, true), 0xa88c45, 0, y, 0); P(Y(.14, .14, .04, 10, true), 0x5b3f2a, 0, .535, 0);
    P(S(.088), tan, 0, .885, .015); P(Y(.1, .112, .1, 10), gold, 0, .925, -.012); P(K(.1, .28, 10), gold, 0, 1.11, -.02, 0, -.1); two(k => { P(B(.02, .14, .07), gold, k * .098, .87, .035); P(K(.03, .16, 4), 0xf0e6c8, k * .115, 1.02, -.02, 0, -.3, -k * .35); P(flat([[0, .11], [.085, 0, 0, -.09], [-.085, 0, 0, .11]], .05), gold, k * .175, .78, -.02, k * H, 0, 0); }); P(flat([[0, 0], [.03, .22], [-.1, .1], [-.14, -.1], [-.05, -.05]], .02), c, .01, 1.12, -.08, H);
    P(B(.33, .66, .028), 0xe9e2cc, 0, .47, -.19, 0, .12); P(B(.075, .3, .085), gold, .185, .64, .1, 0, -1.05); P(B(.075, .28, .085), gold, -.17, .64, .1, 0, -.9); P(B(.03, .2, .032), 0x5b3f2a, .19, .6, .23, 0, .3); P(B(.11, .024, .035), gold, .19, .7, .26, 0, .3); P(B(.042, .4, .013), 0xe6eaed, .19, .9, .325, 0, .3); P(B(.036, .28, .012), 0xe6eaed, .19, 1.21, .455, 0, .52);
    const leaf = k => [[0, .34 * k], [.2 * k, .05 * k, 0, -.36 * k], [-.2 * k, .05 * k, 0, .34 * k]]; P(flat(leaf(1), .03), gold, -.19, .57, .185, -.35); P(flat(leaf(.8), .04), c, -.19, .57, .185, -.35); P(B(.014, .42, .012), gold, -.205, .565, .228, -.35);
  }); else if (type === 11) { // short and broad, mostly beard, a two-bladed axe
    const steel = 0xa3a8ad, beard = side ? 0xb06a2c : 0x9a4f24; P(Y(.3, .33, .08, 9), 0x2f2a20, 0, .04, 0); two(k => { P(B(.14, .17, .16), 0x4a4034, k * .115, .17, 0); P(B(.15, .07, .22), 0x33281c, k * .12, .115, .035); }); P(Y(.24, .285, .34, 8, true), 0x868b91, 0, .41, 0); P(Y(.29, .3, .035, 8, true), 0x6d7277, 0, .255, 0); P(B(.25, .28, .04), c, 0, .33, .262, 0, -.1); P(B(.27, .3, .04), c, 0, .38, -.255, 0, .1); P(Y(.279, .279, .06, 8, true), 0x4a3420, 0, .385, 0);
    two(k => { P(S(.115, 7, 4), steel, k * .245, .555, 0); P(B(.1, .24, .11), 0x868b91, k * .27, .45, .11, 0, -.9); P(B(.05, .22, .045), beard, k * .1, .5, .235, 0, -.15, k * .2); P(B(.055, .04, .05), gold, k * .125, .4, .255); });
    P(S(.125, 7, 5), 0xd29c78, 0, .69, .03); P(K(.155, .36, 7), beard, 0, .47, .185, 0, Math.PI - .12); P(S(.135, 7, 4), beard, 0, .625, .075); P(S(.032, 5, 3), 0xc98a68, 0, .71, .165); two(k => P(B(.075, .03, .03), beard, k * .045, .67, .168, 0, 0, -k * .3));
    P(S(.145, 9, 4, 1.6), steel, 0, .715, .02); P(Y(.15, .15, .04, 9, true), gold, 0, .725, .02); P(B(.03, .1, .02), gold, 0, .73, .166); P(B(.028, .05, .27), gold, 0, .84, .02); P(K(.03, .08, 5), gold, 0, .89, .02);
    P(Y(.02, .02, .95, 5, true), 0x7a5230, .29, .58, .24, 0, .16); P(flat([[-.055, .035], [-.2, .15], [-.27, 0, -.2, -.15], [-.055, -.035], [.055, -.035], [.2, -.15], [.27, 0, .2, .15], [.055, .035]], .03), 0xc9ced2, .275, .96, .3, H, 0, 0); P(K(.025, .1, 5), steel, .29, 1.09, .322, 0, .16); P(Y(.026, .026, .07, 5), gold, .29, .12, .165, 0, .16);
    P(Y(.2, .2, .05, 9), 0x6b4a2b, -.235, .42, .25, -.35, H); P(Y(.165, .165, .06, 9), c, -.236, .42, .252, -.35, H); P(S(.065, 6, 3, H), gold, -.245, .42, .277, 0, H); for (let i = 0; i < 4; i++) { const q = i * H + .78; P(B(.028, .028, .02), steel, -.245 + Math.cos(q) * .17, .42 + Math.sin(q) * .17, .275 + Math.cos(q) * .06); }
  }
}
/* Siege engines, all painted wood, looking along +z. Moving pieces are separate shapes. */
const PT = (geo, c, x = 0, y = 0, z = 0, o = {}) => put('paint', geo, x, y, z, { c, ...o }), B3 = (w, h, d) => new THREE.BoxGeometry(w, h, d), C3 = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const wheel = (x, z, r) => { PT(C3(r, r, .1, 12), 0x6b4a2b, x, r, z, { rz: Math.PI / 2 }); PT(C3(r * .3, r * .3, .16, 8), 0x2f2a26, x, r, z, { rz: Math.PI / 2 }); PT(B3(.115, r * 1.7, .06), 0x8a6a48, x, r, z); PT(B3(.115, .06, r * 1.7), 0x8a6a48, x, r, z); };
const LADDER = 5.5, s0 = 0xe9e4da;
const ENGINE = {
  /* stands upright on its foot */
  ladder() { for (const k of [-1, 1]) PT(B3(.075, LADDER, .1), 0x9a7448, k * .25, LADDER / 2, 0); for (let y = .3; y < LADDER; y += .36) PT(C3(.026, .026, .52, 6), 0xb58d5c, 0, y, 0, { rz: Math.PI / 2 }); },
  ram(s) {
    for (const x of [-.6, .6]) for (const z of [-.95, .95]) wheel(x, z, .27);
    for (const k of [-1, 1]) { PT(B3(.1, .12, 2.9), 0x7a5a38, k * .48, .42, 0); for (const z of [-1.3, 0, 1.3]) PT(B3(.09, 1, .09), 0x6b4a2b, k * .48, .9, z); for (let i = 0; i < 7; i++) PT(B3(.86, .05, .43), i % 2 ? 0x8a6a48 : 0x7d5c3c, k * .36, 1.62, -1.29 + i * .43, { rz: -k * .72 }); }
    PT(B3(.1, .1, 3.1), 0x5a4028, 0, 1.93, 0); for (const z of [-.7, .7]) PT(B3(1, .07, .07), 0x6b4a2b, 0, 1.38, z);
    PT(C3(.02, .02, .8, 5), 0x5a4028, 0, 2.3, -1.4); PT(B3(.03, .26, .46), s ? BLUE : RED, 0, 2.55, -1.64); for (const k of [-1, 1]) PT(B3(.03, .3, .3), s ? BLUE : RED, k * .56, 1.12, 0, { rx: .785 });
  },
  ramlog() { PT(C3(.15, .15, 3, 10), 0x7a5230, 0, .82, 0, { rx: Math.PI / 2 }); PT(C3(.17, .2, .34, 10), 0x4a4742, 0, .82, 1.62, { rx: Math.PI / 2 }); PT(C3(.06, .17, .16, 10), 0x5c5852, 0, .82, 1.87, { rx: Math.PI / 2 }); for (const z of [-.7, .7]) { PT(C3(.165, .165, .08, 10), 0x4a4742, 0, .82, z, { rx: Math.PI / 2 }); PT(C3(.018, .018, .5, 5), 0xc9b48a, 0, 1.13, z); } },
  cat(s) {
    for (const x of [-.62, .62]) for (const z of [-.85, .85]) wheel(x, z, .28);
    for (const k of [-1, 1]) { PT(B3(.14, .17, 2.3), 0x8a6540, k * .46, .44, 0); PT(B3(.12, 1.15, .14), 0x7a5a38, k * .46, 1.02, .3); PT(B3(.09, 1.15, .09), 0x6b4a2b, k * .46, .95, .72, { rx: -.7 }); }
    for (const z of [-1.05, 1.05]) PT(B3(1.05, .14, .14), 0x7a5a38, 0, .44, z); PT(B3(1.12, .16, .2), 0x6b4a2b, 0, 1.6, .3); PT(C3(.12, .12, .5, 8), 0xb8a582, 0, 1.6, .22, { rz: Math.PI / 2 }); PT(C3(.12, .12, .86, 10), 0xc9b48a, 0, .5, .05, { rz: Math.PI / 2 });
    PT(C3(.02, .02, .7, 5), 0x5a4028, .46, 1.9, .3); PT(B3(.03, .22, .4), s ? BLUE : RED, .46, 2.12, .1); for (const k of [-1, 1]) PT(B3(.03, .22, .5), s ? BLUE : RED, k * .545, .45, 0);
  },
  /* A siege tower in four pieces: the frame on wheels, the shaft (1 high, drawn as high as the wall asks), the top floor, and the gangway that falls on the wall. */
  towbed() { for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) { const q = -1.14 + i * .38, c = [0x6b4a2b, 0x7a5633, 0x5d4025][(i * 2 + r) % 3]; r % 2 ? PT(C3(.17, .17, 2.5, 6), c, q, r * .25 + .125, 0, { rx: Math.PI / 2 }) : PT(C3(.17, .17, 2.6, 6), c, 0, r * .25 + .125, q, { rz: Math.PI / 2 }); } },
  towbase() { for (const x of [-.86, .86]) for (const z of [-.8, .8]) wheel(x, z, .36); for (const k of [-1, 1]) { PT(B3(.16, .2, 2.4), 0x6b4a2b, k * .7, .5, 0); PT(B3(1.56, .2, .16), 0x6b4a2b, 0, .5, k * 1.08); } PT(C3(.05, .05, 1.9, 6), 0x8a6a48, 0, .78, -1.3, { rz: Math.PI / 2 }); },
  tow() {
    const wood = [0x8a6a48, 0x7d5c3c, 0x94734e, 0x765637]; for (const x of [-.94, .94]) for (const z of [-1.02, 1.02]) PT(B3(.15, 1, .15), 0x5f4229, x, .5, z);
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) PT(B3(.05, rr(.985, 1), .31), wood[rnd() * 4 | 0], k * .95, .5, -.82 + i * .33); for (let i = 0; i < 6; i++) PT(B3(.3, rr(.985, 1), .05), wood[rnd() * 4 | 0], -.8 + i * .32, .5, 1.05);
    for (const y of [.02, .34, .67]) { for (const k of [-1, 1]) PT(B3(.07, .022, 2.16), 0x4f3722, k * .99, y, 0); PT(B3(2, .022, .07), 0x4f3722, 0, y, 1.1); PT(B3(2, .018, .1), 0x5f4229, 0, y, -1.02); }
    for (const [x, y, w, h] of [[-.42, .2, .8, .24], [.44, .24, .74, .22], [-.4, .51, .84, .25], [.42, .5, .78, .28], [-.44, .82, .76, .24], [.4, .83, .8, .25]]) PT(B3(w, h, .03), [0x9a7a58, 0x8f6c4c, 0xa58564][rnd() * 3 | 0], x, y, 1.1 + rnd() * .015, { rz: rr(-.05, .05) });   // wet hides against fire
    for (const k of [-1, 1]) { for (const y of [.5, .8]) PT(B3(.02, .07, .09), 0x17120d, k * 1.0, y, .3); for (const x of [-.24, .24]) PT(B3(.06, 1, .07), 0x9a7448, k * .45 + x, .5, -.72); for (let i = 1; i < 15; i++) PT(B3(.46, .009, .05), 0xb58d5c, k * .45, i / 15, -.74); }
  },
  towtop(s) {
    const wood = [0x8a6a48, 0x7d5c3c, 0x94734e]; for (let i = 0; i < 6; i++) PT(B3(2.06, .08, .27), wood[i % 3], 0, -.05, -.28 + i * .28);
    for (const k of [-1, 1]) { PT(B3(.15, 1.05, .15), 0x5f4229, k * .94, .48, 1.02); PT(B3(.13, .8, .13), 0x5f4229, k * .94, .36, -1.02); for (let i = 0; i < 6; i++) PT(B3(.06, i % 2 ? .6 : .74, .33), wood[i % 3], k * .97, i % 2 ? .28 : .35, -.84 + i * .33); }
    for (let i = 0; i < 6; i++) PT(B3(.32, i % 2 ? .6 : .74, .06), wood[i % 3], -.8 + i * .32, i % 2 ? .28 : .35, -1.05); PT(C3(.022, .022, 1.3, 5), 0x5a4028, .94, 1.2, -1.02); PT(B3(.03, .3, .56), s ? BLUE : RED, .94, 1.66, -1.3);
  },
  /* from its hinge forwards */
  towflap() { for (const k of [-1, 1]) { for (const [z, h] of [[.2, .62], [.56, .5], [.9, .56]]) PT(B3(.05, h, .35), h > .55 ? 0x8a6a48 : 0x765637, k * .84, h / 2, z); PT(B3(.07, .06, 1.1), 0x4f3722, k * .85, .4, .58); } for (let i = 0; i < 5; i++) PT(B3(.33, .06, 1.34), i % 2 ? 0x94734e : 0x7d5c3c, -.68 + i * .34, 0, .67); for (const z of [.14, .7, 1.24]) PT(B3(1.72, .05, .1), 0x4f3722, 0, -.05, z); for (const k of [-.6, 0, .6]) PT(B3(.07, .05, .2), 0x3a3632, k, -.02, 1.4); },
  /* A rolling shield: a wall of planks (+z) between two wheels, with slits to shoot through; the men push it from behind. */
  screen(s) {
    const wood = [0x8a6a48, 0x7d5c3c, 0x94734e, 0x765637], lean = -.12, c = s ? BLUE : RED, P = (w, h, d, col, x, y, z = 0, rz = 0) => PT(B3(w, h, d), col, x, .14 + y * Math.cos(lean), .3 + y * Math.sin(lean) + z, { rx: lean, rz });
    for (const x of [-1.32, 1.32]) wheel(x, -.12, .36); PT(C3(.05, .05, 2.75, 6), 0x5f4229, 0, .36, -.12, { rz: Math.PI / 2 });
    for (let i = 0; i < 9; i++) { const x = -1.2 + i * .3, top = 1.78 + (i % 3) * .07; if (i % 3 === 1) { P(.285, 1.06, .07, wood[i % 4], x, .53); P(.285, top - 1.42, .07, wood[i % 4], x, 1.42 + (top - 1.42) / 2); } else P(.285, top, .07, wood[(i * 3) % 4], x, top / 2); PT(C3(.01, .15, .16, 4), wood[i % 4], x, .14 + (top + .07) * Math.cos(lean), .3 + top * Math.sin(lean), { rx: lean, ry: .785 }); }
    for (const y of [.3, 1, 1.5]) P(2.72, .1, .07, 0x4f3722, 0, y, .06); for (const x of [-.6, .6]) { P(.5, .5, .03, c, x, .64, .07); P(.3, .07, .04, 0xece6da, x, .64, .075); P(.07, .3, .04, 0xece6da, x, .64, .075); }
    for (const [x, y, w, h] of [[-1.02, 1.24, .5, .34], [0, .6, .46, .42], [.98, 1.22, .52, .36]]) P(w, h, .03, 0xa58564, x, y, .08, .05 * x);   // hides against fire
    for (const k of [-1, 1]) { PT(B3(.09, 1.75, .09), 0x6b4a2b, k * 1.02, .86, -.42, { rx: .42 }); PT(B3(.09, .09, .95), 0x6b4a2b, k * 1.02, .36, -.45); } PT(C3(.045, .045, 2.3, 6), 0x8a6a48, 0, .78, -.5, { rz: Math.PI / 2 });
  },
  /* from its hinge upwards */
  catarm() { PT(B3(.13, 1.75, .13), 0x9a7448, 0, .85, 0); PT(C3(.08, .08, .3, 6), 0x5a4028, 0, 0, 0, { rz: Math.PI / 2 }); PT(C3(.27, .15, .14, 10), 0x6b4a2b, 0, 1.78, .06, { rx: Math.PI / 2 }); },
  catball() { put('vc', blob(.21), 0, 1.78, .24, { c: 0xa39a8a }); },
  hotball() { put('vc', blob(.21), 0, 1.78, .24, { c: 0x3a2a20 }); at(0, 1.78, .24, 0, () => { const p = T; T = p.clone().multiply(M(0, 0, 0, 0, 1.3)); flame(0, .06, 0, 1.9); flame(.1, 0, .06, 1.3); flame(-.1, 0, -.05, 1.4); T = p; }); },
  /* The scorpion: a stand that stays put, and the bow that turns on it. */
  scorp(s) { for (const k of [-1, 1]) PT(B3(.12, .1, 1.05), 0x7a5a38, 0, .06, 0, { ry: k * .785 }); PT(C3(.075, .1, .95, 8), 0x6b4a2b, 0, .52, 0); for (let i = 0; i < 4; i++) { const q = .785 + i * 1.571; PT(B3(.06, .62, .06), 0x8a6540, Math.sin(q) * .2, .33, Math.cos(q) * .2, { ry: q, rx: -.6 }); } PT(C3(.13, .13, .06, 10), 0x4a4742, 0, 1, 0); PT(B3(.26, .26, .025), s ? BLUE : RED, 0, .6, .115); },
  scorpbow(s) {
    PT(B3(.15, .1, 1.45), 0x9a7448, 0, .08, .05); for (const k of [-1, 1]) { PT(B3(.03, .05, 1.2), 0x7a5a38, k * .05, .15, .1); PT(C3(.075, .075, .4, 8), 0xc9b48a, k * .22, .1, .56); PT(B3(.06, .42, .2), 0x6b4a2b, k * .32, .1, .56); PT(B3(.5, .06, .07), 0x7a5230, k * .47, .11, .48, { ry: k * .32 }); PT(B3(.74, .016, .016), 0xe0d6bd, k * .345, .13, .13, { ry: k * -.4 }); PT(C3(.02, .02, .24, 5), 0x5a4028, k * .17, .08, -.6, { rx: .6 }); }
    for (const y of [-.12, .32]) PT(B3(.7, .06, .24), 0x6b4a2b, 0, y, .56); PT(C3(.055, .055, .34, 8), 0x4a4742, 0, .08, -.6, { rz: Math.PI / 2 }); PT(B3(.3, .16, .02), s ? BLUE : RED, 0, .42, .56);
  },
  scorpbolt() { PT(C3(.024, .024, 1.05, 6), 0xb58d5c, 0, .17, .28, { rx: Math.PI / 2 }); PT(C3(0, .05, .17, 6), 0x8d9094, 0, .17, .88, { rx: Math.PI / 2 }); PT(B3(.13, .014, .18), s0, 0, .17, -.14); PT(B3(.014, .13, .18), s0, 0, .17, -.14); },
  /* The small catapult: a turntable, the frame on it, and the arm. */
  mangbase() { PT(C3(.5, .56, .1, 14), 0x7a5a38, 0, .06, 0); PT(C3(.42, .42, .06, 14), 0x5a4028, 0, .13, 0); },
  mang(s) {
    for (const k of [-1, 1]) { PT(B3(.1, .11, 1.25), 0x8a6540, k * .3, .22, 0); PT(B3(.09, .74, .1), 0x7a5a38, k * .3, .6, .16); PT(B3(.06, .72, .06), 0x6b4a2b, k * .3, .54, .42, { rx: -.65 }); PT(B3(.02, .16, .34), s ? BLUE : RED, k * .36, .23, -.1); }
    for (const z of [-.58, .58]) PT(B3(.7, .1, .1), 0x7a5a38, 0, .22, z); PT(B3(.72, .11, .13), 0x6b4a2b, 0, .97, .16); PT(C3(.075, .075, .34, 8), 0xb8a582, 0, .97, .1, { rz: Math.PI / 2 }); PT(C3(.08, .08, .56, 10), 0xc9b48a, 0, .28, .04, { rz: Math.PI / 2 });
  },
  mangarm() { PT(B3(.085, 1.08, .085), 0x9a7448, 0, .52, 0); PT(C3(.17, .09, .09, 10), 0x6b4a2b, 0, 1.1, .04, { rx: Math.PI / 2 }); },
  mangball() { put('vc', blob(.13), 0, 1.1, .14, { c: 0xa39a8a }); },
  /* The cauldron of oil: a fire on a stone plate under two posts, and the pot that tips over between them. */
  oilpot(s) {
    PT(C3(.4, .44, .09, 12), 0x8d867a, 0, .05, 0); for (let i = 0; i < 4; i++) PT(C3(.045, .05, .5, 6), 0x5a3f28, 0, .13, 0, { ry: i * .8, rx: 1.4 }); for (const [x, z, k] of [[0, 0, 1.25], [.13, .06, .9], [-.12, -.05, 1]]) flame(x, .1, z, k);
    for (const k of [-1, 1]) { PT(B3(.08, 1.02, .1), 0x6b4a2b, k * .46, .5, 0); PT(B3(.07, .08, .7), 0x7a5a38, k * .46, .06, 0); for (const z of [-1, 1]) PT(B3(.05, .5, .05), 0x7a5a38, k * .46, .27, z * .16, { rx: z * -.6 }); PT(B3(.02, .2, .22), s ? BLUE : RED, k * .512, .78, 0); }
  },
  /* hangs on its axle */
  oilcup() { PT(C3(.035, .035, .92, 6), 0x3a3632, 0, 0, 0, { rz: Math.PI / 2 }); PT(C3(.31, .33, .24, 14), 0x45423d, 0, -.1, 0); PT(C3(.33, .2, .17, 14), 0x45423d, 0, -.3, 0); PT(new THREE.TorusGeometry(.31, .035, 6, 16), 0x57534c, 0, .03, 0, { rx: Math.PI / 2 }); PT(B3(.16, .06, .14), 0x57534c, 0, .02, .34); },
  oilfill() { PT(C3(.285, .285, .02, 14), 0xb87a1c, 0, .01, 0); for (const [x, z, r] of [[.1, .08, .05], [-.12, -.03, .07], [.02, -.14, .04]]) PT(new THREE.SphereGeometry(r, 7, 4), 0xe0a63a, x, .012, z); },
  /* A powder keg with its fuse, as the dwarf engineer throws it. */
  keg() { PT(C3(.15, .15, .36, 9), 0x8a5f38, 0, 0, 0); for (const y of [-.11, .11]) PT(C3(.16, .16, .04, 9), 0x55514c, 0, y, 0); PT(C3(.014, .014, .14, 4), 0xe0d6bd, 0, .25, 0); },
  rope() { const g = C3(.022, .022, 1, 4); PT(g, 0xcdb68c, 0, 0, .5, { rx: Math.PI / 2 }); },
  arrow() { PT(C3(.017, .017, .62, 4), 0x9a7448, 0, 0, 0, { rx: Math.PI / 2 }); PT(C3(0, .035, .12, 4), 0x8d9094, 0, 0, .36, { rx: Math.PI / 2 }); PT(B3(.09, .012, .14), 0xe9e4da, 0, 0, -.27); PT(B3(.012, .09, .14), 0xe9e4da, 0, 0, -.27); },
};
/* The doors of a shut gate, in the gate's own space. stage 1: battered. */
function door(m, stage) {
  const fair = m === 2, old = m === 3, wood = fair ? 0xc3b592 : old ? 0x7d6248 : OAK, wood2 = fair ? 0xb3a684 : old ? 0x6e553d : 0xa3835f, trim = fair ? 'gold' : 'iron', tc = fair ? 0xdcb55c : 0x3a3632, top = x => fair ? elf.doorTop(x) : old ? celt.doorTop(x) : m ? Math.min(2.72, 1.8 + (1 - Math.abs(x)) * 2.1) : 1.8 + Math.sqrt(Math.max(0, .97 - x * x)), n = 6, wd = 1.94 / n;
  for (let i = 0; i < n; i++) { const x = -.97 + wd * (i + .5), h = top(Math.abs(x) + wd * .3), hole = stage && (i === 2 || i === 3); if (hole) { const lo = i === 2 ? .5 : .75; put('timber', box(wd * .94, lo, .13), x, lo / 2, 1.1, { c: wood, rz: i === 2 ? .05 : -.07 }); put('timber', box(wd * .9, h - 1.5, .13), x, h - (h - 1.5) / 2, 1.1, { c: wood, rz: i === 2 ? -.06 : .04 }); } else put('timber', box(wd * .96, h, .13), x, h / 2, 1.1 - (stage ? rr(0, .1) : 0), { c: i % 2 ? wood2 : wood, rx: stage ? rr(-.03, .03) : 0 }); }
  for (const y of [.45, 1.15, 1.85]) if (!stage || y > 1.5 || y < .5) put(trim, box(1.9, .1, .05), 0, y, 1.19, { c: tc, rz: stage ? rr(-.04, .04) : 0 }); else for (const k of [-1, 1]) put(trim, box(.62, .1, .05), k * .66, y, 1.2, { c: tc, rz: k * .2 });
  for (const k of [-1, 1]) put('iron', cyl(.07, .07, .05, 8), k * .16, 1.3, 1.22, { rx: Math.PI / 2, c: 0x57524b });
}
/* The little flag that marks where a side is marching to. */
const marker = side => { flag(0, 0, 0, 2.1, side ? BLUE : RED, .8); put('stone', cyl(.12, .2, .12, 8), 0, .05, 0); };
const cone = (r, h) => rough(new THREE.ConeGeometry(r, h, 9, 1), .28), blob = r => rough(new THREE.IcosahedronGeometry(r, 1), .3);
function flame(x, y, z, s = 1) { put('flame', cyl(.01, .1 * s, .36 * s, 7), x, y + .2 * s, z, { c: 0xff8a1c }); put('flame', new THREE.IcosahedronGeometry(.105 * s, 1), x, y + .04 * s, z, { c: 0xffa630 }); put('flame', cyl(.01, .055 * s, .2 * s, 6), x + .06 * s, y + .14 * s, z + .03 * s, { c: 0xffe08a }); }
const BUILD = {
  /* big: up to a tall wall */
  stairs(m, big) { const l = look(m), n = big ? 20 : 14, H = big ? WALLS[2].top : WALL_H, d = big ? .35 : .4; for (let i = 0; i < n; i++) put(l.mt, box(d, H / n * (i + 1) + 3, 1.3), (i - (n - 1) / 2) * d, H / n * (i + 1) / 2 - 1.5, 0, { c: m === 1 ? OAK : 0xe0dacd }); },
  ...elf.HOUSES, ...celt.HOUSES, ...works.WORKS,
  hall: () => house(0, 0, 0, 6.6, 3.2, 2.6, { stone: true, roof: 'slate', pitch: .75 }),
  cottage: () => house(0, 0, 0, 3.3, 2.3, 1.5),
  townhouse: () => house(0, 0, 0, 3.6, 2.5, 2.4, { roof: 'slate', rc: 0xb4694c, pitch: .8 }),
  well() { put('stone', cyl(.6, .65, 1.2, 14), 0, 0, 0); put('plain', cyl(.45, .45, .02, 14), 0, .61, 0, { c: 0x1b2a30 }); for (const k of [-1, 1]) put('timber', box(.1, 1.5, .1), k * .55, .75, 0, { c: DARKWOOD }); put('slate', pyramid(.8, .6), 0, 1.75, 0, { c: 0xb4694c }); },
  flag: () => flag(0, 0, 0, 2.6, BLUE, 1.15),
  /* your banner in fortress mode: one on the table, in a stone foot */
  home() { put('stone', cyl(.34, .48, .34, 10), 0, .1, 0, { c: 0xe0dacd }); put('timber', cyl(.055, .075, 3.9, 8), 0, 2, 0, { c: DARKWOOD }); put('timber', box(1.5, .08, .08), 0, 3.62, .09, { c: DARKWOOD }); put('gold', cyl(.015, .11, .38, 8), 0, 4.12, 0, { c: 0xdcb55c }); for (const k of [-1, 1]) put('gold', cyl(.07, .07, .07, 8), k * .76, 3.62, .09, { rz: Math.PI / 2, c: 0xdcb55c }); put('cloth', box(1.28, 2.15, .05), 0, 2.52, .12, { c: BLUE }); for (const k of [-1, 1]) put('cloth', box(.1, 2.15, .056), k * .59, 2.52, .12, { c: 0xe0c070 }); for (const y of [1.49, 3.54]) put('cloth', box(1.28, .1, .056), 0, y, .12, { c: 0xe0c070 }); put('cloth', box(.22, 1.5, .062), 0, 2.5, .12, { c: 0xe0c070 }); put('cloth', box(.86, .22, .062), 0, 2.78, .12, { c: 0xe0c070 }); },
  banner() { put('timber', box(.95, .07, .07), 0, 1.1, .08, { c: DARKWOOD }); put('cloth', box(.75, 2.2, .04), 0, 0, .06, { c: BLUE }); put('cloth', box(.2, 1.4, .045), 0, .1, .08, { c: 0xe0c070 }); },
  torch(m, wall) {
    if (wall) { put('iron', box(.12, .3, .06), 0, 0, .03, { c: 0x3a3632 }); put('timber', cyl(.045, .03, .6, 7), 0, .16, .2, { rx: .45, c: DARKWOOD }); put('iron', cyl(.08, .06, .12, 8), 0, .4, .31, { rx: .45, c: 0x3a3632 }); flame(0, .48, .34); }
    else { put('timber', cyl(.05, .035, 1.3, 7), 0, .62, 0, { c: DARKWOOD }); put('iron', cyl(.09, .06, .14, 8), 0, 1.26, 0, { c: 0x3a3632 }); flame(0, 1.36, 0); }
  },
  brazier() { put('iron', cyl(.34, .2, .24, 12), 0, .72, 0, { c: 0x4a4641 }); for (let i = 0; i < 3; i++) { const q = i * 2.094; put('iron', box(.05, .8, .05), Math.sin(q) * .24, .38, Math.cos(q) * .24, { ry: q, rx: -.2, c: 0x3a3632 }); } put('flame', cyl(.29, .29, .03, 12), 0, .84, 0, { c: 0xd8531a }); for (const [x, z, s] of [[0, 0, 1.7], [.14, .06, 1.2], [-.13, -.05, 1.3]]) flame(x, .87, z, s); },
  campfire() { for (let i = 0; i < 9; i++) { const q = i * .698; put('vc', blob(.13), Math.sin(q) * .5, .04, Math.cos(q) * .5, { c: 0x9a9184 }); } for (let i = 0; i < 4; i++) put('timber', cyl(.06, .07, .75, 7), 0, .13, 0, { ry: i * .8, rx: 1.35, c: 0x6b4a30 }); for (const [x, z, s] of [[0, 0, 2.4], [.17, .1, 1.5], [-.15, .06, 1.6], [.02, -.17, 1.5]]) flame(x, .16, z, s); },
  lantern(m, wall) {
    const [x, y, z] = wall ? [0, -.12, .5] : [.42, 1.75, 0];
    if (wall) put('iron', box(.05, .05, .56), 0, .16, .27, { c: 0x3a3632 }); else { put('timber', cyl(.05, .07, 2.2, 7), 0, 1.08, 0, { c: DARKWOOD }); put('timber', box(.6, .07, .07), .22, 2.1, 0, { c: DARKWOOD }); }
    put('iron', box(.24, .04, .24), x, y - .16, z, { c: 0x3a3632 }); put('iron', cyl(.02, .18, .14, 4), x, y + .2, z, { ry: .785, c: 0x3a3632 }); for (const p of [-1, 1]) for (const q of [-1, 1]) put('iron', box(.025, .3, .025), x + p * .1, y, z + q * .1, { c: 0x3a3632 }); put('flame', box(.15, .22, .15), x, y - .02, z, { c: 0xffc860 });
  },
  pine() { put('vc', new THREE.CylinderGeometry(.08, .12, .9, 6), 0, .35, 0, { c: 0x5a4330 }); [[.95, 1.3, 1.15, 0x3d5236], [.76, 1.15, 1.8, 0x455c3b], [.55, 1, 2.4, 0x4e6641], [.32, .8, 2.95, 0x587148]].forEach(([r, h, y, c], i) => put('vc', cone(r, h), 0, y, 0, { ry: i, c })); },
  oak() { put('vc', new THREE.CylinderGeometry(.1, .17, 1.2, 6), 0, .5, 0, { c: 0x5f4935 }); [[.75, 0, 1.65, 0, 0x5d6b34], [.55, .55, 1.4, .2, 0x68763a], [.55, -.5, 1.45, -.2, 0x566430], [.5, .1, 2.15, .1, 0x717f40], [.45, -.1, 1.4, .6, 0x5f6d35]].forEach(([r, x, y, z, c]) => put('vc', blob(r), x, y, z, { c })); },
  rock: () => put('vc', blob(1), 0, 0, 0, { c: 0xa39a8a }),
  /* sharpened logs that lean outwards (+z), tied to a beam; 1.2 wide, so that they stand in a line */
  stakes() {
    for (let i = 0; i < 5; i++) { const x = -.5 + i * .25 + rr(-.03, .03), a = rr(.66, .84), l = rr(1.15, 1.35), y0 = -.22, z0 = -.42, P = d => [x, y0 + Math.cos(a) * d, z0 + Math.sin(a) * d], rz = rr(-.07, .07); put('timber', cyl(.05, .062, l, 7), ...P(l / 2), { rx: a, rz, c: i % 2 ? 0xe2cba6 : 0xf6e4c4 }); put('plain', cyl(.004, .05, .28, 7), ...P(l + .135), { rx: a, rz, c: 0xe8cf9f }); }
    for (const x of [-.36, .14]) { put('timber', cyl(.035, .045, .95, 6), x, .2, .2, { rx: -.5, c: 0xcdb48e }); }
    put('timber', cyl(.05, .05, 1.26, 7), 0, .36, .02, { rz: Math.PI / 2, c: 0xd9c6a8 });
  },
  /* A back door in a wall, seen from both sides (+z: outside). q: 0 shut, 1 open, 2 broken, 3 splintered, and 4 more in a tall wall. */
  postern(m, q) {
    const l = look(m), g = q > 3, st = q % 4, [zo, zi] = [[1.4, 1.15], [.94, .36], [1.15, 1.02], [1.32, 1.2], [2.02, 1.82], [1.68, 1.68], [1.87, 1.65], [2.35, 1.9]][(m || 0) + (g ? 4 : 0)] /* clear of whatever sticks out of the wall */, fair = m === 2, wood = fair ? 0xc3b592 : m === 3 ? 0x7d6248 : 0x8a6a48, wood2 = fair ? 0xb3a684 : 0x775839, trim = fair ? 'gold' : 'iron', tc = fair ? 0xdcb55c : 0x3a3632;
    const top = x => m === 1 || m === 3 ? 1.62 : fair ? 1.95 - Math.abs(x) * 1.5 : 1.35 + Math.sqrt(Math.max(0, .2 - x * x));
    for (const k of [1, -1]) {
      const z = k * (k > 0 ? zo : zi), D = Math.max(.5, Math.abs(z) - (g ? 1.15 : .55)), F = (w, h, d, x, y, o = {}) => put(l.mt, box(w, h, d), x, y, z - k * d / 2, { c: l.trim, ...o });
      if (m === 1) { for (const x of [-.56, .56]) F(.17, 1.95, .3, x, .97, { c: DARKWOOD }); F(1.5, .2, .34, 0, 1.76, { c: DARKWOOD }); }
      else if (m === 3) { for (const x of [-.63, .63]) F(.36, 1.72, D, x, .84, { rz: -x * .05 }); F(1.75, .36, D + .07, 0, 1.86, { rz: .02 }); }
      else { for (const x of [-.58, .58]) { F(.24, fair ? 1.3 : 1.36, D, x, .66); F(.32, .14, D + .04, x, fair ? 1.3 : 1.36); } if (fair) for (const x of [-1, 1]) F(.2, .98, D - .04, x * .32, 1.68, { rz: x * .6 }); else for (let i = 0; i < 7; i++) { const a = (i - 3) * .47; F(.25, .25, D, Math.sin(a) * .57, 1.38 + Math.cos(a) * .57, { rz: -a, c: i % 2 ? 0xd8d0c0 : l.trim }); } }
      F(1.05, .1, D, 0, .03, { c: l.base });
      for (let i = 0; i < 5; i++) { const x = -.36 + i * .18, h = top(Math.abs(x) + .05); put('vc', box(.185, h, .04), x, h / 2, z - k * .28, { c: 0x17120e }); if (st === 1 || (st === 2 && i !== 1 && i !== 4)) continue; const H = st === 2 ? i === 1 ? .5 : .34 : st === 3 && i === 2 ? h * .6 : h; put('timber', box(.172, H, .07), x, H / 2, z - k * .2, { c: i % 2 ? wood2 : wood, rz: st > 1 ? rr(-.06, .06) : 0 }); }
      if (st === 0 || st === 3) { for (const y of [.42, 1.12]) put(trim, box(.86, .07, .04), 0, y, z - k * .15, { c: tc, rz: st ? rr(-.05, .05) : 0 }); put('iron', cyl(.045, .045, .05, 8), .24 * k, .8, z - k * .14, { rx: Math.PI / 2, c: 0x57524b }); }
    }
    if (st === 1) { const a = 1.9, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 5; i++) { const d = .09 + i * .18, h = top(Math.abs(-.36 + i * .18) + .05); put('timber', box(.172, h, .07), -.45 + c * d, h / 2, zo - .1 + s * d, { ry: -a, c: i % 2 ? wood2 : wood }); } for (const y of [.42, 1.12]) put(trim, box(.86, .07, .1), -.45 + c * .45, y, zo - .1 + s * .45, { ry: -a, c: tc }); }
    if (st === 2) for (let i = 0; i < 5; i++) put('timber', box(rr(.3, .6), .05, .15), rr(-.5, .5), .06, zo + rr(.05, .6), { ry: rnd() * 3, rz: rr(-.1, .1), c: wood2 });
  },
  /* A pit: covered with branches and leaves, or open (q = 1) with stakes in it. About 1.4 wide. */
  pit(m, q) {
    if (!q) {
      put('vc', cyl(.7, .76, .05, 10), 0, .012, 0, { c: 0x77754a }); for (let i = 0; i < 13; i++) { const a = rnd() * 3.14, d = rr(-.45, .45), l = 2 * Math.sqrt(.55 - d * d) * rr(.8, 1); put('timber', cyl(.014, .024, l, 5), Math.cos(a) * d, rr(.045, .07), -Math.sin(a) * d, { ry: a, rx: Math.PI / 2, c: [0x9a8458, 0x85714b, 0xa8946a][i % 3] }); }
      for (let i = 0; i < 16; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * .66; put('vc', blob(rr(.07, .13)).scale(1, .28, 1), Math.sin(a) * d, .05, Math.cos(a) * d, { ry: a, c: [0x6c7443, 0x7f7d48, 0x8c7f4e, 0x5f6a3c][i % 4] }); } return;
    }
    for (let i = 0; i < 12; i++) { const a = i * .5236 + rr(-.1, .1); put('vc', blob(rr(.15, .22)).scale(1.2, .42, .8), Math.sin(a) * .73, .01, Math.cos(a) * .73, { ry: a, c: [0x7d6748, 0x6b573c, 0x8a7350][i % 3] }); }
    put('vc', cyl(.68, .68, .03, 14), 0, .025, 0, { c: 0x4a3a28 }); put('vc', cyl(.58, .58, .03, 14), .03, .033, -.04, { c: 0x2c2118 }); put('vc', cyl(.44, .44, .03, 12), .05, .04, -.07, { c: 0x17110c });
    for (let i = 0; i < 7; i++) { const a = i * 2.4, d = i ? .17 + .05 * (i % 4) : 0; put('plain', cyl(.004, .045, .24, 6), Math.sin(a) * d, .14, Math.cos(a) * d, { rx: rr(-.15, .15), rz: rr(-.15, .15), c: 0xd9be8e }); }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + .4; put('timber', cyl(.014, .024, rr(.4, .6), 5), Math.sin(a) * .6, .09, Math.cos(a) * .6, { ry: a, rx: 1.75, c: 0x9a8458 }); }
  },
  rubble(m) {
    for (let i = 0; i < 26; i++) { const q = rnd() * 6.3, d = Math.sqrt(rnd()) * 1.35, y = Math.max(0, .55 - d * .42) * rr(.4, 1.1); if (m === 1 || (!m && i % 6 === 0)) put('timber', box(rr(.7, 1.5), .1, .13), Math.sin(q) * d * .8, y + .08, Math.cos(q) * d * .8, { ry: rnd() * 3, rz: rr(-.35, .35), c: m ? 0x3a322b : 0xa08a6c }); else put(m === 3 ? 'rag' : m ? 'pale' : 'stone', box(rr(.28, .6), rr(.22, .4), rr(.26, .5)), Math.sin(q) * d, y, Math.cos(q) * d, { ry: rnd() * 3, rx: rr(-.6, .6), rz: rr(-.5, .5), c: 0xe0dacd }); }
    if (m === 1) for (let i = 0; i < 6; i++) put('vc', blob(rr(.15, .3)), rr(-.8, .8), .02, rr(-.8, .8), { c: 0x2b2723 });
  },
  snag() { put('vc', new THREE.CylinderGeometry(.03, .12, 1.7, 6), 0, .75, 0, { c: 0x2b2420 }); for (const [y, a, l] of [[.8, .6, .5], [1.1, -2.2, .42], [1.35, 2.4, .3]]) put('vc', new THREE.CylinderGeometry(.015, .035, l, 5), Math.sin(a) * l * .4, y + l * .3, Math.cos(a) * l * .4, { ry: a, rx: .9, c: 0x2b2420 }); },
  crater() { put('vc', blob(.46).scale(1, .9, .22), 0, 0, 0, { c: 0x2c2823 }); for (let i = 0; i < 8; i++) { const q = i * .785 + rr(-.2, .2), d = rr(.42, .55); put('stone', box(rr(.18, .3), rr(.14, .22), .14), Math.cos(q) * d, Math.sin(q) * d, .01, { rz: q, rx: rr(-.4, .4), c: 0xf2ecdf }); } },
  chunk: () => put('stone', box(1, 1, 1)),
  plank: () => put('timber', box(1, 1, 1)),
  puff() { for (const [x, y, z, k] of [[0, 0, 0, .8], [.55, .12, .2, .55], [-.45, .25, .35, .58], [-.2, -.2, -.55, .55], [.12, .55, -.15, .5]]) put('smoke', new THREE.IcosahedronGeometry(k, 2), x, y, z); },
  lick() { put('flame', cyl(.01, .3, .75, 7), 0, 1.12, 0, { c: 0xe8430a }); put('flame', cyl(.3, .5, .75, 7), 0, .37, 0, { c: 0xff7412 }); put('flame', cyl(.5, .16, .4, 7), 0, -.2, 0, { c: 0xffb52e }); },
};
// Where each light sits on its part, how far it reaches and how strong it is.
const LIGHT = { torch: { y: 1.5, wy: .6, wz: .34, r: 5, p: 1 }, brazier: { y: 1.1, r: 6.5, p: 1.25 }, campfire: { y: .5, r: 7.5, p: 1.3 }, lantern: { y: 1.75, wy: -.1, wz: .5, r: 4.2, p: .75 } };

export { put, at, box, cyl, rough, blob, ENGINE, LADDER, door, soldier, marker, ruin, bakeSoot, M, rr, rnd, reseed, lerp, ss, hash, vn, fbm, HX, HZ, SIZES, BIG, glowU, bakeGlow, enhance, mats, woodT, capture, buildWall, buildBridge, buildHigh, notch, buildLeaf, buildChain, floor, battlements, roof, roofH, BUILD, SIZE, FLOOR_H, WALL_H, wallOf, LIGHT };
