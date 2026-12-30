/* 언어 표 점검: 코드에서 화면 글을 모두 뽑아 js/lang/*.js에 빠진 것, 남는 것, 값 자리가 틀린 것을 찾는다.
   사용법: npm i acorn acorn-walk 를 해 둔 폴더에서 NODE_PATH=<그 폴더>/node_modules node tools/lang.js [--wrap | --list] */
const fs = require('fs'), path = require('path'), acorn = require('acorn'), walk = require('acorn-walk'), D = path.join(__dirname, '..'), HAN = /[가-힣]/, mode = process.argv[2] || '';
const $t = new Function(fs.readFileSync(D + '/js/lang.js', 'utf8') + ';return $t')(), FILES = ['util', 'holiday', 'store', 'gdrive', 'icons', 'charts', 'app', 'dates', 'forms', 'assets', 'ways', 'mile', 'filein', 'paste'], keys = new Map(), bare = [];
const add = (s, at) => $t.cut(s).forEach(([tr, x]) => { if (tr) { const k = $t.keyOf(x)[0]; (keys.get(k) || keys.set(k, []).get(k)).push(at); } });
for (const f of FILES) {
  let src = fs.readFileSync(`${D}/js/${f}.js`, 'utf8'); const ast = acorn.parse(src, { ecmaVersion: 2022, locations: true }), put = [];
  walk.fullAncestor(ast, (n, anc) => {
    const up = anc.slice(0, -1).reverse(), p = up[0], isT = p && ((p.type === 'CallExpression' && p.callee.name === '$t' && p.arguments[0] === n) || (p.type === 'TaggedTemplateExpression' && p.tag.name === '$t'));
    if (n.type === 'Literal' ? !(typeof n.value === 'string' && HAN.test(n.value)) : n.type === 'TemplateLiteral' ? !n.quasis.some(q => HAN.test(q.value.cooked)) : true) return;
    const text = n.type === 'Literal' ? n.value : n.quasis.reduce((a, q, i) => a + (i ? $t.mark(i - 1) : '') + q.value.cooked, '');
    if (isT && p.type === 'CallExpression' && p.arguments[1]) { keys.set(`${n.value}#${p.arguments[1].value}`, [`${f}:${n.loc.start.line}`]); return; }
    if (isT) { add(text, `${f}:${n.loc.start.line}`); return; }
    if (p.type === 'CallExpression' && p.callee.name === '$t' && p.arguments[1] === n) return;      // 뜻을 가르는 말
    // 감싸지 않는 것: 자료로 쓰는 이름(카테고리, 아이콘 낱말표, 테마 묶음 이름), 읽을 때 쓰는 낱말
    const inVar = v => up.some(x => x.type === 'VariableDeclarator' && x.id.name === v), key = up.some(x => x.type === 'Property' && x.key.name === 'cats');
    if ((p.type === 'MemberExpression' && p.property === n) || (p.type === 'BinaryExpression' && p.left.name === 'g') || inVar('DEFAULT_CATEGORIES') || (inVar('BOOK_KINDS') && key) || f === 'icons' || f === 'holiday' || f === 'util') { bare.push([f, n.loc.start.line, text]); return; }
    put.push([n.start, n.end, n.type]); add(text, `${f}:${n.loc.start.line}`);
  });
  if (mode === '--wrap' && put.length) { put.sort((a, b) => b[0] - a[0]); const ins = []; put.forEach(([a, b, t]) => { if (t === 'Literal') ins.push([b, ')'], [a, '$t(']); else ins.push([a, '$t']); }); ins.sort((x, y) => y[0] - x[0] || (x[1] === ')' ? 1 : -1)); ins.forEach(([i, s]) => { src = src.slice(0, i) + s + src.slice(i); }); fs.writeFileSync(`${D}/js/${f}.js`, src); console.log(f, put.length, '곳을 감쌈'); }
  else if (put.length) console.log(`감싸지 않은 글 ${f}:`, put.slice(0, 5).map(x => src.slice(x[0], x[1]).slice(0, 60)));
}
// 자료로 쓰는 이름도 표에는 있어야 한다
const ctx = new Function(['lang', 'util', 'term', 'store', 'icons'].map(f => fs.readFileSync(`${D}/js/${f}.js`, 'utf8')).join('\n;\n') + ';return { DEFAULT_CATEGORIES, Icon }')(); ctx.DEFAULT_CATEGORIES.forEach(c => add(c.name, '카테고리'));
Object.entries(ctx.Icon.GROUPS).forEach(([g, l]) => { add(g, '아이콘'); l.forEach(x => add(x[1], '아이콘')); });
bare.filter(x => x[0] === 'forms').forEach(x => add(x[2], '장부 카테고리')); bare.filter(x => x[0] === 'holiday').forEach(x => { if (!/^ |\/|\|/.test(x[2])) add(x[2], '휴일'); }); ['사진', '단색', '나무'].forEach(x => add(x, '테마'));
if (mode === '--list') { fs.writeFileSync('/tmp/ac/keys.json', JSON.stringify([...keys].map(([k, v]) => [k, v[0]]))); console.log(keys.size, '조각'); }
let bad = 0;
for (const c of Object.keys($t.list)) {
  if (c === 'ko' || !fs.existsSync(`${D}/js/lang/${c}.js`)) continue; let d; new Function('$t', fs.readFileSync(`${D}/js/lang/${c}.js`, 'utf8'))({ use: x => { d = x; } });
  const no = [...keys.keys()].filter(k => !(k in d)), old = Object.keys(d).filter(k => !keys.has(k)), hole = Object.entries(d).filter(([k, v]) => { const n = s => new Set((s.match(/\{\d+/g) || [])), a = n(k); return [...n(v)].some(x => !a.has(x)); }), left = Object.entries(d).filter(([k, v]) => HAN.test(v));
  console.log(c, Object.keys(d).length, '개, 빠짐', no.length, no.slice(0, 40), '남음', old.length, old.slice(0, 20), '값 자리 틀림', hole.map(x => x[0]), '한글 남음', left.map(x => x[0])); bad += no.length + hole.length + left.length;
}
process.exitCode = bad ? 1 : 0;
