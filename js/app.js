/* ===== 앱 틀과 화면 (달력·내역·예산·통계·자산·메뉴) ===== */
const APP_VERSION = '2.5.3';
const App = {
  tab: 'cal', pages: [],          // 아래 메뉴 화면, 그 위에 연 화면들
  cursor: U.today(),              // 달력·내역·예산이 함께 보는 달
  sel: U.today(),                 // 달력에서 고른 날
  filter: 'all', find: '', findYear: '', findMax: 200,
  calKind: 'expense',             // 달력에 지출을 보일지 수입을 보일지
  unit: 'month', dcursor: U.today(), metric: 'expense',
  pts: {}, showHidden: false, allCats: false,
  catMove: '',                    // 카테고리 순서를 바꾸는 중인 종류
  allCursor: U.today(),           // 합쳐 보기에서 보는 달
};
let S = null;
const esc = U.esc, $ = U.$;
const eg = s => $t`예) ${s}`;      // 빈칸에 보이는 예시
// 손가락으로 쓰는 화면이면 기록 창을 열 때 자판을 띄우지 않는다. 계좌를 먼저 고를 수 있게. 자판이 따로 있는 컴퓨터에서는 바로 칠 수 있게 둔다
const typeNow = el => { if (!matchMedia('(pointer: coarse)').matches) el.focus({ preventScroll: true }); };

/* ---------- 알림·겹치는 창 ---------- */
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 2600);
}
// 실제로 저장된 뒤에만 "했어요"라고 알린다 (실패 안내는 Store.onSaveError가 맡는다)
function savedToast(msg) { Store.flush().then(() => toast(newsOr(msg)), () => {}); }

const Sheets = [];
// 뒤로 단추는 화면 맨 아래에 둔다. 뒤로 가기 단추가 없는 아이폰에서도 엄지가 닿는다. 화면에서는 아래 줄(#backbar), 화면을 다 덮는 창에서는 저장 단추와 같은 줄
const backMark = () => `${Icon.svg('left', 24, 2.4)}<span>${$t('뒤로')}</span>`;
function backInFoot(box) {
  const rec = box.querySelector('.rec') || box; let f = rec.querySelector(':scope > .foot'); if (!f) { f = document.createElement('div'); f.className = 'foot'; rec.appendChild(f); }
  let row = f.querySelector('.row'); if (!row) { row = document.createElement('div'); row.className = 'row'; const b = [...f.children].filter(x => x.matches('button')).pop(); if (b) b.replaceWith(row); else f.appendChild(row); if (b) row.appendChild(b); }
  row.insertAdjacentHTML('afterbegin', `<button class="bk0" data-close>${backMark()}</button>`);
}
function openSheet(title, html, onMount, opt = {}) {
  const el = document.createElement('div');
  el.className = 'sheet' + (opt.full ? ' full' : '') + (opt.still ? ' still' : '');
  el.innerHTML = $t`<div class="back" data-close></div><div class="sp" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sh"><h2 tabindex="-1">${esc(title)}</h2><button class="ib" data-close aria-label="닫기">${Icon.svg('close', 24, 2.2)}</button></div><div class="body">${html}</div></div>`;
  el._from = document.activeElement;
  $('#sheets').appendChild(el); Sheets.push(el);
  document.body.style.overflow = 'hidden'; $('#app').inert = true;
  Sheets.slice(0, -1).forEach(x => { x.inert = true; });
  Back.arm();
  const box = el.querySelector('.body');
  if (opt.full) backInFoot(box);
  if (onMount) onMount(box, el);
  if (!el.contains(document.activeElement)) el.querySelector('h2').focus({ preventScroll: true });
  return el;
}
function closeSheet() {
  const el = Sheets.pop(); if (!el) return false; if (el._bye) el._bye();
  el.remove();
  const top = Sheets[Sheets.length - 1];
  if (top) top.inert = false; else { document.body.style.overflow = ''; $('#app').inert = false; }
  if (el._from && el._from.isConnected) el._from.focus({ preventScroll: true });
  return true;
}
function closeSheets() { while (closeSheet()); }
function confirmSheet(title, msg, onYes, yes = $t('지우기'), danger = true) {
  openSheet(title, $t`<p class="lead" style="margin:6px 0 20px">${msg}</p>
    <div class="row"><button class="btn line" data-x="no">취소</button><button class="btn ${danger ? 'red' : 'cta wood'}" data-x="yes">${esc(yes)}</button></div>`, box => {
    box.querySelector('[data-x="no"]').onclick = closeSheet;
    box.querySelector('[data-x="yes"]').onclick = () => { closeSheet(); onYes(); };
  });
}
function saveErrorSheet() {
  if (Sheets.some(x => x.dataset.err)) return;
  openSheet($t('저장하지 못했어요'), $t`<p class="lead" style="margin:6px 0 20px">방금 바꾼 내용이 아직 휴대폰에 저장되지 않았어요. <b>이대로 앱을 닫으면 사라져요.</b> 백업 파일을 먼저 저장하고, 휴대폰의 저장 공간을 확인한 뒤 다시 시도해 주세요.</p>
    <div class="row"><button class="btn line" data-x="bk">백업 저장</button><button class="btn cta wood" data-x="re">다시 시도</button></div>`, (box, el) => {
    el.dataset.err = 1;
    box.querySelector('[data-x="bk"]').onclick = () => saveBackup();
    box.querySelector('[data-x="re"]').onclick = () => { closeSheet(); Store.save(true); savedToast($t('저장했어요')); };
  });
}

/* ---------- 뒤로 가기 ----------
   뒤로 가기를 누를 때마다 맨 위의 창이나 화면을 하나 닫고, 더 닫을 것이 없으면 나갈지 묻는다.
   크롬은 화면을 누르지 않은 채 새로 만든 방문 기록을 뒤로 가기에서 건너뛴다. 그래서 뒤로 갈 때마다 한 칸씩 만들지 않고,
   화면을 누를 때마다 미리 여러 칸(DEEP)을 채워 둔다. 연달아 눌러도 그만큼은 앱 안에 머문다 */
const Back = {
  DEEP: 12, at: 0, leaving: false,
  push(n) { try { while (this.at < n) { history.pushState({ mf: this.at + 1 }, ''); this.at++; } } catch (e) { /* 무시 */ } },
  arm() { if (!this.at) this.push(1); },
  fill() { if (!this.leaving) this.push(this.DEEP); },
  pop(e) {
    const to = (e && e.state && e.state.mf) || 0, on = to < this.at; this.at = to; if (location.hash || !on) return;       // 앞으로 가기와 #new 같은 바로 가기는 그냥 둔다
    if (this.leaving) { this.leaving = false; return; }
    const top = Sheets[Sheets.length - 1]; if (top && top.dataset.exit) return;                             // 묻는 중에 또 눌러도 나가지 않는다
    if (closeSheet() || goBack()) return;
    if (App.tab !== 'cal') { home('cal'); return; }
    askExit();
  },
};
function askExit() {
  openSheet($t('앱을 나갈까요?'), $t`<div class="row" style="margin-top:14px"><button class="btn line" data-x="out">나가기</button><button class="btn cta wood" data-x="stay">계속 쓰기</button></div>`, (box, el) => {
    el.dataset.exit = 1; box.querySelector('[data-x="stay"]').onclick = closeSheet;
    box.querySelector('[data-x="out"]').onclick = () => {
      closeSheet(); Store.flush().catch(() => {}).then(() => {
        const n = Back.at; Back.leaving = true; if (n) history.go(-n); else Back.leaving = false;                // 미리 채운 칸을 모두 지나 맨 처음으로
        setTimeout(() => { window.close(); setTimeout(() => { if (!document.hidden) toast($t('뒤로 가기를 한 번 더 누르면 나가요')); }, 250); }, 150);
      });
    };
  });
}
function go(name, args = {}) {
  App.catMove = '';
  const cur = App.pages[App.pages.length - 1]; (cur || App).scroll = window.scrollY;
  App.pages.push({ name, ...args }); Back.arm(); render(); window.scrollTo(0, 0);
}
const atHello = () => App.pages.length === 1 && App.pages[0].name === 'hello';
function goBack() {
  if (!App.pages.length || atHello()) return false;
  App.pages.pop(); render();
  const cur = App.pages[App.pages.length - 1]; window.scrollTo(0, (cur || App).scroll || 0); return true;
}
function home(tab) { closeSheets(); App.pages = []; if (tab) App.tab = tab; render(); window.scrollTo(0, 0); }

/* ---------- 테마 ----------
   [번호, 이름, 휴대폰 맨 윗줄 색]. 색은 css/themes.css(나무는 app.css)에 있다. 설정에는 처음 이름 그대로 wood로 저장한다 */
const THEMES = {
  '사진': [['p-xmas', $t('크리스마스'), '#424734'], ['p-dawn', $t('겨울 새벽'), '#3E496B'], ['p-jeju', $t('제주 바다'), '#314D60'], ['p-rock', $t('주상절리'), '#31383E'], ['p-reed', $t('억새'), '#D2CFC3'], ['p-mount', $t('산방산'), '#4C5C5B'], ['p-han', $t('한강'), '#CFD0CF'], ['p-dusk', $t('분홍 구름'), '#DFD6EB'], ['p-sunset', $t('노을'), '#D1C6B6'], ['p-sky', $t('하늘'), '#BACDE0'], ['p-sea', $t('바다'), '#F1E8EF'], ['p-river', $t('강물'), '#46627B'], ['p-pond', $t('연못'), '#3D4439'], ['p-bamboo', $t('대숲'), '#253A28'], ['p-bird', $t('참새'), '#C9D2B6'], ['p-walk', $t('산책길'), '#494B3D'], ['p-eave', $t('처마'), '#2D4F63'], ['p-hanok', $t('한옥 밤'), '#2F1E16'], ['p-moon', $t('달밤'), '#121E2B'], ['p-star', $t('별밤'), '#070616'], ['p-snow', $t('눈'), '#3B525D']],
  '단색': [['c-mist', $t('안개'), '#E6E9EB'], ['c-sky', $t('하늘색'), '#D4ECFF'], ['c-mint', $t('민트'), '#D1F1E8'], ['c-grass', $t('풀색'), '#DEEED6'], ['c-butter', $t('버터'), '#EFE9CA'], ['c-sand', $t('모래'), '#EFE7DC'], ['c-peach', $t('살구'), '#FDE3D3'], ['c-rose', $t('장미'), '#FEE0E5'], ['c-lilac', $t('라일락'), '#EEE3FC'], ['c-indian', $t('인디안 핑크'), '#E1ABAA'], ['c-azalea', $t('진달래'), '#E9A2C3'], ['c-coral', $t('산호'), '#F9A08B'], ['c-latte', $t('라떼'), '#D3B49A'], ['c-mustard', $t('겨자'), '#DBB55E'], ['c-olive', $t('올리브'), '#B8C188'], ['c-jade', $t('옥색'), '#89CAB5'], ['c-denim', $t('청바지'), '#97BFE9'], ['c-lavender', $t('라벤더'), '#BBB1EB'], ['c-navy', $t('남색'), '#263E6D'], ['c-teal', $t('청록'), '#004950'], ['c-pine', $t('소나무'), '#184B33'], ['c-violet', $t('보라'), '#483269'], ['c-plum', $t('자두'), '#57304F'], ['c-wine', $t('와인'), '#652A33'], ['c-brick', $t('벽돌'), '#652D1B'], ['c-choco', $t('초콜릿'), '#533929'], ['c-ink', $t('먹'), '#3D4045']],
  '나무': [['birch', $t('자작나무'), '#F5E8D0'], ['ash', $t('물푸레나무'), '#ECE8E0'], ['oak', $t('참나무'), '#EFD9B0'], ['cherry', $t('벚나무'), '#F4DCCB'], ['walnut', $t('호두나무'), '#DFCBB6']],
};
const ALL_THEMES = Object.values(THEMES).flat(), themeOf = k => ALL_THEMES.find(x => x[0] === k) || THEMES['나무'][0];
function paintTheme(k) { const w = themeOf(k); document.documentElement.dataset.wood = w[0]; const m = $('meta[name="theme-color"]'); if (m) m.content = w[2]; try { localStorage.setItem('moneyfit.top', w[2]); } catch (e) { /* 다음에 열 때 기본 색으로 시작한다 */ } }

