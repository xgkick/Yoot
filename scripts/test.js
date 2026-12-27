// 브라우저용 규칙 테스트(tests/rules.test.js)를 Node에서 돌린다. 실패가 있으면 종료 코드는 1이다.
// 사용법: node scripts/test.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const items = [];
const sum = { textContent: '' };
const list = { append: (li) => items.push(li) };
const context = vm.createContext({
  console,
  document: {
    getElementById: (id) => ({ sum, list })[id],
    createElement: () => ({ className: '', textContent: '' }),
  },
});
context.window = context;

for (const file of ['rules.js', 'tests/rules.test.js']) {
  const full = path.join(__dirname, '..', file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), context, { filename: full });
}

const failed = items.filter((li) => li.className === 'no');
failed.forEach((li) => console.error(li.textContent));
console.log(sum.textContent);
if (failed.length || !items.length) process.exitCode = 1;
