"""머니핏 자산 화면 테스트: 주식 종목, 부동산, 채권, 종류별 화면을 실제로 눌러 가며 확인한다.
사용법: python3 tests/assets.py <폴더>"""
import json, sys, threading, http.server, os, zipfile
from playwright.sync_api import sync_playwright; from through import through
NEW = os.path.abspath(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p): self.directory = NEW; return super().translate_path(p)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_port}/index.html'; R = []; errs = []
def check(name, ok, info=''): R.append((name, bool(ok))); print(('PASS ' if ok else 'FAIL ') + name, '' if ok else info, flush=True)
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'; b = through(p.chromium.launch(executable_path=exe if os.path.exists(exe) else None))
    def ctx(when, w=390, h=844):
        c = b.new_context(viewport={'width': w, 'height': h}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True, accept_downloads=True); c.on('weberror', lambda e: errs.append(str(e.error)[:300]))
        pg = c.new_page(); pg.set_default_timeout(6000); pg.clock.set_fixed_time(when); pg.goto(URL); pg.wait_for_selector('#view > *'); return c, pg
    box = lambda pg: pg.locator('.sheet').last
    def save(pg): box(pg).locator('[data-x="save"]').click(); pg.wait_for_timeout(200)
    def put(pg, **k):
        for i, v in k.items():
            e = box(pg).locator('#' + i); e.select_option(v) if e.evaluate('e=>e.tagName') == 'SELECT' else e.fill(str(v))
    def act(pg, a, n=0): x = pg.locator(f'#view [data-act="{a}"]'); (x if x.count() else pg.locator(f'#view [data-act="way"][data-v="{a}"]')).nth(n).click(); pg.wait_for_timeout(150)     # 2.4.4부터 계좌 화면의 단추는 way
    def facts(pg): return pg.evaluate("()=>Object.fromEntries([...document.querySelectorAll('#view .facts > *')].map(e=>{const x=e.querySelectorAll('span,b,dt,dd');return x.length>1?[x[0].textContent,x[1].textContent]:[e.textContent,'']}))")
    text = lambda pg: pg.inner_text('#view'); hero = lambda pg: pg.inner_text('.hero .big'); toast = lambda pg: pg.inner_text('#toast')
    st = lambda pg, n: pg.evaluate("n=>{const a=S.accounts.find(x=>x.name===n),b=Store.balances()[a.id];return {bal:b.bal,basis:b.basis,gain:b.gain,sold:b.sold,h:Object.values(b.h||{}).map(x=>[x.qty,x.cost,x.price,x.val]),id:a.id,archived:!!a.archived}}", n)
    month = lambda pg: pg.evaluate("()=>{const t=U.today(),a=U.monthStart(t),f=Store.flow(a,t),w=Store.breakdown(a,t);return {in:f.income,out:f.expense,inv:Store.sales(a,t).win-Store.sales(a,t).lose,net:f.net,val:w.valuation,open:w.opening,adj:w.adjust}}")

    # ================================================ 주식: 새 계좌에 가진 종목 등록
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{Store.addAccount({name:'통장',opening:5000000,openingDate:'2027-01-01'});Store.save(true);home('assets')}")
    pg.evaluate("()=>accountForm()"); put(pg, a_name='증권'); box(pg).locator('[data-t="invest"], #a_type').first.evaluate("e=>e.tagName==='SELECT'?(e.value='invest',e.onchange&&e.onchange(),e.dispatchEvent(new Event('change',{bubbles:true}))):e.click()"); save(pg); pg.wait_for_timeout(200); pg.evaluate("()=>closeSheets()")
    kind = pg.evaluate("()=>S.accounts.find(x=>x.name==='증권').type"); check('주식·펀드 계좌 만들기', kind == 'invest', kind)
    pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts.find(x=>x.name==='증권').id})}"); act(pg, 'lots'); box(pg).locator('[data-act="hold"]').click(); pg.wait_for_timeout(150)
    save(pg); check('종목 이름이 없으면 알려 줌', '종목 이름' in toast(pg)); put(pg, k_new='가나전자', k_qty='30', k_price='71200', k_now='78000'); save(pg)
    check('종목 합계가 계좌 금액보다 크면 맞출지 물어봄', '맞출까요' in box(pg).inner_text()); box(pg).locator('[data-x="y"]').click(); pg.wait_for_timeout(250); s = st(pg, '증권')
    check('가진 종목 등록: 수량, 평균 가격, 지금 가격', s['bal'] == 2340000 and s['h'] == [[30, 2136000, 78000, 2340000]] and s['basis'] == 2136000 and s['gain'] == 204000, s)
    pg.evaluate("()=>holdForm(S.accounts.find(x=>x.name==='증권').id)"); put(pg, k_new='다라바이오', k_qty='10', k_price='120000', k_now='100000'); save(pg); box(pg).locator('[data-x="y"]').click(); pg.wait_for_timeout(250); s = st(pg, '증권'); m = month(pg)
    check('종목을 하나씩 등록하고 맞춰도 이익으로 잡히지 않음', s['bal'] == 3340000 and s['basis'] == 3336000 and m['val'] == 0 and m['open'] == 3340000 and m['net'] == 0, (s, m))
    pg.evaluate("()=>holdForm(S.accounts.find(x=>x.name==='증권').id)"); put(pg, k_new='가나전자', k_qty='1', k_price='1'); save(pg); check('같은 이름을 두 번 등록할 수 없음', '이미 있는 종목' in toast(pg)); pg.evaluate('()=>closeSheets()')
    # ------------------------------------------------ 매수, 매도
    pg.evaluate("()=>{const a=S.accounts;Store.addTx({kind:'transfer',accountId:a[0].id,toAccountId:a[1].id,amount:1000000});home('assets');go('acct',{id:a[1].id})}"); act(pg, 'buy'); put(pg, k_qty='10', k_price='80000', k_fee='500'); t = box(pg).locator('#k_sum').inner_text(); check('매수 합계와 남는 예수금을 미리 보여 줌', '800,500원' in t and '199,500원' in t, t); save(pg); s = st(pg, '증권')
    check('매수: 평균 가격에 수수료까지 섞음', s['h'][0] == [40, 2936500, 80000, 3200000] and s['bal'] == 3200000 + 1000000 + 199500, s)
    check('매수는 지출이 아님', month(pg)['out'] == 0, month(pg)); check('화면에 예수금', '199,500원' in facts(pg).get('예수금¹', ''), facts(pg))
    act(pg, 'lotSell'); put(pg, k_qty='41', k_price='85000'); save(pg); check('가진 것보다 많이 팔 수 없음', '40주만' in toast(pg), toast(pg))
    box(pg).locator('[data-x="half"]').click(); put(pg, k_fee='3400'); t = box(pg).locator('#k_sum').inner_text(); save(pg); s = st(pg, '증권'); g = 20 * 85000 - 3400 - 2936500 / 2
    check('매도 이익을 저절로 계산 (수수료 빼고)', s['sold'] == g and f'{int(g):,}원' in t and s['h'][0][:2] == [20, 1468250], (s, t)); m = month(pg); check('매도 이익은 투자수익으로만', m['in'] == 0 and m['inv'] == g, m)
    pg.evaluate("()=>home('stats')"); check('통계에 투자수익', f'{int(g):,}원' in text(pg), text(pg)[:200])
    # 지난 매수를 고치면 매도 이익도 따라 바뀐다
    pg.evaluate("()=>openTx(S.txs.find(t=>t.kind==='buy').id)"); check('매수 기록을 누르면 매수 창', box(pg).locator('h2,h1').first.inner_text() == '매수'); put(pg, k_price='90000'); save(pg); s = st(pg, '증권'); check('지난 매수 가격을 고치면 판 이익도 다시 계산', s['sold'] == 1700000 - 3400 - 3036500 / 2, s)
    pg.evaluate("()=>openTx(S.txs.find(t=>t.kind==='hold').id)"); box(pg).locator('[data-x="del"]').click(); pg.wait_for_timeout(100); check('판 적이 있는 등록 기록은 지울 수 없음', '매도 기록을 먼저' in toast(pg) and pg.evaluate("()=>S.txs.filter(t=>t.kind==='hold').length") == 2, toast(pg)); pg.evaluate('()=>closeSheets()')
    pg.evaluate("()=>openTx(S.txs.find(t=>t.kind==='sell').id)"); t = box(pg).locator('#k_sum').inner_text(); check('매도 고치기 창의 이익이 기록과 같음', f'{int(s["sold"]):,}원' in t, (t, s['sold'])); pg.evaluate('()=>closeSheets()')
    # ------------------------------------------------ 시세, 배당, 분할, 예수금
    pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts[1].id})}"); act(pg, 'price'); put(pg, k_p0='88000'); save(pg); s2 = st(pg, '증권'); check('시세 갱신: 적은 종목만 바뀌고 예수금은 그대로', s2['h'][0][3] == 1760000 and s2['h'][1][3] == 1000000 and round(s2['bal'] - s['bal']) == 20 * (88000 - 85000), (s, s2))
    act(pg, 'dividend'); put(pg, k_amt='12000'); save(pg); s3 = st(pg, '증권'); m = month(pg); check('배당: 수입으로 적고 예수금에 더함', s3['bal'] == s2['bal'] + 12000 and m['in'] == 12000 and '+12,000원' in facts(pg).get('올해 배당', ''), (m, facts(pg)))
    act(pg, 'stock'); f = facts(pg); check('종목 화면: 수량, 평균, 배당', f.get('수량') == '20주' and '75,912.5원' == f.get('평균 가격') and '+12,000원' in f.get('지금까지 받은 배당', ''), f)
    act(pg, 'split'); put(pg, k_r='5'); save(pg); f = facts(pg); check('주식 분할: 수량만 늘고 금액은 그대로', f['수량'] == '100주' and f['지금 가격'] == '17,600원' and st(pg, '증권')['bal'] == s3['bal'], f)
    act(pg, 'stockEdit'); put(pg, k_new='가나전자우'); save(pg); check('종목 이름 바꾸기', pg.inner_text('h1') == '가나전자우')
    pg.go_back(); pg.wait_for_timeout(200); check('뒤로 가면 계좌 화면', pg.inner_text('h1') == '증권'); act(pg, 'cashFix'); put(pg, k_amt='50000'); save(pg); check('예수금 맞추기: 종목은 그대로', '50,000원' == facts(pg).get('예수금¹') and st(pg, '증권')['h'] == [[100, 1518250, 17600, 1760000], [10, 1200000, 100000, 1000000]], (facts(pg), st(pg, '증권')))
    # ------------------------------------------------ 다른 화면에서 보이는 모습
    rows = pg.evaluate("()=>{home('cal');return document.querySelectorAll('#view .tx').length}"); t = text(pg); check('달력의 그날 기록에 매수, 매도, 시세', '매수' in t and '매도' in t and '시세 갱신' in t and 'undefined' not in t and 'NaN' not in t, t[-500:])
    pg.evaluate("()=>{home('list')}"); pg.click('[data-v="find"]'); pg.fill('#find', '가나전자우'); n = pg.locator('#found .tx').count(); check('종목 이름으로 찾기', n >= 5, n)
    for i in range(n): pg.locator('#found .tx').nth(i).click(); pg.wait_for_timeout(80); ok = pg.locator('.sheet').count() == 1; pg.evaluate('()=>closeSheets()'); pg.wait_for_timeout(60); ok or check('기록을 누르면 창이 열림', False, i)
    pg.evaluate("()=>exportForm()")
    with pg.expect_download() as dl: box(pg).locator('[data-x="go"]').click()
    z = zipfile.ZipFile(dl.value.path()); x = z.read('xl/workbook.xml').decode() + ''.join(z.read(f).decode() for f in z.namelist() if f.startswith('xl/')); check('엑셀에 보유종목 시트', '보유종목' in x and '가나전자우' in x and '매수' in x and 'undefined' not in x and 'NaN' not in x)
    pg.evaluate("()=>{closeSheets();S.settings.hideAmounts=true;home('assets')}"); leak = []
    for js in ["home('assets')", "go('acct',{id:S.accounts[1].id})", "go('stock',{id:S.accounts[1].id,sid:S.accounts[1].stocks[0].id})", "go('group',{g:'주식·펀드'})", "home('cal')"]:
        pg.evaluate(f"()=>{{{js}}}"); t = text(pg); [leak.append((js, k)) for k in ('1,760,000', '17,600', '100주', '15,182', '50,000원', '12,000') if k in t]
    check('금액 가리기를 켜면 새 화면에도 금액과 수량이 안 보임', not leak, leak); pg.evaluate("()=>{S.settings.hideAmounts=false}")
    red = pg.evaluate("()=>{S.settings.hideAmounts=true;const o=[];for(const f of [()=>go('acct',{id:S.accounts[1].id}),()=>go('stock',{id:S.accounts[1].id,sid:S.accounts[1].stocks[1].id}),()=>go('group',{g:'주식·펀드'})]){home('assets');f();document.querySelectorAll('#view .facts .red').forEach(e=>{if(e.textContent.includes('•'))o.push(e.textContent)});document.querySelectorAll('#view .facts dd,#view .hero').forEach(e=>{if(/[+-]\\s*•/.test(e.textContent)&&!/대출/.test(e.parentElement.textContent))o.push(e.textContent)});document.querySelectorAll('#view .tx').forEach(e=>{if(/매도 (이익|손실)/.test(e.textContent))o.push(e.textContent)})}S.settings.hideAmounts=false;return o}"); check('금액을 가리면 이익인지 손실인지도 숨김', not red, red)
    line = pg.evaluate("()=>{const o=[];for(const g of ['통장·현금','주식·펀드']){home('assets');go('group',{g});document.querySelectorAll('#view .facts').forEach(e=>{if(!e.children.length)o.push(g)})}return o}"); check('내용 없는 선이 남지 않음', not line, line)
    # 종류 바꾸기, 지우기
    pg.evaluate("()=>accountForm(S.accounts[1].id)"); box(pg).locator('[data-t="cash"], #a_type').first.evaluate("e=>e.tagName==='SELECT'?(e.value='cash',e.dispatchEvent(new Event('change',{bubbles:true}))):e.click()"); save(pg); check('종목이 있는 계좌는 통장으로 바꿀 수 없음', pg.evaluate("()=>S.accounts[1].type") == 'invest', toast(pg)); pg.evaluate('()=>closeSheets()')
    pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts[1].id});go('stock',{id:S.accounts[1].id,sid:S.accounts[1].stocks[1].id})}"); act(pg, 'stockEdit'); box(pg).locator('[data-x="del"]').click(); pg.wait_for_timeout(150); box(pg).locator('[data-x="yes"]').click(); pg.wait_for_timeout(300); check('종목 지우기', pg.evaluate("()=>S.accounts[1].stocks.length") == 1 and pg.inner_text('h1') == '증권' and pg.evaluate("()=>S.txs.every(t=>!t.sid||S.accounts[1].stocks.some(x=>x.id===t.sid))"), pg.inner_text('h1'))
    # 새로고침, 백업
    pg.evaluate('()=>Store.flush()'); pg.wait_for_timeout(300); s = st(pg, '증권'); j = pg.evaluate('()=>Store.exportJSON()'); pg.reload(); pg.wait_for_selector('#view > *'); check('다시 열어도 그대로', st(pg, '증권') == s, (s, st(pg, '증권'))); pg.evaluate("j=>{Store.reset();Store.importJSON(j);S=Store.get();boot()}", j); pg.wait_for_timeout(300); check('백업에서 되살려도 그대로', st(pg, '증권') == s); c.close()

    # ------------------------------------------------ 이미 쓰던 계좌를 종목으로 바꾸기, 외화
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{const k=Store.addAccount({name:'통장',opening:5000000,openingDate:'2027-01-01'}),a=Store.addAccount({name:'증권',type:'invest',opening:8000000,openingBasis:7500000,openingDate:'2027-01-01'}),u=Store.addAccount({name:'해외',type:'invest',currency:'USD',opening:0,openingDate:'2027-01-01'});Store.setRate('USD',1400);Store.addTx({kind:'sell',accountId:a.id,amount:100000});home('assets');go('acct',{id:a.id})}")
    act(pg, 'lots'); box(pg).locator('[data-act="hold"]').click(); pg.wait_for_timeout(150); put(pg, k_new='가', k_qty='50', k_price='100000', k_now='120000'); save(pg); s = st(pg, '증권'); check('쓰던 계좌: 금액은 그대로, 나머지는 예수금', s['bal'] == 8000000 and facts(pg).get('예수금¹') == '2,000,000원' and pg.locator('.sheet').count() == 0 and s['gain'] == 1000000 + 100000, (s, facts(pg)))
    pg.evaluate("()=>buyForm(S.accounts.find(x=>x.name==='해외').id)"); put(pg, k_new='AAA', k_qty='1.2345', k_price='187.35', k_fee='1.25'); t = box(pg).locator('#k_sum').inner_text(); save(pg); s = st(pg, '해외'); paid = round(1.2345 * 187.35 + 1e-9, 2) + 1.25; check('외화, 소수점 수량', abs(s['h'][0][1] - paid) < .006 and abs(s['bal'] + 1.25) < .006, (s, paid, t))
    pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts.find(x=>x.name==='해외').id})}"); check('예수금이 모자라면 알려 줌', '예수금이 모자라요' in text(pg)); act(pg, 'cashFix'); put(pg, k_amt='0'); save(pg); check('외화가 줄면 -$로', '-$1.25' in text(pg) and '$-' not in text(pg), text(pg)[:200]); check('예수금 0으로 맞추기', '예수금이 모자라요' not in text(pg) and abs(st(pg, '해외')['bal'] - s['h'][0][3]) < .006, st(pg, '해외')); c.close()

    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{const a=Store.addAccount({name:'증권',type:'invest',opening:1000000,openingDate:'2027-01-01'}),k=Store.addStock(a.id,'가');Store.addTx({kind:'buy',accountId:a.id,sid:k,qty:1,price:1000,amount:1000,date:'2027-02-01'});home('assets')}"); n1 = pg.locator('[data-act="valuate"]').count(); pg.evaluate("()=>{const a=S.accounts[0];Store.addTx({kind:'sell',accountId:a.id,sid:a.stocks[0].id,qty:1,price:1200,amount:0});home('assets')}"); check('현금만 남은 주식 계좌에는 갱신 단추가 없음', n1 == 1 and pg.locator('[data-act="valuate"]').count() == 0, n1); c.close()

    # 지난 날짜로 사고팔기, 같은 날 순서, 특수 문자
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{Store.addAccount({name:'증권',type:'invest',opening:10000000,openingDate:'2027-01-01'});home('assets');buyForm(S.accounts[0].id)}"); put(pg, k_new='<b>굵게</b>&\"\'', k_qty='10', k_price='1000', k_date='2027-02-10'); save(pg)
    pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts[0].id})}"); check('이름의 특수 문자를 글자 그대로', pg.locator('#view b:text-is("굵게")').count() == 0 and '<b>굵게</b>&"\'' in text(pg), text(pg)[:300]); act(pg, 'stock'); check('종목 화면 제목도', pg.inner_text('h1') == '<b>굵게</b>&"\'')
    act(pg, 'lotSell'); put(pg, k_qty='5', k_price='1200', k_date='2027-02-05'); save(pg); check('사기 전 날짜로는 팔 수 없음', '2월 5일에는' in toast(pg), toast(pg)); put(pg, k_date='2027-02-10'); save(pg); check('같은 날 사고팔기', st(pg, '증권')['h'][0][0] == 5 and st(pg, '증권')['sold'] == 1000, st(pg, '증권'))
    act(pg, 'buy'); put(pg, k_qty='abc', k_price='1000'); save(pg); check('숫자가 아니면 저장하지 않음', '수량' in toast(pg)); pg.evaluate('()=>closeSheets()'); c.close()

    # ================================================ 부동산
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{Store.addAccount({name:'통장',opening:5000000,openingDate:'2027-01-01'});Store.addAccount({name:'주택 대출',type:'debt',opening:-120000000,openingDate:'2027-01-01'});Store.addAccount({name:'우리 집',type:'estate',opening:350000000,openingBasis:300000000,openingDate:'2027-01-01'});home('assets')}")
    tot = lambda: pg.evaluate('()=>Store.totalKRW?Store.totalKRW().total:Store.totalKRWAt(U.today()).total'); t0 = pg.evaluate("()=>Store.totalKRWAt(U.today()).total")
    pg.evaluate("()=>go('acct',{id:S.accounts[2].id})"); act(pg, 'est'); box(pg).locator('[data-l]').first.click(); put(pg, h_end='2027-05-01'); save(pg); check('대출을 뺀 내 몫', hero(pg) == '230,000,000원' and '52일 남음' in facts(pg).get('계약 끝나는 날', ''), (hero(pg), facts(pg))); check('총자산은 바뀌지 않음', pg.evaluate("()=>Store.totalKRWAt(U.today()).total") == t0)
    act(pg, 'assetTx', 0); v = box(pg).locator('#f_acct').input_value() == pg.evaluate('()=>S.accounts[2].id'); put(pg, f_amt='180000', f_memo='재산세'); save(pg); check('이 집에 쓴 돈 적기: 관련 자산이 골라져 있음', v and '180,000원' in text(pg), v); act(pg, 'assetTx', 1); put(pg, f_amt='500000', f_memo='월세'); save(pg); f = facts(pg); check('올해 오간 돈 합계', '+320,000원' in f.get('합계', ''), f)
    m = month(pg); check('집에 쓴 돈도 보통 지출과 수입', m['out'] == 180000 and m['in'] == 500000, m)
    pg.evaluate("()=>openTx(S.txs.find(t=>t.memo==='재산세').id)"); box(pg).locator('#f_acct').select_option(pg.evaluate("()=>S.txs.find(t=>t.memo==='재산세').accountId")); put(pg, f_asset=''); save(pg); check('관련 자산을 지우면 집 화면에서 빠짐', '+500,000원' in facts(pg).get('합계', ''), facts(pg))
    pg.evaluate("()=>ruleForm()"); put(pg, q_name='대출 이자', q_amt='400000'); n = box(pg).locator('#q_asset').count(); put(pg, q_asset=pg.evaluate("()=>S.accounts[2].id")) if n else None; save(pg); pg.wait_for_timeout(200); r = pg.evaluate("()=>({r:S.recurring.map(r=>r.asset===S.accounts[2].id),n:Store.planned?1:0})"); check('고정 지출에 관련 자산', n == 1 and r['r'] == [True], r)
    pg.evaluate("()=>Store.flush()"); pg.wait_for_timeout(200); pg.clock.set_fixed_time('2027-04-10T12:00:00+09:00'); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(500); r = pg.evaluate("()=>S.txs.filter(t=>t.memo==='대출 이자'||t.ruleId).map(t=>[t.date,t.asset===S.accounts[2].id])"); check('고정 지출이 저절로 적힐 때 관련 자산도 함께', len(r) >= 1 and all(x[1] for x in r), r); pg.clock.set_fixed_time('2027-03-10T12:00:00+09:00')
    pg.evaluate("()=>home('assets')"); check('계약이 끝나기 90일 전부터 알려 줌', '계약이 52일 뒤에 끝나요' in text(pg), text(pg)[:300])
    pg.locator('[data-act="group"][data-v="부동산"]').click(); pg.wait_for_timeout(150); check('종류별 화면: 부동산', hero(pg) == '230,000,000원' and '다가오는 날' in text(pg), text(pg)[:300])
    pg.evaluate("()=>{home('cal');App.sel='2027-05-01'}"); c.close()

    # ================================================ 채권
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{Store.addAccount({name:'통장',opening:1000000,openingDate:'2027-01-01'});Store.addAccount({name:'국채',type:'bond',opening:9800000,openingBasis:9800000,openingDate:'2027-01-01'});home('assets');go('acct',{id:S.accounts[1].id})}")
    act(pg, 'bond'); put(pg, n_face='10000000', n_rate='3.5', n_every='6', n_end='2027-09-10'); t = box(pg).locator('#n_sum').inner_text(); check('다음 이자를 미리 보여 줌 (세금 뺌)', '148,050원' in t and '3월 10일' in t, t); save(pg); check('이자 받는 날이 되면 알림', pg.locator('[data-act="bondDue"]').count() >= 1, text(pg)[:200])
    act(pg, 'bondDue'); save(pg); m = month(pg); b1 = st(pg, '통장'); check('이자 기록: 통장으로 들어오고 수입으로', b1['bal'] == 1148050 and m['in'] == 148050 and pg.locator('[data-act="bondDue"]').count() == 0, (b1, m)); check('다음 이자 날짜로 넘어감', '9월 10일' in facts(pg).get('다음 이자 받는 날', ''), facts(pg))
    pg.evaluate("()=>{home('assets');go('group',{g:'채권'})}"); check('종류별 화면: 채권', '국채 이자' in text(pg) or '국채 만기' in text(pg), text(pg)[:300]); pg.evaluate('()=>Store.flush()'); pg.wait_for_timeout(200)
    pg.clock.set_fixed_time('2027-09-11T12:00:00+09:00'); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(300); check('만기 알림이 달력 위에', '국채 만기가 됐어요' in text(pg), text(pg)[:300]); act(pg, 'bondDue'); save(pg); s = st(pg, '국채'); b2 = st(pg, '통장'); y = pg.evaluate("()=>{const f=Store.flow('2027-01-01','2027-12-31'),w=Store.breakdown('2027-01-01','2027-12-31'),z=Store.sales('2027-01-01','2027-12-31');return [f.income,f.expense,z.win-z.lose,w.valuation]}")
    check('만기: 원금과 이자가 통장으로, 산 금액과의 차이는 투자수익', s['bal'] == 0 and s['archived'] and b2['bal'] == 1000000 + 148050 * 2 + 10000000 and y == [296100, 0, 200000, 200000], (s, b2, y)); c.close()
    # 자동 기록: 여러 번 밀려도 날짜대로
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{const k=Store.addAccount({name:'통장',opening:1000000,openingDate:'2027-01-01'});Store.addAccount({name:'회사채',type:'bond',opening:10000000,openingDate:'2027-01-01',bond:{face:10000000,rate:6,every:1,end:'2027-08-31',tax:15.4,to:k.id,auto:true,paid:'2027-03-09'}});Store.save(true)}"); pg.evaluate('()=>Store.flush()'); pg.clock.set_fixed_time('2027-06-01T12:00:00+09:00'); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(400)
    d = pg.evaluate("()=>S.txs.map(t=>[t.date,t.amount,t.kind])"); check('자동 기록: 밀린 이자를 날짜대로 (31일이 없는 달은 말일)', [x[0] for x in d] == ['2027-03-31', '2027-04-30', '2027-05-31'] and all(x[1] == 42300 for x in d), d); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(300); check('다시 열어도 두 번 적지 않음', pg.evaluate('()=>S.txs.length') == 3)
    pg.evaluate('()=>Store.flush()'); pg.clock.set_fixed_time('2027-10-01T12:00:00+09:00'); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(400); s = st(pg, '회사채'); check('자동 만기', s['archived'] and s['bal'] == 0 and st(pg, '통장')['bal'] == 11000000 + 42300 * 6, (s, st(pg, '통장'))); c.close()

    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{const k=Store.addAccount({name:'통장',opening:1000000,openingDate:'2027-01-01'}),b=Store.addAccount({name:'회사채',type:'bond',opening:5000000,openingDate:'2027-01-01',bond:{face:5000000,rate:6,every:1,end:'2027-08-31',tax:15.4,to:k.id,auto:true,paid:'2027-03-09'}});Store.addTx({kind:'transfer',accountId:b.id,toAccountId:k.id,amount:5000000});Store.save(true)}"); pg.evaluate('()=>Store.flush()'); pg.clock.set_fixed_time('2027-06-01T12:00:00+09:00'); pg.reload(); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(400); check('다 판 채권은 이자를 적거나 알리지 않음', pg.evaluate('()=>S.txs.length') == 1 and pg.locator('[data-act="bondDue"]').count() == 0); c.close()

    # ================================================ 장부를 옮겨도 종목이 그대로
    c, pg = ctx('2027-03-10T12:00:00+09:00'); pg.evaluate("()=>{loadSample()}"); pg.wait_for_timeout(900); s = st(pg, '국내 주식')
    go2 = "async i=>{await Store.flush();await Store.openBook(Store.bookList()[i].id);S=Store.get();boot()}"
    pg.evaluate("async()=>{await Store.createBook({name:'사업',first:'개인',categories:kindCats('biz')});S=Store.get()}"); pg.evaluate(go2, 0); a0 = pg.evaluate("()=>Store.totalKRWAt(U.today()).total")
    for back in (0, 1):
        pg.evaluate("async i=>{for(const n of ['국내 주식','국채 3년','전세 보증금'])Store.moveAccount(S.accounts.find(a=>a.name===n).id,Store.bookList()[i].id);await Store.flush()}", 1 - back); left = pg.evaluate("()=>S.accounts.some(a=>a.stocks&&a.stocks.length)||S.txs.some(t=>['buy','price','hold','split'].includes(t.kind))"); pg.evaluate(go2, 1 - back); s2 = st(pg, '국내 주식'); bond = pg.evaluate("()=>{const a=S.accounts.find(x=>x.name==='국채 3년');return [!!a.bond,a.bond&&a.bond.to]}")
        check(f'주식 계좌를 다른 장부로 {"되돌려도" if back else "옮겨도"} 종목과 손익이 그대로', s2 == s and not left and bond[0], (s, s2, left, bond))
        pg.evaluate("()=>{home('assets');go('acct',{id:S.accounts.find(a=>a.name==='국내 주식').id})}"); check('옮긴 뒤 화면이 열림', '가나전자' in text(pg)); pg.evaluate("()=>bondForm(S.accounts.find(a=>a.name==='국채 3년').id)"); pg.evaluate('()=>closeSheets()')
    check('옮겼다 되돌린 뒤 총자산이 같음', abs(pg.evaluate("()=>Store.totalKRWAt(U.today()).total") - a0) < 1, a0)
    c.close()

    # ================================================ 글자 크기와 좁은 화면
    c, pg = ctx('2026-12-26T12:00:00+09:00', w=360, h=740); pg.evaluate("()=>{loadSample()}"); pg.wait_for_timeout(900); wide = []; odd = []; I = "S.accounts.find(a=>a.name==='국내 주식')"; E = "S.accounts.find(a=>a.type==='estate')"; B = "S.accounts.find(a=>a.type==='bond')"
    pg.evaluate(f"()=>{{const e={E},d=S.accounts.find(a=>a.type==='debt');Store.updateAccount(e.id,{{est:{{kind:'own',end:'2028-12-31',loans:[d.id]}}}});Store.addTx({{kind:'expense',amount:123456789,accountId:S.accounts[0].id,categoryId:'c_home',asset:e.id,memo:'아주 긴 메모를 적었을 때에도 화면 밖으로 나가지 않아야 해요'}});const a={I};Store.addStock(a.id,'아주아주긴이름의종목이름을적었을때도넘치지않아야하는상장지수펀드');Store.addTx({{kind:'buy',accountId:a.id,sid:a.stocks[a.stocks.length-1].id,qty:1234.567891,price:1234567.89,fee:12345,amount:1}})}}")
    pages = {'종목 계좌': f"go('acct',{{id:{I}.id}})", '종목': f"go('stock',{{id:{I}.id,sid:{I}.stocks[0].id}})", '긴 종목': f"go('stock',{{id:{I}.id,sid:{I}.stocks[3].id}})", '부동산': f"go('acct',{{id:{E}.id}})", '채권': f"go('acct',{{id:{B}.id}})", '모음 주식': "go('group',{g:'주식·펀드'})", '모음 부동산': "go('group',{g:'부동산'})", '모음 채권': "go('group',{g:'채권'})", '모음 통장': "go('group',{g:kindOf(S.accounts[0]).group})", '모음 빚': "go('group',{g:'갚을 돈'})", '달력': "home('cal')", '내역': "home('list')", '자산': "home('assets')",
             '매수': f"buyForm({I}.id,{I}.stocks[3].id)", '매도': f"lotSellForm({I}.id,{I}.stocks[3].id)", '시세': f"priceForm({I}.id)", '배당': f"dividendForm({I}.id)", '예수금': f"cashForm({I}.id)", '분할': f"splitForm({I}.id,{I}.stocks[3].id)", '등록': f"holdForm({I}.id)", '종목 고치기': f"stockEditForm({I}.id,{I}.stocks[3].id)", '시작': f"startLots({I}.id)", '계약': f"estForm({E}.id)", '이자': f"bondForm({B}.id)", '기록': f"txForm({{asset:{E}.id,kind:'expense'}})"}
    for fs in ('m', 'l', 'xl'):
        for n, js in pages.items():
            pg.evaluate("a=>{closeSheets();S.settings.fs=a[0];home('assets');eval(a[1])}", [fs, js]); o = pg.evaluate("()=>{const W=innerWidth,r=[];document.querySelectorAll('#view *,#tabbar *,.sheet *').forEach(e=>{if(e.closest('.freq,svg,.sr')||!e.offsetParent)return;const b=e.getBoundingClientRect();if(b.width&&(b.right>W+1||b.left<-1))r.push((e.className||e.tagName)+':'+e.textContent.slice(0,20))});const t=document.body.innerText;return [document.documentElement.scrollWidth>W,r.slice(0,2),/undefined|NaN|\\[object|null/.test(t)]}")
            if o[0] or o[1]: wide.append((fs, n, o[1]))
            if o[2]: odd.append((fs, n))
    check(f'글자 크기 3가지 × 화면 {len(pages)}개에서 옆으로 넘치지 않음 (너비 360)', not wide, wide[:5]); check('이상한 글자(undefined, NaN)가 없음', not odd, odd)
    tap = pg.evaluate("P=>{S.settings.fs='m';const o=new Set();for(const [n,js] of Object.entries(P)){closeSheets();home('assets');eval(js);document.querySelectorAll('#view button,.sheet button').forEach(e=>{const b=e.getBoundingClientRect();if(b.width&&(b.height<34||b.width<40))o.add(n+':'+(e.className||e.dataset.act)+Math.round(b.width)+'x'+Math.round(b.height))})}return [...o]}", pages); check('누르는 곳이 너무 작지 않음', not tap, tap[:6]); c.close()
    check('화면 오류 없음', not errs, errs[:3]); b.close()
bad = [n for n, ok in R if not ok]; print(f'\n{len(R)-len(bad)}/{len(R)} 통과'); sys.exit(1 if bad else 0)