/* ---------- 돈 표시 (금액 가리기 반영) ---------- */
const hidden = () => S.settings.hideAmounts;
const won = n => (hidden() ? '•••••' : U.won(n));
const wonS = n => (hidden() ? '•••••' : U.wonS(n));
const signed = n => (hidden() ? '•••••' : U.signed(n));
const shortWon = n => { const s = hidden() ? '••' : U.short(n, S.settings.fs === 'xl'); return `<span class="num" style="--n:${U.wide(s).toFixed(2)}">${s}</span>`; };

/* ---------- 기간 ---------- */
function periodRange(unit, cursor) {
  const ws = S.settings.weekStart;
  if (unit === 'day') return { from: cursor, to: cursor, year: $t`${cursor.slice(0, 4)}년`, label: U.fmtDate(cursor) };
  if (unit === 'week') { const a = U.weekStart(cursor, ws), b = U.weekEnd(cursor, ws); return { from: a, to: b, year: $t`${a.slice(0, 4)}년`, label: `${U.fmtDateShort(a)} ~ ${U.fmtDateShort(b)}` }; }
  if (unit === 'year') return { from: U.yearStart(cursor), to: U.yearEnd(cursor), year: '', label: $t`${cursor.slice(0, 4)}년` };
  const sd = S.settings.monthStartDay || 1, d = U.parse(cursor);            // 월급날에 맞춘 한 달
  const from = sd === 1 ? U.monthStart(cursor) : U.ymd(new Date(d.getFullYear(), d.getMonth() - (d.getDate() >= sd ? 0 : 1), sd));
  const to = sd === 1 ? U.monthEnd(from) : U.addDays(U.addMonths(from, 1), -1);
  return { from, to, year: $t`${from.slice(0, 4)}년` + (sd === 1 ? '' : $t`, ${sd}일부터`), label: $t`${U.parse(from).getMonth() + 1}월` };
}
const shiftPeriod = (unit, c, n) => unit === 'day' ? U.addDays(c, n) : unit === 'week' ? U.addDays(c, n * 7) : U.addMonths(unit === 'month' ? periodRange('month', c).from : c, unit === 'year' ? n * 12 : n);
const dayLabel = d => $t`${+d.slice(8)}일 ${U.weekday(d)}요일`;
const fullDay = d => $t`${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${U.weekday(d)}요일`;
// 처음부터 들어 있는 카테고리는 고른 언어로, 직접 지은 이름은 그대로
const catName = c => (c ? catWord(c.name) : $t('카테고리 없음')), catWord = n => (($t.code !== 'ko' && builtinCats().has(n) ? $t(n) : n).replace(/\//g, '·'));
let catSet = null; const builtinCats = () => catSet || (catSet = new Set([...DEFAULT_CATEGORIES.map(c => c.name), ...Object.values(BOOK_KINDS).flatMap(k => (k.cats || []).map(c => c[0]))]));
const AWAY = 'away', AWAY_NAME = $t('머니핏에 없는 계좌');      // 머니핏에 등록하지 않은 내 계좌. 옮긴 돈으로만 적는다
const acctName = id => { const a = Store.account(id); return a ? a.name : $t('지운 계좌'); };

/* ---------- 장부 ---------- */
const multi = () => Store.bookList().length > 1;
const bookName = () => (Store.bookOf(Store.book()) || {}).name || '';
const small = s => { const x = [multi() && esc(bookName()), s].filter(Boolean).join(', '); return x ? `<small>${x}</small>` : ''; };      // 제목 위 작은 글씨: 장부 이름과 연도
// 다른 장부를 잠깐 펼쳐 계산한다
const inBook = (d, fn) => Store.withBook(d, () => { const keep = S; S = d; try { return fn(); } finally { S = keep; } });
// 열지 않은 장부의 밀린 고정 지출과 만기도 그날그날 기록한다. 많이 밀렸으면 그 장부를 열었을 때 물어본다
function tendOthers() {
  Object.entries(Store.others()).forEach(([id, d]) => {
    const n = inBook(d, () => { const bal = Store.balances(); return Store.pendingRules().length + S.accounts.filter(a => (a.term && a.term.auto && Term.isDue(a, bal[a.id].bal)) || (a.bond && a.bond.auto && bondDue(a))).length; });
    if (n > 0 && n <= 15) Store.tend(id, x => inBook(x, () => { autoMature(); autoBond(); Store.runRules(); })).catch(() => {});
  });
}

/* ---------- 공통 조각 ---------- */
const ib = (act, icon, label, data = '') => `<button class="ib" data-act="${act}" ${data} aria-label="${esc(label)}">${Icon.svg(icon, 24, 2.3)}</button>`;
const menuBtn = () => (multi() ? ib('books', 'books', $t('장부 바꾸기')) : '') + ib('page', 'menu', $t('전체 메뉴'), 'data-v="menu"');
const subTop = (title, right = '', over = '') => `<div class="top wood"><div class="bar1"><div class="grow"><h1 class="plain ellip">${over ? `<small>${esc(over)}</small>` : ''}${esc(title)}</h1></div>${right}</div></div>`;
function monthTop(suffix, right) {
  const r = periodRange('month', App.cursor), p = periodRange('month', shiftPeriod('month', App.cursor, -1)), n = periodRange('month', shiftPeriod('month', App.cursor, 1));
  return $t`<div class="bar1"><div>${ib('month', 'left', $t`${p.year} ${p.label} 보기`, 'data-v="-1"')}<h1><button data-act="pickMonth" aria-label="${r.year} ${r.label}${suffix}, 다른 달 고르기">${small(r.year)}${r.label}${suffix}</button></h1>${ib('month', 'right', $t`${n.year} ${n.label} 보기`, 'data-v="1"')}</div><div>${right}</div></div>`;
}
const kv = (k, v, cls = '') => `<div class="kv">${k}<b class="num ${cls}">${v}</b></div>`;
const seg = (act, list, on, cls = '') => `<div class="seg ${cls}" role="group">${list.map(([k, n]) => `<button class="${k === on ? 'on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${k === on}">${n}</button>`).join('')}</div>`;
// 이름 왼쪽, 지금 값 오른쪽. 메뉴와 설정이 같은 모양을 쓴다
const nav = (act, data, title, value = '', icon = '', cls = '') => `<button class="li nav ${cls}" data-act="${act}" ${data}>${icon ? Icon.svg(icon, 24, 1.9) : ''}<span class="t">${title}</span><span class="v num">${value}</span>${Icon.svg('next', 18, 2)}</button>`;
const facts = rows => { const xs = rows.filter(Boolean); return xs.length ? `<dl class="facts num">${xs.map(([k, v, cls]) => `<div><dt>${k}</dt><dd class="${hidden() && String(v).includes('•') ? '' : cls || ''}">${v}</dd></div>`).join('')}</dl>` : ''; };   // 금액을 가리면 빨간색도 숨긴다
const li = (act, data, icon, title, sub, right) => `<button class="li" data-act="${act}" ${data}>${Icon.chip(icon)}<span class="t">${title}${sub ? `<small>${sub}</small>` : ''}</span>${right || Icon.svg('next', 20, 2.2)}</button>`;

/* 기록 한 줄 */
function txRow(t, where) {             // where: 찾기 결과처럼 어느 계좌인지도 보여줄 때
  const a = Store.account(t.accountId), c = Store.category(t.categoryId), cur = a ? a.currency : t.currency || U.base(), memo = t.memo ? esc(t.memo) : '', at = esc(acctName(t.accountId));
  let icon = Icon.cat(c), title = memo || esc(catName(c)), sub = [where && memo && esc(catName(c)), where && at], amt, cls = '';
  if (t.kind === 'expense') amt = '-' + won(t.krw);
  else if (t.kind === 'income') { amt = '+' + won(t.krw); cls = 'inc'; }
  else if (t.kind === 'refund') { icon = 'back'; title = memo || $t('환급'); sub = [$t`${+t.refMonth.slice(5)}월 ${esc(catName(c))}에서 빼기`, where && at]; amt = '+' + won(t.krw); cls = 'inc'; }
  else if (t.kind === 'transfer') { icon = 'swap'; title = memo || moveWord(t); sub = [memo && moveWord(t) !== $t('이체') && moveWord(t), `${at} → ${esc(acctName(t.toAccountId))}`]; amt = won(t.krw); cls = 'soft'; }
  else if (t.kind === 'move') { const p = t.peer || {}, o = esc(t.peer ? p.name || $t('다른 장부') : AWAY_NAME); icon = 'swap'; title = memo || (t.amount < 0 ? $t`${toward(o)} 보냄` : $t`${o}에서 받음`); sub = [t.amount < 0 ? `${at} → ${o} ${esc(p.acctName || '')}` : `${o} ${esc(p.acctName || '')} → ${at}`]; amt = signed(t.krw); cls = 'soft'; }
  else if (t.sid && ['buy', 'sell', 'hold', 'split'].includes(t.kind)) { icon = 'up'; title = esc(stockName(a, t.sid)); sub = [stockWhat(t, a), where && at]; amt = t.kind === 'split' ? '' : t.kind === 'sell' ? signed(t.krw) : won(t.krw); cls = t.kind !== 'sell' ? 'soft' : t.amount < 0 ? 'red' : 'inc'; }
  else if (t.kind === 'price') { icon = 'up'; title = $t('시세 갱신'); sub = [at, changed(t)]; amt = won((Store.balanceAfter(t.id) || 0) * (t.rate || 1)); cls = 'soft'; }
  else if (t.kind === 'sell') { icon = 'up'; title = memo || (a ? kindOf(a).sell : '') || $t('매도'); sub = [$t`매도 ${t.amount < 0 ? $t('손실') : $t('이익')}`, at]; amt = signed(t.krw); cls = t.amount < 0 ? 'red' : 'inc'; }
  else { const val = t.kind === 'valuation'; icon = val ? 'up' : 'fix'; title = memo || (val ? (a && kindOf(a).value) || $t('평가금액') : $t('잔액 맞추기')); sub = [at, changed(t)]; amt = won(t.amount * (t.rate || 1)); cls = 'soft'; }
  if (t.kind === 'sell' && hidden()) { sub = [$t('매도'), where && at]; cls = 'soft'; }      // 금액을 가리면 이익인지 손실인지도 가린다
  if (t.rid && where) sub.push($t('자동 기록'));
  if (t.date > U.today()) sub.push($t('예정'));
  sub = sub.filter(Boolean).join(', ');
  return `<button class="tx" data-act="tx" data-id="${esc(t.id)}" aria-label="${[title, memo && ['expense', 'income'].includes(t.kind) && esc(catName(c)), sub, amt].filter(Boolean).join(', ')}">${Icon.chip(icon)}<span class="t"><span class="ellip" style="display:block">${title}</span>${sub ? `<small class="ellip">${sub}</small>` : ''}</span><span class="a num ${cls}">${amt}${cur !== U.base() && !['valuation', 'adjust', 'sell', 'price', 'hold', 'split'].includes(t.kind) && !hidden() ? `<small>${U.fx(t.amount, cur)}</small>` : ''}</span></button>`;
}
// 평가금액·잔액 맞추기: 얼마나 달라졌는지. 이익이나 손실이라고 하지 않는다
// 종목 기록에 붙는 설명
const stockWhat = (t, a) => (hidden() ? { buy: $t('매수'), sell: $t('매도'), hold: $t('등록'), split: $t('주식 분할') }[t.kind] : t.kind === 'split' ? $t`1주가 ${qtyText(t.ratio)}로 나뉨` : t.kind === 'hold' ? $t`${qtyText(t.qty)} 등록` : $t`${qtyText(t.qty)} ${t.kind === 'buy' ? $t('매수') : $t`매도 ${t.amount < 0 ? $t('손실') : $t('이익')}`}, 1주\u00a0${unitText(a, t.price)}`);
function changed(t) {
  if (t.kind === 'valuation' && Store.isFirstValue(t.id)) return $t('처음 등록한 금액');
  const a = Store.account(t.accountId), d = (t.kind === 'price' ? Store.balanceAfter(t.id) || 0 : t.amount) - Store.balanceBefore(t.id);
  return Math.abs(d) < .005 ? $t('그대로') : `${hidden() ? '•••••' : U.fx(Math.abs(d), a ? a.currency : U.base())} ${d > 0 ? $t('늘어남') : $t('줄어남')}`;
}
const ruleRow = u => { const { d, r } = u, c = Store.category(r.categoryId); return $t`<button class="tx" data-act="rule" data-id="${esc(r.id)}">${Icon.chip(r.kind === 'transfer' ? 'swap' : Icon.cat(c))}<span class="t">${esc(r.name)}<small>고정 ${r.kind === 'income' ? $t('수입') : r.kind === 'transfer' ? $t('이체') : $t('지출')}</small></span><span class="a num ${r.kind === 'income' ? 'inc' : 'dim'}">${r.kind === 'income' ? '+' : r.kind === 'expense' ? '-' : ''}${won(ruleKrw(r))}</span></button>`; };
const ruleKrw = r => { const a = Store.account(r.accountId); return r.amount * (a ? Store.rate(a.currency) || 1 : 1); };
function dayGroups(list, limit = 1e9, opt = {}) {
  const by = new Map(); let n = 0;
  for (const t of list) { if (n++ >= limit) break; (by.get(t.date) || by.set(t.date, []).get(t.date)).push(t); }
  return [...by].map(([d, items]) => {
    const real = items.filter(t => ['expense', 'income', 'refund'].includes(t.kind)), o = U.sum(real.filter(t => t.kind === 'expense').map(t => t.krw || 0)), i = U.sum(real.filter(t => t.kind !== 'expense').map(t => t.krw || 0));
    return `<section><h3 class="dayh"><span>${!opt.full && d.slice(0, 7) === App.cursor.slice(0, 7) ? dayLabel(d) : (d.slice(0, 4) === U.today().slice(0, 4) ? '' : $t`${d.slice(0, 4)}년 `) + fullDay(d)}</span>${real.length > 1 ? `<span class="num">${[i && '+' + won(i), o && '-' + won(o)].filter(Boolean).join('&ensp;')}</span>` : ''}</h3>${items.map(t => txRow(t, opt.where)).join('')}</section>`;
  }).join('');
}
// 받침에 맞춰 '로'와 '으로'를 고른다
const toward = n => { if ($t.code !== 'ko') return n; const k = n.charCodeAt(n.length - 1) - 0xAC00, e = k >= 0 && k < 11172 ? k % 28 : 0; return n + (e && e !== 8 ? $t('으로') : $t('로')); };
// 통장 내역처럼: 달마다 들어온 돈과 나간 돈, 한 줄에 날짜·이름·금액 하나씩
function ledger(list, acct, limit) {
  const F = n => (hidden() ? '•••••' : U.fx(n, acct.currency)), months = new Map();
  const flowIn = t => t.kind === 'income' || t.kind === 'refund' ? t.amount : t.kind === 'expense' ? -t.amount : t.kind === 'move' ? t.amount : t.kind !== 'transfer' ? 0 : t.toAccountId === acct.id ? (t.toAmount != null ? t.toAmount : t.amount) : -t.amount;
  list.forEach((t, k) => { const m = t.date.slice(0, 7), g = months.get(m) || months.set(m, { i: 0, o: 0, rows: [] }).get(m), v = flowIn(t); if (v > 0) g.i += v; else g.o -= v; if (k < limit) g.rows.push([t, v]); });
  return [...months].filter(([, g]) => g.rows.length).map(([m, g]) => {
    let last = '';
    return `<section class="led"><h3><b>${m.slice(0, 4) === U.today().slice(0, 4) ? '' : $t`${m.slice(0, 4)}년 `}${$t`${+m.slice(5)}월`}</b><span class="num">${g.i ? `<span class="inc">+${F(g.i)}</span>` : ''}${g.o ? `<span>-${F(g.o)}</span>` : ''}</span></h3>${g.rows.map(([t, v]) => {
      const c = Store.category(t.categoryId), memo = t.memo ? esc(t.memo) : '', day = t.date === last ? '' : $t`${+t.date.slice(8)}일`; last = t.date;
      let name = memo || esc(catName(c)), sub = '', amt = (v < 0 ? '-' : '+') + F(Math.abs(v)), cls = v > 0 ? 'inc' : '';
      if (t.kind === 'transfer') { const other = esc(acctName(v > 0 ? t.accountId : t.toAccountId)), word = moveWord(t), own = word !== $t('이체'); name = memo || (own ? word : v > 0 ? $t`${other}에서 받음` : $t`${toward(other)} 보냄`); sub = [memo && own && word, (memo && memo !== other) || own ? (v > 0 ? $t`${other}에서` : toward(other)) : ''].filter(Boolean).join(', '); }
      else if (t.kind === 'refund') name = memo || $t('환급');
      else if (t.kind === 'move') { const o = esc(t.peer ? t.peer.name || $t('다른 장부') : AWAY_NAME); name = memo || (v > 0 ? $t`${o}에서 받음` : $t`${toward(o)} 보냄`); sub = memo ? (t.peer ? (v > 0 ? $t`${o} 장부에서` : $t`${o} 장부로`) : (v > 0 ? $t`${o}에서` : `${toward(o)}`)) : ''; }
      else if (t.sid && ['buy', 'sell', 'hold', 'split'].includes(t.kind)) { name = esc(stockName(acct, t.sid)); sub = stockWhat(t, acct); amt = t.kind === 'split' ? '' : t.kind === 'sell' ? (t.amount < 0 ? '-' : '+') + F(Math.abs(t.amount)) : F(t.amount); cls = t.kind !== 'sell' ? 'soft' : t.amount < 0 ? 'red' : 'inc'; }
      else if (t.kind === 'price') { name = $t('시세 갱신'); sub = changed(t); amt = F(Store.balanceAfter(t.id) || 0); cls = 'soft'; }
      else if (t.kind === 'sell') { name = memo || kindOf(acct).sell || $t('매도'); sub = $t`매도 ${t.amount < 0 ? $t('손실') : $t('이익')}`; amt = (t.amount < 0 ? '-' : '+') + F(Math.abs(t.amount)); cls = t.amount < 0 ? 'red' : 'inc'; }
      else if (t.kind === 'valuation' || t.kind === 'adjust') { name = memo || (t.kind === 'valuation' ? kindOf(acct).value || $t('평가금액') : $t('잔액 맞추기')); sub = changed(t); amt = F(t.amount); cls = 'soft'; }
      if (t.kind === 'sell' && hidden()) { sub = $t('매도'); amt = '•••••'; cls = 'soft'; }
      if (t.date > U.today()) sub = [sub, $t('예정')].filter(Boolean).join(', ');
      return `<button class="tx" data-act="tx" data-id="${esc(t.id)}" aria-label="${U.fmtDate(t.date)}, ${name}, ${amt}"><span class="d num">${day}</span><span class="t"><span class="ellip" style="display:block">${name}</span>${sub ? `<small class="ellip">${sub}</small>` : ''}</span><span class="a num ${cls}">${amt}</span></button>`;
    }).join('')}</section>`;
  }).join('');
}

/* ============================================================ 그리기 */
const TABS = { cal: tabCal, list: tabList, budget: tabBudget, stats: tabStats, assets: tabAssets };
const PAGES = {};                 // forms.js가 나머지를 채운다
// 기록 단추가 여는 종류: 달력은 지출·수입 보기를, 내역은 고른 필터를 따른다
const addKind = () => (App.tab === 'cal' ? App.calKind : App.tab === 'list' && ['income', 'transfer'].includes(App.filter) ? App.filter : 'expense');
function render() {
  S = Store.get(); U.setBase(S.settings.base); goalsMet(); if (App.news) setTimeout(() => { if (App.news) toast(newsOr('')); }, 700);
  document.documentElement.dataset.fs = S.settings.fs; paintTheme(S.settings.wood);
  const p = App.pages[App.pages.length - 1];
  const bar = !!p && !['hello', 'start'].includes(p.name); $('#app').classList.toggle('sub', !!p); $('#app').classList.toggle('hasback', bar); $('#backbar').hidden = !bar; $('#backbar').innerHTML = backMark();
  $('#view').innerHTML = p ? PAGES[p.name](p) : TABS[App.tab]();
  U.$$('#tabbar .tab').forEach(b => { const on = b.dataset.tab === App.tab; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const what = { income: $t('수입 '), transfer: $t('이체 ') }[addKind()] || '', day = App.tab === 'cal' && App.sel !== U.today() ? $t`${+App.sel.slice(8)}일 ` : ''; $('#fab').hidden = !!p; $('#app').classList.toggle('fab', !$('#fab').hidden); $('#fab').innerHTML = S.accounts.length ? $t`${Icon.svg('plus', 22, 2.4)}${day}${what}기록` : Icon.svg('plus', 22, 2.4) + $t('통장 등록');
}

/* ---------- 달력 ---------- */
const HEAT = [5e3, 1e4, 3e4, 5e4, 1e5, 5e5, 1e6];
function tabCal() {
  const r = periodRange('month', App.cursor), today = U.today(), f = Store.flow(r.from, r.to), budget = S.settings.budgetTotal;
  if (App.sel < r.from || App.sel > r.to) App.sel = today >= r.from && today <= r.to ? today : r.from > today ? r.from : (S.txs.filter(t => t.date >= r.from && t.date <= r.to).map(t => t.date).sort().pop() || r.to);
  const sel = App.sel, by = {}, out = new Set(S.accounts.filter(a => a.include === false).map(a => a.id));
  S.txs.forEach(t => {
    if (t.date < r.from || t.date > r.to) return;
    const b = by[t.date] || (by[t.date] = { e: 0, i: 0 });
    if (out.has(t.accountId)) return;
    if (t.kind === 'expense') b.e += t.krw || 0; else if (t.kind === 'income') b.i += t.krw || 0;
  });
  const due = {}; Store.upcoming(r.from, r.to).forEach(u => { (due[u.d] = due[u.d] || []).push(u); });
  const inc = App.calKind === 'income', key = inc ? 'i' : 'e', word = inc ? $t('수입') : $t('지출');
  // 색 단계: 0원은 흰색, 5천·1만·3만·5만·10만·50만·100만 원에서 한 단계씩 짙어진다 (색은 css/themes.css)
  const heat = v => (v > 0 ? 1 + HEAT.filter(x => v >= x * U.scale()).length : 0);
  const ws = S.settings.weekStart, a = U.weekStart(r.from, ws), z = U.weekEnd(r.to, ws); let cells = '';
  for (let d = a; d <= z; d = U.addDays(d, 1)) {
    if (d < r.from || d > r.to) { cells += '<span></span>'; continue; }
    const v = by[d] ? by[d][key] : 0, h = Holiday.name(d), dow = U.parse(d).getDay(), dd = due[d] && due[d].filter(u => u.r.kind === App.calKind), red = h || dow === 0;
    const dx = dd && dd.length ? U.sum(dd.map(u => ruleKrw(u.r))) : 0;
    const say = [dayLabel(d), h, v ? `${word} ${won(v)}` : '', dx ? $t`고정 ${word} ${won(dx)} 예정` : ''].filter(Boolean).join(', ');
    cells += `<button class="day l${!v && (inc || d > today) ? 'n' : heat(v)}${red ? ' h' : ''}${d > today ? ' f' : ''}${dx && !v ? ' due' : ''}${d === sel ? ' sel' : ''}" data-act="day" data-d="${d}" aria-label="${esc(say)}" aria-pressed="${d === sel}"><b>${+d.slice(8)}</b>${v ? shortWon(v) : dx ? shortWon(dx) : '<span class="num"></span>'}</button>`;
  }
  const names = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);
  const day = by[sel] ? by[sel][key] : 0, list = Store.txsIn(sel, sel), h = Holiday.name(sel), ddue = due[sel] || [], ends = sel <= today ? [] : S.accounts.filter(a => !a.archived).flatMap(a => { const F = n => (hidden() ? '•••••' : U.fx(n, a.currency)), bal = Store.balances()[a.id].bal; return [a.term && a.term.end === sel && bal > 0 && (p => [a, $t('만기'), p.known ? $t('세금을 뺀 이자까지 받을 돈') : $t('원금'), F(p.total)])(Term.plan(a, bal)), a.bond && bal > 0 && a.bond.every && Bond.dates(a.bond, U.addDays(sel, -1), sel).length && [a, $t('이자'), $t('세금을 뺀 이자'), F(Bond.coupon(a.bond, digitsOf(a)).net)], a.bond && bal > 0 && a.bond.end === sel && [a, $t('만기'), $t('돌려받을 돈'), F(a.bond.face)], isEst(a) && estOf(a).end === sel && [a, $t('계약 끝나는 날'), '', '']].filter(Boolean); });
  const left = budget - f.expense;
  return `<div class="top wood">${monthTop('', menuBtn())}</div>
    <div class="blk sum"><div class="calsum"><p class="calbig"><span>${word}</span><b class="num">${won(inc ? f.income : f.expense)}</b></p>${seg('calKind', [['expense', $t('지출')], ['income', $t('수입')]], App.calKind)}</div>
      <p class="calsub num"><span>${inc ? $t`지출 ${won(f.expense)}` : $t`수입 ${won(f.income)}`}</span>${budget ? `<span class="${left < 0 ? 'red' : ''}">${left < 0 ? $t('예산 초과') : $t('남은 예산')} ${won(Math.abs(left))}</span>` : ''}</p>
    <div class="cal"><div class="wk" aria-hidden="true">${names.map(i => `<span class="${i ? '' : 'h'}">${U.WD[i]}</span>`).join('')}</div><div class="days">${cells}</div></div></div>
    <div class="blk panel">${ripeNotice()}<div class="between dayt"><h2>${dayLabel(sel)}${h ? ` <span class="holi">${esc(h)}</span>` : ''}</h2><div class="daysum num">${day ? `${word} <b>${won(day)}</b>` : ''}</div></div>
      ${list.map(t => txRow(t)).join('')}${ddue.map(u => ruleRow({ r: u.r })).join('')}${ends.map(([a, w, why, n]) => `<button class="tx" data-act="acct" data-id="${esc(a.id)}">${Icon.chip(Icon.ACCT[a.type] || 'box')}<span class="t"><span class="ellip" style="display:block">${esc(a.name)} ${w}</span>${why ? `<small class="ellip">${why}</small>` : ''}</span><span class="a num soft">${n}</span></button>`).join('')}
      ${list.length || ddue.length || ends.length ? '' : `<p class="dim" style="padding:4px 0 8px">${!S.accounts.length ? $t('편하게 둘러보세요. 통장을 하나 등록하면 기록할 수 있어요.') : sel > today ? $t('예정된 기록이 없어요.') : $t('기록이 없어요.')}</p>`}
      ${notice()}
    </div>`;
}
// 아이폰 사파리는 오래 안 쓴 사이트의 기록을 지울 수 있다. 홈 화면에 추가한 앱은 그렇지 않다
const inSafari = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !navigator.standalone;
// 만기가 된 예금은 맨 위에서 먼저 알려준다
function ripeNotice() {
  const bal = Store.balances(), a = S.accounts.find(x => Term.isDue(x, bal[x.id].bal)), b = !a && S.accounts.find(x => bondDue(x));
  if (b) return $t`<div class="alert" style="margin:0 0 20px"><span class="grow">${esc(b.name)} ${bondDue(b).over ? $t('만기가 됐어요.') : $t('이자 받는 날이 됐어요.')}</span><button class="btn sm" data-act="bondDue" data-id="${esc(b.id)}">확인</button></div>`;
  return a ? $t`<div class="alert" style="margin:0 0 20px"><span class="grow">${esc(a.name)} 만기가 됐어요.</span><button class="btn sm" data-act="mature" data-id="${esc(a.id)}">확인</button></div>` : '';
}
// 한 번에 하나만 알려준다
function notice() {
  const box = (text, act, btn, more = '') => `<div class="alert"><span class="grow">${text}</span>${more}<button class="btn sm" ${act}>${btn}</button></div>`;
  if (S.settings.sample) return box($t('지금은 예시로 넣은 기록이에요.'), 'data-act="endSample"', $t('지우고 시작'));
  if (inSafari() && !(S.settings.homeSnooze >= U.today())) return box($t('홈 화면에 추가해 주세요. 사파리에서만 쓰면 오래 안 열었을 때 기록이 지워질 수 있어요.'), 'data-act="page" data-v="help"', $t('방법'), $t('<button class="lnk" data-act="homeLater">나중에</button>'));
  if (rested()) return box($t`마지막 기록이 ${restDays()}일 전이에요. 지금 잔액부터 이어서 적을 수 있어요.`, 'data-act="restart"', $t('잔액 적기'), $t('<button class="lnk" data-act="restLater">나중에</button>'));
  const due = backupDue();
  if (due) return box(due, `data-act="${S.settings.gAt ? 'gBackup' : 'backup'}"`, S.settings.gAt ? $t('구글에 백업') : $t('백업'), $t`<button class="lnk" data-act="snooze">나중에</button>`);
  return '';
}
function backupDue() {
  const s = S.settings, t = U.today(); if (!s.backupDays || (s.backupSnooze && s.backupSnooze >= t)) return '';
  const since = s.lastBackup, fresh = S.txs.filter(x => !since || U.ymd(new Date(x.createdAt || 0)) > since).length;
  if (fresh < 10) return '';
  if (!since) return U.daysBetween(S.createdAt || t, t) >= s.backupDays ? $t`아직 백업한 적이 없어요. 기록 ${U.comma(fresh)}건이 이 휴대폰에만 있어요.` : '';
  return U.daysBetween(since, t) >= s.backupDays ? $t`백업한 지 ${U.daysBetween(since, t)}일 됐어요. 그 뒤로 쓴 기록이 ${U.comma(fresh)}건이에요.` : '';
}

/* ---------- 내역 ---------- */
const FILTERS = { all: () => true, expense: t => t.kind === 'expense', income: t => t.kind === 'income' || t.kind === 'refund', transfer: t => ['transfer', 'move', 'valuation', 'adjust', 'sell', 'buy', 'price', 'hold', 'split'].includes(t.kind) };
function tabList() {
  const r = periodRange('month', App.cursor), f = Store.flow(r.from, r.to), list = Store.txsIn(r.from, r.to).filter(FILTERS[App.filter]);
  return `<div class="top wood">${monthTop($t(' 내역'), ib('page', 'find', $t('기록 찾기'), 'data-v="find"') + menuBtn())}</div>
    <div class="blk"><div class="two">${kv($t('지출'), won(f.expense))}${kv($t('수입'), won(f.income))}</div>
      ${seg('filter', [['all', $t('전체')], ['expense', $t('지출')], ['income', $t('수입')], ['transfer', $t('이체')]], App.filter)}</div>
    <div class="blk list">${list.length ? dayGroups(list) : $t`<p class="empty">${r.label}에 적은 기록이 없어요.</p>`}</div>`;
}
PAGES.find = () => $t`<div class="top wood"><div class="bar1"><div class="grow"><input id="find" type="search" enterkeyhint="search" placeholder="메모, 카테고리, 금액, 날짜" aria-label="기록 찾기" value="${esc(App.find)}" style="margin:0 12px 0 14px;min-height:50px"></div></div></div><div class="blk list" id="found">${foundHTML()}</div>`;
// '2030년', '6월', '15일', '2030.6', '2030.6.15'처럼 날짜로 적은 낱말
function dateWord(w) {
  let m;
  if ((m = /^((?:19|20)\d{2})년?$/.exec(w))) return d => d.slice(0, 4) === m[1];
  if ((m = /^(\d{1,2})월$/.exec(w))) return d => +d.slice(5, 7) === +m[1];
  if ((m = /^(\d{1,2})일$/.exec(w))) return d => +d.slice(8) === +m[1];
  if ((m = /^((?:19|20)\d{2})[.\-/](\d{1,2})(?:[.\-/](\d{1,2}))?\.?$/.exec(w))) return d => d.slice(0, 4) === m[1] && +d.slice(5, 7) === +m[2] && (!m[3] || +d.slice(8) === +m[3]);
  if ((m = /^(\d{1,2})[.\-/](\d{1,2})\.?$/.exec(w))) return d => +d.slice(5, 7) === +m[1] && +d.slice(8) === +m[2];
  return null;
}
const FIND_STEP = 200;
function foundHTML() {
  const words = App.find.trim().toLowerCase().replace(/(\d{4}년|\d{1,2}월)(?=\d)/g, '$1 ').split(/\s+/).filter(Boolean).map(w => ({ w, n: w.replace(/[,원]/g, ''), on: dateWord(w) })); if (!words.length) return $t('<p class="empty">모든 기록에서 찾아요.<br>예: 택시, 9500, 2030년 6월 식비</p>');
  const found = Store.txsIn('0000-00-00', '9999-12-31').filter(t => {
    const c = Store.category(t.categoryId), hay = [t.memo, c && catName(c), c && c.name, acctName(t.accountId), t.toAccountId && acctName(t.toAccountId), t.kind === 'refund' ? $t('환급') : t.kind === 'transfer' ? $t('이체') : t.kind === 'move' ? $t`이체 장부 ${(t.peer || {}).name || ''}` : t.kind === 'valuation' ? $t('평가금액 시세') : t.kind === 'sell' ? $t('주식 채권 부동산 매도 이익 손실') : t.kind === 'buy' ? $t('주식 매수') : t.kind === 'price' ? $t('시세 갱신') : '', t.sid ? stockName(Store.account(t.accountId), t.sid) : '', t.asset && Store.account(t.asset) ? acctName(t.asset) : ''].join(' ').toLowerCase();
    return words.every(({ w, n, on }) => (on && on(t.date)) || hay.includes(w) || (/^\d+$/.test(n) && String(Math.round(t.krw || 0)).includes(n)));
  });
  if (!found.length) return $t`<p class="empty">‘${esc(App.find.trim())}’ 기록이 없어요.</p>`;
  const by = {}; found.forEach(t => { const y = t.date.slice(0, 4); by[y] = (by[y] || 0) + 1; });
  const years = Object.keys(by).sort().reverse(); if (!by[App.findYear]) App.findYear = '';
  const list = App.findYear ? found.filter(t => t.date.slice(0, 4) === App.findYear) : found, more = list.length - App.findMax;
  const o = U.sum(list.filter(t => t.kind === 'expense').map(t => t.krw || 0)), i = U.sum(list.filter(t => t.kind === 'income').map(t => t.krw || 0));
  return $t`${years.length > 1 ? $t`<select id="findYear" aria-label="연도로 좁히기" style="margin-bottom:18px"><option value="">모든 연도 (${U.comma(found.length)}건)</option>${years.map(y => $t`<option value="${y}" ${y === App.findYear ? 'selected' : ''}>${y}년 (${U.comma(by[y])}건)</option>`).join('')}</select>` : ''}<div class="between" style="padding-bottom:20px"><b>${U.comma(list.length)}건</b><span class="num dim">${[i && $t`수입 ${won(i)}`, o && $t`지출 ${won(o)}`].filter(Boolean).join(', ')}</span></div>${dayGroups(list, App.findMax, { full: true, where: true })}${more > 0 ? $t`<button class="btn line" data-act="findMore" style="margin-top:20px">${U.comma(Math.min(more, FIND_STEP))}건 더 보기</button>` : ''}`;
}

/* ---------- 예산 ---------- */
function tabBudget() {
  const r = periodRange('month', App.cursor), t = U.today(), f = Store.flow(r.from, r.to), total = S.settings.budgetTotal, now = t >= r.from && t <= r.to;
  const fixed = U.sum(Store.upcoming(r.from, r.to).filter(u => u.r.kind === 'expense').map(u => ruleKrw(u.r)));
  const left = total - f.expense, days = U.daysBetween(t, r.to) + 1, step = 100 * U.scale(), each = +(Math.floor((left - fixed) / days / step + 1e-9) * step).toFixed(2), part = (U.daysBetween(r.from, t) + .5) / (U.daysBetween(r.from, r.to) + 1) * 100;
  const cats = S.categories.filter(c => c.type === 'expense').map(c => ({ c, used: f.byCat[c.id] || 0, max: S.budgets[c.id] || 0 }));
  const set = cats.filter(x => x.max > 0), rest = cats.filter(x => !x.max && x.used > 0).sort((a, b) => b.used - a.used), idle = cats.filter(x => !x.max && !(x.used > 0));
  let head;
  if (!total) {
    const m = [1, 2, 3].map(i => periodRange('month', shiftPeriod('month', r.from, -i))).map(x => Store.flow(x.from, x.to).expense).filter(Boolean), avg = m.length ? Math.round(U.sum(m) / m.length / (1e4 * U.scale())) * 1e4 * U.scale() : 0;
    head = $t`<div class="hero"><span>한 달 예산</span><b class="big">아직 없어요</b><p class="say">${avg ? $t`지난 ${m.length}달은 한 달에 평균 ${won(avg)} 썼어요.` : $t('한 달에 쓸 돈을 정하면 하루에 얼마씩 쓸 수 있는지 알려드려요.')}</p></div>`;
  } else head = $t`<div class="hero"><span>${left < 0 ? $t('예산 초과') : $t('남은 예산')}</span><b class="big num ${left < 0 ? 'red' : ''}">${won(Math.abs(left))}</b>
      <p class="say">${!now ? (r.to < t ? (left < 0 ? $t('예산보다 더 썼어요.') : $t('예산 안에서 썼어요.')) : $t('아직 시작하지 않은 달이에요.')) : left < 0 ? $t`이번 달은 ${days}일 남았어요.` : each <= 0 ? $t`고정 지출 ${won(fixed)}이 나가면 예산을 넘어요.` : $t`${fixed ? $t`고정 지출 ${won(fixed)}을 빼고, ` : ''}${days}일 동안 하루 ${won(each)}씩 쓸 수 있어요.`}</p>
      <div class="big-bar">${now ? $t`<div class="now" style="left:${U.clamp(part, 5, 95).toFixed(1)}%">오늘</div>` : ''}${Charts.bar(f.expense, total, left < 0)}</div>
      <div class="between ends"><span class="num">지출 ${won(f.expense)}</span><span class="num">예산 ${won(total)}</span></div></div>`;
  // 정한 예산과 함께 남은 금액이나 지출한 금액을 보여준다. 고치기 옆 단추로 바꾼다
  const usedView = S.settings.budView === 'used', say = (used, max) => (!max ? won(used) : usedView ? $t`지출 ${won(used)} (${Math.round(used / max * 100)}%)` : used > max ? $t`${won(used - max)} 초과` : $t`${won(max - used)} 남음`);
  const row = ({ c, used, max }) => `<button class="bud" data-act="catList" data-id="${esc(c.id)}">${Icon.chip(Icon.cat(c))}<span class="t"><span class="between"><span class="ellip">${esc(catName(c))}</span><span class="a num ${max && used > max ? 'red' : ''}">${say(used, max)}</span></span>${max ? Charts.bar(used, max, used > max) + `<small class="num">${$t`예산 ${won(max)}`}</small>` : ''}</span></button>`;
  return $t`<div class="top wood">${monthTop($t(' 예산'), menuBtn())}</div><div class="blk">${head}</div>
    <div class="blk"><div class="between budh"><h2>카테고리별 예산</h2><div class="budset">${set.length ? `<button class="flip" data-act="budView">${Icon.svg('swap', 18, 2)}<small>${usedView ? $t('남은 금액 보기') : $t('지출 보기')}</small></button>` : ''}<button class="lnk" data-act="budget">${set.length || total ? $t('고치기') : $t('정하기')}</button></div></div>${set.length ? set.map(row).join('') : $t('<p class="dim" style="padding:4px 0 0">식비처럼 신경 쓰는 카테고리만 따로 정해도 돼요.</p>')}</div>
    ${rest.length ? $t`<div class="blk"><h2>예산을 정하지 않은 지출</h2>${rest.map(row).join('')}</div>` : ''}
    ${idle.length ? $t`<div class="blk"><h2>아직 쓰지 않은 카테고리</h2><div class="chips">${idle.map(x => `<button class="chip" data-act="budget" data-id="${esc(x.c.id)}">${Icon.pic(Icon.cat(x.c), 22)}${esc(catName(x.c))}</button>`).join('')}</div><p class="hint">누르면 예산을 정할 수 있어요.</p></div>` : ''}
    ${total ? '' : $t('<div class="blk"><button class="btn cta wood" data-act="budget">예산 정하기</button></div>')}`;
}

/* ---------- 통계 ---------- */
// 카테고리를 지웠거나 없는 기록도 합계에서 빠지지 않게 한 줄로 모은다
function noCategory(f, type) {
  const rest = f[type] - U.sum(S.categories.filter(c => c.type === type).map(c => f.byCat[c.id] || 0));
  return rest >= .5 ? [{ label: $t('카테고리 없음'), value: rest }] : [];
}
const flowOf = (unit, a, b) => Store.flow(a, b, { refund: unit === 'month' || unit === 'year' });
function tabStats() {
  const u = App.unit, p = periodRange(u, App.dcursor), now = U.today(), live = p.from <= now && p.to > now, to = live ? now : p.to;     // 진행 중이면 오늘까지만
  const f = flowOf(u, p.from, to), why = Store.breakdown(p.from, to), a0 = Store.totalKRWAt(U.addDays(p.from, -1)).total, a1 = Store.totalKRWAt(to).total;
  const list = type => S.categories.filter(c => c.type === type).map(c => ({ label: catName(c), value: f.byCat[c.id] || 0, c })).filter(x => x.value > 0).concat(noCategory(f, type)).sort((x, y) => y.value - x.value);
  const exp = list('expense'), inc = list('income'), rate = f.income > 0 ? Math.round(f.net / f.income * 100) : 0;
  const n = { day: 7, week: 6, month: 6, year: 5 }[u], first = S.txs.reduce((m, t) => t.date < m ? t.date : m, now);
  const pts = Array.from({ length: n }, (_, i) => periodRange(u, shiftPeriod(u, App.dcursor, i - n + 1))).filter(x => x.to >= first || x.from === p.from).map(x => {
    const end = x.to > now && x.from <= now ? now : x.to, g = App.metric === 'total' ? 0 : flowOf(u, x.from, end);
    return { label: u === 'day' ? $t`${+x.from.slice(8)}일` : u === 'week' ? $t`${U.fmtDateShort(x.from)} 주` : x.label, short: u === 'day' ? $t`${+x.from.slice(8)}일` : u === 'week' ? U.fmtDateShort(x.from) : u === 'year' ? x.from.slice(0, 4) : x.label, value: App.metric === 'total' ? Store.totalKRWAt(end).total : App.metric === 'income' ? g.income : g.expense };
  });
  const cash = S.txs.filter(t => t.kind === 'refund' && t.date >= p.from && t.date <= to && (Store.account(t.accountId) || {}).include !== false), g = Store.flow(p.from, to, { refund: false });
  const move = g.net + U.sum(cash.map(t => t.krw)), gained = (x => x.win - x.lose)(Store.sales(p.from, to)), rest = a1 - a0 - move - why.valuation - why.fx - why.adjust - why.opening - why.move, away = U.sum(S.txs.filter(t => t.kind === 'move' && !t.peer && t.date >= p.from && t.date <= to && (Store.account(t.accountId) || {}).include !== false).map(t => t.krw));
  const lines = [[$t('모은 돈'), move], [$t('투자수익'), gained], [gained ? $t('아직 안 판 자산의 가격 변동') : $t('자산 가격 변동'), why.valuation - gained], [$t('환율 변동'), why.fx], [$t('잔액 맞추기'), why.adjust], [$t('새로 등록한 계좌'), why.opening], [$t('다른 장부와 오간 돈'), why.move - away], [$t`${AWAY_NAME}와 오간 돈`, away], [$t('합계에서 뺀 계좌와 오간 돈'), rest]].filter((x, i) => !i || Math.abs(x[1]) >= 1);
  const old = !S.settings.refundAsked && S.txs.some(t => t.kind === 'income' && t.categoryId === 'i_refund');
  const goTo = x => (x.c ? `data-act="catList" data-id="${esc(x.c.id)}" data-from="${p.from}" data-to="${to}"` : 'disabled'), pct = (x, all) => Math.round(x.value / all * 100) + '%';
  const rowsOf = (xs, all, dots) => xs.map(x => `<button class="li cat" ${goTo(x)}>${dots ? `<i style="background:${x.color}"></i>` : ''}<span class="t">${esc(x.label)}</span><span class="p num">${pct(x, all)}</span><span class="a num">${won(x.value)}</span></button>`).join('');
  const all = U.sum(exp.map(x => x.value)), tone = Charts.group(exp), sold = Store.sales(p.from, to), invested = sold.win - sold.lose; exp.forEach((x, i) => { const c = tone.find(y => y.label === x.label && y.c === x.c); x.color = c ? c.color : 'var(--gray)'; });
  const lead = f.income > 0, more = exp.slice(1, App.allCats ? 99 : 5);
  return $t`<div class="top wood"><div class="bar1"><div>${ib('move', 'left', $t('이전 기간'), 'data-v="-1"')}<h1>${small(p.year)}${p.label}${u === 'month' ? $t(' 통계') : ''}</h1>${ib('move', 'right', $t('다음 기간'), 'data-v="1"')}</div><div>${menuBtn()}</div></div></div>
    <div class="blk">${seg('unit', [['day', $t('일')], ['week', $t('주')], ['month', $t('월')], ['year', $t('년')]], u)}
      <div class="hero" style="margin-top:26px"><span>${lead ? $t('순저축') : $t('지출')}</span><b class="big num ${lead && f.net < 0 ? 'red' : ''}">${lead ? signed(f.net) : won(f.expense)}</b>
      ${lead ? $t`<div class="big-bar plain">${Charts.bar(f.expense, f.income, f.net < 0)}</div><div class="between ends num"><span>지출 ${won(f.expense)}</span><span>수입 ${won(f.income)}</span></div>` : ''}${f.refund ? $t`<p class="hint">지출은 환급 ${won(f.refund)}을 뺀 금액이에요.</p>` : ''}</div>
      ${sold.count && lead ? facts([[$t('투자수익'), signed(invested), invested < 0 ? 'red' : ''], [$t('순저축과 투자수익'), `<b>${signed(f.net + invested)}</b>`]]) : ''}${f.expense > 0 ? facts(compareRows(u, p, to, f)) : ''}</div>
    ${old ? $t`<div class="blk"><div class="alert" style="margin:0"><span class="grow">예전 환급 기록을 돈을 쓴 달의 지출에서 뺄 수 있어요.</span><button class="btn sm" data-act="page" data-v="refunds">보기</button></div></div>` : ''}
    <div class="blk"><h2>가장 많이 쓴 곳</h2>${exp.length ? $t`<button class="topcat" ${goTo(exp[0])}>${Charts.donut(tone)}<span class="grow"><span class="ellip">${esc(exp[0].label)}</span><b class="num">${won(exp[0].value)}</b><small>지출의 ${pct(exp[0], all)}</small></span></button>${rowsOf(more, all, true)}${!App.allCats && exp.length > 5 ? $t`<button class="lnk" data-act="allCats">나머지 ${exp.length - 5}개 보기</button>` : ''}` : $t('<p class="dim" style="padding:6px 0">이 기간에는 지출이 없어요.</p>')}</div>
    <div class="blk">${seg('metric', [['expense', $t('지출')], ['income', $t('수입')], ['total', $t('총자산')]], App.metric)}${Charts.line('stats', pts, App.pts.stats, n2 => won(n2), $t('기간별 금액'))}</div>
    ${inc.length ? $t`<div class="blk"><h2>수입</h2>${rowsOf(inc, f.income)}</div>` : ''}
    ${sold.count ? $t`<div class="blk"><div class="between"><h2>투자수익</h2><b class="num ${invested < 0 ? 'red' : ''}">${signed(invested)}</b></div>${(sold.win && sold.lose ? [[$t('판 이익'), sold.win, 1], [$t('판 손실'), sold.lose, -1]] : []).map(([k, v, d]) => `<div class="li"><span class="t">${k}</span><span class="a num ${d < 0 ? 'red' : ''}">${signed(v * d)}</span></div>`).join('')}<p class="hint">주식, 채권, 부동산을 팔아서 난 이익과 손실이에요. 수입과 지출에는 넣지 않아요.</p></div>` : ''}
    <div class="blk"><div class="between"><h2>총자산 변화</h2><b class="num">${signed(a1 - a0)}</b></div>${lines.map(([k, v]) => `<div class="li"><span class="t">${k}</span><span class="a num ${v < 0 ? 'red' : ''}">${signed(v)}</span></div>`).join('')}</div>
    <div class="blk">${u === 'year' ? nav('year', `data-v="${p.from.slice(0, 4)}"`, $t`${p.from.slice(0, 4)}년 결산`, '', 'cal') : ''}${nav('page', 'data-v="mile"', $t('이정표'), '', 'flag')}<button class="btn line" style="width:100%;margin-top:12px" data-act="export">엑셀로 내보내기</button></div>`;
}
PAGES.catList = p => {
  const c = Store.category(p.id), r = p.from ? p : periodRange('month', App.cursor), list = Store.txsIn('0000', '9999').filter(t => t.categoryId === p.id && (t.kind === 'refund' ? Store.refDay(t) >= r.from && Store.refDay(t) <= r.to : t.date >= r.from && t.date <= r.to));
  const sum = U.sum(list.map(t => (t.kind === 'refund' ? -1 : 1) * (t.krw || 0)));
  return $t`<div class="top wood"><div class="bar1"><div><h1 class="plain">${esc(catName(c))}</h1></div></div></div><div class="blk"><div class="hero"><span>${U.fmtDateShort(r.from)} ~ ${U.fmtDateShort(r.to)}, ${U.comma(list.length)}건</span><b class="big num">${won(sum)}</b></div></div><div class="blk list">${list.length ? dayGroups(list, 1e9, { full: true }) : $t('<p class="empty">기록이 없어요.</p>')}</div>`;
};

/* ---------- 자산 ---------- */
const kindOf = a => ACCT_TYPES[a.type] || ACCT_TYPES.other, isInvest = a => !!kindOf(a).value;
const canValue = r => isInvest(r.a) && (hasLots(r.a) ? Object.values(r.h || {}).some(x => x.qty > 0) : !!(r.bal || !r.sold));   // 다 팔고 비어 있는 계좌는 갱신 대상이 아니다
function assetRows() {
  const st = Store.balances();
  return S.accounts.map(a => { const r = Store.rate(a.currency), s = st[a.id]; return { a, bal: s.bal, krw: s.bal * r, basis: s.basis, gain: s.gain, sold: s.sold, h: s.h, last: s.lastValued || a.openingDate, noRate: !r }; });
}
function tabAssets() {
  const t = U.today(), rows = assetRows(), total = U.sum(rows.filter(r => r.a.include !== false).map(r => r.krw)), live = rows.filter(r => !r.a.archived), gone = rows.filter(r => r.a.archived);
  const row = r => {
    const a = r.a, fx = a.currency !== U.base(), k = kindOf(a), pct = r.basis ? r.gain / Math.abs(r.basis) * 100 : 0, left = a.term && a.term.end ? U.daysBetween(t, a.term.end) : 0, pay = a.term ? Term.rateOn(a.term, t) : 0;
    const sub = [a.include === false && $t('합계에서 뺌'), a.term && r.bal > 0 ? (!a.term.end ? (pay > 0 ? $t`연 ${pay}%` : '') : left > 0 ? $t`만기 ${U.comma(left)}일 전` : $t('만기가 됐어요')) : a.bond && r.bal && U.daysBetween(t, a.bond.end) <= 365 ? (a.bond.end > t ? $t`만기 ${U.comma(U.daysBetween(t, a.bond.end))}일 전` : $t('만기가 됐어요')) : isEst(a) && estOf(a).kind === 'deposit' ? (estOf(a).end ? (estOf(a).end > t ? $t`계약 ${U.comma(U.daysBetween(t, estOf(a).end))}일 남음` : $t('계약이 끝났어요')) : '') : k.value && r.bal && Math.abs(r.gain) >= .5 ? (hidden() || !r.basis ? $t`${k.basis}보다 ${signed(r.gain * Store.rate(a.currency))}` : $t`${k.basis}보다 ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`) : '', r.noRate ? $t('환율을 적어 주세요') : ''].filter(Boolean).join(', ');
    return `<button class="li" data-act="acct" data-id="${esc(a.id)}"><span class="t">${esc(a.name)}${sub ? `<small>${sub}</small>` : ''}</span><span class="a num ${r.krw < 0 ? 'red' : ''}">${won(r.krw)}${fx && !hidden() ? `<small class="dim">${U.fx(r.bal, a.currency)}</small>` : ''}</span></button>`;
  };
  // 종류별로 묶고 큰 것부터 보여준다. 갚을 돈은 늘 맨 아래
  const names = [...new Set(Object.values(ACCT_TYPES).map(k => k.group))], groups = names.map(n => { const xs = live.filter(r => kindOf(r.a).group === n).sort((x, y) => y.krw - x.krw); return { label: n, rows: xs, value: U.sum(xs.filter(r => r.a.include !== false).map(r => r.krw)) }; }).filter(x => x.rows.length);
  groups.sort((x, y) => (x.label === $t('갚을 돈')) - (y.label === $t('갚을 돈')) || y.value - x.value);
  const plus = groups.filter(x => x.label !== $t('갚을 돈') && x.value > 0), sumPlus = U.sum(plus.map(x => x.value)); plus.forEach((x, i) => { x.color = `var(--${['d1', 'd2', 'd3', 'd4'][i] || 'gray'})`; });
  const share = x => { const p = x.value / sumPlus * 100; return p < 1 ? $t('1% 미만') : Math.round(p) + '%'; };
  const groupHTML = x => $t`<section class="grp"><h2><button class="gh" data-act="group" data-v="${esc(x.label)}" aria-label="${esc(x.label)} 모아 보기">${x.color && plus.length > 1 ? `<i style="background:${x.color}"></i>` : ''}<span>${x.label}</span>${x.color && plus.length > 1 ? `<small class="num">${share(x)}</small>` : ''}${x.rows.length > 1 ? `<b class="num ${x.value < 0 ? 'red' : ''}">${won(x.value)}</b>` : ''}${Icon.svg('next', 16, 2)}</button></h2>${x.rows.map(row).join('')}</section>`;
  if (!S.accounts.length) return $t`<div class="top wood"><div class="bar1"><div class="solo"><h1 class="plain">${small('')}자산</h1></div><div>${menuBtn()}</div></div></div><div class="blk"><div class="hero"><span>총자산</span><b class="big num">${won(0)}</b></div></div><div class="blk panel"><p class="empty">통장, 현금, 증권 계좌, 카드 대금까지<br>돈이 있는 곳을 모두 등록해 주세요.</p></div>`;
  const first = S.accounts.reduce((m, a) => { const s = Store.startOf(a); return s < m ? s : m; }, t);
  const pts = [5, 4, 3, 2, 1, 0].map(i => U.addMonths(U.monthStart(t), -i)).filter(d => U.monthEnd(d) >= first).map(d => ({ label: $t`${+d.slice(5, 7)}월`, value: Store.totalKRWAt(U.monthEnd(d) > t ? t : U.monthEnd(d)).total }));
  const inv = live.filter(canValue), often = inv.filter(r => ['invest', 'bond', 'pension'].includes(r.a.type)), oldest = often.length ? Math.max(...often.map(r => U.daysBetween(r.last, t))) : 0, used = Store.usedCurrencies(), rup = Store.ratesUpdatedAt(), late = S.settings.reminderDays || 14;
  const alerts = live.filter(r => r.a.type === 'debt' && r.a.opening > 0 && r.bal > 0).map(r => [$t`${esc(r.a.name)}의 갚을 돈이 자산으로 더해지고 있어요.`, `data-act="fixDebt" data-id="${esc(r.a.id)}"`, $t('고치기')]);
  if (used.length && (!rup || U.daysBetween(rup, t) >= late || used.some(c => !Store.rate(c)))) alerts.push([rup && used.every(c => Store.rate(c)) ? $t`환율을 적은 지 ${U.daysBetween(rup, t)}일 됐어요.` : $t('외화 계좌가 있어요. 환율을 적어 주세요.'), 'data-act="rates"', $t('환율')]);
  live.filter(r => Term.isDue(r.a, r.bal)).forEach(r => alerts.unshift([$t`${esc(r.a.name)} 만기가 됐어요.`, `data-act="mature" data-id="${esc(r.a.id)}"`, $t('확인')]));
  live.forEach(({ a }) => { const d = bondDue(a); if (d) alerts.unshift([`${esc(a.name)} ${d.over ? $t('만기가 됐어요.') : $t('이자 받는 날이 됐어요.')}`, `data-act="bondDue" data-id="${esc(a.id)}"`, $t('확인')]); const e = isEst(a) && estOf(a).end ? U.daysBetween(t, estOf(a).end) : 999; if (e <= 90 && e >= 0) alerts.push([$t`${esc(a.name)} 계약이 ${e ? $t`${e}일 뒤에` : $t('오늘')} 끝나요.`, `data-act="acct" data-id="${esc(a.id)}"`, $t('보기')]); });
  const planned = Store.planned();
  return $t`<div class="top wood"><div class="bar1"><div class="solo"><h1 class="plain">${small('')}자산</h1></div><div>${ib('hide', hidden() ? 'eyeoff' : 'eye', hidden() ? $t('금액 보이기') : $t('금액 가리기'))}${menuBtn()}</div></div></div>
    <div class="blk"><div class="hero"><span>총자산</span><b class="big num">${won(total)}</b>${planned ? $t`<p class="say">앞날로 적은 기록 ${planned}건은 그날 반영돼요.</p>` : ''}</div>${pts.length > 1 ? Charts.line('assets', pts, App.pts.assets, n => won(n), $t('달마다 총자산'), true) : ''}</div>
    <div class="blk">${alerts.map(([x, act, b]) => `<div class="alert"><span class="grow">${x}</span><button class="btn sm" ${act}>${b}</button></div>`).join('')}
      ${plus.length > 1 ? `<div class="mix" role="img" aria-label="${plus.map(x => `${x.label} ${share(x)}`).join(', ')}">${plus.map(x => `<i style="flex:${Math.max(x.value / sumPlus, .012).toFixed(4)};background:${x.color}"></i>`).join('')}</div>` : ''}${groups.map(groupHTML).join('')}</div>
    <div class="blk panel"><div class="between" style="flex-wrap:wrap"><button class="lnk" data-act="addAccount">계좌 추가</button>${used.length ? $t('<button class="lnk" data-act="rates">환율</button>') : ''}${gone.length ? $t`<button class="lnk" data-act="showHidden">숨긴 계좌 ${gone.length}개 ${App.showHidden ? $t('접기') : $t('보기')}</button>` : ''}</div>
      ${App.showHidden ? gone.map(row).join('') : ''}
      ${inv.length ? $t`<div class="push"><button class="btn cta wood" data-act="valuate">${inv.every(r => r.a.type === 'estate') ? $t('시세') : $t('평가금액')} 갱신${oldest > 0 ? $t` (${oldest}일 전)` : ''}</button></div>` : ''}</div>`;
}

/* ---------- 전체 메뉴 ---------- */
PAGES.menu = () => {
  const s = S.settings, rules = S.recurring.filter(r => r.on).length, used = Store.usedCurrencies(), since = s.lastBackup ? U.relDays(s.lastBackup) : $t('아직 안 했어요');
  return subTop($t('전체 메뉴')) + `${Store.canBooks() ? `<div class="blk">
      ${nav('books', '', $t('장부'), multi() ? esc(bookName()) : $t('나누기'), 'books')}${multi() ? nav('page', 'data-v="all"', $t('모든 장부 합쳐 보기'), '', 'all') : ''}</div>` : ''}<div class="blk">
      ${nav('tab', 'data-v="assets"', $t('계좌·카드'), S.accounts.length ? $t`${S.accounts.length}개` : '', 'card')}
      ${nav('page', 'data-v="cats"', $t('카테고리'), $t`${S.categories.length}개`, 'tag')}
      ${nav('budget', '', $t('예산'), s.budgetTotal ? won(s.budgetTotal) : $t('정하기'), 'pie')}
      ${nav('page', 'data-v="rules"', $t('고정 지출·수입'), rules ? $t`${rules}개` : '', 'rep')}
      ${nav('rates', '', $t('환율'), used.join(', '), 'fx')}
      ${nav('baseCur', '', $t('기본 화폐'), CURRENCIES[U.base()].name, 'coin')}</div>
    <div class="blk">
      ${nav('page', 'data-v="mile"', $t('이정표'), goalsOf().length ? $t`목표 ${goalsOf().length}개` : '', 'flag')}</div>
    <div class="blk">
      ${nav('page', 'data-v="backup"', $t('백업·복원'), since, 'save')}
      ${nav('page', 'data-v="inbox"', $t('은행 내역 가져오기'), '', 'bank')}
      ${nav('export', '', $t('엑셀로 내보내기'), '', 'sheet')}</div>
    <div class="blk">
      ${nav('page', 'data-v="settings"', $t('설정'), '', 'fix')}
      ${nav('page', 'data-v="help"', $t('도움말'), '', 'help')}</div>`;
};

/* ============================================================ 누르면 하는 일 */
const ACTIONS = {
  back: () => goBack(), page: el => { closeSheets(); go(el.dataset.v); if (el.dataset.v === 'backup') Drive.ready().catch(() => {}); if (el.dataset.v === 'all') Store.refreshOthers().then(() => { if (App.pages.length && !Sheets.length) render(); }, () => {}); }, tab: el => home(el.dataset.v),
  month: el => { App.cursor = shiftPeriod('month', App.cursor, +el.dataset.v); render(); },
  pickMonth: () => monthPicker(),
  day: el => { App.sel = el.dataset.d; render(); const b = $(`.day[data-d="${App.sel}"]`); if (b) b.focus({ preventScroll: true }); },
  findMore: () => { const n = U.$$('#found .tx').length; App.findMax += FIND_STEP; $('#found').innerHTML = foundHTML(); const b = U.$$('#found .tx')[n]; if (b) b.focus({ preventScroll: true }); },
  // 달력에서는 고른 날짜와 지출·수입을 따르고, 다른 메뉴에서는 오늘 날짜로 연다
  add: () => !S.accounts.length ? accountForm() : txForm({ kind: addKind(), ...(App.tab === 'cal' ? { date: App.sel } : {}) }), calKind: el => { App.calKind = el.dataset.v; render(); }, tx: el => openTx(el.dataset.id),
  filter: el => { App.filter = el.dataset.v; render(); },
  unit: el => { App.unit = el.dataset.v; App.pts.stats = null; render(); },
  move: el => { App.dcursor = shiftPeriod(App.unit, App.dcursor, +el.dataset.v); App.pts.stats = null; render(); },
  metric: el => { App.metric = el.dataset.v; render(); },
  point: el => { App.pts[el.dataset.c] = +el.dataset.i; render(); const b = $(`[data-act=point][data-c="${el.dataset.c}"][data-i="${el.dataset.i}"]`); if (b) b.focus({ preventScroll: true }); },
  allCats: () => { App.allCats = true; render(); },
  catList: el => go('catList', { id: el.dataset.id, from: el.dataset.from, to: el.dataset.to }),
  hide: () => { S.settings.hideAmounts = !hidden(); Store.save(true); render(); },
  showHidden: () => { App.showHidden = !App.showHidden; render(); },
  budView: () => { S.settings.budView = S.settings.budView === 'used' ? 'left' : 'used'; Store.save(true); render(); },
  addAccount: () => accountForm(), acct: el => go('acct', { id: el.dataset.id }),
  books: () => booksSheet(), openBook: el => openBook(el.dataset.id), bookEdit: el => bookForm(el.dataset.id), bookNew: () => bookForm(),
  allMonth: el => { App.allCursor = U.addMonths(U.monthStart(App.allCursor), +el.dataset.v); render(); },
  rates: () => ratesForm(), budget: el => budgetForm(el && el.dataset.id), export: () => exportForm(),
  rule: el => ruleForm(el.dataset.id),
  valuate: () => { const v = assetRows().filter(r => !r.a.archived && canValue(r)); if (v.length === 1) updateValue(v[0].a.id); else pickValuation(v); },
  fixDebt: el => {
    const a = Store.account(el.dataset.id); if (!a) return;
    confirmSheet($t('갚을 돈으로 바꿀까요?'), $t`${esc(a.name)}에 처음 적은 ${U.fx(a.opening, a.currency)}을 갚을 돈으로 바꿔요. 총자산에서 그만큼 빠져요.`, () => { Store.updateAccount(a.id, { opening: -a.opening }); render(); savedToast($t('바꿨어요')); }, $t('바꾸기'), false);
  },
  backup: () => saveBackup(), gBackup: el => googleBackup(el), gRestore: el => googleRestore(el), gForget: el => googleForget(el),
  snooze: () => { S.settings.backupSnooze = U.addDays(U.today(), 7); Store.save(true); render(); toast($t('일주일 뒤에 다시 알려드릴게요')); },
  homeLater: () => { S.settings.homeSnooze = U.addDays(U.today(), 14); Store.save(true); render(); },
  endSample: () => confirmSheet($t('예시를 지울까요?'), $t('예시로 넣은 기록이 모두 사라지고 처음부터 시작해요.'), () => { Store.clearBook(); boot(); }, $t('지우고 시작'), false),
};

/* ---------- 날짜가 바뀌면 오늘이 있는 달을 보고 있던 화면을 새 오늘로 옮긴다 ---------- */
let seenDay = U.today();
function rollDay() {
  const d = U.today(); if (d === seenDay) return false;
  const was = (unit, c) => { const r = periodRange(unit, c); return seenDay >= r.from && seenDay <= r.to; };
  if (was('month', App.cursor)) App.cursor = d;
  if (was(App.unit, App.dcursor)) App.dcursor = d;
  if (App.sel === seenDay) App.sel = d;
  seenDay = d; return true;
}
function wake() { if (S && rollDay()) { runDue(); tendOthers(); if (!Sheets.length) render(); } }
// 정한 날이 지난 고정 지출·수입을 기록한다. 오래 쉬었다가 켜서 한꺼번에 많으면 먼저 물어본다
function runDue() {
  const ended = autoMature(); if (ended.length) savedToast(ended.length === 1 ? $t`${ended[0][0]} 만기, ${toward(ended[0][1])} 옮겼어요` : $t`예금 ${ended.length}개의 만기를 기록했어요`);
  const paid = autoBond(); if (paid.length) savedToast(paid.length === 1 ? $t`${paid[0]}, 자동으로 기록했어요` : $t`채권 이자와 만기 ${paid.length}건을 기록했어요`);
  const list = Store.pendingRules();
  if (list.length > 15) {
    confirmSheet($t('밀린 고정 지출·수입을 기록할까요?'), $t`쉬는 동안 ${list.length}건이 밀렸어요. ${U.fmtDay(list.map(x => x.d).sort()[0])}부터 오늘까지예요.`, () => { Store.runRules(list); render(); savedToast($t`${list.length}건을 기록했어요`); }, $t('모두 기록'), false);
    return;
  }
  const made = Store.runRules(list); if (made.length) savedToast(made.length === 1 ? $t`${made[0].r.name}, 자동으로 기록했어요` : $t`고정 지출·수입 ${made.length}건을 기록했어요`);
}

document.addEventListener('click', e => {
  if (!S) return;                         // 기록을 읽어오는 중
  if (rollDay()) runDue();
  const el = e.target.closest('[data-act]');
  if (el && ACTIONS[el.dataset.act]) { ACTIONS[el.dataset.act](el); return; }
  const tab = e.target.closest('#tabbar .tab');
  if (tab) { if (App.tab === tab.dataset.tab && !App.pages.length) { App.cursor = App.dcursor = App.sel = U.today(); App.pts = {}; } home(tab.dataset.tab); return; }
  if (e.target.closest('[data-close]')) closeSheet();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheet() || goBack();
  if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) e.target.blur();       // 휴대폰 자판을 내린다
});
document.addEventListener('input', e => { if (e.target.id === 'find') { App.find = e.target.value; App.findMax = FIND_STEP; $('#found').innerHTML = foundHTML(); } });
document.addEventListener('change', e => { if (e.target.id === 'findYear') { App.findYear = e.target.value; App.findMax = FIND_STEP; $('#found').innerHTML = foundHTML(); } });
window.addEventListener('popstate', e => Back.pop(e));
Back.at = (history.state && history.state.mf) || 0;      // 새로 고쳐도 채워 둔 칸은 남아 있다
document.addEventListener('click', () => Back.fill(), true);

$('#tabbar').setAttribute('aria-label', $t('메뉴')); $('#tabbar').innerHTML = [['cal', 'cal', $t('달력')], ['list', 'list', $t('내역')], ['budget', 'pie', $t('예산')], ['stats', 'bar', $t('통계')], ['assets', 'wallet', $t('자산')]].map(([k, i, n]) => `<button class="tab" data-tab="${k}"><span>${Icon.svg(i, 24, 2)}</span>${n}</button>`).join('');
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.ready.then(r => setTimeout(() => r.active && r.active.postMessage('pics'), 3000), () => {}); });       // 테마 사진은 화면이 뜬 다음에 천천히 받아 둔다
  // 새 버전을 받으면, 앱을 내려놓을 때 조용히 바꿔 둔다
  let had = !!navigator.serviceWorker.controller, fresh = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) fresh = true; had = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && fresh && !Sheets.length) Store.flush().then(() => location.reload(), () => {}); });
}

