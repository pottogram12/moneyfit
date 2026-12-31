/* ===== 계좌 종류마다 적는 방식 =====
   통장은 지출·수입·이체, 주식은 매수·매도·배당, 예금은 입금·출금·이자처럼 계좌에 맞는 말과 칸을 쓴다.
   저장하는 기록의 모양은 전과 같다. 매수는 통장에서 주식 계좌로 간 이체이고, 배당은 이자·배당 수입이다.
   k 이름표 · n 단추에 적는 말 · t 목록에 적는 말(n과 다를 때) · kind 저장하는 종류 · dir 이체의 방향(in: 이 계좌로, out: 이 계좌에서)
   amt 금액 칸 · me 맨 위에서 고른 계좌의 역할 · other 상대 계좌의 역할 · fee 수수료 칸 · cat 정해진 카테고리 · ph 메모 칸의 보기 글 · form 따로 있는 창
   via 돈은 통장으로 오가고 이 계좌는 관련 자산으로 적는 것 · back 환급 */
const WAYS = (() => {
  const pays = $t('돈이 나가는 계좌'), gets = $t('돈이 들어오는 계좌'), name = $t('종목 이름');
  const spend = { k: 'expense', n: $t('지출'), kind: 'expense', me: pays, amt: $t('지출 금액'), ph: $t('점심 김밥') }, earn = { k: 'income', n: $t('수입'), kind: 'income', me: gets, amt: $t('수입 금액') }, move = { k: 'transfer', n: $t('이체'), kind: 'transfer', dir: 'out', me: pays, amt: $t('이체 금액'), other: gets, fee: $t('수수료') };
  const into = (n, o) => ({ k: 'in', n, kind: 'transfer', dir: 'in', me: gets, other: pays, ...o }), out = (n, o) => ({ k: 'out', n, kind: 'transfer', dir: 'out', me: pays, other: gets, ...o }), int = { kind: 'income', me: gets, cat: 'i_interest', n: $t('이자', '단추'), amt: $t('세금을 빼고 받은 이자') }, sale = (n, o) => ({ k: 'sell', n, form: (a, o2) => sellForm(a.id, null, o2), ...o });
  const stockIn = $t('산 주식을 담을 계좌'), stockOut = $t('판 주식이 있는 계좌'), lots = (i, o) => [{ k: 'buy', n: $t('매수'), me: stockIn, form: (a, o2) => buyForm(a.id, null, null, o2) }, { k: 'lotSell', n: $t('매도'), me: stockOut, form: (a, o2) => lotSellForm(a.id, null, null, o2) }, { k: 'dividend', n: $t('배당'), me: gets, form: (a, o2) => dividendForm(a.id, null, o2) }, i, o];
  const upkeep = { k: 'aout', n: $t('지출'), kind: 'expense', via: true, me: $t('돈을 쓴 부동산'), amt: $t('지출 금액'), other: pays, ph: $t('재산세') };
  return {
    cash: [spend, earn, move],
    point: [spend, { ...earn, n: $t('적립'), amt: $t('적립 금액') }, into($t('충전', '단추'), { amt: $t('충전 금액') }), move],
    save: [into($t('입금'), { amt: $t('입금 금액') }), out($t('출금'), { amt: $t('출금 금액') }), { ...int, k: 'interest' }],
    invest: [into($t('매수'), { me: stockIn, amt: $t('매수 금액'), fee: $t('수수료'), ph: name }), sale($t('매도'), { me: stockOut }), { ...int, k: 'dividend', n: $t('배당'), amt: $t('세금을 빼고 받은 배당'), ph: name }],
    lots: lots(into($t('입금'), { amt: $t('입금 금액') }), out($t('출금'), { amt: $t('출금 금액') })),
    bond: [into($t('매수'), { me: $t('산 채권'), amt: $t('매수 금액'), fee: $t('수수료') }), sale($t('매도'), { me: $t('판 채권') }), { ...int, k: 'coupon', via: true, me: $t('이자를 준 채권'), other: gets }],
    estate: [into($t('매수'), { me: $t('산 부동산'), amt: $t('낸 금액'), fee: $t('수수료와 세금'), ph: $t('잔금') }), sale($t('매도'), { me: $t('판 부동산') }), upkeep, { k: 'ain', n: $t('수입'), kind: 'income', via: true, me: $t('돈을 번 부동산'), amt: $t('수입 금액'), other: gets, ph: $t('월세') }],
    deposit: [into($t('보증금'), { me: $t('보증금을 낸 집'), amt: $t('낸 보증금'), fee: $t('수수료') }), sale($t('반환'), { me: $t('보증금을 돌려받은 집') }), upkeep],
    pension: [into($t('납입'), { amt: $t('납입 금액') }), out($t('수령'), { amt: $t('수령 금액') })],
    pensionLots: lots(into($t('납입'), { amt: $t('납입 금액') }), out($t('수령'), { amt: $t('수령 금액') })),
    other: [into($t('구입'), { me: $t('산 자산'), amt: $t('구입 금액'), fee: $t('수수료') }), sale($t('판매'), { me: $t('판 자산') })],
    debt: [spend, into($t('갚기'), { me: $t('갚은 카드·대출'), t: $t('갚음'), amt: $t('갚은 금액'), fee: $t('이자', '단추') }), out($t('빌리기'), { me: $t('돈을 빌린 곳'), t: $t('빌림'), amt: $t('빌린 금액') }), { k: 'refund', n: $t('환급'), kind: 'income', me: gets, back: true, amt: $t('환급 금액') }],
  };
})();
const plain = a => !a || ['cash', 'point', 'debt'].includes(a.type);          // 지출·수입·이체를 그대로 쓰는 계좌
const waysFor = a => (!a ? WAYS.cash : hasLots(a) ? (a.type === 'pension' ? WAYS.pensionLots : WAYS.lots) : isEst(a) && estOf(a).kind === 'deposit' ? WAYS.deposit : WAYS[a.type] || WAYS.other);
// own: 계좌 화면에서 연 것. 아래 '기록' 단추로 열었으면 통장, 카드, 페이는 늘 지출·수입·이체로 둔다
function waysOf(a, own) {
  if (plain(a)) return own ? waysFor(a) : WAYS.cash;
  // 생활비를 쓰던 예금 계좌(파킹통장 등)는 전처럼 지출과 수입도 적을 수 있게 둔다
  const was = k => S.txs.some(t => t.accountId === a.id && t.kind === k && !t.feeOf && !t.sid && !t.rid && t.categoryId !== 'i_interest'), list = waysFor(a);
  return [...list, ...WAYS.cash.slice(0, 2).filter(w => !list.some(x => x.n === w.n) && was(w.k))];
}
// 이미 적은 기록을 고칠 때: 목록에서 부르는 말 그대로 연다. 통장 → 주식 계좌 이체는 그 주식 계좌의 '매수'이고, 주식 계좌 → 통장은 '매도'다
function sideOf(t) {
  const a = Store.account(t.accountId), b = Store.account(t.toAccountId), x = Store.account(t.asset), at = (acc, k) => ({ home: acc.id, k });
  if (t.kind === 'transfer' && a && b) { if (wayIn(b)) return at(b, 'in'); if (!['cash', 'point'].includes(a.type) && wayOut(a)) return at(a, 'out'); }
  if ((t.kind === 'income' || t.kind === 'expense') && a && !t.sid) {
    if (x) { const w = waysFor(x).find(w => w.via && w.kind === t.kind && (!w.cat || w.cat === t.categoryId)); if (w) return at(x, w.k); }
    if (!plain(a)) { const w = editWays(a).find(w => !w.via && w.kind === t.kind && w.cat && w.cat === t.categoryId); if (w) return at(a, w.k); }
  }
  return null;
}
const editWays = a => waysFor(a).filter(w => !w.form || w.k === 'sell').map(w => (w.k !== 'sell' ? w : { k: 'out', n: w.n, kind: 'transfer', dir: 'out', me: w.me, amt: isEst(a) && estOf(a).kind === 'deposit' ? $t('돌려받은 금액') : $t('판 금액'), other: $t('돈이 들어오는 계좌'), fee: $t('수수료') }));
// 이체를 부르는 말: 통장 → 주식 계좌는 매수, 통장 → 카드 대금은 갚음
function wayOut(a) { const l = waysFor(a); return l.find(w => w.k === 'out') || l.find(w => w.k === 'sell'); }
const wayIn = a => (a && a.type !== 'cash' ? waysFor(a).find(w => w.k === 'in') : null);
function moveWay(from, to) { return wayIn(to) || (from && !['cash', 'point'].includes(from.type) ? wayOut(from) : null) || WAYS.cash[2]; }
const moveWord = t => { const w = moveWay(Store.account(t.accountId), Store.account(t.toAccountId)); return w.t || w.n; };

