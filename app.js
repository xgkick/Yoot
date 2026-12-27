// 화면. 규칙 판단은 모두 rules.js(Yoot)에 맡긴다.
(function () {
  'use strict';
  const Y = window.Yoot;
  const app = document.getElementById('app');
  const GAME_KEY = 'yoot.game';
  const TEAMS_KEY = 'yoot.teams';
  const MUTE_KEY = 'yoot.mute';
  const COLORS = [
    ['빨강', '#c4302b'], ['파랑', '#1f62b5'], ['초록', '#23784a'],
    ['보라', '#7a3a93'], ['주황', '#b85a00'], ['검정', '#2b2b2b'],
  ];
  const RESULTS = ['도', '개', '걸', '윷', '모', '빽도', '낙'];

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
  let screen = 'setup';
  let chosen = null; // 고른 결과의 번호
  let picked = null; // 고른 말의 자리
  let busy = false;  // 말이 움직이는 중

  let teams = load(TEAMS_KEY);
  if (!Array.isArray(teams) || teams.length < 2 || teams.length > 4) {
    teams = [0, 1].map((i) => ({ name: '', color: COLORS[i][1] }));
  }

  const now = () => history[history.length - 1];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const count = (s, team, pos) => s.pieces.filter((p) => p.team === team && p.pos === pos).length;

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
  const PLACE = { X: '방', READY: '대기 중인 말', GOAL: '나기' };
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
      out += `<g transform="${tilt}"><rect x="${x}" y="3" width="14" height="54" rx="7" fill="${up ? '#f3dfb0' : '#8a5a2f'}" stroke="#5a3718" stroke-width="2"/>`;
      if (!up) out += [17, 30, 43].map((y) =>
        `<path d="M${x + 4} ${y - 3}l6 6m0-6l-6 6" stroke="#f3dfb0" stroke-width="2"/>`).join('');
      if (up && result === '빽도') out += `<circle cx="${x + 7}" cy="30" r="4.5" fill="#c4302b"/>`;
      out += '</g>';
    }
    return `<svg viewBox="0 0 77 60" aria-hidden="true">${out}</svg>`;
  }

  // 마우스 없이도 말을 고르고 옮길 수 있게 하는 버튼. 초점이 갈 때만 보인다.
  function keyButtons(froms, pv) {
    return `<div class="keys">${froms.map((f) =>
      `<button data-act="pick" data-v="${f}" aria-pressed="${picked === f}">말 고르기: ${PLACE[f]}</button>`).join('')}
      ${pv ? `<button data-act="go">옮기기: ${PLACE[pv.dest]}</button>` : ''}</div>`;
  }

  function selection() {
    const s = now();
    const froms = chosen === null || s.winner !== null ? [] : Y.sources(s, chosen);
    const move = chosen !== null && picked ? Y.preview(s, chosen, picked) : null;
    return { state: s, froms, picked, move };
  }

  function hint(s, pv) {
    if (s.throws > 0) {
      return s.events.some((e) => e.type === 'turn') || history.length === 1
        ? '윷을 던지고 나온 결과를 누르세요.' : '한 번 더 던지고 결과를 누르세요.';
    }
    if (chosen === null) return '먼저 쓸 결과를 고르세요.';
    if (!pv) return '옮길 말을 고르세요.';
    if (pv.dest === 'GOAL') return '화살표가 있는 곳을 누르면 말이 납니다.';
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
    const { froms, move: pv } = selection();
    const team = s.teams[s.turn];
    const throwing = s.throws > 0 && !over;

    const queue = s.results.map((r, i) =>
      `<button data-act="choose" data-v="${i}" aria-pressed="${chosen === i}" ${throwing || !Y.usable(s, r) ? 'disabled' : ''}>${r}</button>`).join('');
    const rows = s.teams.map((t, i) => {
      const ready = count(s, i, 'READY');
      const can = i === s.turn && froms.includes('READY');
      const discs = ready ? '<i></i>'.repeat(ready) : '<small>대기 없음</small>';
      const label = `aria-label="${esc(t.name)} 대기 중인 말 ${ready}개"`;
      return `<li class="${i === s.turn && !over ? 'on' : ''}" style="--c:${t.color}">
        <b>${esc(t.name)}</b>
        ${can ? `<button class="wait" data-act="pick" data-v="READY" aria-pressed="${picked === 'READY'}" ${label}>${discs}</button>` : `<span class="wait" role="img" ${label}>${discs}</span>`}
        <span class="done">난 말 <b>${count(s, i, 'GOAL')}</b></span>
      </li>`;
    }).join('');

    const top = over
      ? `<div class="won"><h1>${esc(s.teams[s.winner].name)} 승리</h1>
          <button class="main" data-act="again">한 판 더</button></div>`
      : `<div class="now" style="--c:${team.color}"><h1>${esc(team.name)} 차례</h1><p>${hint(s, pv)}</p></div>`;
    const controls = over ? '' : `
      <div class="throws">${RESULTS.map((r) =>
        `<button data-act="throw" data-v="${r}" ${throwing ? '' : 'disabled'}>${sticks(r)}${r}</button>`).join('')}</div>
      <div class="queue"><p>남은 던지기 ${s.throws}번</p>${queue}</div>`;

    return `<section class="game">
      <div class="board">${keyButtons(froms, pv)}</div>
      <aside class="side">
        ${top}
        <p class="news" role="status">${esc(news(s))}</p>
        ${controls}
        <ul class="teams">${rows}</ul>
        <div class="foot">
          <button class="plain" data-act="undo" ${history.length > 1 ? '' : 'disabled'}>되돌리기</button>
          <button class="plain" data-act="mute">${window.Sound.muted ? '소리 켜기' : '소리 끄기'}</button>
          <button class="plain" data-act="full">전체 화면</button>
          <button class="plain" data-act="new">새 게임</button>
        </div>
      </aside>
    </section>`;
  }

  // ---- 그리기 ----
  function render() {
    const f = document.activeElement;
    const key = f && f.dataset && f.dataset.act ? [f.dataset.act, f.dataset.v, f.dataset.i] : null;
    const old = app.querySelector('.side');
    const top = old ? old.scrollTop : 0;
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

  // 선택할 것이 하나뿐이면 미리 골라 둔다.
  function autoSelect() {
    chosen = null;
    picked = null;
    const s = now();
    if (s.winner !== null || s.throws > 0) return;
    if (s.results.length === 1) chosen = 0;
    autoPick();
  }
  function autoPick() {
    picked = null;
    if (chosen === null) return;
    const froms = Y.sources(now(), chosen);
    if (froms.length === 1) picked = froms[0];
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
    throw(d) { commit(Y.addThrow(now(), d.v)); },
    choose(d) { chosen = Number(d.v); autoPick(); },
    pick(d) { picked = picked === d.v ? null : d.v; },
    go,
    undo() {
      if (history.length < 2) return;
      history.pop();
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

  async function run(el) {
    if (busy || el.disabled) return;
    await actions[el.dataset.act](el.dataset);
    render();
  }

  app.addEventListener('click', () => window.Sound.unlock(), true);
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el) run(el);
  });
  app.addEventListener('input', (e) => {
    if (e.target.dataset.name) teams[e.target.dataset.name].name = e.target.value;
  });

  render();
})();
