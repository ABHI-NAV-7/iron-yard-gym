// The people who lift the bar. Each body is sculpted from soft shapes, turned into one mesh, then posed with bones.
// All are original designs. Sizes are in metres; the bar lies at z = 0 and the lifter stands just behind it.
import * as T from './vendor/three.module.min.js';

const A = .72, AX = Math.sin(A), AY = -Math.cos(A); // arms point this way while sculpting
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
const V = (x, y, z) => new T.Vector3(x, y, z);

// ---- Shapes. Only the right half is described; the left is its mirror. ----
const ball = (bone, col, c, r, k = .03, rot = 0) => ({ f: 0, bone, col, c, r, k, cs: Math.cos(rot), sn: Math.sin(rot) });
const box = (bone, col, c, r, k = .01, round = .02, rot = 0) => ({ f: 1, bone, col, c, r, k, round, cs: Math.cos(rot), sn: Math.sin(rot) });
const limb = (bone, col, a, b, r1, r2, k = .03) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return { f: 2, bone, col, a, d, r1, r2, k, l: d[0] ** 2 + d[1] ** 2 + d[2] ** 2 }; };
function dist(s, x, y, z) {
  if (s.f === 2) { const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2], h = clamp((px * s.d[0] + py * s.d[1] + pz * s.d[2]) / s.l); return Math.hypot(px - s.d[0] * h, py - s.d[1] * h, pz - s.d[2] * h) - mix(s.r1, s.r2, h); }
  const qx = x - s.c[0], qy = y - s.c[1], pz = z - s.c[2], px = qx * s.cs + qy * s.sn, py = qy * s.cs - qx * s.sn, r = s.r;
  if (s.f === 1) { const a = Math.abs(px) - r[0] + s.round, b = Math.abs(py) - r[1] + s.round, c = Math.abs(pz) - r[2] + s.round; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - s.round; }
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
}
function field(shapes, x, y, z) {
  let d = 1e3; x = Math.abs(x);
  for (const s of shapes) { const e = dist(s, x, y, z), h = Math.max(s.k - Math.abs(d - e), 0) / s.k; d = Math.min(d, e) - h * h * s.k / 4; }
  return Math.max(d, -y);
}

const BONES = ['pelvis', 'chest', 'head', 'upperR', 'foreR', 'thighR', 'shinR', 'footR', 'upperL', 'foreL', 'thighL', 'shinL', 'footL'];
const boneOf = (name, x) => BONES.indexOf(BONES.includes(name) ? name : name + (x < 0 ? 'L' : 'R'));

// Surface nets: walk a fine grid near the surface and join the crossing points into a smooth skin.
function sculpt(shapes, size, paint) {
  const h = .0125, B = 6, n = size.map(s => Math.ceil(s / h / B) * B + 1), o = [-(n[0] - 1) / 2 * h, -h * 2, -(n[2] - 1) / 2 * h];
  const [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz).fill(9), id = (i, j, k) => i + nx * (j + ny * k), near = [];
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const cx = o[0] + (i + B / 2) * h, cy = o[1] + (j + B / 2) * h, cz = o[2] + (k + B / 2) * h;
    if (Math.abs(field(shapes, cx, cy, cz)) < .13) near.push([i, j, k, shapes.filter(s => dist(s, Math.abs(cx), cy, cz) < .2)]);
  }
  for (const [i0, j0, k0, shapes] of near) for (let k = k0; k <= k0 + B; k++) for (let j = j0; j <= j0 + B; j++) for (let i = i0; i <= i0 + B; i++) { const q = id(i, j, k); if (F[q] === 9) F[q] = field(shapes, o[0] + i * h, o[1] + j * h, o[2] + k * h); }
  const at = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], si = [], sw = [], idx = [], c = new T.Color();
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map(b => [b & 1, b >> 1 & 1, b >> 2]), edges = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (const [i0, j0, k0, shapes] of near) for (let k = k0; k < k0 + B; k++) for (let j = j0; j < j0 + B; j++) for (let i = i0; i < i0 + B; i++) {
    const q0 = id(i, j, k); if (F[q0] > .04 || F[q0] < -.04) continue; const v = corner.map(e => F[id(i + e[0], j + e[1], k + e[2])]); let m = 0; v.forEach((d, b) => { if (d < 0) m |= 1 << b; }); if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, t = 0; for (const [a, b] of edges) if (v[a] < 0 !== v[b] < 0) { const u = v[a] / (v[a] - v[b]); x += mix(corner[a][0], corner[b][0], u); y += mix(corner[a][1], corner[b][1], u); z += mix(corner[a][2], corner[b][2], u); t++; }
    x = o[0] + (i + x / t) * h; y = o[1] + (j + y / t) * h; z = o[2] + (k + z / t) * h;
    const e = .006, f0 = field(shapes, x, y, z), g = V(field(shapes, x + e, y, z) - f0, field(shapes, x, y + e, z) - f0, field(shapes, x, y, z + e) - f0).normalize();
    at[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(g.x, g.y, g.z);
    // Which shape is this point on, and which bones should it follow?
    const best = {}; let top = null, td = 9; for (const s of shapes) { const d = dist(s, Math.abs(x), y, z); if (d < td) { td = d; top = s; } const b = boneOf(s.bone, x); if (!(b in best) || d < best[b]) best[b] = d; }
    const w = Object.entries(best).map(([b, d]) => [+b, Math.exp(-(d - td) / .022)]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0); while (w.length < 4) w.push([0, 0]);
    for (const [b, q] of w) { si.push(b); sw.push(q / sum); }
    // Darken creases so muscles read clearly
    const ao = clamp(field(shapes, x + g.x * .045, y + g.y * .045, z + g.z * .045) / .045); c.set(paint?.(Math.abs(x), y, z, top) || top.col); const q = .42 + .58 * ao; col.push(c.r * q, c.g * q, c.b * q);
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (const [i0, j0, k0] of near) for (let k = k0; k < k0 + B; k++) for (let j = j0; j < j0 + B; j++) for (let i = i0; i < i0 + B; i++) {
    const q = id(i, j, k), s = F[q] < 0;
    if (j && k && s !== F[id(i + 1, j, k)] < 0) quad(at[q], at[id(i, j - 1, k)], at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], s);
    if (i && k && s !== F[id(i, j + 1, k)] < 0) quad(at[q], at[id(i, j, k - 1)], at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], s);
    if (i && j && s !== F[id(i, j, k + 1)] < 0) quad(at[q], at[id(i - 1, j, k)], at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], s);
  }
  const G = new T.BufferGeometry(), f = (name, a, s) => G.setAttribute(name, new T.Float32BufferAttribute(a, s));
  f('position', pos, 3); f('normal', nor, 3); f('color', col, 3); f('skinWeight', sw, 4); G.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); G.setIndex(idx); return G;
}

