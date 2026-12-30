/* ===== 자산별 화면: 주식 종목, 부동산, 채권, 종류별로 모아 보기 ===== */
const hasLots = a => !!(a && a.stocks && a.stocks.length);
const FA = (a, n) => (hidden() ? '•••••' : U.fx(n, a.currency));
const qtyText = n => $t`${(+(+n).toFixed(6)).toLocaleString('ko-KR', { maximumFractionDigits: 6 })}주`;
const pctText = (d, base) => (hidden() || !base ? '' : ` (${d >= 0 ? '+' : ''}${(d / Math.abs(base) * 100).toFixed(1)}%)`);
const plus = (a, n) => (hidden() ? '•••••' : `${n >= 0 ? '+' : ''}${FA(a, n)}`);
const unitText = (a, n) => (hidden() ? '•••••' : a.currency === 'KRW' ? $t`${(+(+n).toFixed(2)).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원` : U.fx(n, a.currency));
// 계좌의 종목마다 지금 수량, 산 금액, 가격. st는 Store.balances()의 한 칸
const lotsOf = (a, st) => (a.stocks || []).map(x => ({ ...x, a, qty: 0, cost: 0, price: 0, val: 0, sold: 0, ...((st && st.h) || {})[x.id] }));
const stockName = (a, sid) => ((a && a.stocks || []).find(x => x.id === sid) || {}).name || $t('지운 종목');
const numField = (id, label, unit, v = '', hint = '', ph = '0') => `<div class="field"><label for="${id}">${label}</label><div class="sfx"><input id="${id}" class="num" inputmode="decimal" autocomplete="off" placeholder="${ph}" value="${v === '' || v == null ? '' : U.maskNumber(String(v), true)}"><span class="u">${unit}</span></div>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
const dateField = (id, v, label = $t('날짜')) => `<div class="field"><label for="${id}">${label}</label><input type="date" id="${id}" value="${v}"></div>`;
const footOf = (edit, word = $t('저장')) => `<div class="foot"><div class="row">${edit ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : ''}<button class="btn cta wood" data-x="save">${word}</button></div></div>`;
const baseTx = (a, d, t) => ({ currency: a.currency, rate: t && t.date === d ? t.rate : Store.rateAt(a.currency, d) || 1, accountId: a.id, toAccountId: null, categoryId: null, date: d });
// 큰 금액 위의 줄: 무엇의 금액인지와, 그 금액을 고치는 단추
const heroTop = (a, label, act) => `<div class="between htop"><span>${label}</span>${act ? `<button class="lnk" data-act="${act[0]}" data-id="${esc(a.id)}">${act[1]}</button>` : ''}</div>`;
const linkRow = xs => `<div class="links">${xs.filter(Boolean).map(([act, data, word]) => `<button class="lnk" data-act="${act}" ${data}>${word}</button>`).join('')}</div>`;

/* ============================================================ 주식·펀드: 종목 */
function lotRow(x, showAcct) {
  const d = x.val - x.cost;
  return `<button class="li" data-act="stock" data-id="${esc(x.a.id)}" data-sid="${esc(x.id)}"><span class="t">${esc(x.name)}<small>${hidden() ? '' : $t`${qtyText(x.qty)}, 평균 ${unitText(x.a, x.qty ? x.cost / x.qty : 0)}`}${showAcct ? `<br>${esc(x.a.name)}` : ''}</small></span><span class="a num">${showAcct ? won(x.val * Store.rate(x.a.currency)) : FA(x.a, x.val)}<small class="${d < 0 ? 'red' : ''}">${hidden() || !x.cost ? '' : `${d >= 0 ? '+' : ''}${(d / x.cost * 100).toFixed(1)}%`}</small></span></button>`;
}
function lotsPage(r, p) {
  const a = r.a, all = lotsOf(a, r), xs = all.filter(x => x.qty > 0).sort((x, y) => y.val - x.val), gone = all.filter(x => !(x.qty > 0)), cost = U.sum(xs.map(x => x.cost)), val = U.sum(xs.map(x => x.val)), cash = +(r.bal - val).toFixed(2), t = U.today(), y = S.txs.filter(k => k.accountId === a.id && k.date >= U.yearStart(t) && k.date <= t);
  const sold = U.sum(y.filter(k => k.kind === 'sell').map(k => k.amount)), div = U.sum(y.filter(k => k.kind === 'income' && k.sid).map(k => k.amount)), id = `data-id="${esc(a.id)}"`, list = Store.txsIn('0000', '9999').filter(k => k.accountId === a.id || k.toAccountId === a.id), max = p.max || 30;
  return $t`<div class="top wood"><div class="bar1"><div class="grow">${ib('back', 'left', $t('뒤로'))}<h1 class="plain ellip">${esc(a.name)}</h1></div>${ib('acctEdit', 'edit', $t('계좌 고치기'), id)}</div></div>
    <div class="blk"><div class="hero">${heroTop(a, `${a.bank ? esc(a.bank) + ' ' : ''}${$t('평가금액')}`, xs.length && !a.archived && ['price', $t('시세 갱신')])}<b class="big num ${r.krw < 0 ? 'red' : ''}">${FA(a, r.bal)}</b>${a.currency !== 'KRW' ? `<p class="say num">${r.noRate ? $t('환율을 적으면 원화로 보여드려요.') : $t`약 ${won(r.krw)}`}</p>` : ''}</div>
      ${facts([xs.length && [$t('종목을 산 금액'), FA(a, cost)], xs.length && [$t('산 금액보다'), plus(a, val - cost) + pctText(val - cost, cost), val < cost ? 'red' : ''], [$t('예수금¹'), FA(a, cash), cash < 0 ? 'red' : ''], sold && [$t('올해 판 이익'), plus(a, sold), sold < 0 ? 'red' : ''], div && [$t('올해 배당'), plus(a, div)]])}
      ${cash < -.004 ? $t`<div class="alert"><span class="grow">예수금이 모자라요. 이 계좌로 보낸 돈을 이체로 적거나 예수금을 맞춰 주세요.</span><button class="btn sm" data-act="cashFix" ${id}>맞추기</button></div>` : ''}
      ${a.archived ? $t`<div class="row acts"><button class="btn cta wood" data-act="unhide" ${id}>다시 꺼내기</button></div>` : $t`${wayButtons(a)}
      ${linkRow([...wayLinks(a), ['cashFix', id, $t('예수금 맞추기')], ['hold', id, $t('가진 종목 등록')]])}`}<p class="hint">¹ 종목을 사고 남아 있는 현금</p></div>
    <div class="blk"><h2>종목</h2>${xs.map(x => lotRow(x)).join('') || $t('<p class="dim">지금 가지고 있는 종목이 없어요.</p>')}${gone.length ? $t`<details class="more"><summary>다 판 종목 ${gone.length}개</summary>${gone.map(x => `<button class="li" data-act="stock" ${id} data-sid="${esc(x.id)}"><span class="t">${esc(x.name)}</span><span class="a num ${x.sold < 0 ? 'red' : 'dim'}">${plus(a, x.sold)}</span></button>`).join('')}</details>` : ''}</div>
    <div class="blk list">${list.length ? ledger(list, a, max) + (list.length > max ? $t('<button class="lnk" data-act="acctMore">더 보기</button>') : '') : $t('<p class="empty">아직 기록이 없어요.</p>')}</div>`;
}
PAGES.stock = p => {
  const r = assetRows().find(x => x.a.id === p.id), x = r && lotsOf(r.a, r).find(k => k.id === p.sid); if (!x) return subTop($t('종목')) + $t('<div class="blk"><p class="empty">지운 종목이에요.</p></div>');
  const a = r.a, d = x.val - x.cost, own = Store.txsIn('0000', '9999').filter(t => t.accountId === a.id && t.sid === x.id), div = U.sum(own.filter(t => t.kind === 'income').map(t => t.amount)), id = `data-id="${esc(a.id)}" data-sid="${esc(x.id)}"`;
  return $t`${subTop(x.name, ib('stockEdit', 'edit', $t('종목 고치기'), id))}<div class="blk"><div class="hero"><span>${esc(a.name)}</span><b class="big num">${FA(a, x.val)}</b></div>
      ${facts([[$t('수량'), hidden() ? '•••••' : qtyText(x.qty)], x.qty && [$t('평균 가격'), unitText(a, x.cost / x.qty)], x.qty && [$t('지금 가격'), unitText(a, x.price)], x.qty && [$t('산 금액'), FA(a, x.cost)], x.qty && [$t('산 금액보다'), plus(a, d) + pctText(d, x.cost), d < 0 ? 'red' : ''], x.sold && [$t('지금까지 판 이익'), plus(a, x.sold), x.sold < 0 ? 'red' : ''], div && [$t('지금까지 받은 배당'), plus(a, div)]])}
      <div class="row acts"><button class="btn cta wood" data-act="buy" ${id}>매수</button>${x.qty ? $t`<button class="btn line" data-act="lotSell" ${id}>매도</button>` : ''}</div>${x.qty ? linkRow([['price', id, $t('시세 갱신')], ['dividend', id, $t('배당 적기')], ['split', id, $t('주식 분할')]]) : ''}</div>
    <div class="blk list">${own.length ? ledger(own, a, 500) : $t('<p class="empty">아직 기록이 없어요.</p>')}</div>`;
};
// 종목으로 관리하기 시작
function startLots(id) {
  const a = Store.account(id), bal = Store.balances()[id].bal;
  openSheet($t('종목별로 관리하기'), $t`<p class="lead" style="margin:6px 0 0">종목마다 수량과 평균 가격을 적어 두면 매도 이익을 저절로 계산해요. 가격은 직접 적어 주세요. 앱이 시세를 가져오지는 않아요.</p>
    <p class="hint">지금 계좌에 적힌 ${FA(a, bal)}은 그대로예요. 종목을 등록하고 남은 금액은 예수금¹으로 봐요.<br>¹ 종목을 사고 남아 있는 현금</p>
    <div class="foot"><button class="btn cta wood" data-act="hold" data-id="${esc(id)}">이미 가진 종목 등록</button><button class="btn line" style="width:100%;margin-top:10px" data-act="buy" data-id="${esc(id)}">새로 산 종목 적기</button></div>`);
}
const stockPick = (a, sid, held) => { const xs = lotsOf(a, Store.balances()[a.id]).filter(x => !held || x.qty > 0 || x.id === sid).sort((x, y) => y.val - x.val); return { xs, html: `<select id="k_sid">${xs.map(x => `<option value="${esc(x.id)}" ${x.id === sid ? 'selected' : ''}>${esc(x.name)}${held && !hidden() ? ` (${qtyText(x.qty)})` : ''}</option>`).join('')}${held ? '' : $t('<option value="">새 종목</option>')}</select>` }; };
const sameName = (a, n) => (a.stocks || []).find(x => x.name === n);
const doneStock = (msg = $t('저장했어요')) => Store.flush().then(() => { closeSheets(); render(); toast(msg); }, () => { closeSheets(); render(); saveErrorSheet(); });
const shortSay = s => toast($t`${U.fmtDay(s.date)}에는 ${qtyText(s.qty)}만 가지고 있었어요`);

// 산 돈이 나온 곳, 판 돈이 들어간 곳: 예수금이거나 통화가 같은 통장. 통장을 고르면 이체도 함께 적는다
const moneyAt = (a, id, label, on = '') => { const xs = sameCur(a).filter(plain); return xs.length ? `<div class="field"><label for="${id}">${label}</label><select id="${id}"><option value="">${$t('이 계좌의 예수금')}</option>${toOptions(xs, on)}</select></div>` : `<input type="hidden" id="${id}" value="">`; };
const alsoMove = (a, d, from, to, amount) => { if (amount > 0) Store.addTx({ ...baseTx(a, d), kind: 'transfer', amount: +amount.toFixed(2), accountId: from, toAccountId: to, memo: '', createdAt: Date.now() - 1 }); };
const noStock = (a, k, title, opt) => recSheet({ a, k, title, date: ['k_date', ''], opt, foot: '', body: $t('<p class="empty">가지고 있는 종목이 없어요.<br>매수를 먼저 적거나, 계좌 화면에서 가진 종목을 등록해 주세요.</p>') }, () => {});
function buyForm(accountId, sid, t, opt = {}) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) return; const pick = stockPick(a, t ? t.sid : sid), r = Store.balances()[a.id], cash = r.bal - Store.worth(r), last = t ? null : S.txs.slice().reverse().find(x => x.kind === 'transfer' && x.toAccountId === a.id);
  recSheet({ a, t, k: 'buy', title: $t('매수'), date: ['k_date', $t('산 날짜')], opt, tail: $t('<div class="note num" id="k_sum" style="margin-top:20px"></div>'), foot: footOf(t), body: $t`<div class="field" style="margin-top:8px"><label for="k_sid">종목</label>${pick.html}</div><div class="field" id="k_newbox"><label for="k_new">종목 이름</label><input id="k_new" autocomplete="off" maxlength="40" placeholder="종목 이름"></div>
    ${numField('k_qty', $t('수량'), $t('주', '주식'), t && t.qty)}${numField('k_price', $t('1주 가격'), unitOf(a.currency), t && t.price)}${numField('k_fee', $t('수수료'), unitOf(a.currency), t && t.fee ? t.fee : '', $t('없으면 비워 두세요. 산 금액에 더해요.'))}${t ? '' : moneyAt(a, 'k_from', $t('돈을 낸 곳'), cash < .005 && last ? last.accountId : '')}` }, box => {
    const q = s => box.querySelector(s), v = s => U.unmask(q(s).value), sel = q('#k_sid'); if (!t && !sid && pick.xs.length) sel.value = pick.xs[0].id;
    const paint = () => { q('#k_newbox').hidden = !!sel.value; const sum = v('#k_qty') * v('#k_price') + v('#k_fee'), bank = from() && Store.account(from()); q('#k_sum').innerHTML = sum ? $t`모두 <b>${FA(a, sum)}</b>${t ? '' : bank ? $t`<br>${esc(bank.name)}에서 나간 돈도 함께 적어요.` : $t`<br>사고 나면 예수금 ${FA(a, cash - sum)}`}${!t && !bank && cash - sum < -.004 ? $t('<br>예수금이 모자라요. 돈을 낸 통장을 고르거나 입금을 먼저 적어 주세요.') : ''}` : $t('수량과 가격을 적으면 합계를 보여드려요.'); }, from = () => (q('#k_from') ? q('#k_from').value : '');
    sel.onchange = paint; if (q('#k_from')) q('#k_from').onchange = paint; ['#k_qty', '#k_price', '#k_fee'].forEach(s => bindAmount(q(s), { on: paint }));
    q('[data-x="save"]').onclick = () => {
      const qty = v('#k_qty'), price = v('#k_price'), fee = v('#k_fee'), d = q('#k_date').value || U.today(), name = q('#k_new').value.trim(); if (!sel.value && !name) { toast($t('종목 이름을 적어 주세요')); q('#k_new').focus(); return; } if (!(qty > 0)) { toast($t('수량을 적어 주세요')); q('#k_qty').focus(); return; } if (!(price > 0)) { toast($t('1주 가격을 적어 주세요')); q('#k_price').focus(); return; }
      const old = sel.value || (sameName(a, name) || {}).id, p0 = { ...baseTx(a, d, t), kind: 'buy', qty, price, fee, amount: +(qty * price + fee).toFixed(2), memo: t ? t.memo : '' };
      if (t) { const s = [t.sid, old].filter(Boolean).map(k => Store.shortOf(a.id, k, { skip: t.id, add: k === old ? { ...p0, sid: k, createdAt: t.createdAt } : null })).find(Boolean); if (s) { shortSay(s); return; } }
      const k = old || Store.addStock(a.id, name); if (t) Store.updateTx(t.id, { ...p0, sid: k }); else { if (from()) alsoMove(a, d, from(), a.id, p0.amount); Store.addTx({ ...p0, sid: k }); } doneStock();
    };
    if (t) q('[data-x="del"]').onclick = () => { const s = Store.shortOf(a.id, t.sid, { skip: t.id }); if (s) { toast($t('이 매수를 지우면 판 수량이 가진 수량보다 많아져요. 매도 기록을 먼저 지워 주세요')); return; } deleteTx(t); };
    paint();
  });
}
function lotSellForm(accountId, sid, t, opt = {}) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) return; const pick = stockPick(a, t ? t.sid : sid, true); if (!pick.xs.length) { noStock(a, 'lotSell', $t('매도'), opt); return; }
  recSheet({ a, t, k: 'lotSell', title: $t('매도'), date: ['k_date', $t('판 날짜')], opt, tail: $t('<div class="note num" id="k_sum" style="margin-top:20px"></div>'), foot: footOf(t), body: $t`<div class="field" style="margin-top:8px"><label for="k_sid">종목</label>${pick.html}</div>${numField('k_qty', $t('수량'), $t('주', '주식'), t && t.qty)}<div class="chips" style="margin-top:8px"><button class="chip" data-x="all">전부</button><button class="chip" data-x="half">절반</button></div>
    ${numField('k_price', $t('1주 가격'), unitOf(a.currency), t && t.price)}${numField('k_fee', $t('수수료와 세금'), unitOf(a.currency), t && t.fee ? t.fee : '', $t('증권사가 뗀 금액이에요. 없으면 비워 두세요.'))}${t ? '' : moneyAt(a, 'k_to', $t('받은 곳'))}` }, box => {
    const q = s => box.querySelector(s), v = s => U.unmask(q(s).value), sel = q('#k_sid'), date = q('#k_date'); if (!t && !sid) sel.value = pick.xs[0].id;
    // 그날 가지고 있던 수량과 산 금액 (고치는 중이면 이 기록은 빼고)
    const at = () => { const st = Store.balancesAt(date.value || U.today())[a.id], x = lotsOf(a, st).find(k => k.id === sel.value) || { qty: 0, cost: 0 }; return t && t.sid === sel.value && t.date <= (date.value || U.today()) ? { qty: +(x.qty + t.qty).toFixed(9), cost: x.cost + (t.qty * t.price - (t.fee || 0) - t.amount) } : x; };
    const paint = () => { const x = at(), n = v('#k_qty'), p = v('#k_price'); if (!n || !p) { q('#k_sum').textContent = $t`${qtyText(x.qty)} 가지고 있어요. 평균 가격 ${unitText(a, x.qty ? x.cost / x.qty : 0)}`; return; } const got = n * p - v('#k_fee'), g = got - (x.qty ? x.cost * Math.min(1, n / x.qty) : 0); q('#k_sum').innerHTML = $t`${g >= 0 ? $t('이익') : $t('손실')} <b class="${g < 0 ? 'red' : ''}">${plus(a, g)}</b><br>${bank() ? $t`받는 돈 ${FA(a, got)}은 ${esc(acctName(bank()))}에 넣어요.` : $t`받는 돈 ${FA(a, got)}은 예수금에 들어가요.`}`; }, bank = () => (q('#k_to') ? q('#k_to').value : '');
    sel.onchange = paint; date.onchange = paint; if (q('#k_to')) q('#k_to').onchange = paint; ['#k_qty', '#k_price', '#k_fee'].forEach(s => bindAmount(q(s), { on: paint }));
    [['all', 1], ['half', 2]].forEach(([k, n]) => { q(`[data-x="${k}"]`).onclick = () => { const x = at(); q('#k_qty').value = U.maskNumber(String(n === 1 ? x.qty : a.currency === 'KRW' && x.qty % 1 === 0 ? Math.floor(x.qty / 2) : +(x.qty / 2).toFixed(6)), true); paint(); }; });
    q('[data-x="save"]').onclick = () => {
      const qty = v('#k_qty'), price = v('#k_price'), fee = v('#k_fee'), d = date.value || U.today(); if (!(qty > 0)) { toast($t('수량을 적어 주세요')); q('#k_qty').focus(); return; } if (!(price > 0)) { toast($t('1주 가격을 적어 주세요')); q('#k_price').focus(); return; }
      const p = { ...baseTx(a, d, t), kind: 'sell', sid: sel.value, qty, price, fee, amount: 0, memo: t ? t.memo : '' }, s = Store.shortOf(a.id, sel.value, { skip: t && t.id, add: { ...p, ...(t ? { createdAt: t.createdAt } : {}) } }); if (s) { shortSay(s); return; }
      if (t) Store.updateTx(t.id, p); else { Store.addTx(p); if (bank()) Store.addTx({ ...baseTx(a, d), kind: 'transfer', amount: +(qty * price - fee).toFixed(2), toAccountId: bank(), memo: '', createdAt: Date.now() + 1 }); } doneStock();
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint();
  });
}
// 이미 가진 종목 등록: 계좌 금액은 그대로 두고, 그중 얼마가 어떤 종목인지 나눈다
function holdForm(accountId, t) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) return;
  openSheet($t('가진 종목 등록'), $t`<p class="dim" style="margin:2px 0 4px">증권사 앱의 잔고 화면을 보고 적어 주세요.</p>${t ? facts([[$t('종목'), esc(stockName(a, t.sid))]]) : $t('<div class="field"><label for="k_new">종목 이름</label><input id="k_new" autocomplete="off" maxlength="40" placeholder="종목 이름"></div>')}
    ${numField('k_qty', $t('수량'), $t('주', '주식'), t && t.qty)}${numField('k_price', $t('평균 가격¹'), unitOf(a.currency), t && t.price)}${numField('k_now', $t('지금 가격'), unitOf(a.currency), t && t.now)}<p class="hint">¹ 지금까지 산 가격의 평균. 증권사 앱에는 매입단가나 평균단가로 나와요.</p>${footOf(t, t ? $t('저장') : $t('등록'))}`, box => {
    const q = s => box.querySelector(s), v = s => U.unmask(q(s).value); ['#k_qty', '#k_price', '#k_now'].forEach(s => bindAmount(q(s)));
    q('[data-x="save"]').onclick = () => {
      const name = t ? '' : q('#k_new').value.trim(), qty = v('#k_qty'), price = v('#k_price'), now = v('#k_now') || price; if (!t && !name) { toast($t('종목 이름을 적어 주세요')); q('#k_new').focus(); return; } if (!(qty > 0)) { toast($t('수량을 적어 주세요')); q('#k_qty').focus(); return; } if (!(price > 0)) { toast($t('평균 가격을 적어 주세요')); q('#k_price').focus(); return; }
      if (!t && sameName(a, name)) { toast($t('이미 있는 종목이에요. 더 산 것은 매수로 적어 주세요')); return; }
      const r0 = Store.balances()[a.id], cash0 = r0.bal - Store.worth(r0);         // 등록하기 전의 예수금. 0이면 새 종목은 모두 '원래 있던 돈'이다
      const d = t ? t.date : U.today(), p = { ...baseTx(a, d, t), kind: 'hold', qty, price, now, amount: +(qty * now).toFixed(2), memo: '' }; if (t) { const s = Store.shortOf(a.id, t.sid, { skip: t.id, add: { ...p, sid: t.sid, createdAt: t.createdAt } }); if (s) { shortSay(s); return; } Store.updateTx(t.id, { ...p, sid: t.sid }); } else Store.addTx({ ...p, sid: Store.addStock(a.id, name) });
      Store.flush().then(() => { closeSheets(); if (!App.pages.some(x => x.name === 'acct' && x.id === a.id)) go('acct', { id: a.id }); else render(); afterHold(a, cash0); }, () => { closeSheets(); render(); saveErrorSheet(); });
    };
    if (t) q('[data-x="del"]').onclick = () => { const s = Store.shortOf(a.id, t.sid, { skip: t.id }); if (s) { toast($t('이 종목을 판 기록이 있어서 지울 수 없어요. 매도 기록을 먼저 지워 주세요')); return; } deleteTx(t); };
  });
}
// 종목 합계가 계좌에 적힌 금액보다 크면, 적힌 금액이 옛날 것이다
function afterHold(a, cash0) {
  const r = Store.balances()[a.id], w = Store.worth(r), over = w - r.bal; if (over < .005) { toast($t('등록했어요')); return; }
  openSheet($t('계좌 금액을 맞출까요?'), $t`<p class="lead" style="margin:6px 0 20px">종목을 더하면 ${FA(a, w)}인데, 계좌에는 ${FA(a, r.bal)}이 적혀 있어요. 계좌 금액을 종목 합계로 맞추고 예수금은 0원으로 둘까요? 종목을 더 등록할 거라면 나중에 맞춰도 돼요.</p><div class="row"><button class="btn line" data-x="n">나중에</button><button class="btn cta wood" data-x="y">맞추기</button></div>`, box => { box.querySelector('[data-x="n"]').onclick = closeSheet; box.querySelector('[data-x="y"]').onclick = () => { Store.addTx({ ...baseTx(a, U.today()), kind: 'valuation', amount: w, memo: '', base: cash0 < .005 }); doneStock($t('맞췄어요')); }; });
}
function priceForm(accountId, t, only) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) return; const xs = lotsOf(a, Store.balances()[a.id]).filter(x => (t ? x.id in (t.prices || {}) : x.qty > 0 && (!only || x.id === only))).sort((x, y) => y.val - x.val); if (!xs.length) { toast($t('가지고 있는 종목이 없어요')); return; }
  openSheet($t('시세 갱신'), $t`<p class="dim" style="margin:2px 0 4px">1주 가격을 적어 주세요. 비워 두면 그대로 둬요.</p>${xs.map((x, i) => numField(`k_p${i}`, `${esc(x.name)}${hidden() ? '' : ` (${qtyText(x.qty)})`}`, unitOf(a.currency), t ? t.prices[x.id] : '', '', U.maskNumber(String(+(+x.price).toFixed(4)), true))).join('')}${dateField('k_date', t ? t.date : U.today())}${footOf(t)}`, box => {
    const q = s => box.querySelector(s); xs.forEach((x, i) => bindAmount(q(`#k_p${i}`)));
    q('[data-x="save"]').onclick = () => { const prices = {}; xs.forEach((x, i) => { const v = U.unmask(q(`#k_p${i}`).value); if (v > 0) prices[x.id] = v; }); if (!Object.keys(prices).length) { toast($t('가격을 하나 이상 적어 주세요')); return; } const d = q('#k_date').value || U.today(), p = { ...baseTx(a, d, t), kind: 'price', prices, amount: 0, memo: '' }; if (t) Store.updateTx(t.id, p); else Store.addTx(p); doneStock(); };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t); else q('#k_p0').focus({ preventScroll: true });
  });
}
function dividendForm(accountId, sid, opt = {}) {
  const a = Store.account(accountId), pick = stockPick(a, sid, true); if (!pick.xs.length) { noStock(a, 'dividend', $t('배당 적기'), opt); return; }
  recSheet({ a, k: 'dividend', title: $t('배당 적기'), date: ['k_date', $t('받은 날짜')], opt, foot: footOf(false), body: $t`<div class="field" style="margin-top:8px"><label for="k_sid">종목</label>${pick.html}</div>${numField('k_amt', $t('세금을 빼고 받은 배당'), unitOf(a.currency), '', $t('수입의 이자·배당으로 적고, 이 계좌의 예수금에 더해요.'))}` }, box => {
    const q = s => box.querySelector(s); if (!sid) q('#k_sid').value = pick.xs[0].id; bindAmount(q('#k_amt'));
    q('[data-x="save"]').onclick = () => { const v = U.unmask(q('#k_amt').value), k = q('#k_sid').value; if (!(v > 0)) { toast($t('금액을 적어 주세요')); q('#k_amt').focus(); return; } Store.addTx({ ...baseTx(a, q('#k_date').value || U.today()), kind: 'income', amount: v, sid: k, categoryId: Store.category('i_interest') ? 'i_interest' : 'i_etc', memo: $t`${stockName(a, k)} 배당` }); doneStock(); };
    q('#k_amt').focus({ preventScroll: true });
  });
}
function cashForm(accountId) {
  const a = Store.account(accountId), r = Store.balances()[a.id], w = Store.worth(r), cash = +(r.bal - w).toFixed(2);
  openSheet($t('예수금 맞추기'), $t`<p class="dim" style="margin:2px 0 4px">증권사 앱에 보이는 예수금을 적어 주세요. 달라진 금액은 수입이나 지출로 치지 않아요.</p>${facts([[$t('지금 적혀 있는 예수금'), FA(a, cash)]])}${numField('k_amt', $t('실제 예수금'), unitOf(a.currency))}${footOf(false)}`, box => {
    const el = box.querySelector('#k_amt'); bindAmount(el); el.focus({ preventScroll: true });
    box.querySelector('[data-x="save"]').onclick = () => { if (!el.value.trim()) { toast($t('금액을 적어 주세요')); return; } Store.addTx({ ...baseTx(a, U.today()), kind: 'adjust', amount: +(w + U.unmask(el.value)).toFixed(2), memo: $t('예수금 맞추기') }); doneStock(); };
  });
}
function splitForm(accountId, sid, t) {
  const a = Store.account(t ? t.accountId : accountId), k = t ? t.sid : sid;
  openSheet($t('주식 분할'), $t`<p class="dim" style="margin:2px 0 4px">${esc(stockName(a, k))} 1주가 몇 주로 나뉘었나요? 5주를 1주로 합쳤다면 0.2라고 적어 주세요. 산 금액은 그대로예요.</p>${numField('k_r', $t('1주가'), $t('주', '주식'), t && t.ratio, '', '10')}${dateField('k_date', t ? t.date : U.today(), $t('나뉜 날짜'))}${footOf(t)}`, box => {
    const q = s => box.querySelector(s); bindAmount(q('#k_r'));
    q('[data-x="save"]').onclick = () => { const ratio = U.unmask(q('#k_r').value); if (!(ratio > 0) || ratio === 1) { toast($t('몇 주로 나뉘었는지 적어 주세요')); return; } const p = { ...baseTx(a, q('#k_date').value || U.today(), t), kind: 'split', sid: k, ratio, amount: 0, memo: '' }, s = Store.shortOf(a.id, k, { skip: t && t.id, add: { ...p, ...(t ? { createdAt: t.createdAt } : {}) } }); if (s) { shortSay(s); return; } if (t) Store.updateTx(t.id, p); else Store.addTx(p); doneStock(); };
    if (t) q('[data-x="del"]').onclick = () => { const s = Store.shortOf(a.id, k, { skip: t.id }); if (s) { toast($t('분할한 뒤에 판 기록이 있어서 지울 수 없어요')); return; } deleteTx(t); };
  });
}
function stockEditForm(accountId, sid) {
  const a = Store.account(accountId), n = S.txs.filter(t => t.accountId === a.id && t.sid === sid).length;
  openSheet($t('종목 고치기'), $t`<div class="field" style="margin-top:8px"><label for="k_new">이름</label><input id="k_new" autocomplete="off" maxlength="40" value="${esc(stockName(a, sid))}"></div>${footOf(true)}`, box => {
    box.querySelector('[data-x="save"]').onclick = () => { const v = box.querySelector('#k_new').value.trim(); if (!v) { toast($t('이름을 적어 주세요')); return; } const same = sameName(a, v); if (same && same.id !== sid) { toast($t('같은 이름의 종목이 있어요')); return; } Store.updateAccount(a.id, { stocks: a.stocks.map(x => (x.id === sid ? { ...x, name: v } : x)) }); doneStock($t('고쳤어요')); };
    box.querySelector('[data-x="del"]').onclick = () => confirmSheet($t('종목을 지울까요?'), n ? $t`이 종목의 매수, 매도, 배당 기록 ${U.comma(n)}건이 함께 사라지고 되돌릴 수 없어요. 계좌 금액도 달라져요.` : $t('이 종목에는 기록이 없어요.'), () => {
      S.txs.filter(t => t.accountId === a.id && t.sid === sid).map(t => t.id).forEach(id => Store.removeTx(id)); Store.updateAccount(a.id, { stocks: a.stocks.filter(x => x.id !== sid) }); App.pages = App.pages.filter(x => !(x.name === 'stock' && x.sid === sid)); doneStock($t('지웠어요'));
    });
  });
}

