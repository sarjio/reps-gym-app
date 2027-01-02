/* Reps: the 3D figure that shows each exercise. Plain WebGL 2, no library.
   Body: made from the MakeHuman base mesh, released as CC0 (public domain), with Reps' own muscle map.
   Needs body3d.js. Use: RepsFigure.mount(canvas, def, { view, speed, small, onPhase }) -> { view(), speed(), turn(), play(), stop() }
   Space: 1 unit = 10 cm. The figure faces +z, y is up, its left is +x. Side-view angles: 0 down, 90 forward, 180 up, -90 back. */
(() => {
  const D = window.REPS_BODY, R = Math.PI / 180;
  // ── small maths ──
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => mul(a, 1 / (len(a) || 1));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mix = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : a.map((x, i) => x + (b[i] - x) * t), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t);
  // 3x3 matrices as [col0, col1, col2]
  const mv = (m, v) => add(add(mul(m[0], v[0]), m[1], v[1]), m[2], v[2]), mm = (a, b) => b.map(c => mv(a, c)), tr = m => [0, 1, 2].map(i => [m[0][i], m[1][i], m[2][i]]), I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const rotA = (ax, deg) => { const [x, y, z] = nrm(ax), c = Math.cos(deg * R), s = Math.sin(deg * R), C = 1 - c; return [[c + x * x * C, y * x * C + z * s, z * x * C - y * s], [x * y * C - z * s, c + y * y * C, z * y * C + x * s], [x * z * C + y * s, y * z * C - x * s, c + z * z * C]]; };
  const frame = (d, n) => { const a = nrm(d), b = nrm(sub(n, mul(a, dot(a, n)))); return [a, b, cross(a, b)]; };          // direction and a second axis
  const aim = (d0, n0, d1, n1) => mm(frame(d1, n1), tr(frame(d0, n0)));                                                 // turns (d0, n0) onto (d1, n1)
  const dir = a => [0, -Math.cos(a * R), Math.sin(a * R)];                                                              // a side-view angle, as a direction
  const m4 = (m, t) => [...m[0], 0, ...m[1], 0, ...m[2], 0, ...t, 1];
  const mul4 = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const look = (e, t, up = [0, 1, 0]) => { const f = nrm(sub(t, e)), s = nrm(cross(f, up)), u = cross(s, f); return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]; };

  // a turn and a shift as a dual quaternion (what the skin shader blends)
  const dual = ([a, b, c], t) => {
    const tr3 = a[0] + b[1] + c[2]; let x, y, z, w, k;
    if (tr3 > 0) { k = Math.sqrt(tr3 + 1) * 2; w = k / 4; x = (b[2] - c[1]) / k; y = (c[0] - a[2]) / k; z = (a[1] - b[0]) / k; }
    else if (a[0] > b[1] && a[0] > c[2]) { k = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2; x = k / 4; w = (b[2] - c[1]) / k; y = (b[0] + a[1]) / k; z = (c[0] + a[2]) / k; }
    else if (b[1] > c[2]) { k = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2; y = k / 4; w = (c[0] - a[2]) / k; x = (b[0] + a[1]) / k; z = (c[1] + b[2]) / k; }
    else { k = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2; z = k / 4; w = (a[1] - b[0]) / k; x = (c[0] + a[2]) / k; y = (c[1] + b[2]) / k; }
    const [p, q, r] = t; return [x, y, z, w, (p * w + q * z - r * y) / 2, (q * w + r * x - p * z) / 2, (r * w + p * y - q * x) / 2, -(p * x + q * y + r * z) / 2];
  };

  // ── the skeleton at rest ──
  const J = D.j, floor0 = J.floor, B = {}; D.bones.forEach((b, i) => { B[b] = i; });
  const hipC = [0, J['upperleg01.L'][1], J['upperleg01.L'][2]], j = (n, s) => J[n + '.' + s];
  const SD = {}; ['L', 'R'].forEach(s => {
    const sh = j('upperarm01', s), el = j('lowerarm01', s), wr = j('wrist', s), hp = j('upperleg01', s), kn = j('lowerleg01', s), an = j('foot', s), to = j('toe3-1', s);
    const ud = nrm(sub(el, sh)), fd = nrm(sub(wr, el)), td = nrm(sub(kn, hp)), sd = nrm(sub(an, kn));
    SD[s] = { x: s === 'L' ? 1 : -1, cla: j('clavicle', s), sh, el, mid: j('lowerarm02', s), wr, hp, kn, an, to, ud, fd, hinge: nrm(cross(ud, fd)), ul: len(sub(el, sh)), fl: len(sub(wr, el)), td, sd, tl: len(sub(kn, hp)), sl: len(sub(an, kn)), palm: J['palm.' + s], hd: J['fdir.' + s] };
  });
  const HAND = 0.95, ANK = SD.L.an[1] - floor0, K = 0.108;                      // wrist to the middle of the grip; ankle height; one unit of the side-view drawings
  const spineP = J.spine05, chestP = J.spine02, neckP = J.neck01, headP = J.head;

  // ── what each move needs beyond its side-view angles ──
  // up: the words for the working half and the way back; down: 1 when the end pose is the bottom of the move.
  // grip: over, under or neutral; w: half the distance between the hands; fl: how far the elbows point out; st: half the distance between the feet; kn: how far the knees go out
  const P = {
    squat: { say: ['Drive up', 'Sit down'], down: 1, st: 1.75, kn: 2.15, look: ['Quads', -55, 4] }, hinge: { say: ['Stand up', 'Hips back'], down: 1, grip: 'over', w: 2.2, look: ['Hamstrings', -128, 8] },
    legPress: { say: ['Press', 'Lower'], st: 1.5, kn: 1.9 }, legCurl: { say: ['Curl', 'Let it up'], hands: 'seat', look: ['Hamstrings', -120, -14] }, legExt: { say: ['Straighten', 'Lower'], hands: 'seat', look: ['Quads', -45, 14] },
    calfRaise: { say: ['Rise', 'Lower'], toe: 1, look: ['Calves', -140, 2], hands: 'front' }, bench: { say: ['Press', 'Lower'], w: 3.1, fl: .9, look: ['Chest', -62, 26] }, incline: { say: ['Press', 'Lower'], w: 2.4, fl: 1, look: ['Chest', -52, 18] },
    fly: { say: ['Squeeze', 'Open'], palm: 'in', lean: 8, look: ['Chest', -28, 8] }, dip: { say: ['Push up', 'Lower'], down: 1, grip: 'neutral', w: 2.6, fl: .25, look: ['Chest', -50, 4] },
    pushdown: { say: ['Push down', 'Let it up'], grip: 'neutral', w: .7, look: ['Triceps', -118, 6] }, overheadExt: { say: ['Extend', 'Lower'], grip: 'neutral', w: .5, look: ['Triceps', -118, 10] },
    pulldown: { say: ['Pull', 'Let it up'], w: 3.3, fl: 1.3, fwd: 1.1, look: ['Back', -158, 12] }, row: { say: ['Row', 'Lower'], w: 2.3, fl: .5, fwd: 1.15, look: ['Back', -140, 26] }, cableRow: { say: ['Row', 'Reach'], grip: 'neutral', w: .6, fl: .3, look: ['Back', -148, 12] },
    straightArm: { say: ['Sweep down', 'Let it up'], w: 2, look: ['Back', -140, 12] }, curl: { say: ['Curl', 'Lower'], grip: 'under', w: 2.15, look: ['Biceps', -48, 8] }, hammer: { say: ['Curl', 'Lower'], grip: 'neutral', w: 2.35, look: ['Biceps', -52, 8] },
    ohp: { say: ['Press', 'Lower'], w: 2.5, fl: .45, fwd: .25, look: ['Shoulders', -48, 8] }, lateral: { say: ['Raise', 'Lower'], look: ['Shoulders', -26, 10] }, arnold: { say: ['Press', 'Lower'], look: ['Shoulders', -30, 8] },
    reverseFly: { say: ['Open', 'Close'], palm: 'in', look: ['Back', -160, 14] }, facePull: { say: ['Pull', 'Reach'], w: .8, look: ['Shoulders', -140, 16] }, shrug: { say: ['Lift', 'Lower'], look: ['Traps', -158, 14] },
    pushUp: { say: ['Push', 'Lower'], down: 1, w: 2.8, fl: .7, look: ['Chest', -58, 0] }, pullUp: { say: ['Pull', 'Lower'], w: 3, fl: 1.3, look: ['Back', -160, 6] }, chestRow: { say: ['Row', 'Lower'], grip: 'neutral', w: 2.2, fl: .3, look: ['Back', -142, 24] },
    backExt: { say: ['Rise', 'Lower'], hands: 'chest', look: ['Glutes', -135, 22] }, machinePress: { say: ['Press', 'Lower'], w: 2.6, fl: .6, look: ['Shoulders', -50, 10] }, chestPress: { say: ['Press', 'Return'], w: 2.5, fl: 1.2, look: ['Chest', -48, 10] },
    frontRaise: { say: ['Raise', 'Lower'], w: 2, look: ['Shoulders', -48, 10] }, uprightRow: { say: ['Pull', 'Lower'], look: ['Shoulders', -28, 10] }, inclineCurl: { say: ['Curl', 'Lower'], grip: 'under', w: 2.6, look: ['Biceps', -56, 8] },
    preacher: { say: ['Curl', 'Lower'], grip: 'under', w: 1.7, look: ['Biceps', -42, 22] }, bayesian: { say: ['Curl', 'Lower'], grip: 'under', w: 2.4, look: ['Biceps', -58, 6] }, skull: { say: ['Extend', 'Lower'], down: 1, w: 1.5, look: ['Triceps', -110, 14] },
    dipMachine: { say: ['Push down', 'Let it up'], grip: 'neutral', w: 2.6, fl: .2, look: ['Triceps', -125, 8] }, splitSquat: { say: ['Drive up', 'Lower'], down: 1, st: .9, grip: 'neutral', w: 2.5, foot2: [[-5.4, 4.95, -62], [-5.4, 4.95, -62]], look: ['Quads', -50, 4] },
    lunge: { say: ['Drive up', 'Lower'], down: 1, st: 1, grip: 'neutral', w: 2.5, foot2: [[-.2, .86, 90], [-7.4, 1.95, 30]], look: ['Quads', -50, 4] }, stepUp: { say: ['Step up', 'Step down'], st: 1.1, grip: 'neutral', w: 2.5, foot2: [[-4.2, 1.0, 82], [-.1, 0, 90]], look: ['Glutes', -125, 6] },
    lyingCurl: { say: ['Curl', 'Lower'], look: ['Hamstrings', -140, 30], hands: 'under' }, standingCurl: { say: ['Curl', 'Lower'], look: ['Hamstrings', -128, 4], hands: 'front' }, nordic: { say: ['Push back up', 'Lower slowly'], down: 1, foot: -84, look: ['Hamstrings', -128, 8] },
    hipThrust: { say: ['Drive up', 'Lower'], shAt: [-2.6, 4.75], T: [236, 268], feet: 4.7, st: 1.6, kn: 1.9, look: ['Glutes', -100, 4], hands: 'hipbar' }, bridge: { say: ['Lift', 'Lower'], shAt: [-3, 1.25], T: [268, 298], feet: 5.2, st: 1.5, kn: 1.7, look: ['Glutes', -105, 6], hands: 'floor' },
    kickback: { say: ['Kick back', 'Return'], look: ['Glutes', -135, 4], hands: 'front' }, abduction: { say: ['Open', 'Close'], seated: [8, 42], look: ['Glutes', -62, 10] }, adduction: { say: ['Squeeze', 'Open'], seated: [42, 6], look: ['Inner thighs', -8, 18] },
    kbSwing: { say: ['Snap up', 'Let it fall'], grip: 'over', w: .35, st: 2.2, kn: 2.3, look: ['Glutes', -125, 6] }, seatedCalf: { say: ['Rise', 'Lower'], toe: 1, look: ['Calves', -140, 0], hands: 'knees' }, sidePlank: { side: 1, look: ['Core', -90, 8] }, deadBug: { say: ['Return', 'Reach'], down: 1, grip: 'neutral', w: 2, look: ['Core', -70, 34] },
    cableCrunch: { say: ['Crunch', 'Return'], foot: -84, curl: 1, hands: 'head', look: ['Core', -58, 0] }, hangingRaise: { say: ['Raise', 'Lower'], w: 2.6, look: ['Core', -42, 2] }, captainsChair: { say: ['Raise', 'Lower'], grip: 'neutral', w: 2.4, look: ['Core', -40, 4] },
    abMachine: { say: ['Crunch', 'Return'], curl: 1, hands: 'head', look: ['Core', -48, 8] }, pallof: { say: ['Press out', 'Return'], hands: 'pallof', look: ['Core', -34, 6] }, twist: { say: ['Turn', 'Turn'], yaw: 38, hands: 'twist', look: ['Core', -38, 12] }, hollow: { look: ['Core', -62, 30], w: 1.4 },
    abWheel: { say: ['Pull back', 'Roll out'], down: 1, foot: -84, w: .9, handY: .95, look: ['Core', -80, -4] }, farmer: { gait: 'walk', arms: 'down', grip: 'neutral', w: 2.6, look: ['Traps', -150, 12] }, run: { gait: 'run', look: ['Quads', -62, 2] }, walk: { gait: 'walk', look: ['Calves', -110, 0] },
    legSwing: { say: ['Swing', 'Swing'], look: ['Glutes', -110, 4], hands: 'hips' }, armCircles: { say: ['Circle', 'Circle'], circle: 1, look: ['Shoulders', -24, 8] }, plank: { w: 1.9, look: ['Core', -76, -2] },
  };
  // push ups and planks face the floor
  const FIX = { hollow: { a: { T: 256, TH: 104, SH: 104, UA: 246, FA: 246, F: 172 }, b: { T: 256, TH: 104, SH: 104, UA: 246, FA: 246, F: 172 } }, pushUp: { a: { anchor: 'foot', T: 108, TH: -72, SH: -72 }, b: { anchor: 'foot', T: 94, TH: -86, SH: -86 }, plantHands: [10.6, .15] }, plank: { a: { anchor: 'foot', T: 97, TH: -82, SH: -82, UA: 0, FA: 90 }, b: { anchor: 'foot', T: 98, TH: -82, SH: -82, UA: 0, FA: 90 } } };
  // a stride, eight moments: thigh and shin angle of one leg (the other is half a stride later)
  const GAIT = { run: { th: [32, 22, 4, -16, -24, 2, 34, 42], sh: [14, -12, -26, -34, -72, -112, -84, -18], ft: [92, 88, 82, 40, 0, -10, 40, 84], arm: 42, fa: 88, bob: .32, s: .72 }, walk: { th: [24, 16, 2, -12, -20, -4, 18, 27], sh: [16, 6, -4, -18, -44, -62, -26, 12], ft: [104, 92, 90, 84, 40, 36, 74, 100], arm: 20, fa: 14, bob: .1, s: 1.12 } };
  const cyc = (k, t) => { const n = k.length, x = ((t % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, p = q => k[(i + q + n) % n], [a, b, c, d] = [p(-1), p(0), p(1), p(2)]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };

  // Exercises that share a move but are not done the same way: what is different, by name.
  const MORE = {
    'front squat': { front: 1, b: { T: 163 } }, 'close grip bench press': { w: 1.5, fl: .25 }, 'chin up': { w: 1.7, palm: 'back' }, 'close grip lat pulldown': { closeGrip: 1, w: .9, grip: 'neutral' }, 'low to high cable fly': { rise: [-3.4, .4] },
    'single arm dumbbell row': { one: 'bench', bench: 1, grip: 'neutral', fl: .2, a: { T: 99, TH: 14, SH: -8, TH2: 2, SH2: -90 }, b: { T: 101, TH: 14, SH: -8, TH2: 2, SH2: -90 } }, 'single arm lat pulldown': { one: 'hips' }, 'cable lateral raise': { one: 'hips' }, deadlift: { b: { T: 111, TH: 67, SH: -12, UA: -2, FA: -2 } },
    'goblet squat': { goblet: 1, b: { T: 160 } }, 'bayesian cable curl': { one: 'hips' }, 't-bar row': { tbar: 1, grip: 'neutral', w: .45, fl: .35, st: 2.1, kn: 2.2, b: { UA: -88, FA: -4 } }, 'cable pull through': { grip: 'neutral', w: .4, st: 2, kn: 2.1, through: 1 },
    'tricep dip': { a: { T: 178 }, b: { T: 170, UA: -100, FA: 14 }, fl: .05, look: ['Triceps', -125, 6] }, 'assisted pull up': { assist: 1, a: { SH: -90, TH: 0 }, b: { SH: -90, TH: 0 } }, 'incline treadmill walk': { slope: 7 },
    'hack squat machine': { sled: 1, a: { T: 172 }, b: { T: 166 } }, 'pendulum squat': { sled: 1, a: { T: 172 }, b: { T: 166 } }, 'smith machine squat': { rail: 1 }, 'smith machine bench press': { rail: 1, straight: .9 },
  };
  const NONE = {}, extra = def => MORE[def.name] || NONE;

  // Where a rep is at time t (seconds): e 0..1 from the start pose to the end pose, how hard the muscles work, and which half it is.
  function rep(def, t) {
    const x = P[def.id] || {};
    if (x.gait) { const s = GAIT[x.gait].s, k = t / s % 1; return { e: k, k, n: Math.floor(t / s), effort: .75, half: 2, len: s }; }
    if (def.hold) { const k = t / 4 % 1; return { e: 0, k, n: Math.floor(t / 4), effort: .8 + .2 * Math.sin(k * 6.283), half: 3, len: 4 }; }
    if (x.circle || x.yaw) { const s = x.yaw ? 3.4 : 1.8, k = t / s % 1; return { e: (1 - Math.cos(k * 6.283)) / 2, k, n: Math.floor(t / s), effort: .8, half: k < .5 ? 0 : 1, len: s }; }
    const fast = def.id === 'kbSwing' || def.id === 'legSwing', seg = fast ? [.75, .05, .75, .05] : x.down ? [1.9, .3, 1.15, .45] : [1.15, .45, 1.95, .3], L = seg[0] + seg[1] + seg[2] + seg[3];
    let u = t % L; const n = Math.floor(t / L), k = u / L, go = q => ease(clamp(q));
    let e, up;
    if (u < seg[0]) { e = go(u / seg[0]); up = !x.down; } else if ((u -= seg[0]) < seg[1]) { e = 1; up = !x.down; } else if ((u -= seg[1]) < seg[2]) { e = 1 - go(u / seg[2]); up = !!x.down; } else { e = 0; up = !!x.down; }
    const mid = Math.sin(Math.PI * e);
    return { e, k, n, effort: up ? .72 + .28 * mid : .42 + .14 * mid, half: up ? 0 : 1, len: L };
  }

  // Two bones that must reach a point: where the elbow or knee goes. pole = the way it points.
  function reach(a, h, l1, l2, pole) {
    let d = sub(h, a), L = len(d); const M = (l1 + l2) * .9985; if (L > M) { h = add(a, d, M / L); d = sub(h, a); L = M; }
    const ax = nrm(d), x = (L * L + l1 * l1 - l2 * l2) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); let p = sub(pole, mul(ax, dot(pole, ax))); p = len(p) < 1e-3 ? nrm(cross(ax, [1, 0, 0])) : nrm(p);
    return { mid: add(add(a, ax, x), p, y), end: h, hinge: nrm(cross(p, ax)) };
  }

  // ── one pose: every bone's matrix, and the points the equipment hangs on ──
  function pose(def, r) {
    const q0 = extra(def), x = q0 === NONE ? P[def.id] || {} : { ...P[def.id], ...q0 }, fix = FIX[def.id] || {}, A = { ...def.a, ...fix.a, ...q0.a }, Z = { ...def.b, ...fix.b, ...q0.b }, e = r.e, kit = def.kit || {}, k = {};
    Object.keys(A).forEach(q => { const a = A[q], b = Z[q] ?? a; k[q] = typeof a === 'number' || Array.isArray(a) ? mix(a, b, e) : a; });
    const v = (q, d) => k[q] ?? d, front = !!def.view, lying = def.kit && def.kit.dumbbell && def.id === 'fly', bent = def.id === 'reverseFly' && kit.dumbbell, seatF = front && (x.seated || kit.pads || (def.id === 'reverseFly' && kit.handle));
    let T = v('T', 180), TH = v('TH', 0), SH = v('SH', 0), TH2 = v('TH2', TH), SH2 = v('SH2', SH), at = v('at', [100, 172]), anchor = k.anchor || 'foot';
    if (front) { T = 180 - (x.lean || 0) * (seatF || lying ? 0 : 1); if (lying) { T = 270; TH = TH2 = 58; SH = SH2 = -8; anchor = 'hip'; at = [112, 140]; } if (bent) { T = 104; TH = TH2 = 20; SH = SH2 = -14; } if (seatF) { anchor = 'hip'; at = [90, 134]; T = def.id === 'reverseFly' ? 176 : 184; TH = TH2 = 90; SH = SH2 = 0; } }
    if (x.T) T = mix(x.T[0], x.T[1], e);
    let g = null; if (x.gait) { g = GAIT[x.gait]; T = v('T', x.gait === 'run' ? 172 : 178); TH = cyc(g.th, e); SH = cyc(g.sh, e); TH2 = cyc(g.th, e + .5); SH2 = cyc(g.sh, e + .5); if (T < 175 && x.gait === 'walk') T = 171; }
    const open = x.seated ? mix(x.seated[0], x.seated[1], e) : 0, st = x.st ?? 1.35, knx = x.kn ?? st;
    // body
    const lean = 180 - T, curl = x.curl ? mix(A.T, Z.T, e) - A.T : 0, breathe = Math.sin(r.k * 6.283) * .8;
    const Rp = rotA([1, 0, 0], x.curl ? 180 - A.T : lean), Ra = x.curl ? rotA([1, 0, 0], 180 - A.T - curl * .5) : Rp, yaw = x.yaw ? (e * 2 - 1) * x.yaw : g ? Math.sin(e * 6.283 + .4) * (x.gait === 'run' ? 9 : 5) : 0;
    let Rc = x.curl ? rotA([1, 0, 0], lean + 8 * e) : mm(rotA([1, 0, 0], lean), rotA([1, 0, 0], breathe * .5)); if (yaw) Rc = mm(Rc, rotA([0, 1, 0], yaw));
    // legs, from the angles: near = its right side (R)
    const thD = (a, kx, s) => { const o = SD[s], d = dir(a), sd = (kx - Math.abs(o.hp[0])) / o.tl * o.x; let q = nrm([sd, d[1], d[2]]); if (open) q = nrm([Math.sin(open * R) * o.x, d[1], d[2] * Math.cos(open * R)]); return q; };
    const shD = (a, dx, s) => { const o = SD[s], d = dir(a); return nrm([dx / o.sl * o.x, d[1], d[2]]); };
    const leg = { R: { a: TH, b: SH, f: v('F') }, L: { a: TH2, b: SH2, f: v('F2') ?? (k.TH2 === undefined ? v('F') : undefined) } };
    ['L', 'R'].forEach(s => { const o = leg[s]; o.th = thD(o.a, knx, s); o.sh = shD(o.b, open ? 0 : st - knx, s); });
    // where the hips are
    const hipOff = s => mv(Rp, sub(SD[s].hp, hipC)), ground = y => (172 - y) * K; let hip;
    const flat = o => o.f === undefined || (o.f > 55 && o.f < 125);
    const footF = (o, s) => x.foot !== undefined ? x.foot : g ? cyc(g.ft, e + (s === 'L' ? .5 : 0)) : o.f !== undefined ? o.f : (anchor === 'foot' && s === 'R') || (anchor === 'foot2' && s === 'L') || (k.TH2 === undefined && anchor === 'foot') ? 90 : o.b + 90;
    if (x.shAt) { const S = [0, x.shAt[1], x.shAt[0]]; hip = add(S, mv(Rp, sub([0, SD.L.sh[1], SD.L.sh[2] - .9], hipC)), -1); }
    else if (g) { const low = s => { const o = leg[s], f = footF(o, s), a = add(mul(o.th, SD[s].tl), o.sh, SD[s].sl); return Math.min(a[1] - ANK * Math.max(.2, Math.sin(f * R)), a[1] - ANK * .4 + dir(f)[1] * 2.1); }; hip = [0, -Math.min(low('L'), low('R')) + (x.gait === 'run' ? g.bob * Math.abs(Math.sin(e * 6.283 + .9)) : 0), 0]; }
    else if (anchor === 'foot' || anchor === 'foot2') {
      const s = anchor === 'foot' ? 'R' : 'L', o = leg[s]; let an = [0, ANK + ground(at[1]), (at[0] - 100) * K];
      if (x.toe) { const f = footF(o, s), step = kit.step ? .8 : .8; an = add([0, step + .28, 1.2], rotF(f, [0, SD.L.to[1] - SD.L.an[1], SD.L.to[2] - SD.L.an[2]]), -1); an[0] = 0; }
      if (x.foot !== undefined) an[1] = .62;
      if (def.id === 'pushUp' || def.id === 'plank') an = [0, 1.55, -8];
      hip = add(add(an, o.sh, -SD[s].sl), o.th, -SD[s].tl); hip[0] = 0; const q = hipOff(s); hip = sub(hip, [0, q[1], q[2]]);
    } else if (anchor === 'hip') hip = [0, (178 - at[1]) * K, (at[0] - 100) * K];
    else {
      const h = def.id === 'captainsChair' ? [0, 10.9, .9] : def.id === 'dip' ? [0, 9.6, 0] : [0, (178 - at[1]) * K + (at[1] < 20 ? 3.2 : 0), (at[0] - 100) * K], pull = at[1] < 20, w = x.w ?? 2.2;
      const l1 = SD.L.ul, l2 = SD.L.fl + HAND, a = add(mul(dir(v('UA') + (k.rel ? T - 180 : 0)), l1), dir(v('FA') + (k.rel ? T - 180 : 0)), l2), side = Math.max(0, w - SD.L.sh[0]);
      const L2 = Math.hypot(a[1], a[2]), f = Math.sqrt(Math.max(.05, (Math.min(L2, (l1 + l2) * .995) ** 2 - side * side))) / L2; const S = add(h, a, -f); if (pull) S[2] -= .5 * (e);
      const So = mv(Rc, sub(add(SD.L.sh, [0, pull ? .55 : 0, 0]), chestP)), Co = mv(Ra, sub(chestP, spineP)), Ab = mv(Rp, sub(spineP, hipC)); hip = sub(sub(sub(S, So), Co), Ab); hip[0] = 0; k.fixH = h;
    }
    if (x.yaw || def.id === 'hollow') hip[1] = 1.25; if (def.id === 'deadBug') hip[1] = 1.2;
    // the whole pose stands on the floor
    const Hp = s => add(hip, hipOff(s));
    if (x.shAt) ['L', 'R'].forEach(s => { const o = leg[s], q = reach(Hp(s), [SD[s].x * st, ANK, x.feet], SD[s].tl, SD[s].sl, [SD[s].x * (knx - 1) * .5, .6, 1]); o.kn = q.mid; o.an = q.end; o.f = 90; });
    const feet = () => ['L', 'R'].forEach(s => { const o = leg[s]; if (o.kn) return; o.kn = add(Hp(s), o.th, SD[s].tl); o.an = add(o.kn, o.sh, SD[s].sl); });
    if (!k.fixH && anchor === 'hip' && !g && !x.shAt) { feet(); const low = Math.min(leg.L.an[1], leg.R.an[1]) - ANK, fl = Math.abs(footF(leg.R, 'R') - 90) < 25; const up = low < 0 || (fl && low < 1.6 && (def.id !== 'legCurl')) ? -low : 0; const need = k.shiftY ?? up; if (def.id === 'legExt' || def.id === 'legCurl') hip[1] = 5.6; else if (def.id === 'backExt') hip[1] = 8.4; else if (def.id === 'legPress') hip[1] = 3.4; else if (def.id === 'lyingCurl') hip[1] = 5; else if (!x.yaw && def.id !== 'hollow' && def.id !== 'deadBug') hip[1] += need; ['L', 'R'].forEach(s => { delete leg[s].kn; }); }
    if (x.foot2) { const o = leg.L, a0 = add(add(Hp('R'), leg.R.th, SD.R.tl), leg.R.sh, SD.R.sl), t = mix(x.foot2[0], x.foot2[1], e), lift = def.id === 'stepUp' ? Math.sin(Math.PI * e) * 1.4 : def.id === 'lunge' ? Math.sin(Math.PI * e) * .7 : 0; if (def.id === 'stepUp') t[1] = mix(t[1], a0[1], ease(clamp(e * 1.3))) + 0 * e; if (def.id === 'lunge') t[1] = mix(ANK, 1.95, e); const q = reach(Hp('L'), [SD.L.x * st, t[1] + lift, a0[2] + t[0]], SD.L.tl, SD.L.sl, [.12, -.2, 1]); o.kn = q.mid; o.an = q.end; o.f = t[2]; }
    feet();
    if (x.slope) { const g1 = Math.tan(x.slope * R), up = 8 * g1; hip = add(hip, [0, up - .15, 0]); ['L', 'R'].forEach(s => { const o = leg[s], q = reach(Hp(s), add(o.an, [0, up + (o.an[2] - .3) * g1, 0]), SD[s].tl, SD[s].sl, [0, .1, 1]); o.kn = q.mid; o.an = q.end; }); }
    // trunk
    const M = {}, put = (n, m, from, to) => { M[n] = { m, t: sub(to, mv(m, from)) }; }, on = (n, p) => add(mv(M[n].m, p), M[n].t);
    put('pelvis', Rp, hipC, hip); put('abdomen', Ra, spineP, on('pelvis', spineP)); put('chest', Rc, chestP, on('abdomen', chestP));
    const floorFace = T < 125 && T > 60 && !lying, headUp = x.curl ? 12 * e : def.id === 'pushUp' || def.id === 'plank' ? -clamp((125 - T) * .75, 0, 34) : floorFace ? -clamp(19.25 + (125 - T) * .35, 0, 42) : T > 225 ? (def.id === 'hollow' || def.id === 'deadBug' ? 18 : 4) : -lean * .35;
    const Rn = mm(Rc, rotA([1, 0, 0], headUp * .5)), Rh = mm(Rc, mm(rotA([0, 1, 0], -yaw * .4), rotA([1, 0, 0], headUp))); put('neck', Rn, neckP, on('chest', neckP)); put('head', Rh, headP, on('neck', headP));
    // legs
    const out = { hand: {}, el: {}, sh: {}, kn: {}, an: {}, toe: {}, hip, T, Rp, Rc, leg, k };
    ['L', 'R'].forEach(s => {
      const o = leg[s], c = SD[s], h = Hp(s), td = nrm(sub(o.kn, h)), sd = nrm(sub(o.an, o.kn)), f = footF(o, s) + (x.slope || 0), fw = nrm(add([c.x * (.12 + (knx - 1.35) * .25) + (open ? Math.sin(open * R) * c.x : 0), 0, 0], dir(Math.max(o.a, o.b) + 88)));
      const bent1 = cross(sd, td), pole = nrm(cross(td, bent1)), kw = .7 * clamp((len(bent1) - .05) / .35) * clamp(dot(pole, fw) / .3), kf = kw > 0 ? nrm(add(mul(pole, kw), fw, 1 - kw)) : fw;
      put('thigh' + s, aim(c.td, [0, 0, 1], td, kf), c.hp, h); put('shin' + s, aim(c.sd, [0, 0, 1], sd, cross(nrm(cross(td, kf)), sd)), c.kn, o.kn);
      const toeOut = flat(o) || x.toe ? (x.st ? 14 : 7) + (open ? open * .8 : 0) : 4, Rf = mm(rotA([0, 1, 0], c.x * toeOut), rotA([1, 0, 0], 90 - f)); put('foot' + s, Rf, c.an, o.an);
      const bendToe = x.toe ? clamp(90 - f, 0, 45) : x.foot2 && s === 'L' && def.id !== 'splitSquat' ? 90 - f : def.id === 'pushUp' || def.id === 'plank' ? 62 : 0; put('toe' + s, bendToe ? mm(Rf, rotA([1, 0, 0], -bendToe)) : Rf, c.to, on('foot' + s, c.to)); o.f1 = f;
      out.kn[s] = o.kn; out.an[s] = o.an; out.toe[s] = on('foot' + s, c.to);
    });
    if (def.id === 'pushUp' || def.id === 'plank') ['L', 'R'].forEach(s => { const c = SD[s], Rf = rotA([1, 0, 0], 62); put('foot' + s, Rf, c.an, leg[s].an); put('toe' + s, I3, c.to, on('foot' + s, c.to)); });
    // arms
    const chestTo = q => on('chest', q), ax = { grip: 1 };
    ['L', 'R'].forEach(s => {
      const c = SD[s], X = c.x, l1 = c.ul, l2 = c.fl + HAND, near = s === 'R'; let UA = near ? v('UA', 5) : v('UA2', v('UA', 5)), FA = near ? v('FA', 20) : v('FA2', v('FA', 20)); if (k.rel) { UA += T - 180; FA += T - 180; }
      if (g) { const sw = Math.sin(e * 6.283 + (near ? 1.2 : 4.34)) * -1; if (x.arms === 'down') { UA = 2 + sw * 3; FA = UA + 4; } else { UA = -8 + sw * g.arm; FA = UA + g.fa + sw * 12; } }
      let S0 = chestTo(c.sh), tgt, pole, palm, w = x.w ?? 2.25, fl = x.fl ?? .12;
      if (front) {
        const abd = v('abd', 5), bend = v('bend', 0), ad = v('adduct', 0) * 108, spin = q => { const a = [X * Math.sin(q * R), -Math.cos(q * R), 0]; const y = rotA([0, 1, 0], -X * ad); return mv(y, a); };
        const fwd = def.id === 'lateral' ? .3 : def.id === 'fly' ? .12 : def.id === 'arnold' ? mix(.75, .08, e) : def.id === 'uprightRow' ? .28 : .1; let u = spin(abd), f = spin(abd + bend); u = nrm(add(u, [0, 0, 1], fwd)); f = nrm(add(f, [0, 0, 1], def.id === 'uprightRow' ? .45 : fwd * .8));
        if (x.circle) { const q = r.k * 6.283; u = nrm([X, Math.sin(q) * .22, .1 + Math.cos(q) * .22]); f = u; }
        if (def.id === 'uprightRow') { u = nrm(mix([X * .1, -1, .22], [X * .95, .12, .38], e)); f = nrm(mix([-X * .22, -1, .2], [-X * .82, -.62, .3], e)); }
        if (def.id === 'arnold') { u = nrm(mix([X * .12, -.72, .62], [X * .28, 1, .1], e)); f = nrm(mix([-X * .05, 1, .28], [-X * .06, 1, 0], e)); if (e > .02 && e < .98) { const o = Math.sin(Math.PI * e) * .7; u = nrm(add(u, [X, 0, 0], o)); } }
        if (x.seated) { tgt = add(chestTo([X * 2.0, 3.0, 1.4]), [X * .7, -1.2, .7]); pole = [X * .4, -.3, -1]; }
        else { tgt = add(add(S0, mv(Rc, u), l1), mv(Rc, f), l2); pole = sub(add(S0, mv(Rc, u), l1), mul(add(S0, tgt), .5)); if (len(pole) < .25 || def.id === 'fly' || def.id === 'reverseFly') pole = add(pole, mv(Rc, def.id === 'reverseFly' ? [X, .3, .2] : def.id === 'fly' ? [X * 1.0, .1, -.55] : [X * .2, .1, -1]), .8); }
        const fd = nrm(sub(tgt, S0)); palm = def.id === 'lateral' || def.id === 'armCircles' ? mv(Rc, [0, -Math.sin(abd * R) - .02, 0]).map((q, i) => q + (i === 0 ? -X * Math.cos(abd * R) : 0)) : def.id === 'arnold' ? mix([0, 0, -1], [0, 0, 1], ease(e)).map((q, i) => i === 0 ? -X * Math.sin(Math.PI * e) : q) : x.palm === 'in' ? cross(mul([0, 1, 0], X), fd) : def.id === 'uprightRow' ? [0, 0, -1] : [-X, 0, 0];
        if (x.palm === 'in') { palm = mv(Rc, cross(mv(tr(Rc), fd), [0, X, 0])); if (def.id === 'reverseFly') palm = palm; }
      } else {
        const u = dir(UA), f = dir(FA); tgt = add(add(S0, u, l1 * (k.us ?? 1)), f, l2 * (k.fs ?? 1)); const mid = add(S0, u, l1); pole = sub(mid, mul(add(S0, tgt), .5)); if (len(pole) < .3) pole = add(pole, dir(FA - 90), .5);
        tgt[0] = X * w; if (x.fwd) tgt[2] += x.fwd * (def.id === 'ohp' ? 1 - e : 1); pole = add(nrm(pole), [X, 0, 0], fl);
        palm = x.grip === 'under' ? dir(FA + 90) : x.grip === 'neutral' ? [-X, 0, 0] : dir(FA - 90);
        const front1 = y => { const o = leg[s], a = Hp(s), q = y > o.kn[1] ? [o.kn, a] : [o.an, o.kn], t = clamp((y - q[0][1]) / Math.max(.1, q[1][1] - q[0][1])); return mix(q[0][2], q[1][2], t); };
        if ((kit.bar === 'hand' || kit.bar === 'line' || kit.cable) && (def.id === 'hinge' || def.id === 'curl') || def.id === 'row' && kit.bar === 'hand' && !x.tbar) { const need = front1(tgt[1]) + (def.id === 'curl' ? 1.0 : 1.5), near1 = clamp((Hp(s)[1] + 1.6 - tgt[1]) / 1.2); if (def.id === 'hinge' && !x.through) tgt[2] = need; else if (tgt[2] < need) tgt[2] = mix(tgt[2], need, near1); }
        if (x.through) { tgt[1] = Math.max(tgt[1], out.kn[s][1] + 1); tgt[2] = mix(Hp(s)[2] + 1.9, Hp(s)[2] + .1, ease(clamp(e * 1.25))); }
        if (def.id === 'ohp') { const ha = S0[1] + l1 * -Math.cos(30 * R) + l2 * -Math.cos(172 * R), hb = S0[1] + (l1 + l2) * .995; tgt[1] = mix(ha, hb, e); if (kit.dumbbell) { tgt[0] = X * mix(3.1, 2.4, e); tgt[2] = S0[2] + mix(.9, .25, e); pole = [X, -.9, .45]; } else { tgt[2] = S0[2] + mix(2.15, .3, ease(clamp((e - .4) / .6))); pole = [X * .5, -1, .35]; } palm = [0, 0, 1]; }
        if (def.id === 'bench') { tgt[2] = S0[2] + (x.straight || mix(1.5, .35, e)); pole = [X * (x.w === 1.5 ? .25 : .95), -1, .55]; }
        if (def.id === 'pulldown') { tgt[1] = S0[1] + mix((l1 + l2) * .96, .3, e); tgt[2] = S0[2] + mix(.9, x.closeGrip ? 2.6 : 2.3, ease(clamp(e * 1.6))); pole = x.closeGrip ? [X * .55, -.9, mix(.9, .1, e)] : [X * 1.2, -1, mix(.3, -.1, e)]; }
        if (x.handY !== undefined) tgt[1] = x.handY;
        if (k.fixH) { tgt = [X * w, k.fixH[1], k.fixH[2]]; if (def.id !== 'captainsChair' && def.id !== 'dip') { palm = [0, 0, x.palm === 'back' ? -1 : 1]; pole = x.palm === 'back' ? [X * .3, -1, .9] : [X * 1.1, -1, .15]; } if (def.id === 'dip') pole = [X * .25, 0, -1]; if (def.id === 'captainsChair') { tgt = add(S0, [X * .3, -l1, l2 * .92]); pole = [X * .1, -1, -.5]; } }
      }
      if (fix.plantHands) { tgt = [X * w, .35, -8 + fix.plantHands[0] + .55]; pole = [X * .8, .1, -1]; palm = [0, 0, -1]; ax.grip = 0; }
      if (def.id === 'plank') { tgt = [X * 1.5, .5, S0[2] + l2 * .95]; pole = [X * .3, -1, -.2]; palm = [-X, 0, 0]; }
      if (def.id === 'facePull') { tgt = add(S0, mix([-X * 1.4, 1.0, 5.9], [X * .1, 1.6, 1.9], e)); pole = mix([X, -.6, 0], [X, .25, -.25], e); palm = [-X, 0, 0]; }
      if (kit.bar === 'back' && !x.front) { const b = chestTo([0, SD.L.sh[1] + .72, SD.L.sh[2] - 1.55]); tgt = add(b, [X * 3.35, .05, -.1]); pole = add(mv(Rc, [X * .25, -1, -.55]), [0, 0, 0]); palm = mv(Rc, [0, -.15, 1]); out.bar = b; }
      if (x.front) { const b = chestTo([0, SD.L.sh[1] + .75, SD.L.sh[2] + 1.75]); tgt = add(b, [X * 2.35, .1, .25]); pole = [X * .35, -.1, 1]; palm = mv(Rc, [0, .8, -1]); out.bar = b; }
      if (x.goblet) { tgt = chestTo([X * .42, 6.3, 2.9]); pole = [X * .35, -1, .15]; palm = [-X, 0, 0]; }
      if (x.rise) tgt[1] += mix(x.rise[0], x.rise[1], e);
      const H = { chest: () => [add(chestTo([-X * 1.05, 5.6, 2.35]), [0, 0, 0]), mv(Rc, [X * .9, -1, .4]), mv(Rc, [0, 0, -1])], hips: () => [chestTo([X * 2.0, 2.7, .5]), mv(Rc, [X, 0, -.5]), [-X, 0, 0]], front: () => [[X * 1.7, S0[1] - 1.5, hip[2] + 4.7], [X * .4, -1, -.2], [0, -1, 0]], head: () => [on('head', [X * 1.35, 9.6, 1.35]), mv(Rc, [X * .35, -.6, 1]), mv(Rc, [-X, 0, 0])], knees: () => [add(out.kn[s], [0, 1.15, -.9]), [X * .5, -.2, -1], [0, -1, 0]],
        seat: () => [add(hip, [X * 2.25, .15, 1.1]), [X * .5, .1, -1], [-X, 0, 0]], bench: () => [[X * 1.1, leg.L.kn[1] - .3, S0[2] + .5], [X * .6, .1, -1], [0, 0, -1]],
        floor: () => [[X * 2.6, .5, x.shAt ? x.shAt[0] + 5.2 : 0], [X * .6, .2, -.2], [0, -1, 0]], hipbar: () => [add(hip, mv(Rp, [X * 2.7, -.15, 1.5]), 1).map((q, i) => i === 1 ? q + .32 : q), [X * .7, .2, -1], [0, -1, 0]], under: () => [add(S0, [X * -.3, -2.2, 2.6]), [X * .6, -1, 0], [0, 0, -1]], pallof: () => [chestTo([X * .32, 6.0 - .2 * e, mix(2.5, 7.4, e)]), [X, -.7, 0], [-X, 0, 0]], twist: () => [chestTo([X * .4, 4.6, 4.6]), [X, -.5, 0], [-X, 0, 0]] }[x.one && !near ? x.one : x.hands];
      if (H) [tgt, pole, palm] = H();
      if (def.id === 'kbSwing') { tgt[0] = X * .32; }
      // the shoulder blade follows the arm
      const loc = mv(tr(Rc), nrm(sub(tgt, S0))), up = Math.acos(clamp(-loc[1], -1, 1)) / R, shr = v('lift', 0) / 7 * 17 + (def.id === 'uprightRow' ? 9 * e : 0), cu = clamp((up - 45) * .24, 0, 27) + shr, cf = clamp(loc[2] * 13, -10, 14) * (1 - clamp((up - 110) / 60));
      put('cla' + s, mm(Rc, mm(rotA([0, 0, 1], X * cu), rotA([0, 1, 0], -X * cf))), c.cla, chestTo(c.cla)); const S = on('cla' + s, c.sh);
      if (front && shr) tgt = add(tgt, sub(S, S0));
      const q = reach(S, tgt, l1, l2, pole), ud = nrm(sub(q.mid, S)), fd = nrm(sub(q.end, q.mid));
      // a nearly straight arm hangs the way the shoulder is relaxed, instead of turning the whole upper arm round
      { const Rk = M['cla' + s].m, u0 = nrm(mv(Rk, c.ud)), ax0 = cross(u0, ud), sn = len(ax0), h0 = mv(Rk, c.hinge), hn = sn < 1e-4 ? h0 : mv(rotA(mul(ax0, 1 / sn), Math.atan2(sn, dot(u0, ud)) / R), h0);
        const fl2 = p => nrm(sub(p, mul(ud, dot(p, ud)))), a2 = fl2(hn), b2 = fl2(q.hinge), line = nrm(sub(q.end, S)), off = len(sub(sub(q.mid, S), mul(line, dot(sub(q.mid, S), line)))), turn = Math.atan2(dot(cross(a2, b2), ud), dot(a2, b2)) / R;
        q.hinge = mv(rotA(ud, -turn * ease(clamp(1.15 - off / 1.1))), b2); }
      put('ua' + s, aim(c.ud, c.hinge, ud, q.hinge), c.sh, S); const Rf = aim(c.fd, c.hinge, fd, q.hinge);
      const p0 = mv(Rf, c.palm), flatP = p => nrm(sub(p, mul(fd, dot(p, fd)))), a0 = flatP(p0), a1 = flatP(len(sub(palm, mul(fd, dot(palm, fd)))) < .05 ? p0 : palm); let tw = Math.atan2(dot(cross(a0, a1), fd), dot(a0, a1)) / R;
      put('fa' + s, mm(rotA(fd, tw * .2), Rf), c.el, q.mid); put('fb' + s, mm(rotA(fd, tw * .62), Rf), c.mid, add(q.mid, fd, len(sub(c.mid, c.el))));
      const flatHand = !ax.grip || def.id === 'plank' && 0, Rw = flatHand ? aim(c.hd, c.palm, [X * .12, -.05, 1], [0, -1, 0]) : aim(c.hd, c.palm, fd, a1), W = add(q.mid, fd, c.fl); put('hand' + s, Rw, c.wr, flatHand ? [W[0], .42, W[2]] : W);
      out.hand[s] = add(q.end, a1, .32); out.el[s] = q.mid; out.sh[s] = S; out.fd = fd; (out.palm = out.palm || {})[s] = a1; (out.fdir = out.fdir || {})[s] = fd;
    });
    out.grip = ['deadBug', 'hollow', 'armCircles', 'bridge', 'sidePlank', 'nordic', 'legSwing'].includes(def.id) ? 0 : def.id === 'squat' && !kit.bar && !kit.dumbbell || ['backExt', 'seatedCalf', 'abduction', 'adduction', 'lyingCurl', 'twist'].includes(def.id) ? .3 : ax.grip;
    // side plank: lay the standing figure on its side
    if (x.side) { const c = SD.R, G = rotA([0, 0, 1], -73), P0 = [0, 0, 0]; const lay = {}; Object.keys(M).forEach(n => { lay[n] = M[n]; }); Object.assign(out, sidePlank(M, G, r)); }
    out.M = M; return out;
  }
  function rotF(f, q) { return mv(rotA([1, 0, 0], 90 - f), q); }
  function sidePlank(M, G, r) {
    const out = { hand: {}, el: {}, sh: {}, kn: {}, an: {}, toe: {} }, put = (n, m, from, to) => { M[n] = { m, t: sub(to, mv(m, from)) }; }, lift = Math.sin(r.k * 6.283) * .06;
    const tilt = q => mm(rotA([0, 1, 0], -90), rotA([0, 0, 1], q)), hgt = (G, q) => mv(G, sub(q, hipC))[1], fo = [SD.L.hp[0], SD.L.an[1], 0]; let deg = -80; for (let q = 66; q < 90; q += .5) if (hgt(tilt(-q), SD.L.sh) - hgt(tilt(-q), fo) < SD.L.ul - .1) { deg = -q; break; }
    const Gx = tilt(deg), base = [0, SD.L.ul + .5 - hgt(Gx, SD.L.sh) + lift, 0], at = q => add(mv(Gx, sub(q, hipC)), base);          // faces the camera, right side down
    ['pelvis', 'abdomen', 'chest', 'neck', 'head'].forEach(n => put(n, Gx, hipC, base));
    ['L', 'R'].forEach(s => { const c = SD[s], X = c.x, down = s === 'L'; const kn = add(at(c.hp), mv(Gx, nrm([down ? .0 : .07, -1, .02])), c.tl), an = add(kn, mv(Gx, nrm([down ? 0 : .05, -1, 0])), c.sl); put('thigh' + s, aim(c.td, [0, 0, 1], nrm(sub(kn, at(c.hp))), mv(Gx, [0, 0, 1])), c.hp, at(c.hp)); put('shin' + s, aim(c.sd, [0, 0, 1], nrm(sub(an, kn)), mv(Gx, [0, 0, 1])), c.kn, kn); put('foot' + s, Gx, c.an, an); put('toe' + s, Gx, c.to, add(an, mv(Gx, sub(c.to, c.an))));
      put('cla' + s, Gx, c.cla, at(c.cla)); const S = at(c.sh), el = down ? [S[0], .5, S[2] + .15] : add(S, [0, 1, .1], c.ul), l2 = c.fl + HAND, tg = down ? [el[0] - l2, .5, el[2] + .3] : add(el, [0, 1, 0], l2), ud = nrm(sub(el, S)), fd = nrm(sub(tg, el)), h = down ? nrm(cross(ud, fd)) : mv(Gx, [0, 1, 0]);
      const E = add(S, ud, c.ul); put('ua' + s, aim(c.ud, c.hinge, ud, h), c.sh, S); const Rf = aim(c.fd, c.hinge, fd, h); put('fa' + s, Rf, c.el, E); put('fb' + s, Rf, c.mid, add(E, fd, len(sub(c.mid, c.el)))); put('hand' + s, aim(c.hd, c.palm, fd, down ? [0, 0, -1] : [-1, 0, 0]), c.wr, add(E, fd, c.fl)); out.hand[s] = add(E, fd, l2); out.el[s] = E; out.sh[s] = S; out.kn[s] = kn; out.an[s] = an; out.toe[s] = an; });
    return out;
  }

  // ── the equipment: a list of boxes and tubes for one pose ──
  const STEEL = [.27, .28, .30, .9], RUBBER = [.055, .057, .063, .25], PAD = [.10, .102, .112, .35], FRAME = [.17, .172, .185, .6], PLATE = [.075, .078, .086, .45];
  function gear(def, p) {
    const k = def.kit || {}, x = { ...P[def.id], ...extra(def) }, o = [], X1 = [1, 0, 0];
    const box = (c, h, m = I3, col = PAD, r = .12) => o.push({ c, h, m, col, r }), tube = (a, b, r, col = STEEL, bev) => { const d = sub(b, a), L = len(d); if (L < .01) return; const u = mul(d, 1 / L), n = Math.abs(u[1]) < .9 ? [0, 1, 0] : [0, 0, 1], f = frame(u, n); o.push({ tube: 1, c: mul(add(a, b), .5), h: [L / 2, r, r], m: f, col, r: bev || 0 }); };
    const H = p.hand, mid = mul(add(H.L, H.R), .5), D2 = a => add(a, [0, 0, 0]);
    const plate = (c, s, r = 2.05) => { tube(add(c, X1, s * -.02), add(c, X1, s * .42), r, PLATE); tube(add(c, X1, s * .40), add(c, X1, s * .47), r * .82, [.10, .102, .11, .4]); tube(add(c, X1, s * .40), add(c, X1, s * .52), .42, STEEL); tube(add(c, X1, s * .5), add(c, X1, s * .82), r * .80, PLATE); };
    const barbell = (c, r = 2.05) => { tube(add(c, X1, -8.6), add(c, X1, 8.6), .145); [-1, 1].forEach(s => { tube(add(c, X1, s * 5.9), add(c, X1, s * 8.65), .25); tube(add(c, X1, s * 5.85), add(c, X1, s * 6.0), .4); plate(add(c, X1, s * 6.02), s, r); }); };
    const dumb = s => { const a = nrm(cross(p.fdir[s], p.palm[s])), c = H[s]; tube(add(c, a, -.75), add(c, a, .75), .15); [-1, 1].forEach(q => { tube(add(c, a, q * .66), add(c, a, q * 1.42), .62, RUBBER); tube(add(c, a, q * 1.40), add(c, a, q * 1.46), .4, STEEL); }); };
    const slab = (a, b, back, off, t0, t1, w, th, col = PAD) => { const d = sub(b, a), L = len(d), u = mul(d, 1 / L), n = nrm(sub(back, mul(u, dot(back, u)))), c = add(add(a, d, (t0 + t1) / 2), n, off + th); box(c, [w, L * (t1 - t0) / 2, th], [X1, u, cross(X1, u)], col, .22); return c; };
    const post = (c, r = .22) => { if (c[1] > .4) { box([c[0], c[1] / 2, c[2]], [r, c[1] / 2, r], I3, FRAME, .06); box([c[0], .1, c[2]], [1.5, .1, .3], I3, FRAME, .06); } };
    const hipP = p.hip, Rp = p.Rp, up = mv(p.Rc, [0, 1, 0]), back = mv(p.Rc, [0, 0, -1]), shM = p.sh.L && mul(add(p.sh.L, p.sh.R), .5), knM = mul(add(p.kn.L, p.kn.R), .5), anM = mul(add(p.an.L, p.an.R), .5);
    const lie = p.T > 250 || p.T < 100;
    if (k.bench || (def.id === 'fly' && k.dumbbell) || (def.id === 'fly' && k.pads)) { const c = slab(hipP, shM, back, 1.02, -.18, lie ? 1.42 : 1.35, lie ? 1.45 : 1.5, .26); if (lie) { post([0, c[1] - .25, c[2] - 2.8]); post([0, c[1] - .25, c[2] + 2.4]); box([0, c[1] - .42, c[2]], [.3, .16, 3.2], I3, FRAME, .06); } else if (!k.seat || 1) { post([0, c[1] - 1.5, c[2] - .75]); } }
    if (def.id === 'legPress') { box([0, .25, 1], [2.2, .25, 9], I3, FRAME, .1); }
    if (k.seat || (def.view && (x.seated || k.pads || (def.id === 'reverseFly' && k.handle)))) { const y = hipP[1] - 1.12, z = hipP[2] + .9; if (def.id !== 'cableRow') { box([0, y - .28, z], [1.75, .28, 1.75], I3, PAD, .24); post([0, y - .55, z]); } else { box([0, y - .28, z - .3], [1.6, .28, 2.2], I3, PAD, .24); post([0, y - .55, z - .3]); const d = mv(p.M.footR.m, [0, -1, 0]), c = add(anM, d, ANK + .12); box(c, [2.4, .12, 1.5], p.M.footR.m, FRAME, .08); } }
    if (x.seated) { ['L', 'R'].forEach(s => { const X = SD[s].x, d = nrm(sub(p.kn[s], hipP)), n = nrm(cross([0, 1, 0], d)), c = add(p.kn[s], n, (def.id === 'abduction' ? 1 : -1) * X * 1.0); box(c, [.24, .85, .85], frame(n, [0, 1, 0]), PAD, .2); }); slab(hipP, shM, back, 1.02, -.05, 1.3, 1.5, .26); }
    if (def.id === 'reverseFly' && k.handle) { const c = slab(hipP, shM, mul(back, -1), 1.35, .2, .95, 1.1, .26); post([0, c[1], c[2] + .6]); }
    if (k.chestPad) { if (def.id === 'lyingCurl') { const c = slab(hipP, shM, mul(back, -1), 1.05, -.1, 1.2, 1.5, .26); post([0, c[1] - .3, c[2]]); } else { const c = slab(hipP, shM, mul(back, -1), 1.3, .3, 1.02, 1.3, .26); post([0, c[1] - .6, c[2] + .8]); } }
    if (k.thighPad) { const c = slab(hipP, knM, [0, -1, 0], .95, .08, .85, 1.6, .26); post([0, c[1] - .3, c[2]]); }
    if (k.armPad) { const sm = mul(add(p.sh.L, p.sh.R), .5), em = mul(add(p.el.L, p.el.R), .5), c = slab(sm, em, dir((p.k.UA || 40) - 90), (p.k.UA || 40) > 45 ? .78 : .62, .6, 1.3, 1.9, .24); post([0, c[1] - .4, c[2] + .2]); }
    if (k.forearmPad) { ['L', 'R'].forEach(s => { const c = mul(add(p.el[s], H[s]), .5); box(add(c, [0, -.72, -.1]), [.55, .22, 1.7], I3, PAD, .2); tube(add(H[s], [0, -.5, 0]), add(H[s], [0, .55, 0]), .17, STEEL); }); box([0, p.el.L[1] / 2, hipP[2] - 1.9], [.3, p.el.L[1] / 2 + 1, .3], I3, FRAME, .06); box([0, .12, hipP[2]], [2.4, .12, 2.6], I3, FRAME, .06); [-1, 1].forEach(q => box([q * 2.4, p.el.L[1] - .95, hipP[2] - .1], [.14, .14, 2], I3, FRAME, .05)); box([0, p.el.L[1] - .95, hipP[2] - 1.9], [2.5, .14, .14], I3, FRAME, .05); }
    const roll = (c, r = .62, w = 2.3) => { tube(add(c, X1, -w), add(c, X1, w), r, PAD, .15); tube(add(c, X1, -w - .15), add(c, X1, w + .15), .14); };
    if (k.pad === 'ankle-front' || k.pad === 'ankle-back') { const s = def.id === 'standingCurl' ? 'R' : 0, a = s ? p.an.R : anM, kn = s ? p.kn.R : knM, d = nrm(sub(a, kn)), f = nrm(cross(d, X1)), q = k.pad === 'ankle-front' ? 1 : -1; if (def.id === 'nordic') { roll(add(anM, [0, .95, .2])); box([0, .12, -5.4], [2, .12, 3.4], I3, PAD, .1); } else { const c = add(add(a, d, q > 0 ? -.95 : -.75), f, q * (q > 0 ? 1.05 : 1.2)); roll(s ? c : c, .55, s ? 1 : 2.2); const pv = add(kn, X1, s ? -1.6 : 2.7); tube(add(c, X1, s ? -1.1 : 2.4), pv, .16, FRAME); tube(add(pv, X1, -.12), add(pv, X1, .3), .55, FRAME); if (s) post([pv[0] - .3, pv[1], pv[2]]); } }
    if (k.pad === 'knee') { roll(add(knM, [0, 1.12, -.35]), .5, 2.4); }
    if (k.pad === 'hip') { const d = dir(-45), c = add(add(hipP, d, .5), [0, -.7, .7], 1.35); box(c, [1.5, .95, .3], frame(X1, d), PAD, .24); post([0, c[1] - .6, c[2] + .2]); roll(add(anM, nrm([0, .7, -.7]), .95), .4, 2); const f = add(anM, dir(-45), 1); box(add(f, [0, -.1, 0]), [2, .12, 1], rotA([1, 0, 0], 45), FRAME, .06); }
    if (k.platform) { const f = p.leg.R.f1, Rf = rotA([1, 0, 0], 90 - f), c = add(mul(add(p.an.L, p.an.R), .5), mv(Rf, [0, -ANK - .16, .6])); box(c, [3, .16, 2.3], Rf, FRAME, .1); const n = mv(Rf, [0, -1, 0]); [-1, 1].forEach(s => plateAt(add(add(c, n, .8), X1, s * 3.1), s)); tube(add(add(c, n, .8), X1, -4), add(add(c, n, .8), X1, 4), .2); [-1, 1].forEach(s => { const a = add([0, 1.2, hipP[2] - .3], X1, s * 2.3), b = add(a, nrm(sub(c, [0, hipP[1], hipP[2]])), 11); tube(a, b, .13); }); }
    function plateAt(c, s) { plate(c, s, 1.9); }
    if (k.box) { const f = x.foot2 && x.foot2[0]; if (def.id === 'splitSquat') { const z = p.an.R[2] - 5.4; box([0, 4.0, z - .5], [2.6, .28, 1.3], I3, PAD, .22); post([0, 3.8, z - .5]); } else if (def.id === 'stepUp') { const y = (p.an.R[1] - ANK) / 2; box([0, y, p.an.R[2] + .5], [2.7, y, 2.1], I3, FRAME, .1); } else if (def.id === 'hipThrust') { box([0, x.shAt[1] - 1.2, x.shAt[0] - .4], [3.4, .28, 1.35], I3, PAD, .24); post([0, x.shAt[1] - 1.4, x.shAt[0] - .4]); } }
    if (k.step) box([0, .4, 2.3], [2.6, .4, 1.4], I3, FRAME, .1); if (def.id === 'seatedCalf') box([0, .4, 2.3], [2.6, .4, 1.4], I3, FRAME, .1);
    if (k.pullbar) { const c = [0, H.L[1], H.L[2]]; tube([-5, c[1], c[2]], [5, c[1], c[2]], .16); [-5, 5].forEach(q => box([q, c[1] / 2, c[2]], [.22, c[1] / 2 + .3, .22], I3, FRAME, .06)); }
    if (k.bars) ['L', 'R'].forEach(s => { const c = H[s]; tube(add(c, [0, 0, -2.6]), add(c, [0, 0, 1.8]), .17); [-2.4, 1.6].forEach(q => box([c[0], c[1] / 2, c[2] + q], [.14, c[1] / 2, .14], I3, FRAME, .05)); });
    const n0 = o.length; if (k.treadmill) { box([0, -.32, .3], [3, .3, 8], I3, FRAME, .12); box([0, -.03, .3], [2.4, .04, 7.8], I3, RUBBER, .02); for (let i = 0; i < 9; i++) { const z = ((i * 1.75 - p.belt) % 15.75 + 15.75) % 15.75 - 7.4; box([0, .015, z], [2.35, .012, .05], I3, [.2, .2, .22, .2], .01); } [-1, 1].forEach(s => { box([s * 2.8, 5, 7], [.18, 5.2, .18], rotA([1, 0, 0], -6), FRAME, .06); box([s * 2.8, 9.1, 5.1], [.15, .15, 1.7], I3, FRAME, .1); }); box([0, 11, 7], [2.9, .75, .16], rotA([1, 0, 0], -28), PAD, .1); if (x.slope) { const Q = rotA([1, 0, 0], -x.slope), y0 = 8 * Math.tan(x.slope * R); o.slice(n0).forEach(q => { q.c = add(mv(Q, sub(q.c, [0, 0, .3])), [0, y0, .3]); q.m = mm(Q, q.m); }); box([0, .45, 7.2], [2.9, .45, .5], I3, FRAME, .1); } }
    if (x.hands === 'front') { const y = mid[1] - .5, z = mid[2]; tube([-2.6, y, z], [2.6, y, z], .17); [-2.6, 2.6].forEach(q => post([q, y, z], .16)); }
    if (x.hands === 'seat') ['L', 'R'].forEach(s => { const c = H[s]; tube(add(c, [0, -.9, 0]), add(c, [0, .75, 0]), .16); tube(add(c, [0, -.85, 0]), [0, c[1] - .85, c[2]], .14, FRAME); });
    if (x.bench) { const y = p.kn.L[1] - .62, z = (p.kn.L[2] + H.L[2]) / 2, L = Math.abs(H.L[2] - p.kn.L[2]) / 2 + 1.7; box([1.15, y - .28, z], [1.35, .28, L], I3, PAD, .24); post([1.15, y - .5, z - L + 1]); post([1.15, y - .5, z + L - 1]); }
    if (x.assist) { const y = knM[1] - .72, z = knM[2] - 1.1; box([0, y, z], [2, .26, 1.9], I3, PAD, .22); tube([-5, y - .3, H.L[2]], [5, y - .3, H.L[2]], .2, FRAME); tube([0, y - .3, z], [0, y - .3, H.L[2]], .2, FRAME); }
    if (x.tbar) { const a = [0, .45, -13], u = nrm(sub(mid, a)), e1 = add(mid, u, 4.6), n = nrm(cross(u, X1)); tube(a, e1, .16); box([0, .2, -13], [.8, .2, .8], I3, FRAME, .08); tube(add(mid, u, 2.1), add(mid, u, 2.5), .34); tube(add(mid, u, 2.5), add(mid, u, 3.05), 1.35, PLATE); tube(add(mid, u, 3.1), add(mid, u, 3.65), 1.35, PLATE); ['L', 'R'].forEach(s => { const g1 = nrm(cross(p.fdir[s], p.palm[s])); tube(add(H[s], g1, -.6), add(H[s], g1, .6), .15); }); tube(add(mid, n, -.1), add(add(mid, n, .1), X1, 0), .5, STEEL); }
    // in the hands
    if (k.bar === 'hand' && !x.tbar) barbell([0, mid[1], mid[2]], { hinge: 2.05, bench: 2.05, row: 1.75, curl: 1.0, skull: 1.05, ohp: 1.35 }[def.id] || 1.35);
    if (k.bar === 'back' && p.bar && !x.sled) barbell(p.bar);
    if (x.sled) { const c = slab(hipP, shM, back, 1.05, -.12, 1.2, 1.7, .28), u = mv(p.Rc, [0, 1, 0]); [-1, 1].forEach(s => { box(add(add(add(shM, X1, s * 1.25), u, .95), back, -.1), [.5, .28, .95], p.Rc, PAD, .2); tube(add(add(shM, X1, s * 3.35), u, .4), add(add(shM, X1, s * 1.7), back, .9), .14); const a = [s * 2.6, .3, -5.2], b = [s * 2.6, 15.5, -2.6]; tube(a, b, .2, FRAME); }); tube([-2.6, c[1], c[2] - .3], [2.6, c[1], c[2] - .3], .18); box([0, .12, -2], [3, .12, 4.4], I3, FRAME, .08); }
    if (x.rail) { if (def.railZ === undefined) { const q = pose(def, { e: .5, k: 0, effort: 1 }); def.railZ = (q.hand.L[2] + q.hand.R[2]) / 2 - .35; } [-1, 1].forEach(s => { box([s * 5.2, 8.5, def.railZ], [.2, 8.5, .2], I3, FRAME, .06); box([s * 5.2, .12, def.railZ], [.3, .12, 2.6], I3, FRAME, .06); }); tube([-5.2, 17, def.railZ], [5.2, 17, def.railZ], .18, FRAME); }
    if (k.bar === 'hip') { barbell(add(hipP, mv(Rp, [0, -.15, 1.5]))); tube(add(add(hipP, mv(Rp, [0, -.15, 1.5])), X1, -1.6), add(add(hipP, mv(Rp, [0, -.15, 1.5])), X1, 1.6), .38, PAD); }
    if (k.bar === 'line') { const w = (x.w ?? 2.2) + .7; tube(add(mid, X1, -w), add(mid, X1, w), .14); }
    if (k.dumbbell) { if (def.id === 'squat') { const c = add(mid, [0, -.2, .2]); tube(add(c, [0, -.9, 0]), add(c, [0, .9, 0]), .16); [-1, 1].forEach(q => tube(add(c, [0, q * .7, 0]), add(c, [0, q * 1.5, 0]), .8, RUBBER)); } else if (def.id === 'overheadExt') { const d = nrm(p.fdir.R), c = add(mid, d, .4); tube(add(c, d, -.9), add(c, d, .9), .16); [-1, 1].forEach(q => tube(add(c, d, q * .6), add(c, d, q * 1.4), .75, RUBBER)); } else (x.one ? ['R'] : ['L', 'R']).forEach(dumb); }
    if (k.kb) { const d = nrm(p.fdir.R), c = add(mid, d, 1.35); o.push({ c, h: [.95, .95, .95], m: I3, col: PLATE, r: .95 }); tube(add(mid, X1, -.6), add(mid, X1, .6), .15); [-1, 1].forEach(s => tube(add(mid, X1, s * .58), add(c, X1, s * .5), .15)); }
    if (k.wheel) { tube(add(mid, X1, -.3), add(mid, X1, .3), .9, RUBBER); tube(add(mid, X1, -1.5), add(mid, X1, 1.5), .15); }
    if (k.pads && !x.seated) ['L', 'R'].forEach(s => { const c = add(p.el[s], p.palm[s], def.id === 'fly' ? .75 : -.7); box(add(c, p.fdir[s], .9), [.24, .95, .55], frame(p.palm[s], p.fdir[s]), PAD, .2); });
    if (k.handle && !k.cable && !k.cables && !k.cableSide && def.id !== 'abMachine' && def.id !== 'uprightRow') ['L', 'R'].forEach(s => { const a = nrm(cross(p.fdir[s], p.palm[s])); tube(add(H[s], a, -.6), add(H[s], a, .6), .16); const e = add(H[s], a, .7 * (dot(a, X1) * SD[s].x > 0 ? 1 : -1)); if (def.id === 'reverseFly') tube(e, [0, H[s][1] + .1, hipP[2] + 4.4], .1, FRAME); else tube(e, [SD[s].x * 3.4, 8.4 + (H[s][1] - 8.4) * .25, hipP[2] - 2.3], .15, FRAME); });
    // cables
    const cable = (a, b) => { tube(a, b, .045, [.75, .77, .8, .5]); tube(add(a, X1, -.16), add(a, X1, .16), .42, STEEL); box([a[0] + (a[0] ? Math.sign(a[0]) * .0 : 0), Math.max(a[1], 9) / 2 + .6, a[2] + (a[2] > 0 ? .55 : -.55) * (Math.abs(a[2]) > .8 ? 1 : 0)], [.26, Math.max(a[1], 9) / 2 + .6, .26], I3, FRAME, .06); };
    if (def.id === 'uprightRow' && !k.dumbbell && k.bar !== 'hand') { tube(add(mid, X1, -3), add(mid, X1, 3), .14); cable([0, 1, mid[2] + 1.6], mid); }
    if (k.cable) { let a = [0, clamp((178 - k.cable[1]) * K * 1.12, .6, 20), (k.cable[0] - 100) * K * 1.25]; const to = k.cableTo === 'ankle' ? p.an.R : mid; if (def.id === 'pulldown') { const mid = x.one ? H.R : mul(add(H.L, H.R), .5); if (x.one) tube(add(mid, X1, -.6), add(mid, X1, .6), .15); a = [0, 20.5, mid[2]]; tube(a, mid, .045, [.75, .77, .8, .5]); tube(add(a, X1, -.16), add(a, X1, .16), .42, STEEL); box([0, 21, mid[2] + 2.4], [.26, .26, 3.1], I3, FRAME, .06); box([0, 10.5, mid[2] + 5.4], [.3, 10.7, .3], I3, FRAME, .06); roll([0, p.kn.R[1] + 1.15, p.kn.R[2] - 1.2], .42, 1.9); tube([0, p.kn.R[1] + 1.15, p.kn.R[2] - 1.2], [0, p.kn.R[1] + 1.15, mid[2] + 5.4], .16, FRAME); } if (def.id === 'cableRow') a = [0, 5.4, 11]; if (def.id === 'facePull') a = [0, 16.2, 10]; if (def.id === 'cableCrunch') a = [0, 15, to[2] + 1.6]; const end = def.id === 'bayesian' ? H.R : to; a[2] = clamp(a[2], hipP[2] - 8, hipP[2] + 11); if (def.id !== 'pulldown') cable(a, end); if (k.cableTo === 'ankle') tube(add(end, [0, -.25, 0]), add(end, [0, .25, 0]), .62, PAD); if (def.id === 'bayesian') tube(add(H.R, X1, -.5), add(H.R, X1, .5), .15); else if (x.w <= .8) ['L', 'R'].forEach(s => { tube(add(end, nrm(sub(a, end)), .9), add(H[s], p.fdir[s], .5), .12, [.45, .42, .38, .1]); }); }
    if (k.cables) ['L', 'R'].forEach(s => { const X = SD[s].x, y = k.cables > 100 || x.rise ? 1 : 17, a = [(k.cables > 100 ? -X * 6 : X * 9), y, def.id === 'fly' ? -1.6 : 2.4]; if (k.cables > 100 && s === 'L') return; cable(a, H[s]); const q = nrm(cross(p.fdir[s], p.palm[s])); tube(add(H[s], q, -.55), add(H[s], q, .55), .15); });
    if (k.cableSide) { cable([9, 11.6, mid[2] * 0 + 3], mid); tube(add(mid, [0, -.6, 0]), add(mid, [0, .6, 0]), .17); }
    return o;
  }
  const MUS = ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Chest', 'Back', 'Traps', 'Core', 'Shoulders', 'Biceps', 'Triceps', 'Inner thighs', 'Hip flexors', 'Forearms'];
  // ── the picture: one shared WebGL canvas draws every figure, then copies it to the page ──
  const bytes = (b, T) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new T(u.buffer); };
  const SKIN = `
    const int FB_L=${B.fbL}, FB_R=${B.fbR}, HD_L=${B.handL}, HD_R=${B.handR};
    layout(location=0) in vec3 aPos; layout(location=1) in vec4 aBi; layout(location=2) in vec4 aBw; layout(location=3) in vec3 aGrip; layout(location=4) in vec3 aNor;
    layout(location=5) in vec4 aM0; layout(location=6) in vec4 aM1; layout(location=7) in vec4 aM2; layout(location=8) in vec4 aM3;
    uniform vec4 uB[46]; uniform float uGrip; uniform vec4 uA0, uA1, uA2, uA3; uniform vec4 uS0, uS1, uS2, uS3;
    void skin(out vec3 p, out vec3 n, out float glow){
      // dual quaternions: a wrist that turns keeps its thickness (plain matrices pinch it like a sweet wrapper)
      ivec4 b = ivec4(aBi)*2; vec4 q0 = uB[b.x], w = aBw; w.y *= dot(q0,uB[b.y])<0.?-1.:1.; w.z *= dot(q0,uB[b.z])<0.?-1.:1.; w.w *= dot(q0,uB[b.w])<0.?-1.:1.;
      vec4 q = q0*w.x + uB[b.y]*w.y + uB[b.z]*w.z + uB[b.w]*w.w, d = uB[b.x+1]*w.x + uB[b.y+1]*w.y + uB[b.z+1]*w.z + uB[b.w+1]*w.w; float l = length(q); q /= l; d /= l;
      vec3 tr = 2.*(q.w*d.xyz - d.w*q.xyz + cross(q.xyz, d.xyz));
      glow = max(max(max(dot(max(aM0*uA0,0.),vec4(1)), dot(aM1*uA1,vec4(1))), dot(aM2*uA2,vec4(1))), dot(aM3.xy*uA3.xy,vec2(1)));
      float bulge = dot(aM0,uS0)+dot(aM1,uS1)+dot(aM2,uS2)+dot(aM3.xy,uS3.xy);
      float fb = dot(vec4(equal(b,ivec4(FB_L*2)))+vec4(equal(b,ivec4(FB_R*2))), aBw), hd = dot(vec4(equal(b,ivec4(HD_L*2)))+vec4(equal(b,ivec4(HD_R*2))), aBw);
      vec3 v = aPos + aGrip*uGrip + aNor*(bulge*.13 + .1*smoothstep(0.,.8,4.*fb*hd)); p = v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v) + tr; n = aNor + 2.*cross(q.xyz, cross(q.xyz, aNor) + q.w*aNor); }`;
  const NOISE = `float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  const LIGHT = `uniform vec3 uEye; uniform mat4 uSM; uniform highp sampler2DShadow uShadow; uniform vec3 uKey; uniform float uMir;
    float shade(vec3 p, vec3 n){ vec4 q=uSM*vec4(p+n*.09,1); vec3 c=q.xyz/q.w*.5+.5; if(c.z>1.||c.x<0.||c.x>1.||c.y<0.||c.y>1.) return 1.; float s=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.7/1024.; s+=texture(uShadow,vec3(c.xy+o,c.z-.0012)); } return s*.25; }
    vec3 lit(vec3 p, vec3 n, vec3 v, vec3 al, float gl, float ao, float metal){
      vec3 k=normalize(uKey-p); float nk=dot(n,k), sh=shade(p,n); float wrap=clamp((nk+.18)/1.18,0.,1.)*mix(.12,1.,sh);
      vec3 r1=normalize(vec3(-9.,9.,-11.)), r2=normalize(vec3(11.,5.,-9.)); float fr=pow(1.-clamp(dot(n,v),0.,1.),2.6);
      float a=max(dot(n,r1),0.), b=max(dot(n,r2),0.); vec3 h=normalize(k+v); float e=mix(14.,90.,gl), sp=pow(max(dot(n,h),0.),e)*(e+8.)/25.*sh*max(nk,0.);
      vec3 c=al*(vec3(2.35,2.2,2.05)*wrap + mix(vec3(.05,.05,.065),vec3(.20,.22,.27),n.y*.5+.5)*ao*1.5);
      c+=(vec3(.62,.76,1.)*a*(.55+2.2*fr)+vec3(1.,.72,.5)*b*(.35+1.5*fr))*mix(al*1.5+.05,vec3(.8),metal*.6)*mix(.45,1.,ao);
      c+=vec3(1.,.96,.9)*sp*mix(.10,.9,gl)*mix(vec3(1),al*1.6,metal); vec3 rf=reflect(-v,n); c+=al*metal*(smoothstep(.1,.9,rf.y)*.9+.12)*ao; return c; }`;
  const SRC = {
    body: [SKIN + `uniform mat4 uVP; out vec3 vP,vN,vR,vAx; out vec2 vAo; out float vG; out vec2 vC; out vec2 vU; layout(location=11) in vec2 aUv; layout(location=9) in vec2 aAo; layout(location=10) in vec3 aAx;
      void main(){ skin(vP,vN,vG); vR=aPos; vAo=aAo; vAx=aAx; vC=aM3.zw; vU=aUv; gl_Position=uVP*vec4(vP,1); }`,
      `in vec3 vP,vN,vR,vAx; in vec2 vAo; in float vG; in vec2 vC; in vec2 vU; out vec4 o; uniform float uTime, uFine; uniform sampler2D uHt;` + NOISE + LIGHT + `
      void main(){ if(uMir>.5&&vP.y<0.) discard; vec3 n=normalize(vN), v=normalize(uEye-vP), ax=normalize(vAx+1e-4);
        float on=clamp(vG,0.,1.), cloth=step(.02,vC.x)*smoothstep(.90,.93,vR.y)*(1.-smoothstep(2.77,2.80,vR.y-.10*vR.z)), hem=cloth*max(1.-smoothstep(.93,1.06,vR.y),smoothstep(2.50,2.54,vR.y-.10*vR.z)), hair=smoothstep(.35,.75,vC.y+ns(vR*9.)*.2-.1);
        vec3 q=vR-ax*dot(vR,ax)*.955; float f=ns(q*17.+ns(vR*1.7)*1.2), f2=ns(q*38.); float fib=(f*.65+f2*.35);
        float fine=uFine*(1.-cloth)*(1.-hair)*on; float ht=texture(uHt,vU).r; vec2 ux=dFdx(vU),uy=dFdy(vU); float kx=max(1.,.0022/(length(ux)+1e-7)),ky=max(1.,.0022/(length(uy)+1e-7)); vec2 hg=vec2((texture(uHt,vU+ux*kx).r-texture(uHt,vU-ux*kx).r)/(2.*kx),(texture(uHt,vU+uy*ky).r-texture(uHt,vU-uy*ky).r)/(2.*ky)); if(max(length(ux),length(uy))>.03) hg=vec2(0.); vec2 gN=vec2(dFdx(fib),dFdy(fib))*.07*fine+hg*.13*(1.-cloth*.85); vec3 dx=dFdx(vP),dy=dFdy(vP); vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(gN.x*r1+gN.y*r2); vec3 nb=normalize(abs(det)*n-g);
        float cav=smoothstep(.18,.62,vAo.y)*mix(1.,smoothstep(.0,.62,ht)*.75+.25,1.-cloth); float ao=vAo.x*mix(.5,1.08,cav);
        vec3 skin=mix(vec3(.052,.049,.050),vec3(.128,.121,.120),cav); skin*=.92+.16*ns(vR*3.); 
        vec3 mus=mix(vec3(.42,.045,.012),vec3(1.,.33,.055),smoothstep(.2,.85,fib)*.75+.25*cav);
        float k=smoothstep(.04,.42,on); vec3 al=mix(skin,mus,k); al=mix(al,vec3(.014,.0145,.017)*(1.+2.2*hem),cloth*(1.-.5*smoothstep(.3,.9,on))); al=mix(al,vec3(.028,.025,.024),hair);
        float gl=mix(.36,.52,k)*(1.-cloth*.8)*(1.-hair*.7); vec3 c=lit(vP,nb,v,al,gl,ao,0.);
        float em=on*on*(1.-cloth*.45); c+=vec3(1.,.24,.03)*em*(.27+.42*fib)*mix(.6,1.,cav);
        o=vec4(c,em*.75); if(uMir>.5){ o.rgb*=exp(-vP.y*.42)*.42; o.a*=.2*exp(-vP.y*.5);} }`],
    bodyS: [SKIN + `uniform mat4 uVP; void main(){ vec3 p,n; float g; skin(p,n,g); gl_Position=uVP*vec4(p,1); }`, `void main(){}`],
    kit: [`layout(location=0) in vec3 aN; layout(location=1) in vec3 aS; uniform mat4 uVP; uniform mat3 uM; uniform vec3 uC,uH; uniform float uR,uTube; out vec3 vP,vN,vL;
      void main(){ vec3 p; if(uTube>.5) p=aS*uH; else p=aS*(uH-uR)+aN*uR; vL=p; vP=uM*p+uC; vN=uM*aN; gl_Position=uVP*vec4(vP,1); }`,
      `in vec3 vP,vN,vL; out vec4 o; uniform vec4 uCol;` + LIGHT + `void main(){ if(uMir>.5&&vP.y<0.) discard; vec3 n=normalize(vN), v=normalize(uEye-vP); float m=step(.55,uCol.a); float ao=mix(.55,1.,smoothstep(0.,2.5,vP.y)); vec3 c=lit(vP,n,v,uCol.rgb,uCol.a,ao,m*uCol.a); o=vec4(c,0.); if(uMir>.5) o.rgb*=exp(-max(vP.y,0.)*.42)*.42; }`],
    kitS: [`layout(location=0) in vec3 aN; layout(location=1) in vec3 aS; uniform mat4 uVP; uniform mat3 uM; uniform vec3 uC,uH; uniform float uR,uTube; void main(){ vec3 p=uTube>.5?aS*uH:aS*(uH-uR)+aN*uR; gl_Position=uVP*vec4(uM*p+uC,1); }`, `void main(){}`],
    floor: [`layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform float uLow; out vec3 vP; void main(){ vP=vec3(aQ.x*60.,uLow,aQ.y*60.); gl_Position=uVP*vec4(vP,1); }`,
      `in vec3 vP; out vec4 o; uniform vec3 uMidP;` + NOISE + LIGHT + `void main(){ vec3 n=vec3(0,1,0), v=normalize(uEye-vP); float d=length(vP.xz-uMidP.xz), pool=exp(-d*d/95.), far=exp(-d*d/420.); float sh=shade(vP,n);
        vec3 c=vec3(.016,.016,.019)*far + vec3(.155,.146,.138)*pool*mix(.13,1.,sh); c*=.94+.12*ns(vP*3.)*ns(vP*13.); float fr=pow(1.-max(dot(n,v),0.),3.); o=vec4(c,clamp(.82-fr*.22,0.,1.)*(1.-smoothstep(9.,34.,d))); }`],
    back: [`layout(location=0) in vec2 aQ; out vec2 vQ; void main(){ vQ=aQ; gl_Position=vec4(aQ,.9999,1); }`,
      `in vec2 vQ; out vec4 o; uniform vec2 uHz; void main(){ vec2 p=vec2(vQ.x*uHz.y,vQ.y-uHz.x); float g=exp(-dot(p-vec2(0.,.55),p-vec2(0.,.55))*1.25); vec3 c=mix(vec3(.007,.0072,.009),vec3(.040,.042,.052),g); c=mix(c,vec3(.0035,.0035,.004),smoothstep(.15,-.5,p.y)); o=vec4(c,0); }`],
    down: [`layout(location=0) in vec2 aQ; out vec2 u; void main(){ u=aQ*.5+.5; gl_Position=vec4(aQ,0,1); }`, `in vec2 u; out vec4 o; uniform sampler2D uT; void main(){ vec4 c=texture(uT,u); o=vec4(c.rgb*c.a+max(c.rgb-.85,0.)*.35,1); }`],
    blur: [`layout(location=0) in vec2 aQ; out vec2 u; void main(){ u=aQ*.5+.5; gl_Position=vec4(aQ,0,1); }`, `in vec2 u; out vec4 o; uniform sampler2D uT; uniform vec2 uD; void main(){ vec3 c=texture(uT,u).rgb*.227; c+=(texture(uT,u+uD*1.385).rgb+texture(uT,u-uD*1.385).rgb)*.316; c+=(texture(uT,u+uD*3.23).rgb+texture(uT,u-uD*3.23).rgb)*.0703; o=vec4(c,1); }`],
    post: [`layout(location=0) in vec2 aQ; out vec2 u; void main(){ u=aQ*.5+.5; gl_Position=vec4(aQ,0,1); }`,
      `in vec2 u; out vec4 o; uniform sampler2D uT,uL; uniform float uTime,uVig; void main(){ vec3 c=texture(uT,u).rgb+texture(uL,u).rgb*.75; c=c*(1.+c*.16)/(1.+c*.62); c=pow(c*1.18,vec3(.4545)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.08); c=c*c*(3.-2.*c)*.45+c*.55; vec2 q=u-.5; c*=1.-dot(q,q)*uVig; float g=fract(sin(dot(u*vec2(913.7,517.3)+fract(uTime),vec2(12.9898,78.233)))*43758.5453); c+=(g-.5)*.018; o=vec4(c,1); }`],
  };
  let G = null, failed = false;
  function start() {
    if (G || failed) return G;
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 16; const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true }); if (!gl) throw 0;
      const prog = {}; Object.keys(SRC).forEach(k => { const p = gl.createProgram(); SRC[k].forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(k + ' ' + gl.getShaderInfoLog(s)); gl.attachShader(p, s); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ' ' + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } prog[k] = { p, u }; });
      const buf = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, att = (i, n, type, norm, stride = 0, off = 0) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, off); };
      // body
      const n = D.n, qp = bytes(D.pos, Int16Array), pos = new Float32Array(n * 3), tri = bytes(D.tri, Uint16Array), gr = bytes(D.grip, Int8Array), grip = new Float32Array(n * 3), mus = bytes(D.mus, Uint8Array); for (let i = 0; i < n * 3; i++) { pos[i] = qp[i] * D.sc; grip[i] = gr[i] * D.ds; }
      const nor = new Float32Array(n * 3), same = new Map(), rep0 = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = qp[i * 3] + ',' + qp[i * 3 + 1] + ',' + qp[i * 3 + 2]; if (!same.has(k)) same.set(k, i); rep0[i] = same.get(k); }
      const at = i => [pos[i * 3] + grip[i * 3], pos[i * 3 + 1] + grip[i * 3 + 1], pos[i * 3 + 2] + grip[i * 3 + 2]]; for (let i = 0; i < tri.length; i += 3) { const a = at(tri[i]), c = cross(sub(at(tri[i + 1]), a), sub(at(tri[i + 2]), a)); for (let q = 0; q < 3; q++) { const r = rep0[tri[i + q]] * 3; nor[r] += c[0]; nor[r + 1] += c[1]; nor[r + 2] += c[2]; } }
      for (let i = 0; i < n; i++) { const r = rep0[i] * 3, v = nrm([nor[r], nor[r + 1], nor[r + 2]]); if (r === i * 3) nor.set(v, r); else nor.set([nor[r], nor[r + 1], nor[r + 2]], i * 3); }
      // which way the fibres of each muscle run
      const axm = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const X = pos[i * 3] >= 0 ? 1 : -1, S = X > 0 ? SD.L : SD.R, y = pos[i * 3 + 1], ax = Math.abs(pos[i * 3]); const L = [S.td, S.td, [X * .72, -.6, 0], S.sd, nrm([X, .35 + (y - 6.4) * .55, 0]), nrm([X * .72, .75, 0]), nrm([X * .8, y > 7 ? .55 : -.8, 0]), ax > 1 ? nrm([-X * .6, -.7, .2]) : [0, 1, 0], nrm(add(S.ud, [0, 0, pos[i * 3 + 2] * .25])), S.ud, S.ud, S.td, S.td, S.fd]; let b = 0, bi = 13; for (let m = 0; m < 14; m++) if (mus[i * 16 + m] > b) { b = mus[i * 16 + m]; bi = m; } axm.set(L[bi], i * 3); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const A = gl.ARRAY_BUFFER, UB = gl.UNSIGNED_BYTE, FL = gl.FLOAT;
      buf(A, pos); att(0, 3, FL); buf(A, bytes(D.bi, Uint8Array)); att(1, 4, UB, false); buf(A, bytes(D.bw, Uint8Array)); att(2, 4, UB, true); buf(A, grip); att(3, 3, FL); buf(A, nor); att(4, 3, FL); buf(A, mus); [0, 1, 2, 3].forEach(i => att(5 + i, 4, UB, true, 16, i * 4)); buf(A, bytes(D.ao, Uint8Array)); att(9, 2, UB, true); buf(A, axm); att(10, 3, FL); buf(A, bytes(D.uv, Uint16Array)); att(11, 2, gl.UNSIGNED_SHORT, true); buf(gl.ELEMENT_ARRAY_BUFFER, tri);
      // a rounded box: a ball whose eight corners are pulled apart; and a tube with a small bevel
      const mk = (vs, ix) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); buf(A, new Float32Array(vs)); att(0, 3, FL, false, 24, 0); att(1, 3, FL, false, 24, 12); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix)); return { a, n: ix.length }; };
      const bv = [], bi = [], la = [[-90, -1], [-60, -1], [-30, -1], [0, -1], [0, 1], [30, 1], [60, 1], [90, 1]], lo = []; [[0, 1, 1], [90, -1, 1], [180, -1, -1], [270, 1, -1]].forEach(([b, sx, sz]) => [0, 30, 60, 90].forEach(q => lo.push([b + q, sx, sz]))); la.forEach(([t, sy]) => lo.forEach(([f, sx, sz]) => bv.push(Math.cos(t * R) * Math.cos(f * R), Math.sin(t * R), Math.cos(t * R) * Math.sin(f * R), sx, sy, sz)));
      const w = lo.length; for (let i = 0; i < la.length - 1; i++) for (let q = 0; q < w; q++) { const a = i * w + q, b = i * w + (q + 1) % w; bi.push(a, a + w, b, b, a + w, b + w); }
      [0, la.length - 1].forEach((r, z) => { const o = r * w; [0, 4, 8].forEach(q => { const t = [o, o + q + (q ? 0 : 0), o + q + 4]; if (q) bi.push(...(z ? [t[0], t[2], t[1]] : t)); }); });
      const tv = [], ti = [], M = 36; for (let i = 0; i <= M; i++) { const c = Math.cos(i / M * 6.28319), s = Math.sin(i / M * 6.28319); tv.push(0, c, s, -1, c, s, 0, c, s, 1, c, s, -1, 0, 0, -1, c, s, 1, 0, 0, 1, c, s); } const c0 = tv.length / 6; tv.push(-1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0); for (let i = 0; i < M; i++) { const a = i * 4, b = a + 4; ti.push(a, a + 1, b, b, a + 1, b + 1, c0, a + 2, b + 2, c0 + 1, b + 3, a + 3); }
      const boxM = mk(bv, bi), tubeM = mk(tv, ti), quad = gl.createVertexArray(); gl.bindVertexArray(quad); buf(A, new Float32Array([-1, -1, 3, -1, -1, 3])); att(0, 2, FL); const plane = gl.createVertexArray(); gl.bindVertexArray(plane); buf(A, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); att(0, 2, FL); gl.bindVertexArray(null);
      const tex = (w, h, i, f, t, lin) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, null); [[gl.TEXTURE_MIN_FILTER, lin], [gl.TEXTURE_MAG_FILTER, lin], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return x; };
      const st = tex(1024, 1024, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); const sf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      const ht = tex(1, 1, gl.R8, gl.RED, UB, gl.LINEAR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RED, UB, new Uint8Array([110])); const im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ht); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, UB, im); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); live.forEach(q => q.paint()); if (g) g.ready = true; }; im.src = D.tex;
      const g = { gl, cv, ht, prog, vao, nt: tri.length, boxM, tubeM, quad, plane, st, sf, tex, sizes: {} };
      cv.addEventListener('webglcontextlost', ev => { ev.preventDefault(); G = null; }); G = g; return g;
    } catch (err) { failed = true; if (window.console) console.warn('3D figure off:', err && err.message || err); return null; }
  }
  function target(g, w, h) {
    const key = w + 'x' + h; if (g.sizes[key]) return g.sizes[key]; const { gl } = g; Object.keys(g.sizes).slice(0, -2).forEach(k => { const t = g.sizes[k]; [t.color, t.bl[0], t.bl[1]].forEach(x => gl.deleteTexture(x)); [t.rc, t.rd].forEach(x => gl.deleteRenderbuffer(x)); [t.ms, t.rf, ...t.bf].forEach(x => gl.deleteFramebuffer(x)); delete g.sizes[k]; });
    const smp = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, f, w, h); return r; }, t = { w, h, rc: rb(gl.RGBA8), rd: rb(gl.DEPTH_COMPONENT24) };
    t.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, t.rc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rd);
    const fb = x => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return f; }; t.color = g.tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); t.rf = fb(t.color); t.bw = Math.max(8, w >> 2); t.bh = Math.max(8, h >> 2); t.bl = [0, 1].map(() => g.tex(t.bw, t.bh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR)); t.bf = t.bl.map(fb); g.sizes[key] = t; return t;
  }
  const levels = def => { const a = new Float32Array(16); if (def.levels) { MUS.forEach((m, i) => { a[i] = def.levels[m] || 0; }); return a; } MUS.forEach((m, i) => { a[i] = def.muscles.includes(m) ? 1 : (def.also || []).includes(m) ? .22 : 0; }); if (def.muscles.includes('Hip flexors') || (def.also || []).includes('Hip flexors')) a[12] = .34; return a; };
  function draw(g, def, p, r, cam, w, h, small, time) {
    const { gl, prog } = g, t = target(g, w, h); if (g.cv.width < w || g.cv.height < h) { g.cv.width = Math.max(g.cv.width, w); g.cv.height = Math.max(g.cv.height, h); }
    const f = 1 / Math.tan(cam.fov * R / 2), asp = w / h, nr = 2, fr = 140, proj = [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, 2 * fr * nr / (nr - fr), 0], VP = mul4(proj, look(cam.eye, cam.at)), low = -.0;
    const bones = new Float32Array(23 * 8); D.bones.forEach((b, i) => bones.set(dual(p.M[b].m, p.M[b].t), i * 8)); const lv = levels(def), act = lv.map(q => q * r.effort), short = P[def.id] && P[def.id].down ? 1 - r.e : r.e, bul = lv.map(q => q * (.25 + .75 * short)), items = gear(def, p);
    const key = add(cam.mid, [cam.eye[0] > 0 ? 9 : -9, 19, 13]), sr = cam.rad + 3, lv4 = look(key, cam.mid), ld = len(sub(key, cam.mid)), SM = mul4([1 / sr, 0, 0, 0, 0, 1 / sr, 0, 0, 0, 0, -2 / (sr * 2.6), 0, 0, 0, -(2 * ld) / (sr * 2.6), 1], lv4);
    const body = (pr, vp, extra) => { gl.useProgram(pr.p); const u = pr.u; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4fv(u.uB, bones); gl.uniform1f(u.uGrip, Math.max(.12, p.grip ?? 1)); ['uA', 'uS'].forEach((q, z) => [0, 1, 2, 3].forEach(i => u[q + i] && gl.uniform4fv(u[q + i], (z ? bul : act).slice(i * 4, i * 4 + 4)))); if (extra) extra(u); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.nt, gl.UNSIGNED_SHORT, 0); };
    const kit = (pr, vp, extra) => { gl.useProgram(pr.p); const u = pr.u; gl.uniformMatrix4fv(u.uVP, false, vp); if (extra) extra(u); items.forEach(q => { const m = q.tube ? g.tubeM : g.boxM; gl.uniformMatrix3fv(u.uM, false, [...q.m[0], ...q.m[1], ...q.m[2]]); gl.uniform3fv(u.uC, q.c); gl.uniform3fv(u.uH, q.h); gl.uniform1f(u.uR, q.tube ? 0 : Math.min(q.r, ...q.h)); gl.uniform1f(u.uTube, q.tube ? 1 : 0); if (u.uCol) gl.uniform4fv(u.uCol, q.col); gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }); };
    const lights = (eye, mir) => u => { gl.uniform3fv(u.uEye, eye); gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniform3fv(u.uKey, key); gl.uniform1i(u.uShadow, 0); gl.uniform1f(u.uMir, mir); if (u.uFine) gl.uniform1f(u.uFine, small ? .4 : 1); if (u.uHt) { gl.uniform1i(u.uHt, 2); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, g.ht); gl.activeTexture(gl.TEXTURE0); } };
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.sf); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); body(prog.bodyS, SM); kit(prog.kitS, SM);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.ms); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, g.st);
    gl.depthMask(false); gl.useProgram(prog.back.p); const hz = mul4(VP, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, cam.at[0] - (cam.eye[0] - cam.at[0]) * 2, 0, cam.at[2] - (cam.eye[2] - cam.at[2]) * 2, 1]); gl.uniform2f(prog.back.u.uHz, hz[13] / hz[15], asp); gl.bindVertexArray(g.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    if (!small) { const mir = mul4(VP, [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), e2 = [cam.eye[0], -cam.eye[1], cam.eye[2]]; body(prog.body, mir, lights(e2, 1)); kit(prog.kit, mir, lights(e2, 1)); gl.clear(gl.DEPTH_BUFFER_BIT); }
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(prog.floor.p); gl.uniformMatrix4fv(prog.floor.u.uVP, false, VP); gl.uniform1f(prog.floor.u.uLow, low); gl.uniform3fv(prog.floor.u.uMidP, cam.mid); lights(cam.eye, 0)(prog.floor.u); gl.bindVertexArray(g.plane); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
    body(prog.body, VP, lights(cam.eye, 0)); kit(prog.kit, VP, lights(cam.eye, 0));
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.rf); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(g.quad);
    const pass = (pr, fbo, x, y, tx, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, x, y); gl.useProgram(pr.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(pr.u.uT, 0); if (set) set(pr.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(prog.down, t.bf[0], t.bw, t.bh, t.color); for (let i = 1; i <= 2; i++) { pass(prog.blur, t.bf[1], t.bw, t.bh, t.bl[0], u => gl.uniform2f(u.uD, i * 1.3 / t.bw, 0)); pass(prog.blur, t.bf[0], t.bw, t.bh, t.bl[1], u => gl.uniform2f(u.uD, 0, i * 1.3 / t.bh)); }
    pass(prog.post, null, w, h, t.color, u => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.bl[0]); gl.uniform1i(u.uL, 1); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uVig, small ? .25 : .62); gl.activeTexture(gl.TEXTURE0); });
  }

  // ── the camera ──
  const partOf = (m, p, near) => { const L = near || 'R', c = q => add(mv(p.M.chest.m, q), p.M.chest.t), pl = q => add(mv(p.M.pelvis.m, q), p.M.pelvis.t), h = (a, b, t) => mix(a, b, t), hp = mul(add(add(p.M.thighR.t, mv(p.M.thighR.m, SD.R.hp)), add(p.M.thighL.t, mv(p.M.thighL.m, SD.L.hp))), .5), kn = mul(add(p.kn.L, p.kn.R), .5), an = mul(add(p.an.L, p.an.R), .5), sh = mul(add(p.sh.L, p.sh.R), .5);
    if (near) { const t = p.M['thigh' + near], a = add(mv(t.m, SD[near].hp), t.t), one = { Quads: [a, p.kn[near], .5], Hamstrings: [a, p.kn[near], .5], 'Inner thighs': [a, p.kn[near], .35], Calves: [p.kn[near], p.an[near], .32], Shoulders: [p.sh[near], p.el[near], .18] }[m]; if (one) return h(...one); }
    return ({ Quads: () => h(hp, kn, .5), Hamstrings: () => h(hp, kn, .5), Glutes: () => pl([0, 1.6, -.8]), Calves: () => h(kn, an, .4), Chest: () => c([0, 6.4, 1.3]), Back: () => c([0, 6, -1]), Traps: () => c([0, 7.4, -.8]), Core: () => c([0, 4, 1]), Shoulders: () => sh, Biceps: () => h(p.sh[L], p.el[L], .6), Triceps: () => h(p.sh[L], p.el[L], .6), 'Inner thighs': () => h(hp, kn, .4) }[m] || (() => c([0, 5, 0])))(); };
  function bounds(def) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], take = (q, r) => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i] - r); hi[i] = Math.max(hi[i], q[i] + r); } };
    [0, .33, .66, 1].forEach(e => { const p = pose(def, { e, k: e, effort: 1 }); ['L', 'R'].forEach(s => [p.hand[s], p.el[s], p.kn[s], p.an[s], p.toe[s], p.sh[s]].forEach(q => take(q, .8))); const hd = p.M.head; take(add(mv(hd.m, [0, 10.2, .5]), hd.t), 1); if (['hand', 'back', 'hip'].includes((def.kit || {}).bar)) ['L', 'R'].forEach(s => take(p.hand[s], 1.7)); take(p.hip || [0, 4, 0], 1.6); });
    lo[1] = Math.min(lo[1], 0); return { mid: mul(add(lo, hi), .5), half: mul(sub(hi, lo), .5), lo, hi };
  }
  // which way a muscle faces, so its name shows only when you can see it
  const faces = (m, p, s) => ({ Quads: () => p.M['thigh' + s].m[2], Hamstrings: () => mul(p.M['thigh' + s].m[2], -1), Glutes: () => mul(p.M.pelvis.m[2], -1), Calves: () => mul(p.M['shin' + s].m[2], -1), Chest: () => p.M.chest.m[2], Back: () => mul(p.M.chest.m[2], -1), Traps: () => mul(p.M.chest.m[2], -1), Core: () => p.M.abdomen.m[2] }[m] || (() => null))();
  const track = p => [p.hand.R, p.an.R, p.sh.R, p.kn.R];
  function pathOf(def) {           // the line that the weight, or the part that moves most, draws in the air
    if (def.hold || (P[def.id] || {}).gait || (P[def.id] || {}).circle) return null; const S = []; for (let i = 0; i <= 14; i++) S.push(track(pose(def, { e: i / 14, k: .25, effort: 1 })));
    let best = 0, bi = -1; for (let q = 0; q < 4; q++) { let L = 0; for (let i = 1; i <= 14; i++) L += len(sub(S[i][q], S[i - 1][q])); if (q === 0 && L > 1.5) L *= 1.6; if (L > best) { best = L; bi = q; } } return best > .9 ? { i: bi, pts: S.map(s => s[bi]) } : null;
  }
  function overlay(c, def, path, p, r, cam, w, h, dpr, mem) {
    const f = 1 / Math.tan(cam.fov * R / 2), V = look(cam.eye, cam.at), pr = q => { const x = V[0] * q[0] + V[4] * q[1] + V[8] * q[2] + V[12], y = V[1] * q[0] + V[5] * q[1] + V[9] * q[2] + V[13], z = V[2] * q[0] + V[6] * q[1] + V[10] * q[2] + V[14]; return [w / 2 + x * f / -z * h / 2, h / 2 - y * f / -z * h / 2]; };
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    if (path) { const a = path.pts.map(pr); c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = 1.6 * dpr; c.setLineDash([.1, 5 * dpr]); c.beginPath(); a.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); c.setLineDash([]); [a[0], a[14]].forEach(q => { c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(q[0], q[1], 2.4 * dpr, 0, 7); c.fill(); }); const d = pr(track(p)[path.i]); c.fillStyle = r.half === 0 ? '#FF9A3D' : '#fff'; c.beginPath(); c.arc(d[0], d[1], 4.2 * dpr, 0, 7); c.fill(); c.strokeStyle = 'rgba(11,11,13,.6)'; c.lineWidth = 1.5 * dpr; c.stroke(); }
    const side = o => len(sub(cam.eye, o.L)) < len(sub(cam.eye, o.R)) - .4 ? 'L' : 'R', sl = side(p.kn), sa = side(p.sh); let prev = { l: -1e9, r: -1e9 }; const fs = 12.5 * dpr; c.font = `600 ${fs}px "Familjen Grotesk", system-ui, sans-serif`; c.textBaseline = 'middle';
    def.muscles.filter(m => MUS.includes(m)).slice(0, 3).map(m => { const nr = m === 'Shoulders' || m === 'Biceps' || m === 'Triceps' ? sa : sl, n = faces(m, p, nr), to = nrm(sub(cam.eye, partOf(m, p, nr))), see = n ? clamp(dot(n, to) * 4 - .3) : 1; let q = partOf(m, p, nr); if (n) q = add(q, n, .9); return { m, see, q: pr(q) }; }).sort((a, b) => a.q[1] - b.q[1]).forEach(({ m, see, q }) => {
      const tw = c.measureText(m).width, key = m; mem[key] = mem[key] === undefined ? see : mem[key] + (see - mem[key]) * .12; if (mem[key] < .04 || q[0] < 0 || q[0] > w || q[1] < 0 || q[1] > h) return;
      if (def.id === 'sidePlank') mem.side = 'l'; else if (mem.side === undefined || Math.abs(q[0] - w / 2) > w * .12) mem.side = q[0] > w / 2 ? 'r' : 'l'; const s = mem.side, pad = 14 * dpr, x = s === 'r' ? w - pad - tw : pad; let y = clamp(q[1] - 26 * dpr, 54 * dpr, h - 96 * dpr); y = Math.max(y, prev[s] + 24 * dpr); prev[s] = y;
      const ex = s === 'r' ? x - 7 * dpr : x + tw + 7 * dpr; c.globalAlpha = mem[key]; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1 * dpr; c.beginPath(); c.moveTo(ex, y); c.lineTo(ex + (q[0] - ex) * .35, y); c.lineTo(q[0], q[1]); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(q[0], q[1], 2.6 * dpr, 0, 7); c.fill(); c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 6 * dpr; c.fillText(m, x, y + .5 * dpr); c.shadowBlur = 0; c.globalAlpha = 1; });
    c.restore();
  }
  function shots(def) { const x = P[def.id] || {}, [m, az, el] = x.look || [def.muscles[0], -50, 8]; return { az, el, m: MUS.includes(m) && def.muscles.includes(m) ? m : def.muscles.find(q => MUS.includes(q)) || m }; }
  function camera(def, b, s, view, r, p, asp, tm, turn) {
    const fit = (az, el, wide) => { const a = az * R, c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), w = b.half[0] * c + b.half[2] * q + b.half[1] * .0, h = b.half[1] + (b.half[2] * c + b.half[0] * q) * Math.abs(Math.sin(el * R)) * .8, d = Math.max(w / asp, h) / Math.tan(15 * R) + (b.half[2] * c + b.half[0] * q) * .8; return d * wide + 1.5; };
    const mk = (az, el, wide, at) => ({ az, el, d: fit(az, el, wide), at: at || [b.mid[0], b.mid[1] * .98, b.mid[2]] }); let c;
    if (view === 'spin') c = mk(tm * 20 % 360, 6, .94); else if (view === 'front') c = mk(0, 7, 1); else if (view === 'side') c = mk(-90, 5, 1); else if (view === 'back') c = mk(180, 9, 1);
    else {
      // three shots, one rep each: the whole move, close on the muscle, then the side for form. The camera glides between them.
      const g = clamp(r.len, 2, 4.2), n = Math.floor(tm / (g * 1.0)) % 3, u = tm / g % 1, near = partOf(s.m, p), hero = q => mk(s.az + (q - .5) * 26, s.el + 4 * (1 - q), 1.05 - .09 * q), close = q => { const o = mk(s.az * 1.0 + (q - .5) * -34, s.el * .6 + 3, 1, mix(near, b.mid, .22)); o.d = clamp(o.d * .56, 13, 26); return o; }, form = q => mk((s.az < 0 ? -90 : 90) - 7 + q * 10, 4, 1.0), L = [hero, close, form], a = L[n](u), z = L[(n + 1) % 3](0), k = ease(clamp((u - .84) / .16)), y = L[(n + 2) % 3](1), k0 = 1; let dz = ((z.az - a.az + 540) % 360) - 180;
      c = { az: a.az + dz * k, el: mix(a.el, z.el, k), d: mix(a.d, z.d, k), at: mix(a.at, z.at, k) };
    }
    c.az += turn[0]; c.el = clamp(c.el + turn[1], -6, 70); const a = c.az * R, e = c.el * R; const eye = add(c.at, [Math.sin(a) * Math.cos(e) * c.d, Math.sin(e) * c.d, Math.cos(a) * Math.cos(e) * c.d]); eye[1] = Math.max(.5, eye[1]);
    return { eye, at: c.at, fov: 30, mid: b.mid, rad: Math.max(...b.half) + 1 };
  }

  // ── figures on the page ──
  const live = new Set(); let raf = 0;
  const tick = now => { raf = 0; live.forEach(f => f.frame(now)); if (live.size) raf = requestAnimationFrame(tick); };
  function mount(canvas, def, opt = {}) {
    if (!start()) return null; const ctx = canvas.getContext('2d'), b = bounds(def), s = shots(def), f = { t: opt.at || 0, speed: opt.speed ?? 1, view: opt.view || 'film', turn: [0, 0], last: 0, seen: true, slow: 0 }, path = opt.labels ? pathOf(def) : null, mem = {};
    f.paint = () => { const g = start(); if (!g) return; const w = canvas.width, h = canvas.height; if (!w || !h) return; const r = rep(def, f.t), p = pose(def, r); p.belt = (P[def.id] || {}).gait ? f.t * (def.id === 'run' ? 18 : 9) : 0; const cam = camera(def, b, s, f.view, r, p, w / h, opt.small ? 0 : f.film ?? f.t, f.turn); draw(g, def, p, r, cam, w, h, opt.small, f.t); ctx.drawImage(g.cv, 0, g.cv.height - h, w, h, 0, 0, w, h); if (opt.labels) overlay(ctx, def, path, p, r, cam, w, h, opt.dpr || 1, mem); if (opt.onPhase) opt.onPhase(r); };
    f.frame = now => { const dt = Math.min(.1, (now - (f.last || now)) / 1000), gap = opt.small ? 45 : 0; if (now - f.last < gap) return; f.last = now; if (!f.seen) return; if (dt > .045 && !opt.small) { if (++f.slow > 24 && canvas.width > 360) { f.slow = 0; const q = .72; canvas.width = Math.round(canvas.width * q); canvas.height = Math.round(canvas.height * q); if (opt.dpr) opt.dpr *= q; } } else f.slow = Math.max(0, f.slow - 1); if (!f.speed) return; f.t += dt * f.speed; f.film = (f.film || 0) + dt * (f.speed ? 1 : 0); f.paint(); };
    f.api = { setView: v => { f.view = v; f.turn = [0, 0]; f.paint(); }, setSpeed: v => { f.speed = v; f.last = 0; f.paint(); }, resize: (w, h, dpr) => { if (canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; opt.dpr = dpr; f.paint(); }, turn: (x, y) => { f.turn = [f.turn[0] + x, clamp(f.turn[1] + y, -30, 60)]; if (!f.speed) f.paint(); }, seek: t => { f.t = t; f.film = t; f.paint(); }, paint: f.paint, stop: () => { live.delete(f); if (io) io.disconnect(); } };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(l => { f.seen = l[l.length - 1].isIntersecting; }) : null; if (io) io.observe(canvas);
    f.paint(); if (!opt.still) { live.add(f); if (!raf) raf = requestAnimationFrame(tick); } return f.api;
  }
  window.RepsFigure = { ok: () => !!start(), ready: () => !!(G && G.ready), mount, words: def => (P[def.id] || {}).say || null, rep, core: { pose, gear, bounds, P } };
})();
