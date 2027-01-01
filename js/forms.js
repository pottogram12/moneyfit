/* ===== 입력 화면과 관리 화면 ===== */

/* 금액 입력칸: 쉼표를 넣어 주고 커서 자리를 지킨다 */
function bindAmount(el, opt = {}) {
  el.addEventListener('input', () => {
    const p = el.selectionStart, n = el.value.length; el.value = U.maskNumber(el.value, opt.decimal !== false, opt.minus && opt.minus());
    const at = Math.max(0, p + el.value.length - n); try { el.setSelectionRange(at, at); } catch (e) { /* 무시 */ }
    if (opt.on) opt.on();
  });
}
// 받는 쪽으로 다른 장부의 계좌도 고를 수 있다. 값은 'book:장부:계좌'
const otherAccounts = on => Object.entries(Store.others()).map(([id, d]) => { const list = d.accounts.filter(a => !a.archived), n = Store.bookOf(id); return n && list.length ? $t`<optgroup label="${esc(n.name)} 장부">${list.map(a => { const v = `book:${id}:${a.id}`; return `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(a.name)}${a.currency !== U.base() ? ` (${a.currency})` : ''}</option>`; }).join('')}</optgroup>` : ''; }).join('');
const farOf = v => { const m = /^book:([^:]+):(.+)$/.exec(v || ''), d = m && Store.others()[m[1]], a = d && d.accounts.find(x => x.id === m[2]); return a ? { book: m[1], a } : null; };
const unitOf = c => (c === 'KRW' ? $t('원') : c);
// 금액 아래의 더하는 단추. 원은 천·만으로, 다른 화폐는 비슷한 크기로
const plusOf = c => (c === 'KRW' ? [[1e3, $t('+1천')], [5e3, $t('+5천')], [1e4, $t('+1만')], [5e4, $t('+5만')]] : [1e3, 5e3, 1e4, 5e4].map(v => { const x = +(v * U.scale(c)).toFixed(2); return [x, '+' + (x < 1e4 ? U.comma(x) : U.short(x))]; }));
const modeOf = c => ((CURRENCIES[c] || {}).digits ? 'decimal' : 'numeric');
const accountsFor = (sel, no) => {
  const list = S.accounts.filter(a => (!a.archived || a.id === sel) && a.id !== no), lost = sel && !Store.account(sel) ? $t`<option value="${esc(sel)}" selected>지운 계좌</option>` : '';
  return lost + list.map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}${a.currency !== U.base() ? ` (${a.currency})` : ''}${a.archived ? $t(' (숨김)') : ''}</option>`).join('');
};
const dateLink = (id, value, text) => $t`<label class="lnk pickdate">${text}<input type="date" id="${id}" value="${value}" aria-label="날짜"></label>`;
function bindDate(el, on) { el.addEventListener('change', on); }

/* ============================================================ 지출·수입·이체 기록 */
// 이체의 수수료를 누르면 그 이체를 연다
function openTx(id) { let t = Store.tx(id); if (!t) return; const up = t.feeOf && Store.tx(t.feeOf); if (up && up.kind === 'transfer') t = up; if ((t.sid && t.kind !== 'income') || t.kind === 'price') openStockTx(t); else if (t.kind === 'sell') sellForm(t.accountId, t); else if (t.kind === 'move') (t.peer ? moveForm : awayForm)(t); else if (t.kind === 'valuation' || t.kind === 'adjust') valuationForm(t.accountId, t); else txForm({ id: t.id }); }
// 수수료는 현금 쪽 계좌에서 빠진다: 살 때는 보내는 계좌, 팔 때는 받는 계좌
const feePayer = (from, to) => (from && to && isInvest(from) && !isInvest(to) ? to : from);
const NO_TO = $t('<option value="">옮길 다른 계좌가 없어요</option>');
function txForm(opt = {}) {
  const t = opt.id ? Store.tx(opt.id) : null, open = S.accounts.filter(a => !a.archived);
  if (!t && !open.length) { needAccount(true); return; }
  if (!t && opt.asset) opt = { ...opt, accountId: opt.asset, way: opt.kind === 'income' ? 'ain' : 'aout' };
  let recent, uses, past;             // 최근에 적은 순서, 카테고리마다 적은 횟수, 이름으로 카테고리를 고를 때 쓰는 표
  const load = () => {
    const since = U.addDays(U.today(), -120); recent = S.txs.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).filter(x => !x.rid && !x.feeOf); uses = {}; past = {};
    recent.forEach(x => { if (x.date >= since && x.categoryId) uses[x.categoryId] = (uses[x.categoryId] || 0) + 1; });
  };
  load();
  // 마지막으로 쓴 계좌. 그 계좌에서 이 방식으로 적을 수 있을 때만 (주식 계좌의 배당은 '수입'의 계좌로 치지 않는다)
  const lastAcct = k => { const can = a => a && !a.archived && waysOf(a).some(w => w.k === k), x = recent.find(x => x.kind === k && !x.asset && can(Store.account(x.accountId))); return opt.accountId || (x ? x.accountId : (open.find(a => a.type === 'cash') || open.find(can) || open[0]).id); };
  // 많이 쓴 것부터. 만든 지 한 달이 안 된 카테고리는 아직 쓴 적이 없어도 바로 앞 카테고리 옆에 둔다
  const catsOf = type => { let was = 0; const fresh = U.addDays(U.today(), -31); return S.categories.filter(c => c.type === type && c.id !== 'i_refund').map((c, i) => { const n = uses[c.id] || 0; return { c, i, n: (was = !n && c.at > fresh ? was : n) }; }).sort((a, b) => (byHandOrder(type) ? 0 : b.n - a.n) || a.i - b.i).map(x => x.c); };

  // home: 맨 위에서 고른 계좌, way: 그 계좌에서 적는 방식 (ways.js)
  const side = t ? sideOf(t) : null;
  let home = side ? side.home : t ? t.accountId : lastAcct(opt.kind || 'expense'), own = !!opt.accountId || !!side, chosen = own;
  const list = () => (!t ? waysOf(Store.account(home), own) : own ? editWays(Store.account(home)) : WAYS.cash), wayOf = (k, kind) => { const l = list(); return l.find(w => w.k === k) || l.find(w => w.kind === (kind || k)) || l[0]; };
  let way = wayOf(side ? side.k : t ? (t.kind === 'refund' ? 'income' : t.kind) : opt.way || opt.kind || 'expense');
  if (way.form) { way.form(Store.account(home), { date: opt.date, still: opt.still }); return; }
  let kind = way.kind, cat = t ? t.categoryId : null, picked = !!t, all = false;
  let chip = '', sums = [], auto = false, guessed = false, savedAt = -1e9;       // 고른 이름, 그 이름으로 자주 적은 금액, 금액을 이름에서 채웠는지, 이어서 저장한 때
  let back = !!way.back || !!t && (t.kind === 'refund' || (t.kind === 'income' && t.categoryId === 'i_refund')), take = !t || t.kind === 'refund';       // 환급인지, 지출에서 뺄지
  const feeWas = t && t.kind === 'transfer' ? Store.feeOf(t.id) : null;
  const flip = !!t && way.dir === 'in' && t.toAmount != null;      // 받은 쪽에서 보면 받은 금액이 큰 금액이다
  const html = $t`<div class="rec">${recTop('f_date', t ? t.date : opt.date || U.today())}
    <div class="blk"><div class="seg" role="group" id="f_kind"></div>
      <div class="amt"><div class="between">${whoSelect('f_acct', '')}<span class="hint num" id="f_hint"></span>${t ? '' : $t('<button class="lnk" id="f_sms">문자 붙여넣기</button>')}</div><div class="in"><input id="f_amt" class="num" autocomplete="off" enterkeyhint="next" value="${t ? U.maskNumber(String(flip ? t.toAmount : t.amount), true) : opt.amount ? U.comma(opt.amount) : ''}"><span class="u" id="f_unit"></span></div>
        <div id="f_freq" role="group" aria-label="즐겨찾기"></div><div id="f_quick"></div>
        <div id="f_feebox"><div class="between"><label for="f_fee" id="f_feel"></label><div class="sfx"><input id="f_fee" class="num" autocomplete="off" enterkeyhint="next" placeholder="없으면 비워 두기" value="${feeWas ? U.maskNumber(String(feeWas.amount), true) : ''}"><span class="u" id="f_feeu"></span></div></div><p class="hint num" id="f_feeh"></p></div></div></div>
    <div class="blk recb">
      <div id="f_tobox"><label class="lab" for="f_to" id="f_tol"></label><select id="f_to"></select><dl class="way num" id="f_way"></dl></div>
      <div class="field" id="f_toamtbox"><label for="f_toamt" id="f_toamtl">받는 금액</label><div class="sfx"><input id="f_toamt" class="num" inputmode="decimal" value="${t && t.toAmount != null ? U.maskNumber(String(flip ? t.amount : t.toAmount), true) : ''}"><span class="u" id="f_tounit"></span></div><p class="hint">비워 두면 적어 둔 환율로 계산해요.</p></div>
      <div class="field" id="f_memobox"><div class="between memol"><label for="f_memo">메모</label><button class="lnk" id="f_fav" hidden></button></div><input id="f_memo" autocomplete="off" enterkeyhint="done" value="${t ? esc(t.memo) : ''}"></div>
      <div id="f_sug" role="group" aria-label="비슷한 이름"></div>
      <div id="f_catbox"><div class="lab">카테고리</div><div class="cats" id="f_cats"></div></div>
      <div id="f_backbox" class="note" style="margin-top:12px"></div>
      ${assetField('f_asset', t ? t.asset : opt.asset)}</div>
    <div class="foot"><div class="row">${t ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : $t('<button class="btn line more" data-x="more" aria-label="저장하고 하나 더">하나 더</button>')}<button class="btn cta wood num" data-x="save"></button></div></div></div>`;

  openSheet(t ? $t('기록 고치기') : $t('기록'), html, box => {
    const q = s => box.querySelector(s), amt = q('#f_amt'), date = q('#f_date'), acct = q('#f_acct'), to = q('#f_to'), toAmt = q('#f_toamt'), memo = q('#f_memo'), fee = q('#f_fee');
    // 돈이 나간 계좌와 들어온 계좌. 주식 계좌에서 '매수'를 적으면 나간 곳은 고른 통장이다
    const src = () => (way.dir === 'in' || way.via ? to.value : acct.value), dst = () => (way.dir === 'in' ? acct.value : to.value), other = () => kind === 'transfer' || !!way.via, special = () => own || !plain(Store.account(home));
    const curOf = id => { const f = farOf(id), a = f ? f.a : Store.account(id === AWAY ? home : id); return a ? a.currency : (t && t.currency) || U.base(); };
    // 상대 계좌: 지난번에 이 계좌와 주고받은 곳, 없으면 통화가 같은 통장
    const lastOther = () => {
      const h = Store.account(home) || {}, x = way.via ? recent.find(x => x.asset === home && x.kind === kind) : recent.find(x => x.kind === 'transfer' && (way.dir === 'in' ? x.toAccountId : x.accountId) === home), v = way.via ? (x || {}).accountId || (h.bond || {}).to : (x || {})[way.dir === 'in' ? 'accountId' : 'toAccountId'], cash = open.filter(a => a.type === 'cash' && a.id !== home);
      return v && Store.account(v) && !Store.account(v).archived ? v : !special() ? undefined : (cash.find(a => a.currency === h.currency) || cash[0] || open.find(a => a.id !== home && plain(a)) || { id: AWAY }).id;
    };
    // 큰 금액 칸은 맨 위에서 고른 계좌의 통화로 적는다. 원화 통장으로 미국 주식을 사면 달러가 큰 금액이고, 통장에서 나간 원화는 따로 적는다
    const mainCur = () => curOf(way.dir ? home : src()), sideCur = () => curOf(kind === 'transfer' ? to.value : src());
    const near = (v, from, into) => (v && Store.rate(from) && Store.rate(into) ? +(v * Store.rate(from) / Store.rate(into)).toFixed(CURRENCIES[into].digits) : 0);
    const both = () => { const m = U.unmask(amt.value), c = mainCur(), sc = sideCur(), o = c === sc ? m : U.unmask(toAmt.value) || near(m, c, sc); return way.dir === 'in' ? [o, m] : [m, o]; };       // [나간 금액, 들어온 금액]
    const fillTo = v => {
      const far = /^book:/.test(v || ''), away = special() && !t && way.dir ? $t`<option value="${AWAY}" ${v === AWAY ? 'selected' : ''}>${AWAY_NAME}</option>` : '';
      to.innerHTML = accountsFor(far || v === AWAY ? null : v, home) + (t || way.dir !== 'out' ? '' : otherAccounts(v)) + away || NO_TO;
    };
    const fillAcct = () => { acct.innerHTML = t ? accountsFor(home) : accountsBy(home); acct.value = home; }; fillAcct(); fillTo(!t ? lastOther() : way.dir === 'in' || way.via ? t.accountId : t.toAccountId);
    const sel = (id, list, v) => `<select id="${id}">${list.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    // 환급: 어떤 지출을 돌려받았는지 고르면 달과 카테고리가 따라온다. 고르지 않으면 이번 달이고, 같은 메모로 적은 환급이 있으면 그때처럼 한다
    let backMonth = t && t.refMonth ? t.refMonth : null, backCat = t && t.kind === 'refund' ? t.categoryId : null, backTx = '';
    const monthOf = d => periodRange('month', d).from, isSpent = x => x.kind === 'expense' && (Store.category(x.categoryId) || {}).type === 'expense';
    function backGuess(base) {
      const m = memo.value.trim(), x = m && recent.find(x => x.kind === 'refund' && x.memo === m && x.refMonth && Store.category(x.categoryId));
      if (x) { const [y1, m1] = monthOf(x.date).split('-').map(Number), [y2, m2] = x.refMonth.split('-').map(Number); return [U.addMonths(base, -Math.max(0, (y1 - y2) * 12 + m1 - m2)).slice(0, 7), x.categoryId]; }
      const e = recent.find(isSpent) || {}; return [base.slice(0, 7), e.categoryId || (S.categories.find(c => c.type === 'expense') || {}).id];
    }
    function paintBack() {
      const on = kind === 'income' && back; q('#f_backbox').hidden = !on; if (!on) return;
      const d = date.value || U.today(), base = monthOf(d), g = backGuess(base), m = backMonth || g[0], c = backCat || g[1], v = mainCur() === U.base() ? U.unmask(amt.value) : 0;
      const months = Array.from({ length: 13 }, (_, i) => U.addMonths(base, -i).slice(0, 7)); if (!months.includes(m)) months.push(m);
      const spent = Store.txsIn(U.addMonths(base, -2), d).filter(x => isSpent(x) && (x.id === backTx || (x.krw || 0) >= v)).slice(0, 40);
      const mon = x => `${x.slice(0, 4) !== d.slice(0, 4) ? $t`${x.slice(0, 4)}년 ` : ''}${$t`${+x.slice(5)}월`}`;
      q('#f_backbox').innerHTML = $t`<div class="between"><span><b>돈을 쓴 달의 지출에서 빼기</b></span><button class="toggle ${take ? 'on' : ''}" id="f_take" role="switch" aria-checked="${take}" aria-label="돈을 쓴 달의 지출에서 빼기"></button></div>${take ? $t`${spent.length ? `<div style="margin-top:10px">${sel('f_bx', [['', $t('돌려받은 지출 고르기')], ...spent.map(x => [x.id, `${U.fmtDateShort(x.date)} ${x.memo || catName(Store.category(x.categoryId))} ${won(x.krw)}`])], backTx)}</div>` : ''}<div class="row" style="margin-top:10px">${sel('f_bm', months.map(x => [x, mon(x)]), m)}${sel('f_bc', S.categories.filter(c => c.type === 'expense').map(c => [c.id, catName(c)]), c)}</div><p class="hint">통장에는 받은 날 들어오고, ${mon(m)} ${esc(catName(Store.category(c)))} 지출이 줄어요.</p>` : $t('<p class="hint">수입으로 적어요.</p>')}`;
      q('#f_take').onclick = () => { take = !take; paintBack(); };
      if (!take) return;
      q('#f_bm').setAttribute('aria-label', $t('돈을 쓴 달')); q('#f_bc').setAttribute('aria-label', $t('돈을 쓴 카테고리'));
      q('#f_bm').onchange = e => { backMonth = e.target.value; backTx = ''; paintBack(); }; q('#f_bc').onchange = e => { backCat = e.target.value; backTx = ''; paintBack(); };
      if (q('#f_bx')) { q('#f_bx').setAttribute('aria-label', $t('돌려받은 지출')); q('#f_bx').onchange = e => { const x = Store.tx(e.target.value); backTx = x ? x.id : ''; backMonth = x ? monthOf(x.date).slice(0, 7) : null; backCat = x ? x.categoryId : null; paintBack(); }; }
    }
    function paintCats() {
      q('#f_catbox').hidden = kind === 'transfer' || !!way.cat || !!way.back; if (q('#f_catbox').hidden) { paintBack(); return; }
      const list = catsOf(kind), tiles = list.map(c => [c.id, Icon.cat(c), catName(c)]);
      if (kind === 'income') tiles.splice(Math.min(3, tiles.length), 0, ['__back', 'back', $t('환급')]);
      if (!(kind === 'income' && back) && !list.some(c => c.id === cat)) { cat = list.length ? list[0].id : null; }
      const cur = kind === 'income' && back ? '__back' : cat; let show = tiles;
      if (!all && tiles.length > 9) { show = tiles.slice(0, 8); const x = tiles.find(i => i[0] === cur); if (x && !show.includes(x)) show[7] = x; }
      q('#f_cats').innerHTML = show.map(([id, ic, n]) => `<button class="${id === cur ? 'on' : ''}" data-c="${esc(id)}" aria-pressed="${id === cur}">${Icon.chip(ic)}<span>${esc(n)}</span></button>`).join('') + (all || tiles.length <= 9 ? $t`<button data-c="__new">${Icon.chip('plus')}<span>추가</span></button>` : $t`<button data-c="__all">${Icon.chip('more')}<span>더 보기</span></button>`);
      paintBack();
    }
    // 즐겨찾기한 이름은 금액 아래에(자판이 올라와도 보이게), 메모를 치는 동안 비슷한 이름은 메모 아래에. 고르면 메모, 카테고리, 계좌가 채워진다
    const nameChips = (at, list) => {
      const was = at.firstChild ? at.firstChild.scrollLeft : 0;       // 옆으로 밀어 둔 자리를 지킨다
      at.innerHTML = `<div class="freq">${list.map((x, i) => `<button class="chip ${chip && x.name === chip ? 'on' : ''}" data-i="${i}"><span class="ellip">${esc(x.name)}</span>${x.amount ? `<b class="num">${hidden() ? '•••••' : U.fx(x.amount, x.currency)}</b>` : ''}</button>`).join('')}</div>`; if (was) at.firstChild.scrollLeft = was;
      at.onmousedown = e => e.preventDefault();
      U.$$('[data-i]', at).forEach(b => { b.onclick = () => {
        const x = list[+b.dataset.i], a = Store.account(x.accountId), free = !special() && plain(a); memo.value = chip = x.name; sums = x.amount || hidden() ? [] : x.amounts; cat = x.categoryId; picked = false; back = guessed = false;       // 고른 뒤 메모를 고치면 카테고리도 다시 본다
        if (a && !a.archived) { if (free) { home = x.accountId; fillAcct(); } else if (way.dir === 'in' || way.via) to.value = x.accountId; }
        if (way.dir === 'out') fillTo(x.toAccountId);
        // 늘 같은 금액으로 적는 이름이면 금액도 채운다. 손으로 친 금액은 바꾸지 않는다
        if (auto || !(U.unmask(amt.value) > 0)) { auto = !!x.amount && mainCur() === x.currency; amt.value = auto ? U.maskNumber(String(x.amount), true) : ''; }
        paint(); if (!(U.unmask(amt.value) > 0)) amt.focus();
      }; });
    };
    // 주식·예금처럼 따로 적는 계좌에서는 그 계좌에 적었던 이름만 보여준다
    const mine = x => (way.via ? x.asset : way.dir === 'in' ? x.toAccountId : x.accountId) === home && (!way.cat || x.categoryId === way.cat);
    const favs = () => S.settings.favs || [], isFav = n => favs().some(x => x.k === kind && x.n === n);
    function paintFav() { const n = memo.value.trim(), b = q('#f_fav'), on = isFav(n); b.hidden = !n; b.setAttribute('aria-pressed', on); b.innerHTML = Icon.svg('star', 20, 1.9) + (on ? $t('즐겨찾기에서 빼기') : $t('즐겨찾기')); }
    q('#f_fav').onmousedown = e => e.preventDefault();
    q('#f_fav').onclick = () => { const n = memo.value.trim(), on = isFav(n); S.settings.favs = on ? favs().filter(x => !(x.k === kind && x.n === n)) : [...favs(), { k: kind, n }]; Store.save(true); paintFreq(); toast(on ? $t('즐겨찾기에서 뺐어요') : $t('기록할 때 금액 아래에 보여드릴게요')); };
    function paintFreq() {
      paintFav(); if (t) return;
      const now = memo.value.trim(), from = special() ? S.txs.filter(mine) : S.txs, ok = x => (kind === 'transfer' ? Store.account(x.toAccountId) && (special() || plain(Store.account(x.accountId))) : Store.category(x.categoryId) && (special() || plain(Store.account(x.accountId)))), top = Quick.names(from, kind, U.today(), '', 99, favs().filter(x => x.k === kind).map(x => x.n)).filter(ok), like = now && now !== chip ? Quick.names(from, kind, U.today(), now, 6).filter(ok) : [], c = guessed && Store.category(cat);
      if (top.length) nameChips(q('#f_freq'), top); else q('#f_freq').innerHTML = '';
      if (like.length) nameChips(q('#f_sug'), like); else q('#f_sug').innerHTML = c ? $t`<p class="hint">카테고리를 ${esc(toward(catName(c)))} 골랐어요.</p>` : '';
    }
    // 지우기: 더하는 단추로 만든 금액이면 마지막에 누른 것부터 하나씩, 아니면 한 번에 지운다
    let adds = []; const sumAdds = () => +U.sum(adds).toFixed(4), paintWipe = () => { const b = q('#f_quick [data-x="wipe"]'); if (b) b.disabled = !U.unmask(amt.value); };
    // 더하는 단추(+1천). 이름을 골랐고 그 이름으로 자주 적은 금액이 있으면 그 금액들을 대신 보여준다
    function paintQuick(cur) {
      const usual = sums.length && mainCur() === cur; q('#f_quick').hidden = false;
      q('#f_quick').className = usual ? 'freq' : 'quick';
      q('#f_quick').innerHTML = usual ? sums.map(v => `<button class="chip num ${U.unmask(amt.value) === v ? 'on' : ''}" data-s="${v}">${U.fx(v, cur)}</button>`).join('') : plusOf(cur).map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('') + $t('<button data-x="wipe">지우기</button>'); paintWipe();
    }
    // 이체 수수료: 이체 금액과 따로 빠지고, 지출로 적는다
    const payer = () => (src() === AWAY ? null : feePayer(Store.account(src()), Store.account(dst()))), word = () => (special() ? way : moveWay(Store.account(src()), Store.account(dst()))), feeWord = () => word().fee || $t('수수료');
    function paintFee(cur) {
      const on = kind === 'transfer' && !!way.fee && src() !== AWAY && dst() !== AWAY, n = U.unmask(fee.value), a = payer(); q('#f_feebox').hidden = !on; if (!on) return; q('#f_feel').textContent = feeWord();
      const c = a ? a.currency : cur; q('#f_feeu').textContent = unitOf(c); fee.inputMode = modeOf(c);
      q('#f_feeh').textContent = feeWord() === $t('이자', '단추') ? $t('이자는 지출로 적어요.') : $t('수수료는 지출로 적어요.');       // 모두 얼마가 나가는지는 아래 두 줄(paintWay)에 있다
      q('#f_feeh').hidden = !(n > 0);
    }
    // 돈이 어느 계좌에서 나가 어느 계좌로 들어가는지 저장하기 전에 보여준다. 수수료는 빠지는 쪽에 더한다
    function paintWay() {
      const on = kind === 'transfer' && !!to.value, [gone, get] = both(), n = q('#f_feebox').hidden ? 0 : U.unmask(fee.value), a = n > 0 && payer(), F = (id, v) => U.fx(v, curOf(id)), nm = id => { const f = farOf(id); return id === AWAY ? AWAY_NAME : f ? f.a.name : acctName(id); };
      q('#f_way').hidden = !on; if (!on) return;
      q('#f_way').innerHTML = [[src(), '-', gone + (a && a.id === src() ? n : 0), $t('나감')], [dst(), '+', Math.max(0, get - (a && a.id === dst() ? n : 0)), $t('들어옴')]].map(([id, k, v, w]) => `<div><dt class="ellip">${esc(nm(id))}</dt><dd>${v > 0 ? k + F(id, v) : w}</dd></div>`).join('');
    }
    function paintAmt() {
      const cur = mainCur(), v = U.unmask(amt.value), r = Store.rate(cur);
      q('#f_unit').textContent = unitOf(cur); amt.inputMode = modeOf(cur); paintQuick(cur);
      if (q('#f_sms')) q('#f_sms').hidden = v > 0 || !plain(Store.account(home)) || way.dir === 'in' || !!way.back;
      q('#f_hint').textContent = !v ? '' : cur === 'KRW' && U.base() === 'KRW' ? (S.settings.showKorean ? U.korean(v) : '') : cur === U.base() ? '' : r ? $t`약 ${U.won(v * r)}` : $t`${cur} 환율이 아직 없어요`;
      q('[data-x="save"]').textContent = v ? $t`${U.fx(v, cur)} 저장` : $t('저장');
      const tc = sideCur(), diff = kind === 'transfer' && tc !== cur; q('#f_toamtbox').hidden = !diff;
      paintFee(cur);
      if (diff) { q('#f_tounit').textContent = unitOf(tc); toAmt.inputMode = modeOf(tc); toAmt.placeholder = near(v, cur, tc) ? $t`약 ${U.comma(near(v, cur, tc), CURRENCIES[tc].digits)}` : '0'; q('#f_toamtl').textContent = way.dir === 'in' ? $t('통장에서 나간 금액') : $t('받는 금액'); }
      paintWay();
    }
    function paint() {
      recDay(box, date.value || U.today()); q('#f_kind').innerHTML = recSeg(list(), way.k);
      const w = kind === 'transfer' ? word() : way; amt.placeholder = w.amt || way.amt; amt.setAttribute('aria-label', amt.placeholder); memo.placeholder = way.ph || (kind === 'transfer' && w.ph) || $t('적지 않아도 돼요');
      q('#f_tobox').hidden = !other(); q('#f_tol').textContent = way.other || ''; q('#f_acctl').textContent = way.me; q('#f_memobox').classList.toggle('first', !other());
      if (q('#f_asset_box')) q('#f_asset_box').hidden = kind === 'transfer' || !!way.via || !!way.cat || (kind === 'income' && back);
      paintCats(); paintAmt(); paintFreq();
    }
    q('#f_kind').onmousedown = e => e.preventDefault();       // 종류를 바꿔도 금액 칸의 커서와 자판이 그대로 있게
    // 방식을 바꾼다. 매도처럼 따로 있는 창이면 날짜를 가지고 그 창으로 넘어간다
    function turn(k) {
      const w = wayOf(k, t && way.kind), same = w.k === way.k, keep = to.value; if (w.form) { const o = { date: date.value || U.today(), still: true }; closeSheet(); w.form(Store.account(home), o); return false; }
      if (way.back && !w.back) back = false; way = w; kind = w.kind; if (w.back) back = take = true;
      fillTo(t ? (keep === home ? lastOther() : keep) : same && keep !== home ? keep : lastOther()); if (!same) { all = false; sums = []; if (!t) picked = false; } return true;
    }
    q('#f_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; if (!t && !chosen) { home = lastAcct(b.dataset.k); fillAcct(); } if (!turn(b.dataset.k)) return; paint(); if (!t && memo.value.trim() && kind !== 'transfer' && !back && !way.cat) byName(); if (!t && !U.unmask(amt.value)) typeNow(amt); };
    q('#f_quick').onclick = e => { const b = e.target.closest('[data-v]'); const put = v => { auto = false; amt.value = v ? U.maskNumber(String(v), true) : ''; paintAmt(); paintWipe(); }, had = U.unmask(amt.value); if (sumAdds() !== had) adds = had ? [had] : []; if (b) { adds.push(+b.dataset.v); put(sumAdds()); return; } if (e.target.closest('[data-x="wipe"]')) { adds.pop(); put(sumAdds()); return; } const s = e.target.closest('[data-s]'); if (s) { auto = true; amt.value = U.maskNumber(s.dataset.s, true); paintAmt(); } };
    q('#f_quick').onmousedown = e => e.preventDefault();
    q('#f_cats').onclick = e => {
      const b = e.target.closest('[data-c]'); if (!b) return; const id = b.dataset.c;
      if (id === '__all') { all = true; paintCats(); return; }
      if (id === '__new') { categoryForm(null, kind, c => { cat = c.id; back = false; picked = true; paintCats(); }); return; }
      back = id === '__back'; if (!back) cat = id; picked = true; guessed = false; paintCats(); paintFreq();
      if (back) q('#f_backbox').scrollIntoView({ block: 'center' });       // 어느 달에서 빠지는지 저장하기 전에 보이게
    };
    // 이름을 보고 카테고리를 골라 준다: 전에 적은 대로, 처음 보는 이름이면 낱말표대로. 손으로 고른 뒤에는 바꾸지 않는다
    memo.oninput = () => { chip = ''; guessed = false; if (sums.length) { sums = []; paintAmt(); } if (kind === 'income' && back) paintBack(); else if (!picked && kind !== 'transfer' && !way.cat) { byName(); return; } paintFreq(); };
    memo.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); memo.blur(); } };
    // 자판이 올라오면 메모 칸과 비슷한 이름이 저장 단추에 가리지 않게 가운데로
    memo.onfocus = () => setTimeout(() => { if (document.activeElement === memo) memo.scrollIntoView({ block: 'center' }); }, 300);
    amt.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); (q('#f_feebox').hidden ? memo : fee).focus(); } }; fee.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); memo.focus(); } };
    const byName = () => { const g = Quick.guess(memo.value, kind, catsOf(kind), past[kind] || (past[kind] = Quick.learn(recent, kind, catsOf(kind)))); cat = g ? g.id : null; guessed = !!g; paintCats(); paintFreq(); };
    bindAmount(amt, { on: () => { auto = false; paintAmt(); if (kind === 'income' && back) paintBack(); } }); bindAmount(toAmt, { on: paintAmt }); bindAmount(fee, { on: paintAmt }); bindDate(date, paint);
    // 계좌를 바꾸면 그 계좌에 맞는 방식으로 바뀐다
    acct.onchange = () => {
      const was = home, dir = way.dir; home = acct.value; chosen = true; if (t) own = !plain(Store.account(home)) || (own && !!wayIn(Store.account(home)));
      if (!turn(way.k)) return; if (t && dir === 'in' && way.dir === 'out') fillTo(was); paint();       // 매수 기록의 계좌를 통장으로 바꾸면 그 통장에서 산 것으로 본다
    }; to.onchange = paint;

    // 카드·은행 문자는 확인 화면에서 읽는다 (paste.js). 금액이나 메모 칸에 바로 붙여 넣어도 알아본다
    if (!t) { q('#f_sms').onclick = pasteNow; [amt, memo].forEach(x => { x.onpaste = e => { const s = e.clipboardData ? e.clipboardData.getData('text') : '', list = Quick.looks(s) ? Quick.any(s) : []; if (list.length) { e.preventDefault(); reviewSheet(list); } }; }); }

    // 저장하고 하나 더: 창을 닫지 않고 날짜, 종류, 계좌를 그대로 둔 채 금액부터 다시 적는다
    function again(p) {
      S = Store.get(); if (App.tab === 'cal' && !App.pages.length) App.sel = p.date; load(); savedAt = performance.now();
      amt.value = memo.value = toAmt.value = fee.value = chip = backTx = ''; cat = backMonth = backCat = null; sums = []; picked = all = back = auto = guessed = false; take = true;
      paint(); if (q('#f_asset')) q('#f_asset').value = opt.asset || '';
      if (/^INPUT$/.test((document.activeElement || {}).tagName)) amt.focus(); else typeNow(amt);       // 자판이 떠 있던 때만 이어서 칠 수 있게 둔다
      (box.closest('.sp') || box).scrollTop = 0;
      const what = p.memo || (p.categoryId ? catName(Store.category(p.categoryId)) : word().t || word().n);
      Store.flush().then(() => { render(); toast($t`${what} ${hidden() ? '•••••' : U.fx(p.amount, p.currency)} 저장했어요`); }, () => { closeSheets(); render(); saveErrorSheet(); });
    }
    if (q('[data-x="more"]')) { q('[data-x="more"]').onmousedown = e => e.preventDefault(); q('[data-x="more"]').onclick = () => save(true); }
    q('[data-x="save"]').onclick = () => save(false);
    function save(more) {
      const amount = U.unmask(amt.value); if (!(amount > 0)) { if (performance.now() - savedAt < 500) return; toast($t('금액을 적어 주세요')); amt.focus(); return; }       // '하나 더'를 두 번 누른 것은 넘긴다
      const from = src(), cur = kind === 'transfer' && to.value === AWAY ? mainCur() : curOf(from), d = date.value || U.today(), refund = kind === 'income' && back && take, h = Store.account(home);
      if (way.via && !Store.account(from)) { toast($t('통장을 먼저 등록해 주세요')); return; }
      const p = { date: d, kind: refund ? 'refund' : kind, amount, currency: cur, rate: t && t.currency === cur && t.accountId === from ? t.rate : Store.rateAt(cur, d) || 1, accountId: from, memo: memo.value.trim() || (way.k === 'coupon' ? $t`${h.name} 이자` : ''), toAccountId: null, toAmount: null, refMonth: null,
        categoryId: kind === 'transfer' ? null : way.cat ? (Store.category(way.cat) ? way.cat : 'i_etc') : refund ? q('#f_bc').value : kind === 'income' && back ? (Store.category('i_refund') ? 'i_refund' : 'i_etc') : cat };
      if (refund) p.refMonth = q('#f_bm').value;
      if (way.via) p.asset = home; else if (way.cat) p.asset = undefined; else if (q('#f_asset')) p.asset = kind !== 'transfer' && !refund && q('#f_asset').value ? q('#f_asset').value : undefined; else if (t && t.asset) p.asset = t.asset;
      if (t && t.sid) p.sid = kind === 'income' && from === t.accountId ? t.sid : undefined;
      if (kind === 'transfer' && to.value === AWAY) Object.assign(p, { kind: 'move', accountId: home, amount: way.dir === 'in' ? amount : -amount });       // 머니핏에 없는 계좌와 주고받은 돈
      else if (kind === 'transfer') {
        if (!to.value) { toast($t('받는 계좌를 먼저 등록해 주세요')); return; }
        p.toAccountId = dst(); const far = farOf(to.value);
        if (!far && (!Store.account(from) || !Store.account(dst())) && t) p.toAmount = t.toAmount;
        else if (mainCur() !== sideCur()) { const [gone, get] = both(); if (!gone || !get) { toast(way.dir === 'in' ? $t('통장에서 나간 금액을 적어 주세요') : $t('받는 금액을 적어 주세요')); toAmt.focus(); return; } p.amount = gone; p.toAmount = get; }
      }
      const far = kind === 'transfer' && farOf(p.toAccountId), end = () => (more ? again(p) : afterAdd(d)), feeAmt = kind === 'transfer' && !q('#f_feebox').hidden ? U.unmask(fee.value) : 0, pays = kind === 'transfer' ? payer() : null, setFee = id => { if (feeAmt > 0 || feeWas) Store.setFee(id, feeAmt, pays && pays.id, far ? far.a.name : acctName(pays && pays.id === p.toAccountId ? p.accountId : p.toAccountId), feeWord()); };
      const done = () => { if (t && !far) { Store.updateTx(t.id, p); setFee(t.id); closeSheets(); render(); savedToast($t('고쳤어요')); return; } const made = far ? Store.sendTo(far.book, far.a.id, p) : Store.addTx(p); if (!made) { toast($t('받는 계좌를 다시 골라 주세요')); return; } setFee(made.id); end(); };
      // 같은 날 평가금액을 먼저 적었다면, 그 금액에 이 돈이 이미 들어 있는지 물어본다
      const moved = !t || t.date !== d || t.accountId !== p.accountId || t.toAccountId !== p.toAccountId;
      const v = moved && [p.accountId, p.toAccountId].filter(Boolean).map(id => Store.valuedOn(id, d)).find(Boolean);
      if (v) { const a = Store.account(v.accountId); openSheet($t('이미 평가금액에 들어 있나요?'), $t`<p class="lead" style="margin:6px 0 20px">${fullDay(d)}에 ${esc(a.name)} 평가금액을 ${U.fx(v.amount, a.currency)}로 적으셨어요. 이 돈까지 들어 있는 금액인가요?</p><div class="row"><button class="btn line" data-x="n">아니요, 따로예요</button><button class="btn cta wood" data-x="y">네, 들어 있어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); p.seq = Store.orderOf(v) - .5; if (Store.isFirstValue(v.id)) Store.updateTx(v.id, { base: true }); done(); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); p.seq = null; done(); }; }); return; }
      done();
    }
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t && !opt.amount) typeNow(amt);
  }, { full: true, still: opt.still });
}
function saveTx(t, p) {
  if (t) { Store.updateTx(t.id, p); closeSheets(); render(); savedToast($t('고쳤어요')); return; }
  Store.addTx(p); afterAdd(p.date);
}
function afterAdd(date) {
  S = Store.get(); if (App.tab === 'cal' && !App.pages.length) App.sel = date;
  Store.flush().then(() => { closeSheets(); render(); toast($t('저장했어요')); }, () => { closeSheets(); render(); saveErrorSheet(); });
}
function deleteTx(t) {
  confirmSheet($t('이 기록을 지울까요?'), $t('계좌 잔액도 함께 되돌아가요.'), () => { Store.removeTx(t.id); closeSheets(); render(); savedToast($t('지웠어요')); });
}

// 장부 사이의 이동 고치기: 양쪽 장부가 함께 바뀐다
function moveForm(t) {
  const a = Store.account(t.accountId), p = t.peer || {}, twin = Store.twinOf(t), out = t.amount < 0, cur = a ? a.currency : t.currency, tc = twin ? twin.currency : cur, diff = tc !== cur;
  const field = (id, label, c, v) => `<div class="field"><label for="${id}">${label}</label><div class="sfx"><input id="${id}" class="num" inputmode="${modeOf(c)}" autocomplete="off" value="${U.maskNumber(String(Math.abs(v)), true)}"><span class="u">${unitOf(c)}</span></div></div>`;
  openSheet(out ? $t('다른 장부로 보낸 돈') : $t('다른 장부에서 받은 돈'), $t`${facts([[$t('보낸 곳'), out ? esc(acctName(t.accountId)) : $t`${esc(p.name || '')} 장부, ${esc(p.acctName || '')}`], [$t('받은 곳'), out ? $t`${esc(p.name || '')} 장부, ${esc(p.acctName || '')}` : esc(acctName(t.accountId))]])}
    ${field('mv_a', diff ? (out ? $t('보낸 금액') : $t('받은 금액')) : $t('금액'), cur, t.amount)}${diff ? field('mv_b', out ? $t('받은 금액') : $t('보낸 금액'), tc, twin.amount) : ''}
    <div class="field"><label for="mv_d">날짜</label><input type="date" id="mv_d" value="${t.date}"></div><div class="field"><label for="mv_m">메모</label><input id="mv_m" autocomplete="off" value="${esc(t.memo)}"></div>
    <p class="hint">${twin ? $t('고치거나 지우면 상대 장부에서도 함께 바뀌어요.') : $t('상대 장부에는 이 기록이 없어요. 여기에서만 바뀌어요.')}</p>
    <div class="foot"><div class="row"><button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button><button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s); bindAmount(q('#mv_a')); if (diff) bindAmount(q('#mv_b'));
    q('[data-x="save"]').onclick = () => { const mine = U.unmask(q('#mv_a').value), theirs = diff ? U.unmask(q('#mv_b').value) : mine; if (!(mine > 0) || !(theirs > 0)) { toast($t('금액을 적어 주세요')); return; } Store.updateMove(t.id, { date: q('#mv_d').value || t.date, mine, theirs, memo: q('#mv_m').value.trim() }); closeSheets(); render(); savedToast($t('고쳤어요')); };
    q('[data-x="del"]').onclick = () => deleteTx(t);
  });
}

