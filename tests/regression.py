"""머니핏 화면 회귀 테스트: 실제 화면을 눌러 가며 QA-1~12, 2.0 규칙, 옛 버전에서 올리는 과정을 확인한다.
사용법: python3 tests/regression.py <새 버전 폴더> [1.0 폴더] [1.0.1 폴더] [2.0 폴더]"""
import json, sys, threading, http.server, os
from playwright.sync_api import sync_playwright; from through import through
NEW = os.path.abspath(sys.argv[1]); OLDS = [os.path.abspath(x) for x in sys.argv[2:]]
root = {'dir': NEW}
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p):
        self.directory = root['dir']; return super().translate_path(p)
    def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()   # GitHub Pages와 같은 조건
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_port}/index.html'
R = []
def check(name, ok, info=''): R.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name, info, flush=True)
num = lambda s: int(''.join(ch for ch in s if ch.isdigit() or ch == '-') or 0)
AC = "const a=Store.addAccount({name:'통장',opening:1000000,openingDate:'2026-01-01'})"
def tx_big(n):
    db = {'version': 1, 'accounts': [{'id': 'a1', 'name': '통장', 'type': 'cash', 'currency': 'KRW', 'opening': 1000000, 'openingBasis': None, 'openingDate': '2027-01-01', 'include': True, 'color': '#333', 'bank': '', 'memo': '', 'archived': False}],
          'txs': [{'id': f't_{i:09d}', 'date': f'20{27+i%9}-{1+i%12:02d}-{1+i%28:02d}', 'kind': 'expense', 'amount': 1000, 'currency': 'KRW', 'rate': 1, 'accountId': 'a1', 'toAccountId': None, 'toAmount': None, 'categoryId': 'c_food', 'memo': '점심', 'createdAt': 1800000000000 + i, 'krw': 1000} for i in range(n)]}
    return json.dumps(db, ensure_ascii=False, separators=(',', ':'))
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'
    b = through(p.chromium.launch(executable_path=exe if os.path.exists(exe) else None))
    errs = []
    def ctx(when=None, sw='block', w=390, h=844):
        c = b.new_context(viewport={'width': w, 'height': h}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers=sw, has_touch=True, accept_downloads=True)
        c.on('weberror', lambda e: errs.append(str(e.error)))
        pg = c.new_page()
        if when: pg.clock.set_fixed_time(when)
        go(pg)
        if root['dir'] == NEW: pg.evaluate("()=>home('cal')")
        return c, pg
    def go(pg): pg.goto(URL); pg.wait_for_selector('#view > *')
    def tab(pg, t): pg.click(f'#tabbar [data-tab="{t}"]')
    def page(pg, v): pg.evaluate(f"()=>{{home('cal');go('{v}')}}")
    def box(pg): return pg.locator('.sheet').last
    def sheet(pg, sel): box(pg).locator(sel).first.click()
    def fill(pg, amt, date=None):
        pg.click('[data-act="add"]'); pg.fill('#f_amt', str(amt))
        if date: pg.fill('#f_date', date)
    def add(pg, amt, date=None): fill(pg, amt, date); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(150)
    setup = lambda pg, js: (pg.evaluate("()=>{" + js + ";Store.save(true);render()}"), pg.wait_for_timeout(250))
    count = lambda pg: pg.evaluate("()=>Store.get().txs.length")
    total = lambda pg: num(pg.inner_text('.hero .big'))

    # ------------------------------------------------ 1.0.1에서 고친 문제
    c, pg = ctx('2036-12-31T12:00:00+09:00'); page(pg, 'backup')
    pg.set_input_files('#file', files=[{'name': 'b.json', 'mimeType': 'application/json', 'buffer': tx_big(43000).encode()}]); pg.wait_for_timeout(4000)
    for _ in range(5): add(pg, 777); pg.wait_for_timeout(500)
    pg.wait_for_timeout(1000); go(pg); n = count(pg); check('QA-1 4만 3천 건 뒤에도 저장', n == 43005, f'다시 열었을 때 {n}건')
    ms = pg.evaluate("()=>{const o={};for(const t of ['cal','list','budget','stats','assets']){const s=performance.now();home(t);o[t]=Math.round(performance.now()-s)}return o}"); check('QA-1c 4만 3천 건에서도 화면이 빨리 열림', max(ms.values()) < 700, ms); c.close()
    c, pg = ctx(); setup(pg, AC)
    pg.evaluate("()=>{const f=()=>{throw new DOMException('full','QuotaExceededError')};Storage.prototype.setItem=f;IDBObjectStore.prototype.put=f}")
    fill(pg, 5000); sheet(pg, '[data-x="save"]'); seen = []
    for _ in range(12): seen.append(pg.inner_text('#toast') if pg.locator('#toast').is_visible() else ''); pg.wait_for_timeout(80)
    check('QA-1b 저장 실패를 정확히 알림', '저장하지 못했어요' in box(pg).inner_text() and not any('저장했어요' in x for x in seen)); c.close()
    c, pg = ctx('2026-12-20T12:00:00+09:00')
    r = pg.evaluate("""()=>{const k=Store.addAccount({name:'원화',opening:1000000,openingDate:'2026-01-01'}).id,s=Store.addAccount({name:'주식',type:'invest',opening:500000,openingDate:'2026-01-01'}).id;
      Store.addTx({date:'2026-12-10',kind:'transfer',amount:100000,accountId:k,toAccountId:s,createdAt:1});Store.addTx({date:'2026-12-10',kind:'valuation',amount:600000,accountId:s,createdAt:2});
      const same=Store.valuationGain('2026-12-01','2026-12-31');Store.addTx({date:'2026-12-10',kind:'valuation',amount:610000,accountId:s,createdAt:3});Store.addTx({date:'2026-12-10',kind:'valuation',amount:615000,accountId:s,createdAt:4});
      return [same,Store.valuationGain('2026-12-01','2026-12-31')]}""")
    tab(pg, 'list'); row = pg.locator('.tx', has_text='600,000').first.inner_text(); check('QA-2 같은 날 이체는 손익 아님', r == [0, 15000] and '+100,000' not in row, r); c.close()
    c, pg = ctx(); pg.click('[data-act="addAccount"]'); sheet(pg, '[data-t="debt"]'); pg.fill('#a_name', '신용카드'); pg.locator('#a_bal').press_sequentially('-430000'); sheet(pg, '[data-x="save"]'); sheet(pg, '[data-x="no"]'); tab(pg, 'assets')
    check('QA-3 카드빚은 자산에서 빠짐', total(pg) == -430000, total(pg)); pg.click('[data-act="acct"]'); pg.click('[data-act="adjust"]'); pg.locator('#v_amt').press_sequentially('250000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(200); tab_total = pg.evaluate("()=>(home('assets'),document.querySelector('.hero .big').textContent)"); check('QA-3b 갚을 금액 맞추기', num(tab_total) == -250000, tab_total); c.close()
    c, pg = ctx(); setup(pg, "Store.addAccount({name:'옛 카드',type:'debt',opening:430000})"); tab(pg, 'assets'); pg.click('[data-act="fixDebt"]'); sheet(pg, '[data-x="yes"]'); check('QA-3c 잘못 들어간 빚 고치기', total(pg) == -430000); c.close()
    c, pg = ctx(); setup(pg, AC + ";for(let i=0;i<50;i++)Store.addTx({accountId:a.id,amount:1000})"); page(pg, 'backup')
    f = lambda t: pg.set_input_files('#file', files=[{'name': 'old.json', 'mimeType': 'application/json', 'buffer': t.encode()}])
    f(json.dumps({'accounts': [{'id': 'x', 'name': '옛통장', 'type': 'cash', 'currency': 'KRW', 'opening': 1}], 'txs': []})); pg.wait_for_timeout(500); check('QA-4 확인 전에는 안 바뀜', count(pg) == 50)
    sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(600); n = count(pg); page(pg, 'backup'); pg.click('[data-act="undoRestore"]'); sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(600); go(pg); check('QA-4b 불러온 뒤 되돌리기', n == 0 and count(pg) == 50, f'{n} → {count(pg)}')
    page(pg, 'backup'); f('{"accounts":[],"txs":[{"id":1}]}'); pg.wait_for_timeout(300); check('QA-4c 엉뚱한 파일 거절', count(pg) == 50 and not pg.locator('.sheet').count()); c.close()
    mk = "const a=Store.addAccount({name:'통장',opening:1000000}),d=Store.addAccount({name:'카드',type:'debt',opening:0});Store.addTx({accountId:d.id,amount:70000,categoryId:'c_food'});Store.addTx({kind:'transfer',accountId:a.id,toAccountId:d.id,amount:70000})"
    for how in ('hide', 'del'):
        c, pg = ctx(); setup(pg, mk); tab(pg, 'assets'); pg.locator('[data-act="acct"]', has_text='카드').click(); pg.click('[data-act="acctEdit"]'); sheet(pg, '[data-x="del"]'); sheet(pg, f'[data-x="{how}"]'); pg.wait_for_timeout(300); go(pg)
        bal, exp = pg.evaluate("()=>{const a=Store.get().accounts.find(x=>x.name==='통장');return [Store.balances()[a.id].bal,Store.flow('2000-01-01','2999-01-01').expense]}"); tab(pg, 'assets'); vis = pg.locator('[data-act="acct"]', has_text='카드').count()
        check(f'QA-5 {"숨기기" if how=="hide" else "지우기"} 뒤 통장 잔액 유지', bal == 930000 and vis == 0 and (how == 'del' or exp == 70000), f'잔액 {bal:,}, 지출 통계 {exp:,}'); c.close()
    c, pg = ctx(); setup(pg, mk + ";d.archived=true"); pg.locator('.tx', has_text='식비').click(); sel = pg.evaluate("()=>document.querySelector('#f_acct').selectedOptions[0].text"); check('QA-5b 숨긴 계좌의 옛 기록을 열어도 계좌 유지', '카드' in sel, sel); c.close()
    c, pg = ctx(); setup(pg, AC); p2 = c.new_page(); go(p2)
    for q, a in ((p2, 1111), (pg, 2222), (p2, 3333)): add(q, a); q.wait_for_timeout(300)
    go(pg); s = sorted(pg.evaluate("()=>Store.get().txs.map(t=>t.amount)")); check('QA-6 두 창 기록 모두 남음', s == [1111, 2222, 3333], s)
    go(p2); [q.evaluate("()=>{BroadcastChannel.prototype.postMessage=()=>{}}") for q in (pg, p2)]      # 알림을 못 받은 창끼리 동시에 저장
    d = dict((a, i) for a, i in pg.evaluate("()=>Store.get().txs.map(t=>[t.amount,t.id])"))
    pg.evaluate(f"()=>{{Store.removeTx('{d[1111]}');Store.addTx({{accountId:Store.get().accounts[0].id,amount:4444}})}}"); pg.wait_for_timeout(300)
    p2.evaluate(f"()=>{{Store.updateTx('{d[2222]}',{{amount:2223}});Store.addTx({{accountId:Store.get().accounts[0].id,amount:5555}})}}"); p2.wait_for_timeout(300); go(pg)
    s = sorted(pg.evaluate("()=>Store.get().txs.map(t=>t.amount)")); check('QA-6b 동시에 추가·수정·삭제해도 합쳐짐', s == [2223, 3333, 4444, 5555], s); c.close()
    c, pg = ctx('2027-06-15T12:00:00+09:00'); setup(pg, AC); tab(pg, 'assets'); pg.click('[data-act="addAccount"]'); pg.fill('#a_name', '적금'); pg.fill('#a_bal', '5000000'); sheet(pg, '[data-x="save"]')
    r = pg.evaluate("()=>[Store.totalKRWAt('2027-02-28').total,Store.totalKRWAt('2027-06-15').total]"); check('QA-7 과거 총자산 그대로', r == [1000000, 6000000], r); c.close()
    c, pg = ctx('2027-06-15T12:00:00+09:00'); setup(pg, AC); add(pg, 300000, '2027-09-01'); tab(pg, 'assets'); v = total(pg); pg.clock.set_fixed_time('2027-09-01T09:00:00+09:00'); tab(pg, 'assets'); w = total(pg); check('QA-8 미래 지출은 그날 반영', (v, w) == (1000000, 700000), f'6월 {v:,} → 9월 1일 {w:,}'); c.close()
    c, pg = ctx('2026-12-26T12:00:00+09:00'); setup(pg, AC + ";S.settings.monthStartDay=25"); bad = []
    for m in range(1, 13):
        pg.click('[data-act="pickMonth"]'); sheet(pg, f'[data-m="2026-{m:02d}"]'); L = pg.inner_text('[data-act="pickMonth"]')
        if '2026년, 25일부터' not in L or not L.strip().endswith(f'\n{m}월'): bad.append((m, L))
    check('QA-9 고른 달이 열림', not bad, bad[:1]); seq = []
    for _ in range(14): pg.click('[data-act="month"][data-v="1"]'); seq.append(pg.inner_text('[data-act="pickMonth"]').split('\n')[-1])
    check('QA-9b 다음 달로 넘겨도 건너뛰지 않음', seq == [f'{(i % 12) + 1}월' for i in range(12, 26)], seq[:3]); c.close()
    c, pg = ctx('2027-01-10T12:00:00+09:00'); setup(pg, "const k=Store.addAccount({name:'원화',opening:9000000,openingDate:'2026-01-01'}).id,u=Store.addAccount({name:'달러',currency:'USD',opening:100,openingDate:'2026-01-01'}).id;Store.get().rates.USD=1500;Store.get().rateHistory=[{date:'2026-11-01',code:'USD',rate:1400},{date:'2026-12-10',code:'USD',rate:1500}];Store.addTx({date:'2026-12-20',kind:'transfer',accountId:k,toAccountId:u,amount:1500000,toAmount:1000})")
    v = pg.evaluate("()=>Store.fxGain('2026-12-01','2026-12-31')"); check('QA-10 환전 전 달러만 환차손익', v == 10000, v); c.close()
    c, pg = ctx('2027-01-20T12:00:00+09:00'); setup(pg, AC + ";Store.addTx({accountId:a.id,amount:70000,categoryId:'c_food'});Store.addTx({accountId:a.id,amount:30000,categoryId:'c_pet'});S.categories=S.categories.filter(c=>c.id!=='c_pet')"); tab(pg, 'stats')
    L = pg.locator('.topcat b').all_inner_texts() + pg.locator('.blk', has_text='가장 많이 쓴 곳').first.locator('.li .a').all_inner_texts(); check('QA-11 목록 합계 = 총지출', sum(map(num, L)) == 100000, L); c.close()
    c, pg = ctx('2027-01-31T22:00:00+09:00'); setup(pg, AC); pg.clock.set_fixed_time('2027-02-01T09:00:00+09:00'); add(pg, 5000); mon = lambda: pg.inner_text('[data-act="pickMonth"]').split('\n')[-1]
    check('QA-12 새 달 화면으로 이동', mon() == '2월' and pg.locator('.tx').count() == 1, mon()); pg.click('[data-act="month"][data-v="-1"]'); pg.clock.set_fixed_time('2027-02-02T09:00:00+09:00'); pg.evaluate('()=>wake()'); check('QA-12b 지난달을 보는 중이면 그대로', mon() == '1월'); c.close()

    # ------------------------------------------------ 2.0 규칙을 화면에서
    c, pg = ctx('2027-03-10T12:00:00+09:00'); setup(pg, "Store.addAccount({name:'통장',opening:1000000,openingDate:'2026-01-01'})"); tab(pg, 'assets'); pg.click('[data-act="addAccount"]'); sheet(pg, '[data-t="invest"]'); pg.fill('#a_name', '주식'); sheet(pg, '[data-x="save"]'); pg.click('[data-act="valuate"]'); pg.fill('#v_amt', '5000000'); hint = pg.inner_text('#v_hint'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    g = pg.evaluate("()=>Object.values(Store.balances()).map(x=>x.gain)"); check('1-1 처음 적은 평가금액은 손익이 아님', g == [0, 0] and '원금으로' in hint, g)
    fill(pg, 200000) if pg.locator('[data-act="add"]').count() else (tab(pg, 'cal'), fill(pg, 200000)); sheet(pg, '[data-k="transfer"]'); pg.select_option('#f_acct', label='통장'); pg.select_option('#f_to', label='주식'); sheet(pg, '[data-x="save"]'); asked = box(pg).inner_text(); sheet(pg, '[data-x="y"]'); pg.wait_for_timeout(300)
    g = pg.evaluate("()=>Store.get().accounts.map(a=>[Store.balances()[a.id].bal,Store.balances()[a.id].gain])"); check('1-3 평가금액에 이미 든 이체를 두 번 더하지 않음', '이미 평가금액에' in asked and g[0] == [800000, 0] and g[1] == [5000000, 0], g); c.close()
    c, pg = ctx('2027-03-10T12:00:00+09:00'); setup(pg, AC + ";const s=Store.addAccount({name:'주식',type:'invest',opening:0});Store.addTx({kind:'transfer',accountId:a.id,toAccountId:s.id,amount:200000,date:'2027-03-02'})"); out = []
    for ans in 'yn':
        tab(pg, 'assets'); pg.click('[data-act="valuate"]'); pg.fill('#v_amt', '5000000'); sheet(pg, '[data-x="save"]'); sheet(pg, f'[data-x="{ans}"]'); pg.wait_for_timeout(200); out.append(pg.evaluate("()=>{const g=Store.balances()[S.accounts[1].id].gain;Store.removeTx(S.txs[S.txs.length-1].id);return g}"))
    check('1-1 넣은 돈이 있는 계좌는 원래 있던 돈인지 한 번 물어봄', out == [0, 4800000], out); c.close()
    c, pg = ctx('2027-02-10T12:00:00+09:00'); setup(pg, AC + ";Store.addTx({date:'2027-01-20',accountId:a.id,amount:60000,categoryId:'c_trans'})"); fill(pg, 20000); sheet(pg, '[data-k="income"]'); sheet(pg, '[data-c="__back"]'); m0 = pg.input_value('#f_bm'); pg.select_option('#f_bx', index=1); m = pg.input_value('#f_bm'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    r = pg.evaluate("()=>[Store.flow('2027-01-01','2027-01-31').expense,Store.flow('2027-02-01','2027-02-28').income,Object.values(Store.balances())[0].bal]"); check('1-2 환급은 쓴 달의 지출에서 빠짐', m0 == '2027-02' and m == '2027-01' and r == [40000, 0, 960000], r)
    pg.click('.tx'); check('1-2 환급 기록을 다시 열어도 그대로', pg.input_value('#f_bm') == '2027-01' and pg.input_value('#f_bc') == 'c_trans'); sheet(pg, '[data-k="expense"]'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(200); r = pg.evaluate("()=>{const t=Store.get().txs[1];return [t.kind,t.refMonth,t.categoryId!=='i_refund'&&Store.category(t.categoryId).type]}"); check('1-2 환급을 지출로 바꾸면 흔적이 남지 않음', r == ['expense', None, 'expense'], r)
    setup(pg, "Store.addTx({date:'2027-02-05',kind:'income',accountId:S.accounts[0].id,amount:7000,categoryId:'i_refund'})"); tab(pg, 'stats'); pg.click('[data-v="refunds"]'); pg.click('[data-act="refundsYes"]'); r = pg.evaluate("()=>{const t=Store.get().txs[2];return [t.kind,t.refMonth]}"); check('1-2 옛 환급 기록 옮기기', r == ['refund', '2027-01'], r); c.close()
    c, pg = ctx('2027-01-10T12:00:00+09:00'); setup(pg, AC); page(pg, 'rules'); pg.click('[data-act="ruleNew"]'); pg.fill('#q_name', '월세'); pg.fill('#q_amt', '500000'); pg.select_option('#q_day', '31'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(200); n0 = count(pg)
    pg.clock.set_fixed_time('2027-02-28T09:00:00+09:00'); go(pg); L = pg.evaluate("()=>Store.get().txs.map(t=>t.date)"); check('1-4 고정 지출이 정한 날에 저절로 기록', n0 == 0 and L == ['2027-01-31', '2027-02-28'], L)
    page(pg, 'rules'); pg.click('[data-act="ruleToggle"]'); pg.wait_for_timeout(300); pg.clock.set_fixed_time('2027-04-30T09:00:00+09:00'); go(pg); n1 = count(pg); page(pg, 'rules'); pg.click('[data-act="ruleToggle"]'); n2 = count(pg); check('1-4 껐다 켜기', (n1, n2) == (2, 3), (n1, n2)); tab_t = pg.evaluate("()=>(App.cursor='2027-05-15',App.sel='2027-05-31',home('cal'),document.querySelector('.panel').innerText)"); check('1-4 달력에 예정이 보임', '월세' in tab_t and '500,000' in tab_t); c.close()
    # 달력의 수입
    c, pg = ctx('2027-03-20T12:00:00+09:00'); setup(pg, "const a=Store.addAccount({name:'통장',opening:1000000});S.settings.budgetTotal=500000;Store.addTx({kind:'income',accountId:a.id,amount:2850000,date:'2027-03-10',categoryId:'i_salary'});Store.addTx({accountId:a.id,amount:55000,date:'2027-03-10'});Store.addTx({kind:'income',accountId:a.id,amount:30000,date:'2027-03-11',categoryId:'i_side'});Store.addTx({kind:'refund',accountId:a.id,amount:16000,date:'2027-03-12',categoryId:'c_trans',refMonth:'2027-02'})")
    cell = lambda d: pg.inner_text(f'.day[data-d="{d}"]').split(); top = lambda: pg.inner_text('.sum').split(); D = ['2027-03-10', '2027-03-11', '2027-03-12']
    r1 = [top(), [cell(d) for d in D]]; pg.click('[data-act="calKind"][data-v="income"]'); r2 = [top(), [cell(d) for d in D]]
    check('달력 지출 보기', '55,000원' in r1[0] and '445,000원' in r1[0] and r1[1] == [['10', '5.5만'], ['11'], ['12']], r1); check('달력 수입 보기', '2,880,000원' in r2[0] and r2[1] == [['10', '285만'], ['11', '3만'], ['12']], r2)
    pg.click('.day[data-d="2027-03-10"]'); r = pg.inner_text('.daysum').split(); btn = pg.inner_text('[data-act="add"]'); pg.click('[data-act="add"]'); on = pg.inner_text('#f_kind .on'); pg.click('.rec [data-close]'); pg.wait_for_timeout(300); check('수입 보기에서 고른 날의 합계와 수입 기록 버튼', r == ['수입', '2,850,000원'] and btn == '10일 수입 기록' and on == '수입', (r, btn, on))
    tab(pg, 'list'); t = pg.inner_text('.list'); check('내역의 이번 달 수입에 환급이 들어가지 않음', '환급' in t and '2,880,000원' in pg.inner_text('.two')); c.close()
    # 매도
    c, pg = ctx('2027-03-20T12:00:00+09:00'); setup(pg, "const a=Store.addAccount({name:'증권',type:'invest',opening:1000000});Store.addTx({kind:'valuation',accountId:a.id,amount:1200000,date:'2027-03-10'})"); tab(pg, 'stats'); t0 = pg.inner_text('#view'); tab(pg, 'assets'); t1 = pg.inner_text('#view'); pg.click('[data-act="acct"]'); t2 = pg.inner_text('#view')
    check('팔지 않고 금액만 바뀌면 손익이라고 하지 않음', not any(w in x for w in ('손익', '손실', '이익') for x in (t0, t1, t2)) and '자산 가격 변동' in t0 and '원금보다 +20.0%' in t1)
    pg.click('[data-act="way"][data-v="sell"]'); pg.fill('#s_amt', '70000'); pg.fill('#s_memo', '삼성전자'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300); pg.click('[data-act="way"][data-v="sell"]'); pg.click('#s_kind [data-k="0"]'); pg.fill('#s_amt', '20000'); pg.fill('#s_now', '1150000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    r = pg.evaluate("()=>{const b=Object.values(Store.balances())[0],f=Store.flow('2027-03-01','2027-03-31'),s=Store.sales('2027-03-01','2027-03-31');return [b.bal,b.basis,b.sold,f.income,f.expense,f.net,s.win,s.lose]}"); check('매도 이익·손실은 잔액, 수입, 지출, 순저축을 바꾸지 않음', r == [1150000, 1000000, 50000, 0, 0, 0, 70000, 20000], r)
    pg.evaluate("()=>home('stats')"); t = pg.locator('.blk', has_text='판 이익').inner_text(); check('통계에 이익과 손실이 따로 모임', all(x in t for x in ('+50,000원', '판 이익', '+70,000원', '판 손실', '-20,000원')), t); tab(pg, 'list'); pg.locator('.tx', has_text='삼성전자').click(); check('매도 기록 다시 열기', pg.input_value('#s_amt') == '70,000' and pg.locator('#s_kind .on').inner_text() == '이익'); sheet(pg, '[data-x="del"]'); sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(300); check('매도 기록 지우기', pg.evaluate("()=>Object.values(Store.balances())[0].sold") == -20000); c.close()
    # 만기와 부동산
    c, pg = ctx('2026-03-02T12:00:00+09:00'); setup(pg, "Store.addAccount({name:'통장',opening:15000000,openingDate:'2026-01-01'})"); tab(pg, 'assets'); pg.click('[data-act="addAccount"]'); sheet(pg, '[data-t="save"]'); pg.fill('#a_name', '정기예금'); pg.fill('#a_bal', '10000000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    pg.fill('#t_rate', '3'); pg.click('#t_len [data-n="12"]'); note = pg.inner_text('#t_sum'); ends = pg.input_value('#t_end'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300); check('예금을 등록하면 만기에 받을 돈을 계산', '10,253,800원' in note and '46,200원' in note and ends == '2027-03-02', (note, ends))
    quiet = pg.evaluate("()=>(home('cal'),!document.querySelector('.alert'))"); ahead = pg.evaluate("()=>(App.cursor='2027-03-15',App.sel='2027-03-02',home('cal'),document.querySelector('.panel').innerText)"); pg.clock.set_fixed_time('2027-03-03T09:00:00+09:00'); go(pg); al = pg.inner_text('.alert'); check('만기일에만 알리고 달력에 미리 보임', quiet and '정기예금' in ahead and '만기' in ahead and '정기예금 만기가 됐어요' in al, (quiet, ahead, al))
    pg.click('[data-act="mature"]'); sheet(pg, '#m_kind [data-k="1"]'); pg.fill('#m_rate', '4'); again = pg.input_value('#m_end'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300); r = pg.evaluate("()=>{const a=S.accounts[1];return [Store.balances()[a.id].bal,a.term.start,a.term.end,a.term.rate,a.archived,Store.flow('2027-03-01','2027-03-31').income]}"); check('이자까지 다시 맡기기', again == '2028-03-02' and r == [10253800, '2027-03-02', '2028-03-02', 4, False, 253800], r)
    pg.clock.set_fixed_time('2028-03-02T09:00:00+09:00'); go(pg); pg.click('[data-act="mature"]'); pg.fill('#m_net', '347000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300); r = pg.evaluate("()=>{const B=Store.balances(),f=Store.flow('2028-03-01','2028-03-31');return [B[S.accounts[0].id].bal,B[S.accounts[1].id].bal,S.accounts[1].archived,S.accounts[1].term,f.income,f.expense]}"); check('은행이 준 금액으로 고쳐서 통장으로 받기', r == [25600800, 0, True, None, 347000, 0] and not pg.locator('.alert').count(), r); c.close()
    c, pg = ctx('2026-03-02T12:00:00+09:00'); setup(pg, "const a=Store.addAccount({name:'통장',opening:5000000,openingDate:'2026-01-01'}),z=Store.addAccount({name:'예금',type:'save',opening:10000000,openingDate:'2026-03-02'}),q=Store.addAccount({name:'적금',type:'save',opening:300000,openingDate:'2026-03-02'}),w={start:'2026-03-02',end:'2027-03-02',rate:3,comp:'simple',tax:15.4,to:a.id,auto:true};Store.updateAccount(z.id,{term:{...w,mode:'deposit',monthly:0}});Store.updateAccount(q.id,{term:{...w,mode:'saving',monthly:300000}})")
    pg.clock.set_fixed_time('2027-03-20T09:00:00+09:00'); go(pg); go(pg); r = pg.evaluate("()=>{const B=Store.balances();return [B[S.accounts[0].id].bal,B[S.accounts[1].id].bal,B[S.accounts[2].id].bal,S.txs.map(t=>t.date+t.kind)]}"); al = pg.inner_text('.alert'); pg.click('[data-act="mature"]'); m = box(pg).inner_text(); check('저절로 기록: 만기일 날짜로 한 번만, 잔액이 맞지 않는 적금은 물어봄', r == [15253800, 0, 300000, ['2027-03-02income', '2027-03-02transfer']] and '적금' in al and '3,600,000원' in m and '잔액과 달라요' in m, (r, al, m[:120])); c.close()
    c, pg = ctx('2027-03-20T12:00:00+09:00'); setup(pg, AC + ";Store.addAccount({name:'우리 집',type:'estate',opening:300000000,openingBasis:250000000,openingDate:'2026-01-01'});Store.addAccount({name:'국채',type:'bond',opening:3000000});Store.addAccount({name:'금',type:'other',opening:1000000})"); tab(pg, 'assets'); g = pg.locator('.grp h2').all_inner_texts(); t = pg.inner_text('#view'); check('자산이 종류별로 모임', [x.split('\n')[0].strip() for x in g] == ['부동산', '채권', '통장·현금', '기타 자산'] and '산 가격보다 +20.0%' in t, g)
    pg.locator('[data-act="acct"]', has_text='우리 집').click(); pg.click('[data-act="way"][data-v="sell"]'); pg.fill('#s_got', '240000000'); auto = (pg.input_value('#s_amt'), pg.inner_text('#s_kind .on')); pg.fill('#s_got', '320000000'); auto2 = (pg.input_value('#s_amt'), pg.inner_text('#s_kind .on')); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    r = pg.evaluate("()=>{const B=Store.balances(),f=Store.flow('2027-03-01','2027-03-31'),s=Store.sales('2027-03-01','2027-03-31');return [B[S.accounts[0].id].bal,B[S.accounts[1].id].bal,S.accounts[1].archived,f.income,f.net,s.win]}"); check('부동산을 전부 팔면 통장으로 옮기고 이익은 따로', auto == ('10,000,000', '손실') and auto2 == ('70,000,000', '이익') and r == [321000000, 0, True, 0, 0, 70000000], (auto, auto2, r)); c.close()
    # 투자수익 (2.0.4)
    c, pg = ctx('2027-03-20T12:00:00+09:00'); setup(pg, AC + ";const s=Store.addAccount({name:'증권',type:'invest',opening:1000000,openingDate:'2027-01-05'});Store.addTx({kind:'income',accountId:a.id,amount:3000000,date:'2027-03-10',categoryId:'i_salary'});Store.addTx({accountId:a.id,amount:1000000,date:'2027-03-11'})"); pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts[1].id})}"); pg.click('[data-act="way"][data-v="sell"]'); pg.fill('#s_amt', '200000'); g1 = pg.input_value('#s_now'); pg.click('#s_kind [data-k="0"]'); g2 = pg.input_value('#s_now'); pg.click('#s_kind [data-k="1"]'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(300)
    r = pg.evaluate("()=>{const b=Store.balances()[S.accounts[1].id];return [b.bal,b.sold,b.gain]}"); check('매도 기록: 평가금액에 없던 이익을 채워 줌', (g1, g2) == ('1,200,000', '800,000') and r == [1200000, 200000, 200000], (g1, g2, r))
    pg.click('[data-act="way"][data-v="sell"]'); pg.fill('#s_amt', '50000'); g3 = pg.input_value('#s_now'); check('매도 기록: 오늘 금액을 고쳤으면 채우지 않음', g3 == '', g3); pg.evaluate("()=>{closeSheets();home('stats')}"); t = pg.locator('.blk').first.inner_text(); w = pg.locator('.blk', has_text='총자산 변화').inner_text(); check('통계: 순저축, 투자수익, 합계', '+2,000,000원' in t and '+200,000원' in t and '+2,200,000원' in t, t); check('총자산 변화의 합이 맞음', '+2,200,000원' in w and '모은 돈' in w and '가격 변동' not in w, w)
    pg.click('[data-act="unit"][data-v="year"]'); mid = pg.evaluate("()=>{const m=e=>{const r=e.getBoundingClientRect();return r.top+r.height/2};return [...document.querySelectorAll('.bar1 .ib')].map(b=>Math.abs(m(b)-m(document.querySelector('.bar1 h1'))))}"); check('연도 제목이 화살표와 나란함', max(mid) < 2, mid); c.close()
    # 설정
    c, pg = ctx('2027-03-20T12:00:00+09:00'); setup(pg, AC); page(pg, 'settings'); pg.select_option('[data-set="fs"]', 'l'); pg.click('[data-act="wood"]'); pg.click('[data-w="walnut"]'); pg.click('.sheet [data-x="save"]') if pg.locator('.sheet [data-x="save"]').count() else None; pg.wait_for_timeout(400); go(pg); r = pg.evaluate("()=>[document.documentElement.dataset.fs,document.documentElement.dataset.wood,document.querySelector('meta[name=theme-color]').content]"); check('글자 크기와 나무 색이 다시 열어도 남음', r == ['l', 'walnut', '#DFCBB6'], r); c.close()
    # 백업
    c, pg = ctx('2027-03-10T12:00:00+09:00'); setup(pg, AC + ";S.createdAt='2027-01-01';for(let i=0;i<12;i++)Store.addTx({accountId:a.id,amount:1000})"); check('백업 알림', '백업한 적이 없어요' in pg.inner_text('.alert'))
    page(pg, 'backup')
    with pg.expect_download() as dl: pg.click('[data-act="backup"]')
    raw = open(dl.value.path(), encoding='utf8').read(); pg.wait_for_timeout(300); pg.evaluate("()=>home('cal')"); check('백업하면 알림이 사라짐', not pg.locator('.alert').count() and len(json.loads(raw)['txs']) == 12, dl.value.suggested_filename)
    page(pg, 'backup'); pg.set_input_files('#file', files=[{'name': 'o.json', 'mimeType': 'application/json', 'buffer': tx_big(3).encode()}]); pg.wait_for_timeout(400); sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(600); check('옛 백업 불러오기', count(pg) == 3)
    old = json.loads(tx_big(5)); old.update(version=2, game={'on': True, 'name': '편의점', 'level': 5, 'cats': [{'id': 'c1', 'breed': 'cheese', 'name': '치즈'}], 'led': [], 'closes': {}, 'items': [], 'show': []}); [t.update(n=12, nd=t['date']) for t in old['txs']]
    page(pg, 'backup'); pg.set_input_files('#file', files=[{'name': 'c.json', 'mimeType': 'application/json', 'buffer': json.dumps(old).encode()}]); pg.wait_for_timeout(400); sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(600); tab(pg, 'assets'); check('고양이가 담긴 2.0 백업도 기록과 잔액이 그대로', count(pg) == 5 and total(pg) == 999000, total(pg)); c.close()
    # 찾기, 카테고리, 내보내기, 뒤로 가기
    c, pg = ctx('2027-03-10T12:00:00+09:00'); setup(pg, AC + ";Store.addTx({accountId:a.id,amount:9500,memo:'택시 강남',date:'2026-05-05'});Store.addTx({accountId:a.id,amount:4800,memo:'커피',categoryId:'c_cafe'})"); tab(pg, 'list'); pg.click('[data-v="find"]')
    out = []
    for w in ('택시', '9,500', '카페', '없는말'): pg.fill('#find', w); out.append(pg.locator('#found .tx').count())
    check('기록 찾기', out == [1, 1, 1, 0], out); pg.evaluate("()=>home('cal')"); fill(pg, 100); pg.fill('#f_memo', '커피'); check('같은 메모면 카테고리를 골라 줌', pg.locator('#f_cats .on').inner_text() == '카페·간식'); sheet(pg, '[data-c="__all"]'); sheet(pg, '[data-c="__new"]'); pg.fill('#c_name', '편의점'); sheet(pg, '[data-x="save"]'); check('기록하다 카테고리를 추가해도 입력이 남음', pg.input_value('#f_amt') == '100' and pg.locator('#f_cats .on').inner_text() == '편의점'); pg.go_back(); pg.wait_for_timeout(200); check('뒤로 가기로 입력 화면만 닫힘', not pg.locator('.sheet').count() and pg.locator('.days').count() == 1)
    page(pg, 'menu'); pg.click('[data-v="settings"]'); pg.go_back(); pg.wait_for_timeout(150); a1 = pg.inner_text('h1'); pg.click('[data-v="settings"]'); pg.go_back(); pg.wait_for_timeout(150); pg.click('[data-act="back"]'); check('뒤로 가기로 한 화면씩', a1 == '전체 메뉴' and pg.locator('.days').count() == 1, a1)
    pg.evaluate("()=>exportForm()"); 
    with pg.expect_download() as dl: sheet(pg, '[data-x="go"]')
    size = os.path.getsize(dl.value.path()); check('엑셀 내보내기', dl.value.suggested_filename.endswith('.xlsx') and size > 2000, size); c.close()
    # 처음 쓰는 사람
    c = b.new_context(viewport={'width': 360, 'height': 640}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True); pg = c.new_page(); go(pg); one = pg.locator('.hello').count(); pg.click('[data-act="begin"]'); pg.fill('#a_name', '내 통장'); pg.fill('#a_bal', '500000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(200); sheet(pg, '[data-x="no"]'); pg.wait_for_timeout(200); pg.click('#fab'); pg.fill('#f_amt', '8000'); sheet(pg, '[data-x="save"]'); pg.wait_for_timeout(400); check('처음 쓰는 사람: 통장 → 첫 기록 → 달력', one == 1 and count(pg) == 1 and '8,000원' in pg.inner_text('#view') and pg.locator('.days').count() == 1); go(pg); check('다시 열면 달력부터', pg.locator('.days').count() == 1); c.close()
    c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True); pg = c.new_page(); go(pg); pg.click('[data-act="sample"]'); pg.wait_for_timeout(600); n0 = count(pg); pg.click('[data-act="endSample"]'); sheet(pg, '[data-x="yes"]'); pg.wait_for_timeout(300); check('예시를 넣었다가 지우면 처음 화면으로', n0 > 200 and count(pg) == 0 and pg.locator('.hello').count() == 1, n0)
    pg.click('[data-act="page"][data-v="backup"]'); pg.set_input_files('#file', files=[{'name': 'o.json', 'mimeType': 'application/json', 'buffer': tx_big(3).encode()}]); pg.wait_for_timeout(700); check('처음 화면에서 백업 불러오기', count(pg) == 3 and pg.locator('.days').count() == 1)
    left = pg.evaluate("()=>{const out=[];for(const k of [...Object.keys(TABS),...Object.keys(PAGES)]){let h='';try{h=TABS[k]?TABS[k]():PAGES[k]({id:(k==='acct'?S.accounts[0].id:'c_food')})}catch(e){out.push(k+' '+e.message)}if(/고양이|냥|편의점|손님|이모네/.test(h))out.push(k)}return out}"); check('고양이와 편의점이 남아 있는 화면이 없음', not left, left); c.close()
    # 글자를 키워도 잘리지 않는지: 모든 화면에서 옆으로 넘치는 것이 없어야 한다
    c, pg = ctx('2026-12-26T12:00:00+09:00', w=360, h=740); pg.evaluate("()=>{Store.reset();S=Store.get();loadSample()}"); pg.wait_for_timeout(500); wide = []
    for fs in ('m', 'l', 'xl'):
        pg.evaluate(f"()=>{{S.settings.fs='{fs}';home('cal')}}")
        for name in ['tab:cal', 'tab:list', 'tab:budget', 'tab:stats', 'tab:assets', 'menu', 'settings', 'rules', 'cats', 'backup', 'help', 'refunds', 'start', 'hello', 'form:moreAccounts()', 'form:txForm({kind:"transfer"})', 'form:txForm()', 'form:accountForm()', 'form:ratesForm()', 'form:budgetForm()', 'form:ruleForm()', 'form:exportForm()', 'form:categoryForm()', 'form:monthPicker()', 'form:themeSheet()', "form:sellForm(S.accounts.find(a=>a.type==='invest').id)", "form:sellForm(S.accounts.find(a=>a.type==='estate').id)", "form:termForm(S.accounts.find(a=>a.term).id)", "form:matureForm(S.accounts.find(a=>a.term).id)", 'acct', 'acct:save', 'acct:estate']:
            pg.evaluate("n=>{closeSheets();if(n.startsWith('tab:'))home(n.slice(4));else if(n.startsWith('form:')){home('cal');eval(n.slice(5))}else{home('cal');n.startsWith('acct')?go('acct',{id:S.accounts.find(a=>n==='acct:save'?a.term:a.type===(n.slice(5)||'invest')).id}):go(n)}}", name)
            o = pg.evaluate("()=>{const W=innerWidth,r=[];document.querySelectorAll('#view *,#tabbar *,.sheet *').forEach(e=>{if(e.closest('.freq,svg,.sr')||!e.offsetParent)return;const b=e.getBoundingClientRect();if(b.width&&(b.right>W+1||b.left<-1))r.push(e.className||e.tagName)});return [document.documentElement.scrollWidth>W,r.slice(0,3)]}")
            if o[0] or o[1]: wide.append((fs, name, o[1]))
    check('글자 크기 3가지 × 화면 29개에서 옆으로 넘치지 않음 (너비 360)', not wide, wide[:6])
    small = pg.evaluate("()=>{S.settings.fs='m';const o=new Set();for(const t of ['cal','list','budget','stats','assets','menu','settings','rules','cats','backup','help','start']){TABS[t]?home(t):(home('cal'),go(t));document.querySelectorAll('#view *,#tabbar *').forEach(e=>{if([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<(e.matches('.day span')?11:14))o.add(t+':'+e.className+e.tagName);});}return [...o]}"); check('14px보다 작은 글자 없음 (달력의 날짜 밑 금액만 11px)', not small, small[:5])
    tap = pg.evaluate("()=>{const o=new Set();for(const t of ['cal','list','budget','stats','assets','menu','settings','rules','cats','backup','help','start']){TABS[t]?home(t):(home('cal'),go(t));document.querySelectorAll('#view button,#tabbar button').forEach(e=>{const b=e.getBoundingClientRect();if(b.width&&(b.height<34||b.width<40))o.add(t+':'+(e.className||e.dataset.act)+Math.round(b.width)+'x'+Math.round(b.height))})}return [...o]}"); check('너무 작은 버튼 없음', not tap, tap[:6]); c.close()

    # ------------------------------------------------ 옛 버전에서 올리기 (서비스 워커 포함)
    for old in OLDS:
        name = '2.4.4' if old.endswith('244') else '2.4.3' if old.endswith('243') else '2.4.2' if old.endswith('242') else '2.3.3' if old.endswith('233') else '2.3.2' if old.endswith('232') else '2.2.0' if old.endswith('220') else '2.1.1' if old.endswith('211') else '2.0.4' if old.endswith('204') else '2.0.3' if old.endswith('203') else '1.0.1' if '101' in old else '2.0.2' if old.endswith('202') else '2.0.1' if old.endswith('moneyfit') else '2.0' if old.endswith('20') else '1.0'
        root['dir'] = old; c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR'); c.on('weberror', lambda e: errs.append(str(e.error))); pg = c.new_page(); go(pg); pg.wait_for_timeout(1500); go(pg)
        setup(pg, "const a=Store.addAccount({name:'카카오뱅크',opening:31800}),z=Store.addAccount({name:'달러',type:'invest',currency:'USD',opening:100});Store.setRate('USD',1400);for(let i=0;i<300;i++)Store.addTx({accountId:a.id,amount:100+i,date:U.addDays(U.today(),-i%90),memo:'메모'+i,categoryId:'c_food'});S.settings.theme='mint';S.settings.budgetTotal=500000")
        snap = "()=>{const d=Store.get();return JSON.stringify([d.accounts,d.txs,d.categories,d.budgets,d.rates,d.rateHistory,d.settings.budgetTotal,d.settings.weekStart,Object.values(Store.balances()).map(x=>[x.bal,x.basis])])}"
        before = pg.evaluate(snap); root['dir'] = NEW; ver = lambda: pg.evaluate("()=>typeof APP_VERSION==='undefined'?'1.0':APP_VERSION"); steps = []
        for _ in range(4):
            go(pg); pg.wait_for_timeout(3000); steps.append(ver())
            if steps[-1] == '2.5.1': break
        check(f'{name} → 2.5.1 기록이 그대로', steps[-1] == '2.5.1' and pg.evaluate(snap) == before, steps); check(f'{name} → 2.5.1 열자마자 달력', pg.locator('.days').count() == 1); add(pg, 9999); pg.wait_for_timeout(500); go(pg); check(f'{name} → 2.5.1 새 기록 저장', count(pg) == 301)
        c.set_offline(True); go(pg); pg.evaluate("()=>{Store.reset();boot()}"); pg.wait_for_timeout(400); img = pg.evaluate("()=>[...document.images].every(i=>i.complete&&i.naturalWidth)"); fnt = pg.evaluate("()=>document.fonts.check('700 16px MF')"); check(f'{name} → 2.5.1 인터넷 없이 그림과 글꼴까지 열림', pg.locator('.hello img').count() == 1 and img and fnt, (img, fnt)); c.close()
    errs = [e for e in errs if e != 'full']      # 'full'은 QA-1b에서 일부러 낸 오류
    check('화면 오류 없음', not errs, errs[:3]); b.close()
bad = [n for n, ok in R if not ok]; print(f'\n{len(R)-len(bad)}/{len(R)} 통과'); sys.exit(1 if bad else 0)
