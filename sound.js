// 효과음. 음원 파일 없이 Web Audio로 그때그때 만들어 인터넷 없이도 난다.
(function (root) {
  'use strict';
  const Ctx = root.AudioContext || root.webkitAudioContext;
  let ctx = null;
  let out = null;
  let hiss = null; // 잡음 1초
  let muted = false;

  // 브라우저는 사용자가 누른 뒤에만 소리를 허용하므로, 누를 때마다 부른다.
  function unlock() {
    if (!Ctx || muted) return;
    try {
      if (!ctx) {
        ctx = new Ctx();
        const limiter = ctx.createDynamicsCompressor();
        out = ctx.createGain();
        out.gain.value = 1.3;
        out.connect(limiter).connect(ctx.destination);
        hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = hiss.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) { ctx = null; /* 소리를 낼 수 없어도 게임은 계속한다 */ }
  }

  // node의 소리를 attack초 동안 키웠다가 at + dur까지 줄인다.
  function shape(node, at, dur, volume, attack) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    node.connect(g).connect(out);
  }
  function tone(type, from, to, delay, dur, volume) {
    const at = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    shape(o, at, dur, volume, 0.004);
    o.start(at);
    o.stop(at + dur + 0.02);
  }
  function noise(from, to, q, dur, volume, attack) {
    const at = ctx.currentTime;
    const n = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    n.buffer = hiss;
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    shape(n.connect(f), at, dur, volume, attack);
    n.start(at, Math.random() * 0.4);
    n.stop(at + dur + 0.02);
  }

  // 나무끼리 부딪는 소리
  function knock(pitch, volume) {
    tone('sine', pitch, pitch * 0.82, 0, 0.11, volume);
    tone('sine', pitch * 2.7, pitch * 2.4, 0, 0.045, volume * 0.45);
    noise(pitch * 5, pitch * 3, 1.2, 0.035, volume * 0.8, 0.001);
  }
  function thud(volume) {
    knock(230, volume);
    tone('sine', 140, 55, 0, 0.2, volume);
  }
  function chime(notes, delay, gap, volume) {
    notes.forEach((hz, i) => {
      const last = i === notes.length - 1;
      tone('triangle', hz, hz, delay + i * gap, last ? 0.6 : 0.28, volume);
      tone('sine', hz * 2, hz * 2, delay + i * gap, last ? 0.4 : 0.16, volume * 0.3);
    });
  }

  // 솔 라 도 레 미의 다섯 음만 쓴다.
  const G4 = 392, C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5;
  const cues = {
    jump() { noise(500, 1500, 1.1, 0.16, 0.6, 0.05); },
    step(n) { knock(400 * Math.pow(1.09, n), 0.4); }, // 나아갈수록 높아진다
    tap() { knock(330, 0.25); },
    land() { thud(0.8); },
    stack() { thud(0.7); chime([C5, G5], 0.06, 0.09, 0.25); },
    capture() {
      thud(1);
      noise(2600, 500, 0.7, 0.28, 0.7, 0.002);
      chime([G4, C5, E5, G5], 0.12, 0.07, 0.3);
    },
    die() {
      thud(0.7);
      tone('triangle', 420, 70, 0.08, 0.75, 0.4);
      noise(700, 120, 0.8, 0.7, 0.35, 0.05);
    },
    goal() { thud(0.6); chime([C5, D5, E5, G5, C6], 0.05, 0.085, 0.28); },
    win() { thud(0.8); chime([G4, C5, E5, G5, E5, G5, A5, C6], 0.05, 0.13, 0.32); },
  };
  cues.carry = cues.stack;

  // 윷가락이 바닥에 흩어지는 소리
  cues.toss = () => [0, 0.05, 0.085, 0.15].forEach((d, i) => tone('sine', [520, 610, 470, 560][i], 400, d, 0.06, 0.35));
  const lift = (n) => Math.pow(2, (Math.min(n, 7) - 1) / 6); // 한 번 이어질 때마다 온음씩 높아진다
  function drum(pitch, delay, volume) {
    tone('sine', pitch, pitch * 0.5, delay, 0.16, volume);
    tone('triangle', pitch * 2.2, pitch * 1.4, delay, 0.05, volume * 0.4);
  }
  // 윷·모가 n번째 이어졌을 때: 점점 높고 길어지는 가락 뒤에 점점 빨라지는 북소리
  cues.cheer = (n) => {
    const k = lift(n), notes = [G4, C5, D5, E5, G5, A5, C6].slice(0, 3 + Math.min(n, 4));
    cues.toss();
    chime(notes.map((hz) => hz * k), 0.1, 0.08, 0.3);
    const beats = 6 + 3 * Math.min(n, 5);
    let at = 0.25 + notes.length * 0.08;
    for (let i = 0; i < beats; i++) {
      const p = i / beats;
      drum(120 * k * (1 + p * 0.5), at, 0.2 + 0.5 * p);
      at += 0.2 - 0.13 * p;
    }
  };
  // 이어지던 윷·모가 끝났을 때
  cues.resolve = (n) => {
    cues.toss();
    chime([G5, E5, C5].map((hz) => hz * lift(n)), 0.15, 0.1, 0.25);
  };
  cues.beat = (n) => {
    drum(90 * lift(n), 0, 0.45);
    drum(80 * lift(n), 0.16, 0.3);
  };

  // 다음 결과를 기다리는 동안의 두근거림. n이 클수록 빠르고, 0이면 멈춘다.
  let timer = 0;
  function tension(n) {
    clearTimeout(timer);
    if (!n) return;
    const gap = Math.max(420, 1150 - 170 * n);
    let left = Math.round(15000 / gap); // 오래 걸리면 조용해진다
    const next = () => {
      play('beat', n);
      if (--left > 0) timer = setTimeout(next, gap);
    };
    timer = setTimeout(next, 2600);
  }

  const last = {};
  function play(name, n) {
    if (muted || !ctx || ctx.state !== 'running') return;
    // 쌓인 말이 한꺼번에 내려앉을 때 같은 소리가 겹쳐 커지지 않게 한다.
    if (ctx.currentTime - last[name] < 0.04) return;
    last[name] = ctx.currentTime;
    cues[name](n || 0);
  }

  root.Sound = {
    unlock, play, tension,
    get muted() { return muted; },
    set muted(v) { muted = !!v; },
  };
})(window);
