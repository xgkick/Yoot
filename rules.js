// 윷놀이 규칙 엔진. 화면과 무관하며, 모든 함수는 상태를 바꾸지 않고 새 상태를 돌려준다.
// 위치 코드와 규칙은 Spec.md 1, 2장을 따른다.
(function (root) {
  'use strict';

  const STEPS = { 도: 1, 개: 2, 걸: 3, 윷: 4, 모: 5, 빽도: -1 };
  const NAK = '낙';
  const PIECES_PER_TEAM = 4;
  const CARRY_CELL = 'C3';
  const DEATH_CELL = 'D2';

  const line = (c, n) => Array.from({ length: n }, (_, i) => c + (i + 1));
  const OUTER = [...line('A', 5), ...line('B', 5), ...line('C', 5), ...line('D', 4), 'H'];
  const CELLS = [...OUTER, ...line('E', 4), ...line('F', 4), 'X'];

  const NEXT = { READY: 'A1', H: 'GOAL' };
  OUTER.forEach((c, i) => { if (c !== 'H') NEXT[c] = OUTER[i + 1]; });
  Object.assign(NEXT, { E1: 'E2', E2: 'X', E3: 'E4', E4: 'C5', F1: 'F2', F2: 'X', F3: 'F4', F4: 'H' });
  // 이 자리에서 이동을 시작하면 지름길을 탄다.
  const SHORTCUT = { A5: 'E1', B5: 'F1', X: 'F3' };

  function forwardPath(from, steps) {
    const path = [];
    let prev = null;
    let cur = from;
    for (let i = 0; i < steps && cur !== 'GOAL'; i++) {
      let next;
      if (i === 0 && SHORTCUT[cur]) next = SHORTCUT[cur];
      else if (cur === 'X') next = prev === 'E2' ? 'E3' : 'F3';
      else next = NEXT[cur];
      path.push(next);
      prev = cur;
      cur = next;
    }
    return path;
  }

  // trail: 말이 지나온 자리 목록. 마지막 원소가 현재 자리이다.
  function stepBack(trail) {
    if (trail.length > 1) return trail.slice(0, -1);
    const i = OUTER.indexOf(trail[0]);
    return [OUTER[(i + OUTER.length - 1) % OUTER.length]];
  }

  const onBoard = (p) => p.pos !== 'READY' && p.pos !== 'GOAL';
  const teamPieces = (s, team) => s.pieces.filter((p) => p.team === team);

  function newGame(teams) {
    const pieces = [];
    teams.forEach((_, team) => {
      for (let i = 0; i < PIECES_PER_TEAM; i++) pieces.push({ team, pos: 'READY', trail: [] });
    });
    return {
      teams: teams.map((t) => ({ name: t.name, color: t.color })),
      pieces, turn: 0, throws: 1, results: [], winner: null, events: [],
    };
  }

  function usable(s, result) {
    const mine = teamPieces(s, s.turn);
    return result === '빽도' ? mine.some(onBoard) : mine.some((p) => p.pos !== 'GOAL');
  }

  // 던지기와 쓸 수 있는 결과가 모두 없으면 다음 편으로 넘긴다.
  function settle(s) {
    if (s.winner !== null || s.throws > 0 || s.results.some((r) => usable(s, r))) return s;
    if (s.results.length) s.events.push({ type: 'discard', results: s.results });
    s.results = [];
    s.turn = (s.turn + 1) % s.teams.length;
    s.throws = 1;
    s.events.push({ type: 'turn', team: s.turn });
    return s;
  }

  function copy(s) {
    const c = JSON.parse(JSON.stringify(s));
    c.events = [];
    return c;
  }

  function addThrow(state, result) {
    if (state.winner !== null || state.throws < 1) throw new Error('지금은 던질 수 없습니다');
    if (result !== NAK && !(result in STEPS)) throw new Error('알 수 없는 결과: ' + result);
    const s = copy(state);
    s.throws--;
    s.events.push({ type: 'throw', team: s.turn, result });
    if (result !== NAK) s.results.push(result);
    if (result === '윷' || result === '모') s.throws++;
    return settle(s);
  }

  // from: 'READY' 또는 자리 코드. 옮길 수 없으면 null.
  function preview(state, resultIndex, from) {
    const result = state.results[resultIndex];
    if (state.winner !== null || state.throws > 0 || !result || from === 'GOAL') return null;
    const piece = teamPieces(state, state.turn).find((p) => p.pos === from);
    if (!piece) return null;
    let path, trail;
    if (result === '빽도') {
      if (from === 'READY') return null;
      trail = stepBack(piece.trail);
      path = [trail[trail.length - 1]];
    } else {
      path = forwardPath(from, STEPS[result]);
      trail = piece.trail.concat(path);
    }
    const dest = path[path.length - 1];
    const others = state.pieces.filter((p) => p.pos === dest && dest !== 'GOAL');
    return {
      from, path, dest, trail,
      captures: others.filter((p) => p.team !== state.turn).length,
      stacks: others.filter((p) => p.team === state.turn).length,
      carries: dest === CARRY_CELL &&
        teamPieces(state, state.turn).some((p) => p.pos === 'READY'),
      dies: dest === DEATH_CELL,
    };
  }

  function sources(state, resultIndex) {
    const froms = [...new Set(teamPieces(state, state.turn).map((p) => p.pos))];
    return froms.filter((f) => preview(state, resultIndex, f));
  }

  function move(state, resultIndex, from) {
    const pv = preview(state, resultIndex, from);
    if (!pv) throw new Error('옮길 수 없는 말입니다');
    const s = copy(state);
    const team = s.turn;
    const [result] = s.results.splice(resultIndex, 1);
    const mine = teamPieces(s, team);
    const movers = mine.filter((p) => p.pos === from);
    if (from === 'READY') movers.length = 1;
    const send = (p) => { p.pos = 'READY'; p.trail = []; };

    if (pv.dest === 'GOAL') {
      movers.forEach((p) => { p.pos = 'GOAL'; p.trail = []; });
      s.events.push({ type: 'goal', team, count: movers.length });
      if (mine.every((p) => p.pos === 'GOAL')) {
        s.winner = team;
        s.results = [];
        s.events.push({ type: 'win', team });
      }
    } else if (pv.dies) {
      movers.forEach(send);
      s.events.push({ type: 'die', team, count: movers.length });
    } else {
      const caught = s.pieces.filter((p) => p.team !== team && p.pos === pv.dest);
      if (caught.length) {
        const bonus = result !== '윷' && result !== '모';
        if (bonus) s.throws++;
        s.events.push({ type: 'capture', team, victim: caught[0].team, count: caught.length, bonus });
        caught.forEach(send);
      }
      if (pv.stacks) s.events.push({ type: 'stack', team });
      movers.forEach((p) => { p.pos = pv.dest; });
      if (pv.dest === CARRY_CELL) {
        const waiting = mine.find((p) => p.pos === 'READY');
        if (waiting) {
          waiting.pos = pv.dest;
          s.events.push({ type: 'carry', team });
        }
      }
      // 업힌 말은 마지막에 움직여 온 말의 길을 따른다.
      mine.filter((p) => p.pos === pv.dest).forEach((p) => { p.trail = pv.trail.slice(); });
    }
    return settle(s);
  }

  root.Yoot = {
    STEPS, NAK, CELLS, PIECES_PER_TEAM, CARRY_CELL, DEATH_CELL,
    newGame, addThrow, preview, sources, move, usable, forwardPath,
  };
})(typeof window === 'undefined' ? globalThis : window);
