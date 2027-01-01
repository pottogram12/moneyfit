/* ===== 날짜 고르기 =====
   날짜 칸(input type=date)은 그대로 두고, 누르면 휴대폰의 달력 대신 이 창을 연다. 값은 늘 2026-11-30 모양으로 그 칸에 들어간다 */
// 적은 글자에서 날짜를 읽는다: 20261130, 261130, 1130, 2026.11.30, 2026-11-30, 11/30, 11월 30일. 읽지 못하면 ''
function parseDay(text, base = U.today()) {
  const n = String(text || '').match(/\d+/g) || [], by = +base.slice(0, 4), dayFirst = $t.code === 'vi';
  const at = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 100) y += y < 70 ? 2000 : 1900; return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= U.daysInMonth(y, m - 1) ? `${y}-${U.pad(m)}-${U.pad(d)}` : ''; };
  const md = (y, a, b) => (dayFirst ? at(y, b, a) || at(y, a, b) : at(y, a, b) || at(y, b, a));
  if (n.length === 1) {
    const k = n[0], one = xs => (new Set(xs.filter(Boolean)).size === 1 ? xs.find(Boolean) : '');
    if (k.length === 8) return at(k.slice(0, 4), k.slice(4, 6), k.slice(6)); if (k.length === 7) return one([at(k.slice(0, 4), k.slice(4, 5), k.slice(5)), at(k.slice(0, 4), k.slice(4, 6), k.slice(6))]);
    if (k.length === 6) return at(k.slice(0, 2), k.slice(2, 4), k.slice(4)); if (k.length === 4) return at(by, k.slice(0, 2), k.slice(2)); if (k.length === 3) return at(by, k.slice(0, 1), k.slice(1)); if (k.length < 3) return at(by, base.slice(5, 7), k); return '';
  }
  if (n.length === 2) return n[0].length === 4 ? '' : md(by, n[0], n[1]);
  if (n.length < 3) return ''; const [a, b, c] = n; if (a.length === 4) return at(a, b, c); if (c.length === 4) return md(c, a, b); return $t.code === 'en' || dayFirst ? md(c, a, b) : at(a, b, c);
}
/* 바퀴 하나: 밀면 가운데에 온 것이 골라진다. 화살표 키로도 움직인다 */
function wheel(el, label, on) {
  let items = [], at = 0, timer = 0; const H = () => (el.firstElementChild ? el.firstElementChild.offsetHeight : 44) || 44;
  const mark = () => { [...el.children].forEach((x, i) => x.classList.toggle('on', i === at)); el.setAttribute('aria-valuetext', items[at] ? items[at][1] : ''); if (items[at]) el.setAttribute('aria-valuenow', items[at][0]); };
  const go = (i, smooth) => { at = U.clamp(i, 0, items.length - 1); el.scrollTo({ top: at * H(), behavior: smooth ? 'smooth' : 'instant' }); mark(); };
  const settle = () => { const i = U.clamp(Math.round(el.scrollTop / H()), 0, items.length - 1); if (i !== at) { at = i; mark(); on(items[i][0]); } };
  el.tabIndex = 0; el.setAttribute('role', 'spinbutton'); el.setAttribute('aria-label', label);
  el.onscroll = () => { clearTimeout(timer); timer = setTimeout(settle, 70); };
  el.onclick = e => { const i = [...el.children].indexOf(e.target.closest('.wheel>div')); if (i >= 0 && i !== at) { go(i, true); on(items[i][0]); } };
  el.onkeydown = e => { const k = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key]; if (!k) return; e.preventDefault(); const was = at; go(at + k); if (at !== was) on(items[at][0]); };
  return { set(list, v) { items = list; el.innerHTML = list.map(x => `<div>${x[1]}</div>`).join(''); const i = list.findIndex(x => x[0] === v); go(i < 0 ? list.length - 1 : i); }, to(v) { const i = items.findIndex(x => x[0] === v); if (i >= 0 && i !== at) go(i); } };
}
const YEARS = Array.from({ length: 151 }, (_, i) => 1950 + i);
function dateSheet(input) {
  const start = input.value || U.today(); let [y, m, d] = start.split('-').map(Number); y = U.clamp(y, YEARS[0], YEARS[YEARS.length - 1]);
  const order = { en: ['m', 'd', 'y'], vi: ['d', 'm', 'y'] }[$t.code] || ['y', 'm', 'd'], quick = [[0, $t('오늘')], [-1, $t('어제')], [-2, $t('그저께')]];
  openSheet($t('날짜 고르기'), $t`<b class="t3 num dsay" id="d_say" aria-live="polite"></b>
    <input id="d_in" class="num" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="${eg('20261130, 11/30')}" aria-label="날짜 직접 적기"><p class="hint red" id="d_no" hidden>날짜로 읽지 못했어요. 20261130처럼 적어 주세요.</p>
    <div class="wheels">${order.map(k => `<div class="wheel ${k === 'y' ? 'wy' : ''}" id="w_${k}"></div>`).join('')}</div>
    <div class="chips" style="margin-top:14px">${quick.map(([n, w]) => `<button class="chip" data-n="${n}">${w}</button>`).join('')}</div>
    <div class="foot"><div class="row">${input.dataset.clear != null && input.value ? $t('<button class="btn line" data-x="none" style="flex:.6 1 0">비우기</button>') : ''}<button class="btn cta wood" data-x="ok">확인</button></div></div>`, box => {
    const q = s => box.querySelector(s), text = q('#d_in'), val = () => `${y}-${U.pad(m)}-${U.pad(d)}`, dim = () => U.daysInMonth(y, m - 1);
    const say = () => { q('#d_say').textContent = $t`${y}년 ${m}월 ${d}일 ${U.weekday(val())}요일`; U.$$('[data-n]', box).forEach(b => b.classList.toggle('on', U.addDays(U.today(), +b.dataset.n) === val())); };
    const days = () => { d = Math.min(d, dim()); W.d.set(Array.from({ length: dim() }, (_, i) => [i + 1, $t`${i + 1}일 ${U.weekday(`${y}-${U.pad(m)}-${U.pad(i + 1)}`)}`]), d); };
    const pick = f => v => { f(v); text.value = ''; q('#d_no').hidden = true; say(); };
    const W = { y: wheel(q('#w_y'), $t('연도'), pick(v => { y = v; days(); })), m: wheel(q('#w_m'), $t('월'), pick(v => { m = v; days(); })), d: wheel(q('#w_d'), $t('일'), pick(v => { d = v; })) };
    W.y.set(YEARS.map(v => [v, $t`${v}년`]), y); W.m.set(Array.from({ length: 12 }, (_, i) => [i + 1, $t`${i + 1}월`]), m); days(); say();
    const jump = v => { [y, m, d] = v.split('-').map(Number); y = U.clamp(y, YEARS[0], YEARS[YEARS.length - 1]); W.y.to(y); W.m.to(m); days(); say(); };
    text.oninput = () => { const v = parseDay(text.value, val()), many = text.value.replace(/\D/g, '').length >= 6; q('#d_no').hidden = !!v || !many; if (v && (many || /\d\D+\d/.test(text.value) || text.value.length > 2)) jump(v); };
    const done = v => { closeSheet(); if (input.value === v) return; input.value = v; ['input', 'change'].forEach(k => input.dispatchEvent(new Event(k, { bubbles: true }))); };
    const ok = () => { const s = text.value.trim(), v = s ? parseDay(s, val()) : val(); if (!v) { q('#d_no').hidden = false; text.focus(); return; } done(v); };
    text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ok(); } };
    U.$$('[data-n]', box).forEach(b => { b.onclick = () => { text.value = ''; q('#d_no').hidden = true; jump(U.addDays(U.today(), +b.dataset.n)); }; });
    q('[data-x="ok"]').onclick = ok; const none = q('[data-x="none"]'); if (none) none.onclick = () => done('');
  });
}
// 날짜 칸을 누르면 휴대폰 달력이 뜨지 않게 막고 우리 창을 연다. 읽기 전용이면 아이폰도 제 달력을 띄우지 않는다
const dateInput = e => (e.target.matches && e.target.matches('input[type="date"]') && !e.target.disabled ? e.target : null);
document.addEventListener('pointerdown', e => { const el = dateInput(e); if (el && e.pointerType !== 'mouse') { el.readOnly = true; setTimeout(() => { el.readOnly = false; }, 700); } }, true);
document.addEventListener('click', e => { const el = dateInput(e); if (!el) return; e.preventDefault(); if (Sheets.length && Sheets[Sheets.length - 1].querySelector('#d_say')) return; el.blur(); dateSheet(el); }, true);
document.addEventListener('keydown', e => { const el = dateInput(e); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); dateSheet(el); } }, true);
