// Three.js로 그리는 3D 말판. 게임 규칙은 모르고, 받은 상태를 보여 주고 누른 곳을 알려 주기만 한다.
// 단위: 말판 한 변이 약 9. x는 오른쪽, y는 위, z는 보는 사람 쪽.
(function (root) {
  'use strict';
  const T = root.THREE;

  const HALF = 4.55, SLAB = 0.55, PAD = 0.1;
  const DISC_R = 0.42, DISC_H = 0.27;
  const FLOOR = -SLAB;
  const RISE = 2.4; // 난 말이 떠오르는 높이
  const HOP_MS = 260;
  const MAX_PIXELS = 10e6; // 한 화면에 그리는 픽셀 수의 한도
  const TILT = 60 * Math.PI / 180; // 내려다보는 각도
  const FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
  const INK = '#4a4a48', PORCELAIN = '#fbfaf6';
  const BIG = ['A5', 'B5', 'C5', 'H', 'X'];

  // ---- 자리의 좌표 [x, z] ----
  const SPOT = { X: [0, 0], H: [-3.8, 3.8] };
  for (let i = 1; i <= 5; i++) {
    const d = 1.52 * i;
    SPOT['A' + i] = [-3.8 + d, 3.8];
    SPOT['B' + i] = [3.8, 3.8 - d];
    SPOT['C' + i] = [3.8 - d, -3.8];
    if (i < 5) SPOT['D' + i] = [-3.8, -3.8 + d];
  }
  [1, 2, 4, 5].forEach((k, i) => {
    const v = 3.8 - (3.8 / 3) * k;
    SPOT['E' + (i + 1)] = [v, v];
    SPOT['F' + (i + 1)] = [v, -v];
  });
  const padRadius = (c) => (BIG.includes(c) ? 0.6 : 0.47);

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  function write(g, text, x, y, size, color) {
    g.fillStyle = color;
    g.font = `800 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x, y + size * 0.05);
  }

  // 밝은 나무판의 윗면. 네 면은 명암만 조금 다르다.
  function boardTexture() {
    return canvasTexture(2048, 2048, (g, w) => {
      const at = (c) => SPOT[c].map((v) => ((v + HALF) / (HALF * 2)) * w);
      g.fillStyle = '#d9cfbd';
      g.fillRect(0, 0, w, w);
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 170; i++) {
        const y = rnd() * w, bend = (rnd() - 0.5) * 60;
        g.strokeStyle = `rgba(120,100,75,${0.02 + rnd() * 0.06})`;
        g.lineWidth = 1 + rnd() * 5;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + bend, w * 0.7, y - bend, w, y + bend / 2);
        g.stroke();
      }
      [['H', 'A5', '#d3c8b4'], ['A5', 'B5', '#ddd4c4'], ['B5', 'C5', '#d3c8b4'], ['C5', 'H', '#ddd4c4']]
        .forEach(([a, b, color]) => {
          g.save();
          g.beginPath();
          [a, b, 'X'].forEach((c) => g.lineTo(...at(c)));
          g.closePath();
          g.fillStyle = color;
          g.fill();
          g.restore();
        });
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.lineCap = 'round';
      [['H', 'A5'], ['A5', 'B5'], ['B5', 'C5'], ['C5', 'H'], ['A5', 'C5'], ['B5', 'H']].forEach(([a, b]) => {
        g.beginPath();
        g.moveTo(...at(a));
        g.lineTo(...at(b));
        g.stroke();
      });
      // 큰 자리에서 나가는 선에는 나아가는 방향으로 화살표를 그린다.
      const unit = w / (HALF * 2);
      g.lineJoin = 'round';
      g.lineWidth = 10;
      g.fillStyle = INK;
      [['H', 'A1'], ['A5', 'B1'], ['A5', 'E1'], ['B5', 'C1'], ['B5', 'F1'], ['C5', 'D1'], ['X', 'E3'], ['X', 'F3']].forEach(([a, b]) => {
        const [ax, ay] = at(a), [bx, by] = at(b);
        const len = Math.hypot(bx - ax, by - ay);
        const mid = (len + (padRadius(a) - padRadius(b)) * unit) / 2; // 두 자리 사이 빈 곳의 가운데
        g.save();
        g.translate(ax, ay - 0.05 * unit * Math.abs(by - ay) / len); // 칸의 두께에 가려지지 않게 조금 올린다
        g.rotate(Math.atan2(by - ay, bx - ax));
        g.translate(mid, 0);
        g.beginPath();
        g.moveTo(0.11 * unit, 0);
        g.lineTo(-0.1 * unit, -0.19 * unit);
        g.lineTo(-0.1 * unit, 0.19 * unit);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      });
    });
  }

  const matte = (color, roughness = 0.75) => new T.MeshStandardMaterial({ color, roughness });
  const flat = (geo, mat, y) => {
    const m = new T.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    return m;
  };

  // on: 누른 곳을 알리는 함수, sound: 효과음 이름을 받아 소리를 내는 함수
  function create(on, sound) {
    const el = document.createElement('div');
    el.className = 'canvas';
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    el.append(renderer.domElement);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(22, 1, 1, 100);
    scene.add(new T.HemisphereLight('#ffffff', '#d5d5d0', 1.6));
    const sun = new T.DirectionalLight('#fff6ea', 2.0);
    sun.position.set(-6, 13, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    // ---- 말판 ----
    const floor = flat(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: 0.26 }), FLOOR);
    floor.receiveShadow = true;
    scene.add(floor);
    const wood = matte('#a4947a');
    const slab = new T.Mesh(new T.BoxGeometry(HALF * 2, SLAB, HALF * 2),
      [wood, wood, new T.MeshStandardMaterial({ map: boardTexture(), roughness: 0.85 }), wood, wood, wood]);
    slab.position.y = -SLAB / 2;
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);

    const inkMat = matte(INK);
    Object.keys(SPOT).forEach((c) => {
      const [x, z] = SPOT[c];
      const rad = padRadius(c);
      const [color, word, text] = { C3: ['#8a8a82', '업기', '#ffffff'], D2: ['#33383a', '죽음', '#ffffff'], H: [PORCELAIN, '출발', '#33383a'] }[c]
        || [PORCELAIN];
      const rim = new T.Mesh(new T.CylinderGeometry(rad + 0.025, rad + 0.025, PAD * 0.7, 56), inkMat);
      rim.position.set(x, PAD * 0.35, z);
      const pad = new T.Mesh(new T.CylinderGeometry(rad - 0.02, rad, PAD, 56), matte(color));
      pad.position.set(x, PAD / 2, z);
      pad.receiveShadow = rim.receiveShadow = pad.castShadow = true;
      scene.add(rim, pad);
      if (word) {
        const label = flat(new T.PlaneGeometry(rad * 2, rad * 2), new T.MeshStandardMaterial({
          transparent: true, roughness: 0.8,
          map: canvasTexture(256, 256, (g) => write(g, word, 128, 128, c === 'H' ? 78 : 94, text)),
        }), PAD + 0.006);
        label.position.x = x;
        label.position.z = z;
        label.receiveShadow = true;
        scene.add(label);
      }
    });

    // ---- 말 ----
    const discGeo = new T.LatheGeometry([
      [0, 0], [DISC_R - 0.04, 0], [DISC_R, 0.04], [DISC_R, DISC_H - 0.06], [DISC_R - 0.05, DISC_H - 0.01],
      [DISC_R - 0.09, DISC_H - 0.01], [DISC_R - 0.1, DISC_H - 0.03], [0, DISC_H - 0.03],
    ].map(([x, y]) => new T.Vector2(x, y)), 56);
    const faceGeo = new T.CircleGeometry(DISC_R - 0.1, 48);
    let tokens = [];    // state.pieces와 같은 순서
    let teamKey = '';
    let signal = INK;   // 고를 수 있는 곳과 차례를 알리는 색. 지금 차례인 편의 색이다
    let calling = -1;   // 제자리에서 뛰며 차례를 알리는 편. 없으면 -1
    let callStart = 0;  // 뛰기 시작한 때
    let quiet = false;  // 갈 길을 보여 주는 중이라 물결은 내지 않는지
    let arrivals = 0;
    const pieceLayer = new T.Group();
    const marks = new T.Group();
    const badges = new T.Group();
    scene.add(pieceLayer, marks, badges);
    // 움직임의 시계. 화면이 잠깐 멈춰도 그만큼 건너뛰지 않고 이어서 움직인다.
    let clock = 0;
    let ticked = 0; // 마지막으로 그린 때. 쉬는 중이면 0
    const fx = root.Effects.create(scene, () => clock);

    function dispose(group) {
      group.traverse((o) => {
        if (o.geometry && o.geometry !== discGeo && o.geometry !== faceGeo) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
      group.clear();
    }

    // 자리 code에 level번째로 쌓인 말의 위치. 대기하는 말과 난 말은 말판에 보이지 않으며,
    // 새 말은 "출발"에서 나오고 난 말은 그 위로 떠올라 사라진다.
    function spot(pos, level) {
      const [x, z] = SPOT[pos] || SPOT.H;
      return new T.Vector3(x, PAD + (SPOT[pos] ? level * DISC_H : pos === 'GOAL' ? RISE : 0), z);
    }

    function buildTeams(state) {
      const key = JSON.stringify([state.teams, state.pieces.length]);
      if (key === teamKey) return;
      teamKey = key;
      dispose(pieceLayer);
      const mats = state.teams.map((t) => [
        new T.MeshStandardMaterial({ color: t.color, roughness: 0.38 }),
        new T.MeshStandardMaterial({
          roughness: 0.45,
          map: canvasTexture(256, 256, (g) => {
            g.fillStyle = t.color;
            g.fillRect(0, 0, 256, 256);
            g.strokeStyle = 'rgba(255,255,255,.9)';
            g.lineWidth = 9;
            g.beginPath();
            g.arc(128, 128, 114, 0, 7);
            g.stroke();
            write(g, [...t.name][0], 128, 128, 158, '#ffffff');
          }),
        }),
      ]);
      tokens = state.pieces.map((p, i) => {
        const obj = new T.Group();
        const body = new T.Mesh(discGeo, mats[p.team][0]);
        body.castShadow = body.receiveShadow = true;
        const face = flat(faceGeo, mats[p.team][1], DISC_H - 0.026);
        face.receiveShadow = true;
        const skin = new T.Group(); // 놓일 때 눌리는 부분
        skin.add(body, face);
        obj.add(skin);
        obj.position.copy(spot('READY', 0));
        resize({ obj }, 0);
        pieceLayer.add(obj);
        return { obj, skin, hit: -Infinity, color: state.teams[p.team].color, pos: 'READY', team: p.team, order: i, level: 0, size: 0, end: obj.position.clone(), lift: 0, tweens: [] };
      });
    }

    // ---- 움직임 ----
    let raf = 0;
    let bouncing = [];
    let trailed = -Infinity;
    const HIT_MS = 170;

    // ---- 차례 알리기: 차례인 편의 말이 제자리에서 뛰고, 내려앉을 때 편 색 물결이 퍼진다 ----
    const CALL_MS = 1500, JUMP = 0.3; // 한 번 뛰고 쉬는 시간, 그중 떠 있는 비율
    const rippleGeo = new T.RingGeometry(0.8, 1, 64);
    const ripples = Array.from({ length: 8 }, () => {
      const m = flat(rippleGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }), 0);
      m.visible = false;
      scene.add(m);
      return m;
    });
    function call(t, moving) {
      ripples.forEach((m) => { m.visible = false; });
      badges.children.forEach((b) => { b.position.y = b.userData.y; });
      if (calling < 0 || !el.isConnected) return false;
      if (moving) callStart = t + 250; // 말이 움직이는 동안은 쉰다
      const places = [...new Set(tokens.filter((k) => k.team === calling && k.size && SPOT[k.pos]).map((k) => k.pos))];
      if (moving || !places.length) return false;
      const calm = still();
      places.forEach((pos, n) => {
        const since = t - callStart - n * 130; // 말마다 조금씩 늦게 뛰어 파도처럼 보인다
        const p = since < 0 ? 0 : (since % CALL_MS) / CALL_MS;
        const up = calm || p >= JUMP ? 0 : 0.5 * Math.sin((Math.PI * p) / JUMP);
        const q = (p - JUMP) / 0.14; // 내려앉아 눌리는 동안 0~1
        const squash = calm || q < 0 || q > 1 ? 0 : 0.2 * Math.sin(Math.PI * q);
        tokens.forEach((k) => {
          if (k.team !== calling || k.pos !== pos) return;
          k.skin.position.y += up - squash * k.level * DISC_H;
          k.skin.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
        });
        badges.children.forEach((b) => { if (b.userData.pos === pos) b.position.y += up; });
        if (quiet) return;
        [0, 0.16].forEach((late, i) => {
          const m = ripples[n * 2 + i];
          const w = calm ? 0.3 : (p - JUMP - late) / (1 - JUMP - 0.16);
          if (w <= 0 || w >= 1 || since < 0 || (calm && i)) return;
          m.visible = true;
          m.material.color.set(signal);
          m.material.opacity = calm ? 0.9 : 1 - w * w;
          m.position.set(SPOT[pos][0], PAD + 0.008 + i * 0.003, SPOT[pos][1]);
          m.scale.setScalar(calm ? 0.6 : 0.34 + 0.3 * (1 - (1 - w) * (1 - w)));
        });
      });
      return !calm;
    }
    const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // size: 이 말이 다 움직였을 때의 크기. 0이면 보이지 않는다.
    function resize(k, size) {
      k.obj.visible = size > 0.01;
      k.obj.scale.setScalar(Math.max(size, 0.01));
    }

    function frame() {
      raf = 0;
      const real = performance.now();
      clock += ticked ? Math.min(100, real - ticked) : 0;
      ticked = real;
      const t = clock;
      let active = false, lively = false;
      tokens.forEach((k) => {
        while (k.tweens.length && t >= k.tweens[0].start + k.tweens[0].ms) {
          const done = k.tweens.shift();
          k.obj.position.copy(done.to);
          resize(k, done.grow[1]);
          if (done.land) done.land();
        }
        const hit = (t - k.hit) / HIT_MS;
        const squash = hit < 1 ? 0.3 * Math.sin(Math.PI * Math.max(0, hit)) : 0;
        if (hit < 1) lively = true;
        k.skin.scale.set(1 + squash * 0.35, 1 - squash, 1 + squash * 0.35);
        k.skin.position.y = -squash * k.lift; // 쌓인 말 사이가 벌어지지 않게 한다
        const w = k.tweens[0];
        if (!w) return;
        active = true;
        if (w.leave && t >= w.start) {
          w.leave();
          w.leave = null;
        }
        const p = Math.max(0, (t - w.start) / w.ms);
        k.obj.position.lerpVectors(w.from, w.to, p);
        k.obj.position.y += w.arc * Math.sin(Math.PI * p);
        resize(k, w.grow[0] + (w.grow[1] - w.grow[0]) * p);
        if (w.trail && t - trailed > 22) {
          trailed = t;
          fx.trail(k.obj.position, k.color);
        }
      });
      badges.visible = !active;
      if (call(t, active)) lively = true;
      if (bouncing.length && !still()) {
        active = true;
        bouncing.forEach((o) => { o.position.y = o.userData.y + 0.16 * Math.abs(Math.sin(t / 260)); });
      }
      if (fx.update(t)) lively = true;
      renderer.render(scene, camera);
      if (active || lively) draw();
      else ticked = 0;
    }
    function draw() {
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function settle(k) {
      k.tweens = [];
      k.obj.position.copy(k.end);
      resize(k, k.size);
    }

    // 고른 말을 path를 따라 한 칸씩 옮긴다. 다 놓이면 끝나는 Promise를 돌려준다.
    // ending: 마지막 자리에 놓일 때의 효과(land, stack, carry, capture, die, goal, win)
    function hop(indices, path, ending) {
      if (still()) {
        sound(ending);
        return Promise.resolve();
      }
      dispose(marks);
      bouncing = [];
      const t = clock;
      let landed;
      const finished = new Promise((done) => { landed = done; });
      const movers = indices.map((i) => tokens[i]).sort((a, b) => a.level - b.level);
      // 그 자리에 이미 있는 말의 위에 내려앉는다.
      const below = (c) => tokens.filter((k) => !movers.includes(k) && k.pos === c).length;
      movers.forEach((k, level) => {
        settle(k);
        k.lift = level * DISC_H;
        let from = k.obj.position.clone();
        if (!k.size) from.y = spot('H', below('H')).y; // 새 말은 "출발"에 있는 말 위에서 나온다
        path.forEach((c, i) => {
          const to = spot(c, below(c) + level);
          const out = c === 'GOAL';
          const w = { from, to, arc: out ? 0 : 0.75, start: t + i * (HOP_MS + 50), ms: out ? 460 : HOP_MS, grow: [k.size, out ? 0 : 1] };
          const kind = i === path.length - 1 ? ending : 'step';
          w.land = () => {
            k.hit = clock;
            if (level) return; // 업힌 말은 맨 아래 말과 함께 한 번만 효과를 낸다
            sound(kind, i);
            fx.play(kind, spot(out ? 'H' : c, 0), k.color);
            if (i === path.length - 1) setTimeout(landed, 110);
          };
          if (!level) {
            w.trail = true;
            w.leave = () => sound('jump');
          }
          k.tweens.push(w);
          from = to;
          k.end = to;
          k.size = w.grow[1];
        });
      });
      draw();
      // 화면이 느려도 놓일 때까지 기다린다. 창이 가려져 그리지 않을 때는 시간이 지나면 넘어간다.
      setTimeout(landed, path.length * (HOP_MS + 50) + 1500);
      return finished;
    }

    // 윷·모가 n번째 이어진 것을 말판 가운데서 터뜨려 보여 준다.
    function cheer(n, color) {
      if (still()) return;
      fx.play('cheer', spot('X', 0), color, Math.min(n, 5));
      draw();
    }

    // ---- 상태 보이기 ----
    const targets = []; // 누를 수 있는 곳
    function hitArea(center, rad, height, action, value, isPicked) {
      const m = new T.Mesh(new T.CylinderGeometry(rad, rad, height, 24), new T.MeshBasicMaterial());
      m.visible = false;
      m.position.set(center.x, center.y + height / 2, center.z);
      m.userData = { action, value, picked: isPicked };
      marks.add(m);
      targets.push(m);
    }
    function ring(center, inner, outer) {
      const m = flat(new T.RingGeometry(inner, outer, 56), new T.MeshBasicMaterial({ color: signal }), center.y + 0.012);
      m.position.x = center.x;
      m.position.z = center.z;
      marks.add(m);
    }

    // view: { state, froms: 고를 수 있는 자리, picked: 고른 자리, move: 미리보기 }
    function show(view) {
      const { state, froms, picked, move } = view;
      buildTeams(state);
      signal = state.teams[state.turn].color;
      const team = state.winner === null ? state.turn : -1;
      if (team !== calling) callStart = clock + 250;
      calling = team;
      quiet = !!move;
      arrivals++;
      state.pieces.forEach((p, i) => {
        const k = tokens[i];
        if (k.pos === p.pos) return;
        k.pos = p.pos;
        k.order = arrivals * 100 + k.level;
      });
      const stacks = {};
      tokens.forEach((k) => {
        (stacks[k.pos] = stacks[k.pos] || []).push(k);
      });
      // 새 말을 골랐으면 "출발"에 세워 보인다. 그 자리에 다른 말이 있으면 세우지 않는다.
      const free = !stacks.H && !(move && (move.dest === 'H' || move.dest === 'GOAL'));
      const starter = picked === 'READY' && free ? tokens.find((k) => k.pos === 'READY' && k.team === state.turn) : null;
      const t = clock;
      Object.values(stacks).forEach((list) => {
        list.sort((a, b) => a.order - b.order).forEach((k, level) => {
          k.level = level;
          const to = spot(k.pos, level);
          if (k === starter || (SPOT[k.pos] && picked === k.pos && k.team === state.turn)) to.y += 0.16;
          const size = SPOT[k.pos] || k === starter ? 1 : 0;
          if (to.distanceTo(k.end) < 0.001 && size === k.size) return;
          const grow = [k.obj.visible ? k.obj.scale.x : 0, size];
          k.size = size;
          const from = k.obj.position.clone();
          const far = Math.hypot(to.x - from.x, to.z - from.z);
          k.end = to;
          if (still()) settle(k);
          else {
            const w = { from, to, arc: Math.min(2.2, far * 0.5), start: t, ms: 110 + Math.min(500, far * 90), grow };
            // 다른 자리로 날아간 말은 가볍게 내려앉는다.
            if (far > 0.5) {
              w.land = () => {
                sound('tap');
                fx.play('tap', to, k.color);
              };
            }
            k.tweens = [w];
          }
        });
      });

      dispose(marks);
      dispose(badges);
      targets.length = 0;
      bouncing = [];
      const height = (pos) => (pos === 'READY' ? 1 : (stacks[pos] || []).length) * DISC_H;

      froms.forEach((pos) => {
        if (pos === 'READY' && !free) return;
        const c = spot(pos, 0);
        ring(c, DISC_R + 0.02, DISC_R + (pos === picked ? 0.2 : 0.11));
        if (!move || move.dest !== pos) hitArea(c, DISC_R + 0.08, height(pos) + (pos === picked ? 0.16 : 0), 'pick', pos, pos === picked);
      });
      if (move) {
        move.path.slice(0, -1).forEach((c) => {
          const dot = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.06, 28), new T.MeshBasicMaterial({ color: signal }));
          dot.position.copy(spot(c, 0));
          dot.position.y += 0.03;
          marks.add(dot);
        });
        const dest = move.dest === 'GOAL' ? 'H' : move.dest; // 나는 말은 "출발"을 지나 나간다
        const c = spot(dest, 0);
        const rad = padRadius(dest);
        ring(c, rad - 0.07, rad + 0.08);
        const top = height(dest);
        const shape = new T.Shape([[0, 0], [0.36, 0.4], [0.15, 0.4], [0.15, 0.8], [-0.15, 0.8], [-0.15, 0.4], [-0.36, 0.4]]
          .map(([x, y]) => new T.Vector2(x, y)));
        const arrow = new T.Mesh(
          new T.ExtrudeGeometry(shape, { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }),
          new T.MeshStandardMaterial({ color: signal, emissive: signal, emissiveIntensity: 0.35, roughness: 0.5 }));
        arrow.rotation.x = -TILT; // 카메라를 향해 눕힌다
        arrow.castShadow = true;
        arrow.position.set(c.x, c.y + top + 0.14, c.z);
        arrow.userData.y = arrow.position.y;
        marks.add(arrow);
        bouncing.push(arrow);
        hitArea(c, 0.62, top + 0.9, 'go');
        if (move.dest === 'GOAL') {
          const tag = new T.Sprite(new T.SpriteMaterial({
            depthTest: false, transparent: true,
            map: canvasTexture(256, 128, (g) => {
              g.fillStyle = signal;
              g.beginPath();
              g.roundRect(4, 4, 248, 120, 60);
              g.fill();
              write(g, '나기', 128, 64, 88, '#ffffff');
            }),
          }));
          tag.scale.set(1.2, 0.6, 1);
          tag.position.set(c.x + 1, c.y + top + 0.7, c.z);
          marks.add(tag);
        }
      }
      Object.keys(stacks).forEach((key) => {
        const list = stacks[key];
        if (!SPOT[key] || list.length < 2) return;
        const s = new T.Sprite(new T.SpriteMaterial({
          depthTest: false, transparent: true,
          map: canvasTexture(128, 128, (g) => {
            g.fillStyle = '#ffffff';
            g.strokeStyle = INK;
            g.lineWidth = 5;
            g.beginPath();
            g.arc(64, 64, 56, 0, 7);
            g.fill();
            g.stroke();
            write(g, list.length, 64, 64, 82, INK);
          }),
        }));
        s.scale.setScalar(0.5);
        s.position.copy(spot(key, list.length));
        s.position.x += 0.42;
        s.position.y += 0.16;
        s.userData = { pos: key, y: s.position.y };
        badges.add(s);
      });
      draw();
    }

    // ---- 카메라: 말판이 화면에 꽉 차도록 거리를 맞춘다 ----
    const bounds = [
      [-HALF, 0, -HALF], [HALF, 0, -HALF], [-3.8, 1.3, -3.8], [3.8, 1.3, -3.8],
      [-HALF, FLOOR, HALF], [HALF, FLOOR, HALF],
    ].map((v) => new T.Vector3(...v));
    function fit() {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      // 둥근 테두리에 계단이 보이지 않도록 두 배로 그려서 줄인다. 아주 큰 화면에서는 느려지지 않게 배율을 낮춘다.
      renderer.setPixelRatio(Math.max(1, Math.min(2, Math.sqrt(MAX_PIXELS / (w * h)))));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const extent = (dist, z) => {
        camera.position.set(0, Math.sin(TILT) * dist, z + Math.cos(TILT) * dist);
        camera.lookAt(0, 0, z);
        camera.updateMatrixWorld();
        const p = bounds.map((v) => v.clone().project(camera));
        return { x: Math.max(...p.map((v) => Math.abs(v.x))), lo: Math.min(...p.map((v) => v.y)), hi: Math.max(...p.map((v) => v.y)) };
      };
      let near = 8, far = 80;
      for (let i = 0; i < 24; i++) {
        const dist = (near + far) / 2;
        let z0 = -4, z1 = 6;
        for (let j = 0; j < 16; j++) { // 위아래 여백을 같게
          const e = extent(dist, (z0 + z1) / 2);
          if (e.hi + e.lo > 0) z1 = (z0 + z1) / 2; else z0 = (z0 + z1) / 2;
        }
        const e = extent(dist, (z0 + z1) / 2);
        if (Math.max(e.x, e.hi, -e.lo) > 0.965) near = dist; else far = dist;
      }
      draw();
    }
    new ResizeObserver(fit).observe(el);
    fx.warm(renderer, camera);

    // ---- 누르기 ----
    const ray = new T.Raycaster();
    function under(e) {
      const b = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
      marks.updateMatrixWorld(); // 아직 그려지기 전이어도 정확히 판정한다
      const hits = ray.intersectObjects(targets, false).map((h) => h.object.userData);
      // 고른 말이 바로 뒤의 도착 자리를 가리고 있으면 도착 자리를 누른 것으로 본다.
      if (hits.length && hits[0].picked) return hits.find((h) => h.action === 'go') || hits[0];
      return hits[0] || null;
    }
    renderer.domElement.addEventListener('click', (e) => {
      const hit = under(e);
      if (hit) on(hit.action, hit.value);
    });
    renderer.domElement.addEventListener('pointermove', (e) => {
      renderer.domElement.style.cursor = under(e) ? 'pointer' : '';
    });

    // 시험용: 자리의 화면 좌표
    function locate(pos) {
      const v = spot(pos, 0).project(camera);
      const b = renderer.domElement.getBoundingClientRect();
      return [b.left + ((v.x + 1) / 2) * b.width, b.top + ((1 - v.y) / 2) * b.height];
    }

    return { el, show, hop, cheer, locate, effects: fx.count, tokens: () => tokens.map((k) => ({ pos: k.pos, level: k.level, size: k.size, end: k.end.toArray(), at: k.obj.position.toArray() })) };
  }

  root.Board3D = { create, SPOT };
})(window);