/* ---------- 기록 창의 머리: 날짜, 적는 방식, 계좌 ---------- */
const accountsBy = sel => {
  const list = S.accounts.filter(a => !a.archived || a.id === sel), gs = [...new Set(list.map(a => kindOf(a).group))]; if (gs.length < 2 || !Store.account(sel)) return accountsFor(sel);
  return gs.map(g => `<optgroup label="${esc(g)}">${list.filter(a => kindOf(a).group === g).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}${a.currency !== U.base() ? ` (${a.currency})` : ''}${a.archived ? $t(' (숨김)') : ''}</option>`).join('')}</optgroup>`).join('');
};
const recTop = (id, d) => $t`<div class="wood top"><div class="bar1"><div><button class="ib" data-close aria-label="닫기">${Icon.svg('left', 24, 2.4)}</button><h1 style="text-align:left"><small id="f_year"></small><span id="f_day"></span></h1></div>${dateLink(id, d, $t('날짜 변경'))}</div></div>`;
const recSeg = (list, on) => list.map(w => `<button data-k="${w.k}" class="${w.k === on ? 'on' : ''}" aria-pressed="${w.k === on}">${w.n}</button>`).join('');
const recDay = (box, d) => { box.querySelector('#f_year').textContent = $t`${d.slice(0, 4)}년`; box.querySelector('#f_day').textContent = fullDay(d); };
const whoSelect = (id, html, me = '') => `<div class="whob"><label class="me" for="${id}" id="${id}l">${me}</label><select id="${id}" class="who">${html}</select></div>`;
/* 매수, 매도, 배당처럼 따로 있는 창. 새로 적을 때는 기록 창과 같은 머리를 쓰고, 고칠 때는 아래에서 올라오는 창을 쓴다
   v: { a, t, k, title, date: [번호, 이름], body, tail, foot, opt } */
function recSheet(v, mount) {
  if (v.t) return openSheet(v.title, v.body + dateField(v.date[0], v.t.date, v.date[1]) + (v.tail || '') + v.foot, mount);
  const d = v.opt.date || U.today(), list = waysOf(v.a, true);
  return openSheet(v.title, `<div class="rec">${recTop(v.date[0], d)}<div class="blk"><div class="seg" role="group" id="f_kind">${recSeg(list, v.k)}</div><div class="whor">${whoSelect('f_acct', accountsBy(v.a.id), (list.find(w => w.k === v.k) || {}).me)}</div>${v.body}${v.tail || ''}</div>${v.foot}</div>`, box => {
    const q = s => box.querySelector(s), date = q('#' + v.date[0]), day = () => recDay(box, date.value || U.today()), swap = o => { closeSheet(); txForm({ date: date.value || U.today(), still: true, ...o }); };
    date.addEventListener('change', day); day(); q('#f_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b && b.dataset.k !== v.k) swap({ accountId: v.a.id, way: b.dataset.k }); };
    q('#f_acct').onchange = e => swap({ accountId: e.target.value, way: v.k }); mount(box);
  }, { full: true, still: v.opt.still });
}
// 계좌 화면의 단추: 앞의 셋은 단추로, 나머지는 밑줄 글로
const wayButtons = (a, first = '') => { const l = waysOf(a, true).slice(0, first ? 2 : 3); return `<div class="row acts">${first}${l.map((w, i) => `<button class="btn ${i || first ? 'line' : 'cta wood'}" data-act="way" data-v="${w.k}" data-id="${esc(a.id)}">${w.n}</button>`).join('')}</div>`; };
const wayLinks = (a, first) => waysOf(a, true).slice(first ? 2 : 3).map(w => ['way', `data-id="${esc(a.id)}" data-v="${w.k}"`, w.n]);
Object.assign(ACTIONS, { way: el => txForm({ accountId: el.dataset.id, way: el.dataset.v }) });