/* ============================================================ 부동산 */
const estOf = a => a.est || { kind: 'own', end: null, loans: [] };
const isEst = a => a.type === 'estate';
const loansOf = a => estOf(a).loans.map(id => Store.account(id)).filter(x => x && x.type === 'debt');
const owedOf = a => { const b = Store.balances(); return -U.sum(loansOf(a).map(x => Math.min(0, b[x.id].bal) * Store.rate(x.currency))); };
function estPage(r, p) {
  const a = r.a, e = estOf(a), dep = e.kind === 'deposit', loans = loansOf(a), owed = owedOf(a), id = `data-id="${esc(a.id)}"`, t = U.today(), y0 = U.yearStart(t), f = Store.assetFlow(a.id, y0, t), left = e.end ? U.daysBetween(t, e.end) : 0, moved = Math.abs(r.gain) >= .005 && r.basis && r.bal;
  const own = Store.txsIn('0000', '9999').filter(k => k.accountId === a.id || k.toAccountId === a.id), cats = Object.entries(f.byCat).sort((x, y) => y[1] - x[1]);
  return $t`<div class="top wood"><div class="bar1"><div class="grow">${ib('back', 'left', $t('뒤로'))}<h1 class="plain ellip">${esc(a.name)}</h1></div>${ib('acctEdit', 'edit', $t('계좌 고치기'), id)}</div></div>
    <div class="blk"><div class="hero"><span>${loans.length ? $t('대출을 뺀 내 몫') : dep ? $t('보증금') : $t('시세')}</span><b class="big num ${r.krw - owed < 0 ? 'red' : ''}">${won(r.krw - owed)}</b></div>
      ${facts([loans.length && [dep ? $t('보증금') : $t('시세'), FA(a, r.bal)], ...loans.map(x => [esc(x.name), `-${won(-Math.min(0, Store.balances()[x.id].bal) * Store.rate(x.currency))}`, 'red']), !dep && moved && [$t('산 가격'), FA(a, r.basis)], !dep && moved && [$t('산 가격보다'), plus(a, r.gain) + pctText(r.gain, r.basis), r.gain < 0 ? 'red' : ''], e.end && [$t('계약 끝나는 날'), `${U.fmtDay(e.end)}, ${left > 0 ? $t`${U.comma(left)}일 남음` : left === 0 ? $t('오늘') : $t`${U.comma(-left)}일 지남`}`, left < 0 ? 'red' : ''], r.sold && [$t`팔아서 ${r.sold > 0 || hidden() ? $t('얻은 이익') : $t('본 손실')}`, FA(a, Math.abs(r.sold))], r.bal && !dep && [$t('시세를 적은 날'), U.relDays(r.last)]])}
      <div class="row acts">${a.archived ? $t`<button class="btn cta wood" data-act="unhide" ${id}>다시 꺼내기</button>` : `<button class="btn cta wood" data-act="value" ${id}>${dep ? $t('보증금 고치기') : $t('시세 갱신')}</button><button class="btn line" data-act="way" data-v="sell" ${id}>${dep ? $t('반환') : $t('매도')}</button>`}</div>${a.archived ? '' : linkRow([['way', `${id} data-v="in"`, dep ? $t('보증금 더 냄') : $t('매수 대금 적기')], ['est', id, $t('대출과 계약 정하기')]])}</div>
    <div class="blk"><h2>올해 이 집에 오간 돈</h2>${f.list.length ? facts([...cats.map(([c, v]) => [esc(catName(Store.category(c))), `-${won(v)}`]), f.in && [$t('받은 돈'), `+${won(f.in)}`, 'inc'], [$t('합계'), `<b>${signed(f.in - f.out)}</b>`, f.in < f.out ? 'red' : '']]) : $t`<p class="dim">대출 이자, 재산세, 수리비, 관리비${dep ? '' : $t(', 받은 월세')}를 여기에서 적으면 한 해에 얼마가 드는지 모아 보여드려요.</p>`}
      ${a.archived ? '' : $t`<div class="row acts"><button class="btn line" data-act="assetTx" data-v="expense" ${id}>쓴 돈 적기</button>${dep ? '' : $t`<button class="btn line" data-act="assetTx" data-v="income" ${id}>받은 돈 적기</button>`}</div><p class="hint">달마다 나가는 돈은 고정 지출·수입에서 관련 자산을 골라 두면 저절로 모여요.</p>`}</div>
    ${f.list.length ? $t`<div class="blk list"><h2 style="padding-bottom:16px">올해 기록</h2>${dayGroups(f.list.slice().sort((x, y) => (x.date < y.date ? 1 : -1)), 60, { full: true, where: true })}</div>` : ''}${own.length ? `<div class="blk list">${ledger(own, a, p.max || 30)}</div>` : ''}`;
}
function estForm(id) {
  const a = Store.account(id), e = estOf(a), debts = S.accounts.filter(x => x.type === 'debt' && (!x.archived || e.loans.includes(x.id))); let kind = e.kind, loans = new Set(e.loans);
  openSheet($t('대출과 계약'), $t`<div class="field" style="margin-top:8px"><div class="lab">어떤 부동산인가요?</div><div class="seg" role="group" id="h_kind"><button data-k="own">내 집·땅</button><button data-k="deposit">전월세 보증금</button></div></div>
    <div class="field"><div class="lab">이 집 때문에 받은 대출</div>${debts.length ? $t`<div class="chips" id="h_loans">${debts.map(x => `<button class="chip" data-l="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div><p class="hint">고르면 시세에서 남은 대출을 뺀 금액을 보여드려요. 총자산은 바뀌지 않아요.</p>` : $t('<p class="hint" style="margin-top:0">계좌 종류 ‘카드 대금·빚’으로 대출을 먼저 등록하면 여기에서 고를 수 있어요. 세입자에게 돌려줄 보증금도 같은 방법으로 넣을 수 있어요.</p>')}</div>
    <div class="field"><label for="h_end">계약 끝나는 날</label><input type="date" id="h_end" data-clear value="${e.end || ''}"><p class="hint">전월세 계약이 끝나기 90일 전부터 자산 화면에서 알려드려요. 없으면 비워 두세요.</p></div>${footOf(false)}`, box => {
    const paint = () => { U.$$('[data-k]', box).forEach(b => { const on = b.dataset.k === kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); U.$$('[data-l]', box).forEach(b => { const on = loans.has(b.dataset.l); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); };
    U.$$('[data-k]', box).forEach(b => { b.onclick = () => { kind = b.dataset.k; paint(); }; }); U.$$('[data-l]', box).forEach(b => { b.onclick = () => { const k = b.dataset.l; if (loans.has(k)) loans.delete(k); else loans.add(k); paint(); }; });
    box.querySelector('[data-x="save"]').onclick = () => { Store.updateAccount(id, { est: { kind, end: box.querySelector('#h_end').value || null, loans: [...loans] } }); doneStock(); }; paint();
  });
}
// 기록을 적을 때 어느 집에 든 돈인지 고르는 칸. 부동산이 있을 때만 보인다
const assetField = (id, on) => { const xs = S.accounts.filter(a => isEst(a) && (!a.archived || a.id === on)); return xs.length ? $t`<div class="field" id="${id}_box"><label for="${id}">관련 자산</label><select id="${id}"><option value="">없음</option>${xs.map(a => `<option value="${esc(a.id)}" ${a.id === on ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''; };

/* ============================================================ 채권 */
// 다 팔아서 남은 금액이 없는 채권은 이자도 만기도 알리지 않는다
const bondDue = a => (a.bond && !a.archived && Store.balances()[a.id].bal > 0 ? Bond.due(a) : null);
const digitsOf = a => (CURRENCIES[a.currency] || {}).digits || 0;
function bondPage(r, p) {
  const a = r.a, b = a.bond, id = `data-id="${esc(a.id)}"`, t = U.today(), c = b.every ? Bond.coupon(b, digitsOf(a)) : null, nx = Bond.next(b), due = bondDue(a), left = U.daysBetween(t, b.end), y = U.sum(S.txs.filter(k => k.asset === a.id && k.kind === 'income' && k.date >= U.yearStart(t) && k.date <= t).map(k => k.krw || 0)), own = Store.txsIn('0000', '9999').filter(k => k.accountId === a.id || k.toAccountId === a.id || k.asset === a.id), n = Bond.dates(b, b.paid, b.end).length;
  return $t`<div class="top wood"><div class="bar1"><div class="grow">${ib('back', 'left', $t('뒤로'))}<h1 class="plain ellip">${esc(a.name)}</h1></div>${ib('acctEdit', 'edit', $t('계좌 고치기'), id)}</div></div>
    <div class="blk"><div class="hero">${heroTop(a, `${a.bank ? esc(a.bank) + ' ' : ''}${$t('평가금액')}`, !a.archived && ['value', $t('평가금액 갱신')])}<b class="big num">${FA(a, r.bal)}</b>${a.currency !== 'KRW' ? $t`<p class="say num">약 ${won(r.krw)}</p>` : ''}</div>
      ${facts([[$t('산 금액'), FA(a, r.basis)], Math.abs(r.gain) >= .005 && [$t('산 금액보다'), plus(a, r.gain) + pctText(r.gain, r.basis), r.gain < 0 ? 'red' : ''], [$t('만기일'), `${U.fmtDay(b.end)}${left > 0 ? $t`, ${U.comma(left)}일 남음` : ''}`], [$t('만기에 돌려받을 돈'), FA(a, b.face)], c && nx && [$t('다음 이자 받는 날'), U.fmtDay(nx)], c && [$t('한 번에 받는 이자'), `${FA(a, c.net)}${c.tax ? $t(' (세금 뺌)') : ''}`], c && n > 0 && [$t('만기까지 남은 이자'), FA(a, c.net * n)], y && [$t('올해 받은 이자'), `+${won(y)}`]])}
      ${a.archived ? $t`<div class="row acts"><button class="btn cta wood" data-act="unhide" ${id}>다시 꺼내기</button></div>` : wayButtons(a, due ? `<button class="btn cta wood" data-act="bondDue" ${id}>${due.over ? $t('만기 처리') : $t('이자 받음')}</button>` : '')}${a.archived ? '' : linkRow([...wayLinks(a, due), ['bond', id, $t('이자·만기 고치기')]])}</div>
    <div class="blk list">${own.length ? ledger(own, a, p.max || 60) : $t('<p class="empty">아직 기록이 없어요.</p>')}</div>`;
}
function bondForm(id) {
  const a = Store.account(id), b = a.bond, bal = Store.balances()[id].bal, to = sameCur(a), custom = b && ![15.4, 0].includes(b.tax); let auto = b ? b.auto : false;
  openSheet($t('이자와 만기'), $t`${numField('n_face', $t('만기에 돌려받을 돈¹'), unitOf(a.currency), b ? b.face : bal > 0 ? +bal.toFixed(2) : '')}${numField('n_rate', $t('연 이율²'), '%', b ? b.rate : '', '', '3.0')}
    <div class="field"><label for="n_every">이자 받는 주기</label><select id="n_every">${[[1, $t('매달')], [3, $t('3개월마다')], [6, $t('6개월마다')], [12, $t('1년마다')], [0, $t('이자 없음 (싸게 사서 만기에 다 받음)')]].map(([k, n]) => `<option value="${k}" ${(b ? b.every : 3) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>${dateField('n_end', b ? b.end : U.addMonths(U.today(), 36), $t('만기일'))}
    <div class="field"><label for="n_tax">이자에서 떼는 세금</label><select id="n_tax"><option value="15.4">일반 15.4%</option><option value="0" ${b && b.tax === 0 ? 'selected' : ''}>비과세 0%</option><option value="x" ${custom ? 'selected' : ''}>직접 적기</option></select></div><div id="n_taxbox">${numField('n_taxv', $t('세율'), '%', custom ? b.tax : '', '', '9.5')}</div>
    <div class="field"><label for="n_to">이자를 받을 통장</label><select id="n_to">${toOptions(to, b ? b.to : (to[0] || {}).id, $t('그때 고르기'))}</select></div>
    <div class="set"><span class="t">받는 날에 저절로 기록<small>끄면 그날 금액을 확인하고 기록해요</small></span><button class="toggle" id="n_auto" role="switch" aria-label="받는 날에 저절로 기록"></button></div>
    <p class="hint">¹ 채권에 적힌 금액(액면). 산 금액과 다를 수 있어요.<br>² 채권에 적힌 이율(표면금리)<br>일부를 팔았다면 만기에 돌려받을 돈도 줄여 주세요.</p><div class="note num" id="n_sum" style="margin-top:18px"></div>
    <div class="foot"><div class="row">${b ? $t('<button class="btn red" data-x="del" style="flex:.6 1 0">지우기</button>') : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), v = s => U.unmask(q(s).value);
    const read = () => ({ face: v('#n_face'), rate: v('#n_rate'), every: +q('#n_every').value, end: q('#n_end').value, tax: q('#n_tax').value === 'x' ? v('#n_taxv') : +q('#n_tax').value, to: q('#n_to').value || null, auto: auto && !!q('#n_to').value, paid: b ? b.paid : U.addDays(U.today(), -1) });
    const paint = () => { q('#n_taxbox').hidden = q('#n_tax').value !== 'x'; q('#n_auto').classList.toggle('on', auto); q('#n_auto').setAttribute('aria-checked', auto); const x = Bond.clean(read()), nx = x && x.every && x.rate ? Bond.next(x) : null, c = nx && Bond.coupon(x, digitsOf(a)); q('#n_sum').innerHTML = !x ? $t('만기에 돌려받을 돈과 만기일을 적어 주세요.') : $t`${c ? $t`다음 이자 ${U.fmtDay(nx)}, 세금 빼고 <b>${FA(a, c.net)}</b><br>` : ''}만기 ${U.fmtDay(x.end)}에 <b>${FA(a, x.face)}</b>`; };
    ['#n_face', '#n_rate', '#n_taxv'].forEach(s => bindAmount(q(s), { on: paint })); ['#n_every', '#n_end', '#n_tax', '#n_to'].forEach(s => { q(s).onchange = paint; });
    q('#n_auto').onclick = () => { if (!auto && !q('#n_to').value) { toast($t('이자를 받을 통장을 먼저 골라 주세요')); return; } auto = !auto; paint(); };
    q('[data-x="save"]').onclick = () => { const x = Bond.clean(read()); if (!x) { toast($t('금액과 날짜를 확인해 주세요')); return; } if (x.every && !(x.rate > 0)) { toast($t('연 이율을 적어 주세요')); q('#n_rate').focus(); return; } Store.updateAccount(id, { bond: x }); closeSheet(); runDue(); render(); savedToast($t('저장했어요')); };
    if (b) q('[data-x="del"]').onclick = () => { Store.updateAccount(id, { bond: null }); closeSheet(); render(); savedToast($t('이자와 만기 정보를 지웠어요')); };
    paint();
  });
}
// 이자는 받은 통장의 수입으로, 만기에 돌려받은 돈은 이체로 적는다. 산 금액과의 차이는 투자수익이다
function settleBond(a, { coupons, to, back, date }) {
  const cur = a.currency, base = d => ({ currency: cur, rate: Store.rateAt(cur, d) || 1, date: d, categoryId: null, toAccountId: null }), last = coupons.length ? coupons[coupons.length - 1][0] : a.bond.paid;
  coupons.forEach(([d, net]) => { if (net > 0) Store.addTx({ ...base(d), kind: 'income', amount: net, accountId: to, asset: a.id, categoryId: Store.category('i_interest') ? 'i_interest' : 'i_etc', memo: $t`${a.name} 이자` }); });
  if (back == null) { Store.updateAccount(a.id, { bond: { ...a.bond, paid: last } }); return; }
  const st = Store.balancesAt(date)[a.id], win = +(back - st.basis - (st.sold || 0)).toFixed(2); if (Math.abs(back - st.bal) > .004) Store.addTx({ ...base(date), kind: 'valuation', amount: back, accountId: a.id, memo: '' });
  if (Math.abs(win) > .004) Store.addTx({ ...base(date), kind: 'sell', amount: win, accountId: a.id, memo: $t`${a.name} 만기` });
  Store.addTx({ ...base(date), kind: 'transfer', amount: back, accountId: a.id, toAccountId: to, memo: $t`${a.name} 만기` }); Store.updateAccount(a.id, { bond: { ...a.bond, paid: a.bond.end, auto: false }, archived: true });
}
function autoBond() {
  const done = [];
  S.accounts.filter(a => a.bond && a.bond.auto).forEach(a => { const d = bondDue(a), to = Store.account(a.bond.to); if (!d || !to || to.archived || to.currency !== a.currency) return; const c = Bond.coupon(a.bond, digitsOf(a)); settleBond(a, { coupons: d.days.map(x => [x, c.net]), to: to.id, back: d.over ? a.bond.face : null, date: a.bond.end }); done.push(`${a.name} ${d.over ? $t('만기') : $t('이자')}`); });
  return done;
}
function bondDueForm(id) {
  const a = Store.account(id), d = bondDue(a); if (!d) return; const b = a.bond, c = b.every ? Bond.coupon(b, digitsOf(a)) : null, to = sameCur(a), n = d.days.length;
  openSheet(d.over ? $t`${a.name} 만기` : $t`${a.name} 이자`, $t`${n ? `${facts([[$t('받는 날'), n > 1 ? $t`${n}번 밀렸어요` : U.fmtDay(d.days[0])], [$t('이자'), `${FA(a, c.gross * n)}`], [$t('세금'), c.tax ? `-${FA(a, c.tax * n)}` : $t('없음')]])}${numField('o_net', $t('세금을 빼고 받은 이자'), unitOf(a.currency), +(c.net * n).toFixed(2), $t('실제로 받은 금액과 다르면 고쳐 주세요.'))}` : ''}${d.over ? numField('o_back', $t('돌려받은 원금'), unitOf(a.currency), b.face, $t('산 금액과의 차이는 투자수익으로 적어요.')) : ''}
    <div class="field"><label for="o_to">받은 통장</label><select id="o_to">${toOptions(to, b.to, to.length ? '' : $t('통화가 같은 통장이 없어요'))}</select></div>${footOf(false, $t('기록'))}`, box => {
    const q = s => box.querySelector(s); ['#o_net', '#o_back'].forEach(s => { if (q(s)) bindAmount(q(s)); });
    q('[data-x="save"]').onclick = () => {
      const dest = q('#o_to').value, net = n ? U.unmask(q('#o_net').value) : 0, back = d.over ? U.unmask(q('#o_back').value) : null; if (!dest) { toast($t('받을 통장을 먼저 등록해 주세요')); return; } if (d.over && !(back > 0)) { toast($t('돌려받은 원금을 적어 주세요')); return; }
      const same = n && Math.abs(net - c.net * n) < .005; settleBond(a, { coupons: !n ? [] : same ? d.days.map(x => [x, c.net]) : [[d.days[n - 1], net]], to: dest, back, date: b.end });
      if (d.over) App.pages = App.pages.filter(x => !(x.name === 'acct' && x.id === id)); doneStock($t('기록했어요'));
    };
  });
}

/* ============================================================ 종류별로 모아 보기 */
PAGES.group = p => {
  const rows = assetRows().filter(r => !r.a.archived && kindOf(r.a).group === p.g).sort((x, y) => y.krw - x.krw), t = U.today(), y0 = U.yearStart(t), ids = new Set(rows.map(r => r.a.id)), K = r => Store.rate(r.a.currency), all = U.sum(rows.map(r => r.krw)), lots = rows.flatMap(r => lotsOf(r.a, r)).filter(x => x.qty > 0).sort((x, y) => y.val * Store.rate(y.a.currency) - x.val * Store.rate(x.a.currency));
  const est = p.g === $t('부동산'), owed = est ? U.sum([...new Set(rows.flatMap(r => loansOf(r.a).map(x => x.id)))].map(id => -Math.min(0, Store.balances()[id].bal) * Store.rate(Store.account(id).currency))) : 0, valued = rows.filter(r => kindOf(r.a).value && r.bal), basis = U.sum(valued.map(r => r.basis * K(r))), gain = U.sum(valued.map(r => r.gain * K(r)));
  const own = S.txs.filter(k => k.date >= y0 && k.date <= t), sold = U.sum(own.filter(k => k.kind === 'sell' && ids.has(k.accountId)).map(k => k.krw || 0)), got = U.sum(own.filter(k => k.kind === 'income' && k.categoryId === 'i_interest' && (ids.has(k.accountId) || ids.has(k.asset))).map(k => k.krw || 0));
  const days = rows.flatMap(({ a, bal }) => [a.term && a.term.end && bal > 0 && [a.term.end, a, $t('만기'), (p => (p.known ? p.total : null))(Term.plan(a, bal))], a.bond && bal > 0 && [a.bond.end, a, $t('만기'), a.bond.face], a.bond && bal > 0 && a.bond.every && Bond.next(a.bond) && Bond.next(a.bond) !== a.bond.end && [Bond.next(a.bond), a, $t('이자'), Bond.coupon(a.bond, digitsOf(a)).net], est && estOf(a).end && [estOf(a).end, a, $t('계약 끝'), null]].filter(Boolean)).filter(x => x[0] >= t).sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(0, 8);
  return $t`${subTop(p.g)}<div class="blk"><div class="hero"><span>${owed ? $t('대출을 뺀 내 몫') : p.g === $t('갚을 돈') ? $t('모두 갚을 돈') : $t('모두 합쳐서')}</span><b class="big num ${all - owed < 0 ? 'red' : ''}">${won(all - owed)}</b></div>
      ${facts([owed && [$t('시세'), won(all)], owed && [$t('남은 대출'), `-${won(owed)}`, 'red'], valued.length && Math.abs(gain) >= 1 && [$t('들인 돈'), won(basis)], valued.length && Math.abs(gain) >= 1 && [$t('들인 돈보다'), signed(gain) + pctText(gain, basis), gain < 0 ? 'red' : ''], sold && [$t('올해 판 이익'), signed(sold), sold < 0 ? 'red' : ''], got && [$t('올해 받은 이자·배당'), signed(got)]])}</div>
    ${days.length ? $t`<div class="blk"><h2>다가오는 날</h2>${days.map(([d, a, w, n]) => `<button class="li" data-act="acct" data-id="${esc(a.id)}"><span class="t">${esc(a.name)} ${w}<small>${U.fmtDay(d)}, ${d === t ? $t('오늘') : $t`${U.comma(U.daysBetween(t, d))}일 뒤`}</small></span><span class="a num">${n == null ? '' : FA(a, n)}</span></button>`).join('')}</div>` : ''}
    ${lots.length ? $t`<div class="blk"><h2>종목</h2>${lots.map(x => lotRow(x, rows.length > 1)).join('')}</div>` : ''}
    <div class="blk panel"><h2>계좌</h2>${rows.map(r => `<button class="li" data-act="acct" data-id="${esc(r.a.id)}"><span class="t">${esc(r.a.name)}${r.a.bank ? `<small>${esc(r.a.bank)}</small>` : ''}</span><span class="a num ${r.krw < 0 ? 'red' : ''}">${won(r.krw)}</span></button>`).join('') || $t('<p class="dim">계좌가 없어요.</p>')}</div>`;
};
// 종류에 맞는 계좌 화면이 있으면 그것을 쓴다
const assetPage = (r, p) => (hasLots(r.a) ? lotsPage(r, p) : isEst(r.a) ? estPage(r, p) : r.a.type === 'bond' && r.a.bond ? bondPage(r, p) : '');
const updateValue = id => (hasLots(Store.account(id)) ? priceForm(id) : valuationForm(id));
const openStockTx = t => ({ buy: () => buyForm(null, null, t), sell: () => lotSellForm(null, null, t), hold: () => holdForm(null, t), split: () => splitForm(null, null, t), price: () => priceForm(null, t) })[t.kind]();
const byEl = f => el => f(el.dataset.id, el.dataset.sid);
Object.assign(ACTIONS, {
  group: el => go('group', { g: el.dataset.v }), stock: el => go('stock', { id: el.dataset.id, sid: el.dataset.sid }), lots: byEl(startLots), hold: byEl(id => holdForm(id)), buy: byEl(buyForm), lotSell: byEl(lotSellForm), price: byEl((id, sid) => priceForm(id, null, sid)), dividend: byEl(dividendForm), cashFix: byEl(cashForm), split: byEl(splitForm), stockEdit: byEl(stockEditForm),
  est: byEl(estForm), bond: byEl(bondForm), bondDue: byEl(bondDueForm), value: byEl(updateValue), assetTx: el => txForm({ asset: el.dataset.id, kind: el.dataset.v }),
});