// ---- One body plan, many builds. b = muscle, w = depth of the trunk ----
function body(D, C) {
  const { hipX, SX, torso, upper, fore, b, w } = D, H = D.ankle + D.shin + D.thigh, Y = H + torso, K = D.ankle + D.shin, el = [SX + AX * upper, Y + AY * upper, 0], ha = [el[0] + AX * fore, el[1] + AY * fore, 0], up = t => [mix(SX, el[0], t), mix(Y, el[1], t)], fo = t => [mix(el[0], ha[0], t), mix(el[1], ha[1], t)];
  const s = [
    ball('chest', C.top, [0, H + torso * .62, -.01], [SX * .84, torso * .5, .16 * w]), ball('chest', C.top, [0, H + torso * .24, 0], [SX * D.waist, torso * .36, .135 * w], .05),
    ball('chest', C.top, [SX * .58, H + torso * .6, -.04], [SX * .42, torso * .42, .11 * w]), limb('chest', C.neck, [0, Y + .06 * b, -.03], [SX * .8, Y + .01, -.03], .075 * b, .05 * b, .05),
    limb('chest', C.neck, [0, Y - .02, -.01], [0, Y + D.neck, .015], .075 * b, .065 * b, .03),
    ball('pelvis', C.legs, [0, H, -.01], [SX * D.waist * .98, .12, .135 * w], .04), ball('pelvis', C.legs, [hipX * .9, H - .05, -.07 * w], [.11 * b, .12, .1 * w], .04),
    limb('thigh', C.legs, [hipX, H - .02, 0], [hipX, K, .005], .108 * b, .07 * b), ball('thigh', C.legs, [hipX + .015, mix(K, H, .55), .035], [.085 * b, D.thigh * .46, .085 * b]),
    limb('shin', C.shin, [hipX, K, .005], [hipX, D.ankle, -.01], .066 * b, .045 * b), ball('shin', C.shin, [hipX + .008, K - D.shin * .32, -.03], [.064 * b, D.shin * .34, .062 * b]),
    limb('foot', C.shoe, [hipX, .055, -.04], [hipX + .012, .04, .13 * D.foot], .055 * D.foot, .052 * D.foot, .03),
    ball('upper', C.arm, [SX + .015, Y - .015, 0], [.1 * b, .1 * b, .098 * b], .03), limb('upper', C.arm, [SX, Y, 0], el, .07 * b, .052 * b),
    limb('fore', C.fore, el, [...fo(.8), 0], .056 * b, .036 * b, .02), ball('fore', C.fore, [...fo(.26), .004], [.06 * b, fore * .3, .056 * b], .03, A),
    box('fore', C.hand, ha, [.05 * D.fist, .046 * D.fist, .046 * D.fist], .02, .028, A),
  ];
  for (let i = 0; i < 4; i++) { const u = (i - 1.5) * .025 * D.fist; s.push(limb('fore', C.hand, [ha[0] - AY * u + AX * .02, ha[1] + AX * u + AY * .02, .044 * D.fist], [ha[0] - AY * u + AX * .046 * D.fist, ha[1] + AX * u + AY * .046 * D.fist, .012], .0135 * D.fist, .0135 * D.fist, .006)); }
  if (D.cut) { // visible muscle
    s.push(ball('chest', C.top, [SX * .47, H + torso * .79, .088 * w], [SX * .5, torso * .17, .068 * w], .022), ball('upper', C.arm, [...up(.55), .035 * b], [.048 * b, upper * .32, .05 * b], .014, A), ball('upper', C.arm, [...up(.5), -.035 * b], [.05 * b, upper * .36, .048 * b], .02, A));
    if (D.cut > 1) for (const [t, r] of [[.17, .046], [.33, .046], [.49, .043]]) s.push(ball('chest', C.top, [.05, H + torso * t, .105 * w], [.052, r, .036 * w], .018));
  }
  return s;
}

