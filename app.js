// 화면. 규칙 판단은 모두 rules.js(Yoot)에 맡긴다.
(function () {
  'use strict';
  const Y = window.Yoot;
  const app = document.getElementById('app');
  const GAME_KEY = 'yoot.game';
  const TEAMS_KEY = 'yoot.teams';
  const MUTE_KEY = 'yoot.mute';
  const COLORS = [
    ['빨강', '#c2412d'], ['파랑', '#2f527d'], ['초록', '#4c6e50'],
    ['자주', '#7b3f5c'], ['황토', '#a9761a'], ['먹색', '#3b3f42'],
  ];
  // 예전에 저장한 편의 색을 지금 색으로 바꾼다.
  const OLD_COLORS = ['#c4302b', '#1f62b5', '#23784a', '#7a3a93', '#b85a00', '#2b2b2b'];
  const recolor = (t) => {
    const i = OLD_COLORS.indexOf(t.color);
    if (i >= 0) t.color = COLORS[i][1];
  };
  const RESULTS = ['도', '개', '걸', '윷', '모', '빽도', '낙'];
  // 차례인 편의 테두리를 도는 빛줄기 두 개. 빛점 여덟 개가 꼬리를 물고 이어져 모서리도 따라 꺾인다.
  const BEAM = `<span class="beam">${[0, 1].map((k) => [7, 6, 5, 4, 3, 2, 1, 0].map((n) =>
    `<i style="--k:${k};--n:${n}"></i>`).join('')).join('')}</span>`;

  // ---- 저장 ----
  function load(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장할 수 없어도 게임은 계속한다 */ }
  }

  window.Sound.muted = load(MUTE_KEY) === true;

  // ---- 화면 상태 ----
  // history: 게임 시작부터 지금까지의 상태. 되돌리기는 마지막 상태를 버린다.
  let history = load(GAME_KEY);
  if (!Array.isArray(history) || !history.length || !history[0].pieces) history = [];
  history.forEach((s) => s.teams.forEach(recolor));
  let screen = 'setup';
  let chosen = null; // 고른 결과의 번호
  let picked = null; // 고른 말의 자리
  let busy = false;  // 말이 움직이는 중
  let menu = false;  // 시스템 메뉴가 열려 있는지
  let drawn = 0;     // 마지막으로 그린 상태의 번호. 새 단계의 입력창만 튀어나오게 한다.

  let teams = load(TEAMS_KEY);
  if (!Array.isArray(teams) || teams.length < 2 || teams.length > 4) {
    teams = [0, 1].map((i) => ({ name: '', color: COLORS[i][1] }));
  }
  teams.forEach(recolor);

  const now = () => history[history.length - 1];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const count = (s, team, pos) => s.pieces.filter((p) => p.team === team && p.pos === pos).length;

  // 윷·모가 연달아 나와 한 번 더 던져야 하면 그 연속 횟수, 아니면 0
  function streak() {
    if (now().winner !== null || now().throws < 1) return 0;
    let n = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      const events = history[i].events;
      if (events.some((e) => e.type === 'turn')) return n;
      const thrown = events.find((e) => e.type === 'throw');
      if (thrown && thrown.result !== '윷' && thrown.result !== '모') return n;
      if (thrown) n++;
    }
    return n;
  }

  // ---- 3D 말판 ----
  // 화면을 다시 그려도 3D 장면은 하나를 계속 쓴다.
  let board = null;
  function getBoard() {
    if (!board) {
      board = window.Board3D.create((action, value) => run({ dataset: { act: action, v: value } }), window.Sound.play);
      window.yootBoard = board;
    }
    return board;
  }

  // 자리의 전통 이름. 화면 낭독기와 키보드용 버튼에 쓴다.
  const PLACE = { X: '방', GOAL: '나기' };
  [['A', ['도', '개', '걸', '윷', '모']], ['B', ['뒷도', '뒷개', '뒷걸', '뒷윷', '뒷모']],
    ['C', ['찌도', '찌개', '찌걸', '찌윷', '찌모']], ['D', ['날도', '날개', '날걸', '날윷']],
    ['E', ['모도', '모개', '속윷', '속모']], ['F', ['뒷모도', '뒷모개', '사려', '안찌']]]
    .forEach(([row, names]) => names.forEach((n, i) => { PLACE[row + (i + 1)] = n; }));
  PLACE.H = '참먹이';

  // ---- 시작 화면 ----
  function setupView() {
    const rows = teams.map((t, i) => `
      <li>
        <span class="order">${i + 1}</span>
        <input data-name="${i}" maxlength="10" value="${esc(t.name)}" placeholder="${i + 1}편" aria-label="${i + 1}번째 편 이름">
        <span class="swatches">${COLORS.map(([label, c]) => `
          <button data-act="color" data-i="${i}" data-v="${c}" style="--c:${c}" aria-label="${label}"
            aria-pressed="${t.color === c}" ${teams.some((o) => o !== t && o.color === c) ? 'disabled' : ''}><i></i></button>`).join('')}
        </span>
        <span class="shift">
          <button data-act="up" data-i="${i}" aria-label="순서 앞으로" ${i ? '' : 'disabled'}>▲</button>
          <button data-act="down" data-i="${i}" aria-label="순서 뒤로" ${i < teams.length - 1 ? '' : 'disabled'}>▼</button>
        </span>
      </li>`).join('');
    const resume = history.length && now().winner === null ? `
      <div class="resume">
        <p>진행 중인 게임이 있습니다. ${now().teams.map((t) => esc(t.name)).join(', ')}</p>
        <button class="main" data-act="resume">이어하기</button>
      </div>` : '';
    return `<section class="setup">
      <h1>윷놀이 말판</h1>
      ${resume}
      <div class="counts"><span>몇 편으로 할까요?</span>${[2, 3, 4].map((n) =>
        `<button data-act="count" data-v="${n}" aria-pressed="${teams.length === n}">${n}편</button>`).join('')}</div>
      <div>
        <ol class="entries">${rows}</ol>
        <p>맨 위의 편이 먼저 던집니다.</p>
      </div>
      <button class="main" data-act="start">게임 시작</button>
    </section>`;
  }

  // ---- 게임 화면 ----
  function sticks(result) {
    // 젖혀진(평평한 면) 윷가락 수가 곧 결과이다. 모는 0개.
    const flat = { 도: 1, 개: 2, 걸: 3, 윷: 4, 모: 0, 빽도: 1 }[result];
    let out = '';
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 19;
      const up = i < flat;
      const tilt = result === '낙' ? `rotate(${[-28, 14, 40, -12][i]} ${x + 7} 30)` : '';
      out += `<g transform="${tilt}"><rect x="${x}" y="3" width="14" height="54" rx="7" fill="${up ? '#f6f1e6' : '#7b705f'}" stroke="#4b453c" stroke-width="1.4"/>`;
      if (!up) out += [17, 30, 43].map((y) =>
        `<path d="M${x + 4} ${y - 3}l6 6m0-6l-6 6" stroke="#f6f1e6" stroke-width="1.8"/>`).join('');
      if (up && result === '빽도') out += `<circle cx="${x + 7}" cy="30" r="4.5" fill="#4b453c"/>`;
      out += '</g>';
    }
    return `<svg viewBox="0 0 77 60" aria-hidden="true">${out}</svg>`;
  }

  // 지금 할 수 있는 모든 수. 결과마다 옮길 수 있는 말을 하나씩 짝짓는다.
  function options() {
    const s = now();
    if (s.winner !== null || s.throws > 0) return [];
    const out = [];
    s.results.forEach((result, i) => {
      if (s.results.indexOf(result) < i) return; // 같은 결과는 한 번만
      Y.sources(s, i).forEach((from) => {
        out.push({ i, result, from, move: Y.preview(s, i, from), events: Y.move(s, i, from).events });
      });
    });
    return out;
  }

  function selection() {
    const s = now();
    const froms = [...new Set(options().map((o) => o.from))];
    const move = chosen !== null && picked ? Y.preview(s, chosen, picked) : null;
    return { state: s, froms, picked, move };
  }

  // 말이 가는 길을 보여 주는 작은 말판
  const SPOT = window.Board3D.SPOT;
  const DOTS = Object.values(SPOT).map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".42"/>`).join('');
  function map(o) {
    const start = SPOT[o.from] || SPOT.H;
    const out = o.move.dest === 'GOAL';
    const path = o.move.path.filter((c) => SPOT[c]).map((c) => SPOT[c]);
    if (out) path.push([-5.2, 5.2]);
    const [x, y] = path[path.length - 1];
    return `<svg class="map" viewBox="-5.8 -4.8 10.6 10.6" aria-hidden="true"><g>${DOTS}</g>
      <polyline points="${[start, ...path].map((p) => p.join()).join(' ')}"/>
      <circle class="from" cx="${start[0]}" cy="${start[1]}" r=".75"/><circle class="to" cx="${x}" cy="${y}" r="1.15"/></svg>`;
  }

  function optionButton(o) {
    const s = now();
    const n = o.from === 'READY' ? 1 : count(s, s.turn, o.from);
    const title = o.from === 'READY' ? '새 말 출발' : n > 1 ? `업은 말 ${n}개 옮기기` : '말 옮기기';
    const has = (type) => o.events.find((e) => e.type === type);
    const effects = [];
    const caught = has('capture');
    if (caught) effects.push(`${s.teams[caught.victim].name} 말 ${caught.count}개 잡기`);
    if (has('stack') || has('carry')) effects.push('업기');
    if (has('goal')) effects.push(has('win') ? '나고 승리' : '나기');
    if (has('die')) effects.push('죽음');
    const bonus = caught && caught.bonus;
    const label = [o.result, title, o.from === 'READY' ? '' : `${PLACE[o.from]}에서`, `${PLACE[o.move.dest]}까지`, ...effects, bonus ? '한 번 더 던지기' : '']
      .filter(Boolean).join(', ');
    return `<button class="option" data-act="move" data-v="${o.i}:${o.from}" aria-label="${esc(label)}"
      aria-pressed="${chosen === o.i && picked === o.from}">
      <strong>${o.result}</strong>${map(o)}
      <span><b>${title}</b>${effects.length ? `<small>${esc(effects.join(', '))}</small>` : ''}</span>
      ${bonus ? '<em>+1 던지기</em>' : ''}</button>`;
  }

  function hint(s, pv) {
    if (s.winner !== null) return '게임이 끝났습니다.';
    if (streak()) return `${s.results[s.results.length - 1]}! 한 번 더 던지고 결과를 누르세요.`;
    if (s.throws > 0) {
      return s.events.some((e) => e.type === 'turn') || history.length === 1
        ? '윷을 던지고 나온 결과를 누르세요.' : '한 번 더 던지고 결과를 누르세요.';
    }
    if (!pv) return '옮길 방법을 고르세요.';
    if (options().length === 1) return '방법이 하나뿐이라 바로 옮깁니다.';
    if (pv.dest === 'GOAL') return '"나기" 화살표를 누르면 말이 납니다.';
    if (pv.dies) return '표시된 자리로 가면 말이 죽습니다.';
    if (pv.captures) return '표시된 자리의 상대 말을 잡습니다.';
    if (pv.carries) return '대기 중인 말 1개를 업습니다.';
    if (pv.stacks) return '표시된 자리의 우리 말을 업습니다.';
    return '표시된 자리를 누르면 움직입니다.';
  }

  function news(s) {
    const name = (i) => s.teams[i].name;
    return s.events.map((e) => {
      switch (e.type) {
        case 'throw': return `${name(e.team)}: ${e.result}`;
        case 'capture': return `${name(e.team)}: ${name(e.victim)} 말 ${e.count}개를 잡았습니다.` + (e.bonus ? ' 한 번 더 던집니다.' : '');
        case 'stack': return `${name(e.team)}: 우리 말을 업었습니다.`;
        case 'carry': return `${name(e.team)}: 대기 중인 말 1개를 업었습니다.`;
        case 'die': return `${name(e.team)}: 말 ${e.count}개가 죽었습니다.`;
        case 'goal': return `${name(e.team)}: 말 ${e.count}개가 났습니다.`;
        case 'discard': return '움직일 말이 없어 빽도는 버립니다.';
        default: return '';
      }
    }).filter(Boolean).join(' ');
  }

  function gameView() {
    const s = now();
    const over = s.winner !== null;
    const pv = selection().move;
    const team = s.teams[s.turn];
    const throwing = s.throws > 0 && !over;
    const run = streak();
    const heat = Math.min(run, 5);

    const enter = drawn === history.length ? '' : ' enter';
    drawn = history.length;
    const each = s.pieces.length / s.teams.length;
    const rows = s.teams.map((t, i) => {
      const goal = count(s, i, 'GOAL');
      const e = enter && s.events.find((v) => v.type === 'goal' && v.team === i);
      const fresh = goal - (e ? e.count : 0); // 이 번호부터는 방금 난 말
      const slots = Array.from({ length: each }, (_, n) => `<i class="${n < goal ? 'in' : ''}${n < goal && n >= fresh ? ' new' : ''}"></i>`).join('');
      const on = i === s.turn && !over;
      return `<li class="${on ? 'on' : ''}" style="--c:${t.color}" ${on ? 'aria-current="true"' : ''}>
        ${on ? `<span class="glow">${BEAM}</span>${BEAM}` : ''}
        <b>${esc(t.name)}</b>
        <span class="slots" role="img" aria-label="난 말 ${goal}개">${slots}</span>
        <strong aria-hidden="true">${goal}</strong>
      </li>`;
    }).join('');
    // 조작판에는 지금 단계에 필요한 것만 띄운다.
    const won = over ? `<div class="won"><h1>${esc(s.teams[s.winner].name)} 승리</h1>
        <button class="main" data-act="again">한 판 더</button></div>` : '';
    const input = throwing ? `
      <div class="input${enter}">
        <p class="cheer">${run > 1 ? `${run}번 연속${'!'.repeat(Math.min(run - 1, 3))}` : run ? '한 번 더!' : '나온 결과'}</p>
        <div class="throws">${RESULTS.map((r) =>
          `<button data-act="throw" data-v="${r}">${sticks(r)}${r}</button>`).join('')}</div>
      </div>` : '';
    const saved = throwing && s.results.length ? `<p class="saved">모은 결과 <b>${s.results.join(', ')}</b></p>` : '';
    const list = options();
    const stuck = !throwing && !over && s.results.some((r) => !Y.usable(s, r));
    const choices = list.length ? `
      <div class="choices${list.length > 6 ? ' many dense' : list.length > 5 ? ' many' : ''}${enter}">${list.map(optionButton).join('')}
        ${stuck ? '<p>빽도는 말판 위에 말이 있어야 쓸 수 있습니다.</p>' : ''}</div>` : '';

    return `<section class="game" ${heat ? `data-heat="${heat}"` : ''} style="--heat:${heat};--c:${team.color}">
      <header class="bar">
        <div>${over ? '' : `<h1 class="now">${esc(team.name)} 차례</h1>`}</div>
        <p class="hint" role="status">${hint(s, pv)}</p>
        <div class="menu">
          <button class="icon" data-act="menu" aria-label="메뉴" aria-expanded="${menu}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>
          ${menu ? `<div class="items">
            <button data-act="undo" ${history.length > 1 ? '' : 'disabled'}>되돌리기</button>
            <button data-act="mute">${window.Sound.muted ? '소리 켜기' : '소리 끄기'}</button>
            <button data-act="full">${document.fullscreenElement ? '전체 화면 끝내기' : '전체 화면'}</button>
            <button data-act="new">새 게임</button>
          </div>` : ''}
        </div>
      </header>
      <div class="board"></div>
      <aside class="side">
        <section class="score" aria-label="난 말">
          <h2>난 말</h2>
          <ul style="--at:-${Math.round(performance.now() % 3600)}ms">${rows}</ul>
        </section>
        ${won}
        <p class="news" role="status">${esc(news(s))}</p>
        ${input}
        ${saved}
        ${choices}
      </aside>
    </section>`;
  }

  // ---- 그리기 ----
  function render() {
    const f = document.activeElement;
    const key = f && f.dataset && f.dataset.act ? [f.dataset.act, f.dataset.v, f.dataset.i] : null;
    const old = app.querySelector('.side');
    const top = old ? old.scrollTop : 0;
    if (screen === 'setup' || !streak()) window.Sound.tension(0);
    app.innerHTML = screen === 'setup' ? setupView() : gameView();
    if (screen === 'game') {
      try {
        const b = getBoard();
        app.querySelector('.board').prepend(b.el);
        b.show(selection());
      } catch (e) {
        console.error(e);
        app.querySelector('.board').insertAdjacentHTML('beforeend',
          '<p class="no3d">이 브라우저에서는 3D 말판을 그릴 수 없습니다. 최신 Chrome이나 Edge로 열어 주세요.</p>');
      }
    }
    const side = app.querySelector('.side');
    if (side) side.scrollTop = top;
    if (key) {
      const same = [...app.querySelectorAll('[data-act]')].find((el) =>
        el.dataset.act === key[0] && el.dataset.v === key[1] && el.dataset.i === key[2]);
      if (same) same.focus({ preventScroll: true });
    }
  }

  // 할 수 있는 것이 하나뿐이면 미리 골라 둔다.
  function autoSelect() {
    const list = options();
    chosen = list.length === 1 ? list[0].i : null;
    picked = list.length === 1 ? list[0].from : null;
  }

  function commit(state) {
    history.push(state);
    store(GAME_KEY, history);
    autoSelect();
  }

  // 고른 말이 길을 따라 뛰어가는 것을 보여 준다.
  async function animate(s, pv, next) {
    if (!board) return;
    const mine = s.pieces.map((p, i) => i).filter((i) => s.pieces[i].team === s.turn && s.pieces[i].pos === pv.from);
    // 여러 일이 겹치면 앞에 적은 것을 보여 준다.
    const ending = ['win', 'goal', 'die', 'capture', 'stack', 'carry'].find((type) => next.events.some((e) => e.type === type)) || 'land';
    await board.hop(pv.from === 'READY' ? mine.slice(0, 1) : mine, pv.path, ending);
  }

  async function go() {
    const s = now();
    const pv = Y.preview(s, chosen, picked);
    if (!pv) return;
    busy = true;
    try {
      const next = Y.move(s, chosen, picked);
      await animate(s, pv, next);
      commit(next);
    } finally {
      busy = false;
    }
    render();
  }

  // 할 수 있는 것이 하나뿐이면 길을 잠깐 보여 주고 바로 옮긴다.
  const SHOW_MS = 700;
  async function autoplay() {
    while (screen === 'game' && options().length === 1) {
      autoSelect();
      busy = true;
      try {
        await new Promise((done) => setTimeout(done, SHOW_MS));
      } finally {
        busy = false;
      }
      await go();
    }
  }

  function begin(list) {
    history = [];
    commit(Y.newGame(list));
    screen = 'game';
  }

  function ask(text, yes) {
    const box = document.getElementById('ask');
    document.getElementById('ask-text').textContent = text;
    document.getElementById('ask-yes').textContent = yes;
    box.returnValue = 'no';
    box.showModal();
    return new Promise((done) => {
      box.addEventListener('close', () => done(box.returnValue === 'yes'), { once: true });
    });
  }

  const unfinished = () => history.length > 0 && now().winner === null;

  const actions = {
    count(d) {
      const n = Number(d.v);
      while (teams.length < n) {
        const free = COLORS.find(([, c]) => !teams.some((t) => t.color === c));
        teams.push({ name: '', color: free[1] });
      }
      teams.length = n;
    },
    color(d) { teams[d.i].color = d.v; },
    up(d) { const i = Number(d.i); teams.splice(i - 1, 0, teams.splice(i, 1)[0]); },
    down(d) { const i = Number(d.i); teams.splice(i + 1, 0, teams.splice(i, 1)[0]); },
    resume() { screen = 'game'; autoSelect(); },
    async start() {
      if (unfinished() && !await ask('진행 중인 게임을 지우고 새로 시작할까요?', '새로 시작')) return;
      store(TEAMS_KEY, teams);
      begin(teams.map((t, i) => ({ name: t.name.trim() || `${i + 1}편`, color: t.color })));
    },
    throw(d) {
      const before = streak();
      commit(Y.addThrow(now(), d.v));
      const run = streak();
      if (run) { // 연속될수록 소리는 높고 빨라지고 화면 효과는 커진다
        window.Sound.play('cheer', run);
        window.Sound.tension(run);
        if (board) board.cheer(run, now().teams[now().turn].color);
      } else {
        window.Sound.play(before && d.v !== '낙' ? 'resolve' : 'toss', before);
      }
    },
    menu() { menu = !menu; },
    // 말판의 말을 누르면 그 말로 할 수 있는 수를 차례로 골라 보여 준다.
    pick(d) {
      const list = options().filter((o) => o.from === d.v);
      const next = list[(picked === d.v ? list.findIndex((o) => o.i === chosen) + 1 : 0) % list.length];
      chosen = next.i;
      picked = next.from;
    },
    move(d) {
      select(d.v);
      return go();
    },
    go,
    undo() {
      if (history.length < 2) return;
      // 저절로 옮긴 수는 건너뛴다. 거기서 멈추면 다시 저절로 옮겨져 되돌릴 수 없다.
      do history.pop(); while (history.length > 1 && options().length === 1);
      store(GAME_KEY, history);
      autoSelect();
    },
    async new() {
      if (unfinished() && !await ask('진행 중인 게임을 지우고 새 게임을 준비할까요?', '게임 지우기')) return;
      history = [];
      store(GAME_KEY, history);
      screen = 'setup';
    },
    async full() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch (e) { /* 전체 화면을 지원하지 않는 브라우저 */ }
    },
    mute() {
      window.Sound.muted = !window.Sound.muted;
      store(MUTE_KEY, window.Sound.muted);
      window.Sound.unlock();
    },
    again() { begin(now().teams); },
  };

  function select(v) {
    const [i, from] = v.split(':');
    chosen = Number(i);
    picked = from;
  }

  // 선택지에 마우스나 초점을 올리면 말판에 길을 미리 보여 준다.
  function peek(e) {
    const el = e.target.closest && e.target.closest('.option');
    if (!el || busy || el.getAttribute('aria-pressed') === 'true') return;
    select(el.dataset.v);
    app.querySelectorAll('.option').forEach((o) => o.setAttribute('aria-pressed', o === el));
    const view = selection();
    app.querySelector('.hint').textContent = hint(view.state, view.move);
    if (board) board.show(view);
  }
  app.addEventListener('pointermove', peek); // mouseover는 가만히 있는 마우스 밑에 버튼이 새로 생겨도 일어나므로 쓰지 않는다
  app.addEventListener('focusin', peek);

  async function run(el) {
    if (busy || el.disabled) return;
    if (el.dataset.act !== 'menu') menu = false;
    await actions[el.dataset.act](el.dataset);
    render();
    await autoplay();
  }

  app.addEventListener('click', () => window.Sound.unlock(), true);
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el) run(el);
    else if (!e.target.closest('.menu')) closeMenu();
  });
  function closeMenu() {
    if (!menu) return;
    menu = false;
    render();
  }
  document.addEventListener('click', (e) => { if (e.target === document.body || e.target === document.documentElement) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu) return;
    closeMenu();
    app.querySelector('[data-act=menu]').focus();
  });
  app.addEventListener('input', (e) => {
    if (e.target.dataset.name) teams[e.target.dataset.name].name = e.target.value;
  });

  render();
})();