/* ============================================================ 장부 */
const totalOf = () => Store.totalKRWAt(U.today()).total;
const woodDot = w => `<i class="wdot wood" data-wood="${themeOf(w)[0]}"></i>`;
async function booksSheet() {
  if (!multi()) { bookForm(); return; }
  try { await Store.refreshOthers(); } catch (e) { /* 들고 있던 내용으로 보여준다 */ }
  const cur = Store.book(), rows = Store.bookList().map(b => { const d = b.id === cur ? S : Store.others()[b.id]; return { b, d, total: d ? (b.id === cur ? totalOf() : inBook(d, totalOf)) : 0 }; });
  openSheet($t('장부 바꾸기'), $t`${rows.map(({ b, d, total }) => `<div class="bk"><button class="li" data-act="openBook" data-id="${esc(b.id)}" ${b.id === cur ? 'aria-current="true"' : ''}>${woodDot(d && d.settings.wood)}<span class="t">${b.id === cur ? $t`<b>${esc(b.name)}</b><small>보는 중</small>` : esc(b.name)}</span><span class="a num">${won(total)}</span></button>${ib('bookEdit', 'edit', $t`${b.name} 장부 고치기`, `data-id="${esc(b.id)}"`)}</div>`).join('')}
    ${facts([[$t('모두 합친 총자산'), won(U.sum(rows.map(r => r.total)))]])}
    <div class="foot"><div class="row"><button class="btn line" data-act="page" data-v="all">합쳐 보기</button><button class="btn cta wood" data-act="bookNew">장부 추가</button></div></div>`);
}
async function openBook(id) {
  if (id === Store.book()) { closeSheets(); return; }
  try { await Store.openBook(id); } catch (e) { closeSheets(); S = Store.get(); render(); saveErrorSheet(); return; }
  const at = App.pages.length ? null : App.tab, c = [App.cursor, App.dcursor, App.sel]; closeSheets(); boot(); if (at) { [App.cursor, App.dcursor, App.sel] = c; home(at); } toast($t`${bookName()} 장부로 바꿨어요`);
}
// 장부 종류마다 처음에 넣어 주는 카테고리. 이자와 환급은 다른 기능이 쓰므로 모든 장부에 같은 번호로 둔다
const BOOK_KINDS = {
  me: { name: $t('개인'), hint: $t('지금 장부와 같은 카테고리를 써요.') },
  biz: { name: $t('사업'), hint: $t('매출, 재료비, 인건비, 임대료 같은 카테고리로 시작해요.'), wood: 'walnut', cats: [['재료·매입', 'expense', 'cart'], ['인건비', 'expense', 'work'], ['임대료', 'expense', 'home'], ['광고·홍보', 'expense', 'bulb'], ['배송·운반', 'expense', 'bus'], ['사무·소모품', 'expense', 'box'], ['수수료', 'expense', 'bank'], ['세금·공과금', 'expense', 'bill'], ['식대·접대', 'expense', 'food'], ['교통·출장', 'expense', 'plane'], ['매출', 'income', 'coin'], ['지원금', 'income', 'gift']] },
  club: { name: $t('모임'), hint: $t('회비, 식사, 장소 같은 카테고리로 시작해요.'), wood: 'ash', cats: [['식사·간식', 'expense', 'food'], ['장소·대관', 'expense', 'home'], ['물품', 'expense', 'cart'], ['행사·선물', 'expense', 'gift'], ['교통·숙박', 'expense', 'plane'], ['회비', 'income', 'coin'], ['찬조금', 'income', 'gift']] },
};
const kindCats = k => { const c = BOOK_KINDS[k].cats; if (!c) return S.categories; const keep = DEFAULT_CATEGORIES.filter(x => ['c_etc_e', 'i_interest', 'i_refund', 'i_etc'].includes(x.id)); return [...c.map(([name, type, ic]) => ({ id: U.uid('c'), name, type, icon: '', ic, color: '#98a0a8' })), ...keep]; };
function bookForm(id) {
  const b = id ? Store.bookOf(id) : null, single = !multi(), d = b && (id === Store.book() ? S : Store.others()[id]); if (id && !b) return;
  let kind = 'biz', wood = b ? (d && d.settings.wood) || 'birch' : BOOK_KINDS.biz.wood, named = !!b;
  openSheet(b ? $t('장부 고치기') : single ? $t('장부 나누기') : $t('장부 추가'), $t`${b ? '' : `<p class="dim" style="margin:2px 0 4px">${single ? $t('사업이나 모임처럼 섞이면 안 되는 돈을 따로 적어요. 계좌, 기록, 카테고리, 예산이 장부마다 따로예요.') : $t('계좌, 기록, 카테고리, 예산을 따로 적는 새 장부예요.')}</p>`}
    ${!b && single ? $t`<div class="field"><label for="b_first">지금 쓰는 장부의 이름</label><input id="b_first" autocomplete="off" maxlength="20" value="${$t('개인')}"></div>` : ''}
    ${b ? '' : $t`<div class="field"><div class="lab">새 장부의 종류</div><div class="seg" role="group" id="b_kind">${Object.entries(BOOK_KINDS).map(([k, x]) => `<button data-k="${k}">${x.name}</button>`).join('')}</div><p class="hint" id="b_hint"></p></div>`}
    <div class="field"><label for="b_name">${b ? $t('이름') : $t('새 장부의 이름')}</label><input id="b_name" autocomplete="off" maxlength="20" value="${b ? esc(b.name) : ''}"></div>
    <div class="field"><div class="lab">테마</div><button class="li nav" data-x="theme"><span id="b_dot"></span><span class="t" id="b_theme"></span>${Icon.svg('next', 18, 2)}</button><p class="hint">장부마다 다르게 고르면 어느 장부인지 바로 알 수 있어요.</p></div>
    <div class="foot"><div class="row">${b && !single ? $t('<button class="btn red" data-x="del" style="flex:.6 1 0">지우기</button>') : ''}<button class="btn cta wood" data-x="save">${b ? $t('저장') : $t('만들기')}</button></div></div>`, box => {
    const q = s => box.querySelector(s), name = q('#b_name');
    const paint = () => { q('#b_dot').innerHTML = woodDot(wood); q('#b_theme').textContent = themeOf(wood)[1]; if (b) return; U.$$('[data-k]', box).forEach(x => { const on = x.dataset.k === kind; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); q('#b_hint').textContent = BOOK_KINDS[kind].hint; if (!named) name.value = kind === 'me' ? '' : BOOK_KINDS[kind].name; name.placeholder = eg($t('생활비, 적금 모으기')); };
    if (!b) q('#b_kind').onclick = e => { const x = e.target.closest('[data-k]'); if (x) { kind = x.dataset.k; wood = BOOK_KINDS[kind].wood || 'cherry'; paint(); } };
    name.oninput = () => { named = !!name.value.trim(); }; q('[data-x="theme"]').onclick = () => themeSheet(wood, k => { wood = k; paint(); });
    let busy = false;
    q('[data-x="save"]').onclick = async () => {
      const n = name.value.trim(), first = q('#b_first') ? q('#b_first').value.trim() || $t('개인') : null; if (busy) return; if (!n) { toast($t('장부 이름을 적어 주세요')); name.focus(); return; }
      if (n === first || Store.bookList().some(x => x.id !== id && (first == null || x.id !== Store.book()) && x.name === n)) { toast($t('같은 이름의 장부가 있어요')); return; }
      busy = true;
      try {
        if (b) { await Store.renameBook(id, n); if (id === Store.book()) { S.settings.wood = wood; Store.save(true); } else await Store.tend(id, x => { x.settings.wood = wood; }); closeSheets(); render(); savedToast($t('저장했어요')); }
        else { await Store.createBook({ name: n, first, wood, categories: kindCats(kind) }); closeSheets(); boot(); savedToast($t`${n} 장부를 만들었어요`); }
      } catch (e) { closeSheets(); S = Store.get(); render(); saveErrorSheet(); }
    };
    const del = q('[data-x="del"]'); if (del) del.onclick = () => confirmSheet($t`${esc(b.name)} 장부를 지울까요?`, $t`이 장부의 계좌 ${d ? d.accounts.length : 0}개와 기록 ${U.comma(d ? d.txs.length : 0)}건이 모두 사라지고 되돌릴 수 없어요. 다른 장부의 기록은 그대로예요.`, async () => { try { await Store.removeBook(id); } catch (e) { closeSheets(); saveErrorSheet(); return; } closeSheets(); boot(); savedToast($t('장부를 지웠어요')); }, $t('장부 지우기'));
    paint();
  });
}
function moveAccountSheet(id) {
  const a = Store.account(id), list = Store.bookList().filter(b => b.id !== Store.book()), own = S.txs.filter(t => t.accountId === id || t.toAccountId === id), link = own.filter(t => t.kind === 'transfer' && t.accountId !== t.toAccountId && Store.account(t.accountId) && Store.account(t.toAccountId)).length; let to = list[0].id;
  openSheet($t('다른 장부로 옮기기'), $t`<p class="dim" style="margin:2px 0 4px">${esc(a.name)} 계좌와 기록 ${U.comma(own.length)}건을 옮겨요.${link ? $t` 여기 남는 계좌와 주고받은 이체 ${U.comma(link)}건은 두 장부 사이에 오간 돈으로 바뀌어요.` : ''} 이 계좌의 지난 수입과 지출도 함께 옮겨가서, 이 장부의 지난 통계가 달라져요.</p>
    <div class="field"><div class="lab">옮길 장부</div><div class="chips">${list.map(b => `<button class="chip" data-b="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div></div>
    <div class="foot"><div class="row"><button class="btn line" data-x="no">취소</button><button class="btn cta wood" data-x="yes">옮기기</button></div></div>`, box => {
    const paint = () => U.$$('[data-b]', box).forEach(x => { const on = x.dataset.b === to; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    U.$$('[data-b]', box).forEach(x => { x.onclick = () => { to = x.dataset.b; paint(); }; }); paint();
    box.querySelector('[data-x="no"]').onclick = closeSheet;
    box.querySelector('[data-x="yes"]').onclick = () => { const r = Store.moveAccount(id, to); if (!r) return; closeSheets(); App.pages = App.pages.filter(p => p.name !== 'acct'); render(); savedToast($t`${toward($t`${Store.bookOf(to).name} 장부`)} 옮겼어요${r.cut ? $t`. 고정 이체 ${r.cut}개는 지웠어요` : ''}`); };
  });
}
/* 모든 장부 합쳐 보기 */
PAGES.all = () => {
  const cur = Store.book(), from = U.monthStart(App.allCursor), to = U.monthEnd(from), t = U.today(), end = from <= t && to > t ? t : to, at = to > t ? t : to;
  const rows = Store.bookList().map(b => { const d = b.id === cur ? S : Store.others()[b.id]; if (!d) return null; const run = () => { const f = Store.flow(from, to), s = Store.sales(from, end), w = Store.totalKRWAt(at), g = {}; S.accounts.forEach(a => { if (a.include === false) return; const k = kindOf(a).group; g[k] = (g[k] || 0) + (w.byAcc[a.id] || 0); }); return { total: w.total, f, inv: s.win - s.lose, sold: s.count, g }; }; return { b, d, ...(b.id === cur ? run() : inBook(d, run)) }; }).filter(Boolean);
  const sum = k => U.sum(rows.map(k)), income = sum(r => r.f.income), expense = sum(r => r.f.expense), inv = sum(r => r.inv), total = sum(r => r.total), groups = [...new Set(Object.values(ACCT_TYPES).map(k => k.group))].map(n => [n, sum(r => r.g[n] || 0)]).filter(x => Math.abs(x[1]) >= 1).sort((x, y) => (x[0] === $t('갚을 돈')) - (y[0] === $t('갚을 돈')) || y[1] - x[1]);
  return $t`${subTop($t('모든 장부'))}<div class="blk"><div class="hero"><span>${at === t ? $t('모두 합친 총자산') : $t`${U.fmtDay(at)}의 총자산`}</span><b class="big num">${won(total)}</b></div>${facts(groups.map(([k, v]) => [k, won(v), v < 0 ? 'red' : '']))}</div>
    <div class="blk"><div class="between mnav">${ib('allMonth', 'left', $t('이전 달'), 'data-v="-1"')}<h2>${from.slice(0, 4) === t.slice(0, 4) ? '' : $t`${from.slice(0, 4)}년 `}${+from.slice(5, 7)}월</h2>${ib('allMonth', 'right', $t('다음 달'), 'data-v="1"')}</div>${facts([[$t('수입'), won(income)], [$t('지출'), won(expense)], [$t('순저축'), signed(income - expense), income < expense ? 'red' : ''], sum(r => r.sold) && [$t('투자수익'), signed(inv), inv < 0 ? 'red' : '']])}<p class="hint">장부 사이에 옮긴 돈은 수입과 지출에 넣지 않아요.</p></div>
    <div class="blk"><h2>장부별로 보기</h2>${rows.map(r => $t`<button class="li" data-act="openBook" data-id="${esc(r.b.id)}">${woodDot(r.d.settings.wood)}<span class="t">${esc(r.b.name)}<small>수입 ${won(r.f.income)}<br>지출 ${won(r.f.expense)}</small></span><span class="a num ${r.total < 0 ? 'red' : ''}">${won(r.total)}</span></button>`).join('')}</div>`;
};

/* ============================================================ 계좌 */
// chain: 처음 등록할 때. 저장하면 또 다른 통장을 등록할지 묻고, 다 했으면 첫 화면으로 간다
function moreAccounts() {
  const st = Store.balances();
  openSheet($t('또 다른 통장을 등록할까요?'), $t`<div style="margin:2px 0 22px">${facts(S.accounts.map(a => [esc(a.name), U.fx(st[a.id].bal, a.currency), st[a.id].bal < 0 ? 'red' : '']))}</div>
    <div class="row"><button class="btn line" data-x="no">아니요</button><button class="btn cta wood" data-x="yes">예</button></div>`, box => {
    box.querySelector('[data-x="yes"]').onclick = () => { closeSheet(); accountForm(null, true); };
    box.querySelector('[data-x="no"]').onclick = () => { home('cal'); toast($t`통장 ${S.accounts.length}개를 등록했어요`); };
  });
}
// 통장이 하나도 없을 때 기록이나 목표를 누르면: 바로 등록 창을 띄우지 않고 왜 필요한지 먼저 말한다
function needAccount(chain) {
  openSheet($t('통장이 필요해요'), $t`<p class="dim" style="margin:2px 0 18px">어느 통장의 돈인지 알아야 잔액이 맞아요. 이름과 지금 들어 있는 금액만 적으면 돼요.</p><div class="foot"><button class="btn cta wood" data-x="go">통장 등록</button><button class="btn line" data-x="no">더 둘러보기</button></div>`, box => {
    box.querySelector('[data-x="go"]').onclick = () => { closeSheet(); accountForm(null, chain); }; box.querySelector('[data-x="no"]').onclick = () => closeSheet();
  });
}
// 이름을 비워 두면 은행 이름으로. 같은 이름이 있으면 뒤에 번호를 붙인다
const freeName = n => { const has = x => S.accounts.some(a => a.name === x); let i = 2, x = n; while (has(x)) x = `${n} ${i++}`; return x; };
function accountForm(id, chain = !id && !S.accounts.length) {
  const a = id ? Store.account(id) : null, st = a && Store.balances()[id], used = a && S.txs.some(t => t.accountId === id || t.toAccountId === id), debt0 = a && a.type === 'debt', openShown = a ? (debt0 ? -a.opening || 0 : a.opening) : 0;
  let type = a ? a.type : 'cash', include = a ? a.include !== false : true, bank = a ? a.bank || '' : ''; const listed = $t.code === 'ko';       // 은행 목록은 한국 것이라 다른 언어에서는 직접 적는다
  openSheet(a ? $t('계좌 고치기') : S.accounts.length ? $t('계좌 추가') : $t('통장 등록'), $t`
    <div class="field" style="margin-top:8px"><div class="lab">종류</div><div class="chips" id="a_types">${Object.entries(ACCT_TYPES).map(([k, x]) => `<button class="chip" data-t="${k}">${Icon.pic(Icon.ACCT[k], 22)}${x.name}</button>`).join('')}</div></div>
    <div class="field" id="a_bankbox"><label for="a_bank" id="a_bankl"></label>${listed ? '<button class="sel" id="a_bank" aria-haspopup="dialog"></button>' : `<input id="a_bank" autocomplete="off" maxlength="30" value="${esc(bank)}">`}</div>
    <div class="field"><label for="a_name">이름</label><input id="a_name" autocomplete="off" value="${a ? esc(a.name) : ''}"></div>
    <div class="field"><label for="a_bal" id="a_ball"></label><div class="sfx"><input id="a_bal" class="num" autocomplete="off" placeholder="0" value="${a ? U.maskNumber(String(openShown), true, true) : ''}"><span class="u" id="a_u1"></span></div><p class="hint" id="a_balh"></p></div>
    <div class="field" id="a_basisbox"><label for="a_basis" id="a_basisl"></label><div class="sfx"><input id="a_basis" class="num" inputmode="decimal" autocomplete="off" placeholder="비워 두면 위 금액과 같아요" value="${a && a.openingBasis != null ? U.maskNumber(String(a.openingBasis), true) : ''}"><span class="u" id="a_u2"></span></div><p class="hint">적어 두면 얼마나 오르내렸는지 알려드려요.</p></div>
    <details class="more" ${a ? 'open' : ''}><summary>통화, 날짜 정하기</summary>
      <div class="field"><label for="a_cur">통화</label><select id="a_cur" ${used ? 'disabled' : ''}>${Object.entries(CURRENCIES).map(([k, v]) => `<option value="${k}" ${(a ? a.currency : U.base()) === k ? 'selected' : ''}>${v.name} (${k})</option>`).join('')}</select>${used ? $t('<p class="hint">기록이 있는 계좌는 통화를 바꿀 수 없어요.</p>') : ''}</div>
      <div class="field"><label for="a_since">언제부터 있던 돈인가요?</label><input type="date" id="a_since" value="${a ? a.openingDate || U.today() : U.today()}"><p class="hint">이 날짜부터 총자산에 더해져요. 그 전의 총자산은 바뀌지 않아요.</p></div>
      <div class="set"><span class="t">총자산에 더하기<small>끄면 목록에만 보여요</small></span><button class="toggle" id="a_inc" role="switch" aria-label="총자산에 더하기"></button></div></details>
    ${a && multi() ? $t('<button class="lnk mid" data-x="mv">다른 장부로 옮기기</button>') : ''}
    <div class="foot"><div class="row">${a ? $t('<button class="btn red" data-x="del" style="flex:.6 1 0">정리</button>') : ''}<button class="btn cta wood" data-x="save">${a ? $t('저장') : $t('등록')}</button></div></div>`, box => {
    const q = s => box.querySelector(s), cur = q('#a_cur');
    const paint = () => {
      U.$$('#a_types .chip', box).forEach(b => { b.classList.toggle('on', b.dataset.t === type); b.setAttribute('aria-pressed', b.dataset.t === type); });
      q('#a_bankbox').hidden = !PLACE_OF[type]; q('#a_bankl').textContent = listed && PLACE_OF[type] ? placeWord(type) : $t('은행·기관'); if (listed) { q('#a_bank').innerHTML = `<span class="ellip ${bank ? '' : 'none'}">${bank ? esc(bank) : $t('고르기')}</span>${Icon.svg('next', 20, 2)}`; }
      q('#a_basisbox').hidden = !isInvest({ type }); q('#a_basisl').textContent = kindOf({ type }).basis || ''; q('#a_name').placeholder = eg({ cash: $t('생활비 통장'), save: $t('정기예금, 주택청약'), invest: $t('국내 주식'), bond: $t('국채 10년'), estate: $t('우리 집, 전세 보증금'), pension: $t('연금저축'), other: $t('자동차, 금'), debt: $t('신용카드, 전세 대출'), point: $t('네이버페이') }[type]); q('#a_u1').textContent = q('#a_u2').textContent = unitOf(cur.value);
      q('#a_bal').inputMode = a ? 'text' : modeOf(cur.value);
      q('#a_ball').textContent = type === 'debt' ? (a ? $t('처음 등록한 갚을 금액') : $t('지금 갚아야 할 금액')) : isInvest({ type }) ? (a ? $t('처음 등록한 금액') : $t('지금 얼마인가요?')) : a ? $t('처음 등록한 잔액') : $t('지금 들어 있는 돈');
      q('#a_balh').textContent = a ? $t`지금 금액은 ${U.fx(type === 'debt' ? -st.bal || 0 : st.bal, a.currency)}이에요. 처음 금액을 고치면 지금 금액도 함께 바뀌어요.` : type === 'debt' ? $t('빼기 표시 없이 금액만 적어 주세요. 총자산에서 저절로 빠져요.') : $t('모르면 비워 두고 나중에 고쳐도 돼요.');
      q('#a_inc').classList.toggle('on', include); q('#a_inc').setAttribute('aria-checked', include);
    };
    q('#a_types').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { type = b.dataset.t; paint(); } };
    if (listed) q('#a_bank').onclick = () => bankSheet(type, bank, v => { bank = v; paint(); }); else q('#a_bank').oninput = e => { bank = e.target.value.trim(); };
    q('#a_inc').onclick = () => { include = !include; paint(); }; cur.onchange = paint;
    bindAmount(q('#a_bal'), { minus: () => !!a || type !== 'debt' }); bindAmount(q('#a_basis'));
    q('[data-x="save"]').onclick = () => {
      const name = q('#a_name').value.trim() || (a ? '' : freeName((PLACE_OF[type] && bank) || ACCT_TYPES[type].name.split('·')[0])); if (!name) { toast($t('이름을 적어 주세요')); q('#a_name').focus(); return; }
      const v = U.unmask(q('#a_bal').value), b = q('#a_basis').value.trim();
      const p = { name, bank: PLACE_OF[type] ? bank : '', type, currency: cur.value, include, openingDate: q('#a_since').value || U.today(), opening: type === 'debt' ? -(a ? v : Math.abs(v)) || 0 : v, openingBasis: isInvest({ type }) && b ? U.unmask(b) : null };
      if (a && hasLots(a) && !kindOf({ type }).lots) { toast($t('종목이 있는 계좌는 주식·펀드나 연금으로만 바꿀 수 있어요')); return; }
      if (a && a.term && type !== 'save') p.term = null; if (a && a.bond && type !== 'bond') p.bond = null; if (a && a.est && type !== 'estate') p.est = null;
      const made = a ? null : Store.addAccount(p); if (a) Store.updateAccount(a.id, p);
      closeSheet(); render();
      if (chain) moreAccounts(); else savedToast(a ? $t('저장했어요') : $t('등록했어요'));
      if (made) ({ save: termForm, bond: bondForm, estate: estForm }[made.type] || (() => {}))(made.id);
      if (!a && p.currency !== U.base() && !Store.rate(p.currency)) ratesForm();
    };
    if (a) q('[data-x="del"]').onclick = () => removeAccountSheet(id); if (a && multi()) q('[data-x="mv"]').onclick = () => moveAccountSheet(id);
    paint();
  });
}
/* 은행 고르기. 계좌 종류에 맞는 곳을 먼저 보여준다. 로고는 쓰지 않는다 */
const PLACE_OF = { cash: ['bank', 'sec', 'pay'], save: ['bank', 'sec'], invest: ['sec', 'bank'], bond: ['sec', 'bank'], pension: ['sec', 'bank', 'ins'], debt: ['card', 'bank', 'ins'], point: ['pay', 'card', 'bank'] };
const placeWord = type => ({ bank: $t('은행'), sec: $t('증권사'), card: $t('카드사'), pay: $t('페이') }[(PLACE_OF[type] || ['bank'])[0]]);
function bankSheet(type, now, pick) {
  const names = { bank: $t('은행'), sec: $t('증권사'), card: $t('카드사'), ins: $t('보험사'), pay: $t('페이') }, all = Object.values(PLACES).flat(), own = now && !all.includes(now) ? now : '';
  openSheet($t`${placeWord(type)} 고르기`, $t`${PLACE_OF[type].map((g, i) => `<div class="lab" style="margin-top:${i ? 28 : 8}px">${names[g]}</div><div class="places">${PLACES[g].map(n => `<button data-n="${n}" class="${n === now ? 'on' : ''}" aria-pressed="${n === now}">${n.replace(/(증권|카드)$/, '<wbr>$1')}</button>`).join('')}</div>`).join('')}
    <div class="field"><label for="bk_own">목록에 없으면 직접 적어 주세요</label><div class="row"><input id="bk_own" autocomplete="off" maxlength="20" value="${esc(own)}"><button class="btn line" data-x="own" style="flex:0 0 auto;padding:0 20px">넣기</button></div></div>
    ${now ? $t('<button class="lnk mid" data-x="none">고르지 않기</button>') : ''}`, box => {
    const done = v => { closeSheet(); pick(v); }; box.onclick = e => { const b = e.target.closest('[data-n]'); if (b) done(b.dataset.n); };
    box.querySelector('[data-x="own"]').onclick = () => done(box.querySelector('#bk_own').value.trim()); const none = box.querySelector('[data-x="none"]'); if (none) none.onclick = () => done('');
  });
}
/* 계좌 정리: 기록을 지키는 '숨기기'를 먼저 권하고, 삭제는 무엇이 사라지는지 알려준 뒤에만 */
function removeAccountSheet(id) {
  const a = Store.account(id), own = S.txs.filter(t => t.accountId === id || t.toAccountId === id), flows = own.filter(t => ['expense', 'income', 'refund'].includes(t.kind)), bal = Store.balances()[id].bal, rules = S.recurring.filter(r => r.on && (r.accountId === id || r.toAccountId === id)).length;
  const leave = msg => { closeSheets(); App.pages = App.pages.filter(p => p.name !== 'acct'); render(); savedToast(msg); };
  if (!own.length) { confirmSheet($t('계좌를 지울까요?'), $t`${esc(a.name)}에는 기록이 없어요.`, () => { Store.removeAccount(id); leave($t('지웠어요')); }); return; }
  openSheet($t`${a.name} 정리`, $t`${a.archived ? '' : $t`<p class="lead" style="margin:6px 0 12px"><b>숨기기</b>를 하면 목록에서만 사라지고, 지난 기록과 통계는 그대로 남아요.${Math.round(bal * 100) ? $t` ${U.fx(bal, a.currency)}은 총자산에 계속 들어가요.` : ''}</p><button class="btn cta wood" data-x="hide">숨기기</button><div style="height:22px"></div>`}
    <p class="lead" style="margin:0 0 12px"><b>지우기</b>를 하면 이 계좌의 수입·지출 ${U.comma(flows.length)}건이 지난 통계에서도 사라져요. 되돌릴 수 없어요.${rules ? $t` 이 계좌를 쓰는 고정 지출·수입 ${rules}개는 멈춰요.` : ''}</p><button class="btn red" style="width:100%" data-x="del">기록까지 지우기</button>`, box => {
    const h = box.querySelector('[data-x="hide"]'); if (h) h.onclick = () => { Store.updateAccount(id, { archived: true }); leave($t('숨겼어요')); };
    box.querySelector('[data-x="del"]').onclick = () => { Store.removeAccount(id); leave($t('지웠어요')); };
  });
}
// 예금·적금 화면의 만기와 이자. 만기가 없거나 이율을 적지 않았으면 아는 것만 보여준다
function termFacts(a, bal, ripe, F) {
  const t = a.term, p = Term.plan(a, bal), now = Term.rateOn(t, U.today()), y = Term.yearly(a, bal), rate = now > 0 && [$t('지금 이율'), $t`연 ${now}%`];
  if (!t.end) return facts([[$t('만기'), $t('없음')], rate, y && [$t('1년 이자¹'), $t`약 +${F(y.net)}`]]) + (y ? $t('<p class="hint">¹ 지금 잔액과 이율이 그대로일 때, 세금을 뺀 금액</p>') : '');
  const end = [$t('만기일'), `${U.fmtDay(t.end)}${ripe ? '' : $t`, ${U.comma(U.daysBetween(U.today(), t.end))}일 남음`}`];
  return p.known ? facts([[$t('만기에 받을 돈'), F(p.total)], end, [$t`이자 (${t.rates ? $t('지금 ') : ''}연 ${now}%)`, `+${F(p.gross)}`], p.tax && [$t('세금'), `-${F(p.tax)}`]]) : facts([end, rate]);
}
const wroteOn = d => { const w = U.relDays(d); return $t`${w}${w.endsWith($t('전')) ? $t('에') : ''} 적은 금액`; };
PAGES.acct = p => {
  const r = assetRows().find(x => x.a.id === p.id); if (!r) return subTop($t('계좌'));
  const special = assetPage(r, p); if (special) return special;
  const a = r.a, kind = kindOf(a), ripe = Term.isDue(a, r.bal), inv = isInvest(a), fx = a.currency !== U.base(), list = Store.txsIn('0000', '9999').filter(t => t.accountId === a.id || t.toAccountId === a.id), F = n => (hidden() ? '•••••' : U.fx(n, a.currency)), max = p.max || 30;
  return `<div class="top wood"><div class="bar1"><div class="grow"><h1 class="plain ellip">${esc(a.name)}</h1></div>${ib('acctEdit', 'edit', $t('계좌 고치기'), `data-id="${esc(a.id)}"`)}</div></div>
    <div class="blk"><div class="hero">${heroTop(a, `${a.bank ? esc(a.bank) + ' ' : ''}${a.type === 'debt' ? $t('갚을 돈') : kind.value || $t('잔액')}`, !a.archived && (inv ? ['value', $t`${kind.value} 갱신`] : ['adjust', $t('잔액 맞추기')]))}<b class="big num ${r.krw < 0 ? 'red' : ''}">${fx ? F(r.bal) : won(r.bal)}</b>${fx ? `<p class="say num">${r.noRate ? $t('환율을 적으면 원화로 보여드려요.') : $t`약 ${won(r.krw)}`}</p>` : ''}</div>
      ${a.term && r.bal > 0 ? termFacts(a, r.bal, ripe, F) : ''}${inv && (r.bal || r.sold) ? facts([
        r.basis && r.bal && Math.abs(r.gain) >= .005 && [kind.basis, F(r.basis)], r.basis && r.bal && Math.abs(r.gain) >= .005 && [$t`${kind.basis}보다`, `${r.gain >= 0 && !hidden() ? '+' : ''}${F(r.gain)}${hidden() ? '' : ` (${r.gain >= 0 ? '+' : ''}${(r.gain / Math.abs(r.basis) * 100).toFixed(1)}%)`}`],
        r.sold && [$t`팔아서 ${r.sold > 0 || hidden() ? $t('얻은 이익') : $t('본 손실')}`, F(Math.abs(r.sold))], r.bal && [$t('금액을 적은 날'), U.relDays(r.last)]]) : ''}
    ${a.archived ? $t`<div class="row acts"><button class="btn cta wood" data-act="unhide" data-id="${esc(a.id)}">다시 꺼내기</button></div>` : wayButtons(a, ripe ? $t`<button class="btn cta wood" data-act="mature" data-id="${esc(a.id)}">만기 처리</button>` : '') + linkRow([...wayLinks(a, ripe), a.type === 'save' && ['term', `data-id="${esc(a.id)}"`, $t`만기·이자 ${a.term ? $t('고치기') : $t('정하기')}`], a.type === 'save' && !ripe && r.bal > 0 && ['mature', `data-id="${esc(a.id)}"`, $t('해지 기록')], a.type === 'bond' && ['bond', `data-id="${esc(a.id)}"`, $t('이자·만기 정하기')], a.type === 'pension' && ['sell', `data-id="${esc(a.id)}"`, $t('이익·손실 적기')]])}</div>${kind.lots && !a.archived ? $t`<div class="blk"><h2>종목</h2><p>종목마다 수량과 평균 가격을 적어 두면 무엇이 얼마나 올랐는지 보여드리고, 팔 때 번 돈도 계산해 드려요.</p><button class="btn line" style="width:100%;margin-top:18px" data-act="lots" data-id="${esc(a.id)}">종목별로 관리하기</button></div>` : ''}
    <div class="blk list">${list.length ? ledger(list, a, max) + (list.length > max ? $t('<button class="lnk" data-act="acctMore">더 보기</button>') : '') : $t('<p class="empty">아직 기록이 없어요.</p>')}</div>`;
};

/* 팔았을 때: 이익이나 손실만 적는다. 일부만 팔면 판 돈은 계좌에 남고, 전부 팔면 받은 통장으로 옮긴다 */
const sameCur = a => S.accounts.filter(x => x.id !== a.id && !x.archived && x.currency === a.currency && ['cash', 'point', 'save', 'invest'].includes(x.type)).sort((x, y) => (y.type === 'cash') - (x.type === 'cash'));
const toOptions = (list, on, none) => `${none ? `<option value="">${none}</option>` : ''}${list.map(x => `<option value="${esc(x.id)}" ${x.id === on ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
function sellForm(accountId, t, opt = {}) {
  const a = Store.account(t ? t.accountId : accountId); if (!a) { if (t) deleteTx(t); return; }
  const cur = a.currency, k = kindOf(a), stock = a.type === 'invest', dep = isEst(a) && estOf(a).kind === 'deposit', one = ['estate', 'other'].includes(a.type), r = assetRows().find(x => x.a.id === a.id), left = r.basis + r.sold, to = sameCur(a), w = waysFor(a).find(x => x.k === 'sell'), word = w ? w.n : $t('매도');
  let touched = false, win = t ? t.amount >= 0 : true, whole = !t && one, typed = !!t;
  const money = (id, label, hint = '', ph = '0', v = '') => `<div class="field" id="${id}_box"><label for="${id}" id="${id}_l">${label}</label><div class="sfx"><input id="${id}" class="num" inputmode="${modeOf(cur)}" autocomplete="off" placeholder="${ph}" value="${v}"><span class="u">${unitOf(cur)}</span></div>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
  const got = dep ? $t('돌려받은 금액') : $t('판 금액');
  // 새로 적을 때: 판 금액, 받은 곳, 이익이나 손실. 고칠 때는 이익이나 손실만 고친다
  const top = t ? '' : $t`<div class="amt"><div class="in"><input id="s_got" class="num" inputmode="${modeOf(cur)}" autocomplete="off" placeholder="${got}" aria-label="${got}"><span class="u">${unitOf(cur)}</span></div><p class="hint" style="text-align:left;margin-top:10px">${dep ? $t('실제로 받은 금액을 적어 주세요.') : $t('수수료와 세금을 빼고 받은 금액이에요.')}</p></div></div><div class="blk recb"><div id="s_to_box"><label class="lab" for="s_to">돈이 들어오는 계좌</label><select id="s_to"><option value="">이 계좌에 남겨 두기</option>${toOptions(to, one ? (to[0] || {}).id : '')}</select></div>
    ${dep ? '' : $t`<div class="set" style="margin-top:14px"><span class="t">전부 팔았어요<small>계좌에 남은 것이 없을 때 켜 주세요</small></span><button class="toggle" id="s_all" role="switch" aria-label="전부 팔았어요"></button></div>`}`;
  const body = $t`${top}<div id="s_winbox"><div class="field" style="margin-top:${t ? 8 : 14}px"><div class="seg soft" role="group" id="s_kind"><button data-k="1">이익</button><button data-k="0">손실</button></div></div>
    ${money('s_amt', '', stock ? $t('증권사 앱의 ‘실현손익¹’ 금액이에요.') : '', '0', t ? U.maskNumber(String(Math.abs(t.amount)), true) : '')}</div>
    <div class="field"><label for="s_memo">${stock || a.type === 'bond' ? $t('종목 이름') : $t('메모')}</label><input id="s_memo" autocomplete="off" placeholder="적지 않아도 돼요" value="${t ? esc(t.memo) : ''}"></div>`;
  const tail = `${t ? '' : money('s_now', $t`팔고 난 뒤 계좌 ${k.value}`, $t('남은 종목과 계좌에 남겨 둔 돈을 더한 금액이에요. 채워진 금액이 증권사 앱과 다르면 고쳐 주세요.'), $t('바뀌었으면 적어 주세요'))}${stock ? $t('<p class="hint" style="margin-top:14px">¹ 주식을 실제로 팔아서 확정된 이익이나 손실</p>') : ''}`;
  recSheet({ a, t, k: 'sell', title: $t`${word} 기록`, date: ['s_date', $t('판 날짜')], body, tail, foot: footOf(t), opt }, box => {
    const q = s => box.querySelector(s), amt = q('#s_amt'), now = q('#s_now'), got = q('#s_got'), all = q('#s_all'), dest = q('#s_to'), date = q('#s_date');
    const paint = () => {
      U.$$('[data-k]', q('#s_kind')).forEach(b => { const on = (b.dataset.k === '1') === win; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); q('#s_amt_l').textContent = win ? $t('이익') : $t('손실');
      if (all) { all.classList.toggle('on', whole); all.setAttribute('aria-checked', whole); } if (now) q('#s_now_box').hidden = whole; if (dep) q('#s_winbox').hidden = !(U.unmask(amt.value) > 0);
    };
    q('#s_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { win = b.dataset.k === '1'; paint(); guess(); } };
    // 평가금액을 고친 지 하루가 넘었고 이번 이익이나 손실이 거기에 다 들어 있지 않으면, 팔고 난 뒤 금액을 계산해 채워 준다.
    // 다른 종목의 손익이 섞여 방향이 반대면 알 수 없으므로 비워 둔다
    const guess = () => {
      if (!now || touched) return; const v = U.unmask(amt.value) * (win ? 1 : -1), open = r.gain - r.sold, gone = dest.value ? U.unmask(got.value) : 0;
      const off = date.value === U.today() && r.last < U.today() && v && (v > 0 ? open > -.004 && open < v - .004 : open < .004 && open > v + .004), after = +(r.bal + v - open - gone).toFixed(2);
      now.value = off && after > -.004 ? U.maskNumber(String(Math.max(0, after)), true) : '';
    };
    bindAmount(amt, { on: () => { typed = true; guess(); } }); if (now) bindAmount(now, { on: () => { touched = true; } }); date.addEventListener('change', guess);
    // 전부 팔았으면 판 금액에서 산 금액을 빼서 이익이나 손실을 먼저 채워 준다. 고칠 수 있다
    const fill = () => { if (typed) return; const d = U.unmask(got.value) - left; if (whole && got.value) { win = d >= 0; amt.value = Math.abs(d) > .004 ? U.maskNumber(String(+Math.abs(d).toFixed(2)), true) : ''; } else amt.value = ''; };
    if (got) { bindAmount(got, { on: () => { fill(); paint(); guess(); } }); dest.onchange = guess; got.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); (dep ? q('#s_memo') : amt).focus(); } }; }
    if (all) all.onclick = () => { whole = !whole; fill(); paint(); guess(); };
    q('[data-x="save"]').onclick = () => {
      const v = U.unmask(amt.value), g = got ? U.unmask(got.value) : 0, bank = dest ? dest.value : ''; if (!t && (whole || bank) && !(g > 0)) { toast(dep ? $t('금액을 적어 주세요') : $t('판 금액을 적어 주세요')); got.focus(); return; } if (!(v > 0) && !whole && !(g > 0)) { toast($t('금액을 적어 주세요')); (got || amt).focus(); return; }
      const d = date.value || U.today(), base = { currency: cur, rate: t ? t.rate : Store.rateAt(cur, d) || 1, accountId: a.id, date: d, categoryId: null, toAccountId: null }, memo = q('#s_memo').value.trim();
      const sale = { ...base, kind: 'sell', amount: win ? v : -v || 0, memo }; if (t) { saveTx(t, sale); return; }
      if (!whole) {
        if (!bank && !(v > 0)) { toast($t('이익이나 손실을 적어 주세요')); amt.focus(); return; }
        if (now.value.trim()) Store.addTx({ ...base, kind: 'valuation', amount: +(U.unmask(now.value) + (bank ? g : 0)).toFixed(2), memo: '' });
        if (!bank) { saveTx(null, sale); return; }
      } else if (Math.abs(g - (Store.balancesAt(d)[a.id] || { bal: 0 }).bal) > .004) Store.addTx({ ...base, kind: 'valuation', amount: g, memo: '' });
      if (!bank) { saveTx(null, sale); return; }
      if (v > 0) Store.addTx(sale); if (whole && one) Store.updateAccount(a.id, { archived: true });
      saveTx(null, { ...base, kind: 'transfer', amount: g, toAccountId: bank, memo: memo || (whole ? k.sell : '') });
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t) typeNow(got);
  });
}

/* ============================================================ 예금·적금 만기 */
function termForm(id) {
  const a = Store.account(id); if (!a) return;
  const old = a.term, bal = Math.max(0, Store.balances()[id].bal), F = n => U.fx(n, a.currency), to = sameCur(a), start0 = old ? old.start : a.openingDate || U.today(), was = (old && old.rate) || 0;
  let mode = old ? old.mode : /청약|적금/.test(a.name) ? 'saving' : 'deposit', auto = old ? old.auto : false, open = old ? !old.end : /청약|파킹|CMA/i.test(a.name), rates = old && old.rates ? old.rates.slice() : null, fix = false, one = was;
  const custom = old && ![15.4, 0].includes(old.tax);
  openSheet($t('만기와 이자'), $t`<p class="dim" style="margin:2px 0 14px">모르는 칸은 비워 두고 저장해도 돼요.</p><div class="seg soft" role="group" id="t_mode"><button data-k="deposit">한 번에 맡김</button><button data-k="saving">나눠서 넣음</button></div>
    <div class="field" id="t_monthbox"><label for="t_month">다달이 넣는 돈</label><div class="sfx"><input id="t_month" class="num" inputmode="${modeOf(a.currency)}" autocomplete="off" placeholder="정해지지 않았으면 비워 두기" value="${old && old.monthly ? U.maskNumber(String(old.monthly), true) : ''}"><span class="u">${unitOf(a.currency)}</span></div></div>
    <div class="field"><label for="t_start">시작한 날</label><input type="date" id="t_start" value="${start0}"></div>
    <div class="field"><div class="lab">만기</div><div class="seg soft" role="group" id="t_open"><button data-o="0">있음</button><button data-o="1">없음</button></div><p class="hint" id="t_openh">주택청약종합저축, 파킹통장¹처럼 만기가 없는 통장이에요.<br>¹ 언제든 넣고 뺄 수 있고 날마다 이자가 붙는 통장</p></div>
    <div id="t_endbox"><div class="field"><label for="t_end">만기일</label><input type="date" id="t_end" value="${old && old.end ? old.end : U.addMonths(start0, 12)}"><div class="chips" id="t_len" style="margin-top:8px">${[[6, $t('6개월')], [12, $t('1년')], [24, $t('2년')], [36, $t('3년')]].map(([n, w]) => `<button class="chip" data-n="${n}">${w}</button>`).join('')}</div></div></div>
    <div class="field"><label for="t_rate">연 이율</label><div class="sfx"><input id="t_rate" class="num" inputmode="decimal" autocomplete="off" placeholder="모르면 비워 두기" value="${was || ''}"><span class="u">%</span></div><div id="t_hist"></div></div>
    <div class="note" id="t_chg" style="margin-top:12px"><b>이율이 언제 바뀌었나요?</b><div class="seg soft" role="group" id="t_fix" style="margin-top:12px;background:#fff"><button data-f="0">날짜 적기</button><button data-f="1">잘못 적어서 고침</button></div><input type="date" id="t_from" value="${U.today()}" aria-label="이율이 바뀐 날" style="margin-top:10px"></div>
    <div id="t_tobox"><div class="field"><label for="t_to">만기에 받을 통장</label><select id="t_to">${toOptions(to, old ? old.to : (to[0] || {}).id, $t('그때 고르기'))}</select></div>
    <div class="set"><span class="t">만기일에 저절로 기록<small>끄면 만기일에 금액을 확인하고 기록해요</small></span><button class="toggle" id="t_auto" role="switch" aria-label="만기일에 저절로 기록"></button></div></div>
    <details class="more" ${old && (custom || old.tax === 0 || old.comp === 'compound') ? 'open' : ''}><summary>세금과 이자 방식</summary>
      <div class="field"><label for="t_tax">이자에서 떼는 세금</label><select id="t_tax"><option value="15.4">일반 15.4%</option><option value="0" ${old && old.tax === 0 ? 'selected' : ''}>비과세 0%</option><option value="x" ${custom ? 'selected' : ''}>직접 적기</option></select></div>
      <div class="field" id="t_taxbox"><label for="t_taxv">세율</label><div class="sfx"><input id="t_taxv" class="num" inputmode="decimal" autocomplete="off" placeholder="${eg('5.0')}" value="${custom ? old.tax : ''}"><span class="u">%</span></div></div>
      <div class="field"><label for="t_comp">이자 방식</label><select id="t_comp"><option value="simple">단리¹</option><option value="compound" ${old && old.comp === 'compound' ? 'selected' : ''}>월복리²</option></select><p class="hint">¹ 원금에만 이자가 붙는 방식<br>² 다달이 붙은 이자에도 다시 이자가 붙는 방식</p></div></details>
    <div class="note num" id="t_sum" style="margin-top:20px"></div>
    <div class="foot"><div class="row">${old ? $t('<button class="btn red" data-x="del" style="flex:.6 1 0">지우기</button>') : $t('<button class="btn line" data-close style="flex:.6 1 0">나중에</button>')}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), val = s => Number(String(q(s).value).replace(/[^\d.]/g, '')) || 0, last = () => (rates ? rates[rates.length - 1].rate : one), changed = () => last() > 0 && val('#t_rate') > 0 && val('#t_rate') !== last();
    // 이율을 새로 적었으면: 바뀐 날을 적은 때는 옛 이율을 남겨 두고, 잘못 적은 것이면 그 자리를 고친다
    const history = () => {
      const r = val('#t_rate'), from = q('#t_from').value || U.today(); if (!(r > 0)) return null; if (!changed()) return rates; if (fix) return rates && [...rates.slice(0, -1), { ...rates[rates.length - 1], rate: r }];
      const kept = (rates || [{ from: q('#t_start').value, rate: last() }]).filter((x, i) => !i || x.from < from); return from > q('#t_start').value ? [...kept, { from, rate: r }] : null;
    };
    const read = () => { const v = { mode, start: q('#t_start').value, end: open ? null : q('#t_end').value, rate: val('#t_rate') || null, rates: history(), comp: q('#t_comp').value, tax: q('#t_tax').value === 'x' ? val('#t_taxv') : Number(q('#t_tax').value), monthly: mode === 'saving' ? U.unmask(q('#t_month').value) : 0, to: open ? null : q('#t_to').value || null }; return { ...v, auto: auto && !!v.to && Term.enough(v) }; };
    const segs = (at, key, on) => U.$$(`[data-${key}]`, q(at)).forEach(b => { const y = b.dataset[key] === on; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    const paint = () => {
      segs('#t_mode', 'k', mode); segs('#t_open', 'o', open ? '1' : '0'); segs('#t_fix', 'f', fix ? '1' : '0');
      q('#t_monthbox').hidden = mode !== 'saving'; q('#t_taxbox').hidden = q('#t_tax').value !== 'x'; q('#t_auto').classList.toggle('on', auto); q('#t_auto').setAttribute('aria-checked', auto);
      q('#t_endbox').hidden = q('#t_tobox').hidden = open; q('#t_openh').hidden = !open; q('#t_chg').hidden = !changed(); q('#t_from').hidden = fix;
      q('#t_hist').innerHTML = rates ? `<dl class="facts num" style="margin-top:10px">${rates.map((x, i) => `<div><dt>${i ? $t`${U.fmtDay(x.from)}부터` : $t('처음')}</dt><dd>${x.rate}%${i ? $t` <button class="lnk" data-r="${i}" style="margin-left:10px" aria-label="${U.fmtDay(x.from)}부터 ${x.rate}% 지우기">지우기</button>` : ''}</dd></div>`).join('')}</dl>` : '';
      const v = read(); U.$$('[data-n]', box).forEach(b => b.classList.toggle('on', !!v.start && U.addMonths(v.start, +b.dataset.n) === v.end));
      const c = Term.clean(v), p = c && c.end && (mode === 'saving' || bal > 0) ? Term.calc(c, bal, digitsOf(a)) : null, y = c && !c.end ? Term.yearly({ ...a, term: c }, bal) : null, sum = q('#t_sum');
      sum.innerHTML = p && p.known ? $t`<b class="t3">만기에 ${F(p.total)}</b><br>${mode === 'saving' ? $t`${p.count}번 넣은 ` : ''}원금 ${F(p.put)}, 이자 ${F(p.gross)}${p.tax ? $t`, 세금 ${F(p.tax)}` : ''}<br>은행이 주는 금액과 조금 다를 수 있어요.` : y ? $t`<b class="t3">1년에 이자 약 ${F(y.net)}</b><br>지금 잔액과 이율이 그대로일 때, 세금을 뺀 금액이에요.`
        : v.start && v.end && v.end <= v.start ? $t('만기일이 시작한 날보다 뒤여야 해요.') : v.rate > 100 ? $t('이율을 확인해 주세요.') : v.rate > 0 && mode === 'deposit' && !bal ? $t('맡긴 돈이 0원이에요. 이 계좌로 이체를 적으면 이자를 계산해 드려요.') : v.rate > 0 && !open && mode === 'saving' ? $t('다달이 넣는 돈을 적으면 만기에 받을 돈을 계산해 드려요.') : ''; sum.hidden = !sum.innerHTML;
    };
    q('#t_mode').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { mode = b.dataset.k; paint(); } };
    q('#t_open').onclick = e => { const b = e.target.closest('[data-o]'); if (b) { open = b.dataset.o === '1'; paint(); } };
    q('#t_fix').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { fix = b.dataset.f === '1'; paint(); } };
    q('#t_hist').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; rates = rates.filter((x, i) => i !== +b.dataset.r); const r = rates[rates.length - 1].rate; if (rates.length < 2) { one = r; rates = null; } q('#t_rate').value = r; paint(); };
    q('#t_len').onclick = e => { const b = e.target.closest('[data-n]'); if (b && q('#t_start').value) { q('#t_end').value = U.addMonths(q('#t_start').value, +b.dataset.n); paint(); } };
    q('#t_auto').onclick = () => { if (!auto && !q('#t_to').value) { toast($t('만기에 받을 통장을 먼저 골라 주세요')); return; } if (!auto && !Term.enough(read())) { toast(val('#t_rate') > 0 ? $t('다달이 넣는 돈을 적어야 저절로 기록할 수 있어요') : $t('이율을 적어야 저절로 기록할 수 있어요')); return; } auto = !auto; paint(); };
    bindAmount(q('#t_month'), { on: paint }); ['#t_rate', '#t_taxv'].forEach(s => { q(s).oninput = paint; }); ['#t_start', '#t_end', '#t_tax', '#t_comp', '#t_to', '#t_from'].forEach(s => { q(s).onchange = paint; });
    q('[data-x="save"]').onclick = () => {
      const v = Term.clean(read()); if (!v) { toast(val('#t_rate') > 100 ? $t('이율을 확인해 주세요') : $t('날짜를 확인해 주세요')); return; }
      Store.updateAccount(id, { term: v }); closeSheet(); runDue(); render(); savedToast($t('저장했어요'));
    };
    if (old) q('[data-x="del"]').onclick = () => { Store.updateAccount(id, { term: null }); closeSheet(); render(); savedToast($t('만기 정보를 지웠어요')); };
    paint();
  });
}
// 만기 기록: 이자는 수입으로, 통장으로 받은 돈은 이체로 적는다. again이 있으면 그 자리에서 다시 맡긴다
function settle(a, { net, to, date, again, early }) {
  const cur = a.currency, base = { date, currency: cur, rate: Store.rateAt(cur, date) || 1, accountId: a.id }, bal = Store.balances()[a.id].bal, move = (amount, memo) => Store.addTx({ ...base, kind: 'transfer', amount, toAccountId: to, categoryId: null, memo });
  if (net > 0) Store.addTx({ ...base, kind: 'income', amount: net, categoryId: Store.category('i_interest') ? 'i_interest' : 'i_etc', memo: $t`${a.name} 이자` });
  if (again) { if (to && net > 0) move(net, $t`${a.name} 이자`); Store.updateAccount(a.id, { term: { ...a.term, start: date, end: again.end, rate: again.rate, rates: undefined } }); }
  else { move(+(bal + net).toFixed(2), `${a.name} ${early ? $t('해지') : $t('만기')}`); Store.updateAccount(a.id, { term: null, archived: true }); }
}
// 다달이 넣기로 한 돈과 계좌 잔액이 다르면 빠뜨린 기록이 있다는 뜻이다
const missed = (a, bal, p) => a.term.mode === 'saving' && Math.abs(bal - p.put) > .004;
// 저절로 기록하기로 한 만기. 받을 통장이 없어졌거나 잔액이 맞지 않으면 건너뛰고 직접 확인하게 한다
function autoMature() {
  const done = [], bal = Store.balances();
  S.accounts.filter(a => a.term && a.term.auto && Term.isDue(a, bal[a.id].bal)).forEach(a => { const to = Store.account(a.term.to); if (!to || to.archived || to.currency !== a.currency) return; const p = Term.plan(a, bal[a.id].bal); if (!p.known || missed(a, bal[a.id].bal, p)) return; settle(a, { net: p.net, to: to.id, date: a.term.end }); done.push([a.name, to.name]); });
  return done;
}
// 만기 처리. 만기 전이거나 만기가 없는 통장이면 해지로 적는다
function matureForm(id) {
  const a = Store.account(id); if (!a) return;
  const bal = Store.balances()[id].bal, t = a.term || {}, early = !Term.isDue(a, bal), p = !early && Term.plan(a, bal), known = !!p && p.known, F = n => U.fx(n, a.currency), to = sameCur(a), len = early ? null : Term.months(t.start, t.end), span = d => (len.whole ? U.addMonths(d, len.n) : U.addDays(d, U.daysBetween(t.start, t.end))), rate = Term.rateOn(t, U.today());
  let again = false, keep = true;
  openSheet(`${a.name} ${early ? $t('해지') : $t('만기')}`, $t`${facts(known ? [[$t('원금'), F(bal)], [$t('이자'), `+${F(p.gross)}`], [$t('세금'), p.tax ? `-${F(p.tax)}` : $t('없음')]] : [[$t('원금'), F(bal)]])}${known && missed(a, bal, p) ? $t`<p class="hint">${p.count}번 넣으면 원금이 ${F(p.put)}인데 계좌 잔액과 달라요. 빠뜨린 기록이 있으면 먼저 적거나 ‘잔액 맞추기’를 해 주세요.</p>` : ''}
    <div class="field"><label for="m_net">세금을 빼고 받은 이자</label><div class="sfx"><input id="m_net" class="num" inputmode="${modeOf(a.currency)}" autocomplete="off" placeholder="0" value="${known ? U.maskNumber(String(p.net), true) : ''}"><span class="u">${unitOf(a.currency)}</span></div><p class="hint">${known ? $t('앱이 계산한 금액이에요. 은행에서 받은 금액과 다르면 고쳐 주세요.') : $t('은행에서 받은 이자를 적어 주세요. 원금과 따로 수입으로 적어요.')}</p></div>
    ${early ? '' : $t('<div class="field"><div class="seg soft" role="group" id="m_kind"><button data-k="0">통장으로 받기</button><button data-k="1">다시 맡기기</button></div></div>')}
    <div id="m_again"><div class="set"><span class="t">이자도 함께 맡기기</span><button class="toggle" id="m_keep" role="switch" aria-label="이자도 함께 맡기기"></button></div>
      <div class="field"><label for="m_rate">새 연 이율</label><div class="sfx"><input id="m_rate" class="num" inputmode="decimal" autocomplete="off" placeholder="모르면 비워 두기" value="${rate || ''}"><span class="u">%</span></div></div>
      <div class="field"><label for="m_end">새 만기일</label><input type="date" id="m_end" value="${early ? '' : span(t.end)}"></div></div>
    <div class="field" id="m_tobox"><label for="m_to">받은 통장</label><select id="m_to">${toOptions(to, t.to, to.length ? '' : $t('통화가 같은 통장이 없어요'))}</select></div>
    <div class="field"><label for="m_date">날짜</label><input type="date" id="m_date" value="${early ? U.today() : t.end}"></div>
    <div class="note num" id="m_sum" style="margin-top:18px"></div>
    <div class="foot"><button class="btn cta wood" data-x="save">기록</button></div>`, box => {
    const q = s => box.querySelector(s);
    const paint = () => {
      const net = U.unmask(q('#m_net').value), dest = Store.account(q('#m_to').value);
      U.$$('#m_kind [data-k]', box).forEach(b => { const on = (b.dataset.k === '1') === again; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      q('#m_again').hidden = !again; q('#m_keep').classList.toggle('on', keep); q('#m_keep').setAttribute('aria-checked', keep); q('#m_tobox').hidden = again && keep;
      q('#m_sum').innerHTML = again ? $t`<b>${F(+(bal + (keep ? net : 0)).toFixed(2))}</b>을 다시 맡겨요.${keep || !dest ? '' : $t`<br>이자 ${F(net)}은 ${esc(toward(dest.name))} 옮겨요.`}` : $t`<b>${F(+(bal + net).toFixed(2))}</b>을 ${dest ? esc(toward(dest.name)) : $t('통장으로')} 옮겨요.<br>이 계좌는 숨긴 계좌로 들어가요.`;
    };
    if (!early) q('#m_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { again = b.dataset.k === '1'; paint(); } }; q('#m_keep').onclick = () => { keep = !keep; paint(); }; q('#m_to').onchange = paint; bindAmount(q('#m_net'), { on: paint });
    q('[data-x="save"]').onclick = () => {
      const net = U.unmask(q('#m_net').value), date = q('#m_date').value || (early ? U.today() : t.end), dest = q('#m_to').value, end = q('#m_end').value, rate = Number(q('#m_rate').value) || null;
      if ((!again || !keep) && !dest) { toast($t('받을 통장을 먼저 등록해 주세요')); return; } if (again && (!end || end <= date)) { toast($t('새 만기일을 확인해 주세요')); return; } if (again && rate > 100) { toast($t('이율을 확인해 주세요')); return; }
      settle(a, { net, to: again && keep ? null : dest, date, early, again: again ? { end, rate } : null });
      Store.flush().then(() => { closeSheets(); if (!again) App.pages = App.pages.filter(x => !(x.name === 'acct' && x.id === id)); render(); toast(again ? $t('다시 맡겼어요') : $t('기록했어요')); }, () => { closeSheets(); render(); saveErrorSheet(); });
    };
    paint();
  });
}

/* 평가금액 갱신 / 잔액 맞추기 */
function pickValuation(rows) {
  openSheet($t('어떤 계좌인가요?'), rows.map(r => `<button class="li" data-id="${esc(r.a.id)}">${Icon.chip(Icon.ACCT[r.a.type])}<span class="t">${esc(r.a.name)}<small>${wroteOn(r.last)}</small></span><span class="a num">${won(r.krw)}</span></button>`).join(''), box => U.$$('[data-id]', box).forEach(b => { b.onclick = () => { closeSheet(); updateValue(b.dataset.id); }; }));
}
function valuationForm(accountId, t, mode) {
  mode = t ? t.kind : mode || 'valuation';
  const a = Store.account(t ? t.accountId : accountId); if (!a) { if (t) deleteTx(t); return; }
  const cur = a.currency, val = mode === 'valuation', debt = a.type === 'debt', sign = debt ? -1 : 1, on = d => Store.balancesAt(d)[a.id] || { bal: 0, basis: 0 };
  let was = t ? { bal: Store.balanceBefore(t.id), basis: Store.isFirstValue(t.id) ? 0 : 1 } : on(U.today());
  const word = kindOf(a).value || $t('평가금액'), what = val ? word : debt ? $t('갚을 금액') : $t('잔액');
  openSheet(val ? $t`${word} 갱신` : $t('잔액 맞추기'), $t`<p class="dim" style="margin:2px 0 14px">${val ? $t`${a.type === 'invest' ? $t('증권사 앱에 보이는 금액을 그대로 적어 주세요. ') : ''}달라진 금액은 이익이나 손실로 치지 않아요. 이익과 손실은 팔았을 때 ‘매도’에 적어요.` : $t('실제 금액을 적으면 맞춰 드려요. 달라진 금액은 수입·지출에 넣지 않아요.')}</p>
    <div class="between" style="margin:22px 0"><span class="dim">지금 적혀 있는 ${what}</span><b class="num" id="v_was"></b></div>
    <div class="field" style="margin-top:0"><label for="v_amt">${val ? $t`새 ${word}` : $t`실제 ${what}`}</label><div class="sfx"><input id="v_amt" class="num" inputmode="${val || debt ? modeOf(cur) : 'text'}" autocomplete="off" value="${t ? U.maskNumber(String(t.amount * sign || 0), true, true) : ''}"><span class="u">${unitOf(cur)}</span></div><p class="hint num" id="v_hint"></p></div>
    <div class="field"><label for="v_date">날짜</label><input type="date" id="v_date" value="${t ? t.date : U.today()}"></div>
    <div class="field"><label for="v_memo">메모</label><input id="v_memo" autocomplete="off" value="${t ? esc(t.memo) : ''}"></div>
    <div class="foot"><div class="row">${t ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), el = q('#v_amt'), date = q('#v_date');
    const paint = () => {
      const v = U.unmask(el.value) * sign, d = v - was.bal, first = val && Math.abs(was.bal) < 1e-9 && Math.abs(was.basis) < 1e-9;
      q('#v_was').textContent = U.fx(was.bal * sign || 0, cur);
      q('#v_hint').textContent = !el.value ? '' : first ? $t`처음 적는 금액은 ${kindOf(a).basis || $t('원금')}으로 봐요.` : $t`달라진 금액 ${d >= 0 ? '+' : ''}${U.fx(d, cur)}`;
    };
    bindAmount(el, { minus: () => !val, on: paint });
    date.onchange = () => { if (!t) { was = on(date.value || U.today()); paint(); } };
    q('[data-x="save"]').onclick = () => {
      if (!el.value.trim()) { toast($t('금액을 적어 주세요')); el.focus(); return; }
      const d = date.value || U.today(), p = { kind: mode, amount: U.unmask(el.value) * sign || 0, currency: cur, rate: t ? t.rate : Store.rateAt(cur, d) || 1, accountId: a.id, date: d, memo: q('#v_memo').value.trim(), categoryId: null, toAccountId: null };
      // 등록할 때 금액을 비워 둔 계좌에 돈을 넣은 적이 있으면, 늘어난 만큼이 값이 오른 것인지 원래 있던 돈인지 한 번만 물어본다
      const gap = p.amount - was.bal;
      if (!t && val && Store.unsure(a.id) && Math.abs(was.bal) > 1e-9 && gap > 0) {
        openSheet($t('원래 있던 돈인가요?'), $t`<p class="lead" style="margin:6px 0 20px">넣은 돈보다 ${U.fx(gap, cur)} 많아요. 계좌를 등록하기 전부터 있던 돈이면 원금에 넣을게요.</p><div class="row"><button class="btn line" data-x="n">값이 올랐어요</button><button class="btn cta wood" data-x="y">원래 있었어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); saveTx(t, { ...p, base: true }); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); saveTx(t, p); }; });
        return;
      }
      saveTx(t, p);
    };
    if (t) q('[data-x="del"]').onclick = () => deleteTx(t);
    paint(); if (!t) el.focus({ preventScroll: true });
  });
}

/* 환율 */
// c와 기준 화폐 b 사이의 환율을 적는 칸. 숫자가 1보다 작아지면 방향을 뒤집는다: 달러가 기준이면 '원 1 = 0.0007달러'가 아니라 '1달러에 1,400원'으로 적는다
function ratePair(c, b, r) {
  const C = CURRENCIES[c], B = CURRENCIES[b], per = C.near / B.near * C.per < 1 ? 0 : C.per, v = !r ? 0 : per ? r * per : 1 / r;
  return { label: per ? `${C.name} ${per}` : $t`${C.name}, ${B.name} 1당`, unit: unitOf(per ? b : c), text: v ? U.maskNumber(String(+v.toFixed(v < 10 ? 4 : 2)), true) : '', read: s => { const x = U.unmask(s); return x > 0 ? (per ? x / per : 1 / x) : 0; } };
}
const rateField = (id, f, tail = '') => `<div class="field" style="margin-top:12px"><label for="${id}">${f.label}${tail}</label><div class="sfx"><input id="${id}" class="num" inputmode="decimal" autocomplete="off" value="${f.text}"><span class="u">${f.unit}</span></div></div>`;
function ratesForm() {
  const base = U.base(), used = Store.usedCurrencies(), list = [...used, ...Object.keys(CURRENCIES).filter(c => c !== base && !used.includes(c))].map(c => ({ c, f: ratePair(c, base, Store.rate(c)) })), up = Store.ratesUpdatedAt();
  openSheet($t('환율'), $t`<p class="dim" style="margin:2px 0 6px">가끔 한 번씩만 고쳐도 외화 자산이 모두 다시 계산돼요.${up ? $t` 마지막으로 고친 날은 ${U.fmtDate(up)}이에요.` : ''}</p>
    ${list.map(({ c, f }) => rateField('r_' + c, f, used.includes(c) ? $t(' (쓰는 중)') : '')).join('')}
    <div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    list.forEach(({ c }) => bindAmount(box.querySelector('#r_' + c)));
    box.querySelector('[data-x="save"]').onclick = () => {
      list.forEach(({ c, f }) => { const s = box.querySelector('#r_' + c).value, v = f.read(s); if (v > 0 && s !== f.text) Store.setRate(c, v); });
      closeSheet(); render(); savedToast($t('환율을 저장했어요'));
    };
  });
}
/* 기본 화폐: 합계, 달력, 예산을 보여주는 화폐. 계좌의 통화는 그대로다 */
function baseForm() {
  const now = U.base(), any = [S, ...Object.values(Store.others())].some(d => d.accounts.length || d.txs.length || d.settings.budgetTotal); let to = now;
  openSheet($t('기본 화폐'), $t`<p class="dim" style="margin:2px 0 14px">합계, 달력, 예산, 통계를 이 화폐로 보여드려요. 계좌마다 정한 통화는 바뀌지 않아요.</p>
    <div class="chips" id="bc_list">${Object.entries(CURRENCIES).map(([k, v]) => `<button class="chip" data-c="${k}">${v.name}<small>${k}</small></button>`).join('')}</div><div id="bc_rate"></div>
    <div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    const q = s => box.querySelector(s); let f = null;
    const paint = () => {
      U.$$('[data-c]', box).forEach(b => { b.classList.toggle('on', b.dataset.c === to); b.setAttribute('aria-pressed', b.dataset.c === to); });
      f = to !== now && any ? ratePair(to, now, Store.rate(to)) : null; q('#bc_rate').innerHTML = f ? rateField('bc_r', f) + $t`<p class="hint">지난 기록은 적어 둔 그날 환율로, 예산과 목표는 이 환율로 바꿔요. ${multi() ? $t('모든 장부가 함께 바뀌어요.') + ' ' : ''}다시 ${toward(CURRENCIES[now].name)} 돌리면 금액도 돌아와요.</p>` : ''; if (f) bindAmount(q('#bc_r'));
    };
    q('#bc_list').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { to = b.dataset.c; paint(); } }; paint();
    q('[data-x="save"]').onclick = () => {
      if (to === now) { closeSheet(); return; } const el = q('#bc_r'), r = !f ? CURRENCIES[to].near / CURRENCIES[now].near : el.value === f.text ? Store.rate(to) : f.read(el.value); if (!(r > 0)) { toast($t('환율을 적어 주세요')); el.focus(); return; }
      if (f && el.value !== f.text) Store.setRate(to, r); Store.setBase(to, r); S = Store.get(); U.setBase(to); closeSheet(); render(); savedToast($t`기본 화폐를 ${toward(CURRENCIES[to].name)} 바꿨어요`);
    };
  });
}

/* 카테고리 */
const byHandOrder = type => !!(S.settings.catMine || {})[type];
PAGES.cats = () => {
  const block = (t, name) => {
    const xs = S.categories.filter(c => c.type === t), on = App.catMove === t;
    return `<div class="blk"><div class="between catb"><h2>${name}</h2><div>${on ? $t`<button class="lnk" data-act="catSort" data-v="${t}">많이 쓴 순서로</button><button class="lnk" data-act="catMove" data-v="">완료</button>` : $t`<button class="lnk" data-act="catMove" data-v="${t}">순서 바꾸기</button><button class="lnk" data-act="catNew" data-v="${t}">추가</button>`}</div></div>
      ${on ? $t`<p class="hint" style="margin:0 0 8px">오른쪽 손잡이를 잡고 위아래로 옮겨 주세요. ${byHandOrder(t) ? $t('기록할 때도 이 순서로 나와요.') : $t('옮기지 않으면 기록할 때 많이 쓴 것부터 나와요.')}</p><div class="drag" data-type="${t}">${xs.map(c => $t`<div class="li mv" data-id="${esc(c.id)}">${Icon.chip(Icon.cat(c))}<span class="t">${esc(catName(c))}</span><button class="grip" aria-label="${esc(catName(c))} 옮기기, 위아래 화살표 키">${Icon.svg('grip', 24, 2.2)}</button></div>`).join('')}</div>` : xs.map(c => li('cat', `data-id="${esc(c.id)}"`, Icon.cat(c), esc(catName(c)), '')).join('')}</div>`;
  };
  return subTop($t('카테고리'), '', multi() ? bookName() : '') + block('expense', $t('지출')) + block('income', $t('수입'));
};
/* 끌어서 순서 바꾸기: 잡은 줄은 손가락을 따라가고, 이웃 줄의 가운데를 넘으면 이웃이 자리를 비킨다 */
function setCatOrder(type, ids, mine = true) {
  const of = t => S.categories.filter(c => c.type === t), next = ids.map(id => Store.category(id)).filter(Boolean); if (next.length !== of(type).length) return;
  S.categories = [...(type === 'expense' ? next : of('expense')), ...(type === 'income' ? next : of('income')), ...S.categories.filter(c => !['expense', 'income'].includes(c.type))];
  S.settings.catMine = { ...S.settings.catMine, [type]: mine }; Store.save(true);
}
function sortCats(type) {
  const n = {}, since = U.addDays(U.today(), -120); S.txs.forEach(t => { if (t.categoryId && t.date >= since) n[t.categoryId] = (n[t.categoryId] || 0) + 1; });
  setCatOrder(type, S.categories.filter(c => c.type === type).map((c, i) => ({ id: c.id, i })).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || a.i - b.i).map(x => x.id), false); render(); savedToast($t('많이 쓴 순서로 맞췄어요'));
}
const orderIn = box => U.$$('.mv', box).map(x => x.dataset.id);
document.addEventListener('pointerdown', e => {
  const g = e.target.closest && e.target.closest('.grip'); if (!g || e.button) return; e.preventDefault(); g.focus({ preventScroll: true });
  const row = g.closest('.mv'), box = row.parentElement, before = orderIn(box).join(), grab = e.clientY - row.getBoundingClientRect().top; let y = e.clientY, run = true; row.classList.add('held'); try { g.setPointerCapture(e.pointerId); } catch (err) { /* 없어도 document가 받는다 */ }
  const place = () => {
    row.style.transform = ''; let d = y - grab - row.getBoundingClientRect().top;
    for (let k = 0; k < 60; k++) {
      const n = row.nextElementSibling, p = row.previousElementSibling;
      if (n && d > n.offsetHeight / 2) { d -= n.offsetHeight; box.insertBefore(n, row); } else if (p && d < -p.offsetHeight / 2) { d += p.offsetHeight; row.after(p); } else break;
    }
    const lim = [row.previousElementSibling ? -1e4 : -12, row.nextElementSibling ? 1e4 : 12]; row.style.transform = `translateY(${U.clamp(d, lim[0], lim[1])}px)`;
  };
  // 화면 끝에 가까이 가면 저절로 밀어 올리고 내린다
  const tick = () => { if (!run) return; const v = y < 110 ? (y - 110) / 8 : y > innerHeight - 90 ? (y - innerHeight + 90) / 8 : 0; if (v) { window.scrollBy(0, U.clamp(v, -14, 14)); place(); } requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const move = ev => { if (ev.pointerId !== e.pointerId) return; y = ev.clientY; place(); };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return; run = false; ['pointermove', 'pointerup', 'pointercancel'].forEach((k, i) => document.removeEventListener(k, i ? end : move)); row.style.transform = ''; row.classList.remove('held');
    if (box.isConnected && orderIn(box).join() !== before) { setCatOrder(box.dataset.type, orderIn(box)); savedToast($t('순서를 바꿨어요')); }
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
});
document.addEventListener('keydown', e => {
  const g = e.target.closest && e.target.closest('.grip'), up = e.key === 'ArrowUp'; if (!g || (!up && e.key !== 'ArrowDown')) return; e.preventDefault();
  const row = g.closest('.mv'), other = up ? row.previousElementSibling : row.nextElementSibling; if (!other) return; if (up) row.after(other); else row.before(other); setCatOrder(row.parentElement.dataset.type, orderIn(row.parentElement)); row.scrollIntoView({ block: 'nearest' });
});
/* 새 카테고리는 비슷한 아이콘을 쓰는 카테고리 바로 아래에 둔다. 비슷한 것이 없으면 '기타' 앞이다.
   맨 끝에 붙이면 기록 창과 예산 창에서 한참 내려가야 보인다 */
function placeCategory(cats, x) {
  const spot = ic => { for (const k in Icon.GROUPS) { const n = Icon.GROUPS[k].findIndex(i => i[0] === ic); if (n >= 0) return [k, n]; } return ['', 0]; }, [g, n] = spot(Icon.cat(x)), last = k => /^._etc/.test(k.id); let best = -1, gap = 99;
  // 아이콘 묶음 안에서 가장 가까운 것 (과자는 커피 옆, 외식은 밥 옆). 같으면 아래쪽 것
  cats.forEach((c, i) => { if (c.type !== x.type || last(c) || !g) return; const [k, m] = spot(Icon.cat(c)); if (k === g && Math.abs(m - n) <= gap) { gap = Math.abs(m - n); best = i; } });
  const etc = cats.findIndex(c => c.type === x.type && last(c)), end = cats.reduce((n, c, i) => (c.type === x.type ? i + 1 : n), cats.length);
  cats.splice(best >= 0 ? best + 1 : etc >= 0 ? etc : end, 0, x); return best >= 0 ? cats[best] : null;
}
// 2.4.3까지는 새 카테고리가 맨 끝에 붙었다. 순서를 직접 정하지 않은 사람의 것은 한 번만 제자리로 옮긴다
function settleCats(d) {
  if (d.settings.catSet) return false; d.settings.catSet = true;
  ['expense', 'income'].forEach(type => { const own = d.categories.filter(c => c.type === type), etc = own.findIndex(c => /^._etc/.test(c.id)); if (etc < 0 || (d.settings.catMine || {})[type]) return; own.slice(etc + 1).filter(c => !DEFAULT_CATEGORIES.some(x => x.id === c.id)).forEach(c => { d.categories.splice(d.categories.indexOf(c), 1); placeCategory(d.categories, c); }); });
  return true;
}
// 카테고리를 함께 쓰는 다른 장부: 개인 장부를 나눠 쓰면 같은 카테고리에서 시작한다. 사업이나 모임 장부처럼 카테고리가 다르면 뺀다
const sameCats = () => { const mine = new Set(S.categories.map(c => c.id)); return Object.entries(Store.others()).filter(([id, d]) => Store.bookOf(id) && d.categories.filter(c => mine.has(c.id)).length >= Math.min(mine.size, d.categories.length) / 2).map(([id]) => Store.bookOf(id)); };
function categoryForm(id, type, then) {
  const c = id ? Store.category(id) : null, count = c ? S.txs.filter(t => t.categoryId === id).length : 0; let ic = c ? Icon.cat(c) : 'tag', picked = !!c;
  const near = multi() ? sameCats() : []; let share = near.length > 0;
  const tile = k => `<button data-k="${k}" aria-label="${$t(Icon.NAMES[k] || k)}">${Icon.pic(k, 30)}</button>`;
  openSheet(c ? $t('카테고리 고치기') : $t`${type === 'income' ? $t('수입') : $t('지출')} 카테고리 추가`, $t`<div class="field" style="margin-top:8px"><label for="c_name">이름</label><input id="c_name" autocomplete="off" placeholder="${eg($t('편의점'))}" value="${c ? esc(catName(c)) : ''}"></div>
    ${near.length ? $t`<div class="set" style="margin-top:14px"><span class="t">다른 장부도 함께 바꾸기<small>${near.map(b => esc(b.name)).join(', ')}</small></span><button class="toggle on" id="c_share" role="switch" aria-checked="true" aria-label="다른 장부도 함께 바꾸기"></button></div>` : ''}
    <div class="field" id="c_sug"></div>
    <div class="field" id="c_ic">${Object.entries(Icon.GROUPS).map(([g, list]) => `<h3 class="dayh"><span>${$t(g)}</span></h3><div class="icons">${list.map(x => tile(x[0])).join('')}</div>`).join('')}</div>
    <div class="foot fix"><div class="row">${c ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const name = box.querySelector('#c_name'), sug = box.querySelector('#c_sug'), paint = () => U.$$('[data-k]', box).forEach(b => { const on = b.dataset.k === ic; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    // 이름을 치면 어울리는 아이콘을 맨 위에 모아 준다. 손으로 고르기 전까지는 첫 번째를 골라 둔다
    const guess = () => { const xs = Icon.suggest(name.value); sug.hidden = !xs.length; sug.innerHTML = $t`<h3 class="dayh"><span>어울리는 아이콘</span></h3><div class="icons">${xs.map(tile).join('')}</div>`; if (!picked) ic = xs[0] || 'tag'; paint(); };
    name.oninput = guess; guess();
    box.onclick = e => { const b = e.target.closest('[data-k]'); if (b) { ic = b.dataset.k; picked = true; paint(); } };
    const sw = box.querySelector('#c_share'); if (sw) sw.onclick = () => { share = !share; sw.classList.toggle('on', share); sw.setAttribute('aria-checked', share); };
    box.querySelector('[data-x="save"]').onclick = () => {
      const n = name.value.trim(); if (!n) { toast($t('이름을 적어 주세요')); name.focus(); return; }
      const was = c && { ...c }, x = c || { id: U.uid('c'), type: type || 'expense', at: U.today() }; if (!c || n !== catName(c)) x.name = n; x.ic = ic; const by = c ? null : placeCategory(S.categories, x);
      // 다른 장부: 같은 카테고리를 찾아 이름과 아이콘을 바꾸고, 새 카테고리는 같은 이름이 없을 때 넣는다
      if (share) near.forEach(b => Store.tend(b.id, d => { const o = d.categories.find(y => y.id === x.id) || d.categories.find(y => y.type === x.type && y.name === (was || x).name); if (o) { if (was) Object.assign(o, { name: x.name, ic: x.ic }); } else if (!was) placeCategory(d.categories, { ...x }); }).catch(() => {}));
      Store.save(true); closeSheet(); if (then) then(x); else render(); savedToast(by ? $t`${esc(catName(by))} 아래에 넣었어요` : $t('저장했어요'));
    };
    if (c) box.querySelector('[data-x="del"]').onclick = () => confirmSheet($t('카테고리를 지울까요?'), count ? $t`${esc(catName(c))}로 적은 기록 ${U.comma(count)}건은 ‘카테고리 없음’으로 남아요.` : $t('이 카테고리로 적은 기록은 없어요.'), () => { S.categories = S.categories.filter(x => x.id !== c.id); delete S.budgets[c.id]; Store.save(true); closeSheets(); render(); savedToast($t('지웠어요')); });
  });
}

/* 예산 */
function budgetForm(at) {
  const list = () => S.categories.filter(c => c.type === 'expense'), m = [1, 2, 3].map(i => periodRange('month', shiftPeriod('month', U.today(), -i))).map(x => Store.flow(x.from, x.to)).filter(f => f.expense > 0), avg = id => (m.length ? Math.round(U.sum(m.map(f => (id ? f.byCat[id] || 0 : f.expense))) / m.length / (1e3 * U.scale())) * 1e3 * U.scale() : 0), dec = U.digits() > 0, show$ = v => U.maskNumber(String(U.toBase(v)), true);
  const field = (id, label, v, a) => $t`<div class="field" style="margin-top:14px"><label for="${id}">${label}</label><div class="sfx"><input id="${id}" class="num" inputmode="${modeOf(U.base())}" autocomplete="off" value="${v ? show$(v) : ''}" placeholder="${a ? $t`평균 ${show$(a)}` : '0'}"><span class="u">${unitOf(U.base())}</span></div></div>`;
  openSheet($t('예산'), $t`${field('b_total', $t('한 달 예산'), S.settings.budgetTotal, avg())}<p class="hint">카테고리는 정하고 싶은 것만 적어 주세요.</p><div id="b_list"></div><button class="lnk" data-x="new" style="margin-top:14px">카테고리 추가</button><div class="foot"><button class="btn cta wood" data-x="save">저장</button></div>`, box => {
    const val = id => U.unmask(box.querySelector('#' + CSS.escape(id)).value), read = () => { const b = {}; list().forEach(c => { if (box.querySelector('#' + CSS.escape('b_' + c.id))) { const x = val('b_' + c.id); if (x > 0) b[c.id] = x; } }); return b; };
    const paint = b => { box.querySelector('#b_list').innerHTML = list().map(c => field('b_' + esc(c.id), esc(catName(c)), b[c.id], avg(c.id))).join(''); U.$$('#b_list input', box).forEach(el => bindAmount(el, { decimal: dec })); };
    const show = id => { const el = box.querySelector('#' + CSS.escape('b_' + id)); if (el) { el.focus({ preventScroll: true }); el.closest('.field').scrollIntoView({ block: 'center' }); } };
    bindAmount(box.querySelector('#b_total'), { decimal: dec }); paint(S.budgets);
    // 여기에서 만든 카테고리는 적던 금액을 그대로 둔 채 바로 나온다
    box.querySelector('[data-x="new"]').onclick = () => categoryForm(null, 'expense', c => { const b = read(); paint(b); show(c.id); });
    box.querySelector('[data-x="save"]').onclick = () => {
      const b = read(), cats = U.sum(Object.values(b)), total = val('b_total') || cats; S.settings.budgetTotal = total; S.budgets = b; Store.save(true); closeSheet(); render(); savedToast(cats > total ? $t('저장했어요. 카테고리 합이 한 달 예산보다 커요') : $t('저장했어요'));
    };
    if (at) show(at);
  });
}

/* ============================================================ 고정 지출·수입 */
const FREQ = { month: $t('매달'), week: $t('매주'), year: $t('매년') };
const whenText = r => (r.freq === 'week' ? $t`매주 ${U.WD[r.weekday]}요일` : r.freq === 'year' ? $t`매년 ${r.month}월 ${r.day}일` : $t`매달 ${r.day >= 31 ? $t('마지막 날') : $t`${r.day}일`}`);
PAGES.rules = () => {
  const t = U.today(), end = U.addDays(t, 400), next = r => Store.dueDates(r, U.addDays(t, 1), end)[0], list = S.recurring.slice().sort((a, b) => (b.on - a.on) || (a.day || 0) - (b.day || 0));
  const mon = k => U.sum(S.recurring.filter(r => r.on && r.kind === k).map(r => ruleKrw(r) * (r.freq === 'week' ? 52 / 12 : r.freq === 'year' ? 1 / 12 : 1)));
  return $t`${subTop($t('고정 지출·수입'))}<div class="blk"><div class="two" style="margin:0">${kv($t('한 달 고정 지출'), won(mon('expense')))}${kv($t('한 달 고정 수입'), won(mon('income')))}</div></div>
    <div class="blk panel">${list.length ? list.map(r => `<div class="set"><button class="t" data-act="rule" data-id="${esc(r.id)}">${esc(r.name)}<small>${whenText(r)}${r.on && !next(r) ? $t(', 끝났어요') : ''}</small></button><span class="a num ${r.on ? '' : 'dim'}">${won(ruleKrw(r))}</span><button class="toggle ${r.on ? 'on' : ''}" role="switch" aria-checked="${!!r.on}" aria-label="${esc(r.name)}" data-act="ruleToggle" data-id="${esc(r.id)}"></button></div>`).join('') : $t('<p class="empty">월세, 통신비, 구독료, 급여처럼<br>정해진 날에 오가는 돈을 넣어 두세요.<br>그날이 되면 저절로 기록돼요.</p>')}
      <div class="push"><button class="btn cta wood" data-act="ruleNew">추가</button></div></div>`;
};
function ruleForm(id) {
  if (!S.accounts.some(a => !a.archived)) { accountForm(null, () => ruleForm(id)); return; }
  const r = id ? Store.rule(id) : null, t = U.today(), open = S.accounts.filter(a => !a.archived); let kind = r ? r.kind : 'expense', freq = r ? r.freq : 'month';
  const opts = (list, v) => list.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join(''), days = Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? $t('마지막 날') : $t`${i + 1}일`]), tabs = (id2, list) => `<div class="seg soft" role="group" id="${id2}">${list.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div>`;
  openSheet(r ? $t('고정 기록 고치기') : $t('고정 기록 추가'), $t`${tabs('q_kind', [['expense', $t('지출')], ['income', $t('수입')], ['transfer', $t('이체')]])}
    <div class="field"><label for="q_name">이름</label><input id="q_name" autocomplete="off" placeholder="${eg($t('월세'))}" value="${r ? esc(r.name) : ''}"></div>
    <div class="field"><label for="q_amt">금액</label><div class="sfx"><input id="q_amt" class="num" autocomplete="off" value="${r ? U.maskNumber(String(r.amount), true) : ''}"><span class="u" id="q_unit"></span></div></div>
    <div class="field"><div class="lab">날짜</div>${tabs('q_freq', Object.entries(FREQ))}<div class="row" style="margin-top:8px"><select id="q_month" aria-label="달">${opts(Array.from({ length: 12 }, (_, i) => [i + 1, $t`${i + 1}월`]), r ? r.month : +t.slice(5, 7))}</select><select id="q_day" aria-label="날">${opts(days, r ? r.day : +t.slice(8))}</select><select id="q_wd" aria-label="요일">${opts(U.WD.map((w, i) => [i, $t`${w}요일`]), r ? r.weekday : U.parse(t).getDay())}</select></div><p class="hint" id="q_hint"></p></div>
    <div class="field" id="q_catbox"><label for="q_cat">카테고리</label><select id="q_cat"></select></div>
    <div class="field"><label for="q_acct" id="q_acctl"></label><select id="q_acct">${accountsFor(r ? r.accountId : (open.find(a => a.type === 'cash') || open[0]).id)}</select></div>
    <div class="field" id="q_tobox"><label for="q_to">받는 계좌</label><select id="q_to"></select></div>
    ${assetField('q_asset', r && r.asset)}
    <details class="more" ${r && r.end ? 'open' : ''}><summary>끝나는 날 정하기</summary><div class="field"><label for="q_end">마지막 날</label><input type="date" id="q_end" data-clear value="${r && r.end ? r.end : ''}"><p class="hint">비워 두면 끌 때까지 이어져요.</p></div></details>
    <div class="foot"><div class="row">${r ? $t('<button class="btn red" data-x="del" style="flex:.5 1 0">삭제</button>') : ''}<button class="btn cta wood" data-x="save">저장</button></div></div>`, box => {
    const q = s => box.querySelector(s), amt = q('#q_amt'), acct = q('#q_acct'); let cat = r && r.categoryId;
    const val = () => ({ asset: q('#q_asset') && kind !== 'transfer' && q('#q_asset').value ? q('#q_asset').value : undefined, name: q('#q_name').value.trim(), kind, amount: U.unmask(amt.value), accountId: acct.value, toAccountId: kind === 'transfer' ? q('#q_to').value : null, categoryId: kind === 'transfer' ? null : q('#q_cat').value || null, freq, day: +q('#q_day').value, month: +q('#q_month').value, weekday: +q('#q_wd').value, start: r ? r.start : t, end: q('#q_end').value || null });
    const hint = () => { const d = Store.dueDates({ ...val(), start: null }, t, U.addDays(t, 400))[0]; q('#q_hint').textContent = !d ? '' : d === t && !r ? $t('오늘 것부터 기록해요.') : $t`다음은 ${U.fmtDate(d === t && r ? Store.dueDates({ ...val(), start: null }, U.addDays(t, 1), U.addDays(t, 400))[0] : d)}이에요.`; };
    const paint = () => {
      [['q_kind', kind], ['q_freq', freq]].forEach(([i, v]) => U.$$(`#${i} button`, box).forEach(b => { b.classList.toggle('on', b.dataset.k === v); b.setAttribute('aria-pressed', b.dataset.k === v); }));
      q('#q_month').hidden = freq !== 'year'; q('#q_day').hidden = freq === 'week'; q('#q_wd').hidden = freq !== 'week';
      const list = S.categories.filter(c => c.type === kind && c.id !== 'i_refund'); if (!list.some(c => c.id === cat)) cat = kind === 'income' ? 'i_salary' : 'c_home'; q('#q_catbox').hidden = kind === 'transfer'; q('#q_cat').innerHTML = opts(list.map(c => [esc(c.id), esc(catName(c))]), cat);
      q('#q_acctl').textContent = { expense: $t('출금 계좌'), income: $t('입금 계좌'), transfer: $t('보내는 계좌') }[kind]; q('#q_tobox').hidden = kind !== 'transfer';
      const same = Store.account(acct.value); q('#q_to').innerHTML = S.accounts.filter(a => !a.archived && a.id !== acct.value && same && a.currency === same.currency).map(a => `<option value="${esc(a.id)}" ${r && a.id === r.toAccountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('') || NO_TO;
      const cur = same ? same.currency : U.base(); q('#q_unit').textContent = unitOf(cur); amt.inputMode = modeOf(cur); hint();
    };
    q('#q_kind').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { kind = b.dataset.k; paint(); } }; q('#q_freq').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { freq = b.dataset.k; paint(); } };
    q('#q_cat').onchange = e => { cat = e.target.value; }; acct.onchange = paint; ['#q_day', '#q_month', '#q_wd'].forEach(s => { q(s).onchange = hint; }); bindAmount(amt);
    q('[data-x="save"]').onclick = () => {
      const v = val(); if (!v.name) { toast($t('이름을 적어 주세요')); q('#q_name').focus(); return; } if (!(v.amount > 0)) { toast($t('금액을 적어 주세요')); amt.focus(); return; }
      if (kind === 'transfer' && !v.toAccountId) { toast($t('통화가 같은 받는 계좌가 필요해요')); return; } if (v.end && v.end < t) { toast($t('마지막 날이 이미 지났어요')); return; }
      Store.saveRule(r ? { ...v, id: r.id } : v); closeSheet(); runDue(); render(); savedToast($t('저장했어요'));
    };
    if (r) q('[data-x="del"]').onclick = () => confirmSheet($t('고정 기록을 지울까요?'), $t('이미 기록된 것은 그대로 남고, 앞으로는 기록하지 않아요.'), () => { Store.removeRule(r.id); closeSheets(); render(); savedToast($t('지웠어요')); });
    paint();
  });
}

/* 옛 환급 기록(수입)을 돈을 쓴 달의 지출에서 빼도록 옮긴다 */
PAGES.refunds = () => {
  const list = Store.txsIn('0000', '9999').filter(t => t.kind === 'income' && t.categoryId === 'i_refund'), cats = S.categories.filter(c => c.type === 'expense');
  return $t`${subTop($t('예전 환급 기록'))}<div class="blk"><p>지금은 수입으로 적혀 있어요. 돈을 쓴 달과 카테고리를 확인하고 옮기면, 그 달의 지출에서 빠져요. 통장 잔액은 바뀌지 않아요.</p>
    ${list.map(t => { const base = periodRange('month', t.date).from; return $t`<div class="refund" data-id="${esc(t.id)}"><div class="between" style="padding:16px 0 8px"><span>${U.fmtDate(t.date)}${t.memo ? `, ${esc(t.memo)}` : ''}</span><b class="num">${won(t.krw)}</b></div><div class="row"><select class="m" aria-label="돈을 쓴 달">${Array.from({ length: 13 }, (_, i) => U.addMonths(base, -i).slice(0, 7)).map((m, i) => $t`<option value="${m}" ${i === 1 ? 'selected' : ''}>${m.slice(0, 4)}년 ${+m.slice(5)}월</option>`).join('')}</select><select class="c" aria-label="카테고리">${cats.map(c => `<option value="${esc(c.id)}" ${c.id === 'c_trans' ? 'selected' : ''}>${esc(catName(c))}</option>`).join('')}</select></div></div>`; }).join('') || $t('<p class="empty">옮길 기록이 없어요.</p>')}
    <div class="row" style="padding-top:22px"><button class="btn line" data-act="refundsNo">그대로 두기</button>${list.length ? $t`<button class="btn cta wood" data-act="refundsYes">${list.length}건 옮기기</button>` : ''}</div></div>`;
};

/* ============================================================ 설정·백업·도움말 */
PAGES.settings = () => {
  const s = S.settings, pick = (k, label, list) => `<select data-set="${k}" aria-label="${label}">${list.map(([v, n]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  const row = (t, c, d) => `<div class="set"><span class="t">${t}${d ? `<small>${d}</small>` : ''}</span>${c}</div>`, sel = (t, k, list) => row(t, pick(k, t, list)), tog = (t, k, d) => row(t, `<button class="toggle ${s[k] ? 'on' : ''}" role="switch" aria-checked="${!!s[k]}" aria-label="${t}" data-act="toggle" data-k="${k}"></button>`, d);
  const langRow = row($t('언어'), `<select id="langs" aria-label="${$t('언어')}">${Object.entries($t.list).map(([k, n]) => `<option value="${k}" ${k === $t.code ? 'selected' : ''}>${n}</option>`).join('')}</select>`, $t.code === 'ko' ? 'Language' : '');
  const go1 = (t, act, right = '', cls = '') => nav(act, '', t, right, '', cls), wood = themeOf(s.wood);
  return $t`${subTop($t('설정'))}<div class="sets blk"><h2>화면</h2>${langRow}${sel($t('글자 크기'), 'fs', [['m', $t('보통')], ['l', $t('크게')], ['xl', $t('아주 크게')]])}${go1($t('테마'), 'wood', wood[1])}${sel($t('시작 화면'), 'hello', [[2, $t('열 때마다')], [1, $t('하루에 한 번')], [0, $t('보지 않기')]])}${tog($t('금액 가리기'), 'hideAmounts')}${U.bigWords ? tog($t('금액을 한글로 읽기'), 'showKorean', $t('1만 2,000원')) : ''}</div>
    <div class="sets blk"><h2>달력</h2>${sel($t('한 달의 시작일'), 'monthStartDay', Array.from({ length: 28 }, (_, i) => [i + 1, $t`${i + 1}일`]))}${sel($t('한 주의 시작 요일'), 'weekStart', U.WD.map((w, i) => [i, $t`${w}요일`]))}</div>
    <div class="sets blk"><h2>알림</h2>${sel($t('평가금액 갱신'), 'reminderDays', [[7, $t('7일마다')], [14, $t('14일마다')], [30, $t('30일마다')], [60, $t('60일마다')], [90, $t('90일마다')]])}${sel($t('백업'), 'backupDays', [[7, $t('7일마다')], [14, $t('14일마다')], [30, $t('30일마다')], [0, $t('끄기')]])}${go1($t('매일 저녁 9시 기록'), 'ics', $t('휴대폰 달력에 넣기'))}</div>
    <div class="sets blk"><h2>데이터</h2>${S.txs.length || S.accounts.length || multi() ? '' : go1($t('예시로 둘러보기'), 'sample')}${go1($t('모두 지우고 처음부터'), 'reset', '', 'red')}
    <p class="hint" style="padding-top:20px">머니핏 ${APP_VERSION}<br>기록은 이 휴대폰에 저장돼요. 구글 백업을 쓰면 내 드라이브에도 저장돼요.<br>글꼴: IBM Plex Sans KR (OFL)</p></div>`;
};
// 테마 고르기. pick이 있으면 고른 값만 돌려준다(장부 만들기)
function themeSheet(now = S.settings.wood, pick) {
  openSheet($t('테마'), `${Object.entries(THEMES).map(([g, list]) => `<h3 class="dayh thh"><span>${$t(g)}</span></h3><div class="woods ${g === '사진' ? 'pics' : ''}">${list.map(([k, n]) => `<button data-w="${k}"><i class="${g === '사진' ? 'cover' : 'wood'}" data-wood="${k}"></i><i class="deep btn wood" data-wood="${k}"></i><span>${n}</span></button>`).join('')}</div>`).join('')}<div class="foot fix"><div class="row"><span class="t ellip" id="th_now" role="status"></span><button class="btn cta wood" data-x="save">${$t('저장')}</button></div></div>`, (box, el) => {
    const was = document.documentElement.dataset.wood; el._bye = () => { if (!saved) paintTheme(was); }; let saved = false;      // 고르면 미리 보여주고, 저장하지 않고 닫으면 되돌린다
    const paint = () => U.$$('[data-w]', box).forEach(b => { const on = b.dataset.w === themeOf(now)[0]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on) box.querySelector('#th_now').textContent = themeOf(now)[1]; });
    U.$$('[data-w]', box).forEach(b => { b.onclick = () => { now = b.dataset.w; paintTheme(now); paint(); }; }); paint();
    box.querySelector('[data-x="save"]').onclick = () => { if (pick) { closeSheet(); pick(now); return; } saved = true; S.settings.wood = now; Store.save(true); closeSheet(); render(); savedToast($t`‘${themeOf(now)[1]}’ 테마로 바꿨어요`); };
    const on = box.querySelector('.woods .on'); if (on && THEMES['사진'][0][0] !== on.dataset.w) on.scrollIntoView({ block: 'center' });
  });
}
PAGES.backup = () => {
  const s = S.settings, info = Store.snapshotInfo();
  const gd = s.gAt ? new Date(s.gAt) : null, when = gd ? `${U.fmtDay(U.ymd(gd))} ${U.pad(gd.getHours())}:${U.pad(gd.getMinutes())}` : $t('없음');
  return $t`${subTop($t('백업·복원'))}<div class="blk"><h2>구글 드라이브</h2><p>내 구글 드라이브에 저장해 두면 휴대폰을 잃어버려도 새 휴대폰에서 불러올 수 있어요.</p>
    <div class="between" style="padding:20px 0"><span class="dim">마지막 구글 백업</span><b class="t5 num">${when}</b></div>
    <button class="btn cta wood" data-act="gBackup">구글에 백업</button><button class="btn line" style="width:100%;margin-top:10px" data-act="gRestore">구글에서 불러오기</button>
    <p class="hint" style="margin-top:14px">단추를 누를 때 백업돼요. 저절로 되지는 않아요. 최근 ${Drive.KEEP}개까지 남겨 두고, 머니핏만 열 수 있는 공간이라 드라이브 목록에는 보이지 않아요.</p>
    ${s.gAt ? $t('<button class="lnk" data-act="gForget">구글에 있는 백업 지우고 연결 끊기</button>') : ''}</div>
    <div class="blk"><h2>파일</h2><p>구글을 쓰지 않는다면 파일로 저장해 두세요.${multi() ? $t` 장부 ${Store.bookList().length}개가 한 파일에 담겨요.` : ''}</p>
    <div style="height:20px"></div>
    <button class="btn cta wood" data-act="backup">백업 파일 저장</button><p class="hint" style="margin-top:12px">클라우드¹나 나에게 보내는 메일에 두면 안전해요.<br>¹ 구글 드라이브, 아이클라우드처럼 인터넷에 파일을 보관하는 곳</p></div>
    <div class="blk"><button class="btn line" style="width:100%" data-act="restore">백업 파일 불러오기</button><p class="hint" style="margin-top:8px">예전 버전에서 저장한 파일도 불러올 수 있어요.</p>
    ${info ? $t`<button class="btn" style="width:100%;margin-top:22px" data-act="undoRestore">불러오기 전으로 되돌리기 (기록 ${U.comma(info.count)}건)</button>` : ''}
    <input type="file" id="file" accept="application/json,.json" hidden></div>`;
};
PAGES.help = () => {
  const q = (t, a, open) => `<details class="qa" ${open ? 'open' : ''}><summary>${t}</summary><p>${a}</p></details>`;
  return `${subTop($t('도움말'))}<div class="blk">
    ${q($t('홈 화면에 앱처럼 두려면?'), $t`<b>아이폰</b>은 사파리에서 열고 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 골라 주세요.<br><b>안드로이드</b>는 크롬 오른쪽 위 메뉴에서 ‘홈 화면에 추가’를 골라 주세요. 인터넷이 끊겨도 열려요.${S.txs.length && inSafari() ? $t('<br><b>사파리에서 쓰던 기록은 홈 화면 앱으로 저절로 옮겨지지 않아요.</b> 먼저 백업 파일을 저장하고, 홈 화면에서 연 앱에서 불러와 주세요.') : ''}`, inSafari())}
    ${q($t('빨리 적는 방법이 있나요?'), $t('한 건을 적을 때는 금액 아래의 즐겨찾기를 누르고 금액만 적는 것이 가장 빨라요. 이어서 적으려면 ‘하나 더’를 눌러 주세요.<br>안드로이드에서는 홈 화면의 머니핏 그림을 길게 누르면 ‘지출 적기’로 바로 들어올 수 있어요.<br>며칠 치를 빠뜨렸을 때는 전체 메뉴의 ‘은행 내역 가져오기’에서 은행 앱의 거래내역 파일을 고르면, 이미 적은 것은 빼고 한꺼번에 적어요.'))}
    ${q($t('카드로 쓴 돈은 어떻게 적나요?'), $t('계좌 종류에서 ‘카드 대금·빚’을 하나 만들고, 카드로 쓴 지출의 출금 계좌로 골라 주세요. 카드 대금이 빠져나간 날에는 자산에서 카드 계좌를 열고 ‘갚기’를 적으면 두 번 빠지지 않아요.'))}
    ${q($t('교통비 환급은 어떻게 적나요?'), $t('수입에서 ‘환급’을 고르고 돈을 쓴 달을 정해 주세요. 통장에는 받은 날 들어오고, 지출은 돈을 쓴 달에서 줄어요.'))}
    ${q($t('주식은 매일 적어야 하나요?'), $t('아니요. 가끔 자산에서 ‘평가금액 갱신’을 누르고 증권사 앱에 보이는 금액만 적어 주세요. 주식을 산 날에는 ‘매수’를 적어요.'))}
    ${q($t('주식을 팔면 어떻게 적나요?'), $t('자산에서 주식 계좌를 열고 ‘매도’를 눌러 판 금액과 이익이나 손실을 적어 주세요. 종목별로 관리하면 이익을 적지 않아도 계산돼요. 통계의 ‘투자수익’에 모여요. 수입과 지출에는 들어가지 않고, 팔지 않은 주식의 값이 오르내린 것은 이익이나 손실로 치지 않아요. 채권과 부동산도 같은 방법으로 적어요.'))}
    ${q($t('주식을 종목별로 관리하려면?'), $t('자산에서 주식 계좌를 열고 ‘종목별로 관리하기’를 눌러 주세요. 가지고 있는 종목의 수량과 평균 가격을 등록하면, 그 뒤로는 매수와 매도만 적어도 이익이 저절로 계산돼요. 평균 가격은 살 때마다 섞어서 구하고 수수료도 넣어요. 앱이 시세를 가져오지는 않으니 가격은 ‘시세 갱신’에서 적어 주세요.'))}
    ${q($t('부동산과 채권은 무엇을 더 할 수 있나요?'), $t('부동산은 대출을 연결하면 시세에서 대출을 뺀 내 몫을 보여주고, 이자·세금·수리비·월세를 그 집에 모아 줘요. 전월세 계약이 끝나기 90일 전부터 알려드려요. 채권은 이율과 만기일을 적으면 이자 받는 날과 금액을 계산해서 알려드려요.'))}
    ${q($t('예금 만기는 어떻게 되나요?'), $t('예금·적금 계좌를 열고 ‘만기·이자 정하기’에서 만기일과 이율을 적어 주세요. 이자와 세금을 계산해 두었다가 만기일에 알려드려요. 받은 금액을 확인하면 이자는 수입으로, 원금은 이체로 기록돼요. 저절로 기록하게 할 수도 있어요.'))}
    ${q($t('장부를 나누면 무엇이 좋나요?'), $t('개인 돈과 사업 돈, 모임 돈처럼 섞이면 안 되는 돈을 따로 적을 수 있어요. 계좌, 기록, 카테고리, 예산이 장부마다 따로예요. 전체 메뉴의 ‘장부’에서 만들고, 화면 위쪽 책 그림을 눌러 바꿔요. 장부 사이에 돈을 옮길 때는 이체에서 다른 장부의 계좌를 고르세요. 세금 신고에 쓰는 회계 장부를 대신하지는 못해요.'))}
    ${q($t('휴대폰을 바꾸려면?'), $t('전체 메뉴의 백업·복원에서 ‘구글에 백업’을 누르고, 새 휴대폰에서 같은 구글 계정으로 ‘구글에서 불러오기’를 눌러 주세요. 구글을 쓰지 않는다면 백업 파일을 저장해 옮겨도 돼요.'))}</div>`;
};
async function saveBackup() {
  const name = $t`머니핏_백업_${U.today()}.json`, was = S.settings.lastBackup; S.settings.lastBackup = U.today(); S.settings.backupSnooze = null;
  const file = new File([await Store.exportAll()], name, { type: 'application/json' });
  try {
    if (navigator.maxTouchPoints > 1 && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else U.download(name, file);
  } catch (e) {
    if (e && e.name === 'AbortError') { S.settings.lastBackup = was; return; }       // 저장하지 않고 닫았다
    U.download(name, file);
  }
  Store.save(true); if (!Sheets.length) render(); toast($t('백업 파일을 저장했어요'));
}
/* ---------- 구글 드라이브 ---------- */
const DRIVE_SAY = { closed: $t('구글 로그인 창을 닫아서 멈췄어요'), denied: $t('허락하지 않아서 멈췄어요. 다시 누르고 드라이브 사용에 체크해 주세요'), popup: $t('브라우저가 로그인 창을 막았어요. 팝업을 허용해 주세요'), offline: $t('인터넷에 연결되어 있지 않아요'), expired: $t('로그인 시간이 지났어요. 한 번 더 눌러 주세요'), full: $t('구글 드라이브 공간이 부족해요'), gone: $t('그 백업을 찾을 수 없어요'), old: $t('이 브라우저에서는 열 수 없는 백업이에요. 브라우저를 업데이트해 주세요'), setup: $t('구글 드라이브 설정이 아직 끝나지 않았어요') };
const driveFail = e => toast(DRIVE_SAY[e && e.code] || $t('구글 드라이브와 통신하지 못했어요. 잠시 뒤 다시 해 주세요'));
// 하는 동안 단추를 잠가 두 번 눌리지 않게 한다
let driveBusy = false;
async function driveJob(el, word, fn) {
  if (driveBusy) return; driveBusy = true; const was = el && el.textContent; if (el) { el.textContent = word; el.disabled = true; }
  try { await fn(); } catch (e) { driveFail(e); } finally { driveBusy = false; if (el && el.isConnected) { el.textContent = was; el.disabled = false; } }
}
const googleBackup = el => driveJob(el, $t('백업하는 중'), async () => {
  const all = [S, ...Object.values(Store.others())], n = U.sum(all.map(d => d.txs.length)); if (!n && !all.some(d => d.accounts.length)) { toast($t('아직 백업할 기록이 없어요')); return; }
  await Drive.auth(); const was = [S.settings.lastBackup, S.settings.gAt, S.settings.backupSnooze]; S.settings.lastBackup = U.today(); S.settings.gAt = Date.now(); S.settings.backupSnooze = null;
  try { await Drive.backup(await Store.exportAll(), n, Store.bookList().length); } catch (e) { [S.settings.lastBackup, S.settings.gAt, S.settings.backupSnooze] = was; throw e; }
  Store.save(true); if (!Sheets.length) render(); savedToast($t('구글 드라이브에 백업했어요'));
});
const googleRestore = el => driveJob(el, $t('찾는 중'), async () => {
  const list = await Drive.files(); if (!list.length) { toast($t('이 구글 계정에는 머니핏 백업이 없어요')); return; }
  openSheet($t('구글에서 불러오기'), $t`<p class="dim" style="margin:2px 0 8px">불러올 백업을 골라 주세요.</p>${list.map((f, i) => $t`<button class="li" data-i="${i}"><span class="t">${U.fmtDay(f.date)} ${f.time}${i ? '' : $t('<small>가장 최근 백업</small>')}</span><span class="a num dim">${f.books > 1 ? $t`장부 ${f.books}개, ` : ''}${U.comma(f.count)}건</span></button>`).join('')}`, box => {
    U.$$('[data-i]', box).forEach(b => { b.onclick = () => driveJob(null, '', async () => { toast($t('불러오는 중이에요')); const text = await Drive.download(list[+b.dataset.i].id); let d; try { d = Store.parseBackup(text); } catch (e) { toast($t('백업 파일이 깨져 있어요. 다른 날짜를 골라 주세요')); return; } closeSheet(); restoreSheet(d); }); });
  });
});
const googleForget = el => confirmSheet($t('구글 백업을 지울까요?'), $t('구글 드라이브에 있는 머니핏 백업이 모두 사라지고 되돌릴 수 없어요. 이 휴대폰의 기록은 그대로예요.'), () => driveJob(el, $t('지우는 중'), async () => { await Drive.forget(); S.settings.gAt = null; Store.save(true); render(); savedToast($t('구글 백업을 지우고 연결을 끊었어요')); }), $t('지우고 끊기'));

/* 백업 불러오기: 지금 기록과 파일을 나란히 보여주고 물어본 뒤에만 바꾼다 */
function restoreSheet(d) {
  const nBooks = d.books ? d.books.list.length : 1, mine = Store.bookList().length, whole = nBooks > 1;      // whole: 파일에 장부가 여럿이면 모든 장부를 바꾼다
  const info = (list, n) => { const txs = U.sum(list.map(x => x.txs.length)), last = list.reduce((m, x) => x.txs.reduce((k, t) => (t.date > k ? t.date : k), m), ''); return $t`${n > 1 ? $t`장부 ${n}개<br>` : ''}기록 ${U.comma(txs)}건<br>계좌 ${U.sum(list.map(x => x.accounts.length))}개<br>마지막 기록<br>${last ? U.fmtDate(last) : $t('없음')}`; };
  const now = whole ? [S, ...Object.values(Store.others())] : [S], file = whole ? Object.values(d.books.data) : [d], cnt = l => U.sum(l.map(x => x.txs.length));
  const apply = async asNew => {
    try { if (now.some(x => x.txs.length || x.accounts.length)) await Store.takeSnapshot(); } catch (e) { toast($t('지금 기록을 보관하지 못해 멈췄어요')); return; }
    try { if (asNew) { const names = Store.bookList().map(b => b.name); let name = $t('불러온 장부'), k = 2; while (names.includes(name)) name = $t`불러온 장부 ${k++}`; await Store.createBook({ name, data: d }); } else await Store.importBackup(d); }
    catch (e) { closeSheets(); S = Store.get(); render(); saveErrorSheet(); return; }
    S = Store.get(); closeSheets(); boot(); savedToast($t('불러왔어요'));
  };
  if (!now.some(x => x.txs.length || x.accounts.length) && (mine < 2 || !whole)) { apply(); return; }
  openSheet($t('백업을 불러올까요?'), $t`<div class="row" style="margin:6px 0 14px"><div class="note"><b>지금${mine > 1 && !whole ? ` (${esc(bookName())})` : ''}</b><br>${info(now, whole ? mine : 1)}</div><div class="note"><b>백업 파일</b><br>${info(file, nBooks)}</div></div>
    <p class="lead" style="margin:0 0 18px">${whole ? $t('지금 있는 모든 장부가') : mine > 1 ? $t`‘${esc(bookName())}’ 장부의 기록이` : $t('지금 기록이')} 백업 파일 내용으로 바뀌어요.${cnt(now) > cnt(file) ? $t(' <b class="red">백업 파일의 기록이 더 적어요.</b> 옛날 파일이 아닌지 확인해 주세요.') : ''} 불러온 뒤에 한 번 되돌릴 수 있어요.</p>
    <div class="row"><button class="btn line" data-x="no">취소</button><button class="btn cta wood" data-x="yes">불러오기</button></div>${!whole && Store.canBooks() ? $t('<button class="lnk mid" data-x="new">지금 기록은 두고 새 장부로 넣기</button>') : ''}`, box => { box.querySelector('[data-x="no"]').onclick = closeSheet; box.querySelector('[data-x="yes"]').onclick = () => apply(); const n = box.querySelector('[data-x="new"]'); if (n) n.onclick = () => apply(true); });
}
function saveICS() {
  const d = U.today().replace(/-/g, ''), ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//moneyfit//KO', 'BEGIN:VEVENT', `UID:moneyfit-daily-${d}`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T210000`, `DTEND:${d}T211000`, 'RRULE:FREQ=DAILY', $t('SUMMARY:머니핏 기록하기'), `DESCRIPTION:${location.href.split(/[?#]/)[0]}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', $t('DESCRIPTION:머니핏 기록하기'), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  U.download($t('머니핏_매일알림.ics'), new Blob([ics], { type: 'text/calendar' })); toast($t('받은 파일을 열어 달력에 추가해 주세요'));
}

/* 달 고르기 */
function monthPicker() {
  let y = +periodRange('month', App.cursor).from.slice(0, 4);
  openSheet($t('달 고르기'), '<div id="mp"></div>', box => {
    const cur = periodRange('month', App.cursor).from.slice(0, 7), has = new Set(S.txs.map(t => periodRange('month', t.date).from.slice(0, 7)));
    const paint = () => {
      box.querySelector('#mp').innerHTML = $t`<div class="between"><button class="ib" data-y="-1" aria-label="${y - 1}년">${Icon.svg('left', 24, 2.3)}</button><b class="t3">${y}년</b><button class="ib" data-y="1" aria-label="${y + 1}년">${Icon.svg('right', 24, 2.3)}</button></div>
        <div class="months">${Array.from({ length: 12 }, (_, i) => { const m = `${y}-${U.pad(i + 1)}`; return $t`<button data-m="${m}" class="${m === cur ? 'on' : ''} ${has.has(m) ? '' : 'none'}">${i + 1}월</button>`; }).join('')}</div><button class="btn line" style="width:100%;margin-top:14px" data-now>이번 달로</button>`;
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
  const P = [[$t('이번 달'), ms.from, ms.to], [$t('지난달'), pm.from, pm.to], [$t('올해'), U.yearStart(t), U.yearEnd(t)], [$t('작년'), `${t.slice(0, 4) - 1}-01-01`, `${t.slice(0, 4) - 1}-12-31`], [$t('전체'), ds[0] || ms.from, ds[ds.length - 1] || t]]; let fmt = 'xlsx';
  openSheet($t('내보내기'), $t`<div class="field" style="margin-top:8px"><div class="lab">기간</div><div class="chips">${P.map((p, i) => `<button class="chip ${i ? '' : 'on'}" data-p="${i}">${p[0]}</button>`).join('')}</div><div class="row" style="margin-top:10px"><input type="date" id="e_from" aria-label="시작일" value="${ms.from}"><input type="date" id="e_to" aria-label="마지막 날" value="${ms.to}"></div></div>
    <div class="field"><div class="lab">파일</div><div class="seg soft" id="e_fmt"><button class="on" data-f="xlsx">엑셀</button><button data-f="csv">CSV</button></div><p class="hint">엑셀에는 요약, 거래 내역, 계좌, 종목, 카테고리, 월별 요약이 들어가요. CSV는 거래 내역만 담겨요.</p></div>
    <div class="foot"><button class="btn cta wood" data-x="go">파일 만들기</button></div>`, box => {
    const a = box.querySelector('#e_from'), b = box.querySelector('#e_to');
    U.$$('[data-p]', box).forEach(x => { x.onclick = () => { const p = P[+x.dataset.p]; a.value = p[1]; b.value = p[2]; U.$$('[data-p]', box).forEach(y => y.classList.toggle('on', y === x)); }; });
    U.$$('[data-f]', box).forEach(x => { x.onclick = () => { fmt = x.dataset.f; U.$$('[data-f]', box).forEach(y => y.classList.toggle('on', y === x)); }; });
    box.querySelector('[data-x="go"]').onclick = () => { if (!a.value || !b.value || a.value > b.value) { toast($t('기간을 확인해 주세요')); return; } doExport(a.value, b.value, fmt); };
  });
}
function buildExportRows(from, to) {
  const hw = s => String(s).replace(/원화|원(?=[),])|KRW|₩|韩元|ウォン|won(?=[),])/, U.base());      // 제목 줄의 '원'을 기본 화폐로
  const KIND = { expense: $t('지출'), income: $t('수입'), transfer: $t('이체'), move: $t('장부 이동'), refund: $t('환급'), sell: $t('매도손익'), valuation: $t('평가갱신'), adjust: $t('잔액보정'), buy: $t('매수'), price: $t('시세갱신'), hold: $t('종목등록'), split: $t('주식분할') };
  const txRows = [[$t('날짜'), $t('요일'), $t('구분'), $t('카테고리'), $t('계좌'), $t('상대 계좌'), $t('금액'), $t('통화'), $t('적용환율'), $t('원화 금액'), $t('메모')]];
  Store.txsIn(from, to).slice().reverse().forEach(t => {
    const a = Store.account(t.accountId), b = Store.account(t.toAccountId), c = Store.category(t.categoryId);
    txRows.push([t.date, U.weekday(t.date), KIND[t.kind] || t.kind, c ? c.name : '', a ? a.name : '', b ? b.name : t.peer ? $t`${t.peer.name} 장부 ${t.peer.acctName || ''}`.trim() : t.kind === 'move' ? AWAY_NAME : '', t.amount, t.currency || U.base(), +(t.rate || 1).toFixed(6), U.toBase(t.krw), (t.sid && a ? `${stockName(a, t.sid)}${t.qty ? $t` ${+t.qty}주 × ${+t.price}` : t.ratio ? $t` 1주 → ${+t.ratio}주` : ''}${t.memo && t.kind !== 'income' ? ' ' : ''}` : '') + (t.sid && t.kind === 'income' ? '' : t.memo || '') + (t.asset && Store.account(t.asset) ? ` (${acctName(t.asset)})` : '') + (t.kind === 'refund' ? $t`${t.memo ? ' ' : ''}(${t.refMonth} 지출에서 뺌)` : '')]);
  });
  const st = Store.balancesAt(to), accRows = [[$t('계좌'), $t('기관'), $t('종류'), $t('통화'), $t('잔액(통화)'), $t('적용환율'), $t('원화 환산'), $t('원금'), $t('원금과의 차이(원)'), $t('판 손익(통화)'), $t('만기일'), $t('연이율(%)'), $t('합계 포함')]];
  S.accounts.forEach(a => {
    const s = st[a.id] || { bal: 0, basis: 0, gain: 0 }, r = Store.rateAt(a.currency, to);
    accRows.push([a.name + (a.archived ? $t(' (숨김)') : ''), a.bank || '', (ACCT_TYPES[a.type] || {}).name || a.type, a.currency, +s.bal.toFixed(2), +r.toFixed(4), U.toBase(s.bal * r), +s.basis.toFixed(2), U.toBase(s.gain * r), +(s.sold || 0).toFixed(2), (a.term && a.term.end) || '', a.term && a.term.rate != null ? a.term.rate : '', a.include === false ? $t('제외') : $t('포함')]);
  });
  const lotRows = [[$t('계좌'), $t('종목'), $t('수량'), $t('평균 가격'), $t('지금 가격'), $t('산 금액(통화)'), $t('평가금액(통화)'), $t('차이(통화)'), $t('통화'), $t('지금까지 판 손익(통화)')]];
  S.accounts.filter(hasLots).forEach(a => lotsOf(a, st[a.id]).forEach(x => lotRows.push([a.name, x.name, +x.qty, x.qty ? +(x.cost / x.qty).toFixed(4) : 0, +(+x.price).toFixed(4), +x.cost.toFixed(2), +x.val.toFixed(2), +(x.val - x.cost).toFixed(2), a.currency, +x.sold.toFixed(2)])));
  const f = Store.flow(from, to), counts = {}, catRows = [[$t('카테고리'), $t('구분'), $t('건수'), $t('합계(원)'), $t('비중(%)')]], known = new Set(S.categories.map(c => c.id));
  Store.txsIn(from, to).forEach(t => { if (t.categoryId) counts[t.categoryId] = (counts[t.categoryId] || 0) + 1; });
  S.categories.forEach(c => { const v = f.byCat[c.id] || 0; if (!v) return; const base = c.type === 'expense' ? f.expense : f.income; catRows.push([catName(c), c.type === 'expense' ? $t('지출') : $t('수입'), counts[c.id] || 0, U.toBase(v), base ? +(v / base * 100).toFixed(1) : 0]); });
  [['expense', $t('지출')], ['income', $t('수입')]].forEach(([k, n]) => noCategory(f, k).forEach(x => catRows.push([x.label, n, Store.txsIn(from, to).filter(t => t.kind === k && !known.has(t.categoryId)).length, U.toBase(x.value), f[k] ? +(x.value / f[k] * 100).toFixed(1) : 0])));
  const monthRows = [[$t('월'), $t('수입'), $t('지출'), $t('순저축'), $t('저축률(%)'), $t('월말 총자산')]];
  for (let m = U.monthStart(from), g = 0; m <= to && g < 600; m = U.addMonths(m, 1), g++) {
    const a = m < from ? from : m, me = U.monthEnd(m) > to ? to : U.monthEnd(m), mf = Store.flow(a, me);
    monthRows.push([m.slice(0, 7), U.toBase(mf.income), U.toBase(mf.expense), U.toBase(mf.net), mf.income ? +(mf.net / mf.income * 100).toFixed(1) : 0, U.toBase(Store.totalKRWAt(me).total)]);
  }
  const s0 = Store.totalKRWAt(U.addDays(from, -1)).total, s1 = Store.totalKRWAt(to).total, w = Store.breakdown(from, to), sold = Store.sales(from, to);
  const sumRows = [[$t('항목'), $t('값')], [$t('기간'), `${from} ~ ${to}`], [$t('총수입(원)'), U.toBase(f.income)], [$t('총지출(원)'), U.toBase(f.expense)], [$t('지출에서 뺀 환급(원)'), U.toBase(f.refund)], [$t('순저축(원)'), U.toBase(f.net)], [$t('저축률(%)'), f.income ? +(f.net / f.income * 100).toFixed(1) : 0], [$t('매도 이익(원)'), U.toBase(sold.win)], [$t('매도 손실(원)'), U.toBase(sold.lose)], [$t('자산 가격 변동(원, 판 것 포함)'), U.toBase(w.valuation)], [$t('환율 변동(원)'), U.toBase(w.fx)], ...(Math.abs(w.move) >= 1 ? [[$t('다른 장부와 오간 돈(원)'), U.toBase(w.move)]] : []), [$t('기초 총자산(원)'), U.toBase(s0)], [$t('기말 총자산(원)'), U.toBase(s1)], [$t('자산 증감(원)'), U.toBase(s1 - s0)], [$t('내보낸 날짜'), U.today()]];
  if (U.base() !== 'KRW') [txRows, accRows, catRows].forEach(r => { r[0] = r[0].map(hw); }); if (U.base() !== 'KRW') sumRows.forEach(r => { r[0] = hw(r[0]); });
  return { txRows, accRows, catRows, monthRows, sumRows, lotRows };
}
function doExport(from, to, fmt) {
  const r = buildExportRows(from, to), name = $t`머니핏_${multi() ? bookName().replace(/[\\/:*?"<>|]/g, '') + '_' : ''}${from}_${to}`;
  if (fmt === 'csv') U.download(name + '.csv', XLSX.csv(r.txRows));
  else U.download(name + '.xlsx', XLSX.build([{ name: $t('요약'), rows: r.sumRows, widths: [22, 24] }, { name: $t('거래내역'), rows: r.txRows, widths: [12, 6, 8, 14, 20, 20, 13, 7, 10, 13, 24] }, { name: $t('계좌현황'), rows: r.accRows, widths: [22, 14, 12, 7, 14, 10, 14, 14, 18, 14, 12, 10, 10] }, ...(r.lotRows.length > 1 ? [{ name: $t('보유종목'), rows: r.lotRows, widths: [20, 20, 10, 12, 12, 14, 14, 14, 7, 16] }] : []), { name: $t('카테고리요약'), rows: r.catRows, widths: [16, 7, 7, 14, 10] }, { name: $t('월별요약'), rows: r.monthRows, widths: [10, 14, 14, 14, 11, 16] }]));
  closeSheet(); toast($t('파일을 저장했어요'));
}

/* 예시 데이터 */
function loadSample() {
  Store.clearBook(); S = Store.get(); const want = S.settings.base; S.settings.base = 'KRW'; U.setBase('KRW');      // 예시는 원으로 만든 뒤 기본 화폐로 바꾼다
  const A = o => Store.addAccount({ openingDate: U.addDays(U.today(), -200), ...o }).id, t = U.today(); let seed = 11; const R = n => { seed = seed * 16807 % 2147483647; return seed % n; };
  const live = A({ name: $t('생활비 통장'), bank: $t('카카오뱅크'), type: 'cash', opening: 640000 }), pay = A({ name: $t('급여 통장'), bank: $t('KB국민'), type: 'cash', opening: 1250000 }), save = A({ name: $t('비상금 적금'), bank: $t('NH농협'), type: 'save', opening: 2200000 }), stock = A({ name: $t('해외 주식'), bank: $t('토스증권'), type: 'invest', currency: 'USD', opening: 5800, openingBasis: 5800 }), card = A({ name: $t('카드 대금'), bank: $t('현대카드'), type: 'debt', opening: -130000 });
  A({ name: $t('정기예금'), bank: $t('신한은행'), type: 'save', opening: 10000000, term: { mode: 'deposit', start: U.addMonths(U.addDays(t, 24), -12), end: U.addDays(t, 24), rate: 3.1, comp: 'simple', tax: 15.4, monthly: 0, to: pay, auto: false } }); A({ name: $t('국채 3년'), bank: $t('미래에셋증권'), type: 'bond', opening: 3000000, openingBasis: 2940000, openingDate: U.addDays(t, -9), bond: { face: 3000000, rate: 3.25, every: 6, end: U.addMonths(U.addDays(t, 58), 24), tax: 15.4, to: pay, auto: false, paid: U.addDays(t, -1) } }); A({ name: $t('전세 보증금'), type: 'estate', opening: 50000000, est: { kind: 'deposit', end: U.addDays(t, 412), loans: [] } });
  const kr = A({ name: $t('국내 주식'), bank: $t('가나증권'), type: 'invest', opening: 8000000, openingBasis: 8000000 }), sk = [[$t('가나전자'), 40, 71200], [$t('다라바이오'), 12, 118000], [$t('마바식품'), 25, 53400]].map(([n, q, p], i) => { const k = Store.addStock(kr, n); Store.addTx({ kind: 'buy', accountId: kr, sid: k, qty: q, price: p, fee: 350, amount: q * p + 350, date: U.addDays(t, -150 + i * 20) }); return k; });
  Store.addTx({ kind: 'sell', accountId: kr, sid: sk[2], qty: 10, price: 58900, fee: 1400, amount: 0, date: U.addDays(t, -40) }); Store.addTx({ kind: 'income', accountId: kr, sid: sk[0], amount: 21600, categoryId: 'i_interest', memo: $t('가나전자 배당'), date: U.addDays(t, -33) }); Store.addTx({ kind: 'price', accountId: kr, prices: { [sk[0]]: 78500, [sk[1]]: 109500, [sk[2]]: 60200 }, amount: 0, date: U.addDays(t, -3) });
  Store.setRate('USD', 1385);
  const add = (date, kind, amount, categoryId, accountId, memo, x = {}) => { const cur = Store.account(accountId).currency; Store.addTx({ date, kind, amount, categoryId, accountId, memo, currency: cur, rate: Store.rate(cur), ...x }); };
  const M = [['c_food', [8000, 9500, 12000, 16500], [$t('점심'), $t('저녁 도시락'), $t('장보기')]], ['c_food', [4500, 7800], [$t('김밥'), $t('편의점')]], ['c_cafe', [4800, 4800, 3200], [$t('커피')]], ['c_trans', [1550, 1550, 1550], [$t('지하철')]], ['c_life', [12800, 7900], [$t('생필품')]], ['c_fun', [14000, 17000], [$t('영화'), $t('책')]], ['c_shop', [39000, 28000], [$t('옷')]], ['c_health', [6000], [$t('약국')]]];
  for (let i = 180; i >= 0; i--) {
    const d = U.addDays(t, -i), n = 1 + R(3), dd = +d.slice(8);
    for (let j = 0; j < n; j++) { const m = M[j === 0 ? R(2) : R(M.length)]; add(d, 'expense', m[1][R(m[1].length)], m[0], R(100) < 30 ? card : live, m[2][R(m[2].length)]); }
    if (dd === 25) { add(d, 'income', 2850000, 'i_salary', pay, $t('월급')); add(d, 'transfer', 500000, null, pay, $t('저축'), { toAccountId: save }); add(d, 'transfer', 900000, null, pay, $t('생활비'), { toAccountId: live }); add(d, 'expense', 550000, 'c_home', pay, $t('월세')); }
    if (dd === 14) { const b = -Store.balancesAt(d)[card].bal; if (b > 0) add(d, 'transfer', b, null, pay, $t('카드 대금'), { toAccountId: card }); }
    if (dd === 17 && i > 28 && i < 62) add(d, 'sell', 180, null, stock, $t('애플'));
    if (dd === 10) { add(d, 'refund', 14000 + R(5) * 700, 'c_trans', live, $t('교통비 환급'), { refMonth: U.addMonths(U.monthStart(d), -1).slice(0, 7) }); add(d, 'valuation', Math.round(5800 * (1 + (180 - i) / 1500 + (R(7) - 2) / 100)), null, stock, ''); }
  }
  Store.saveRule({ name: $t('통신비'), kind: 'expense', amount: 42000, accountId: live, categoryId: 'c_home', freq: 'month', day: Math.min(28, +U.addDays(t, 3).slice(8)), start: U.addDays(t, 1) });
  Store.saveRule({ name: $t('월세'), kind: 'expense', amount: 550000, accountId: pay, categoryId: 'c_home', freq: 'month', day: 25, start: U.addDays(t, 1) });
  S.settings.budgetTotal = 1600000; S.budgets = { c_food: 420000, c_cafe: 60000, c_shop: 80000, c_trans: 40000 }; S.settings.sample = true;
  Store.save(true); if (want !== 'KRW') Store.setBase(want, CURRENCIES[want].near); boot(); savedToast($t('예시 기록을 넣었어요'));
}

/* ============================================================ 시작 화면 */
// 앱을 열 때마다 만나는 화면. 금액은 보여주지 않는다: 남이 옆에서 볼 수 있다
PAGES.hello = () => {
  const t = U.today(), own = S.txs.filter(x => !x.feeOf), days = new Set(own.map(x => x.date).filter(d => d <= t)).size, last = own.reduce((m, x) => Math.max(m, x.createdAt || 0), 0), ago = last ? U.ymd(new Date(last)) : '', n = own.filter(x => x.date === t).length, h = Holiday.name(t);
  return $t`<div class="cover"></div><div class="blk panel hi"><div class="between"><h1><small>${t.slice(0, 4)}년${multi() ? $t`, ${esc(bookName())} 장부` : ''}</small>${fullDay(t)}${h ? `<span class="holi">${esc(h)}</span>` : ''}</h1>${ib('page', 'fix', $t('설정'), 'data-v="settings"')}</div>
      ${facts([[$t('누적 기록'), $t`${U.comma(own.length)}건`], [$t('기록한 날'), $t`${U.comma(days)}일`], [$t('오늘'), n ? $t`${U.comma(n)}건 적음` : ago ? $t`아직 없음, 마지막 기록 ${U.relDays(ago > t ? t : ago)}` : $t('아직 없음')]])}${helloMile()}
      <div class="push"><button class="btn cta wood" data-act="enter">시작하기</button><button class="btn line" style="width:100%;margin-top:10px" data-act="enterAdd">바로 기록</button></div></div>`;
};

/* ============================================================ 처음 켰을 때 */
const langChips = () => Object.entries($t.list).map(([k, n]) => `<button class="chip ${k === $t.code ? 'on' : ''}" data-act="lang" data-v="${k}" lang="${k}" aria-pressed="${k === $t.code}">${n}</button>`).join('');
PAGES.start = () => $t`<div class="top wood hello"><img src="icons/icon-192.png" width="76" height="76" alt=""></div>
    <div class="blk panel hi"><div class="chips langs" role="group" aria-label="Language">${langChips()}</div><h1>내 돈이 얼마나 있고<br>얼마를 써도 되는지</h1><p>쓴 돈을 적으면 잔액과 예산, 총자산이 저절로 맞춰져요. 기록은 이 휴대폰에만 저장돼요.</p>${inSafari() ? $t('<p class="note" style="margin-top:12px">시작하기 전에 공유 버튼을 눌러 <b>홈 화면에 추가</b>해 주세요. 사파리에서만 쓰면 오래 안 열었을 때 기록이 지워질 수 있어요.</p>') : ''}
      <div class="push"><button class="btn cta wood" data-act="begin">시작하기</button><button class="btn line" style="width:100%;margin-top:10px" data-act="sample">예시로 둘러보기</button><button class="lnk mid" data-act="page" data-v="backup">백업 불러오기</button></div></div>`;

Object.assign(ACTIONS, {
  lang: el => setLang(el.dataset.v),
  begin: () => { S.settings.begun = true; Store.save(true); home('cal'); }, enter: () => home('cal'), enterAdd: () => { home('cal'); txForm({ kind: 'expense' }); },
  acctEdit: el => accountForm(el.dataset.id), value: el => valuationForm(el.dataset.id), adjust: el => valuationForm(el.dataset.id, null, 'adjust'), sell: el => sellForm(el.dataset.id), term: el => termForm(el.dataset.id), mature: el => matureForm(el.dataset.id), wood: () => themeSheet(), baseCur: () => baseForm(), addTo: el => txForm({ accountId: el.dataset.id }),
  unhide: el => { Store.updateAccount(el.dataset.id, { archived: false }); render(); savedToast($t('다시 꺼냈어요')); },
  acctMore: () => { const p = App.pages[App.pages.length - 1]; p.max = (p.max || 30) + 100; render(); },
  cat: el => categoryForm(el.dataset.id), catNew: el => categoryForm(null, el.dataset.v), catMove: el => { App.catMove = el.dataset.v; render(); }, catSort: el => sortCats(el.dataset.v),
  ruleNew: () => ruleForm(), ruleToggle: el => { const r = Store.rule(el.dataset.id); Store.toggleRule(r.id, !r.on); runDue(); render(); },
  refundsNo: () => { S.settings.refundAsked = true; Store.save(true); goBack(); },
  refundsYes: () => {
    U.$$('.refund').forEach(b => Store.updateTx(b.dataset.id, { kind: 'refund', refMonth: b.querySelector('.m').value, categoryId: b.querySelector('.c').value }));
    S.settings.refundAsked = true; Store.save(true); goBack(); savedToast($t('지출에서 뺐어요'));
  },
  toggle: el => { const k = el.dataset.k; S.settings[k] = !S.settings[k]; Store.save(true); render(); },
  ics: () => saveICS(), restore: () => $('#file').click(),
  undoRestore: () => confirmSheet($t('되돌릴까요?'), $t('백업을 불러오기 전 상태로 돌아가요. 불러온 뒤에 쓴 기록은 사라져요.'), async () => { try { await Store.restoreSnapshot(); boot(); toast($t('되돌렸어요')); } catch (e) { /* 실패 안내는 onSaveError */ } }, $t('되돌리기'), false),
  sample: () => { if (S.txs.length || S.accounts.length) { toast($t('지금 기록이 있어서 예시를 넣을 수 없어요')); return; } loadSample(); },
  reset: () => confirmSheet($t('모두 지울까요?'), $t`${multi() ? $t`장부 ${Store.bookList().length}개의 ` : ''}기록과 계좌가 모두 사라지고 되돌릴 수 없어요. 먼저 백업해 두세요.`, () => { Store.reset(); boot(); savedToast($t('모두 지웠어요')); }, $t('모두 지우기')),
});
// 언어를 바꾸면 앱을 다시 연다. 적은 기록은 그대로 있다
function setLang(k) { if (k === $t.code && $t.saved) return; $t.set(k); if (k !== $t.code) Store.flush().then(() => location.reload(), () => {}); }
document.addEventListener('change', e => {
  const el = e.target; if (el.id === 'langs') { setLang(el.value); return; }
  if (el.dataset.set) { S.settings[el.dataset.set] = el.dataset.set === 'fs' ? el.value : Number(el.value); Store.save(true); render(); }
  if (el.id === 'file' && el.files && el.files[0]) {
    const fr = new FileReader(); fr.onload = () => { let d; try { d = Store.parseBackup(fr.result); } catch (err) { toast($t('머니핏 백업 파일이 아니에요')); return; } restoreSheet(d); };
    fr.readAsText(el.files[0]); el.value = '';
  }
});
