// 말이 움직이고 놓일 때의 시각 효과: 바닥에 퍼지는 물결, 튀는 알갱이, 흔들림.
(function (root) {
  'use strict';
  const T = root.THREE;

  const MAX = 420; // 한 번에 그리는 알갱이 수
  const DUST = '#f6f1e6', SMOKE = '#3a3d45';
  const PARTY = ['#c2412d', '#2f527d', '#4c6e50', '#a9761a', '#f6f1e6', '#ffffff'];
  const rand = (a, b) => a + Math.random() * (b - a);

  // clock: 지금 시각(ms)을 돌려주는 함수
  function create(scene, clock) {
    const grains = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial(), MAX);
    grains.frustumCulled = false;
    const color = new T.Color();
    for (let i = 0; i < MAX; i++) grains.setColorAt(i, color);
    grains.count = 0;
    scene.add(grains);
    const ringGeo = new T.RingGeometry(0.86, 1, 64);

    // 물결의 재질은 버리지 않고 돌려 쓴다. 새로 만들면 셰이더를 다시 준비하느라 화면이 멈칫한다.
    const spare = [0, 1, 2, 3].map(() => {
      const m = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      return m;
    });

    let bits = [];
    let waves = [];
    let shake = null;

    function wave(at, tint, to, ms, delay) {
      const m = spare.pop();
      if (!m) return;
      m.material.color.set(tint);
      m.position.set(at.x, at.y + 0.03, at.z);
      waves.push({ m, to, ms, start: clock() + (delay || 0) });
    }

    // o: n 개수, tints 색, out 옆으로 퍼지는 빠르기, up 위로 솟는 빠르기, g 중력, size 크기, ms 시간, chip 납작한 색종이
    function burst(at, o) {
      for (let i = 0; i < o.n && bits.length < MAX; i++) {
        const a = rand(0, Math.PI * 2), out = o.out * rand(0.45, 1);
        bits.push({
          x: at.x + Math.cos(a) * 0.3, y: at.y + 0.06, z: at.z + Math.sin(a) * 0.3, floor: at.y + 0.03,
          vx: Math.cos(a) * out, vy: o.up * rand(0.4, 1), vz: Math.sin(a) * out,
          g: o.g, size: o.size * rand(0.6, 1.2), chip: o.chip, spin: rand(4, 12),
          color: new T.Color(o.tints[i % o.tints.length]),
          start: clock() + (o.delay || 0), ms: o.ms * rand(0.7, 1),
        });
      }
    }
    const confetti = (at, n, delay) => burst(at, { n, tints: PARTY, out: 2.6, up: 7.5, g: 9, size: 0.1, ms: 1500, chip: true, delay });

    // at: 말이 닿은 곳, team: 편의 색
    const kinds = {
      step(at, team) {
        wave(at, team, 0.72, 260);
        burst(at, { n: 6, tints: [DUST], out: 1.6, up: 1.3, g: 6, size: 0.06, ms: 320 });
      },
      tap(at) {
        burst(at, { n: 5, tints: [DUST], out: 1.3, up: 1, g: 6, size: 0.05, ms: 300 });
      },
      land(at, team) {
        wave(at, team, 1.15, 420);
        burst(at, { n: 20, tints: [DUST, DUST, team], out: 2.5, up: 2.4, g: 8, size: 0.08, ms: 560 });
      },
      stack(at, team) {
        wave(at, team, 1.1, 420);
        wave(at, '#ffffff', 1.4, 520, 110);
        burst(at, { n: 26, tints: [team, '#ffffff'], out: 1.2, up: 4.6, g: 8, size: 0.075, ms: 850 });
      },
      capture(at, team) {
        wave(at, '#ffffff', 1.6, 420);
        wave(at, team, 2.3, 620, 80);
        burst(at, { n: 54, tints: [team, '#ffffff', team], out: 5.2, up: 5, g: 10, size: 0.1, ms: 800 });
        shake = { start: clock(), ms: 320 };
      },
      die(at) {
        wave(at, SMOKE, 1.3, 600);
        burst(at, { n: 34, tints: [SMOKE, '#6b6f79', '#22252c'], out: 0.8, up: 1.7, g: -0.6, size: 0.16, ms: 1100 });
      },
      goal(at, team) {
        wave(at, team, 1.3, 500);
        confetti(at, 60);
      },
      win(at, team) {
        wave(at, team, 1.6, 600);
        confetti(at, 110);
        confetti({ x: -2.6, y: 0.1, z: 0.5 }, 110, 260);
        confetti({ x: 2.6, y: 0.1, z: -0.5 }, 110, 520);
      },
    };
    kinds.carry = kinds.stack;
    // 윷·모가 n번째 이어졌을 때. 횟수가 늘수록 크고 편의 색이 짙어진다.
    kinds.cheer = (at, team, n) => {
      const hot = [1, 2, 3, 4, 5].map((k) => `#${new T.Color('#ffffff').lerp(new T.Color(team), 0.2 + 0.16 * k).getHexString()}`);
      const tints = hot.slice(Math.max(0, n - 3), n).concat('#ffffff');
      for (let i = 0; i < Math.min(n, 4); i++) wave(at, hot[Math.min(n, 5) - 1], 2 + n * 0.7, 700, i * 150);
      burst(at, { n: 24 + 24 * n, tints, out: 1.8 + n * 0.6, up: 4.5 + n * 0.7, g: 8, size: 0.08 + n * 0.008, ms: 1200 });
      if (n < 2) return;
      [[-3.8, -3.8], [3.8, -3.8], [3.8, 3.8], [-3.8, 3.8]].forEach(([x, z], i) =>
        burst({ x, y: at.y, z }, { n: 8 * n, tints, out: 0.9, up: 4 + n * 0.6, g: 7, size: 0.09, ms: 1200, delay: 200 + i * 110 }));
      if (n > 2) shake = { start: clock(), ms: 200 + 80 * n };
    };

    // 뛰는 말 뒤에 남는 자국
    function trail(at, team) {
      if (bits.length >= MAX) return;
      bits.push({
        x: at.x + rand(-0.16, 0.16), y: at.y + 0.1, z: at.z + rand(-0.16, 0.16), floor: -9,
        vx: 0, vy: 0, vz: 0, g: 0, size: rand(0.06, 0.12), spin: 0,
        color: new T.Color(team), start: clock(), ms: 340,
      });
    }

    const pose = new T.Object3D();
    // 시각 t의 모습으로 맞춘다. 아직 움직이는 효과가 있으면 true.
    function update(t) {
      waves = waves.filter((w) => {
        const p = (t - w.start) / w.ms;
        if (p >= 1) {
          w.m.visible = false;
          spare.push(w.m);
          return false;
        }
        w.m.visible = p >= 0;
        const q = Math.max(0, p);
        w.m.scale.setScalar(0.4 + (w.to - 0.4) * (1 - (1 - q) * (1 - q)));
        w.m.material.opacity = 0.85 * (1 - q);
        return true;
      });
      bits = bits.filter((b) => t < b.start + b.ms);
      let n = 0;
      bits.forEach((b) => {
        if (t < b.start) return;
        const s = (t - b.start) / 1000, p = (t - b.start) / b.ms;
        const size = b.size * (1 - p * p);
        pose.position.set(b.x + b.vx * s, Math.max(b.floor, b.y + b.vy * s - b.g * s * s / 2), b.z + b.vz * s);
        pose.rotation.set(b.spin * s, b.spin * s * 0.6, 0);
        pose.scale.set(size, b.chip ? size * 0.15 : size, size);
        pose.updateMatrix();
        grains.setMatrixAt(n, pose.matrix);
        grains.setColorAt(n, b.color);
        n++;
      });
      grains.count = n;
      grains.instanceMatrix.needsUpdate = true;
      grains.instanceColor.needsUpdate = true;
      if (shake) {
        const p = (t - shake.start) / shake.ms;
        if (p >= 1) shake = null;
        scene.position.y = shake ? -0.13 * (1 - p) * Math.sin(p * Math.PI * 5) : 0;
      }
      return !!(waves.length || bits.length || shake);
    }

    // 처음 쓸 때 멈칫하지 않도록 셰이더를 미리 준비한다.
    function warm(renderer, camera) {
      spare.forEach((m) => { m.visible = true; });
      renderer.compile(scene, camera);
      spare.forEach((m) => { m.visible = false; });
    }

    return { trail, update, warm, play: (kind, at, team, n) => kinds[kind](at, team, n), count: () => bits.length + waves.length };
  }

  root.Effects = { create };
})(window);