/* ---------- 시작 ---------- */
function boot() {
  S = Store.get(); U.setBase(S.settings.base); App.pages = []; App.tab = 'cal'; App.cursor = App.dcursor = App.sel = U.today();
  if (settleCats(S)) Store.save(true);
  runDue(); render(); window.scrollTo(0, 0);
  if (!S.accounts.length && !S.txs.length && !multi() && !S.settings.begun) go('start');
}
// 앱을 열면 시작 화면부터 보여준다. 설정에서 하루에 한 번만 보거나 끌 수 있고, 아이콘을 길게 눌러 바로 적으러 들어올 때는 건너뛴다
function greet() {
  const how = S.settings.hello, t = U.today(); if (!S.accounts.length || !how || App.pages.length) return;
  if (how === 1) { try { if (localStorage.getItem('moneyfit.hello') === t) return; localStorage.setItem('moneyfit.hello', t); } catch (e) { /* 적어 둘 수 없으면 늘 보여준다 */ } }
  App.pages = [{ name: 'hello' }]; render(); window.scrollTo(0, 0);
}
Store.onSaveError(saveErrorSheet);
Store.onExternal(() => { S = Store.get(); if (!Sheets.length) render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); Store.sync(); } });
window.addEventListener('focus', () => { wake(); Store.sync(); });
setInterval(wake, 60000);
window.addEventListener('DOMContentLoaded', () => Store.load().then(() => {
  const quick = /^#(new|paste)$/.test(location.hash); boot();
  // 처음 켰을 때의 언어를 기억한다. 언어를 고르는 기능이 없던 때부터 쓰던 사람은 휴대폰이 다른 언어여도 한국어로 둔다
  if (!$t.saved) { const old = S.accounts.length || S.txs.length; $t.set(old ? 'ko' : $t.code); if (old && $t.code !== 'ko') { location.reload(); return; } }
  if (!quick) greet(); shortcut(); if (multi()) Store.refreshOthers().then(tendOthers, () => {});
  const n = Store.takeNotice();
  if (n === 'broken') toast($t('저장된 기록을 읽지 못했어요. 백업 파일을 불러와 주세요'));
  if (n === 'bak') toast($t('보관해 둔 이전 기록을 불러왔어요'));
  if (S.accounts.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}));
