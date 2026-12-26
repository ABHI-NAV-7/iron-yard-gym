// The 3D barbell. Sizes are real, in metres: a 2.2 m bar and 45 cm bumper plates.
import * as T from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { LIFTERS, makeLifter } from './lifters.js';

const PLATES = [[25, '#d31a2c', '#fff', .066], [20, '#1450bd', '#fff', .056], [15, '#f7ba00', '#17150f', .046], [10, '#0c8049', '#fff', .036]];
const R = .225;

export function startBar(canvas, { calm, onLand }) {
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 760 ? 1.75 : 2));
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 30); cam.position.set(0, .1, 4);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .62;
  const sun = new T.DirectionalLight('#fff', 2.6); sun.position.set(1.6, 3, 3.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .01;
  Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: .5, far: 9 }); scene.add(sun);

  const rig = new T.Group(); scene.add(rig);
  const steel = new T.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: .24 }), dark = new T.MeshStandardMaterial({ color: '#8d9196', metalness: 1, roughness: .42 });
  const rod = (r, len, x, mat, seg = 40) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, len, seg), mat); m.rotation.z = Math.PI / 2; m.position.x = x; m.castShadow = m.receiveShadow = true; rig.add(m); return m; };
  // Fine cross-cut grip on the middle of the bar
  const grip = document.createElement('canvas'); grip.width = grip.height = 64; { const c = grip.getContext('2d'); c.fillStyle = '#808080'; c.fillRect(0, 0, 64, 64); c.strokeStyle = '#fff'; c.lineWidth = 7; for (let i = -64; i < 128; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } }
  const bump = new T.CanvasTexture(grip); bump.wrapS = bump.wrapT = T.RepeatWrapping; bump.repeat.set(6, 60);
  rod(.0145, 1.31, 0, new T.MeshStandardMaterial({ color: '#b3b6ba', metalness: 1, roughness: .36, bumpMap: bump, bumpScale: .6 }));
  for (const s of [-1, 1]) { rod(.025, .43, s * .885, steel); rod(.04, .03, s * .655, steel); rod(.027, .012, s * 1.1, dark); }

  const lathe = (pts, mat) => { const m = new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 96), mat); m.rotation.z = -Math.PI / 2; m.castShadow = m.receiveShadow = true; return m; };
  const face = document.createElement('canvas'); face.width = face.height = 1024;
  function lettering(kg, ink, name) {
    const c = face.getContext('2d'), arc = (text, size, radius, mid, flip) => {
      c.font = `900 ${size}px Archivo, Arial, sans-serif`; const w = [...text].map(ch => c.measureText(ch).width + size * .05), total = w.reduce((a, b) => a + b, 0) / radius; let a = mid - (flip ? -1 : 1) * total / 2;
      [...text].forEach((ch, i) => { const step = w[i] / radius; a += (flip ? -1 : 1) * step / 2; c.save(); c.rotate(a); c.translate(0, flip ? radius : -radius); c.fillText(ch, 0, 0); c.restore(); a += (flip ? -1 : 1) * step / 2; });
    };
    c.clearRect(0, 0, 1024, 1024); c.save(); c.translate(512, 512); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    arc(`${kg} KG`, 122, 318, 0, false); let n = name.toUpperCase().slice(0, 22); arc(n, Math.min(74, 1000 / n.length), 326, 0, true); c.restore();
    const t = new T.CanvasTexture(face.cloneNode()); t.image.getContext('2d').drawImage(face, 0, 0); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  let x = .672; const plates = PLATES.map(([kg, col, ink, th], i) => {
    const rubber = new T.MeshPhysicalMaterial({ color: col, roughness: .46, clearcoat: .25, clearcoatRoughness: .5 }), h = th / 2, web = h * .72;
    const decal = new T.MeshStandardMaterial({ transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 });
    const at = x + h; x += th + .003;
    const sides = [-1, 1].map(s => {
      const g = new T.Group(), spin = new T.Group(); g.add(spin);
      spin.add(lathe([[.058, -web], [.062, -h], [.082, -h], [.088, -web], [.183, -web], [.19, -h], [R - .008, -h], [R - .002, -h + .003], [R, -h + .009], [R, h - .009], [R - .002, h - .003], [R - .008, h], [.19, h], [.183, web], [.088, web], [.082, h], [.062, h], [.058, web]], rubber));
      spin.add(lathe([[.0255, -h * .9], [.059, -h * .9], [.059, h * .9], [.0255, h * .9], [.0255, -h * .9]], steel));
      for (const f of [-1, 1]) { const d = new T.Mesh(new T.RingGeometry(.092, .181, 96), decal); d.rotation.y = f * Math.PI / 2; d.position.x = f * (web + .0006); d.receiveShadow = true; spin.add(d); }
      rig.add(g); return { g, spin, s };
    });
    return { kg, ink, at, sides, decal, l: 0, v: 0, on: 0, wait: i * .16 };
  });
  const letter = name => plates.forEach(p => { p.decal.map?.dispose(); p.decal.map = lettering(p.kg, p.ink, name); p.decal.needsUpdate = true; });
  let label = 'Iron Yard Gym'; letter(label); document.fonts.load('900 100px Archivo').then(() => letter(label)).catch(() => {});

  // The stage: a lifting platform, the lifter and two lights from behind
  const stage = new T.Group(); stage.visible = false; scene.add(stage);
  const slab = (w, d, x, color) => { const m = new T.Mesh(new T.BoxGeometry(w, .05, d), new T.MeshStandardMaterial({ color, roughness: .8 })); m.position.set(x, -.025, 0); m.receiveShadow = true; stage.add(m); };
  slab(1.24, 1.7, 0, '#a9743f'); slab(.72, 1.7, -.985, '#2b2a2c'); slab(.72, 1.7, .985, '#2b2a2c');
  const rims = [-1, 1].map(s => { const l = new T.DirectionalLight('#fff', 0); l.position.set(s * 3, 2.2, -2.6); scene.add(l); return l; });
  const cast = []; let who = 0, man = null, fall = 0, fallV = 0, grab = 0, manP = 0, flex = 0, flexFor = 0, roar = 0, no = 0, strain = 0, squash = 0;
  const ready = i => { if (!cast[i]) { cast[i] = makeLifter(i, R); cast[i].group.visible = false; stage.add(cast[i].group); } return cast[i]; };
  const enter = i => { if (man) man.group.visible = false; who = i; man = ready(i); man.group.visible = true; rims.forEach(l => l.color.set(man.rim)); dust.material.color.set(man.dust); grab = manP = flex = flexFor = roar = no = strain = 0; fall = calm ? 0 : 1.7; fallV = 0; };
  // Build the other lifters one at a time while the visitor is doing something else
  const idle = window.requestIdleCallback || (f => setTimeout(f, 300)); let building = false;
  const prepare = () => { const n = LIFTERS.findIndex((_, i) => !cast[i]); building = n >= 0; if (building) idle(() => { ready(n); setTimeout(prepare, 250); }); };
  // Chalk dust
  const N = 420, pos = new Float32Array(N * 3).fill(99), vel = new Float32Array(N * 3), dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3)), new T.PointsMaterial({ color: '#f4f1ea', size: .014, transparent: true, opacity: 0, depthWrite: false })); dust.frustumCulled = false; scene.add(dust);
  const puff = (power = 1, mid) => { if (calm) return; for (let i = 0; i < N; i++) { const s = i % 2 ? 1 : -1; pos.set([mid === undefined ? rig.position.x + s * .84 * rig.scale.x + (Math.random() - .5) * .3 : mid + (Math.random() - .5) * .5, rig.position.y - R * .7 * rig.scale.x, rig.position.z + (Math.random() - .5) * .3], i * 3); const a = Math.random() * 6.28; vel.set([Math.cos(a) * Math.random() * power, Math.random() * 1.5 * power, Math.sin(a) * Math.random() * power], i * 3); } dust.material.opacity = .9; };

  let S = { mode: 'hero', step: 0, plates: 4, up: 0 }, W = 1, H = 1, shake = 0, pull = 0, lifted = 0, liftV = 0, hold = 0, floorPx = 0, mx = 0, my = 0, roll = 0, lastY = scrollY, first = true;
  // [turn, tilt, right, up, size] for wide screens, then phones. right and up are shares of the visible area.
  const POSE = {
    hero: [[-1.0, .13, .2, -.05, 1.62], [-.98, .1, .1, -.03, 1]],
    step: [[-.94, .08, .18, -.1, 1.45], [-.95, .06, .06, .02, .95]],
    lift: [[-.36, 0, .2, 0, 1], [-.3, 0, 0, 0, 1]],
  };
  const cur = { t: -1.7, z: .3, x: .4, y: 0, s: 1.2 };
  function size() { W = innerWidth; H = innerHeight; gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
  size(); addEventListener('resize', size);
  if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { mx = e.clientX / W - .5; my = e.clientY / H - .5; }, { passive: true });

  let last = performance.now();
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(.04, (t - last) / 1000); last = t;
    canvas.style.transform = S.up ? `translateY(${-S.up}px)` : '';
    if (S.up > H || document.hidden) return;
    const vh = 2 * Math.tan(cam.fov * Math.PI / 360) * 4, vw = vh * cam.aspect, narrow = W < 760 || W < H;
    const [turn, tilt, px, py, sz] = POSE[S.mode][narrow ? 1 : 0], k = calm ? 1 : 1 - Math.exp(-dt * 5.5);
    const size1 = narrow ? Math.min(vw / 2.25, vh * .27) : Math.min(.4 * vh, vw * .235), ground = narrow ? vh * (.5 - Math.min(floorPx / H, .9)) : -.4 * vh, swing = S.mode === 'step' ? (S.step - 2) * -.11 : 0;
    const to = { t: turn + swing + (S.mode === 'lift' ? mx * .3 : mx * .28), z: tilt, x: px * vw, y: S.mode === 'lift' ? ground + R * size1 : py * vh, s: S.mode === 'lift' ? size1 : Math.min(sz, sz * vw / (narrow ? .95 : 2.6)) };
    for (const a in to) cur[a] += (to[a] - cur[a]) * k;

    plates.forEach((p, i) => {
      const want = i < S.plates;
      if (first && p.wait > 0 && !calm) { p.wait -= dt; return p.sides.forEach(q => q.g.visible = false); }
      if (calm) { const was = p.on; p.l = p.on = +want; if (want && !was && i === S.plates - 1) onLand(); }
      else if (want) { if (p.l < 1) { p.v += dt * 9; p.l = Math.min(1, p.l + p.v * dt); if (p.l === 1) { p.v = 0; p.on = 1; shake = 1; if (i === S.plates - 1) { first = false; if (S.mode === 'step') onLand(); } } } }
      else if (p.l > 0) { p.on = 0; p.v += dt * 7; p.l = Math.max(0, p.l - p.v * dt); if (!p.l) p.v = 0; }
      for (const q of p.sides) { q.g.visible = p.l > .001; q.g.position.x = q.s * (p.at + (1 - p.l) * 2.3); q.spin.rotation.x = roll * (.9 + i * .06) + (1 - p.l) * 5; }
    });
    // The step title waits for its own plate, even when the plate was already on the bar
    if (S.ask) { const p = plates[S.plates - 1]; if (!p || p.on) { S.ask = false; if (S.mode === 'step') onLand(); } }

    const dy = scrollY - lastY; lastY = scrollY; if (!calm) roll += dy * .0016 + dt * .05;
    shake *= Math.exp(-dt * 7);
    const inLift = S.mode === 'lift', near = k => 1 - Math.exp(-dt * k); stage.visible = inLift;
    if (inLift && !man) enter(who);
    if (man) {
      const held = pull > 0 || hold > 0, want = hold > 0 ? 1 : Math.max(0, (pull - .26) / .74), range = man.top - R;
      if (fall > 0) { fallV += dt * 11; fall -= fallV * dt; if (fall <= 0) { fall = 0; squash = 1; shake = man.heavy * .6; puff(.35 * man.heavy, stage.position.x); } }
      squash *= Math.exp(-dt * 9);
      grab += ((held ? 1 : 0) - grab) * near(held ? 9 : 7); if (held) manP += (want - manP) * near(13);
      strain += ((held && hold <= 0 && pull > .2 ? 1 : 0) - strain) * near(10); roar += ((hold > 0 ? 1 : 0) - roar) * near(12); no = Math.max(0, no - dt);
      if (held && want > 0) { lifted = manP * range; liftV = 0; }
      else if (lifted > 0 || liftV) { liftV -= dt * 9; lifted += liftV * dt; if (lifted <= 0) { lifted = 0; if (liftV < -.7) { shake = Math.min(2.4, -liftV); puff(Math.min(1, -liftV * .35)); liftV *= -.25; } else liftV = 0; } }
      if (hold > 0 && (hold -= dt) <= 0) { pull = 0; flexFor = 2; }
      flexFor = Math.max(0, flexFor - dt); flex += ((flexFor > 0 && flexFor < 1.7 ? 1 : 0) - flex) * near(7);
      rims.forEach(l => { l.intensity += ((inLift ? 2.2 + roar * (man.bolt ? 9 * Math.random() : 2) : 0) - l.intensity) * near(8); });
      if (inLift) man.pose({ grip: grab, p: manP, flex, roar, strain: calm ? strain * .3 : strain, no: Math.min(1, no), t });
      man.group.position.y = fall; man.group.scale.set(1 + squash * .1, 1 - squash * .14, 1 + squash * .1);
    }
    const jolt = calm ? 0 : Math.sin(t * .09) * shake * .014, bend = calm ? 0 : strain * manP * Math.sin(t * .05) * .006;
    rig.rotation.set(inLift ? 0 : my * .12, cur.t, cur.z + bend + jolt * .4); rig.scale.setScalar(cur.s);
    rig.position.set(cur.x, cur.y + (inLift ? lifted * cur.s : 0) + jolt, 0);
    stage.position.set(cur.x, cur.y - R * cur.s + jolt * .3, 0); stage.rotation.y = cur.t; stage.scale.setScalar(cur.s);

    if (dust.material.opacity > .01) { for (let i = 0; i < N * 3; i += 3) { vel[i + 1] -= dt * 1.6; for (let j = 0; j < 3; j++) { vel[i + j] *= 1 - dt * 1.4; pos[i + j] += vel[i + j] * dt; } } dust.geometry.attributes.position.needsUpdate = true; dust.material.opacity *= Math.exp(-dt * 1.1); }
    gl.render(scene, cam);
  }
  requestAnimationFrame(frame);
  return {
    set(n) { if (n.mode !== S.mode || n.step !== S.step) { n.ask = n.mode === 'step' && n.plates > 0; if (n.mode !== 'lift') { pull = hold = lifted = liftV = flexFor = 0; dust.material.color.set('#f4f1ea'); rims.forEach(l => { l.intensity = 0; }); } else if (S.mode !== 'lift') { if (man) enter(who); } } else n.ask = S.ask; if (n.mode === 'step' && n.step > 0 && !building && !cast.length) prepare(); floorPx = n.floor; S = n; },
    name(n) { label = n; letter(n); },
    lift(p) { if (p) { hold = 0; flexFor = 0; if (grab < .15) manP = 0; } else if (pull > .2) no = 1.1; pull = p; },
    choose(i) { pull = hold = 0; enter(i); },
    good() { pull = 1; hold = 1.3; puff(.8); if (man) shake = man.heavy; },
  };
}
