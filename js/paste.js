/* ===== 한꺼번에 넣기 =====
   복사한 카드·은행 문자, 복사한 표, 은행 거래내역 파일을 읽어 한 화면에서 확인하고 저장한다.
   한 번 고른 계좌는 기억해서(settings.from), 은행 이름이 없는 문자도 모양이 같으면 다음부터 저절로 고른다 */
const wonOnly = () => S.accounts.filter(a => !a.archived && a.currency === 'KRW');
const catList = kind => S.categories.filter(c => c.type === kind && c.id !== 'i_refund');

/* ---------- 읽은 것에 계좌, 카테고리, 겹침을 붙인다 ---------- */
function prepare(list) {
  const recent = S.txs.filter(t => !t.rid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), open = S.accounts.filter(a => !a.archived), past = {}, moved = new Map(), known = S.settings.from || {};
  ['expense', 'income'].forEach(k => { past[k] = Quick.learn(recent, k, catList(k)); });
  recent.forEach(t => { const k = t.kind === 'transfer' && Quick.norm(t.memo); if (k && !moved.has(k)) moved.set(k, [t.accountId, t.toAccountId]); });
  const alive = id => open.some(a => a.id === id), acct = {}, seen = {};
  list.forEach(r => { if (r.from in acct) return; const id = known[r.from]; seen[r.from] = alive(id); acct[r.from] = alive(id) ? id : (r.who && Quick.account(r, open)) || (wonOnly().length === 1 ? wonOnly()[0].id : ''); });
  const debts = open.filter(a => a.type === 'debt'), cash = wonOnly().filter(a => a.type === 'cash');
  const rows = list.map((r, i) => {
    const x = { i, sheet: r.sheet, date: r.date, time: r.time || '', amount: r.amount, kind: r.kind, name: r.name, from: r.from, label: r.label, on: true, why: '', to: '', cat: null, cancel: r.cancel, dir: r.kind === 'income' ? 'in' : 'out' };
    if (!x.amount && r.foreign) { const a = Store.rate(r.foreign.cur); if (a) { x.amount = Math.round(r.foreign.amount * a); x.why = `${r.foreign.cur} ${U.comma(r.foreign.amount, 2).replace(/\.00$/, '')}, 적어 둔 환율로 어림`; } else { x.on = false; x.why = `${r.foreign.cur} ${U.comma(r.foreign.amount, 2)}, 원화 금액을 적어 주세요`; } }
    const m = moved.get(Quick.norm(x.name)), card = x.kind === 'expense' && /카드\s?대금|카드\s?결제\s?대금|카드값/.test(x.name) && debts.length === 1;
    if (m && !r.cancel) { x.kind = 'transfer'; x.to = m.find(id => id && id !== acct[x.from] && alive(id)) || ''; }
    else if (card) { x.kind = 'transfer'; x.to = debts[0].id; }
    else if (r.mine && !r.cancel) { x.kind = 'transfer'; const o = cash.filter(a => a.id !== acct[x.from]); x.to = o.length === 1 ? o[0].id : ''; x.why = '내 이름'; }
    if (x.kind !== 'transfer') recat(x, past);
    return x;
  });
  // 같은 문자를 두 번 붙였을 때
  rows.forEach((x, i) => { if (x.time && rows.slice(0, i).some(y => y.on && y.from === x.from && y.date === x.date && y.time === x.time && y.amount === x.amount && y.dir === x.dir && y.name === x.name)) { x.on = false; x.why = '두 번 붙은 내역'; } });
  // 결제와 그 취소가 함께 있으면 둘 다 뺀다
  rows.filter(x => x.cancel).forEach(c => { c.on = false; c.why = '취소된 결제'; const n = Quick.norm(c.name), p = rows.find(x => !x.cancel && x.on && x.kind === 'expense' && x.amount === c.amount && x.from === c.from && (!n || !x.name || Quick.norm(x.name) === n)); if (p) { p.on = false; p.why = '취소된 결제'; } });
  overlap(rows, acct);
  return { rows, acct, seen, past };
}
function recat(x, past) { const list = catList(x.kind), g = Quick.guess(x.name, x.kind, list, past[x.kind]), etc = list.find(c => c.id === (x.kind === 'income' ? 'i_etc' : 'c_etc_e')) || list[0]; x.cat = g ? g.id : etc ? etc.id : null; x.guess = !!g; }
// 이미 적은 기록과 겹치는지. 기록 하나는 한 번만 짝짓고, 가장 비슷한 것부터 짝짓는다
//   같은 날 같은 금액: 같은 계좌면 겹친 것으로, 다른 계좌면 이름이나 카테고리도 같을 때만 (현금으로 쓴 같은 금액일 수 있다)
//   날짜가 사흘까지 다른 것: 거래내역 표에서만. 표에는 그 기간의 거래가 다 있으므로, 짝이 없는 기록은 날짜를 잘못 적은 것이다. 문자는 어제와 같은 커피일 수 있어 보지 않는다
function overlap(rows, acct) {
  rows.forEach(x => { if (x.dup || x.near) { if (x.dup) x.on = true; x.why = x.was; x.dup = x.near = false; } });
  const by = new Map(), used = new Set(), days = {}; S.txs.forEach(t => { if (['expense', 'income', 'refund', 'transfer'].includes(t.kind)) { const k = Math.round(t.krw || 0); (by.get(k) || by.set(k, []).get(k)).push(t); } });
  rows.forEach(x => { if (!x.sheet) return; const d = days[x.from] || (days[x.from] = [x.date, x.date]); if (x.date < d[0]) d[0] = x.date; if (x.date > d[1]) d[1] = x.date; });
  const fits = (x, t) => t.kind === 'transfer' || (x.dir === 'in' ? t.kind !== 'expense' : t.kind === 'expense'), like = (x, t) => { const a = Quick.norm(x.name), b = Quick.norm(t.memo); return !!a && !!b && (a.includes(b) || b.includes(a)); };
  const mine = (x, t) => { const me = acct[x.from]; return !me || (t.kind === 'transfer' && x.dir === 'in' ? t.toAccountId : t.accountId) === me; }, cat = (x, t) => !!x.cat && x.guess && x.cat === t.categoryId, on = (x, t) => t.date === x.date, close = (x, t) => x.sheet && Math.abs(U.daysBetween(t.date, x.date)) <= 3 && t.date >= days[x.from][0] && t.date <= days[x.from][1];
  const go = (test, near) => rows.forEach(x => { if (!x.on || x.touched || x.near) return; const t = (by.get(x.amount) || []).find(t => !used.has(t.id) && fits(x, t) && test(x, t)); if (!t) return;
    const same = mine(x, t), who = [t.memo && !like(x, t) && t.memo, !same && acctName(t.accountId)].filter(Boolean).join(', '); used.add(t.id); x.was = x.why;
    if (near) { x.near = true; x.why = [x.was, `${acctName(t.accountId)}에 같은 금액이 있어요`].filter(Boolean).join(', '); } else { x.dup = true; x.on = false; x.why = `이미 적은 기록${who ? ` (${who})` : ''}`; } });
  [like, cat, () => true].forEach(f => go((x, t) => on(x, t) && mine(x, t) && f(x, t))); [like, cat].forEach(f => go((x, t) => on(x, t) && f(x, t)));
  [like, cat, () => true].forEach(f => go((x, t) => close(x, t) && mine(x, t) && f(x, t))); go(on, true);
}

