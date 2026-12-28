/* ===== 입력 화면과 관리 화면 ===== */

/* 금액 입력칸: 쉼표를 넣어 주고 커서 자리를 지킨다 */
function bindAmount(el, opt = {}) {
  el.addEventListener('input', () => {
    const p = el.selectionStart, n = el.value.length; el.value = U.maskNumber(el.value, opt.decimal !== false, opt.minus && opt.minus());
    const at = Math.max(0, p + el.value.length - n); try { el.setSelectionRange(at, at); } catch (e) { /* 무시 */ }
    if (opt.on) opt.on();
  });
}
const unitOf = c => (c === 'KRW' ? '원' : c);
const modeOf = c => ((CURRENCIES[c] || {}).digits ? 'decimal' : 'numeric');
const accountsFor = (sel, no) => {
  const list = S.accounts.filter(a => (!a.archived || a.id === sel) && a.id !== no), lost = sel && !Store.account(sel) ? `<option value="${esc(sel)}" selected>지운 계좌</option>` : '';
  return lost + list.map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}${a.currency !== 'KRW' ? ` (${a.currency})` : ''}${a.archived ? ' (숨김)' : ''}</option>`).join('');
};
const dateLink = (id, value, text) => `<label class="lnk pickdate">${text}<input type="date" id="${id}" value="${value}" aria-label="날짜"></label>`;
function bindDate(el, on) { el.addEventListener('click', () => { try { el.showPicker(); } catch (e) { /* 기본 동작에 맡긴다 */ } }); el.addEventListener('change', on); }

/* ============================================================ 지출·수입·이체 기록 */
function openTx(id) { const t = Store.tx(id); if (!t) return; if (t.kind === 'sell') sellForm(t.accountId, t); else if (t.kind === 'valuation' || t.kind === 'adjust') valuationForm(t.accountId, t); else txForm({ id }); }
function txForm(opt = {}) {
  const t = opt.id ? Store.tx(opt.id) : null, open = S.accounts.filter(a => !a.archived);
  if (!t && !open.length) { accountForm(null, () => txForm(opt)); return; }
  const recent = S.txs.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).filter(x => !x.rid), since = U.addDays(U.today(), -120);
  const lastAcct = k => { const x = recent.find(x => x.kind === k && Store.account(x.accountId) && !Store.account(x.accountId).archived); return opt.accountId || (x ? x.accountId : (open.find(a => a.type === 'cash') || open[0]).id); };
  const uses = {}; recent.forEach(x => { if (x.date >= since && x.categoryId) uses[x.categoryId] = (uses[x.categoryId] || 0) + 1; });
  const catsOf = type => S.categories.filter(c => c.type === type && c.id !== 'i_refund').map((c, i) => ({ c, i })).sort((a, b) => (uses[b.c.id] || 0) - (uses[a.c.id] || 0) || a.i - b.i).map(x => x.c);

  let kind = t ? (t.kind === 'refund' ? 'income' : t.kind) : opt.kind || 'expense', cat = t ? t.categoryId : null, picked = !!t, all = false;
  let back = !!t && (t.kind === 'refund' || (t.kind === 'income' && t.categoryId === 'i_refund')), take = !t || t.kind === 'refund';       // 환급인지, 지출에서 뺄지
  const html = `<div class="rec"><div class="wood top">
      <div class="bar1"><div><button class="ib" data-close aria-label="닫기">${Icon.svg('left', 24, 2.4)}</button><h1 style="text-align:left"><small id="f_year"></small><span id="f_day"></span></h1></div>${dateLink('f_date', t ? t.date : opt.date || U.today(), '날짜 변경')}</div>
      <div style="padding:2px 20px 8px"><div class="seg" role="group" id="f_kind">${[['expense', '지출'], ['income', '수입'], ['transfer', '이체']].map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div></div>
      <div class="amt"><label for="f_amt" id="f_label"></label><div class="in"><input id="f_amt" class="num" autocomplete="off" placeholder="0" value="${t ? U.maskNumber(String(t.amount), true) : opt.amount ? U.comma(opt.amount) : ''}"><span class="u" id="f_unit"></span></div><div class="hint num" id="f_hint"></div>
        <div class="quick" id="f_quick">${[[1e3, '+1천'], [5e3, '+5천'], [1e4, '+1만'], [5e4, '+5만']].map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('')}</div></div><div style="height:14px"></div></div>
    <div class="recb"><div id="f_freq"></div>
      <div id="f_catbox"><div class="lab">카테고리</div><div class="cats" id="f_cats"></div></div>
      <div id="f_backbox" class="note" style="margin-top:12px"></div>
      <div class="field" style="margin-top:16px"><label for="f_memo">메모</label><input id="f_memo" autocomplete="off" placeholder="점심 김밥" value="${t ? esc(t.memo) : ''}"></div>
      <div class="field"><label for="f_acct" id="f_acctl"></label><select id="f_acct"></select></div>
      <div class="field" id="f_tobox"><label for="f_to">받는 계좌</label><select id="f_to"></select></div>
      <div class="field" id="f_toamtbox"><label for="f_toamt">받는 금액</label><div class="sfx"><input id="f_toamt" class="num" inputmode="decimal" value="${t && t.toAmount != null ? U.maskNumber(String(t.toAmount), true) : ''}"><span class="u" id="f_tounit"></span></div><p class="hint">비워 두면 적어 둔 환율로 계산해요.</p></div>
      <div class="foot"><div class="row">${t ? '<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>' : ''}<button class="btn cta wood num" data-x="save"></button></div></div></div></div>`;

  openSheet(t ? '기록 고치기' : '기록', html, box => {
    const q = s => box.querySelector(s), amt = q('#f_amt'), date = q('#f_date'), acct = q('#f_acct'), to = q('#f_to'), toAmt = q('#f_toamt'), memo = q('#f_memo');
    acct.innerHTML = accountsFor(t ? t.accountId : lastAcct(kind));
    const curOf = id => { const a = Store.account(id); return a ? a.currency : (t && t.currency) || 'KRW'; };
    const fillTo = v => { to.innerHTML = accountsFor(v, acct.value); }; fillTo(t ? t.toAccountId : (recent.find(x => x.kind === 'transfer' && x.accountId === acct.value) || {}).toAccountId);
    const sel = (id, list, v) => `<select id="${id}">${list.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    let backMonth = t && t.refMonth ? t.refMonth : null, backCat = t && t.kind === 'refund' ? t.categoryId : (S.txs.filter(x => x.kind === 'refund').pop() || {}).categoryId || (Store.category('c_trans') ? 'c_trans' : (S.categories.find(c => c.type === 'expense') || {}).id);

    function paintBack() {
      const on = kind === 'income' && back; q('#f_backbox').hidden = !on; if (!on) return;
      const base = periodRange('month', date.value).from, months = Array.from({ length: 13 }, (_, i) => U.addMonths(base, -i).slice(0, 7)); if (backMonth && !months.includes(backMonth)) months.push(backMonth);
      const m = backMonth || months[1];
      q('#f_backbox').innerHTML = `<div class="between"><span><b>돈을 쓴 달의 지출에서 빼기</b></span><button class="toggle ${take ? 'on' : ''}" id="f_take" role="switch" aria-checked="${take}" aria-label="돈을 쓴 달의 지출에서 빼기"></button></div>${take ? `<div class="row" style="margin-top:10px">${sel('f_bm', months.map(x => [x, `${x.slice(0, 4) !== date.value.slice(0, 4) ? x.slice(0, 4) + '년 ' : ''}${+x.slice(5)}월`]), m)}${sel('f_bc', S.categories.filter(c => c.type === 'expense').map(c => [c.id, catName(c)]), backCat)}</div><p class="hint">통장에는 받은 날 들어오고, 지출은 ${+m.slice(5)}월에서 줄어요.</p>` : '<p class="hint">수입으로 적어요.</p>'}`;
      q('#f_take').onclick = () => { take = !take; paintBack(); };
      if (take) { q('#f_bm').setAttribute('aria-label', '돈을 쓴 달'); q('#f_bc').setAttribute('aria-label', '돈을 쓴 카테고리'); q('#f_bm').onchange = e => { backMonth = e.target.value; paintBack(); }; q('#f_bc').onchange = e => { backCat = e.target.value; }; }
    }
    function paintCats() {
      q('#f_catbox').hidden = kind === 'transfer'; if (kind === 'transfer') { paintBack(); return; }
      const list = catsOf(kind), tiles = list.map(c => [c.id, Icon.cat(c), catName(c)]);
      if (kind === 'income') tiles.splice(Math.min(3, tiles.length), 0, ['__back', 'back', '환급']);
      if (!(kind === 'income' && back) && !list.some(c => c.id === cat)) { cat = list.length ? list[0].id : null; }
      const cur = kind === 'income' && back ? '__back' : cat; let show = tiles;
      if (!all && tiles.length > 9) { show = tiles.slice(0, 8); const x = tiles.find(i => i[0] === cur); if (x && !show.includes(x)) show[7] = x; }
      q('#f_cats').innerHTML = show.map(([id, ic, n]) => `<button class="${id === cur ? 'on' : ''}" data-c="${esc(id)}" aria-pressed="${id === cur}">${Icon.chip(ic)}<span>${esc(n)}</span></button>`).join('') + (all || tiles.length <= 9 ? `<button data-c="__new">${Icon.chip('plus')}<span>추가</span></button>` : `<button data-c="__all">${Icon.chip('more')}<span>더 보기</span></button>`);
      paintBack();
    }
    function paintFreq() {
      const f = t || (memo.value && picked) ? [] : kind === 'transfer' ? [] : Store.frequent(kind, 4).filter(x => Store.account(x.accountId) && !Store.account(x.accountId).archived);
      q('#f_freq').innerHTML = f.length ? `<div class="lab">자주 쓰는 기록</div><div class="freq">${f.map((x, i) => `<button class="chip" data-i="${i}"><span class="ellip">${esc(x.memo || catName(Store.category(x.categoryId)))}</span><b class="num">${won(x.krw)}</b></button>`).join('')}</div>` : '';
      U.$$('[data-i]', q('#f_freq')).forEach(b => { b.onclick = () => { const x = f[+b.dataset.i]; amt.value = U.maskNumber(String(x.amount), true); cat = x.categoryId; picked = true; back = false; memo.value = x.memo || ''; acct.value = x.accountId; paint(); }; });
    }
    function paintAmt() {
      const cur = curOf(acct.value), v = U.unmask(amt.value), r = Store.rate(cur);
      q('#f_unit').textContent = unitOf(cur); amt.inputMode = modeOf(cur); q('#f_quick').hidden = cur !== 'KRW';
      q('#f_hint').textContent = !v ? '' : cur === 'KRW' ? (S.settings.showKorean ? U.korean(v) : '') : r ? `약 ${U.won(v * r)}` : `${cur} 환율이 아직 없어요`;
      q('[data-x="save"]').textContent = v ? `${cur === 'KRW' ? U.won(v) : U.fx(v, cur)} 저장` : '저장';
      const tc = curOf(to.value), diff = kind === 'transfer' && tc !== cur; q('#f_toamtbox').hidden = !diff;
      if (diff) { q('#f_tounit').textContent = unitOf(tc); toAmt.inputMode = modeOf(tc); toAmt.placeholder = v && r && Store.rate(tc) ? '약 ' + U.comma(v * r / Store.rate(tc), CURRENCIES[tc].digits) : '0'; }
    }
    function paint() {
      const d = date.value || U.today(); q('#f_year').textContent = d.slice(0, 4) + '년'; q('#f_day').textContent = fullDay(d);
      U.$$('[data-k]', q('#f_kind')).forEach(b => { b.classList.toggle('on', b.dataset.k === kind); b.setAttribute('aria-pressed', b.dataset.k === kind); });
      q('#f_label').textContent = { expense: '지출 금액', income: '수입 금액', transfer: '이체 금액' }[kind];
      q('#f_acctl').textContent = { expense: '출금 계좌', income: '입금 계좌', transfer: '보내는 계좌' }[kind]; q('#f_tobox').hidden = kind !== 'transfer';
      paintCats(); paintAmt(); paintFreq();
    }
    q('#f_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; all = false; if (!t) { acct.innerHTML = accountsFor(lastAcct(kind)); fillTo((recent.find(x => x.kind === 'transfer' && x.accountId === acct.value) || {}).toAccountId); } paint(); };
    q('#f_quick').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { amt.value = U.comma(U.unmask(amt.value) + +b.dataset.v); paintAmt(); } };
    q('#f_cats').onclick = e => {
      const b = e.target.closest('[data-c]'); if (!b) return; const id = b.dataset.c;
      if (id === '__all') { all = true; paintCats(); return; }
      if (id === '__new') { categoryForm(null, kind, c => { cat = c.id; back = false; picked = true; paintCats(); }); return; }
      back = id === '__back'; if (!back) cat = id; picked = true; paintCats();
    };
    // 같은 메모를 전에 적은 적이 있으면 그때의 카테고리를 골라 준다
    memo.oninput = () => { if (picked || kind === 'transfer') return; const m = memo.value.trim(), x = m && recent.find(x => x.kind === kind && x.memo === m && Store.category(x.categoryId)); if (x) { cat = x.categoryId; paintCats(); } };
    bindAmount(amt, { on: paintAmt }); bindAmount(toAmt); bindDate(date, paint);
    acct.onchange = () => { fillTo(to.value); paintAmt(); }; to.onchange = paintAmt;

    q('[data-x="save"]').onclick = () => {
      const amount = U.unmask(amt.value); if (!(amount > 0)) { toast('금액을 적어 주세요'); amt.focus(); return; }
      const cur = curOf(acct.value), d = date.value || U.today(), refund = kind === 'income' && back && take;
      const p = { date: d, kind: refund ? 'refund' : kind, amount, currency: cur, rate: t && t.currency === cur && t.accountId === acct.value ? t.rate : Store.rateAt(cur, d) || 1, accountId: acct.value, memo: memo.value.trim(), toAccountId: null, toAmount: null, refMonth: null,
        categoryId: kind === 'transfer' ? null : refund ? backCat : kind === 'income' && back ? (Store.category('i_refund') ? 'i_refund' : 'i_etc') : cat };
      if (refund) p.refMonth = q('#f_bm').value;
      if (kind === 'transfer') {
        if (!to.value) { toast('받는 계좌를 먼저 등록해 주세요'); return; }
        p.toAccountId = to.value; const tc = curOf(to.value);
        if ((!Store.account(acct.value) || !Store.account(to.value)) && t) p.toAmount = t.toAmount;
        else if (tc !== cur) { p.toAmount = U.unmask(toAmt.value) || (Store.rate(cur) && Store.rate(tc) ? +(amount * Store.rate(cur) / Store.rate(tc)).toFixed(CURRENCIES[tc].digits) : 0); if (!p.toAmount) { toast('받는 금액을 적어 주세요'); toAmt.focus(); return; } }
      }
      const done = () => saveTx(t, p);
      // 같은 날 평가금액을 먼저 적었다면, 그 금액에 이 돈이 이미 들어 있는지 물어본다
      const moved = !t || t.date !== d || t.accountId !== p.accountId || t.toAccountId !== p.toAccountId;
      const v = moved && [p.accountId, p.toAccountId].filter(Boolean).map(id => Store.valuedOn(id, d)).find(Boolean);
      if (v) { const a = Store.account(v.accountId); openSheet('이미 평가금액에 들어 있나요?', `<p class="lead" style="margin:6px 0 20px">${fullDay(d)}에 ${esc(a.name)} 평가금액을 ${U.fx(v.amount, a.currency)}로 적으셨어요. 이 돈까지 들어 있는 금액인가요?</p><div class="row"><button class="btn line" data-x="n">아니요, 따로예요</button><button class="btn cta wood" data-x="y">네, 들어 있어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); p.seq = Store.orderOf(v) - .5; if (Store.isFirstValue(v.id)) Store.updateTx(v.id, { base: true }); done(); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); p.seq = null; done(); }; }); return; }
      done();
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t && !opt.amount) amt.focus({ preventScroll: true });
  }, { full: true });
}
function saveTx(t, p) {
  if (t) { Store.updateTx(t.id, p); closeSheets(); render(); savedToast('고쳤어요'); return; }
  Store.addTx(p); S = Store.get();
  if (App.tab === 'cal' && !App.pages.length) App.sel = p.date;
  Store.flush().then(() => { closeSheets(); render(); toast('저장했어요'); }, () => { closeSheets(); render(); saveErrorSheet(); });
}
function deleteTx(t) {
  confirmSheet('이 기록을 지울까요?', '계좌 잔액도 함께 되돌아가요.', () => { Store.removeTx(t.id); closeSheets(); render(); savedToast('지웠어요'); });
}

/* ============================================================ 계좌 */
function accountForm(id, then) {
  const a = id ? Store.account(id) : null, st = a && Store.balances()[id], used = a && S.txs.some(t => t.accountId === id || t.toAccountId === id), debt0 = a && a.type === 'debt', openShown = a ? (debt0 ? -a.opening || 0 : a.opening) : 0;
  let type = a ? a.type : 'cash', include = a ? a.include !== false : true;
  const TYPE = { cash: '통장·현금', save: '예금·적금', invest: '주식·투자', point: '페이·포인트', debt: '카드 대금·빚', other: '집·기타' };
  openSheet(a ? '계좌 고치기' : S.accounts.length ? '계좌 추가' : '통장부터 등록할게요', `
    <div class="field" style="margin-top:8px"><div class="lab">종류</div><div class="chips" id="a_types">${Object.entries(TYPE).map(([k, n]) => `<button class="chip" data-t="${k}">${Icon.svg(Icon.ACCT[k], 20)}${n}</button>`).join('')}</div></div>
    <div class="field"><label for="a_name">이름</label><input id="a_name" autocomplete="off" placeholder="생활비 통장" value="${a ? esc(a.name) : ''}"></div>
    <div class="field"><label for="a_bal" id="a_ball"></label><div class="sfx"><input id="a_bal" class="num" autocomplete="off" placeholder="0" value="${a ? U.maskNumber(String(openShown), true, true) : ''}"><span class="u" id="a_u1"></span></div><p class="hint" id="a_balh"></p></div>
    <div class="field" id="a_basisbox"><label for="a_basis">지금까지 넣은 원금</label><div class="sfx"><input id="a_basis" class="num" inputmode="decimal" autocomplete="off" placeholder="비워 두면 위 금액과 같아요" value="${a && a.openingBasis != null ? U.maskNumber(String(a.openingBasis), true) : ''}"><span class="u" id="a_u2"></span></div><p class="hint">원금을 적으면 평가손익¹까지 알려드려요.<br>¹ 지금 값에서 넣은 돈을 뺀 금액</p></div>
    <details class="more" ${a ? 'open' : ''}><summary>은행, 통화, 날짜 정하기</summary>
      <div class="field"><label for="a_bank">은행·기관</label><input id="a_bank" autocomplete="off" placeholder="카카오뱅크" value="${a ? esc(a.bank) : ''}"></div>
      <div class="field"><label for="a_cur">통화</label><select id="a_cur" ${used ? 'disabled' : ''}>${Object.entries(CURRENCIES).map(([k, v]) => `<option value="${k}" ${(a ? a.currency : 'KRW') === k ? 'selected' : ''}>${v.name} (${k})</option>`).join('')}</select>${used ? '<p class="hint">기록이 있는 계좌는 통화를 바꿀 수 없어요.</p>' : ''}</div>
      <div class="field"><label for="a_since">언제부터 있던 돈인가요?</label><input type="date" id="a_since" value="${a ? a.openingDate || U.today() : U.today()}"><p class="hint">이 날짜부터 총자산에 더해져요. 그 전의 총자산은 바뀌지 않아요.</p></div>
      <div class="set"><span class="t">총자산에 더하기<small>끄면 목록에만 보여요</small></span><button class="toggle" id="a_inc" role="switch" aria-label="총자산에 더하기"></button></div></details>
    <div class="foot"><div class="row">${a ? '<button class="btn red" data-x="del" style="flex:.6 1 0">정리</button>' : ''}<button class="btn cta wood" data-x="save">${a ? '저장' : '등록'}</button></div></div>`, box => {
    const q = s => box.querySelector(s), cur = q('#a_cur');
    const paint = () => {
      U.$$('#a_types .chip', box).forEach(b => { b.classList.toggle('on', b.dataset.t === type); b.setAttribute('aria-pressed', b.dataset.t === type); });
      q('#a_basisbox').hidden = !(type === 'invest' || type === 'other'); q('#a_u1').textContent = q('#a_u2').textContent = unitOf(cur.value);
      q('#a_bal').inputMode = a ? 'text' : modeOf(cur.value);
      q('#a_ball').textContent = type === 'debt' ? (a ? '처음 등록한 갚을 금액' : '지금 갚아야 할 금액') : isInvest({ type }) ? (a ? '처음 등록한 금액' : '지금 얼마인가요?') : a ? '처음 등록한 잔액' : '지금 들어 있는 돈';
      q('#a_balh').textContent = a ? `지금 금액은 ${U.fx(type === 'debt' ? -st.bal || 0 : st.bal, a.currency)}이에요. 처음 금액을 고치면 지금 금액도 함께 바뀌어요.` : type === 'debt' ? '빼기 표시 없이 금액만 적어 주세요. 총자산에서 저절로 빠져요.' : '모르면 비워 두고 나중에 고쳐도 돼요.';
      q('#a_inc').classList.toggle('on', include); q('#a_inc').setAttribute('aria-checked', include);
    };
    q('#a_types').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { type = b.dataset.t; paint(); } };
    q('#a_inc').onclick = () => { include = !include; paint(); }; cur.onchange = paint;
    bindAmount(q('#a_bal'), { minus: () => !!a || type !== 'debt' }); bindAmount(q('#a_basis'));
    q('[data-x="save"]').onclick = () => {
      const name = q('#a_name').value.trim() || (a ? '' : TYPE[type].split('·')[0]); if (!name) { toast('이름을 적어 주세요'); q('#a_name').focus(); return; }
      const v = U.unmask(q('#a_bal').value), b = q('#a_basis').value.trim();
      const p = { name, bank: q('#a_bank').value.trim(), type, currency: cur.value, include, openingDate: q('#a_since').value || U.today(), opening: type === 'debt' ? -(a ? v : Math.abs(v)) || 0 : v, openingBasis: isInvest({ type }) && b ? U.unmask(b) : null };
      if (a) Store.updateAccount(a.id, p); else Store.addAccount(p);
      closeSheet(); render();
      if (then) then(); else savedToast(a ? '저장했어요' : '등록했어요');
      if (!a && p.currency !== 'KRW' && !Store.rate(p.currency)) ratesForm();
    };
    if (a) q('[data-x="del"]').onclick = () => removeAccountSheet(id);
    paint();
  });
}
/* 계좌 정리: 기록을 지키는 '숨기기'를 먼저 권하고, 삭제는 무엇이 사라지는지 알려준 뒤에만 */
function removeAccountSheet(id) {
  const a = Store.account(id), own = S.txs.filter(t => t.accountId === id || t.toAccountId === id), flows = own.filter(t => ['expense', 'income', 'refund'].includes(t.kind)), bal = Store.balances()[id].bal, rules = S.recurring.filter(r => r.on && (r.accountId === id || r.toAccountId === id)).length;
  const leave = msg => { closeSheets(); App.pages = App.pages.filter(p => p.name !== 'acct'); render(); savedToast(msg); };
  if (!own.length) { confirmSheet('계좌를 지울까요?', `${esc(a.name)}에는 기록이 없어요.`, () => { Store.removeAccount(id); leave('지웠어요'); }); return; }
  openSheet(`${a.name} 정리`, `${a.archived ? '' : `<p class="lead" style="margin:6px 0 12px"><b>숨기기</b>를 하면 목록에서만 사라지고, 지난 기록과 통계는 그대로 남아요.${Math.round(bal * 100) ? ` ${U.fx(bal, a.currency)}은 총자산에 계속 들어가요.` : ''}</p><button class="btn cta wood" data-x="hide">숨기기</button><div style="height:22px"></div>`}
    <p class="lead" style="margin:0 0 12px"><b>지우기</b>를 하면 이 계좌의 수입·지출 ${U.comma(flows.length)}건이 지난 통계에서도 사라져요. 되돌릴 수 없어요.${rules ? ` 이 계좌를 쓰는 고정 지출·수입 ${rules}개는 멈춰요.` : ''}</p><button class="btn red" style="width:100%" data-x="del">기록까지 지우기</button>`, box => {
    const h = box.querySelector('[data-x="hide"]'); if (h) h.onclick = () => { Store.updateAccount(id, { archived: true }); leave('숨겼어요'); };
    box.querySelector('[data-x="del"]').onclick = () => { Store.removeAccount(id); leave('지웠어요'); };
  });
}
const wroteOn = d => { const w = U.relDays(d); return `${w}${w.endsWith('전') ? '에' : ''} 적은 금액`; };
PAGES.acct = p => {
  const r = assetRows().find(x => x.a.id === p.id); if (!r) return subTop('계좌');
  const a = r.a, inv = isInvest(a), fx = a.currency !== 'KRW', list = Store.txsIn('0000', '9999').filter(t => t.accountId === a.id || t.toAccountId === a.id), F = n => (hidden() ? '•••••' : U.fx(n, a.currency)), max = p.max || 30;
  return `<div class="top wood"><div class="bar1"><div class="grow">${ib('back', 'left', '뒤로')}<h1 class="plain ellip">${esc(a.name)}</h1></div>${ib('acctEdit', 'edit', '계좌 고치기', `data-id="${esc(a.id)}"`)}</div>
      <div class="hero"><span>${a.type === 'debt' ? '갚을 돈' : inv ? '평가금액' : '잔액'}</span><b class="big num ${r.krw < 0 ? 'red' : ''}">${fx ? F(r.bal) : won(r.bal)}</b>${fx ? `<p class="num" style="margin-top:4px">${r.noRate ? '환율을 적으면 원화로 보여드려요.' : `약 ${won(r.krw)}`}</p>` : ''}</div>
      ${inv ? `<div class="sumline num">${r.basis ? `<p><b>원금보다 ${r.gain >= 0 ? '+' : ''}${F(r.gain)}</b>${hidden() ? '' : ` ${r.gain >= 0 ? '+' : ''}${(r.gain / Math.abs(r.basis) * 100).toFixed(1)}%`}</p>` : ''}${r.sold ? `<p>팔아서 ${r.sold > 0 ? '얻은 이익' : '본 손실'} ${F(Math.abs(r.sold))}</p>` : ''}<p>원금 ${F(r.basis)}, ${wroteOn(r.last)}</p></div>` : ''}</div>
    <div style="padding:14px 20px 0"><div class="row">${a.archived ? `<button class="btn cta wood" data-act="unhide" data-id="${esc(a.id)}">다시 꺼내기</button>` : `${inv ? `<button class="btn cta wood" data-act="value" data-id="${esc(a.id)}">평가금액 갱신</button><button class="btn line" data-act="sell" data-id="${esc(a.id)}">매도 기록</button>` : `<button class="btn cta wood" data-act="addTo" data-id="${esc(a.id)}">기록</button><button class="btn line" data-act="adjust" data-id="${esc(a.id)}">잔액 맞추기</button>`}`}</div></div>
    <div class="list" style="background:none">${list.length ? ledger(list, a, max) + (list.length > max ? '<button class="lnk" data-act="acctMore">더 보기</button>' : '') : '<p class="empty">아직 기록이 없어요.</p>'}</div>`;
};

/* 주식을 팔았을 때: 이익이나 손실만 적는다. 판 돈은 계좌에 남아 있으므로 잔액은 바뀌지 않는다 */
function sellForm(accountId, t) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) { if (t) deleteTx(t); return; }
  const cur = a.currency; let win = t ? t.amount >= 0 : true;
  openSheet('매도 기록', `<p class="dim" style="margin:2px 0 14px">주식을 팔아서 난 이익이나 손실을 적어 주세요. 증권사 앱의 ‘실현손익¹’ 금액이에요.</p>
    <div class="seg soft" role="group" id="s_kind"><button data-k="1">이익</button><button data-k="0">손실</button></div>
    <div class="field"><label for="s_amt" id="s_l"></label><div class="sfx"><input id="s_amt" class="num" inputmode="${modeOf(cur)}" autocomplete="off" placeholder="0" value="${t ? U.maskNumber(String(Math.abs(t.amount)), true) : ''}"><span class="u">${unitOf(cur)}</span></div></div>
    <div class="field"><label for="s_memo">종목 이름</label><input id="s_memo" autocomplete="off" placeholder="적지 않아도 돼요" value="${t ? esc(t.memo) : ''}"></div>
    <div class="field"><label for="s_date">판 날짜</label><input type="date" id="s_date" value="${t ? t.date : U.today()}"></div>
    ${t ? '' : `<div class="field"><label for="s_now">지금 계좌 평가금액</label><div class="sfx"><input id="s_now" class="num" inputmode="${modeOf(cur)}" autocomplete="off" placeholder="바뀌었으면 적어 주세요"><span class="u">${unitOf(cur)}</span></div><p class="hint">판 돈은 이 계좌에 남아 있는 것으로 봐요. 통장으로 옮겼다면 ‘이체’로 적어 주세요.</p></div>`}
    <p class="hint" style="margin-top:14px">¹ 주식을 실제로 팔아서 확정된 이익이나 손실</p>
    <div class="foot"><div class="row">${t ? '<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>' : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), amt = q('#s_amt'), now = q('#s_now');
    const paint = () => { U.$$('[data-k]', q('#s_kind')).forEach(b => { const on = (b.dataset.k === '1') === win; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); q('#s_l').textContent = win ? '이익' : '손실'; };
    q('#s_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { win = b.dataset.k === '1'; paint(); } };
    bindAmount(amt); if (now) bindAmount(now);
    q('[data-x="save"]').onclick = () => {
      const v = U.unmask(amt.value); if (!(v > 0)) { toast('금액을 적어 주세요'); amt.focus(); return; }
      const d = q('#s_date').value || U.today(), base = { currency: cur, rate: t ? t.rate : Store.rateAt(cur, d) || 1, accountId: a.id, date: d, categoryId: null, toAccountId: null };
      if (now && now.value.trim()) Store.addTx({ ...base, kind: 'valuation', amount: U.unmask(now.value), memo: '' });
      saveTx(t, { ...base, kind: 'sell', amount: win ? v : -v, memo: q('#s_memo').value.trim() });
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t) amt.focus({ preventScroll: true });
  });
}

/* 평가금액 갱신 / 잔액 맞추기 */
function pickValuation(rows) {
  openSheet('어떤 계좌인가요?', rows.map(r => `<button class="li" data-id="${esc(r.a.id)}">${Icon.chip(Icon.ACCT[r.a.type])}<span class="t">${esc(r.a.name)}<small>${wroteOn(r.last)}</small></span><span class="a num">${won(r.krw)}</span></button>`).join(''), box => U.$$('[data-id]', box).forEach(b => { b.onclick = () => { closeSheet(); valuationForm(b.dataset.id); }; }));
}
function valuationForm(accountId, t, mode) {
  mode = t ? t.kind : mode || 'valuation';
  const a = Store.account(t ? t.accountId : accountId); if (!a) { if (t) deleteTx(t); return; }
  const cur = a.currency, val = mode === 'valuation', debt = a.type === 'debt', sign = debt ? -1 : 1, on = d => Store.balancesAt(d)[a.id] || { bal: 0, basis: 0 };
  let was = t ? { bal: Store.balanceBefore(t.id), basis: Store.isFirstValue(t.id) ? 0 : 1 } : on(U.today());
  const what = val ? '평가금액' : debt ? '갚을 금액' : '잔액';
  openSheet(val ? '평가금액 갱신' : '잔액 맞추기', `<p class="dim" style="margin:2px 0 14px">${val ? '증권사 앱에 보이는 금액을 그대로 적어 주세요. 달라진 금액은 이익이나 손실로 치지 않아요. 이익과 손실은 팔았을 때 ‘매도 기록’에 적어요.' : '실제 금액을 적으면 맞춰 드려요. 달라진 금액은 수입·지출에 넣지 않아요.'}</p>
    <div class="between" style="margin-bottom:10px"><span>지금 적혀 있는 ${what}</span><b class="num" id="v_was"></b></div>
    <div class="field" style="margin-top:0"><label for="v_amt">${val ? '새 평가금액' : '실제 ' + what}</label><div class="sfx"><input id="v_amt" class="num" inputmode="${val || debt ? modeOf(cur) : 'text'}" autocomplete="off" value="${t ? U.maskNumber(String(t.amount * sign || 0), true, true) : ''}"><span class="u">${unitOf(cur)}</span></div><p class="hint num" id="v_hint"></p></div>
    <div class="field"><label for="v_date">날짜</label><input type="date" id="v_date" value="${t ? t.date : U.today()}"></div>
    <div class="field"><label for="v_memo">메모</label><input id="v_memo" autocomplete="off" value="${t ? esc(t.memo) : ''}"></div>
    <div class="foot"><div class="row">${t ? '<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>' : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), el = q('#v_amt'), date = q('#v_date');
    const paint = () => {
      const v = U.unmask(el.value) * sign, d = v - was.bal, first = val && Math.abs(was.bal) < 1e-9 && Math.abs(was.basis) < 1e-9;
      q('#v_was').textContent = U.fx(was.bal * sign || 0, cur);
      q('#v_hint').textContent = !el.value ? '' : first ? '처음 적는 금액은 원금으로 봐요.' : `달라진 금액 ${d >= 0 ? '+' : ''}${U.fx(d, cur)}`;
    };
    bindAmount(el, { minus: () => !val, on: paint });
    date.onchange = () => { if (!t) { was = on(date.value || U.today()); paint(); } };
    q('[data-x="save"]').onclick = () => {
      if (!el.value.trim()) { toast('금액을 적어 주세요'); el.focus(); return; }
      const d = date.value || U.today(), p = { kind: mode, amount: U.unmask(el.value) * sign || 0, currency: cur, rate: t ? t.rate : Store.rateAt(cur, d) || 1, accountId: a.id, date: d, memo: q('#v_memo').value.trim(), categoryId: null, toAccountId: null };
      // 등록할 때 금액을 비워 둔 계좌에 돈을 넣은 적이 있으면, 늘어난 만큼이 값이 오른 것인지 원래 있던 돈인지 한 번만 물어본다
      const gap = p.amount - was.bal;
      if (!t && val && Store.unsure(a.id) && Math.abs(was.bal) > 1e-9 && gap > 0) {
        openSheet('원래 있던 돈인가요?', `<p class="lead" style="margin:6px 0 20px">넣은 돈보다 ${U.fx(gap, cur)} 많아요. 계좌를 등록하기 전부터 있던 돈이면 원금에 넣을게요.</p><div class="row"><button class="btn line" data-x="n">값이 올랐어요</button><button class="btn cta wood" data-x="y">원래 있었어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); saveTx(t, { ...p, base: true }); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); saveTx(t, p); }; });
        return;
      }
      saveTx(t, p);
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t) el.focus({ preventScroll: true });
  });
}

