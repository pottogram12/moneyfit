/* ===== 언어 =====
   화면의 글은 코드에 한국어로 적고 $t로 감싼다: $t('저장'), $t`${n}건 저장했어요`. 한국어일 때는 그대로 돌려준다.
   다른 언어면 js/lang/<언어>.js의 표에서 같은 한국어를 찾아 바꾼다. 태그 사이의 글과 aria-label, placeholder만 바꾸고, 값(이름, 금액)은 건드리지 않는다.
   표의 키는 값 자리를 {0}, {1}로 적은 한국어다. 번역에서는 순서를 바꿔도 되고, {0:m}은 달 이름(Dec), '하나|여럿'은 첫 값이 1일 때와 아닐 때다 */
const $t = (() => {
  const LIST = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文', vi: 'Tiếng Việt' }, KEY = 'moneyfit.lang', HAN = /[가-힣]/, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let saved = null, dict = null; try { saved = localStorage.getItem(KEY); } catch (e) { /* 기억하지 못하면 휴대폰의 언어로 연다 */ }
  const phone = String((typeof navigator !== 'undefined' && (navigator.language || (navigator.languages || [])[0])) || 'ko').slice(0, 2).toLowerCase(), code = LIST[saved] ? saved : LIST[phone] ? phone : 'en';
  // 번역할 조각([1, 글])과 그대로 둘 조각([0, 글])으로 나눈다
  function cut(s) {
    const out = [], put = (x, tr) => { if (!x) return; if (!tr || !HAN.test(x)) { out.push([0, x]); return; } const a = /^\s*/.exec(x)[0], b = /\s*$/.exec(x)[0]; out.push([0, a], [1, x.slice(a.length, x.length - b.length).replace(/&nbsp;|\u00a0/g, ' ')], [0, b]); };
    const attrs = x => { const re = /(?:aria-label|placeholder|alt|title)="/g; let i = 0, m; while ((m = re.exec(x))) { const from = re.lastIndex, to = x.indexOf('"', from); if (to < 0) break; put(x.slice(i, from), 0); put(x.slice(from, to), 1); i = re.lastIndex = to; } put(x.slice(i), 0); };
    s.split(/(<[^>]*>)/).forEach((x, i) => (i % 2 || /[\w-]="/.test(x) ? attrs(x) : put(x, 1))); return out;
  }
  // 값 자리는 글자 하나(\uE000부터)로 바꿔 두고 나눈다
  const mark = i => String.fromCharCode(0xE000 + i), isMark = /([\uE000-\uF8FF])/;
  const keyOf = core => { const at = []; return [core.replace(/[\uE000-\uF8FF]/g, c => { at.push(c.charCodeAt(0) - 0xE000); return `{${at.length - 1}}`; }), at]; };
  const raw = s => s.split(isMark).filter(Boolean).map(x => (isMark.test(x) ? x.charCodeAt(0) - 0xE000 : x));
  const fill = (v, at) => v.split(/(\{\d+(?::\w)?\})/).filter(Boolean).map(x => { const m = /^\{(\d+)(?::(\w))?\}$/.exec(x); return m ? (m[2] ? { i: at[+m[1]], f: m[2] } : at[+m[1]]) : x; });
  const miss = new Set();
  function compile(s) {
    return cut(s).flatMap(([tr, x]) => {
      if (!tr) return raw(x); const [k, at] = keyOf(x); if (!(k in dict)) { miss.add(k); return raw(x); }
      const v = dict[k].split('|'); return v.length === 2 && at.length ? [{ i: at[0], one: fill(v[0], at), many: fill(v[1], at) }] : fill(dict[k], at);
    });
  }
  const show = (plan, v) => { let o = ''; for (const x of plan) o += typeof x === 'string' ? x : typeof x === 'number' ? v[x] : x.f ? (MON[v[x.i] - 1] || v[x.i]) : show(String(v[x.i]).trim() === '1' ? x.one : x.many, v); return o; };
  const plans = new Map();
  function t(s, ...v) {
    const tag = typeof s !== 'string';
    if (!tag && v[0]) { const k = `${s}#${v[0]}`; return dict && k in dict ? dict[k] : s; }       // 같은 글이 다른 뜻일 때: $t('주', '주식')
    if (!dict) { if (!tag) return s; let o = s[0]; for (let i = 1; i < s.length; i++) o += v[i - 1] + s[i]; return o; }
    let p = plans.get(s); if (!p) plans.set(s, p = compile(tag ? s.reduce((a, x, i) => a + (i ? mark(i - 1) : '') + x, '') : s)); return show(p, v);
  }
  t.use = d => { dict = d; plans.clear(); };
  t.set = c => { try { localStorage.setItem(KEY, c); } catch (e) { /* 무시 */ } };
  Object.assign(t, { code, saved: !!LIST[saved], list: LIST, cut, keyOf, mark, miss });
  if (typeof document !== 'undefined' && document.documentElement) { document.documentElement.lang = code; if (code !== 'ko') { document.title = 'MoneyFit'; document.write(`<script src="js/lang/${code}.js"><\/script>`); } }
  return t;
})();