/* ---------- 확인 화면 ---------- */
function reviewSheet(list) {
  // 취소 문자 하나뿐이면 적어 둔 결제를 찾아 연다
  if (list.length === 1 && list[0].cancel) {
    const c = list[0], n = Quick.norm(c.name), hit = S.txs.filter(x => x.kind === 'expense' && x.amount === c.amount && x.date >= U.addDays(U.today(), -120) && (!n || !x.memo || n.includes(Quick.norm(x.memo)) || Quick.norm(x.memo).includes(n))).pop();
    if (hit) { closeSheets(); openTx(hit.id); toast('취소된 결제예요. 맞으면 이 기록을 지워 주세요'); } else toast('취소 문자예요. 적어 둔 기록이 있으면 고치거나 지워 주세요'); return;
  }
  if (!S.accounts.some(a => !a.archived)) { accountForm(null, () => reviewSheet(list)); return; }
  const P = prepare(list), { rows, acct } = P, froms = [...new Set(rows.map(r => r.from))], many = rows.length > 1;
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.time < b.time ? 1 : a.time > b.time ? -1 : a.i - b.i));
  closeSheets();
  openSheet('한꺼번에 넣기', `<div class="rec"><div class="wood top"><div class="bar1"><div><button class="ib" data-close aria-label="닫기">${Icon.svg('left', 24, 2.4)}</button><h1 style="text-align:left"><small>확인하고 저장해 주세요</small><span>${rows.length}건을 찾았어요</span></h1></div></div></div>
    <div class="blk" id="p_from"></div><div class="blk recb"><div id="p_list" class="list"></div></div><div class="foot"><button class="btn cta wood num" data-x="save"></button></div></div>`, box => {
    const q = s => box.querySelector(s);
    const fromName = k => rows.find(r => r.from === k).label || (froms.length > 1 || !P.seen[k] ? '은행 이름이 없는 내역' : '계좌');
    function paintFrom() {
      const fresh = froms.some(k => !P.seen[k]);
      q('#p_from').innerHTML = froms.map((k, i) => { const n = rows.filter(r => r.from === k).length, id = acct[k]; return `<div class="field" ${i ? '' : 'style="margin-top:0"'}><label for="p_a${i}">${esc(fromName(k))}${froms.length > 1 ? `, ${n}건` : ''}</label><select id="p_a${i}" data-k="${i}">${id ? '' : '<option value="">어느 계좌인지 골라 주세요</option>'}${accountsFor(id || null)}</select></div>`; }).join('') + (fresh ? '<p class="hint">한 번 고르면 같은 곳에서 온 내역은 다음부터 저절로 골라요.</p>' : '');
      U.$$('[data-k]', q('#p_from')).forEach(e => { if (!acct[froms[+e.dataset.k]]) e.value = ''; e.onchange = () => { const k = froms[+e.dataset.k]; acct[k] = e.value; rows.forEach(r => { if (r.from === k && r.kind === 'transfer' && r.to === e.value) r.to = ''; }); overlap(rows, acct); paintFrom(); paint(); }; });
    }
    const sum = r => { const c = Store.category(r.cat), a = esc(acctName(acct[r.from] || '') === '지운 계좌' ? '계좌' : acctName(acct[r.from])), o = r.to ? esc(acctName(r.to)) : '계좌 고르기'; return [r.kind === 'transfer' ? (r.dir === 'in' ? `${o} → ${a}` : `${a} → ${o}`) : esc(catName(c)), r.why && esc(r.why)].filter(Boolean).join(', '); };
    function paint() {
      const on = rows.filter(r => r.on), days = [...new Set(rows.map(r => r.date))], dup = rows.filter(r => r.dup && !r.on).length, etc = on.filter(r => r.kind !== 'transfer' && !r.guess).length;
      q('#p_list').innerHTML = `${many ? `<div class="between pickall"><span>${[dup && `이미 적은 기록 같은 ${dup}건은 뺐어요.`, etc && `처음 보는 이름 ${etc}건은 기타로 두었어요.`].filter(Boolean).join(' ') || '누르면 고칠 수 있어요.'}</span><button class="lnk" data-x="all">${on.length === rows.length ? '모두 빼기' : '모두 고르기'}</button></div>` : ''}${days.map(d => `<section><h3 class="dayh"><span>${d.slice(0, 4) === U.today().slice(0, 4) ? '' : d.slice(0, 4) + '년 '}${fullDay(d)}</span></h3>${rows.filter(r => r.date === d).map(r => `<div class="pick ${r.on ? '' : 'off'}"><button class="ck ${r.on ? 'on' : ''}" role="checkbox" aria-checked="${r.on}" data-c="${r.i}" aria-label="${esc(r.name || '이름 없음')} ${won(r.amount)} 넣기"><i>${Icon.svg('check', 18, 3)}</i></button><button class="tx" data-e="${r.i}"><span class="t"><span class="ellip" style="display:block">${esc(r.name || (r.kind === 'transfer' ? '이체' : catName(Store.category(r.cat))))}</span><small class="ellip">${sum(r)}</small></span><span class="a num ${r.kind === 'transfer' ? 'soft' : r.kind === 'income' ? 'inc' : ''}">${!r.amount ? '금액 없음' : (r.kind === 'transfer' ? '' : r.kind === 'income' ? '+' : '-') + won(r.amount)}</span></button></div>`).join('')}</section>`).join('')}`;
      q('[data-x="save"]').textContent = on.length ? `${on.length}건 저장` : '저장할 것을 골라 주세요'; q('[data-x="save"]').disabled = !on.length;
      const of = e => rows.find(r => r.i === +(e.dataset.c || e.dataset.e));
      U.$$('[data-c]', q('#p_list')).forEach(e => { e.onclick = () => { const r = of(e); if (!r.on && !r.amount) { edit(r); return; } r.on = !r.on; r.touched = true; paint(); const b = q(`[data-c="${r.i}"]`); if (b) b.focus({ preventScroll: true }); }; });
      U.$$('[data-e]', q('#p_list')).forEach(e => { e.onclick = () => edit(of(e)); });
      if (q('[data-x="all"]')) q('[data-x="all"]').onclick = () => { const v = on.length !== rows.length; rows.forEach(r => { r.on = v && r.amount > 0; r.touched = true; }); paint(); };
    }
    // 한 줄 고치기. 같은 이름의 다른 줄도 카테고리와 종류를 함께 바꾼다
    function edit(r) {
      let kind = r.kind; const opts = k => catList(k).map(c => `<option value="${esc(c.id)}" ${c.id === r.cat ? 'selected' : ''}>${esc(catName(c))}</option>`).join('');
      openSheet('내역 고치기', `<div class="seg" role="group" id="e_kind">${[['expense', '지출'], ['income', '수입'], ['transfer', '이체']].map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div>
        <div class="field"><label for="e_name">메모</label><input id="e_name" autocomplete="off" value="${esc(r.name)}"></div>
        <div class="field" id="e_catb"><label for="e_cat">카테고리</label><select id="e_cat"></select></div>
        <div class="field" id="e_tob"><label for="e_to">${r.dir === 'in' ? '보낸 계좌' : '받는 계좌'}</label><select id="e_to"></select></div>
        <div class="row"><div class="field"><label for="e_amt">금액</label><div class="sfx"><input id="e_amt" class="num" inputmode="numeric" autocomplete="off" value="${r.amount ? U.comma(r.amount) : ''}"><span class="u">원</span></div></div><div class="field"><label for="e_date">날짜</label><input id="e_date" type="date" value="${r.date}"></div></div>
        <div class="foot"><button class="btn cta wood" data-x="ok">확인</button></div>`, b => {
        const g = s => b.querySelector(s); bindAmount(g('#e_amt'), { decimal: false });
        const show = () => { U.$$('[data-k]', g('#e_kind')).forEach(x => { x.classList.toggle('on', x.dataset.k === kind); x.setAttribute('aria-pressed', x.dataset.k === kind); }); g('#e_catb').hidden = kind === 'transfer'; g('#e_tob').hidden = kind !== 'transfer'; if (kind === 'transfer') g('#e_to').innerHTML = `${r.to ? '' : '<option value="">골라 주세요</option>'}${wonOnly().filter(a => a.id !== acct[r.from]).map(a => `<option value="${esc(a.id)}" ${a.id === r.to ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}`; else g('#e_cat').innerHTML = opts(kind); };
        g('#e_kind').onclick = e => { const x = e.target.closest('[data-k]'); if (!x) return; kind = x.dataset.k; if (kind !== 'transfer' && (Store.category(r.cat) || {}).type !== kind) { const t = { name: g('#e_name').value, kind }; recat(t, P.past); r.cat = t.cat; } show(); }; show();
        g('[data-x="ok"]').onclick = () => {
          const amount = U.unmask(g('#e_amt').value); if (!(amount > 0)) { toast('금액을 적어 주세요'); g('#e_amt').focus(); return; } if (kind === 'transfer' && !g('#e_to').value) { toast(r.dir === 'in' ? '보낸 계좌를 골라 주세요' : '받는 계좌를 골라 주세요'); return; }
          const was = Quick.norm(r.name), next = { kind, cat: kind === 'transfer' ? null : g('#e_cat').value, to: kind === 'transfer' ? g('#e_to').value : '', guess: true }, turned = next.kind !== r.kind || next.cat !== r.cat || next.to !== r.to; let n = 0;
          if (turned && was) rows.forEach(x => { if (x !== r && !x.fixed && x.dir === r.dir && x.from === r.from && Quick.norm(x.name) === was) { Object.assign(x, next); if (/^내 이름/.test(x.why)) x.why = ''; n++; } });
          Object.assign(r, next, { name: g('#e_name').value.trim(), amount, date: g('#e_date').value || r.date, on: true, why: '', dup: false, near: false, touched: true, fixed: true }); closeSheet(); paint(); if (n) toast(`같은 이름 ${n}건도 함께 바꿨어요`);
        };
      });
    }
    q('[data-x="save"]').onclick = () => {
      const on = rows.filter(r => r.on), lost = froms.find(k => !acct[k] && on.some(r => r.from === k)); if (!on.length) return;
      if (lost !== undefined) { toast('어느 계좌인지 골라 주세요'); const e = q(`#p_a${froms.indexOf(lost)}`); e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); return; }
      const far = on.find(r => r.kind === 'transfer' && !r.to); if (far) { toast(far.dir === 'in' ? '보낸 계좌를 골라 주세요' : '받는 계좌를 골라 주세요'); edit(far); return; }
      const foreign = on.find(r => (Store.account(acct[r.from]) || {}).currency !== 'KRW'); if (foreign) { toast('원화 계좌를 골라 주세요'); return; }
      const val = on.map(r => Store.valuedOn(acct[r.from], r.date)).find(Boolean);
      if (val) { const a = Store.account(val.accountId); openSheet('이미 평가금액에 들어 있나요?', `<p class="lead" style="margin:6px 0 20px">${fullDay(val.date)}에 ${esc(a.name)} 평가금액을 ${U.fx(val.amount, a.currency)}로 적으셨어요. 그날의 내역까지 들어 있는 금액인가요?</p><div class="row"><button class="btn line" data-x="n">아니요, 따로예요</button><button class="btn cta wood" data-x="y">네, 들어 있어요</button></div>`, b => { b.querySelector('[data-x="y"]').onclick = () => { closeSheet(); put(on, true); }; b.querySelector('[data-x="n"]').onclick = () => { closeSheet(); put(on, false); }; }); return; }
      put(on, false);
    };
    function put(on, inside) {
      const at = Date.now(), tag = on.length > 1 ? U.uid('b') : undefined, from = S.settings.from || (S.settings.from = {});
      on.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.time < b.time ? -1 : a.time > b.time ? 1 : b.i - a.i)).forEach((r, n) => {
        const me = acct[r.from], go = r.kind === 'transfer', v = inside && Store.valuedOn(me, r.date);
        Store.addTx({ date: r.date, kind: r.kind, amount: r.amount, currency: 'KRW', rate: 1, accountId: go && r.dir === 'in' ? r.to : me, toAccountId: go ? (r.dir === 'in' ? me : r.to) : null, categoryId: go ? null : r.cat, memo: r.name, createdAt: at + n, ...(tag ? { batch: tag } : {}), ...(v ? { seq: Store.orderOf(v) - .5 } : {}) });
      });
      [...new Set(on.map(r => r.from))].forEach(k => { delete from[k]; from[k] = acct[k]; }); Object.keys(from).slice(0, -60).forEach(k => { delete from[k]; });
      Store.save(true); S = Store.get(); if (App.tab === 'cal' && !App.pages.length) { App.sel = on[0].date; App.cursor = periodRange('month', App.sel).from; }
      Store.flush().then(() => { closeSheets(); render(); toast(`${on.length}건 저장했어요`); }, () => { closeSheets(); render(); saveErrorSheet(); });
    }
    paintFrom(); paint();
  }, { full: true });
}