const HERO = [
  { id: 'troll', name: 'Boulder', line: 'Mountain troll. Eats plates for breakfast.', win: 'The whole street felt that one.', dust: '#efeade', rim: '#ffb066', heavy: 2.2,
    D: { ankle: .09, shin: .39, thigh: .4, hipX: .165, SX: .315, torso: .6, upper: .35, fore: .36, neck: .06, b: 1.42, w: 1.4, waist: .74, foot: 1.35, fist: 1.5, cut: 2, grip: .43 },
    C: { top: '#6f86a8', neck: '#6f86a8', arm: '#6f86a8', fore: '#6f86a8', hand: '#8499b8', legs: '#6f86a8', shin: '#6f86a8', shoe: '#8499b8' },
    head: (y, z) => [ball('head', '#6f86a8', [0, y + .03, z - .015], [.112, .122, .118], .03), box('head', '#6f86a8', [0, y - .07, z + .035], [.098, .06, .085], .05, .045), limb('head', '#6f86a8', [0, y + .042, z + .1], [.075, y + .05, z + .07], .026, .024, .02), ball('head', '#8499b8', [0, y - .012, z + .118], [.034, .026, .032], .015), ball('head', '#6f86a8', [.065, y - .03, z + .072], [.035, .03, .03], .02),
      limb('head', '#6f86a8', [.105, y + .01, z - .01], [.195, y + .062, z - .045], .028, .008, .02), limb('head', '#f3e8c6', [.052, y - .078, z + .112], [.066, y - .022, z + .132], .017, .006, .004),
limb('head', '#e9dcc0', [.07, y + .11, z + .02], [.15, y + .17, z + .03], .034, .026, .008), limb('head', '#e9dcc0', [.15, y + .17, z + .03], [.165, y + .265, z + .07], .026, .006, .008), ball('chest', '#59708f', [.2, 1.5, -.13], [.09, .07, .06], .01), ball('chest', '#59708f', [.09, 1.4, -.17], [.08, .08, .06], .01)],
    paint: (x, y, z, s) => { const hem = .5 + .035 * Math.abs(((Math.atan2(z, x - .165) * 3.2 + 20) % 2) - 1); if ((s.bone === 'thigh' || s.bone === 'pelvis' || s.bone === 'chest') && y > hem && y < .925) return y > .885 ? '#2c1a10' : '#b0813f'; if (s.bone === 'fore' && x > .7 && s.f !== 1 && s.k > .01 && s.f === 2) return '#e2d8c0'; },
    face: { ex: .046, ey: .018, ez: .096, er: .021, iris: '#ffd23c', skin: '#546a8a', brow: '#39465c', by: .054, my: -.082, mz: .108, mw: .042 } },
  { id: 'viking', name: 'Stormbeard', line: 'Viking. Brings his own weather.', win: 'Even the sky clapped.', dust: '#d8ecff', rim: '#69b4ff', heavy: 1.5, bolt: true, cloak: '#2f6b57',
    D: { ankle: .09, shin: .42, thigh: .43, hipX: .13, SX: .255, torso: .55, upper: .31, fore: .33, neck: .08, b: 1.13, w: 1.12, waist: .68, foot: 1.2, fist: 1.2, cut: 1, grip: .36 },
    C: { top: '#24374f', neck: '#d99a72', arm: '#d99a72', fore: '#d99a72', hand: '#e0a47c', legs: '#57402b', shin: '#4a2f1c', shoe: '#38220f' },
    head: (y, z) => [ball('head', '#d99a72', [0, y + .02, z], [.09, .115, .1], .03), limb('head', '#d99a72', [0, y + .034, z + .082], [.055, y + .036, z + .064], .019, .017, .015), limb('head', '#e0a47c', [0, y + .015, z + .096], [0, y - .015, z + .112], .013, .019, .015), ball('head', '#e0a47c', [.052, y - .015, z + .07], [.028, .024, .024], .02),
      ball('head', '#b5401a', [0, y - .085, z + .06], [.082, .06, .058], .012), limb('head', '#b5401a', [0, y - .1, z + .085], [0, y - .27, z + .13], .05, .02, .02), limb('head', '#c44c20', [.03, y - .1, z + .08], [.055, y - .24, z + .12], .034, .013, .01), limb('head', '#c44c20', [.008, y - .036, z + .108], [.066, y - .066, z + .088], .016, .009, .006), limb('head', '#b5401a', [.082, y + .03, z - .02], [.1, y - .17, z - .02], .034, .026, .015), limb('head', '#b5401a', [.05, y + .02, z - .06], [.06, y - .19, z - .075], .055, .045, .03),
      ],
    gear: (D, y, z, Y, H) => [ball('head', '#aab2bb', [0, y + .078, z - .003], [.108, .115, .118], .006), limb('head', '#aab2bb', [0, y + .16, z], [0, y + .225, z - .004], .03, .008, .03), limb('head', '#c99a35', [0, y + .07, z + .112], [0, y + .018, z + .124], .013, .011, .006), box('pelvis', '#c99a35', [0, H + .075, .15], [.052, .042, .018], .004, .012), ball('chest', '#c99a35', [D.SX * .72, Y - .03, .115], [.034, .034, .018], .004)],
    paint: (x, y, z, s) => { if (s.bone === 'head') return; if (s.bone === 'fore' && s.f !== 1 && s.k > .01) return Math.sin(y * 190) > .75 ? '#c99a35' : '#55341d'; if ((s.bone === 'pelvis' || s.bone === 'chest') && y > .965 && y < 1.045) return '#3a2413'; if ((s.bone === 'thigh' || s.bone === 'pelvis') && y > .72) return y < .75 ? '#c99a35' : '#24374f'; if (s.bone === 'chest' && s.col === '#24374f') return x < .02 && z > 0 && y < 1.33 ? '#c99a35' : y > 1.375 ? '#3a2413' : undefined; if (s.bone === 'shin' && y > .4) return '#8c7257'; },
    face: { ex: .037, ey: .006, ez: .086, er: .0165, iris: '#5db4ff', skin: '#b97950', brow: '#a53713', by: .034, my: -.075, mz: .117, mw: .032 } },
  { id: 'robot', name: 'Unit 25', line: 'Rest day not found', win: 'Lift complete. Requesting more kg.', dust: '#ffb13d', rim: '#45e8ff', heavy: 1.9, metal: true,
    D: { ankle: .1, shin: .4, thigh: .4, hipX: .15, SX: .3, torso: .54, upper: .32, fore: .34, neck: .05, b: 1, w: 1, waist: .6, foot: 1.3, fist: 1.3, grip: .4 }, C: {},
    build(D, H, Y, y, z) { const Q = '#f2b705', G = '#2b2d31', S = '#8f979f', K = D.ankle + D.shin, el = [D.SX + AX * D.upper, Y + AY * D.upper, 0], ha = [el[0] + AX * D.fore, el[1] + AY * D.fore, 0], m = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), 0], sh = [D.SX, Y, 0], k = .004;
      return [box('chest', Q, [0, H + .39, 0], [.235, .165, .15], k, .045), box('chest', G, [0, H + .375, .14], [.15, .075, .03], k, .015), ...[-.04, 0, .04].map(u => box('chest', S, [0, H + .375 + u, .165], [.125, .01, .012], k, .006)), limb('chest', G, [0, H, 0], [0, H + .3, 0], .1, .11, k), ...[.09, .14, .19].map(u => ball('chest', S, [0, H + u, 0], [.125, .015, .12], k)), limb('chest', G, [0, Y, 0], [0, Y + .09, 0], .06, .055, k),
        box('pelvis', Q, [0, H - .005, 0], [.155, .07, .115], k, .035), ball('thigh', S, [D.hipX, H - .02, 0], [.082, .082, .082], k), limb('thigh', G, [D.hipX, H, 0], [D.hipX, K, 0], .05, .045, k), box('thigh', Q, [D.hipX + .01, mix(K, H, .5), .015], [.082, .12, .085], k, .03),
        ball('shin', S, [D.hipX, K, .005], [.068, .068, .072], k), limb('shin', G, [D.hipX, K, 0], [D.hipX, .1, 0], .042, .04, k), box('shin', Q, [D.hipX + .005, K - .2, .008], [.076, .125, .085], k, .03), box('foot', G, [D.hipX + .005, .035, .045], [.085, .035, .155], k, .02), box('foot', Q, [D.hipX + .005, .075, .06], [.07, .03, .11], .01, .025),
        ball('upper', Q, [D.SX + .025, Y + .005, 0], [.118, .118, .118], k), limb('upper', G, sh, el, .048, .045, k), box('upper', S, m(sh, el, .62), [.062, .07, .062], k, .02, A), ball('fore', S, el, [.063, .063, .063], k), limb('fore', G, el, ha, .04, .036, k), box('fore', Q, m(el, ha, .45), [.074, .11, .072], k, .03, A), box('fore', G, ha, [.06, .056, .056], k, .02, A), ...[-.036, 0, .036].map(u => limb('fore', S, [ha[0] - AY * u, ha[1] + AX * u, .06], [ha[0] - AY * u + AX * .058, ha[1] + AX * u + AY * .058, .02], .017, .016, k)),
        box('head', Q, [0, y, z - .02], [.13, .115, .12], k, .04), box('head', G, [0, y + .005, z + .09], [.112, .062, .025], k, .02), ball('head', S, [.135, y, z - .02], [.03, .045, .045], k), limb('head', S, [.13, y + .03, z - .03], [.14, y + .2, z - .05], .009, .007, k), ball('head', '#cf1b2b', [.14, y + .21, z - .05], [.019, .019, .019], k)]; } },
  { id: 'gran', name: 'Grandma', line: 'Joined last month. Loves it.', win: 'Now eat something, you look thin.', dust: '#ff9d1e', rim: '#ff7ab8', heavy: 1.1,
    D: { ankle: .08, shin: .29, thigh: .28, hipX: .105, SX: .165, torso: .41, upper: .22, fore: .26, neck: .06, b: .86, w: 1.02, waist: .96, foot: 1.05, fist: .95, grip: .27 },
    C: { top: '#d23b7d', neck: '#a8694a', arm: '#d23b7d', fore: '#d23b7d', hand: '#b27252', legs: '#d23b7d', shin: '#d23b7d', shoe: '#f2efe9' },
    head: (y, z) => [ball('head', '#a8694a', [0, y, z], [.112, .118, .108], .03), ball('head', '#b27252', [.055, y - .042, z + .066], [.042, .034, .036], .02), ball('head', '#b27252', [0, y - .014, z + .112], [.021, .019, .02], .012), ball('head', '#a8694a', [0, y - .088, z + .055], [.05, .034, .04], .025), ball('head', '#a8694a', [.112, y - .01, z - .005], [.02, .032, .022], .01),
      ball('head', '#e8e5e1', [0, y + .038, z - .028], [.124, .104, .112], .008), limb('head', '#e8e5e1', [0, y + .112, z + .042], [.095, y + .052, z + .046], .023, .02, .015), ball('head', '#e8e5e1', [0, y + .165, z - .05], [.062, .056, .06], .01), ball('head', '#ff9d1e', [0, y + .126, z - .045], [.056, .017, .056], .006), ball('head', '#f3c33c', [.116, y - .052, z], [.012, .016, .012], .004)],
    paint: (x, y, z, s) => { if (s.bone === 'head') return; const side = Math.abs(z) < .017; if (s.bone === 'thigh' || s.bone === 'shin') return y < .1 ? '#a22659' : side && x > .13 ? '#fff' : undefined; if (s.bone === 'fore' && s.f === 2 && s.k > .01 && x > .455) return '#a22659'; if ((s.bone === 'upper' || s.bone === 'fore') && s.col === '#d23b7d' && side && y > 1.06 - (x - .165) * 1.14) return '#fff'; if (s.bone === 'chest' && s.col === '#d23b7d') return x < .008 && z > 0 ? '#f3efe8' : y > 1.035 ? '#a22659' : undefined; if (s.bone === 'foot' && y > .075) return '#38b6a8'; },
    face: { ex: .044, ey: .006, ez: .097, er: .0165, iris: '#3a2216', skin: '#8d5539', brow: '#dedad5', by: .05, my: -.062, mz: .1, mw: .032, specs: true } },
  { id: 'captain', name: 'Captain Kilo', line: 'Never skips saving the day', win: 'The city is safe. So is his back.', dust: '#ffc46b', rim: '#ff9a3d', heavy: 1.7, cloak: '#e8731a',
    D: { ankle: .09, shin: .43, thigh: .43, hipX: .135, SX: .285, torso: .56, upper: .33, fore: .34, neck: .075, b: 1.22, w: 1.16, waist: .6, foot: 1.2, fist: 1.25, cut: 2, grip: .4 },
    C: { top: '#4b2a86', neck: '#4b2a86', arm: '#4b2a86', fore: '#e8731a', hand: '#e8731a', legs: '#4b2a86', shin: '#e8731a', shoe: '#e8731a' },
    head: (y, z) => [ball('head', '#8a5637', [0, y + .02, z], [.092, .116, .102], .03), box('head', '#8a5637', [0, y - .068, z + .026], [.07, .045, .064], .04, .035), limb('head', '#9a6442', [0, y + .006, z + .096], [0, y - .022, z + .11], .012, .018, .015), ball('head', '#8a5637', [.093, y - .008, z - .008], [.017, .03, .02], .01),
      limb('head', '#e8731a', [0, y + .014, z + .073], [.084, y + .03, z + .03], .036, .032, .005), ball('head', '#e9e6ea', [0, y + .075, z - .02], [.099, .078, .1], .008), limb('head', '#e9e6ea', [-.05, y + .125, z + .045], [.05, y + .15, z + .055], .03, .04, .02)],
    badge: 'plate', gear: (D, y, z, Y, H) => [box('pelvis', '#d9dde2', [0, H + .07, .15], [.06, .03, .016], .004, .012)],
    paint: (x, y, z, s) => { if (s.bone === 'head') return; if ((s.bone === 'pelvis' || s.bone === 'chest') && y > .985 && y < 1.045) return '#e8731a'; if (s.bone === 'shin' && y > .47) return '#4b2a86'; if (s.bone === 'chest' && x > .15 && y < 1.36 && y > 1.045) return '#33204f'; },
    face: { ex: .038, ey: .014, ez: .084, er: .0165, iris: '#7a4a1e', skin: '#e8731a', brow: '#cfcbd2', by: .05, my: -.068, mz: .087, mw: .034 } },
  { id: 'volt', name: 'Volt', line: 'Fastest warm-up in the city', win: 'Blink and you missed it.', dust: '#fff27a', rim: '#3df0d0', heavy: 1.3,
    D: { ankle: .09, shin: .42, thigh: .42, hipX: .122, SX: .165, torso: .47, upper: .29, fore: .31, neck: .075, b: .84, w: .92, waist: .74, foot: 1.05, fist: 1, grip: .31 },
    C: { top: '#0e8f86', neck: '#0e8f86', arm: '#0e8f86', fore: '#17233a', hand: '#17233a', legs: '#17233a', shin: '#0e8f86', shoe: '#f2e233' },
    head: (y, z) => [ball('head', '#c98a62', [0, y + .012, z], [.086, .11, .096], .03), ball('head', '#c98a62', [0, y - .072, z + .04], [.036, .03, .04], .035), limb('head', '#d29770', [0, y + .002, z + .09], [0, y - .02, z + .1], .009, .013, .014),
      ball('head', '#2a1838', [0, y + .052, z - .022], [.1, .094, .104], .008), limb('head', '#2a1838', [.03, y + .1, z + .062], [.086, y + .02, z + .04], .024, .016, .012), limb('head', '#2a1838', [0, y + .1, z - .1], [0, y + .06, z - .19], .042, .05, .02), limb('head', '#2a1838', [0, y + .06, z - .19], [0, y - .16, z - .2], .05, .016, .02), ball('head', '#f2e233', [0, y + .098, z - .115], [.045, .045, .02], .004), limb('head', '#2a1838', [.084, y + .05, z], [.1, y - .1, z + .015], .036, .034, .015), limb('head', '#2a1838', [.1, y - .1, z + .015], [.088, y - .2, z + .06], .034, .014, .015), ball('chest', '#0e8f86', [.068, 1.285, .062], [.07, .062, .058], .03), ball('head', '#b8433f', [0, y - .058, z + .078], [.022, .009, .008], .002)],
    badge: 'bolt', paint: (x, y, z, s) => { if (s.bone === 'head') return; if ((s.bone === 'pelvis' || s.bone === 'chest') && y > .955 && y < .995) return '#f2e233'; if (s.bone === 'chest' && y < .955) return '#17233a'; if ((s.bone === 'thigh' || s.bone === 'shin') && y > .46 && y < .485) return '#f2e233'; },
    face: { ex: .035, ey: .008, ez: .081, er: .0165, iris: '#19a596', skin: '#7d4a63', brow: '#2a1838', thin: .55, by: .043, my: -.058, mz: .081, mw: .028 } },
];
export const LIFTERS = HERO.map(({ id, name, line, win }) => ({ id, name, line, win }));