/* 환율 */
function ratesForm() {
  const used = Store.usedCurrencies(), list = [...used, ...Object.keys(CURRENCIES).filter(c => c !== 'KRW' && !used.includes(c))], up = Store.ratesUpdatedAt();
  openSheet('환율', `<p class="dim" style="margin:2px 0 6px">가끔 한 번씩만 고쳐도 외화 자산이 모두 다시 계산돼요.${up ? ` 마지막으로 고친 날은 ${U.fmtDate(up)}이에요.` : ''}</p>
    ${list.map(c => { const v = CURRENCIES[c], r = Store.rate(c); return `<div class="field" style="margin-top:12px"><label for="r_${c}">${v.name} ${v.per > 1 ? v.per : 1}${used.includes(c) ? ' (쓰는 중)' : ''}</label><div class="sfx"><input id="r_${c}" class="num" data-cur="${c}" inputmode="decimal" autocomplete="off" value="${r ? U.maskNumber(String(+(r * v.per).toFixed(2)), true) : ''}"><span class="u">원</span></div></div>`; }).join('')}
    <div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    U.$$('[data-cur]', box).forEach(el => bindAmount(el));
    box.querySelector('[data-x="save"]').onclick = () => {
      U.$$('[data-cur]', box).forEach(el => { const c = el.dataset.cur, v = U.unmask(el.value) / CURRENCIES[c].per; if (v > 0 && Math.abs(v - Store.rate(c)) > 1e-9) Store.setRate(c, v); });
      closeSheet(); render(); savedToast('환율을 저장했어요');
    };
  });
}

/* 카테고리 */
PAGES.cats = () => {
  const list = t => S.categories.filter(c => c.type === t).map(c => li('cat', `data-id="${esc(c.id)}"`, Icon.cat(c), esc(catName(c)), '')).join('');
  return subTop('카테고리') + `<div class="list" style="padding-top:12px"><div class="between"><h2 style="font-size:1.1875rem;font-weight:700">지출</h2><button class="lnk" data-act="catNew" data-v="expense">추가</button></div>${list('expense')}<div class="between" style="margin-top:22px"><h2 style="font-size:1.1875rem;font-weight:700">수입</h2><button class="lnk" data-act="catNew" data-v="income">추가</button></div>${list('income')}</div>`;
};
function categoryForm(id, type, then) {
  const c = id ? Store.category(id) : null, count = c ? S.txs.filter(t => t.categoryId === id).length : 0; let ic = c ? Icon.cat(c) : 'tag';
  openSheet(c ? '카테고리 고치기' : `${type === 'income' ? '수입' : '지출'} 카테고리 추가`, `<div class="field" style="margin-top:8px"><label for="c_name">이름</label><input id="c_name" autocomplete="off" placeholder="편의점" value="${c ? esc(c.name) : ''}"></div>
    <div class="field"><div class="lab">아이콘</div><div class="icons" id="c_ic">${Icon.PICK.map(k => `<button data-k="${k}" aria-label="아이콘 ${k}">${Icon.svg(k, 26)}</button>`).join('')}</div></div>
    <div class="foot"><div class="row">${c ? '<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>' : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const paint = () => U.$$('[data-k]', box).forEach(b => b.classList.toggle('on', b.dataset.k === ic)); paint();
    box.querySelector('#c_ic').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { ic = b.dataset.k; paint(); } };
    box.querySelector('[data-x="save"]').onclick = () => {
      const name = box.querySelector('#c_name').value.trim(); if (!name) { toast('이름을 적어 주세요'); return; }
      const x = c || { id: U.uid('c'), type: type || 'expense' }; Object.assign(x, { name, ic }); if (!c) S.categories.push(x);
      Store.save(true); closeSheet(); if (then) then(x); else render(); savedToast('저장했어요');
    };
    if (c) box.querySelector('[data-x="del"]').onclick = () => confirmSheet('카테고리를 지울까요?', count ? `${esc(catName(c))}로 적은 기록 ${U.comma(count)}건은 ‘카테고리 없음’으로 남아요.` : '이 카테고리로 적은 기록은 없어요.', () => { S.categories = S.categories.filter(x => x.id !== c.id); delete S.budgets[c.id]; Store.save(true); closeSheets(); render(); savedToast('지웠어요'); });
  });
}