/* ---------- 붙여넣기 ---------- */
function pasteSheet(msg) {
  openSheet('붙여넣기', `<p class="dim" style="margin:2px 0 14px">${msg}</p><textarea id="sms_t" rows="6" aria-label="붙여 넣을 내용" placeholder="[카카오뱅크] 12/30 08:59&#10;출금 5,000원&#10;가게 이름"></textarea><p class="hint">여러 통을 이어서 붙여도 돼요. 이 휴대폰 안에서만 읽고, 문자는 저장하지 않아요.</p><div class="foot"><button class="btn cta wood" data-x="fill">읽기</button></div>`, b => {
    const x = b.querySelector('#sms_t'), go = say => { const list = Quick.any(x.value); if (list.length) reviewSheet(list); else if (say) toast(x.value.trim() ? '금액을 찾지 못했어요. 문자를 통째로 복사해 주세요' : '내용을 붙여 넣어 주세요'); };
    b.querySelector('[data-x="fill"]').onclick = () => go(true); x.focus();
  });
}
async function pasteNow() {
  const top = Sheets[Sheets.length - 1]; let text = '';
  try { text = await navigator.clipboard.readText(); } catch (e) { if (Sheets[Sheets.length - 1] === top) pasteSheet('카드나 은행 문자, 거래내역 표를 복사한 뒤 아래 칸에 붙여 넣어 주세요.'); return; }
  if (Sheets[Sheets.length - 1] !== top) return;               // 허락을 묻는 동안 다른 창으로 갔다
  const list = Quick.looks(text) ? Quick.any(text) : []; if (list.length) reviewSheet(list); else pasteSheet('복사해 둔 내역이 없어요. 카드나 은행 문자, 거래내역 표를 복사한 뒤 아래 칸에 붙여 넣어 주세요.');
}

