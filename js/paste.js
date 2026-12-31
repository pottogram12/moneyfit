/* ===== 한꺼번에 넣기 =====
   복사한 카드·은행 문자, 복사한 표, 은행 거래내역 파일을 읽어 한 화면에서 확인하고 저장한다.
   한 번 고른 계좌는 기억해서(settings.from), 은행 이름이 없는 문자도 모양이 같으면 다음부터 저절로 고른다 */
const krw = n => (hidden() ? '•••••' : U.fx(n, 'KRW'));      // 문자와 은행 내역의 금액은 늘 원이다
const wonOnly = () => S.accounts.filter(a => !a.archived && a.currency === 'KRW');
const catList = kind => S.categories.filter(c => c.type === kind && c.id !== 'i_refund');

const SMALL = $t('잔돈 입금 모음');
const placeName = id => (id === AWAY ? AWAY_NAME : acctName(id)), KIND_NAME = { expense: $t('지출'), income: $t('수입'), refund: $t('환급'), transfer: $t('이체') };

/* ---------- 읽은 것에 계좌, 카테고리, 겹침을 붙인다 ---------- */
function prepare(list) {
  const recent = S.txs.filter(t => !t.rid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), open = S.accounts.filter(a => !a.archived), past = {}, was = new Map(), known = S.settings.from || {};
  ['expense', 'income'].forEach(k => { past[k] = Quick.learn(recent, k, catList(k)); });
  // 같은 이름을 지난번에 어떻게 적었는지. 페이는 충전(만 원 단위)과 결제를 따로 기억한다
  const keyOf = (name, dir, amount) => { const n = Quick.loose(Quick.norm(name)); return n && `${dir}|${n}${/페이$/.test(n) ? `|${amount % 10000 === 0}` : ''}`; };
  recent.forEach(t => { const d = { expense: ['out'], income: ['in'], refund: ['in'], transfer: ['out', 'in'], move: [t.amount < 0 ? 'out' : 'in'] }[t.kind]; if (d && t.memo) d.forEach(x => { const k = keyOf(t.memo, x, Math.abs(t.amount)); if (k && !was.has(k)) was.set(k, t); }); });
  const alive = id => open.some(a => a.id === id), acct = {}, seen = {};
  list.forEach(r => { if (r.from in acct) return; const id = known[r.from]; seen[r.from] = alive(id); acct[r.from] = alive(id) ? id : (r.who && Quick.account(r, open)) || (wonOnly().length === 1 ? wonOnly()[0].id : ''); });
  const debts = open.filter(a => a.type === 'debt'), cash = wonOnly().filter(a => a.type === 'cash'), named = (name, me, types) => { const w = Quick.bankIn(name); return (w && Quick.account({ who: w }, wonOnly().filter(a => a.id !== me && types.includes(a.type)))) || ''; };
  let rows = list.map((r, i) => {
    const x = { i, sheet: r.sheet, date: r.date, time: r.time || '', amount: r.amount, kind: r.kind, name: r.name, from: r.from, label: r.label, how: r.how || '', bal: r.bal, on: true, why: '', to: '', cat: null, cancel: r.cancel, dir: r.kind === 'income' ? 'in' : 'out' }, me = acct[r.from];
    if (!x.amount && r.foreign) { const a = Store.rate(r.foreign.cur) / (Store.rate('KRW') || Infinity); if (a) { x.amount = Math.round(r.foreign.amount * a); x.why = $t`${r.foreign.cur} ${U.comma(r.foreign.amount, 2).replace(/\.00$/, '')}, 적어 둔 환율로 어림`; } else { x.on = false; x.why = $t`${r.foreign.cur} ${U.comma(r.foreign.amount, 2)}, 원화 금액을 적어 주세요`; } }
    const w = !r.cancel && was.get(keyOf(x.name, x.dir, x.amount)), go = (to, why) => { x.kind = 'transfer'; x.to = to || AWAY; x.why = why; }, role = r.cancel ? null : Quick.role(r);
    if (w && w.kind === 'transfer') go([w.accountId, w.toAccountId].find(id => id && id !== me && alive(id)), '');
    else if (w && w.kind === 'move') go(AWAY, '');
    else if (w && w.kind === 'refund') x.kind = 'refund';
    else if (w) x.kind = x.dir === 'in' ? 'income' : 'expense';
    else if (role === 'own') { const o = cash.filter(a => a.id !== me); go(named(x.name, me, ['cash', 'point', 'save', 'invest']) || (!r.sheet && o.length === 1 ? o[0].id : ''), $t('내 이름')); }
    else if (role === 'charge') { const p = Quick.norm(x.name).replace(/(?:머니)?충전$|머니$/, ''), a = wonOnly().find(a => a.id !== me && Quick.norm(a.name).includes(p)); go(a && a.id, /충전|머니/.test(x.name) ? $t('충전') : $t('충전으로 보여요')); }
    else if (role === 'cash') { const a = cash.find(a => a.id !== me && /현금|지갑/.test(a.name)); if (a) go(a.id, x.dir === 'in' ? $t('현금으로 넣은 돈') : $t('현금으로 찾은 돈')); else if (x.dir === 'in') go(AWAY, $t('현금으로 넣은 돈')); else x.why = $t('현금으로 찾은 돈'); }
    else if (role === 'bill' && debts.length === 1) go(debts[0].id, '');
    else if (role === 'save') { const n = Quick.norm(x.name), a = wonOnly().find(a => a.id !== me && ['save', 'invest', 'pension'].includes(a.type) && (n.includes(Quick.norm(a.name)) || Quick.norm(a.name).includes(n))); go((a && a.id) || named(x.name, me, ['save', 'invest', 'pension']), $t('저축·투자')); }
    else if (role === 'back') x.kind = 'refund';
    if (x.kind !== 'transfer') { recat(x, past); if (w && w.kind === 'refund' && Store.category(w.categoryId)) { x.cat = w.categoryId; x.guess = true; } }
    return x;
  });
  // 같은 문자를 두 번 붙였을 때. 은행 표는 한 줄이 거래 하나이므로 보지 않는다
  rows.forEach((x, i) => { if (!x.sheet && x.time && rows.slice(0, i).some(y => y.on && y.from === x.from && y.date === x.date && y.time === x.time && y.amount === x.amount && y.dir === x.dir && y.name === x.name)) { x.on = false; x.why = $t('두 번 붙은 내역'); } });
  // 결제와 그 취소가 함께 있으면 둘 다 뺀다
  const undo = (c, p) => { [c, p].forEach(x => { if (x) { x.on = false; x.void = true; x.why = $t('취소된 결제'); } }); };
  rows.filter(x => x.cancel).forEach(c => { const n = Quick.norm(c.name); undo(c, rows.find(x => !x.cancel && x.on && x.kind === 'expense' && x.amount === c.amount && x.from === c.from && (!n || !x.name || Quick.norm(x.name) === n))); });
  const stamp = x => x.date + x.time, gap = (a, b) => U.daysBetween(a.date, b.date);
  rows.filter(x => x.sheet && x.on && x.kind === 'refund' && /카드|체크|취소/.test(x.how)).forEach(c => { const n = Quick.norm(c.name), p = rows.filter(x => x.on && x.kind === 'expense' && x.amount === c.amount && x.from === c.from && Quick.norm(x.name) === n && stamp(x) <= stamp(c) && gap(x, c) <= 90).sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1))[0]; if (p) undo(c, p); });
  // 하루 안에 똑같은 금액이 나갔다 들어왔으면 대신 내고 돌려받은 돈으로 본다. 만 원 단위는 우연히 같을 수 있어 보지 않는다
  rows.filter(x => x.sheet && x.on && x.kind === 'income' && !x.guess && x.amount >= 1000 && x.amount % 10000).forEach(c => { const p = rows.find(x => x.on && !x.paid && x.kind === 'expense' && x.amount === c.amount && Math.abs(gap(x, c)) <= 1); if (p) { p.paid = true; Object.assign(c, { kind: 'refund', cat: p.cat, guess: true, why: $t`${p.name || $t('같은 날')} 지출과 같은 금액`, ref: p.date.slice(0, 7) }); } });
  // 100원이 안 되는 입금(카드 당첨금, 1원 인증)은 달마다 한 줄로 모은다. 빼 버리면 은행 잔액과 달라진다
  const tiny = {}; rows.forEach(x => { if (x.sheet && x.on && x.kind === 'income' && !x.guess && x.amount < 100) (tiny[x.from + x.date.slice(0, 7)] = tiny[x.from + x.date.slice(0, 7)] || []).push(x); });
  Object.values(tiny).filter(g => g.length > 2).forEach(g => { const last = g.reduce((a, b) => (stamp(b) >= stamp(a) ? b : a)), full = U.sum(g.map(x => x.amount)), gone = new Set(g); rows = rows.filter(x => !gone.has(x)); rows.push({ ...last, amount: full, full, pile: g.length, name: SMALL, cat: 'i_etc', guess: true, why: '' }); });
  overlap(rows, acct);
  return { rows, acct, seen, past };
}
function recat(x, past) { const type = x.kind === 'income' ? 'income' : 'expense', list = catList(type), g = Quick.guess(x.name, type, list, past[type]), etc = list.find(c => c.id === (type === 'income' ? 'i_etc' : 'c_etc_e')) || list[0]; x.cat = g ? g.id : etc ? etc.id : null; x.guess = !!g; }
// 이미 적은 기록과 겹치는지. 기록 하나는 한 번만 짝짓고, 가장 비슷한 것부터 짝짓는다
//   같은 날 같은 금액: 같은 계좌면 겹친 것으로, 다른 계좌면 이름이나 카테고리도 같을 때만 (현금으로 쓴 같은 금액일 수 있다)
//   날짜가 사흘까지 다른 것: 거래내역 표에서만. 표에는 그 기간의 거래가 다 있으므로, 짝이 없는 기록은 날짜를 잘못 적은 것이다. 문자는 어제와 같은 커피일 수 있어 보지 않는다
function overlap(rows, acct) {
  rows.forEach(x => { if (x.pile) x.amount = x.full; if (x.dup || x.near) { if (x.dup) x.on = true; x.why = x.was; x.dup = x.near = false; } });
  const by = new Map(), used = new Set(), days = {}, fees = {}, put = (k, t) => (by.get(k) || by.set(k, []).get(k)).push(t); S.txs.forEach(t => { if (t.feeOf) fees[t.feeOf] = t; });
  // 수수료를 따로 적은 이체는 은행 내역에 합친 금액으로 나오기도 한다
  S.txs.forEach(t => { if (!['expense', 'income', 'refund', 'transfer', 'move'].includes(t.kind)) return; const k = Math.abs(Math.round(t.krw || 0)), f = fees[t.id]; put(k, t); if (f) put(Math.abs(Math.round((t.krw < 0 ? -t.krw : t.krw) + (f.accountId === t.accountId ? 1 : -1) * f.krw)), t); });
  rows.forEach(x => { if (!x.sheet) return; const d = days[x.from] || (days[x.from] = [x.date, x.date]); if (x.date < d[0]) d[0] = x.date; if (x.date > d[1]) d[1] = x.date; });
  const fits = (x, t) => (t.kind === 'transfer' ? true : t.kind === 'move' ? t.amount > 0 === (x.dir === 'in') : x.dir === 'in' ? t.kind !== 'expense' : t.kind === 'expense'), like = (x, t) => { const a = Quick.norm(x.name), b = Quick.norm(t.memo); return !!a && !!b && (a.includes(b) || b.includes(a)); };
  const mine = (x, t) => { const me = acct[x.from]; return !me || (t.kind === 'transfer' && x.dir === 'in' ? t.toAccountId : t.accountId) === me; }, cat = (x, t) => !!x.cat && x.guess && x.cat === t.categoryId, on = (x, t) => t.date === x.date, close = (x, t) => x.sheet && Math.abs(U.daysBetween(t.date, x.date)) <= 3 && t.date >= days[x.from][0] && t.date <= days[x.from][1];
  // 잔돈 모음은 같은 달에 모아 둔 것이 있으면 늘어난 만큼만
  rows.forEach(x => { if (!x.pile || x.touched) return; const t = S.txs.filter(t => t.kind === 'income' && t.memo === SMALL && t.date.slice(0, 7) === x.date.slice(0, 7) && mine(x, t)), sum = U.sum(t.map(t => t.amount)); if (!sum) return; x.was = x.why; x.dup = true; if (sum >= x.full) { x.on = false; x.why = $t('이미 적은 기록'); } else { x.amount = x.full - sum; x.dup = false; x.near = true; x.why = $t('지난번보다 늘어난 만큼'); } });
  const go = (test, near) => rows.forEach(x => { if (!x.on || x.touched || x.near || x.pile) return; const t = (by.get(x.amount) || []).find(t => !used.has(t.id) && fits(x, t) && test(x, t)); if (!t) return;
    const same = mine(x, t), who = [t.memo && !like(x, t) && t.memo, !same && acctName(t.accountId)].filter(Boolean).join(', '); used.add(t.id); x.was = x.why;
    if (near) { x.near = true; x.why = [x.was, $t`${acctName(t.accountId)}에 같은 금액이 있어요`].filter(Boolean).join(', '); } else { x.dup = true; x.on = false; x.why = $t`이미 적은 기록${who ? ` (${who})` : ''}`; } });
  [like, cat, () => true].forEach(f => go((x, t) => on(x, t) && mine(x, t) && f(x, t))); [like, cat].forEach(f => go((x, t) => on(x, t) && f(x, t)));
  [like, cat, () => true].forEach(f => go((x, t) => close(x, t) && mine(x, t) && f(x, t))); go(on, true);
}