/* 예산 */
function budgetForm() {
  const list = S.categories.filter(c => c.type === 'expense'), m = [1, 2, 3].map(i => periodRange('month', shiftPeriod('month', U.today(), -i))).map(x => Store.flow(x.from, x.to)).filter(f => f.expense > 0), avg = id => (m.length ? Math.round(U.sum(m.map(f => (id ? f.byCat[id] || 0 : f.expense))) / m.length / 1e3) * 1e3 : 0);
  const field = (id, label, v, a) => `<div class="field" style="margin-top:14px"><label for="${id}">${label}</label><div class="sfx"><input id="${id}" class="num" inputmode="numeric" autocomplete="off" value="${v ? U.comma(v) : ''}" placeholder="${a ? '평균 ' + U.comma(a) : '0'}"><span class="u">원</span></div></div>`;
  openSheet('예산', `${field('b_total', '한 달 예산', S.settings.budgetTotal, avg())}<p class="hint">카테고리는 정하고 싶은 것만 적어 주세요.</p>${list.map(c => field('b_' + esc(c.id), esc(catName(c)), S.budgets[c.id], avg(c.id))).join('')}<div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    U.$$('input', box).forEach(el => bindAmount(el, { decimal: false }));
    box.querySelector('[data-x="save"]').onclick = () => {
      const v = id => U.unmask(box.querySelector('#' + CSS.escape(id)).value), b = {}; list.forEach(c => { const x = v('b_' + c.id); if (x > 0) b[c.id] = x; });
      const cats = U.sum(Object.values(b)), total = v('b_total') || cats; S.settings.budgetTotal = total; S.budgets = b; Store.save(true); closeSheet(); render(); savedToast(cats > total ? '저장했어요. 카테고리 합이 한 달 예산보다 커요' : '저장했어요');
    };
  });
}

/* ============================================================ 고정 지출·수입 */
const FREQ = { month: '매달', week: '매주', year: '매년' };
const whenText = r => (r.freq === 'week' ? `매주 ${U.WD[r.weekday]}요일` : r.freq === 'year' ? `매년 ${r.month}월 ${r.day}일` : `매달 ${r.day >= 31 ? '마지막 날' : r.day + '일'}`);
PAGES.rules = () => {
  const t = U.today(), end = U.addDays(t, 400), next = r => Store.dueDates(r, U.addDays(t, 1), end)[0], list = S.recurring.slice().sort((a, b) => (b.on - a.on) || (a.day || 0) - (b.day || 0));
  const mon = k => U.sum(S.recurring.filter(r => r.on && r.kind === k).map(r => ruleKrw(r) * (r.freq === 'week' ? 52 / 12 : r.freq === 'year' ? 1 / 12 : 1)));
  return `${subTop('고정 지출·수입')}<div class="wood"><div class="two">${kv('한 달 고정 지출', won(mon('expense')))}${kv('한 달 고정 수입', won(mon('income')))}</div></div>
    <div class="panel" style="margin-top:0;border-radius:0">${list.length ? list.map(r => `<div class="set"><button class="t" data-act="rule" data-id="${esc(r.id)}">${esc(r.name)}<small>${whenText(r)}, ${won(ruleKrw(r))}</small><small>${!r.on ? '꺼 두었어요' : next(r) ? `다음 ${r.kind === 'income' ? '수입' : r.kind === 'transfer' ? '이체' : '지출'} ${U.fmtDate(next(r))}` : '끝났어요'}</small></button><button class="toggle ${r.on ? 'on' : ''}" role="switch" aria-checked="${!!r.on}" aria-label="${esc(r.name)}" data-act="ruleToggle" data-id="${esc(r.id)}"></button></div>`).join('') : '<p class="empty">월세, 통신비, 구독료, 급여처럼<br>정해진 날에 오가는 돈을 넣어 두세요.<br>그날이 되면 저절로 기록돼요.</p>'}
      <div class="push"><button class="btn cta wood" data-act="ruleNew">추가</button></div></div>`;
};
function ruleForm(id) {
  if (!S.accounts.some(a => !a.archived)) { accountForm(null, () => ruleForm(id)); return; }
  const r = id ? Store.rule(id) : null, t = U.today(), open = S.accounts.filter(a => !a.archived); let kind = r ? r.kind : 'expense', freq = r ? r.freq : 'month';
  const opts = (list, v) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join(''), days = Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? '마지막 날' : i + 1 + '일']), tabs = (id2, list) => `<div class="seg soft" role="group" id="${id2}">${list.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div>`;
  openSheet(r ? '고정 기록 고치기' : '고정 기록 추가', `${tabs('q_kind', [['expense', '지출'], ['income', '수입'], ['transfer', '이체']])}
    <div class="field"><label for="q_name">이름</label><input id="q_name" autocomplete="off" placeholder="월세" value="${r ? esc(r.name) : ''}"></div>
    <div class="field"><label for="q_amt">금액</label><div class="sfx"><input id="q_amt" class="num" autocomplete="off" value="${r ? U.maskNumber(String(r.amount), true) : ''}"><span class="u" id="q_unit"></span></div></div>
    <div class="field"><div class="lab">날짜</div>${tabs('q_freq', Object.entries(FREQ))}<div class="row" style="margin-top:8px"><select id="q_month" aria-label="달">${opts(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '월']), r ? r.month : +t.slice(5, 7))}</select><select id="q_day" aria-label="날">${opts(days, r ? r.day : +t.slice(8))}</select><select id="q_wd" aria-label="요일">${opts(U.WD.map((w, i) => [i, w + '요일']), r ? r.weekday : U.parse(t).getDay())}</select></div><p class="hint" id="q_hint"></p></div>
    <div class="field" id="q_catbox"><label for="q_cat">카테고리</label><select id="q_cat"></select></div>
    <div class="field"><label for="q_acct" id="q_acctl"></label><select id="q_acct">${accountsFor(r ? r.accountId : (open.find(a => a.type === 'cash') || open[0]).id)}</select></div>
    <div class="field" id="q_tobox"><label for="q_to">받는 계좌</label><select id="q_to"></select></div>
    <details class="more" ${r && r.end ? 'open' : ''}><summary>끝나는 날 정하기</summary><div class="field"><label for="q_end">마지막 날</label><input type="date" id="q_end" value="${r && r.end ? r.end : ''}"><p class="hint">비워 두면 끌 때까지 이어져요.</p></div></details>
    <div class="foot"><div class="row">${r ? '<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>' : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), amt = q('#q_amt'), acct = q('#q_acct'); let cat = r && r.categoryId;
    const val = () => ({ name: q('#q_name').value.trim(), kind, amount: U.unmask(amt.value), accountId: acct.value, toAccountId: kind === 'transfer' ? q('#q_to').value : null, categoryId: kind === 'transfer' ? null : q('#q_cat').value || null, freq, day: +q('#q_day').value, month: +q('#q_month').value, weekday: +q('#q_wd').value, start: r ? r.start : t, end: q('#q_end').value || null });
    const hint = () => { const d = Store.dueDates({ ...val(), start: null }, t, U.addDays(t, 400))[0]; q('#q_hint').textContent = !d ? '' : d === t && !r ? '오늘 것부터 기록해요.' : `다음은 ${U.fmtDate(d === t && r ? Store.dueDates({ ...val(), start: null }, U.addDays(t, 1), U.addDays(t, 400))[0] : d)}이에요.`; };
    const paint = () => {
      [['q_kind', kind], ['q_freq', freq]].forEach(([i, v]) => U.$$(`#${i} button`, box).forEach(b => { b.classList.toggle('on', b.dataset.k === v); b.setAttribute('aria-pressed', b.dataset.k === v); }));
      q('#q_month').hidden = freq !== 'year'; q('#q_day').hidden = freq === 'week'; q('#q_wd').hidden = freq !== 'week';
      const list = S.categories.filter(c => c.type === kind && c.id !== 'i_refund'); if (!list.some(c => c.id === cat)) cat = kind === 'income' ? 'i_salary' : 'c_home'; q('#q_catbox').hidden = kind === 'transfer'; q('#q_cat').innerHTML = opts(list.map(c => [esc(c.id), esc(catName(c))]), cat);
      q('#q_acctl').textContent = { expense: '출금 계좌', income: '입금 계좌', transfer: '보내는 계좌' }[kind]; q('#q_tobox').hidden = kind !== 'transfer';
      const same = Store.account(acct.value); q('#q_to').innerHTML = S.accounts.filter(a => !a.archived && a.id !== acct.value && same && a.currency === same.currency).map(a => `<option value="${esc(a.id)}" ${r && a.id === r.toAccountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
      const cur = same ? same.currency : 'KRW'; q('#q_unit').textContent = unitOf(cur); amt.inputMode = modeOf(cur); hint();
    };
    q('#q_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { kind = b.dataset.k; paint(); } }; q('#q_freq').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { freq = b.dataset.k; paint(); } };
    q('#q_cat').onchange = e => { cat = e.target.value; }; acct.onchange = paint; ['#q_day', '#q_month', '#q_wd'].forEach(s => { q(s).onchange = hint; }); bindAmount(amt);
    q('[data-x="save"]').onclick = () => {
      const v = val(); if (!v.name) { toast('이름을 적어 주세요'); q('#q_name').focus(); return; } if (!(v.amount > 0)) { toast('금액을 적어 주세요'); amt.focus(); return; }
      if (kind === 'transfer' && !v.toAccountId) { toast('통화가 같은 받는 계좌가 필요해요'); return; } if (v.end && v.end < t) { toast('마지막 날이 이미 지났어요'); return; }
      Store.saveRule(r ? { ...v, id: r.id } : v); closeSheet(); runDue(); render(); savedToast('저장했어요');
    };
    if (r) q('[data-x="del"]').onclick = () => confirmSheet('고정 기록을 지울까요?', '이미 기록된 것은 그대로 남고, 앞으로는 기록하지 않아요.', () => { Store.removeRule(r.id); closeSheets(); render(); savedToast('지웠어요'); });
    paint();
  });
}

/* 옛 환급 기록(수입)을 돈을 쓴 달의 지출에서 빼도록 옮긴다 */
PAGES.refunds = () => {
  const list = Store.txsIn('0000', '9999').filter(t => t.kind === 'income' && t.categoryId === 'i_refund'), cats = S.categories.filter(c => c.type === 'expense');
  return `${subTop('예전 환급 기록')}<div class="list" style="padding-top:14px"><p>지금은 수입으로 적혀 있어요. 돈을 쓴 달과 카테고리를 확인하고 옮기면, 그 달의 지출에서 빠져요. 통장 잔액은 바뀌지 않아요.</p>
    ${list.map(t => { const base = periodRange('month', t.date).from; return `<div class="refund" data-id="${esc(t.id)}"><div class="between" style="padding:16px 0 8px"><span>${U.fmtDate(t.date)}${t.memo ? `, ${esc(t.memo)}` : ''}</span><b class="num">${won(t.krw)}</b></div><div class="row"><select class="m" aria-label="돈을 쓴 달">${Array.from({ length: 13 }, (_, i) => U.addMonths(base, -i).slice(0, 7)).map((m, i) => `<option value="${m}" ${i === 1 ? 'selected' : ''}>${m.slice(0, 4)}년 ${+m.slice(5)}월</option>`).join('')}</select><select class="c" aria-label="카테고리">${cats.map(c => `<option value="${esc(c.id)}" ${c.id === 'c_trans' ? 'selected' : ''}>${esc(catName(c))}</option>`).join('')}</select></div></div>`; }).join('') || '<p class="empty">옮길 기록이 없어요.</p>'}
    <div class="row" style="padding-top:22px"><button class="btn line" data-act="refundsNo">그대로 두기</button>${list.length ? `<button class="btn cta wood" data-act="refundsYes">${list.length}건 옮기기</button>` : ''}</div></div>`;
};

/* ============================================================ 설정·백업·도움말 */
PAGES.settings = () => {
  const s = S.settings, pick = (k, label, list) => `<select data-set="${k}" aria-label="${label}">${list.map(([v, n]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const row = (t, c, d) => `<div class="set"><span class="t">${t}${d ? `<small>${d}</small>` : ''}</span>${c}</div>`, sel = (t, k, list) => row(t, pick(k, t, list)), tog = (t, k, d) => row(t, `<button class="toggle ${s[k] ? 'on' : ''}" role="switch" aria-checked="${!!s[k]}" aria-label="${t}" data-act="toggle" data-k="${k}"></button>`, d);
  const go1 = (t, act, right = '', cls = '') => `<button class="set ${cls}" data-act="${act}"><span class="t">${t}</span><span class="v">${right}</span>${Icon.svg('next', 18, 2.2)}</button>`, wood = WOODS.find(x => x[0] === s.wood) || WOODS[0];
  return `${subTop('설정')}<div class="list sets">
    <h2>화면</h2>${sel('글자 크기', 'fs', [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']])}${go1('나무 색', 'wood', wood[1])}${tog('금액 가리기', 'hideAmounts')}${tog('금액을 한글로 읽기', 'showKorean', '1만 2,000원')}
    <h2>달력</h2>${sel('한 달의 시작일', 'monthStartDay', Array.from({ length: 28 }, (_, i) => [i + 1, i + 1 + '일']))}${sel('한 주의 시작 요일', 'weekStart', U.WD.map((w, i) => [i, w + '요일']))}
    <h2>알림</h2>${sel('평가금액 갱신', 'reminderDays', [[7, '7일마다'], [14, '14일마다'], [30, '30일마다'], [60, '60일마다'], [90, '90일마다']])}${sel('백업', 'backupDays', [[7, '7일마다'], [14, '14일마다'], [30, '30일마다'], [0, '끄기']])}${go1('매일 저녁 9시 기록', 'ics', '휴대폰 달력에 넣기')}
    <h2>데이터</h2>${S.txs.length || S.accounts.length ? '' : go1('예시로 둘러보기', 'sample')}${go1('모두 지우고 처음부터', 'reset', '', 'red')}
    <p class="dim s15" style="padding:26px 0 8px;line-height:1.7">머니핏 ${APP_VERSION}<br>기록은 이 휴대폰에만 저장돼요.<br>글꼴: IBM Plex Sans KR (OFL)</p></div>`;
};
function woodSheet() {
  openSheet('나무 색', `<div class="woods">${WOODS.map(([k, n]) => `<button data-w="${k}" data-wood="${k}"><i class="wood"></i><i class="deep wood"></i><span>${n}</span></button>`).join('')}</div>`, box => {
    const paint = () => U.$$('[data-w]', box).forEach(b => { const on = b.dataset.w === (S.settings.wood || 'birch'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    U.$$('[data-w]', box).forEach(b => { b.onclick = () => { S.settings.wood = b.dataset.w; Store.save(true); render(); paint(); }; }); paint();
  });
}
PAGES.backup = () => {
  const s = S.settings, info = Store.snapshotInfo();
  return `${subTop('백업·복원')}<div class="list" style="padding-top:14px"><p>기록은 이 휴대폰에만 있어요. 휴대폰을 바꾸거나 잃어버릴 때를 위해 파일로 저장해 두세요.</p>
    <div class="between" style="padding:18px 0 14px"><span>마지막 백업</span><b>${s.lastBackup ? U.fmtDate(s.lastBackup) : '없음'}</b></div>
    <button class="btn cta wood" data-act="backup">백업 파일 저장</button><p class="hint" style="margin:8px 0 26px">클라우드¹나 나에게 보내는 메일에 두면 안전해요.<br>¹ 구글 드라이브, 아이클라우드처럼 인터넷에 파일을 보관하는 곳</p>
    <button class="btn line" style="width:100%" data-act="restore">백업 불러오기</button><p class="hint" style="margin-top:8px">예전 버전에서 저장한 파일도 불러올 수 있어요.</p>
    ${info ? `<button class="btn" style="width:100%;margin-top:22px" data-act="undoRestore">불러오기 전으로 되돌리기 (기록 ${U.comma(info.count)}건)</button>` : ''}
    <input type="file" id="file" accept="application/json,.json" hidden></div>`;
};
PAGES.help = () => {
  const q = (t, a, open) => `<details class="qa" ${open ? 'open' : ''}><summary>${t}</summary><p>${a}</p></details>`;
  return `${subTop('도움말')}<div class="list" style="padding-top:8px">
    ${q('홈 화면에 앱처럼 두려면?', `<b>아이폰</b>은 사파리에서 열고 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 골라 주세요.<br><b>안드로이드</b>는 크롬 오른쪽 위 메뉴에서 ‘홈 화면에 추가’를 골라 주세요. 인터넷이 끊겨도 열려요.${S.txs.length && inSafari() ? '<br><b>사파리에서 쓰던 기록은 홈 화면 앱으로 저절로 옮겨지지 않아요.</b> 먼저 백업 파일을 저장하고, 홈 화면에서 연 앱에서 불러와 주세요.' : ''}`, inSafari())}
    ${q('2.0에서 무엇이 달라졌나요?', '달력이 첫 화면이 됐고, 내역·예산·통계·자산을 나눴어요. 고정 지출·수입, 환급, 기록 찾기, 백업 알림이 새로 생겼어요. 전에 쓴 기록은 그대로 있어요.')}
    ${q('카드로 쓴 돈은 어떻게 적나요?', '계좌 종류에서 ‘카드 대금·빚’을 하나 만들고, 카드로 쓴 지출의 출금 계좌로 골라 주세요. 카드 대금이 빠져나간 날에는 통장에서 카드로 ‘이체’를 적으면 두 번 빠지지 않아요.')}
    ${q('교통비 환급은 어떻게 적나요?', '수입에서 ‘환급’을 고르고 돈을 쓴 달을 정해 주세요. 통장에는 받은 날 들어오고, 지출은 돈을 쓴 달에서 줄어요.')}
    ${q('주식은 매일 적어야 하나요?', '아니요. 가끔 자산에서 ‘평가금액 갱신’을 누르고 증권사 앱에 보이는 금액만 적어 주세요. 주식을 사려고 보낸 돈은 ‘이체’로 적어요.')}
    ${q('주식을 팔면 어떻게 적나요?', '자산에서 주식 계좌를 열고 ‘매도 기록’을 눌러 이익이나 손실을 적어 주세요. 통계에 따로 모여요. 수입·지출·순저축에는 들어가지 않고, 팔지 않은 주식의 값이 오르내린 것은 이익이나 손실로 치지 않아요.')}
    ${q('휴대폰을 바꾸려면?', '전체 메뉴의 백업·복원에서 파일을 저장하고, 새 휴대폰에서 그 파일을 불러와 주세요.')}</div>`;
};
async function saveBackup() {
  const name = `머니핏_백업_${U.today()}.json`, was = S.settings.lastBackup; S.settings.lastBackup = U.today(); S.settings.backupSnooze = null;
  const file = new File([Store.exportJSON()], name, { type: 'application/json' });
  try {
    if (navigator.maxTouchPoints > 1 && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else U.download(name, file);
  } catch (e) {
    if (e && e.name === 'AbortError') { S.settings.lastBackup = was; return; }       // 저장하지 않고 닫았다
    U.download(name, file);
  }
  Store.save(true); if (!Sheets.length) render(); toast('백업 파일을 저장했어요');
}
/* 백업 불러오기: 지금 기록과 파일을 나란히 보여주고 물어본 뒤에만 바꾼다 */
function restoreSheet(d, text) {
  const info = x => { const last = x.txs.reduce((m, t) => (t.date > m ? t.date : m), ''); return `기록 ${U.comma(x.txs.length)}건<br>계좌 ${x.accounts.length}개<br>마지막 기록<br>${last ? U.fmtDate(last) : '없음'}`; };
  const apply = async () => {
    try { if (S.txs.length || S.accounts.length) await Store.takeSnapshot(); } catch (e) { toast('지금 기록을 보관하지 못해 멈췄어요'); return; }
    Store.importJSON(text); S = Store.get();
    closeSheets(); boot(); savedToast('불러왔어요');
  };
  if (!S.txs.length && !S.accounts.length) { apply(); return; }
  openSheet('백업을 불러올까요?', `<div class="row" style="margin:6px 0 14px"><div class="note"><b>지금</b><br>${info(S)}</div><div class="note"><b>백업 파일</b><br>${info(d)}</div></div>
    <p class="lead" style="margin:0 0 18px">지금 기록이 백업 파일 내용으로 모두 바뀌어요.${S.txs.length > d.txs.length ? ' <b class="red">백업 파일의 기록이 더 적어요.</b> 옛날 파일이 아닌지 확인해 주세요.' : ''} 불러온 뒤에 한 번 되돌릴 수 있어요.</p>
    <div class="row"><button class="btn line" data-x="no">취소</button><button class="btn cta wood" data-x="yes">불러오기</button></div>`, box => { box.querySelector('[data-x="no"]').onclick = closeSheet; box.querySelector('[data-x="yes"]').onclick = apply; });
}
function saveICS() {
  const d = U.today().replace(/-/g, ''), ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//moneyfit//KO', 'BEGIN:VEVENT', `UID:moneyfit-daily-${d}`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T210000`, `DTEND:${d}T211000`, 'RRULE:FREQ=DAILY', 'SUMMARY:머니핏 기록하기', `DESCRIPTION:${location.href.split(/[?#]/)[0]}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:머니핏 기록하기', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  U.download('머니핏_매일알림.ics', new Blob([ics], { type: 'text/calendar' })); toast('받은 파일을 열어 달력에 추가해 주세요');
}

/* 달 고르기 */
function monthPicker() {
  let y = +periodRange('month', App.cursor).from.slice(0, 4);
  openSheet('달 고르기', '<div id="mp"></div>', box => {
    const cur = periodRange('month', App.cursor).from.slice(0, 7), has = new Set(S.txs.map(t => periodRange('month', t.date).from.slice(0, 7)));
    const paint = () => {
      box.querySelector('#mp').innerHTML = `<div class="between"><button class="ib" data-y="-1" aria-label="${y - 1}년">${Icon.svg('left', 24, 2.3)}</button><b style="font-size:1.25rem">${y}년</b><button class="ib" data-y="1" aria-label="${y + 1}년">${Icon.svg('right', 24, 2.3)}</button></div>
        <div class="months">${Array.from({ length: 12 }, (_, i) => { const m = `${y}-${U.pad(i + 1)}`; return `<button data-m="${m}" class="${m === cur ? 'on' : ''} ${has.has(m) ? '' : 'none'}">${i + 1}월</button>`; }).join('')}</div><button class="btn line" style="width:100%;margin-top:14px" data-now>이번 달로</button>`;
    };
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.y) { y += +b.dataset.y; paint(); return; }
      App.cursor = b.dataset.m ? `${b.dataset.m}-${U.pad(S.settings.monthStartDay || 1)}` : U.today(); if (!b.dataset.m) App.sel = U.today(); closeSheet(); render();
    }; paint();
  });
}

/* ============================================================ 내보내기 */
function exportForm() {
  const t = U.today(), ms = periodRange('month', t), pm = periodRange('month', shiftPeriod('month', t, -1)), ds = S.txs.map(x => x.date).sort();
  const P = [['이번 달', ms.from, ms.to], ['지난달', pm.from, pm.to], ['올해', U.yearStart(t), U.yearEnd(t)], ['작년', `${t.slice(0, 4) - 1}-01-01`, `${t.slice(0, 4) - 1}-12-31`], ['전체', ds[0] || ms.from, ds[ds.length - 1] || t]]; let fmt = 'xlsx';
  openSheet('내보내기', `<div class="field" style="margin-top:8px"><div class="lab">기간</div><div class="chips">${P.map((p, i) => `<button class="chip ${i ? '' : 'on'}" data-p="${i}">${p[0]}</button>`).join('')}</div><div class="row" style="margin-top:10px"><input type="date" id="e_from" aria-label="시작일" value="${ms.from}"><input type="date" id="e_to" aria-label="마지막 날" value="${ms.to}"></div></div>
    <div class="field"><div class="lab">파일</div><div class="seg soft" id="e_fmt"><button class="on" data-f="xlsx">엑셀</button><button data-f="csv">CSV</button></div><p class="hint">엑셀에는 요약, 거래 내역, 계좌, 카테고리, 월별 요약이 들어가요. CSV는 거래 내역만 담겨요.</p></div>
    <div class="foot"><button class="btn cta wood" data-x="go">파일 만들기</button></div>`, box => {
    const a = box.querySelector('#e_from'), b = box.querySelector('#e_to');
    U.$$('[data-p]', box).forEach(x => { x.onclick = () => { const p = P[+x.dataset.p]; a.value = p[1]; b.value = p[2]; U.$$('[data-p]', box).forEach(y => y.classList.toggle('on', y === x)); }; });
    U.$$('[data-f]', box).forEach(x => { x.onclick = () => { fmt = x.dataset.f; U.$$('[data-f]', box).forEach(y => y.classList.toggle('on', y === x)); }; });
    box.querySelector('[data-x="go"]').onclick = () => { if (!a.value || !b.value || a.value > b.value) { toast('기간을 확인해 주세요'); return; } doExport(a.value, b.value, fmt); };
  });
}
function buildExportRows(from, to) {
  const KIND = { expense: '지출', income: '수입', transfer: '이체', refund: '환급', sell: '매도손익', valuation: '평가갱신', adjust: '잔액보정' };
  const txRows = [['날짜', '요일', '구분', '카테고리', '계좌', '상대 계좌', '금액', '통화', '적용환율', '원화 금액', '메모']];
  Store.txsIn(from, to).slice().reverse().forEach(t => {
    const a = Store.account(t.accountId), b = Store.account(t.toAccountId), c = Store.category(t.categoryId);
    txRows.push([t.date, U.weekday(t.date), KIND[t.kind] || t.kind, c ? c.name : '', a ? a.name : '', b ? b.name : '', t.amount, t.currency || 'KRW', +(t.rate || 1), Math.round(t.krw || 0), (t.memo || '') + (t.kind === 'refund' ? `${t.memo ? ' ' : ''}(${t.refMonth} 지출에서 뺌)` : '')]);
  });
  const st = Store.balancesAt(to), accRows = [['계좌', '기관', '종류', '통화', '잔액(통화)', '적용환율', '원화 환산', '원금', '원금과의 차이(원)', '판 손익(통화)', '합계 포함']];
  S.accounts.forEach(a => {
    const s = st[a.id] || { bal: 0, basis: 0, gain: 0 }, r = Store.rateAt(a.currency, to);
    accRows.push([a.name + (a.archived ? ' (숨김)' : ''), a.bank || '', (ACCT_TYPES[a.type] || {}).name || a.type, a.currency, +s.bal.toFixed(2), +r.toFixed(4), Math.round(s.bal * r), +s.basis.toFixed(2), Math.round(s.gain * r), +(s.sold || 0).toFixed(2), a.include === false ? '제외' : '포함']);
  });
  const f = Store.flow(from, to), counts = {}, catRows = [['카테고리', '구분', '건수', '합계(원)', '비중(%)']], known = new Set(S.categories.map(c => c.id));
  Store.txsIn(from, to).forEach(t => { if (t.categoryId) counts[t.categoryId] = (counts[t.categoryId] || 0) + 1; });
  S.categories.forEach(c => { const v = f.byCat[c.id] || 0; if (!v) return; const base = c.type === 'expense' ? f.expense : f.income; catRows.push([c.name, c.type === 'expense' ? '지출' : '수입', counts[c.id] || 0, Math.round(v), base ? +(v / base * 100).toFixed(1) : 0]); });
  [['expense', '지출'], ['income', '수입']].forEach(([k, n]) => noCategory(f, k).forEach(x => catRows.push([x.label, n, Store.txsIn(from, to).filter(t => t.kind === k && !known.has(t.categoryId)).length, Math.round(x.value), f[k] ? +(x.value / f[k] * 100).toFixed(1) : 0])));
  const monthRows = [['월', '수입', '지출', '순저축', '저축률(%)', '월말 총자산']];
  for (let m = U.monthStart(from), g = 0; m <= to && g < 600; m = U.addMonths(m, 1), g++) {
    const a = m < from ? from : m, me = U.monthEnd(m) > to ? to : U.monthEnd(m), mf = Store.flow(a, me);
    monthRows.push([m.slice(0, 7), Math.round(mf.income), Math.round(mf.expense), Math.round(mf.net), mf.income ? +(mf.net / mf.income * 100).toFixed(1) : 0, Math.round(Store.totalKRWAt(me).total)]);
  }
  const s0 = Store.totalKRWAt(U.addDays(from, -1)).total, s1 = Store.totalKRWAt(to).total, w = Store.breakdown(from, to), sold = Store.sales(from, to);
  const sumRows = [['항목', '값'], ['기간', `${from} ~ ${to}`], ['총수입(원)', Math.round(f.income)], ['총지출(원)', Math.round(f.expense)], ['지출에서 뺀 환급(원)', Math.round(f.refund)], ['순저축(원)', Math.round(f.net)], ['저축률(%)', f.income ? +(f.net / f.income * 100).toFixed(1) : 0], ['주식 매도 이익(원)', Math.round(sold.win)], ['주식 매도 손실(원)', Math.round(sold.lose)], ['주식 금액 변동(원)', Math.round(w.valuation)], ['환율 변동(원)', Math.round(w.fx)], ['기초 총자산(원)', Math.round(s0)], ['기말 총자산(원)', Math.round(s1)], ['자산 증감(원)', Math.round(s1 - s0)], ['내보낸 날짜', U.today()]];
  return { txRows, accRows, catRows, monthRows, sumRows };
}
function doExport(from, to, fmt) {
  const r = buildExportRows(from, to), name = `머니핏_${from}_${to}`;
  if (fmt === 'csv') U.download(name + '.csv', XLSX.csv(r.txRows));
  else U.download(name + '.xlsx', XLSX.build([{ name: '요약', rows: r.sumRows, widths: [22, 24] }, { name: '거래내역', rows: r.txRows, widths: [12, 6, 8, 14, 20, 20, 13, 7, 10, 13, 24] }, { name: '계좌현황', rows: r.accRows, widths: [22, 14, 12, 7, 14, 10, 14, 14, 18, 14, 10] }, { name: '카테고리요약', rows: r.catRows, widths: [16, 7, 7, 14, 10] }, { name: '월별요약', rows: r.monthRows, widths: [10, 14, 14, 14, 11, 16] }]));
  closeSheet(); toast('파일을 저장했어요');
}

/* 예시 데이터 */
function loadSample() {
  Store.reset(); S = Store.get(); const A = o => Store.addAccount({ openingDate: U.addDays(U.today(), -200), ...o }).id, t = U.today(); let seed = 11; const R = n => { seed = seed * 16807 % 2147483647; return seed % n; };
  const live = A({ name: '생활비 통장', bank: '카카오뱅크', type: 'cash', opening: 640000 }), pay = A({ name: '급여 통장', bank: '국민은행', type: 'cash', opening: 1250000 }), save = A({ name: '비상금 적금', bank: '농협', type: 'save', opening: 2200000 }), stock = A({ name: '해외 주식', bank: '토스증권', type: 'invest', currency: 'USD', opening: 5800, openingBasis: 5800 }), card = A({ name: '카드 대금', bank: '현대카드', type: 'debt', opening: -130000 });
  Store.setRate('USD', 1385);
  const add = (date, kind, amount, categoryId, accountId, memo, x = {}) => { const cur = Store.account(accountId).currency; Store.addTx({ date, kind, amount, categoryId, accountId, memo, currency: cur, rate: Store.rate(cur), ...x }); };
  const M = [['c_food', [8000, 9500, 12000, 16500], ['점심', '저녁 도시락', '장보기']], ['c_food', [4500, 7800], ['김밥', '편의점']], ['c_cafe', [4800, 4800, 3200], ['커피']], ['c_trans', [1550, 1550, 1550], ['지하철']], ['c_life', [12800, 7900], ['생필품']], ['c_fun', [14000, 17000], ['영화', '책']], ['c_shop', [39000, 28000], ['옷']], ['c_health', [6000], ['약국']]];
  for (let i = 180; i >= 0; i--) {
    const d = U.addDays(t, -i), n = 1 + R(3), dd = +d.slice(8);
    for (let j = 0; j < n; j++) { const m = M[j === 0 ? R(2) : R(M.length)]; add(d, 'expense', m[1][R(m[1].length)], m[0], R(100) < 30 ? card : live, m[2][R(m[2].length)]); }
    if (dd === 25) { add(d, 'income', 2850000, 'i_salary', pay, '월급'); add(d, 'transfer', 500000, null, pay, '저축', { toAccountId: save }); add(d, 'transfer', 900000, null, pay, '생활비', { toAccountId: live }); add(d, 'expense', 550000, 'c_home', pay, '월세'); }
    if (dd === 14) { const b = -Store.balancesAt(d)[card].bal; if (b > 0) add(d, 'transfer', b, null, pay, '카드 대금', { toAccountId: card }); }
    if (dd === 17 && i > 28 && i < 62) add(d, 'sell', 180, null, stock, '애플');
    if (dd === 10) { add(d, 'refund', 14000 + R(5) * 700, 'c_trans', live, '교통비 환급', { refMonth: U.addMonths(U.monthStart(d), -1).slice(0, 7) }); add(d, 'valuation', Math.round(5800 * (1 + (180 - i) / 1500 + (R(7) - 2) / 100)), null, stock, ''); }
  }
  Store.saveRule({ name: '통신비', kind: 'expense', amount: 42000, accountId: live, categoryId: 'c_home', freq: 'month', day: Math.min(28, +U.addDays(t, 3).slice(8)), start: U.addDays(t, 1) });
  Store.saveRule({ name: '월세', kind: 'expense', amount: 550000, accountId: pay, categoryId: 'c_home', freq: 'month', day: 25, start: U.addDays(t, 1) });
  S.settings.budgetTotal = 1600000; S.budgets = { c_food: 420000, c_cafe: 60000, c_shop: 80000, c_trans: 40000 }; S.settings.sample = true;
  Store.save(true); boot(); savedToast('예시 기록을 넣었어요');
}

/* ============================================================ 처음 켰을 때 */
PAGES.start = () => `<div class="top wood hello"><img src="icons/icon-192.png" width="76" height="76" alt=""><h1>내 돈이 얼마나 있고<br>얼마를 써도 되는지</h1><p>쓴 돈을 적으면 잔액과 예산, 총자산이 저절로 맞춰져요. 기록은 이 휴대폰에만 저장돼요.</p></div>
    <div class="panel" style="margin-top:0;border-radius:0">${inSafari() ? '<p class="note" style="margin-top:12px">시작하기 전에 공유 버튼을 눌러 <b>홈 화면에 추가</b>해 주세요. 사파리에서만 쓰면 오래 안 열었을 때 기록이 지워질 수 있어요.</p>' : ''}
      <div class="push"><button class="btn cta wood" data-act="begin">통장 등록하고 시작</button><button class="btn line" style="width:100%;margin-top:10px" data-act="page" data-v="backup">백업 불러오기</button><button class="lnk mid" data-act="sample">예시로 둘러보기</button></div></div>`;

Object.assign(ACTIONS, {
  begin: () => { home('cal'); accountForm(null, () => txForm()); },
  acctEdit: el => accountForm(el.dataset.id), value: el => valuationForm(el.dataset.id), adjust: el => valuationForm(el.dataset.id, null, 'adjust'), sell: el => sellForm(el.dataset.id), wood: () => woodSheet(), addTo: el => txForm({ accountId: el.dataset.id }),
  unhide: el => { Store.updateAccount(el.dataset.id, { archived: false }); render(); savedToast('다시 꺼냈어요'); },
  acctMore: () => { const p = App.pages[App.pages.length - 1]; p.max = (p.max || 30) + 100; render(); },
  cat: el => categoryForm(el.dataset.id), catNew: el => categoryForm(null, el.dataset.v),
  ruleNew: () => ruleForm(), ruleToggle: el => { const r = Store.rule(el.dataset.id); Store.toggleRule(r.id, !r.on); runDue(); render(); },
  refundsNo: () => { S.settings.refundAsked = true; Store.save(true); goBack(); },
  refundsYes: () => {
    U.$$('.refund').forEach(b => Store.updateTx(b.dataset.id, { kind: 'refund', refMonth: b.querySelector('.m').value, categoryId: b.querySelector('.c').value }));
    S.settings.refundAsked = true; Store.save(true); goBack(); savedToast('지출에서 뺐어요');
  },
  toggle: el => { const k = el.dataset.k; S.settings[k] = !S.settings[k]; Store.save(true); render(); },
  ics: () => saveICS(), restore: () => $('#file').click(),
  undoRestore: () => confirmSheet('되돌릴까요?', '백업을 불러오기 전 상태로 돌아가요. 불러온 뒤에 쓴 기록은 사라져요.', async () => { try { await Store.restoreSnapshot(); boot(); toast('되돌렸어요'); } catch (e) { /* 실패 안내는 onSaveError */ } }, '되돌리기', false),
  sample: () => { if (S.txs.length || S.accounts.length) { toast('지금 기록이 있어서 예시를 넣을 수 없어요'); return; } loadSample(); },
  reset: () => confirmSheet('모두 지울까요?', '기록과 계좌가 모두 사라지고 되돌릴 수 없어요. 먼저 백업해 두세요.', () => { Store.reset(); boot(); savedToast('모두 지웠어요'); }, '모두 지우기'),
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set) { S.settings[el.dataset.set] = el.dataset.set === 'fs' ? el.value : Number(el.value); Store.save(true); render(); }
  if (el.id === 'file' && el.files && el.files[0]) {
    const fr = new FileReader(); fr.onload = () => { let d; try { d = Store.parseBackup(fr.result); } catch (err) { toast('머니핏 백업 파일이 아니에요'); return; } restoreSheet(d, fr.result); };
    fr.readAsText(el.files[0]); el.value = '';
  }
});