/* ---------- 은행 파일 ---------- */
const FILE_SAY = {
  xls: '옛날 엑셀 파일(.xls)이라 바로 읽지 못해요. 엑셀이나 구글 시트로 열어 표를 복사한 뒤 ‘복사한 내용 붙여넣기’를 눌러 주세요.', pdf: 'PDF는 읽지 못해요. 은행 앱에서 엑셀 파일로 받아 주세요.', big: '파일이 너무 커요. 기간을 나눠서 받아 주세요.', old: '이 브라우저에서는 엑셀 파일을 열 수 없어요. 브라우저를 새 버전으로 바꾸거나, 표를 복사해서 붙여 넣어 주세요.', lock: '이 파일의 잠금 방식은 열지 못해요. 엑셀이나 구글 시트로 열어 표를 복사해서 붙여 넣어 주세요.', none: '거래내역 표를 찾지 못했어요. 거래일시, 거래금액, 내용 같은 제목 줄이 있는 파일인지 봐 주세요.', bad: '파일을 읽지 못했어요. 은행 앱에서 받은 엑셀(.xlsx)이나 CSV 파일인지 봐 주세요.',
};
async function openBankFile(file, password) {
  try {
    let above = file.name;           // 제목 표에 적힌 은행 이름을 아래 표에서도 쓴다
    const list = (await FileIn.read(file, password)).flatMap(s => { if (!s.rows) return Quick.any(s.text); const t = Quick.table(s.rows, `${above} ${s.name}`); if (!t) above += ` ${s.rows.slice(0, 12).map(r => r.join(' ')).join(' ').slice(0, 600)}`; return t || []; });
    if (!list.length) throw Object.assign(new Error('none'), { code: 'none' });
    reviewSheet(list);
  } catch (e) {
    if (e.code === 'password' || e.code === 'wrong') { lockSheet(file, e.code === 'wrong'); return; }
    openSheet('파일을 읽지 못했어요', `<p class="lead" style="margin:6px 0 20px">${FILE_SAY[e.code] || FILE_SAY.bad}</p><button class="btn cta wood" data-close>확인</button>`);
  }
}
function lockSheet(file, wrong) {
  closeSheets();
  openSheet('파일 비밀번호', `<p class="dim" style="margin:2px 0 14px">${wrong ? '비밀번호가 맞지 않아요. 다시 적어 주세요.' : '비밀번호가 걸린 파일이에요. 은행 파일은 생년월일 6자리인 경우가 많아요.'}</p><input id="pw" type="password" inputmode="numeric" autocomplete="off" aria-label="파일 비밀번호"><p class="hint">이 파일을 여는 데만 쓰고 저장하지 않아요.</p><div class="foot"><button class="btn cta wood" data-x="open">열기</button></div>`, b => {
    const x = b.querySelector('#pw'), k = b.querySelector('[data-x="open"]'), go = () => { if (!x.value) { toast('비밀번호를 적어 주세요'); return; } k.disabled = true; k.textContent = '여는 중'; setTimeout(() => openBankFile(file, x.value), 30); };
    k.onclick = go; x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; x.focus();
  });
}
const lastBatch = () => { let b = null; S.txs.forEach(t => { if (t.batch && (!b || (t.createdAt || 0) > b.at)) b = { id: t.batch, at: t.createdAt || 0 }; }); return b && { ...b, n: S.txs.filter(t => t.batch === b.id).length }; };
PAGES.inbox = () => {
  const b = lastBatch(), q = (t, a) => `<details class="qa"><summary>${t}</summary><p>${a}</p></details>`;
  return `${subTop('은행 내역 가져오기')}<div class="blk"><p>은행이나 카드사 앱에서 받은 거래내역 파일을 고르면, 빠뜨린 기록을 찾아 한꺼번에 적어요. 이 휴대폰 안에서만 읽고 파일은 저장하지 않아요.</p>
      <button class="btn cta wood" style="margin-top:20px" data-act="bankFile">거래내역 파일 고르기</button><button class="btn line" style="width:100%;margin-top:10px" data-act="bankPaste">복사한 내용 붙여넣기</button><input type="file" id="bankfile" accept=".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain" hidden></div>
    ${b ? `<div class="blk"><div class="between"><span>${U.fmtDay(U.ymd(new Date(b.at)))}에 한꺼번에 넣은 ${b.n}건</span><button class="btn sm" data-act="unbatch" style="background:var(--tint)">되돌리기</button></div></div>` : ''}
    <div class="blk"><h2>파일 받는 방법</h2>
      ${q('카카오뱅크', '계좌를 누르고 오른쪽 위 톱니바퀴 → 거래내역 → 거래내역 다운로드에서 받을 이메일을 적어 주세요. 이메일로 온 파일을 휴대폰에 저장한 뒤 여기서 고르면 돼요. 비밀번호는 생년월일 6자리예요.')}
      ${q('다른 은행과 카드사', '거래내역이나 이용내역 화면에서 ‘엑셀’, ‘내보내기’, ‘다운로드’를 찾아 주세요. 앱에 없으면 인터넷뱅킹에서 받을 수 있어요.')}
      ${q('파일을 읽지 못할 때', '엑셀이나 구글 시트로 파일을 열고, 제목 줄부터 표를 복사한 뒤 ‘복사한 내용 붙여넣기’를 눌러 주세요.')}</div>`;
};
Object.assign(ACTIONS, {
  bankFile: () => $('#bankfile').click(), bankPaste: () => pasteNow(),
  unbatch: () => { const b = lastBatch(); if (b) confirmSheet(`${b.n}건을 되돌릴까요?`, '한꺼번에 넣은 기록만 지워요. 직접 적은 기록은 그대로 있어요.', () => { S.txs.filter(t => t.batch === b.id).map(t => t.id).forEach(Store.removeTx); closeSheets(); render(); savedToast(`${b.n}건을 되돌렸어요`); }, '되돌리기'); },
});
document.addEventListener('change', e => { const el = e.target; if (el.id === 'bankfile' && el.files && el.files[0]) { openBankFile(el.files[0]); el.value = ''; } });
/* 홈 화면의 앱 그림을 길게 눌러 바로 들어오기 */
function shortcut() {
  const h = location.hash; if (h !== '#new' && h !== '#paste') return; history.replaceState(history.state, '', location.pathname);
  if (!S || Sheets.length || !S.accounts.some(a => !a.archived)) return; if (h === '#new') txForm({ kind: 'expense' }); else { App.pages = []; go('inbox'); }
}
window.addEventListener('hashchange', shortcut);
