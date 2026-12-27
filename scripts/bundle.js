// index.html과 거기서 쓰는 CSS, JS를 HTML 파일 하나로 묶는다.
// 사용법: node scripts/bundle.js [출력 파일]  (기본값 dist/yoot.html)
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'dist', 'yoot.html'));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const html = read('index.html').replace(
  /<link rel="stylesheet" href="([^"]+)">|<script src="([^"]+)"><\/script>/g,
  (_, css, js) => (css
    ? `<style>\n${read(css)}\n</style>`
    // 코드 안의 </script>가 태그를 닫지 않게 한다.
    : `<script>\n${read(js).replace(/<\/(script)/gi, '<\\/$1')}\n</script>`),
);

// 태그 모양이 달라져 묶지 못한 파일이 있으면 멈춘다. 묶은 내용은 빼고 태그만 살핀다.
const tags = html.replace(/(<script>)[\s\S]*?(<\/script>)|(<style>)[\s\S]*?(<\/style>)/g, '');
const left = tags.match(/<script\s[^>]*src=[^>]*>|<link\s[^>]*stylesheet[^>]*>/gi);
if (left) throw new Error('묶지 못한 파일이 있음: ' + left.join(' '));

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out} (${Buffer.byteLength(html)}바이트)`);