/* ---------- 한 줄(또는 같은 이름 여러 줄) 고치기 ----------
   o: { title, me: 이 내역의 계좌, kinds, past, many: 함께 고칠 줄, ok(값), del, one(줄) } */
function rowForm(r, o) {
  const many = o.many && o.many.length > 1 ? o.many : null; let kind = r.kind;
  openSheet(o.title, $t`<div class="seg" role="group" id="e_kind">${o.kinds.map(k => `<button data-k="${k}">${KIND_NAME[k]}</button>`).join('')}</div>
    ${many ? '' : $t`<div class="field"><label for="e_name">메모</label><input id="e_name" autocomplete="off" value="${esc(r.name)}"></div>`}
    <div class="field" id="e_catb"><label for="e_cat">카테고리</label><select id="e_cat"></select><p class="hint" id="e_back">이 카테고리의 지출에서 빼요.</p></div>
    <div class="field" id="e_tob"><label for="e_to">${r.dir === 'in' ? $t('보낸 계좌') : $t('받는 계좌')}</label><select id="e_to"></select><p class="hint">지출이나 수입으로 세지 않아요.</p></div>
    ${many ? $t`<div class="field"><h3 class="dayh"><span>${many.length}건, ${krw(U.sum(many.map(x => x.amount)))}</span></h3>${many.slice(0, 40).map((x, i) => `<button class="tx" data-one="${i}"><span class="t">${U.fmtDay(x.date)}${x.time ? ` <small style="display:inline">${x.time}</small>` : ''}</span><span class="a num">${krw(x.amount)}</span></button>`).join('')}${many.length > 40 ? $t`<p class="hint">외 ${many.length - 40}건</p>` : ''}</div>`
      : $t`<div class="row"><div class="field"><label for="e_amt">금액</label><div class="sfx"><input id="e_amt" class="num" inputmode="numeric" autocomplete="off" value="${r.amount ? U.comma(r.amount) : ''}"><span class="u">원</span></div></div><div class="field"><label for="e_date">날짜</label><input id="e_date" type="date" value="${r.date}"></div></div>`}
    <div class="foot">${o.del ? $t('<div class="row"><button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button><button class="btn cta wood" data-x="ok">저장</button></div>') : `<button class="btn cta wood" data-x="ok">${many ? $t`${many.length}건 모두 바꾸기` : $t('확인')}</button>`}</div>`, b => {
    const g = s => b.querySelector(s); if (!many) bindAmount(g('#e_amt'), { decimal: false }); let cat = r.cat;
    const typeOf = k => (k === 'income' ? 'income' : 'expense'), show = () => {
      U.$$('[data-k]', g('#e_kind')).forEach(x => { x.classList.toggle('on', x.dataset.k === kind); x.setAttribute('aria-pressed', x.dataset.k === kind); }); const go = kind === 'transfer'; g('#e_catb').hidden = go; g('#e_tob').hidden = !go; g('#e_back').hidden = kind !== 'refund';
      if (go) g('#e_to').innerHTML = `${r.to ? '' : $t('<option value="">골라 주세요</option>')}${wonOnly().filter(a => a.id !== o.me).map(a => `<option value="${esc(a.id)}" ${a.id === r.to ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="${AWAY}" ${r.to === AWAY ? 'selected' : ''}>${AWAY_NAME}</option>`;
      else g('#e_cat').innerHTML = catList(typeOf(kind)).map(c => `<option value="${esc(c.id)}" ${c.id === cat ? 'selected' : ''}>${esc(catName(c))}</option>`).join('');
    };
    g('#e_kind').onclick = e => { const x = e.target.closest('[data-k]'); if (!x) return; kind = x.dataset.k; if (kind !== 'transfer' && (Store.category(cat) || {}).type !== typeOf(kind)) { const t = { name: many ? r.name : g('#e_name').value, kind }; recat(t, o.past); cat = t.cat; } show(); }; show();
    U.$$('[data-one]', b).forEach(e => { e.onclick = () => o.one(many[+e.dataset.one]); }); if (o.del) g('[data-x="del"]').onclick = o.del;
    g('[data-x="ok"]').onclick = () => {
      const amount = many ? 0 : U.unmask(g('#e_amt').value); if (!many && !(amount > 0)) { toast($t('금액을 적어 주세요')); g('#e_amt').focus(); return; } if (kind === 'transfer' && !g('#e_to').value) { toast(r.dir === 'in' ? $t('보낸 계좌를 골라 주세요') : $t('받는 계좌를 골라 주세요')); return; }
      o.ok({ kind, cat: kind === 'transfer' ? null : g('#e_cat').value, to: kind === 'transfer' ? g('#e_to').value : '' }, many ? null : { name: g('#e_name').value.trim(), amount, date: g('#e_date').value || r.date });
    };
  });
}
// 머니핏에 없는 계좌와 주고받은 돈으로 적은 기록을 나중에 고친다
function awayForm(t) {
  const dir = t.amount < 0 ? 'out' : 'in', past = {}; ['expense', 'income'].forEach(k => { past[k] = Quick.learn(S.txs, k, catList(k)); });
  rowForm({ kind: 'transfer', dir, name: t.memo, amount: Math.abs(t.amount), date: t.date, to: AWAY, cat: null }, { title: dir === 'out' ? $t('옮긴 돈') : $t('옮겨 온 돈'), me: t.accountId, kinds: dir === 'out' ? ['expense', 'transfer'] : ['income', 'refund', 'transfer'], past, del: () => deleteTx(t), ok: (v, one) => { Store.updateTx(t.id, shapeOf({ ...v, ...one, dir }, t.accountId)); closeSheets(); render(); savedToast($t('저장했어요')); } });
}
// 확인한 줄 → 기록에 들어갈 값
const shapeOf = (r, me) => ({ date: r.date, currency: 'KRW', rate: Store.rateAt('KRW', r.date) || 1, memo: r.name, toAmount: null, refMonth: r.kind === 'refund' ? r.ref || (/k-?패스|교통비/i.test(r.name) ? U.addMonths(U.monthStart(r.date), -1) : r.date).slice(0, 7) : null, ...(r.kind !== 'transfer' ? { kind: r.kind, amount: r.amount, accountId: me, toAccountId: null, categoryId: r.cat }
  : r.to === AWAY ? { kind: 'move', amount: r.dir === 'in' ? r.amount : -r.amount, accountId: me, toAccountId: null, categoryId: null } : { kind: 'transfer', amount: r.amount, accountId: r.dir === 'in' ? r.to : me, toAccountId: r.dir === 'in' ? me : r.to, categoryId: null }) });

/* ---------- 확인 화면 ----------
   src: 은행 파일에서 왔으면 { rows, hint }. 칸을 다시 고를 때 쓴다 */
function reviewSheet(list, src) {
  // 취소 문자 하나뿐이면 적어 둔 결제를 찾아 연다
  if (list.length === 1 && list[0].cancel) {
    const c = list[0], n = Quick.norm(c.name), hit = S.txs.filter(x => x.kind === 'expense' && x.amount === c.amount && x.date >= U.addDays(U.today(), -120) && (!n || !x.memo || n.includes(Quick.norm(x.memo)) || Quick.norm(x.memo).includes(n))).pop();
    if (hit) { closeSheets(); openTx(hit.id); toast($t('취소된 결제예요. 맞으면 이 기록을 지워 주세요')); } else toast($t('취소 문자예요. 적어 둔 기록이 있으면 고치거나 지워 주세요')); return;
  }
  if (!S.accounts.some(a => !a.archived)) { accountForm(null, () => reviewSheet(list, src)); return; }
  const P = prepare(list), { rows, acct } = P, froms = [...new Set(rows.map(r => r.from))], many = rows.length > 1, big = rows.filter(r => r.sheet).length > 20; let view = big ? 'name' : 'day';
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.time < b.time ? 1 : a.time > b.time ? -1 : a.i - b.i));
  closeSheets();
  openSheet($t('한꺼번에 넣기'), $t`<div class="rec"><div class="wood top"><div class="bar1"><div><button class="ib" data-close aria-label="닫기">${Icon.svg('left', 24, 2.4)}</button><h1 style="text-align:left"><small>확인하고 저장해 주세요</small><span>${list.length}건을 찾았어요</span></h1></div></div></div>
    <div class="blk" id="p_from"></div>${big ? '<div class="blk" id="p_sum"></div>' : ''}<div class="blk recb">${big ? $t('<div class="seg" role="group" id="p_view" style="margin-bottom:22px"><button data-v="name">이름별</button><button data-v="day">날짜별</button></div>') : ''}<div id="p_list" class="list"></div>${src ? $t('<button class="lnk" data-x="cols" style="margin-top:22px">이름이나 금액이 이상하면 칸 직접 고르기</button>') : ''}</div><div class="foot"><button class="btn cta wood num" data-x="save"></button></div></div>`, box => {
    const q = s => box.querySelector(s);
    const fromName = k => rows.find(r => r.from === k).label || (froms.length > 1 || !P.seen[k] ? $t('은행 이름이 없는 내역') : $t('계좌'));
    function paintFrom() {
      const fresh = froms.some(k => !P.seen[k]);
      q('#p_from').innerHTML = froms.map((k, i) => { const n = rows.filter(r => r.from === k).length, id = acct[k]; return `<div class="field" ${i ? '' : 'style="margin-top:0"'}><label for="p_a${i}">${esc(fromName(k))}${froms.length > 1 ? $t`, ${n}건` : ''}</label><select id="p_a${i}" data-k="${i}">${id ? '' : $t('<option value="">어느 계좌인지 골라 주세요</option>')}${accountsFor(id || null)}</select></div>`; }).join('') + (fresh ? $t('<p class="hint">한 번 고르면 같은 곳에서 온 내역은 다음부터 저절로 골라요.</p>') : '');
      U.$$('[data-k]', q('#p_from')).forEach(e => { if (!acct[froms[+e.dataset.k]]) e.value = ''; e.onchange = () => { const k = froms[+e.dataset.k]; acct[k] = e.value; rows.forEach(r => { if (r.from === k && r.kind === 'transfer' && r.to === e.value) r.to = AWAY; }); overlap(rows, acct); paintFrom(); paint(); }; });
    }
    const kindText = r => { const a = esc(acctName(acct[r.from] || '') === $t('지운 계좌') ? $t('계좌') : acctName(acct[r.from])), o = r.to ? esc(placeName(r.to)) : $t('계좌 고르기'); return r.kind === 'transfer' ? (r.to === AWAY ? (r.dir === 'in' ? $t('받은 이체') : $t('보낸 이체')) : r.dir === 'in' ? `${o} → ${a}` : `${a} → ${o}`) : `${esc(catName(Store.category(r.cat)))}${r.kind === 'refund' ? $t('에서 빼기') : ''}`; };
    const sum = r => [kindText(r), r.why && esc(r.why)].filter(Boolean).join(', '), nameOf = r => esc(r.name || (r.kind === 'transfer' ? $t('이체') : catName(Store.category(r.cat)))), signOf = r => (r.kind === 'transfer' ? '' : r.dir === 'in' ? '+' : '-'), tone = r => (r.kind === 'transfer' ? 'soft' : r.dir === 'in' ? 'inc' : '');
    const line = (rs, id) => { const r = rs[0], on = rs.some(x => x.on), n = rs.length, total = U.sum(rs.map(x => x.amount)); return $t`<div class="pick ${on ? '' : 'off'}"><button class="ck ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-c="${id}" aria-label="${esc(r.name || $t('이름 없음'))} ${krw(total)} 넣기"><i>${Icon.svg('check', 18, 3)}</i></button><button class="tx" data-e="${id}"><span class="t"><span class="ellip" style="display:block">${nameOf(r)}</span><small class="ellip">${r.pile ? [$t`100원 미만 ${U.sum(rs.map(x => x.pile))}건`, r.why].filter(Boolean).join(', ') : (n > 1 ? $t`${n}건, ` : '') + sum(r)}</small></span><span class="a num ${tone(r)}">${!total ? $t('금액 없음') : signOf(r) + krw(total)}</span></button></div>`; };
    // 이름별: 처음 보는 이름, 카테고리를 고른 것, 지출이나 수입이 아닌 것, 이미 적은 것
    const PARTS = [['ask', $t('처음 보는 이름'), $t('누르면 같은 이름을 한 번에 바꿔요. 그대로 두면 기타로 저장해요.')], ['ok', $t('카테고리를 고른 것'), ''], ['skip', $t('지출이나 수입이 아닌 것'), $t('내 계좌끼리 옮긴 돈, 페이 충전, 취소된 결제예요.')], ['dup', $t('이미 적은 기록'), '']], partOf = r => (r.dup ? 'dup' : r.kind === 'transfer' || r.void ? 'skip' : r.guess ? 'ok' : 'ask');
    let groups = [];
    function paint() {
      const on = rows.filter(r => r.on), dup = rows.filter(r => r.dup && !r.on).length, etc = on.filter(r => r.kind !== 'transfer' && !r.guess).length, say = [dup && $t`이미 적은 기록 같은 ${dup}건은 뺐어요.`, etc && view === 'day' && $t`처음 보는 이름 ${etc}건은 기타로 두었어요.`].filter(Boolean).join(' '), days = [...new Set(rows.map(r => r.date))];
      if (q('#p_sum')) { const t = f => U.sum(on.filter(f).map(r => r.amount)), back = t(r => r.kind === 'refund'), skip = rows.filter(r => partOf(r) === 'skip' && (r.on || r.void)); q('#p_sum').innerHTML = facts([[$t('지출'), krw(t(r => r.kind === 'expense') - back)], [$t('수입'), krw(t(r => r.kind === 'income'))], [$t('지출이 아닌 출금'), krw(U.sum(skip.filter(r => r.dir === 'out').map(r => r.amount)))]]); }
      if (view === 'name') {
        const by = new Map(); rows.forEach(r => { const k = [partOf(r), r.dir, Quick.loose(Quick.norm(r.name)), r.kind, r.cat, r.to, r.why.replace(/ \(.*\)$/, '')].join('|'); (by.get(k) || by.set(k, []).get(k)).push(r); }); groups = [...by.values()].sort((a, b) => U.sum(b.map(r => r.amount)) - U.sum(a.map(r => r.amount)));
        q('#p_list').innerHTML = PARTS.map(([p, title, hint]) => { const gs = groups.filter(g => partOf(g[0]) === p); return gs.length ? `<section><h3 class="part">${title}${p === 'ask' ? $t` ${gs.length}가지` : ''}</h3>${hint ? `<p class="dim">${hint}</p>` : ''}${gs.map(g => line(g, groups.indexOf(g))).join('')}</section>` : ''; }).join('');
      } else {
        groups = rows.map(r => [r]);
        q('#p_list').innerHTML = `${many ? `<div class="between pickall"><span>${say || $t('누르면 고칠 수 있어요.')}</span><button class="lnk" data-x="all">${on.length === rows.length ? $t('모두 빼기') : $t('모두 고르기')}</button></div>` : ''}${days.map(d => `<section><h3 class="dayh"><span>${d.slice(0, 4) === U.today().slice(0, 4) ? '' : $t`${d.slice(0, 4)}년 `}${fullDay(d)}</span></h3>${groups.map((g, i) => (g[0].date === d ? line(g, i) : '')).join('')}</section>`).join('')}`;
      }
      U.$$('[data-v]', q('#p_view') || box).forEach(e => { e.classList.toggle('on', e.dataset.v === view); e.setAttribute('aria-pressed', e.dataset.v === view); });
      q('[data-x="save"]').textContent = on.length ? $t`${on.length}건 저장` : $t('저장할 것을 골라 주세요'); q('[data-x="save"]').disabled = !on.length;
      U.$$('[data-c]', q('#p_list')).forEach(e => { e.onclick = () => { const g = groups[+e.dataset.c], v = !g.some(r => r.on); if (v && !g[0].amount) { edit(g); return; } g.forEach(r => { r.on = v; r.touched = true; }); paint(); const b = q(`[data-c="${e.dataset.c}"]`); if (b) b.focus({ preventScroll: true }); }; });
      U.$$('[data-e]', q('#p_list')).forEach(e => { e.onclick = () => edit(groups[+e.dataset.e]); });
      if (q('[data-x="all"]')) q('[data-x="all"]').onclick = () => { const v = on.length !== rows.length; rows.forEach(r => { r.on = v && r.amount > 0; r.touched = true; }); paint(); };
    }
    // 고치기. 한 줄만 고쳐도 같은 이름의 다른 줄은 카테고리와 종류를 함께 바꾼다
    function edit(g) {
      const r = g[0], done = { on: true, why: '', dup: false, near: false, void: false, touched: true, fixed: true };
      rowForm(r, { title: g.length > 1 ? r.name || $t('이름 없음') : $t('내역 고치기'), me: acct[r.from], past: P.past, many: g, one: x => { closeSheet(); edit([x]); }, kinds: !r.sheet ? ['expense', 'income', 'refund', 'transfer'] : r.dir === 'in' ? ['income', 'refund', 'transfer'] : ['expense', 'transfer'], ok: (v, one) => {
        if (!r.sheet && v.kind !== 'transfer') { const d = v.kind === 'expense' ? 'out' : 'in'; if (d !== r.dir) { r.dir = d; r.fixed = true; } }
        const next = { ...v, guess: true }, was = Quick.norm(r.name), turned = v.kind !== r.kind || v.cat !== r.cat || v.to !== r.to; let n = 0;
        if (!one) g.forEach(x => Object.assign(x, next, done));
        else {
          if (turned && was && g.length === 1 && view === 'day') rows.forEach(x => { if (x !== r && !x.fixed && !x.void && !x.pile && x.dir === r.dir && x.from === r.from && Quick.norm(x.name) === was) { Object.assign(x, next); if (/^(?:내 이름|충전|저축|현금)/.test(x.why)) x.why = ''; n++; } });
          Object.assign(r, next, one, done);
        }
        closeSheet(); paint(); if (n) toast($t`같은 이름 ${n}건도 함께 바꿨어요`); else if (!one) toast($t`${g.length}건을 바꿨어요`);
      } });
    }
    if (q('#p_view')) q('#p_view').onclick = e => { const x = e.target.closest('[data-v]'); if (x) { view = x.dataset.v; paint(); } };
    if (src) q('[data-x="cols"]').onclick = () => columnSheet(src);
    q('[data-x="save"]').onclick = () => {
      const on = rows.filter(r => r.on), lost = froms.find(k => !acct[k] && on.some(r => r.from === k)); if (!on.length) return;
      if (lost !== undefined) { toast($t('어느 계좌인지 골라 주세요')); const e = q(`#p_a${froms.indexOf(lost)}`); e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); return; }
      const foreign = on.find(r => (Store.account(acct[r.from]) || {}).currency !== 'KRW'); if (foreign) { toast($t('원화 계좌를 골라 주세요')); return; }
      const val = on.map(r => Store.valuedOn(acct[r.from], r.date)).find(Boolean);
      if (val) { const a = Store.account(val.accountId); openSheet($t('이미 평가금액에 들어 있나요?'), $t`<p class="lead" style="margin:6px 0 20px">${fullDay(val.date)}에 ${esc(a.name)} 평가금액을 ${U.fx(val.amount, a.currency)}로 적으셨어요. 그날의 내역까지 들어 있는 금액인가요?</p><div class="row"><button class="btn line" data-x="n">아니요, 따로예요</button><button class="btn cta wood" data-x="y">네, 들어 있어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); put(on, true); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); put(on, false); }; }); return; }
      put(on, false);
    };
    function put(on, inside) {
      const at = Date.now(), tag = on.length > 1 ? U.uid('b') : undefined, from = S.settings.from || (S.settings.from = {});
      on.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.time < b.time ? -1 : a.time > b.time ? 1 : b.i - a.i)).forEach((r, n) => { const me = acct[r.from], v = inside && Store.valuedOn(me, r.date); Store.addTx({ ...shapeOf(r, me), createdAt: at + n, ...(tag ? { batch: tag } : {}), ...(v ? { seq: Store.orderOf(v) - .5 } : {}) }); });
      [...new Set(on.map(r => r.from))].forEach(k => { delete from[k]; from[k] = acct[k]; }); Object.keys(from).slice(0, -60).forEach(k => { delete from[k]; });
      Store.save(true); S = Store.get(); if (App.tab === 'cal' && !App.pages.length) { App.sel = on[0].date; App.cursor = periodRange('month', App.sel).from; }
      const ends = tag ? bankEnds(list, acct) : [], off = ends.filter(e => Math.abs(e.diff) >= 1);
      Store.flush().then(() => { closeSheets(); render(); toast($t`${on.length}건 저장했어요${ends.length && !off.length ? $t('. 은행 잔액과 같아요') : ''}`); if (off.length) balanceSheet(off, tag); }, () => { closeSheets(); render(); saveErrorSheet(); });
    }
    paintFrom(); paint();
  }, { full: true });
}

/* ---------- 은행 잔액과 견주기 ----------
   은행 표에는 거래마다 잔액이 있다. 저장한 뒤 마지막 잔액과 견주어 다르면 맞출지 묻는다 */
function bankEnds(list, acct) {
  const out = [];
  [...new Set(list.filter(r => r.sheet && r.bal != null).map(r => r.from))].forEach(k => {
    const a = Store.account(acct[k]), rs = list.filter(r => r.from === k && r.bal != null); if (!a || !['cash', 'point', 'save'].includes(a.type) || a.currency !== 'KRW') return;
    const up = rs[0].date + rs[0].time <= rs[rs.length - 1].date + rs[rs.length - 1].time, seq = up ? rs : rs.slice().reverse(), last = seq.reduce((x, y) => (y.date + y.time >= x.date + x.time ? y : x));
    out.push({ id: a.id, date: last.date, first: seq.reduce((x, y) => (y.date < x ? y.date : x), seq[0].date), bal: last.bal, have: Math.round(Store.balancesAt(last.date)[a.id].bal), get diff() { return this.bal - this.have; } });
  });
  return out;
}
function balanceSheet(list, tag) {
  const e = list[0], a = Store.account(e.id), next = () => { closeSheets(); render(); if (list.length > 1) balanceSheet(list.slice(1), tag); };
  openSheet($t('은행 잔액과 달라요'), $t`<p class="lead" style="margin:6px 0 16px">${fullDay(e.date)} 마지막 거래까지 넣은 ${esc(a.name)} 잔액이에요.</p>${facts([[$t('은행'), krw(e.bal)], [$t('머니핏'), krw(e.have)]])}<p class="hint" style="margin:14px 0 20px">처음 넣는 통장이면 달라요. 맞추면 처음 있던 돈을 고쳐서 은행 잔액과 같게 해요.</p><div class="row"><button class="btn line" data-x="n">그대로 두기</button><button class="btn cta wood" data-x="y">은행 잔액에 맞추기</button></div>`, b => {
    b.querySelector('[data-x="n"]').onclick = next;
    b.querySelector('[data-x="y"]').onclick = () => {
      const older = S.txs.some(t => (t.accountId === a.id || t.toAccountId === a.id) && (t.date < e.first || ['valuation', 'adjust'].includes(t.kind)));
      if (older) Store.addTx({ date: e.date, kind: 'adjust', amount: e.bal, accountId: a.id, memo: $t('은행 잔액에 맞춤'), batch: tag });
      else { Store.updateAccount(a.id, { opening: (a.opening || 0) + e.diff, ...(a.openingBasis != null ? { openingBasis: a.openingBasis + e.diff } : {}) }); (S.settings.fixes = (S.settings.fixes || []).slice(-9)).push({ batch: tag, id: a.id, diff: e.diff }); Store.save(true); }
      next(); savedToast($t('은행 잔액과 같아졌어요'));
    };
  });
}

/* ---------- 칸 직접 고르기 ----------
   제목 줄을 알아보지 못한 표는 어느 칸이 무엇인지 사람이 고른다. 한 번 고르면 같은 모양의 표는 다음부터 저절로 읽는다 */
function columnSheet(src) {
  const s = Quick.sniff(src.rows); if (!s) { toast($t('날짜와 금액이 있는 칸을 찾지 못했어요')); return; }
  const letter = k => (k > 25 ? String.fromCharCode(64 + Math.floor(k / 26)) : '') + String.fromCharCode(65 + k % 26), opts = (v, none) => `${none ? $t('<option value="-1">없음</option>') : ''}${s.cols.map(c => `<option value="${c.k}" ${c.k === v ? 'selected' : ''}>${esc(`${c.title || $t`${letter(c.k)}칸`}: ${c.demo.join(', ')}`.slice(0, 40))}</option>`).join('')}`, two = s.amt >= 0 ? [s.amt, s.amt] : [s.out, s.inn];
  openSheet($t('칸 고르기'), $t`<p class="dim" style="margin:2px 0 6px">어느 칸에 무엇이 있는지 골라 주세요. 한 번 고르면 다음부터는 저절로 읽어요.</p>${[['date', $t('날짜'), s.date], ['out', $t('나간 돈'), two[0], 1], ['inn', $t('들어온 돈'), two[1], 1], ['name', $t('이름이나 내용'), s.name, 1]].map(([id, n, v, none]) => `<div class="field"><label for="k_${id}">${n}</label><select id="k_${id}">${opts(v, none)}</select></div>`).join('')}<p class="hint">나간 돈과 들어온 돈이 한 칸에 있으면 두 곳에 같은 칸을 골라 주세요.</p><div class="field" id="k_demo"></div><div class="foot"><button class="btn cta wood" data-x="ok">읽기</button></div>`, b => {
    const g = id => +b.querySelector(`#k_${id}`).value, map = () => { const o = g('out'), i = g('inn'); return { at: s.at, key: s.key, date: g('date'), name: g('name'), ...(o === i ? { amt: o, out: -1, inn: -1 } : { amt: -1, out: o, inn: i }) }; }, read = () => Quick.table(src.rows, src.hint, map()) || [];
    const demo = () => { const l = read(); b.querySelector('#k_demo').innerHTML = l.length ? $t`<h3 class="dayh"><span>이렇게 읽어요, 모두 ${l.length}건</span></h3>${l.slice(0, 3).map(r => `<div class="tx"><span class="t"><span class="ellip" style="display:block">${esc(r.name || $t('이름 없음'))}</span><small>${U.fmtDay(r.date)}</small></span><span class="a num ${r.kind === 'income' ? 'inc' : ''}">${r.kind === 'income' ? '+' : '-'}${krw(r.amount)}</span></div>`).join('')}` : $t('<p class="hint">이대로는 읽을 것이 없어요.</p>'); };
    U.$$('select', b).forEach(e => { e.onchange = demo; }); demo();
    b.querySelector('[data-x="ok"]').onclick = () => { const l = read(); if (!l.length) { toast($t('날짜와 금액이 있는 칸을 골라 주세요')); return; } const m = map(), c = S.settings.cols || (S.settings.cols = {}); delete c[s.key]; c[s.key] = { date: m.date, name: m.name, amt: m.amt, out: m.out, inn: m.inn }; Object.keys(c).slice(0, -20).forEach(k => { delete c[k]; }); Store.save(true); reviewSheet(l, src); };
  });
}
// 전에 칸을 고른 적이 있는 모양이면 그대로 읽는다
function byHand(rows, hint) { const s = Quick.sniff(rows), m = s && (S.settings.cols || {})[s.key]; return m ? Quick.table(rows, hint, { ...m, at: s.at, key: s.key }) : null; }

/* ---------- 붙여넣기 ---------- */
function pasteSheet(msg) {
  openSheet($t('붙여넣기'), $t`<p class="dim" style="margin:2px 0 14px">${msg}</p><textarea id="sms_t" rows="6" aria-label="붙여 넣을 내용" placeholder="[카카오뱅크] 12/30 08:59&#10;출금 5,000원&#10;가게 이름"></textarea><p class="hint">여러 통을 이어서 붙여도 돼요. 이 휴대폰 안에서만 읽고, 문자는 저장하지 않아요.</p><div class="foot"><button class="btn cta wood" data-x="fill">읽기</button></div>`, b => {
    const x = b.querySelector('#sms_t'), go = say => { const list = Quick.any(x.value), rows = !list.length && /\t/.test(x.value) && Quick.cells(x.value); if (list.length) reviewSheet(list); else if (say && rows && Quick.sniff(rows)) { const l = byHand(rows, ''); if (l) reviewSheet(l, { rows, hint: '' }); else columnSheet({ rows, hint: '' }); } else if (say) toast(x.value.trim() ? $t('금액을 찾지 못했어요. 문자를 통째로 복사해 주세요') : $t('내용을 붙여 넣어 주세요')); };
    b.querySelector('[data-x="fill"]').onclick = () => go(true); x.focus();
  });
}
async function pasteNow() {
  const top = Sheets[Sheets.length - 1]; let text = '';
  try { text = await navigator.clipboard.readText(); } catch (e) { if (Sheets[Sheets.length - 1] === top) pasteSheet($t('카드나 은행 문자, 거래내역 표를 복사한 뒤 아래 칸에 붙여 넣어 주세요.')); return; }
  if (Sheets[Sheets.length - 1] !== top) return;               // 허락을 묻는 동안 다른 창으로 갔다
  const list = Quick.looks(text) ? Quick.any(text) : []; if (list.length) reviewSheet(list); else pasteSheet($t('복사해 둔 내역이 없어요. 카드나 은행 문자, 거래내역 표를 복사한 뒤 아래 칸에 붙여 넣어 주세요.'));
}

/* ---------- 은행 파일 ---------- */
const FILE_SAY = {
  pdf: $t('PDF는 읽지 못해요. 은행 앱이나 인터넷뱅킹에서 엑셀 파일로 받아 주세요.'), big: $t('파일이 너무 커요. 기간을 나눠서 받아 주세요.'), old: $t('이 브라우저에서는 엑셀 파일을 열 수 없어요. 브라우저를 새 버전으로 바꾸거나, 표를 복사해서 붙여 넣어 주세요.'), lock: $t('이 파일의 잠금 방식은 열지 못해요. 엑셀이나 구글 시트로 열어 표를 복사해서 붙여 넣어 주세요.'), none: $t('거래내역 표를 찾지 못했어요. 거래일시, 거래금액, 내용 같은 제목 줄이 있는 파일인지 봐 주세요.'), bad: $t('파일을 읽지 못했어요. 은행 앱에서 받은 엑셀(.xlsx)이나 CSV 파일인지 봐 주세요.'),
};
async function openBankFile(file, password) {
  try {
    let above = file.name, src = null;           // 제목 표에 적힌 은행 이름을 아래 표에서도 쓴다
    const parts = (await FileIn.read(file, password)).map(s => (s.rows ? s : { name: s.name, rows: Quick.cells(s.text), text: s.text })), list = parts.flatMap(s => {
      const hint = `${above} ${s.name}`, t = byHand(s.rows, hint) || Quick.table(s.rows, hint); if (!t) above += ` ${s.rows.slice(0, 12).map(r => r.join(' ')).join(' ').slice(0, 600)}`; else if (!src) src = { rows: s.rows, hint }; return t || (s.text && Quick.read(s.text)) || [];
    });
    if (list.length) { reviewSheet(list, parts.length === 1 || list.length < 2 ? src : null); return; }
    const raw = parts.filter(s => Quick.sniff(s.rows)).sort((a, b) => b.rows.length - a.rows.length)[0]; if (!raw) throw Object.assign(new Error('none'), { code: 'none' });
    closeSheets(); columnSheet({ rows: raw.rows, hint: above });
  } catch (e) {
    if (e.code === 'password' || e.code === 'wrong') { lockSheet(file, e.code === 'wrong'); return; }
    openSheet($t('파일을 읽지 못했어요'), $t`<p class="lead" style="margin:6px 0 20px">${FILE_SAY[e.code] || FILE_SAY.bad}</p><button class="btn cta wood" data-close>확인</button>`);
  }
}
function lockSheet(file, wrong) {
  closeSheets();
  openSheet($t('파일 비밀번호'), $t`<p class="dim" style="margin:2px 0 14px">${wrong ? $t('비밀번호가 맞지 않아요. 다시 적어 주세요.') : $t('비밀번호가 걸린 파일이에요. 은행 파일은 생년월일 6자리인 경우가 많아요.')}</p><input id="pw" type="password" inputmode="numeric" autocomplete="off" aria-label="파일 비밀번호"><p class="hint">이 파일을 여는 데만 쓰고 저장하지 않아요.</p><div class="foot"><button class="btn cta wood" data-x="open">열기</button></div>`, b => {
    const x = b.querySelector('#pw'), k = b.querySelector('[data-x="open"]'), go = () => { if (!x.value) { toast($t('비밀번호를 적어 주세요')); return; } k.disabled = true; k.textContent = $t('여는 중'); setTimeout(() => openBankFile(file, x.value), 30); };
    k.onclick = go; x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; x.focus();
  });
}
const lastBatch = () => { let b = null; S.txs.forEach(t => { if (t.batch && (!b || (t.createdAt || 0) > b.at)) b = { id: t.batch, at: t.createdAt || 0 }; }); return b && { ...b, n: S.txs.filter(t => t.batch === b.id).length }; };
PAGES.inbox = () => {
  const b = lastBatch(), q = (t, a) => `<details class="qa"><summary>${t}</summary><p>${a}</p></details>`;
  return $t`${subTop($t('은행 내역 가져오기'))}<div class="blk"><p>은행이나 카드사 앱에서 받은 거래내역 파일을 고르면, 빠뜨린 기록을 찾아 한꺼번에 적어요. 내 계좌끼리 옮긴 돈이나 취소된 결제는 지출에서 빼요. 이 휴대폰 안에서만 읽고 파일은 저장하지 않아요.</p>
      <button class="btn cta wood" style="margin-top:20px" data-act="bankFile">거래내역 파일 고르기</button><button class="btn line" style="width:100%;margin-top:10px" data-act="bankPaste">복사한 내용 붙여넣기</button><input type="file" id="bankfile" accept=".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain" hidden></div>
    ${b ? $t`<div class="blk"><div class="between"><span>${U.fmtDay(U.ymd(new Date(b.at)))}에 한꺼번에 넣은 ${b.n}건</span><button class="btn sm" data-act="unbatch" style="background:var(--tint)">되돌리기</button></div></div>` : ''}
    <div class="blk"><h2>파일 받는 방법</h2>
      ${q($t('카카오뱅크'), $t('계좌를 누르고 오른쪽 위 톱니바퀴 → 거래내역 → 거래내역 다운로드에서 받을 이메일을 적어 주세요. 이메일로 온 파일을 휴대폰에 저장한 뒤 여기서 고르면 돼요. 비밀번호는 생년월일 6자리예요.'))}
      ${q($t('다른 은행과 카드사'), $t('거래내역이나 이용내역 화면에서 ‘엑셀’, ‘내보내기’, ‘다운로드’를 찾아 주세요. 앱에 없으면 인터넷뱅킹에서 받을 수 있어요.'))}
      ${q($t('어떤 파일을 읽을 수 있나요?'), $t('엑셀(.xlsx, .xls)과 CSV 파일을 읽어요. 처음 보는 모양이면 어느 칸이 날짜이고 금액인지 물어봐요. PDF와 사진은 읽지 못해요.'))}
      ${q($t('파일을 읽지 못할 때'), $t('엑셀이나 구글 시트로 파일을 열고, 제목 줄부터 표를 복사한 뒤 ‘복사한 내용 붙여넣기’를 눌러 주세요.'))}</div>`;
};
Object.assign(ACTIONS, {
  bankFile: () => $('#bankfile').click(), bankPaste: () => pasteNow(),
  unbatch: () => { const b = lastBatch(); if (b) confirmSheet($t`${b.n}건을 되돌릴까요?`, $t('한꺼번에 넣은 기록만 지워요. 직접 적은 기록은 그대로 있어요.'), () => { S.txs.filter(t => t.batch === b.id).map(t => t.id).forEach(Store.removeTx); (S.settings.fixes || []).filter(f => f.batch === b.id).forEach(f => { const a = Store.account(f.id); if (a) Store.updateAccount(f.id, { opening: (a.opening || 0) - f.diff, ...(a.openingBasis != null ? { openingBasis: a.openingBasis - f.diff } : {}) }); }); S.settings.fixes = (S.settings.fixes || []).filter(f => f.batch !== b.id); Store.save(true); closeSheets(); render(); savedToast($t`${b.n}건을 되돌렸어요`); }, $t('되돌리기')); },
});
document.addEventListener('change', e => { const el = e.target; if (el.id === 'bankfile' && el.files && el.files[0]) { openBankFile(el.files[0]); el.value = ''; } });
/* 홈 화면의 앱 그림을 길게 눌러 바로 들어오기 */
function shortcut() {
  const h = location.hash; if (h !== '#new' && h !== '#paste') return; history.replaceState(history.state, '', location.pathname);
  if (!S || Sheets.length || !S.accounts.some(a => !a.archived)) return; if (h === '#new') txForm({ kind: 'expense' }); else { App.pages = []; go('inbox'); }
}
window.addEventListener('hashchange', shortcut);
