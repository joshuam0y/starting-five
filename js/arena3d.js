// The living court on the main menu: five round players at dusk who pass the ball around, score and celebrate.
// Tap a player and he jumps. One picture (assets/court.jpg) stands there first, so the menu never waits for this.
// ARENA3D.mount(box) puts it into a box, ARENA3D.leave() stops it. ARENA3D.kit has the pieces for tools/arena-pictures.html.
(function () {
  'use strict';
  const SRC = 'js/vendor/three.min.js';
  const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
  const FIVE = [
    { c: 0xffc83d, d: 0x8a4a00, skin: 0xd9a066, hair: 'flat', hc: 0x2a1a14 },
    { c: 0xff7a59, d: 0xffffff, skin: 0x8a5a3c, hair: 'afro', hc: 0x1d1412 },
    { c: 0x2ec4b6, d: 0xffffff, skin: 0xf2c9a0, hair: 'bun', hc: 0xb5652b },
    { c: 0x9b7bff, d: 0xffffff, skin: 0x6b4226, hair: 'band', hc: 0x161010 },
    { c: 0x4db5ff, d: 0xffffff, skin: 0xe6b283, hair: 'tall', hc: 0x3a2418 }
  ];
  let T = null, loading = null;
  function load() {
    if (loading) return loading;
    loading = (window.THREE ? Promise.resolve() : new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = SRC; s.async = true; s.onload = ok; s.onerror = () => { loading = null; no(new Error('three.js did not load')); }; document.head.appendChild(s);
    })).then(() => (T = window.THREE));
    return loading;
  }
  const can = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } };
  const lin = c => new T.Color(c).convertSRGBToLinear();   // three.js r149 takes plain hex as linear light: without this every colour is washed out
  const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: .72, metalness: 0 }, o || {}));
  const mesh = (g, m, x, y, z, to, shadow) => { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = shadow !== false; o.receiveShadow = true; if (to) to.add(o); return o; };
  function paint(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }

  // ---------- a round player: body, head, floating hands and shoes ----------
  function person(o, n) {
    const g = new T.Group(), skin = mat(o.skin), cloth = mat(o.c), trim = mat(o.d === 0xffffff ? 0xfff6e6 : o.d);
    const body = new T.Group(); g.add(body);
    const prof = [[0, .5], [.2, .5], [.31, .56], [.36, .7], [.37, .9], [.34, 1.1], [.26, 1.24], [.12, 1.3], [0, 1.31]].map(p => new T.Vector2(p[0], p[1]));
    mesh(new T.LatheGeometry(prof, 28), cloth, 0, 0, 0, body);
    mesh(new T.CylinderGeometry(.365, .345, .24, 28), trim, 0, .59, 0, body);      // the shorts
    mesh(new T.TorusGeometry(.2, .035, 8, 24), trim, 0, 1.25, 0, body).rotation.x = Math.PI / 2;
    const num = paint(128, 128, (x, w) => { x.fillStyle = o.d === 0xffffff ? '#fff6e6' : '#5a2e00'; x.font = '900 104px "Lilita One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), w / 2, w / 2 + 6); });
    [0, Math.PI].forEach(a => { const p = new T.Mesh(new T.CylinderGeometry(.378, .378, .42, 20, 1, true, a - .62, 1.24), new T.MeshStandardMaterial({ map: num, transparent: true, roughness: .8 })); p.position.y = .93; body.add(p); });
    const head = new T.Group(); head.position.y = 1.62; body.add(head);
    mesh(new T.SphereGeometry(.36, 32, 24), skin, 0, 0, 0, head);
    const dark = new T.MeshBasicMaterial({ color: lin(0x1b1420) }), shine = new T.MeshBasicMaterial({ color: lin(0xffffff) });
    [-1, 1].forEach(s => {
      const e = mesh(new T.SphereGeometry(.052, 12, 10), dark, s * .125, .03, .335, head, false); e.scale.set(.8, 1.15, .5);
      mesh(new T.SphereGeometry(.017, 8, 6), shine, s * .125 + .015, .055, .365, head, false);
      mesh(new T.SphereGeometry(.07, 12, 10), skin, s * .355, -.01, 0, head);
    });
    const smile = mesh(new T.TorusGeometry(.085, .016, 6, 14, Math.PI), dark, 0, -.09, .335, head, false); smile.rotation.set(-.25, 0, Math.PI);
    const hair = mat(o.hc, { roughness: .95 }), cap = (r, up, k) => { const h = mesh(new T.SphereGeometry(r, 28, 16, 0, TAU, 0, Math.PI * k), hair, 0, up, -.02, head); return h; };
    if (o.hair === 'afro') { const h = cap(.47, .09, .56); h.rotation.x = -.42; h.position.z = -.06; }
    else if (o.hair === 'bun') { cap(.382, .012, .46).rotation.x = -.42; mesh(new T.SphereGeometry(.15, 16, 12), hair, 0, .38, -.16, head); }
    else if (o.hair === 'tall') { cap(.378, .01, .42).rotation.x = -.34; const h = mesh(new T.CylinderGeometry(.29, .27, .22, 24), hair, 0, .36, -.04, head); h.rotation.x = -.1; }
    else cap(.378, .01, .43).rotation.x = -.4;
    if (o.hair === 'band' || o.hair === 'afro') { const b = mesh(new T.TorusGeometry(.35, .04, 8, 32), trim, 0, .13, 0, head); b.rotation.x = Math.PI / 2 - .16; b.scale.z = 1.3; }
    const hand = s => { const h = mesh(new T.SphereGeometry(.115, 16, 12), skin, s * .5, .95, .1, body); return h; };
    const foot = s => { const f = new T.Group(); f.position.set(s * .19, 0, 0); g.add(f); const m = mesh(new T.SphereGeometry(.16, 18, 12), mat(0xfff6e6), 0, .1, .05, f); m.scale.set(.85, .62, 1.3); const q = mesh(new T.CylinderGeometry(.12, .13, .05, 16), cloth, 0, .2, 0, f); q.scale.set(1, 1, 1.05); return f; };
    const L = hand(-1), R = hand(1), fl = foot(-1), fr = foot(1);
    const blink = head.children.filter(c => c.material === dark && c !== smile), glint = head.children.filter(c => c.material === shine);
    return { g, body, head, L, R, fl, fr, blink, glint, hop: 0, spin: 0, at: Math.random() * 9 };
  }
  function ballOf(r) {
    const map = paint(256, 128, (x, w, h) => { x.fillStyle = '#f07f2e'; x.fillRect(0, 0, w, h); x.strokeStyle = '#4a2410'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); for (let i = 0; i < 4; i++) { x.moveTo(i * 64 + 32, 0); x.bezierCurveTo(i * 64 + (i % 2 ? 8 : 56), h * .35, i * 64 + (i % 2 ? 8 : 56), h * .65, i * 64 + 32, h); } x.stroke(); });
    return mesh(new T.SphereGeometry(r || .2, 28, 20), new T.MeshStandardMaterial({ map, roughness: .65 }));
  }
  function lights(scene, small) {
    scene.add(new T.HemisphereLight(0xffe2d0, 0x7a62b8, .95));
    const sun = new T.DirectionalLight(0xffd2a6, 1.42); sun.position.set(-7, 9, 8); scene.add(sun);
    sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 8, bottom: -6, near: 1, far: 32 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    const back = new T.DirectionalLight(0xff9ab8, .9); back.position.set(6, 5, -9); scene.add(back);
    const cool = new T.DirectionalLight(0xa9a5ff, .5); cool.position.set(9, 4, 6); scene.add(cool);
  }
  const RIM = { x: 5.15, y: 3.05, z: -1.5 };

  // ---------- the place: painted court, hoop, stands, city, water, lights ----------
  function place(scene) {
    scene.fog = new T.Fog(lin(0xb9668a), 26, 90);
    const sky = paint(8, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); [[0, '#1c1540'], [.3, '#3a2a73'], [.52, '#86479a'], [.66, '#e8717a'], [.76, '#ffb072'], [.84, '#ffe0a8'], [1, '#ffe0a8']].forEach(s => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    const dome = new T.Mesh(new T.PlaneGeometry(190, 74), new T.MeshBasicMaterial({ map: sky, fog: false })); dome.position.set(0, 22, -78); scene.add(dome);
    const sun = new T.Mesh(new T.CircleGeometry(5.6, 48), new T.MeshBasicMaterial({ color: lin(0xfff0c2), fog: false })); sun.position.set(-12, 5.5, -74); scene.add(sun);
    const glow = paint(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(255,224,160,.75)'); g.addColorStop(1, 'rgba(255,190,130,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); });
    const halo = new T.Mesh(new T.PlaneGeometry(34, 34), new T.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, fog: false })); halo.position.set(-12, 5.5, -73.5); scene.add(halo);
    const starG = new T.BufferGeometry(), sp = []; for (let i = 0; i < 90; i++) sp.push((Math.random() - .5) * 150, 24 + Math.random() * 26, -76); starG.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); scene.add(new T.Points(starG, new T.PointsMaterial({ color: 0xfff2d8, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 })));
    // the city across the water
    const win = paint(64, 128, (x, w, h) => { x.fillStyle = '#4a3170'; x.fillRect(0, 0, w, h); for (let r = 0; r < 14; r++) for (let c = 0; c < 6; c++) if (Math.random() < .5) { x.fillStyle = ['#ffd98a', '#ffb27a', '#8ee6dc'][Math.random() * 2.3 | 0]; x.fillRect(5 + c * 10, 6 + r * 9, 5, 4); } });
    const bm = new T.MeshBasicMaterial({ map: win }), seed = [7, 11, 5, 14, 9, 17, 6, 12, 8, 19, 10, 6, 13, 7, 15, 9, 5, 11, 8, 16, 6, 10];
    seed.forEach((h, i) => { const b = new T.Mesh(new T.BoxGeometry(3.4, h * .82, 3), bm); b.position.set(-46 + i * 4.4, h * .41 - .5, -58 - (i % 3) * 3); if (Math.abs(b.position.x + 12) > 7.5) scene.add(b); });
    const sea = new T.Mesh(new T.PlaneGeometry(200, 60), new T.MeshBasicMaterial({ color: lin(0x5a3f8f) })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -.6, -46); scene.add(sea);
    const path = new T.Mesh(new T.PlaneGeometry(7, 46), new T.MeshBasicMaterial({ color: lin(0xffb98a), transparent: true, opacity: .5 })); path.rotation.x = -Math.PI / 2; path.position.set(-9, -.58, -42); scene.add(path);
    // the floor
    const floor = paint(2048, 1024, (x, w, h) => {
      const m = v => v * w / 24, X = v => m(v + 12), Z = v => h / 2 + m(v);
      x.fillStyle = '#e58a4e'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 48; i++) { x.fillStyle = `rgba(${i % 2 ? '255,214,160' : '140,60,30'},${.03 + (i * 7 % 5) * .012})`; x.fillRect(0, i * h / 48, w, h / 48); }
      x.fillStyle = '#26958f'; x.fillRect(X(2), Z(-3.6), m(4.6), m(4.2));
      x.strokeStyle = '#fff1d6'; x.lineWidth = m(.075); x.lineCap = 'round';
      x.strokeRect(X(2), Z(-3.6), m(4.6), m(4.2));
      x.beginPath(); x.arc(X(2), Z(-1.5), m(1.5), Math.PI / 2, -Math.PI / 2); x.stroke();
      x.beginPath(); x.moveTo(X(6.6), Z(-7)); x.lineTo(X(6.6), Z(6)); x.stroke();
      x.beginPath(); x.arc(X(5.15), Z(-1.5), m(6), Math.PI * .57, -Math.PI * .57); x.stroke();
      x.beginPath(); x.moveTo(X(-6.4), 0); x.lineTo(X(-6.4), h); x.stroke();
      x.fillStyle = '#5d459e'; x.beginPath(); x.arc(X(-6.4), Z(0), m(1.7), 0, TAU); x.fill(); x.stroke();
      x.fillStyle = '#ffc83d'; x.font = `900 ${m(2.4)}px "Lilita One", Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('5', X(-6.4), Z(.1));
    });
    const fl = new T.Mesh(new T.PlaneGeometry(24, 12), mat(0xd9cbc6, { map: floor, roughness: .95 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
    const apron = new T.Mesh(new T.PlaneGeometry(80, 30), mat(0x4b3a80)); apron.rotation.x = -Math.PI / 2; apron.position.set(0, -.03, 5); apron.receiveShadow = true; scene.add(apron);
    // the hoop
    const hoop = new T.Group(); scene.add(hoop);
    const steel = mat(0x4a3f73, { roughness: .5 });
    mesh(new T.CylinderGeometry(.13, .16, 3.5, 16), steel, 7.1, 1.75, RIM.z, hoop);
    const arm = mesh(new T.CylinderGeometry(.08, .08, 1.5, 12), steel, 6.45, 3.42, RIM.z, hoop); arm.rotation.z = Math.PI / 2 - .12;
    mesh(new T.CylinderGeometry(.3, .32, 1.2, 20), mat(0xff7a59), 7.1, .62, RIM.z, hoop);
    const bd = paint(256, 160, (x, w, h) => { x.fillStyle = '#fff6e6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ff7a59'; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14); x.lineWidth = 9; x.strokeRect(84, 62, 88, 68); });
    mesh(new T.BoxGeometry(.09, 1.25, 2), [bd, bd, 0, 0, 0, 0].map(m => m ? mat(0xffffff, { map: m, roughness: .5 }) : mat(0xfff6e6)), 5.75, 3.5, RIM.z, hoop);
    const ring = mesh(new T.TorusGeometry(.36, .035, 10, 32), mat(0xff5a36), RIM.x, RIM.y, RIM.z, hoop); ring.rotation.x = Math.PI / 2;
    mesh(new T.BoxGeometry(.3, .06, .16), mat(0xff5a36), 5.6, RIM.y, RIM.z, hoop);
    const net = new T.Group(); net.position.set(RIM.x, RIM.y, RIM.z); hoop.add(net);
    const pts = []; for (let i = 0; i < 12; i++) for (const s of [1, -1]) for (let k = 0; k < 4; k++) { const r = q => mix(.35, .2, q / 4), a = q => (i + s * q * .5) / 12 * TAU; [k, k + 1].forEach(q => pts.push(Math.cos(a(q)) * r(q), -q * .13, Math.sin(a(q)) * r(q))); }
    const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); net.add(new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xffffff })));
    // the stands with a round crowd
    const step = [mat(0x5a478f), mat(0x6b56a6)], seats = [];
    for (let r = 0; r < 3; r++) { mesh(new T.BoxGeometry(17.5, .55, 1.1), step[r % 2], -1.4, .27 + r * .55, -6.6 - r * 1.1, scene); for (let i = 0; i < 24; i++) if ((i * 7 + r * 5) % 9) seats.push([-9.7 + i * .72 + (r % 2) * .3, .55 + r * .55, -6.55 - r * 1.1]); }
    const crowdB = new T.InstancedMesh(new T.SphereGeometry(.27, 12, 10), mat(0xffffff), seats.length), crowdH = new T.InstancedMesh(new T.SphereGeometry(.2, 12, 10), mat(0xffffff), seats.length);
    const cc = [0xffc83d, 0xff7a59, 0x2ec4b6, 0x9b7bff, 0x4db5ff, 0xfff1d6], ss = [0xd9a066, 0x8a5a3c, 0xf2c9a0, 0x6b4226, 0xe6b283];
    seats.forEach((s, i) => { crowdB.setColorAt(i, lin(cc[(i * 5 + (i >> 2)) % 6])); crowdH.setColorAt(i, lin(ss[(i * 3) % 5])); });
    scene.add(crowdB, crowdH);
    // string lights and palms
    const bulbs = new T.InstancedMesh(new T.SphereGeometry(.085, 8, 8), new T.MeshBasicMaterial({ color: lin(0xffe9b0), fog: false }), 46), M = new T.Matrix4(); let b = 0;
    [[-11, 6.6, -9.4, 0, 6.6], [0, 6.6, -9.4, 11, 6.6]].forEach(l => { for (let i = 0; i < 23; i++) { const k = i / 22; M.setPosition(mix(l[0], l[3], k), l[1] - Math.sin(k * Math.PI) * 1.3, l[2]); bulbs.setMatrixAt(b++, M); } }); scene.add(bulbs);
    [-11, 0, 11].forEach(x => mesh(new T.CylinderGeometry(.07, .09, 6.7, 10), steel, x, 3.3, -9.5, scene));
    const leaf = mat(0x2a7f72, { side: T.DoubleSide }), bark = mat(0x8a5a52), palms = [];
    [[-10.6, -8, 5.2], [9.4, -7.5, 5.8], [12.4, -10, 7], [-14, -11, 7.4]].forEach(p => {
      const g = new T.Group(); g.position.set(p[0], 0, p[1]); scene.add(g); const t = mesh(new T.CylinderGeometry(.13, .22, p[2], 10), bark, 0, p[2] / 2, 0, g); t.rotation.z = .03;
      const top = new T.Group(); top.position.y = p[2]; g.add(top); palms.push(top);
      for (let i = 0; i < 8; i++) { const f = new T.Group(); f.rotation.y = i / 8 * TAU; top.add(f); const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(1, .5, 2.5, 0); s.quadraticCurveTo(1, -.5, 0, 0); const G = new T.ShapeGeometry(s, 8), q = G.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, .32 * q.getX(k) - .28 * q.getX(k) * q.getX(k)); G.computeVertexNormals(); const l = new T.Mesh(G, leaf); l.rotation.x = -Math.PI / 2; l.castShadow = true; f.add(l); }
    });
    const D = new T.Object3D();
    return { net, palms, crowd(t, joy) { seats.forEach((s, i) => { const j = Math.abs(Math.sin(t * (3 + i % 3 * .6) + i * 1.7)) * (.05 + .32 * joy); D.position.set(s[0], s[1] + .24 + j, s[2]); D.scale.set(1, 1.15, .9); D.updateMatrix(); crowdB.setMatrixAt(i, D.matrix); D.position.y += .45; D.scale.set(1, 1, 1); D.updateMatrix(); crowdH.setMatrixAt(i, D.matrix); }); crowdB.instanceMatrix.needsUpdate = crowdH.instanceMatrix.needsUpdate = true; } };
  }

  // ---------- the play: a pass around all five, the last one shoots, everybody celebrates ----------
  const SPOT = [[-4.5, .9], [-2.55, 2.1], [-.35, 1.15], [1.75, 2.0], [2.95, -.1]], WIDE = SPOT.map(s => s[0]);
  const HOLD = 1.05, FLY = .55, SHOT = 1.05, PARTY = 3.1, ROUND = 5 * HOLD + 4 * FLY + SHOT + PARTY;
  function world(small) {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 2, .1, 200); lights(scene, small);
    const P = place(scene), men = FIVE.map((o, i) => { const p = person(o, i + 1); p.g.position.set(SPOT[i][0], 0, SPOT[i][1]); scene.add(p.g); p.face = i < 4 ? Math.atan2(SPOT[i + 1][0] - SPOT[i][0], SPOT[i + 1][1] - SPOT[i][1]) : 0; return p; });
    const ball = ballOf(.21); scene.add(ball);
    const conf = [], cg = new T.PlaneGeometry(.11, .16), cm = FIVE.map(f => new T.MeshBasicMaterial({ color: lin(f.c), side: T.DoubleSide })); for (let i = 0; i < 60; i++) { const m = new T.Mesh(cg, cm[i % 5]); m.visible = false; scene.add(m); conf.push({ m, v: new T.Vector3(), r: Math.random() * 6 }); }
    function burst(x, y, z, n) { conf.filter(c => !c.m.visible).slice(0, n).forEach(c => { c.m.visible = true; c.m.position.set(x, y, z); c.v.set((Math.random() - .5) * 5, 2.5 + Math.random() * 4, (Math.random() - .3) * 4); }); }
    const V = new T.Vector3(); let was = -1, popped = false;
    const handAt = i => { const p = men[i], f = p.turn || 0; return V.set(SPOT[i][0] + Math.sin(f) * .5, 1.25, SPOT[i][1] + Math.cos(f) * .5).clone(); };
    function step(t, dt) {
      const k = t % ROUND; if (k < was) popped = false; was = k;
      let owner = -1, from = -1, q = 0, party = 0, shot = -1, z = k;
      for (let i = 0; i < 5; i++) { if (z < HOLD) { owner = i; q = z / HOLD; break; } z -= HOLD; if (i < 4) { if (z < FLY) { from = i; q = z / FLY; break; } z -= FLY; } else if (z < SHOT) { shot = q = z / SHOT; break; } else { z -= SHOT; party = z / PARTY; } }
      const joy = party ? Math.min(1, party * 6) * clamp((1 - party) * 4, 0, 1) : 0;
      if (party && !popped) { popped = true; burst(RIM.x - .4, RIM.y + .2, RIM.z + .3, 46); }
      men.forEach((p, i) => {
        p.g.position.x = SPOT[i][0]; const s = t + p.at, active = owner === i, last = from === i;
        let look = 0; const bx = ball.position.x - SPOT[i][0], bz = ball.position.z - SPOT[i][1];
        const toBall = Math.atan2(bx, bz), front = .15 * Math.sin(s * .4);
        look = active || last ? (i < 4 ? p.face * .8 : Math.atan2(RIM.x - SPOT[4][0], RIM.z - SPOT[4][1]) * .62) : clamp(toBall, -1, 1) * .7; if (joy) look = front;
        p.turn = (p.turn || 0) + (look - (p.turn || 0)) * Math.min(1, dt * 7);
        p.hop = Math.max(0, p.hop - dt * 1.5); const up0 = Math.sin(p.hop * Math.PI) * 1.05;
        const jump = up0 + (joy ? Math.abs(Math.sin(t * 5.2 + i * .9)) * .5 * joy : 0) + (shot >= 0 && i === 4 ? Math.sin(Math.min(1, shot * 1.7) * Math.PI) * .5 : 0);
        const bob = Math.sin(s * 3.4) * .022, sq = jump > .02 ? 1 + Math.min(.08, jump * .1) : 1 - Math.max(0, Math.sin(s * 3.4)) * .02;
        p.g.position.y = jump; p.g.rotation.y = p.turn + ease(1 - p.hop) * TAU * (p.hop ? 1 : 0);
        p.body.scale.set(2 - sq, sq, 2 - sq); p.body.position.y = bob - .2; p.head.rotation.set(joy ? -.12 : .03 * Math.sin(s * 2), clamp(toBall - p.turn, -.7, .7) * (joy ? 0 : .6), Math.sin(s * 1.3) * .05);
        const b2 = (s % 3.7) < .13 ? .12 : 1.15; p.blink.forEach(e => (e.scale.y = b2)); p.glint.forEach(e => (e.visible = b2 > 1));
        const L = p.L.position, R = p.R.position, go = (v, x, y, zz) => { const f = Math.min(1, dt * 14); v.x += (x - v.x) * f; v.y += (y - v.y) * f; v.z += (zz - v.z) * f; };
        if (joy || p.hop) { const w = Math.sin(t * 9 + i) * .1; go(L, -.66 - w, 1.9 + w, .16); go(R, .66 + w, 1.9 - w, .16); }
        else if (active) { const c = q > .72; go(L, -.2, c ? 1.35 : 1.0, .46); if (c) go(R, .2, 1.35, .46); else { p.R.position.set(.3, .98 + Math.abs(Math.cos(q * 13)) * .18, .5); } if (i === 4 && c) { go(L, -.16, 2.05, .3); go(R, .16, 2.05, .3); } }
        else if (last || (i === 4 && shot >= 0)) { go(L, -.2, i === 4 ? 2.15 : 1.45, .62); go(R, .2, i === 4 ? 2.15 : 1.45, .62); }
        else if (from === i - 1 && from >= 0) { go(L, -.2, 1.3, .55); go(R, .2, 1.3, .55); }
        else { const w = Math.sin(s * 3.4) * .05; go(L, -.5, .92 + w, .16); go(R, .5, .92 - w, .16); }
        p.fl.position.y = p.fr.position.y = 0; p.fl.rotation.x = p.fr.rotation.x = jump > .05 ? .35 : 0; if (jump > .05) { p.fl.position.z = -.06; p.fr.position.z = .08; } else { p.fl.position.z = p.fr.position.z = 0; }
      });
      if (owner >= 0) {
        const p = men[owner], h = handAt(owner), c = q > .72; let y = c ? 1.35 : .21 + Math.abs(Math.cos(q * 13)) * .82; if (owner === 4 && c) y = mix(1.35, 2.25, (q - .72) / .28);
        const s = c ? 0 : .3; ball.position.set(h.x + Math.cos(p.turn) * s, y, h.z - Math.sin(p.turn) * s); ball.rotation.x += dt * 5;
      } else if (from >= 0) { const a = handAt(from), b = handAt(from + 1), e = q; ball.position.set(mix(a.x, b.x, e), mix(1.35, 1.3, e) + Math.sin(e * Math.PI) * .75, mix(a.z, b.z, e)); ball.rotation.x += dt * 9; }
      else if (shot >= 0) { const a = handAt(4); ball.position.set(mix(a.x, RIM.x, q), mix(2.25, RIM.y, q) + Math.sin(q * Math.PI) * 1.6, mix(a.z, RIM.z, q)); ball.rotation.z += dt * 9; }
      else { const f = party * PARTY, home = handAt(0), g = clamp((f - 1.5) / 1.5, 0, 1); let y = RIM.y - 4.6 * f * f; if (y < .21) { const d = f - .79; y = .21 + Math.abs(Math.sin(d * 5)) * Math.exp(-d * 1.6) * 1.1; } ball.position.set(mix(RIM.x, home.x, ease(g)), y + Math.sin(g * Math.PI) * 2.6, mix(RIM.z + Math.min(1.2, f) * .8, home.z, ease(g))); ball.rotation.x += dt * 6; }
      const nk = party ? Math.exp(-party * PARTY * 3) * Math.sin(party * PARTY * 18) : 0; P.net.scale.set(1 - nk * .2, 1 + nk * .5, 1 - nk * .2);
      P.palms.forEach((p, i) => { p.rotation.z = Math.sin(t * .8 + i) * .05; p.rotation.x = Math.cos(t * .6 + i) * .04; }); P.crowd(t, Math.max(joy, shot > .5 ? .4 : 0));
      conf.forEach(c => { if (!c.m.visible) return; c.v.y -= 7 * dt; c.v.multiplyScalar(1 - 1.3 * dt); c.m.position.addScaledVector(c.v, dt); c.m.rotation.set(t * 5 + c.r, t * 4 + c.r, c.r); if (c.m.position.y < .02) c.m.visible = false; });
    }
    function frameTo(w, h, t) {
      cam.aspect = w / h; const wide = clamp((cam.aspect - .8) / 1.4, 0, 1), sway = Math.sin(t * .22) * .35;
      // a narrow phone: the five stand closer together and the camera steps back until they and the hoop fit
      WIDE.forEach((x, i) => { SPOT[i][0] = mix(x * .8 - .1, x, wide); });
      const side = 2.7 * clamp((cam.aspect - 1.35) / .5, 0, 1);   // on a wide screen the Daily card stands on the left, so the five move right
      const far = mix(18.8 / Math.min(1, cam.aspect), 13.2, wide), up = cam.aspect < 1 ? (1 / cam.aspect - 1) * 1.6 : 0;
      cam.position.set(mix(.75, -.6, wide) + sway - side, mix(3.1, 2.55, wide), far); cam.lookAt(mix(.7, .15, wide) + sway * .3 - side, mix(2.2, 2.05, wide) + up, 0); cam.updateProjectionMatrix();
    }
    return { scene, cam, step, frameTo, men, burst, spots: SPOT };
  }

  // ---------- one renderer for the whole visit: it moves into the menu's box and out again ----------
  let S = null, box = null, raf = 0, clock = 0, last = 0, seen = true, io = null, slow = 0, frames = 0, ratio = 1;
  function setup() {
    const r = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }); r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const small = Math.min(screen.width, screen.height) < 700; ratio = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 1.5); r.setPixelRatio(ratio);
    S = { r, w: world(small), W: 0, H: 0 }; r.domElement.className = 'ar-canvas'; r.domElement.setAttribute('aria-hidden', 'true');
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); if (r.domElement.parentNode) r.domElement.remove(); S = null; });
    const ray = new T.Raycaster(), v = new T.Vector2(); let dx = 0, dy = 0;
    r.domElement.addEventListener('pointerdown', e => { dx = e.clientX; dy = e.clientY; });
    r.domElement.addEventListener('pointerup', e => {
      if (Math.hypot(e.clientX - dx, e.clientY - dy) > 12) return; const b = r.domElement.getBoundingClientRect(); v.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(v, S.w.cam);
      const best = S.w.men.map(p => ({ p, d: ray.ray.distanceToPoint(new T.Vector3(p.g.position.x, 1.1, p.g.position.z)) })).sort((a, c) => a.d - c.d)[0];
      if (best.d < .85 && !best.p.hop) { best.p.hop = 1; S.w.burst(best.p.g.position.x, 2, best.p.g.position.z, 14); if (window.SFX) try { window.SFX.play('chime'); } catch (x) { /* silent */ } }
    });
  }
  function size() { if (!S || !box) return; const w = box.clientWidth, h = box.clientHeight; if (w && h && (w !== S.W || h !== S.H)) { S.W = w; S.H = h; S.r.setSize(w, h, false); } }
  function tick(now) {
    raf = 0; if (!S || !box) return; if (!box.isConnected) { leave(); return; }
    const gap = now - last, dt = Math.min(.05, gap / 1000); last = now; clock += dt;
    // a slow phone: fewer pixels first, then the still picture
    if (++frames > 20 && gap < 400) { slow = slow * .96 + gap * .04; if (slow > 45 && frames > 90) { frames = 0; slow = 0; if (ratio > 1) { ratio = 1; S.r.setPixelRatio(1); S.W = 0; S.r.shadowMap.enabled = false; } else { S.r.domElement.classList.remove('on'); stop(); return; } } }
    size(); S.w.step(clock, dt); S.w.frameTo(S.W, S.H, clock); S.r.render(S.w.scene, S.w.cam); S.r.domElement.classList.add('on'); go();
  }
  function go() { if (!raf && S && box && seen && !document.hidden) raf = requestAnimationFrame(tick); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function leave() { stop(); if (io) { io.disconnect(); io = null; } if (S) { S.r.domElement.classList.remove('on'); S.r.domElement.remove(); } box = null; }
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) stop(); else go(); });
  async function mount(el) {
    leave(); box = el; if (!can() || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    try { await load(); if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load('40px "Lilita One"', '5'), new Promise(r => setTimeout(r, 1200))]); } catch (e) { return false; }
    if (box !== el || !el.isConnected) return false;
    try { if (!S) setup(); } catch (e) { S = null; return false; }
    S.W = 0; el.appendChild(S.r.domElement); seen = true; frames = 0; slow = 0; last = performance.now();
    if (window.IntersectionObserver) { io = new IntersectionObserver(x => { seen = x[x.length - 1].isIntersecting; last = performance.now(); if (seen) go(); else stop(); }); io.observe(el); }
    go(); return true;
  }
  window.ARENA3D = { mount, leave, kit: { load, world, person, ballOf, mesh, mat, paint, FIVE, lights: s => lights(s, false) } };
})();