const X = V(1, 0, 0), mA = new T.Matrix4(), mB = new T.Matrix4();
const frame = (m, d) => { const s = X.clone().addScaledVector(d, -X.dot(d)).normalize(); return m.makeBasis(s, d, s.clone().cross(d)); };
const turn = (q, from, to) => q.setFromRotationMatrix(frame(mA, to).multiply(frame(mB, from).transpose()));
function joint(a, c, l1, l2, pole) { // where the elbow or knee goes
  const d = c.clone().sub(a), L = clamp(d.length(), .05, (l1 + l2) * .9995); d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return a.clone().addScaledVector(d, x).addScaledVector(p, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
}

export function makeLifter(i, R) {
  const h = HERO[i], D = h.D, H = D.ankle + D.shin + D.thigh, Y = H + D.torso, hs = h.id === 'gran' ? .1 : .115, hy = Y + D.neck + hs, hz = h.id === 'troll' ? .07 : .025, neck = V(0, Y + D.neck * .4, 0);
  const g = new T.Group(), bind = { pelvis: V(0, H, 0), chest: V(0, H, 0), head: neck }, down = V(0, -1, 0), aR = V(AX, AY, 0), aL = V(-AX, AY, 0);
  for (const [k, s] of [['R', 1], ['L', -1]]) Object.assign(bind, { ['upper' + k]: V(s * D.SX, Y, 0), ['fore' + k]: V(s * (D.SX + AX * D.upper), Y + AY * D.upper, 0), ['thigh' + k]: V(s * D.hipX, H, 0), ['shin' + k]: V(s * D.hipX, D.ankle + D.shin, 0), ['foot' + k]: V(s * D.hipX, D.ankle, 0) });
  const bone = {}, bones = BONES.map(n => { const b = bone[n] = new T.Bone(); b.position.copy(bind[n]); g.add(b); return b; }); g.updateMatrixWorld(true); const skeleton = new T.Skeleton(bones);
  const size = [2 * (D.SX + AX * (D.upper + D.fore) + .14), hy + .32, .72], add = (shapes, mat, paint) => { const m = new T.SkinnedMesh(sculpt(shapes, size, paint), new T.MeshPhysicalMaterial({ vertexColors: true, ...mat })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); m.bind(skeleton, new T.Matrix4()); };
  add(h.build ? h.build(D, H, Y, hy, hz) : [...body(D, h.C), ...h.head(hy, hz)], h.metal ? { roughness: .34, metalness: .25, clearcoat: .7, clearcoatRoughness: .25 } : { roughness: .56, sheen: .35, sheenRoughness: .5, clearcoat: h.id === 'troll' ? .22 : .06, clearcoatRoughness: .5 }, h.paint);
  if (h.gear) add(h.gear(D, hy, hz, Y, H), { roughness: .3, metalness: .9 });

  // Face
  const face = new T.Group(); face.position.set(0, hy, hz).sub(neck); bone.head.add(face);
  const part = (geo, color, x, y, z, o = {}) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: .3, ...o })); m.position.set(x, y, z); face.add(m); return m; };
  const f = h.face, lids = [], brows = []; let mouth, teeth, visor;
  if (f) {
    for (const s of [-1, 1]) {
      part(new T.SphereGeometry(f.er, 24, 16), '#f7f4ec', s * f.ex, f.ey, f.ez, { roughness: .12 }); part(new T.SphereGeometry(f.er * .56, 20, 14), f.iris, s * f.ex * .96, f.ey, f.ez + f.er * .56, { roughness: .1 }); part(new T.SphereGeometry(f.er * .3, 14, 10), '#0b0908', s * f.ex * .95, f.ey, f.ez + f.er * .9, { roughness: .05 });
      const lid = part(new T.SphereGeometry(f.er * 1.16, 24, 12, 0, 6.29, 0, 1.5), f.skin, s * f.ex, f.ey, f.ez, { side: T.DoubleSide, roughness: .6 }); lids.push(lid);
      const brow = part(new T.CapsuleGeometry(f.er * .36 * (f.thin || 1), f.er * 1.9, 6, 12), f.brow, s * f.ex, f.by, f.ez + f.er * .75, { roughness: .8 }); brow.userData = s; brows.push(brow);
    }
    mouth = part(new T.SphereGeometry(1, 24, 16), '#3a0d0c', 0, f.my, f.mz, { roughness: .7 }); teeth = part(new T.CapsuleGeometry(.0085, f.mw * 1.15, 6, 12), '#f6f0de', 0, f.my, f.mz + .013); teeth.rotation.z = Math.PI / 2;
    if (f.specs) { for (const s of [-1, 1]) part(new T.TorusGeometry(.036, .0042, 10, 40), '#f3c33c', s * .045, f.ey, .122, { metalness: .8 }); part(new T.CapsuleGeometry(.004, .012, 4, 8), '#f3c33c', 0, f.ey + .006, .124, { metalness: .8 }).rotation.z = Math.PI / 2; part(new T.SphereGeometry(.0085, 12, 10), '#cf1b2b', 0, .054, .106); }
  } else visor = [-1, 1].map(s => part(new T.CapsuleGeometry(.017, .03, 8, 16), '#0b2a30', s * .05, .005, .117, { emissive: '#45e8ff', emissiveIntensity: 2.4 }));

  if (h.badge) {
    const b = new T.Group(), metal = (color, metalness = .9) => new T.MeshStandardMaterial({ color, metalness, roughness: .28 }), put = (geo, m, z) => { const o = new T.Mesh(geo, m); o.position.z = z; o.castShadow = true; b.add(o); return o; };
    if (h.badge === 'plate') { put(new T.CylinderGeometry(.082, .086, .02, 48), metal('#e8731a', .2), 0).rotation.x = Math.PI / 2; put(new T.TorusGeometry(.082, .009, 14, 56), metal('#d9dde2'), .008); put(new T.TorusGeometry(.026, .009, 14, 40), metal('#d9dde2'), .012); b.position.set(0, D.torso - .15, .205); b.rotation.x = -.18; }
    else { const s = new T.Shape([[.012, .075], [-.04, -.008], [-.006, -.008], [-.016, -.075], [.04, .014], [.007, .014], [.03, .075]].map(p => new T.Vector2(...p))); put(new T.ExtrudeGeometry(s, { depth: .012, bevelSize: .003, bevelThickness: .003 }), metal('#f2e233', .3), 0); b.position.set(0, D.torso - .11, .128); b.rotation.x = -.1; }
    bone.chest.add(b);
  }

  // The cloak hangs from the shoulders, over the back and then straight down. His shield waits on the platform.
  let cloak, bolts, shield;
  if (h.cloak) {
    const geo = new T.PlaneGeometry(1, 1, 16, 22); cloak = new T.Mesh(geo, new T.MeshStandardMaterial({ color: h.cloak, roughness: .85, side: T.DoubleSide })); cloak.castShadow = cloak.receiveShadow = true; cloak.frustumCulled = false; g.add(cloak);
  }
  if (h.bolt) {
    shield = new T.Group(); const mat = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness }), iron = mat('#8b939c', .9, .35);
    for (let i = 0; i < 8; i++) shield.add(new T.Mesh(new T.CylinderGeometry(.27, .27, .03, 12, 1, false, i * Math.PI / 4, Math.PI / 4), mat(i % 2 ? '#e8dcc2' : '#2f6b57', 0, .7)));
    const edge = new T.Mesh(new T.TorusGeometry(.27, .017, 12, 64), iron), boss = new T.Mesh(new T.SphereGeometry(.07, 32, 16), iron); edge.rotation.x = Math.PI / 2; shield.add(edge, boss);
    shield.traverse(m => { m.castShadow = m.receiveShadow = true; }); shield.position.set(-.74, .27, -.42); shield.rotation.set(1.3, 0, .15); g.add(shield);
    bolts = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#dff1ff', side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); bolts.frustumCulled = false; bolts.visible = false; g.add(bolts);
  }
  let boltAt = 0;
  function strike(t) { // fresh jagged paths a few times a second
    if (t - boltAt < 55) return; boltAt = t; const v = [];
    for (const [ex, ey, ez] of [[-.74, .54, -.42], [-1.05, .9, 0], [1.05, .9, 0]]) { let x = ex * .6 + (Math.random() - .5) * .7, y = 3.6, w = .024; const n = 13; for (let i = 1; i <= n; i++) { const u = i / n, nx = i === n ? ex : mix(x, ex, .16) + (Math.random() - .5) * .3, ny = mix(3.6, ey, u); v.push(x - w, y, ez, x + w, y, ez, nx - w, ny, ez, x + w, y, ez, nx + w, ny, ez, nx - w, ny, ez); x = nx; y = ny; w *= .93; } }
    bolts.geometry.dispose(); bolts.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(v, 3));
  }

  // ---- Pose. The arms stay straight in the lift, so the bar decides where the shoulders are. ----
  const az = -.17 - .03 * D.b, arm = (D.upper + D.fore) * .985, leg = D.shin + D.thigh, topHip = D.ankle + leg * .995, drop = z => Math.sqrt(arm * arm - z * z - (D.grip - D.SX) ** 2), top = topHip + D.torso - drop(az), lowHip = R + drop(.04) - D.torso * .56;
  const q = new T.Quaternion(), tmp = V(0, 0, 0);
  function pose({ grip, p, flex, roar, strain, no, t }) {
    const e = ease(clamp(grip)), sz = mix(.04, az, p), sy = R + p * (top - R) + drop(sz), ly = mix(lowHip, topHip, p), lean0 = Math.acos(clamp((sy - ly) / D.torso, -1, 1)), breath = Math.sin(t * .0021) * .006;
    const lean = mix(-.03, lean0, e) - roar * .1 * p, hip = V(0, mix(topHip - .012 + breath, ly, e), mix(az, sz - D.torso * Math.sin(lean0), e)), shake = strain * Math.sin(t * .061) * .006;
    hip.x += shake;
    bone.pelvis.position.copy(hip); bone.pelvis.quaternion.setFromAxisAngle(X, lean * .75); bone.chest.position.copy(hip); bone.chest.quaternion.setFromAxisAngle(X, lean);
    const at = (x, y, z) => V(x, y, z).applyQuaternion(bone.chest.quaternion).add(hip);
    bone.head.position.copy(at(0, neck.y - H, 0)); bone.head.rotation.set(lean * .28 - roar * .3 + strain * .1 + breath * 3, no * Math.sin(t * .014) * .5 + shake * 4, flex * .08 * Math.sin(t * .006));
    for (const [k, s, a0] of [['R', 1, aR], ['L', -1, aL]]) {
      const sh = at(s * D.SX, D.torso, 0), rest = V(sh.x + s * (.12 + .05 * D.b), sh.y - arm * .93, sh.z + .05 + breath), up = V(sh.x + s * D.upper * .8, sh.y + D.fore * .86, sh.z + .07), hand = rest.lerp(up, ease(flex)).lerp(V(s * D.grip, R + p * (top - R), 0), e);
      const elbow = joint(sh, hand, D.upper, D.fore, V(s * mix(.8, 1, flex), -.5 * flex, -1 + flex)), u = elbow.clone().sub(sh).normalize(), w = hand.clone().sub(elbow).normalize();
      bone['upper' + k].position.copy(sh); turn(bone['upper' + k].quaternion, a0, u); bone['fore' + k].position.copy(elbow); turn(bone['fore' + k].quaternion, a0, w);
      const hj = V(s * D.hipX, 0, 0).applyQuaternion(bone.pelvis.quaternion).add(hip), an = V(s * (D.hipX + .035), D.ankle, az), kn = joint(hj, an, D.thigh, D.shin, V(s * .5, 0, 1));
      bone['thigh' + k].position.copy(hj); turn(bone['thigh' + k].quaternion, down, kn.clone().sub(hj).normalize()); bone['shin' + k].position.copy(kn); turn(bone['shin' + k].quaternion, down, an.clone().sub(kn).normalize());
      bone['foot' + k].position.copy(an); bone['foot' + k].rotation.y = s * .28;
    }
    if (f) {
      const blink = (t % 3900) < 130 ? 1 : 0, shut = Math.max(blink, strain * .62, roar * .35, .16); lids.forEach(l => { l.rotation.x = mix(-.75, .55, shut); });
      brows.forEach(b => { const s = b.userData, mad = Math.max(strain, roar * .7, h.id === 'troll' ? .45 : 0); b.rotation.z = Math.PI / 2 + s * (mad * .5 - .12); b.position.y = f.by - mad * .009 + flex * .006; });
      const open = Math.max(roar, strain * .3, flex * .4); mouth.scale.set(f.mw * (1 + roar * .1), .004 + open * .034, .012); teeth.visible = open > .12; teeth.position.y = f.my + mouth.scale.y * (strain > .3 && roar < .3 ? 0 : .5);
    } else visor.forEach(v => { v.rotation.z = Math.PI / 2 * (1 - roar); v.scale.setScalar(1 - strain * .35 + roar * .3); v.material.emissive.set(strain > .25 ? '#ff4d2e' : '#45e8ff'); });
    if (cloak) {
      const P = cloak.geometry.attributes.position, a = at(0, D.torso + .015, -.13), b = at(0, .02, -.17), run = a.distanceTo(b), L = 1.02;
      for (let j = 0, i = 0; j <= 22; j++) for (let c = 0; c <= 16; c++, i++) { const v = j / 22, u = c / 8 - 1, l = v * L, wv = v * v; if (l < run) tmp.lerpVectors(a, b, l / run); else tmp.copy(b).add(V(0, -(l - run), 0)); const half = mix(.2, .43, v) * (1 + .03 * Math.sin(t * .0016)); tmp.x += u * half; tmp.z += -.05 * v + .1 * (u * u) * (1 - v) + wv * (.035 * Math.sin(u * 7 + t * .0019) + .03 * Math.sin(t * .0013 + v * 4)); tmp.y = Math.max(tmp.y, .03); P.setXYZ(i, tmp.x, tmp.y, tmp.z); }
      P.needsUpdate = true; cloak.geometry.computeVertexNormals(); 
    }
    if (bolts && (bolts.visible = roar > .5)) strike(t);
  }
  return { ...h, group: g, top, pose };
}
