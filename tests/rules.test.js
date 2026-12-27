(function () {
  'use strict';
  const Y = window.Yoot;
  const tests = [];
  const test = (name, fn) => tests.push([name, fn]);
  const eq = (a, b) => {
    const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
    if (x !== y) throw new Error(`기대 ${y}, 실제 ${x}`);
  };
  const game = (n = 2) => Y.newGame(Array.from({ length: n }, (_, i) => ({ name: i + 1 + '편', color: 'c' + i })));
  // 말을 원하는 자리에 놓는다. at: [편, 자리, 지나온 길]
  function setup(at, results = [], throws = 0) {
    const s = game();
    at.forEach(([team, pos, trail]) => {
      const p = s.pieces.find((q) => q.team === team && q.pos === 'READY');
      p.pos = pos;
      p.trail = pos === 'GOAL' ? [] : trail || [pos];
    });
    s.results = results;
    s.throws = throws;
    return s;
  }
  const at = (s, team) => s.pieces.filter((p) => p.team === team).map((p) => p.pos).sort();
  const count = (s, team, pos) => at(s, team).filter((p) => p === pos).length;
  const types = (s) => s.events.map((e) => e.type);

  // Spec 2.8 이동 예시
  [
    ['READY', '모', 'A1 A2 A3 A4 A5'], ['A4', '걸', 'A5 B1 B2'], ['A5', '걸', 'E1 E2 X'],
    ['B5', '모', 'F1 F2 X F3 F4'], ['E2', '걸', 'X E3 E4'], ['E4', '개', 'C5 D1'],
    ['X', '걸', 'F3 F4 H'], ['X', '윷', 'F3 F4 H GOAL'], ['D4', '도', 'H'], ['H', '도', 'GOAL'],
    ['C1', '개', 'C2 C3'], ['C5', '개', 'D1 D2'],
  ].forEach(([from, r, path]) => test(`예시: ${from}에서 ${r}`, () => {
    const s = setup(from === 'READY' ? [] : [[0, from]], [r]);
    eq(Y.preview(s, 0, from).path, path.split(' '));
  }));

  test('자리는 29개', () => eq(new Set(Y.CELLS).size, 29));
  test('B5를 지나가면 바깥길', () => eq(Y.forwardPath('B4', 2), ['B5', 'C1']));
  test('F2에서 X를 지나면 F3', () => eq(Y.forwardPath('F2', 2), ['X', 'F3']));
  test('남는 칸은 버린다', () => eq(Y.forwardPath('D4', 5), ['H', 'GOAL']));

  test('윷·모는 한 번 더, 도는 던지기 끝', () => {
    let s = Y.addThrow(game(), '윷');
    eq([s.throws, s.results], [1, ['윷']]);
    s = Y.addThrow(s, '도');
    eq([s.throws, s.results, s.turn], [0, ['윷', '도'], 0]);
  });
  test('던지기가 남으면 옮길 수 없다', () => eq(Y.preview(Y.addThrow(game(), '모'), 0, 'READY'), null));
  test('낙이면 차례가 넘어간다', () => eq(Y.addThrow(game(), '낙').turn, 1));
  test('윷 다음 낙이면 윷은 쓸 수 있다', () => {
    const s = Y.addThrow(Y.addThrow(game(), '윷'), '낙');
    eq([s.turn, s.throws, s.results], [0, 0, ['윷']]);
  });
  test('말판에 말이 없으면 빽도는 무효', () => {
    const s = Y.addThrow(game(), '빽도');
    eq([s.turn, s.results, types(s)], [1, [], ['throw', 'discard', 'turn']]);
  });
  test('윷과 빽도: 윷으로 나간 뒤 빽도를 쓴다', () => {
    let s = Y.addThrow(Y.addThrow(game(), '윷'), '빽도');
    eq(Y.sources(s, 1), []);
    s = Y.move(s, 0, 'READY');
    s = Y.move(s, 0, 'A4');
    eq([count(s, 0, 'A3'), s.turn], [1, 1]);
  });

  test('도로 잡으면 한 번 더 던진다', () => {
    const s = Y.move(setup([[0, 'A1'], [1, 'A2'], [1, 'A2']], ['도']), 0, 'A1');
    eq([count(s, 1, 'READY'), s.throws, s.turn], [4, 1, 0]);
  });
  ['윷', '모'].forEach((r) => test(`${r}로 잡으면 추가 던지기 없음`, () => {
    const dest = r === '윷' ? 'B1' : 'B2';
    const s = Y.move(setup([[0, 'A2'], [1, dest]], [r]), 0, 'A2');
    eq([count(s, 1, 'READY'), s.turn, s.events[0].bonus], [4, 1, false]);
  }));
  test('잡은 뒤에도 남은 결과는 그대로', () => {
    const s = Y.move(setup([[0, 'A1'], [1, 'A2']], ['도', '걸']), 0, 'A1');
    eq([s.throws, s.results, s.turn], [1, ['걸'], 0]);
  });
  test('지나가기만 하면 잡지 않는다', () => {
    const s = Y.move(setup([[0, 'A1'], [1, 'A2']], ['개']), 0, 'A1');
    eq(count(s, 1, 'A2'), 1);
  });
  test('업으면 함께 움직인다', () => {
    let s = Y.move(setup([[0, 'A1'], [0, 'A2']], ['도', '걸']), 0, 'A1');
    s = Y.move(s, 0, 'A2');
    eq(count(s, 0, 'A5'), 2);
  });
  test('READY에서는 하나만 나간다', () => eq(count(Y.move(setup([], ['개']), 0, 'READY'), 0, 'A2'), 1));

  test('빽도: X에서는 온 길로 돌아간다', () => {
    eq(Y.preview(setup([[0, 'X', ['E2', 'X']]], ['빽도']), 0, 'X').dest, 'E2');
    eq(Y.preview(setup([[0, 'X', ['F2', 'X']]], ['빽도']), 0, 'X').dest, 'F2');
  });
  test('빽도: C5와 H도 온 길로 돌아간다', () => {
    eq(Y.preview(setup([[0, 'C5', ['E4', 'C5']]], ['빽도']), 0, 'C5').dest, 'E4');
    eq(Y.preview(setup([[0, 'H', ['F4', 'H']]], ['빽도']), 0, 'H').dest, 'F4');
  });
  test('빽도: 업힌 말은 마지막에 온 말의 길을 따른다', () => {
    let s = setup([[0, 'E4', ['A5', 'E1', 'E2', 'X', 'E3', 'E4']], [0, 'C5', ['C4', 'C5']]], ['도', '빽도']);
    s = Y.move(s, 0, 'E4');
    eq(Y.preview(s, 0, 'C5').dest, 'E4');
  });
  test('빽도: A1 → H → D4, H에서 도면 난다', () => {
    let s = Y.move(setup([[0, 'A1']], ['빽도', '빽도']), 0, 'A1');
    eq(count(s, 0, 'H'), 1);
    eq(Y.preview({ ...s, results: ['도'] }, 0, 'H').dest, 'GOAL');
    s = Y.move(s, 0, 'H');
    eq(count(s, 0, 'D4'), 1);
  });
  test('빽도로 A5에 물러나면 다시 지름길', () => {
    const s = Y.move(setup([[0, 'E1', ['A5', 'E1']]], ['빽도', '도']), 0, 'E1');
    eq(Y.preview(s, 0, 'A5').dest, 'E1');
  });
  test('빽도로 잡아도 한 번 더 던진다', () => {
    const s = Y.move(setup([[0, 'A3', ['A2', 'A3']], [1, 'A2']], ['빽도']), 0, 'A3');
    eq([count(s, 1, 'READY'), s.throws, s.turn], [4, 1, 0]);
  });

  test('C3: READY의 말 1개를 업고 길을 공유한다', () => {
    const s = Y.move(setup([[0, 'C1']], ['개', '도']), 0, 'C1');
    eq([count(s, 0, 'C3'), count(s, 0, 'READY')], [2, 2]);
    eq(count(Y.move(s, 0, 'C3'), 0, 'C4'), 2);
  });
  test('C3: READY에 말이 없으면 효과 없음', () => {
    const s = Y.move(setup([[0, 'C2'], [0, 'A1'], [0, 'A2'], [0, 'GOAL']], ['도']), 0, 'C2');
    eq([count(s, 0, 'C3'), types(s)], [1, ['turn']]);
  });
  test('C3: 먼저 잡고 나서 업는다', () => {
    const s = Y.move(setup([[0, 'C2'], [1, 'C3']], ['도']), 0, 'C2');
    eq([types(s), count(s, 0, 'C3'), s.throws], [['capture', 'carry'], 2, 1]);
  });
  test('C3: 지나가면 효과 없음, 빽도로 멈추면 적용', () => {
    eq(count(Y.move(setup([[0, 'C2']], ['개']), 0, 'C2'), 0, 'READY'), 3);
    eq(count(Y.move(setup([[0, 'C4', ['C3', 'C4']]], ['빽도']), 0, 'C4'), 0, 'C3'), 2);
  });
  test('D2: 업힌 말도 모두 죽는다', () => {
    const s = Y.move(setup([[0, 'D1'], [0, 'D1']], ['도']), 0, 'D1');
    eq([count(s, 0, 'READY'), s.turn], [4, 1]);
  });
  test('D2: 지나가면 무사, 빽도로 멈추면 죽는다', () => {
    eq(count(Y.move(setup([[0, 'D1']], ['개']), 0, 'D1'), 0, 'D3'), 1);
    eq(count(Y.move(setup([[0, 'D3', ['D2', 'D3']]], ['빽도']), 0, 'D3'), 0, 'READY'), 4);
  });
  test('4개가 모두 나면 이긴다', () => {
    const s = Y.move(setup([[0, 'GOAL'], [0, 'GOAL'], [0, 'H'], [0, 'H']], ['도', '개']), 0, 'H');
    eq([s.winner, s.results], [0, []]);
  });
  test('원래 상태는 바뀌지 않는다', () => {
    const s = setup([[0, 'A1'], [1, 'A2']], ['도']);
    const before = JSON.stringify(s);
    Y.move(s, 0, 'A1');
    eq(JSON.stringify(s), before);
  });

  test('무작위 게임 500판이 규칙을 지키며 끝난다', () => {
    let seed = 7;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const faces = ['도', '도', '개', '개', '개', '걸', '걸', '윷', '모', '빽도', '낙'];
    for (let g = 0; g < 500; g++) {
      let s = game(2 + (g % 3));
      let n = 0;
      while (s.winner === null) {
        if (++n > 20000) throw new Error('끝나지 않음');
        if (s.throws > 0) s = Y.addThrow(s, faces[rnd(faces.length)]);
        else {
          const options = s.results.flatMap((_, i) => Y.sources(s, i).map((f) => [i, f]));
          if (!options.length) throw new Error('둘 수가 없음');
          s = Y.move(s, ...options[rnd(options.length)]);
        }
        const owner = {};
        s.pieces.forEach((p) => {
          if (p.pos === 'READY' || p.pos === 'GOAL') return;
          if (!Y.CELLS.includes(p.pos) || p.pos === 'D2') throw new Error('잘못된 자리 ' + p.pos);
          if (p.trail[p.trail.length - 1] !== p.pos) throw new Error('길 기록 불일치');
          if (p.pos in owner && owner[p.pos] !== p.team) throw new Error('두 편이 한 자리에 있음');
          owner[p.pos] = p.team;
        });
      }
    }
  });

  let failed = 0;
  const list = document.getElementById('list');
  tests.forEach(([name, fn]) => {
    const li = document.createElement('li');
    li.textContent = '통과: ' + name;
    try { fn(); } catch (e) {
      failed++;
      li.className = 'no';
      li.textContent = `실패: ${name} (${e.message})`;
    }
    list.append(li);
  });
  document.getElementById('sum').textContent =
    failed ? `${tests.length}개 중 ${failed}개 실패` : `${tests.length}개 모두 통과`;
})();
