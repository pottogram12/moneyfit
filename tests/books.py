"""장부 나누기 테스트. 실제 화면과 IndexedDB에서 확인한다.
사용법: python3 tests/books.py [앱 폴더] [무작위 사용자 수]"""
import sys, os, json, threading, http.server, random
from playwright.sync_api import sync_playwright; from through import through
D = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.'); USERS = int(sys.argv[2]) if len(sys.argv) > 2 else 20
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=D, **k)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://localhost:{srv.server_port}/index.html'
R = []
def check(n, ok, info=''): R.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n, '' if ok else info, flush=True)
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'; b = through(p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)); errs = []
    def ctx(when='2027-03-10T12:00:00+09:00', w=390):
        c = b.new_context(viewport={'width': w, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True, accept_downloads=True); c.on('weberror', lambda e: errs.append(str(e.error))); pg = c.new_page(); pg.set_default_timeout(8000)
        if when: pg.clock.set_fixed_time(when)
        go(pg); return c, pg
    def go(pg): pg.goto(URL); pg.wait_for_selector('#view > *'); pg.wait_for_timeout(250)
    ev = lambda pg, js, *a: pg.evaluate(js, *a)
    sheet = lambda pg, sel: pg.locator('.sheet').last.locator(sel).first.click()
    wait = lambda pg, ms=350: pg.wait_for_timeout(ms)
    keys = lambda pg: ev(pg, "()=>new Promise(r=>{const q=indexedDB.open('moneyfit',1);q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').getAllKeys();g.onsuccess=()=>{q.result.close();r(g.result.sort())}}})")
    BASE = "()=>{const a=Store.addAccount({name:'급여 통장',opening:5000000,openingDate:'2027-01-01'}),z=Store.addAccount({name:'가게 통장',opening:2000000,openingDate:'2027-01-01'});Store.addTx({kind:'income',accountId:a.id,amount:3000000,date:'2027-03-02',categoryId:'i_salary'});Store.addTx({accountId:a.id,amount:40000,date:'2027-03-03',categoryId:'c_food',memo:'점심'});Store.addTx({accountId:z.id,amount:700000,date:'2027-03-04',categoryId:'c_pet',memo:'재료'});Store.addTx({kind:'transfer',accountId:a.id,toAccountId:z.id,amount:500000,date:'2027-03-05',memo:'운영비'});home('cal')}"

    # ------------------------------------------------ 만들기, 바꾸기
    c, pg = ctx(); ev(pg, BASE); wait(pg); check('나누기 전에는 장부 표시가 없음', not pg.locator('[data-act="books"]').count() and 'books' not in keys(pg))
    pg.click('[data-v="menu"]'); pg.click('[data-act="books"]'); t = pg.locator('.sheet').inner_text(); sheet(pg, '[data-x="save"]'); wait(pg, 700)
    r = ev(pg, "()=>[Store.bookList().map(b=>b.name),bookName(),S.accounts.length,S.txs.length,S.categories.map(c=>c.name).includes('매출'),!!Store.category('i_interest'),S.settings.wood]"); check('사업 장부 만들기', '장부 나누기' in t and r == [['개인', '사업'], '사업', 0, 0, True, True, 'walnut'], r)
    check('화면에 장부 이름과 바꾸기 단추', '사업' in pg.inner_text('h1') and pg.locator('[data-act="books"]').count() == 1 and pg.locator('.days').count() == 1)
    go(pg); check('껐다 켜도 보던 장부', '사업' in pg.inner_text('h1')); pg.click('[data-act="books"]'); wait(pg); t = pg.locator('.sheet').inner_text(); check('장부마다 총자산이 보임', '9,260,000원' in t and '모두 합친 총자산' in t, t)
    pg.locator('.sheet [data-act="openBook"]', has_text='개인').click(); wait(pg, 700); check('장부 바꾸기', '개인' in pg.inner_text('h1') and '740,000원' in pg.inner_text('.sum') and ev(pg, "()=>S.txs.length") == 4, pg.inner_text('.sum'))

    # ------------------------------------------------ 계좌 옮기기
    ev(pg, "()=>{Store.saveRule({name:'임대료',kind:'expense',amount:300000,accountId:S.accounts[1].id,categoryId:'c_home',freq:'month',day:20,start:'2027-03-11'});Store.saveRule({name:'운영비 이체',kind:'transfer',amount:500000,accountId:S.accounts[0].id,toAccountId:S.accounts[1].id,freq:'month',day:5,start:'2027-03-11'})}")
    before = ev(pg, "()=>[Store.totalKRWAt('2027-03-10').total,Store.totalKRWAt('2027-03-04').total]"); ev(pg, "()=>{home('assets');go('acct',{id:S.accounts[1].id})}"); pg.click('[data-act="acctEdit"]'); sheet(pg, '[data-x="mv"]'); wait(pg); t = pg.locator('.sheet').last.inner_text(); sheet(pg, '[data-x="yes"]'); wait(pg, 700)
    r = ev(pg, "()=>{const d=Object.values(Store.others())[0];return [S.accounts.map(a=>a.name),S.txs.map(t=>[t.kind,t.amount]),Store.balances()[S.accounts[0].id].bal,d.accounts.map(a=>a.name),d.txs.map(t=>[t.kind,t.amount]).sort(),d.recurring.map(r=>r.name),S.recurring.length,d.categories.some(c=>c.id==='c_pet'),inBook(d,()=>Store.balances()[S.accounts[0].id].bal)]}")
    check('계좌를 기록과 함께 옮기고 이체는 장부 이동으로', '1건' in t and r == [['급여 통장'], [['income', 3000000], ['expense', 40000], ['move', -500000]], 7460000, ['가게 통장'], [['expense', 700000], ['move', 500000]], ['임대료'], 0, True, 1800000], (t, r))
    after = ev(pg, "()=>{const d=Object.values(Store.others())[0],f=x=>Store.totalKRWAt(x).total;return ['2027-03-10','2027-03-04'].map(x=>f(x)+inBook(d,()=>f(x)))}"); check('옮긴 뒤에도 합친 총자산은 어느 날이든 같음', before == after, (before, after))
    f = ev(pg, "()=>{const f=Store.flow('2027-03-01','2027-03-31'),w=Store.breakdown('2027-03-01','2027-03-10');return [f.income,f.expense,w.move]}"); check('장부 이동은 수입·지출이 아님', f == [3000000, 40000, -500000], f); ev(pg, "()=>home('stats')"); check('통계에 다른 장부와 오간 돈', '다른 장부와 오간 돈' in pg.inner_text('#view') and '합계에서 뺀' not in pg.inner_text('#view'))

    # ------------------------------------------------ 장부 사이 이체
    ev(pg, "()=>home('cal')"); pg.click('[data-act="add"]'); pg.fill('#f_amt', '200000'); sheet(pg, '[data-k="transfer"]'); pg.select_option('#f_to', label='가게 통장'); pg.fill('#f_memo', '사입비'); sheet(pg, '[data-x="save"]'); wait(pg, 700)
    st = lambda: ev(pg, "()=>{const o=Object.entries(Store.others())[0],mine=Store.balances()[S.accounts[0].id].bal;return [mine,inBook(o[1],()=>Store.balances()[S.accounts[0].id].bal),S.txs.filter(t=>t.kind==='move').length,o[1].txs.filter(t=>t.kind==='move').length]}")
    check('다른 장부로 이체하면 양쪽 잔액이 바뀜', st() == [7260000, 2000000, 2, 2], st()); go(pg); check('다시 열어도 그대로', st() == [7260000, 2000000, 2, 2], st())
    pg.locator('.tx', has_text='사입비').click(); wait(pg); pg.fill('#mv_a', '250000'); sheet(pg, '[data-x="save"]'); wait(pg, 700); check('고치면 양쪽이 함께', st() == [7210000, 2050000, 2, 2], st())
    pg.locator('.tx', has_text='사입비').click(); wait(pg); sheet(pg, '[data-x="del"]'); sheet(pg, '[data-x="yes"]'); wait(pg, 700); check('지우면 양쪽이 함께', st() == [7460000, 1800000, 1, 1], st())
    r = ev(pg, "async()=>{const id=Store.book(),o=Object.keys(Store.others())[0];await Store.openBook(o);S=Store.get();const a=S.accounts[0];Store.moveAccount(a.id,id);await Store.flush();await Store.openBook(id);S=Store.get();return [S.accounts.length,S.txs.map(t=>[t.kind,t.amount]).sort(),Object.values(Store.balances()).map(x=>x.bal).sort((x,y)=>x-y),Object.values(Store.others())[0].txs.length,S.recurring.map(r=>r.name)]}")
    check('계좌를 되돌려 놓으면 다시 한 장부 안의 이체', r == [2, [['expense', 40000], ['expense', 700000], ['income', 3000000], ['transfer', 500000]], [1800000, 7460000], 0, ['임대료']], r); c.close()

    # ------------------------------------------------ 합쳐 보기, 함께 쓰는 설정, 밀린 고정 지출
    c, pg = ctx(); ev(pg, BASE); wait(pg); ev(pg, "async()=>{Store.saveRule({name:'월세',kind:'expense',amount:100000,accountId:S.accounts[0].id,categoryId:'c_home',freq:'month',day:15,start:'2027-03-11'});await Store.flush();await Store.createBook({name:'사업',first:'개인',wood:'walnut',categories:kindCats('biz')});S=Store.get();const a=Store.addAccount({name:'사업 통장',opening:1000000,openingDate:'2027-03-01'});Store.addTx({kind:'income',accountId:a.id,amount:900000,date:'2027-03-06',categoryId:S.categories.find(c=>c.name==='매출').id});S.settings.fs='l';Store.save(true);Store.setRate('USD',1400);await Store.flush()}")
    pg.clock.set_fixed_time('2027-03-20T09:00:00+09:00'); go(pg); wait(pg, 700); r = ev(pg, "()=>{const d=Object.values(Store.others())[0];return [bookName(),d.txs.filter(t=>t.rid).map(t=>t.date),d.settings.wood,S.settings.wood,document.documentElement.dataset.fs]}"); check('열지 않은 장부의 고정 지출도 기록됨', r == ['사업', ['2027-03-15'], 'birch', 'walnut', 'l'], r); go(pg); wait(pg, 500); check('두 번 기록되지 않음', ev(pg, "()=>Object.values(Store.others())[0].txs.filter(t=>t.rid).length") == 1)
    ev(pg, "()=>go('all')"); t = pg.inner_text('#view'); check('합쳐 보기', all(x in t for x in ('11,060,000원', '3,900,000원', '840,000원', '+3,060,000원', '개인', '사업')), t); pg.click('[data-act="allMonth"][data-v="-1"]'); t = pg.inner_text('#view'); check('합쳐 보기에서 지난달', '2027년 2월 28일의 총자산' in t or '2월 28일의 총자산' in t, t[:80])
    pg.locator('[data-act="openBook"]', has_text='개인').click(); wait(pg, 700); check('합쳐 보기에서 장부 열기, 글자 크기는 함께', '개인' in pg.inner_text('h1') and ev(pg, "()=>document.documentElement.dataset.fs+S.settings.wood") == 'lbirch')

    # ------------------------------------------------ 백업
    ev(pg, "()=>go('backup')")
    with pg.expect_download() as dl: pg.click('[data-act="backup"]')
    raw = open(dl.value.path(), encoding='utf8').read(); j = json.loads(raw); snap = "async()=>{await Store.flush();await Store.refreshOthers();const o={...Store.others(),[Store.book()]:Store.get()};return JSON.stringify(Store.bookList().map(b=>[b.name,o[b.id].accounts,o[b.id].txs,o[b.id].categories,o[b.id].recurring,o[b.id].settings.wood]))}"
    was = ev(pg, snap); check('백업 하나에 모든 장부', len(j['txs']) == 5 and len(j['books']['data']) == 1 and [x['name'] for x in j['books']['list']] == ['개인', '사업'])
    c2, p2 = ctx('2027-03-20T12:00:00+09:00'); p2.click('[data-act="page"][data-v="backup"]'); p2.set_input_files('#file', files=[{'name': 'b.json', 'mimeType': 'application/json', 'buffer': raw.encode()}]); wait(p2, 900); check('새 휴대폰에서 불러오면 장부까지 그대로', ev(p2, snap) == was); go(p2); check('불러온 뒤 다시 열어도 그대로', ev(p2, snap) == was)
    one = json.dumps({'version': 2, 'accounts': [{'id': 'a1', 'name': '옛 통장', 'type': 'cash', 'currency': 'KRW', 'opening': 70000, 'openingDate': '2026-01-01', 'include': True}], 'txs': [], 'settings': {'fs': 'm'}})
    def load(pg, txt): ev(pg, "()=>{home('cal');go('backup')}"); pg.set_input_files('#file', files=[{'name': 'o.json', 'mimeType': 'application/json', 'buffer': txt.encode()}]); wait(pg, 500)
    load(p2, one); t = p2.locator('.sheet').inner_text(); sheet(p2, '[data-x="new"]'); wait(p2, 800); r = ev(p2, "()=>[Store.bookList().map(b=>b.name),bookName(),S.accounts.map(a=>a.name),Object.values(Store.others()).map(d=>d.txs.length).sort()]"); check('장부 하나짜리 백업을 새 장부로 넣기', '‘개인’ 장부의 기록이' in t and r == [['개인', '사업', '불러온 장부'], '불러온 장부', ['옛 통장'], [1, 5]], (t, r))
    ev(p2, "()=>go('backup')"); p2.click('[data-act="undoRestore"]'); sheet(p2, '[data-x="yes"]'); wait(p2, 800); check('되돌리면 불러오기 전 장부로', ev(p2, snap) == was, ev(p2, snap)[:200]); go(p2); check('되돌린 뒤 다시 열어도 그대로', ev(p2, snap) == was)
    load(p2, one); sheet(p2, '[data-x="yes"]'); wait(p2, 700); r = ev(p2, "()=>[Store.bookList().length,S.accounts.map(a=>a.name),Object.values(Store.others()).map(d=>d.txs.length)]"); check('장부 하나짜리 백업은 지금 장부만 바꿈', r == [2, ['옛 통장'], [1]], r); c2.close()
    bad = json.loads(raw); bad['books']['data'][list(bad['books']['data'])[0]]['txs'].append({'id': 'x', 'date': '<img>', 'amount': 1}); load(pg, json.dumps(bad)); check('장부 하나라도 이상하면 불러오지 않음', not pg.locator('.sheet').count() and ev(pg, snap) == was); evil = json.loads(raw); evil['books']['list'][1]['name'] = '<img src=x onerror=window.PWN=1>'; load(pg, json.dumps(evil)); sheet(pg, '[data-x="yes"]'); wait(pg, 700); pg.click('#tabbar [data-tab="cal"]') if pg.locator('#tabbar').is_visible() else None; pg.click('[data-act="books"]'); wait(pg); ev(pg, "()=>{closeSheets();go('all')}"); wait(pg); check('장부 이름에 든 코드가 실행되지 않음', not ev(pg, "()=>window.PWN")); c.close()

    # ------------------------------------------------ 두 창, 지우기, 처음부터
    c, pg = ctx(); ev(pg, BASE); wait(pg); ev(pg, "async()=>{await Store.createBook({name:'사업',first:'개인',wood:'walnut',categories:kindCats('biz')});S=Store.get();Store.addAccount({name:'사업 통장',opening:1000000,openingDate:'2027-03-01'});await Store.flush()}"); q = c.new_page(); q.clock.set_fixed_time('2027-03-10T12:00:00+09:00'); go(q); ev(q, "async()=>{await Store.openBook(Store.bookList()[0].id);boot()}"); wait(q)
    ev(pg, "async()=>{home('cal');Store.sendTo(Store.bookList()[0].id,Object.values(Store.others())[0].accounts[0].id,{accountId:S.accounts[0].id,amount:30000,date:'2027-03-10',rate:1,memo:''});await Store.flush()}"); wait(q, 700); r = ev(q, "()=>[bookName(),S.txs.filter(t=>t.kind==='move').map(t=>t.amount)]"); check('다른 창에서 보던 장부에도 바로 반영', r == ['개인', [30000]], r)
    ev(q, "()=>{for(let i=0;i<5;i++)Store.addTx({accountId:S.accounts[0].id,amount:100+i,date:'2027-03-09'})}"); ev(pg, "async()=>{for(let i=0;i<5;i++)Store.sendTo(Store.bookList()[0].id,Object.values(Store.others())[0].accounts[0].id,{accountId:S.accounts[0].id,amount:10,date:'2027-03-10',rate:1,memo:''});await Store.flush()}"); wait(q, 900); ev(q, "()=>Store.sync()"); wait(q); go(q); r = ev(q, "()=>[S.txs.filter(t=>t.kind==='move').length,S.txs.filter(t=>t.amount>=100&&t.amount<105).length]"); check('두 창에서 함께 적어도 빠지지 않음', r == [6, 5], r)
    ev(q, "async()=>{await Store.openBook(Store.bookList()[1].id);boot()}"); wait(q); q.click('[data-act="books"]'); wait(q); q.locator('.sheet .bk', has_text='개인').locator('[data-act="bookEdit"]').click(); wait(q); sheet(q, '[data-x="del"]'); t = q.locator('.sheet').last.inner_text(); sheet(q, '[data-x="yes"]'); wait(q, 800); k = keys(q); go(q); r = ev(q, "()=>[Store.bookList().map(b=>b.name),S.accounts.map(a=>a.name),S.txs.length,document.querySelectorAll('[data-act=books]').length]"); check('처음 장부를 지워도 남은 장부가 열림', '계좌 2개' in t and 'db' not in k and r == [['사업'], ['사업 통장'], 6, 0], (t, k, r)); wait(pg, 500); check('다른 창도 따라감', ev(pg, "()=>Store.bookList().length") == 1)
    ev(q, "()=>{Store.addTx({accountId:S.accounts[0].id,amount:500});return Store.flush()}"); go(q); check('장부가 하나 남아도 저장됨', ev(q, "()=>S.txs.length") == 7); q.click('[data-v="menu"]'); q.click('[data-act="books"]'); wait(q); check('다시 나눌 수 있음', '장부 나누기' in q.locator('.sheet').inner_text()); ev(q, "()=>{closeSheets();go('settings')}"); q.click('[data-act="reset"]'); sheet(q, '[data-x="yes"]'); wait(q, 800); check('모두 지우면 장부도 사라짐', keys(q) in (['db', 'info', 'meta'], ['db', 'meta']) and q.locator('.hello').count() == 1, keys(q)); c.close()
    c, pg = ctx(); ev(pg, BASE); wait(pg); ev(pg, "async()=>{await Store.createBook({name:'사업',first:'개인',categories:kindCats('biz')});S=Store.get();Store.addAccount({name:'사업 통장',opening:1000000,openingDate:'2027-03-01'});await Store.flush()}")
    r = ev(pg, "async()=>{const put=IDBObjectStore.prototype.put;let hit=0;IDBObjectStore.prototype.put=function(v,k){if(k==='db'){hit++;throw new DOMException('full','QuotaExceededError')}return put.call(this,v,k)};Store.sendTo('main',Store.others().main.accounts[0].id,{accountId:S.accounts[0].id,amount:77,date:'2027-03-10',rate:1,memo:''});let e='';try{await Store.flush()}catch(x){e=x.name}IDBObjectStore.prototype.put=put;return [e!=='',hit>0]}"); go(pg); r2 = ev(pg, "()=>[S.txs.length,Object.values(Store.others())[0].txs.filter(t=>t.kind==='move').length]"); check('한쪽 저장이 실패하면 양쪽 다 저장되지 않음', r == [True, True] and r2 == [0, 0], (r, r2)); c.close()

    # ------------------------------------------------ 화면이 옆으로 넘치지 않는지
    c, pg = ctx('2026-12-26T12:00:00+09:00', 360); ev(pg, "()=>loadSample()"); wait(pg, 500); ev(pg, "async()=>{await Store.createBook({name:'아주아주 긴 이름의 사업 장부 이름',first:'우리 가족 생활비',wood:'walnut',categories:kindCats('biz')});S=Store.get();const a=Store.addAccount({name:'사업 통장',opening:123456789012,openingDate:'2026-12-01'}),o=Object.values(Store.others())[0].accounts[0];Store.sendTo('main',o.id,{accountId:a.id,amount:1234567890,date:'2026-12-26',rate:1,memo:''});await Store.flush()}"); wide = []
    for fs in ('m', 'l', 'xl'):
        ev(pg, f"()=>{{S.settings.fs='{fs}';home('cal')}}")
        for n in ['tab:cal', 'tab:list', 'tab:budget', 'tab:stats', 'tab:assets', 'menu', 'all', 'form:booksSheet()', 'form:bookForm()', 'form:bookForm(Store.book())', 'form:moveAccountSheet(S.accounts[0].id)', 'form:moveForm(S.txs.find(t=>t.kind==="move"))', 'form:txForm({kind:"transfer"})', 'form:accountForm(S.accounts[0].id)']:
            ev(pg, "n=>{closeSheets();home('cal');if(n.startsWith('tab:'))home(n.slice(4));else if(n.startsWith('form:'))eval(n.slice(5));else go(n)}", n); wait(pg, 120)
            o = ev(pg, "()=>{const W=innerWidth,r=[];document.querySelectorAll('#view *,#tabbar *,.sheet *').forEach(e=>{if(e.closest('.freq,svg')||!e.offsetParent)return;const b=e.getBoundingClientRect();if(b.width&&(b.right>W+1||b.left<-1))r.push(e.className||e.tagName)});return [document.documentElement.scrollWidth>W,r.slice(0,3)]}")
            if o[0] or o[1]: wide.append((fs, n, o[1]))
    check('장부 화면이 옆으로 넘치지 않음', not wide, wide[:6]); c.close()

    # ------------------------------------------------ 반년 치 기록(주식, 달러, 카드, 예금, 고정 지출)이 있는 계좌를 이리저리 옮겨도 합친 숫자가 같은지
    SUM = '''async()=>{await Store.flush();await Store.refreshOthers();const o={...Store.others(),[Store.book()]:Store.get()},D=[0,20,45,70,100,130,160,199].map(n=>U.addDays(U.today(),-n)),r={tot:D.map(()=>0),in:0,out:0,back:0,win:0,lose:0,n:0,acc:{},rules:0};Store.bookList().forEach(b=>inBook(o[b.id],()=>{D.forEach((d,i)=>{r.tot[i]+=Store.totalKRWAt(d).total});const a='2026-01-01',z='2027-12-31',f=Store.flow(a,z),s=Store.sales(a,z),w=Store.balances();r.in+=f.income;r.out+=f.expense;r.back+=f.refund;r.win+=s.win;r.lose+=s.lose;r.rules+=S.recurring.length;S.accounts.forEach(x=>{r.acc[x.name]=[+w[x.id].bal.toFixed(2),+w[x.id].basis.toFixed(2),+w[x.id].sold.toFixed(2)]});r.n+=S.txs.reduce((k,t)=>k+(t.kind==='move'?.5:1),0)}));['in','out','back','win','lose'].forEach(k=>{r[k]=Math.round(r[k])});r.tot=r.tot.map(Math.round);r.acc=Object.entries(r.acc).sort();return r}'''
    for seed in range(4):
        rnd = random.Random(seed); c, pg = ctx('2026-12-26T12:00:00+09:00'); ev(pg, "()=>loadSample()"); wait(pg, 500); a0 = ev(pg, SUM); names = [x[0] for x in a0['acc']]; ev(pg, "async()=>{await Store.createBook({name:'사업',first:'개인',categories:kindCats('biz')});await Store.createBook({name:'모임',categories:kindCats('club')});S=Store.get()}"); ok = True; why = ''
        for k in range(16 + len(names)):
            nm = rnd.choice(names); to = rnd.randrange(3) if k < 16 else 0
            if k >= 16: nm = names[(k - 16) % len(names)]
            ev(pg, "async([n,i])=>{await Store.flush();await Store.refreshOthers();const e=Object.entries({...Store.others(),[Store.book()]:Store.get()}).find(([,d])=>d.accounts.some(a=>a.name===n)),to=Store.bookList()[i].id;if(e[0]===to)return;if(e[0]!==Store.book()){await Store.openBook(e[0]);S=Store.get()}Store.moveAccount(S.accounts.find(a=>a.name===n).id,to);await Store.flush()}", [nm, to])
            a1 = ev(pg, SUM); d = [q for q in a0 if q != 'rules' and a0[q] != a1[q]]
            if d and ok: ok = False; why = (k, nm, to, d, [a0[d[0]], a1[d[0]]])
        last = ev(pg, "async()=>{await Store.openBook(Store.bookList()[0].id);S=Store.get();const o=Object.values(Store.others());return [o.reduce((n,d)=>n+d.txs.length+d.accounts.length,0),S.txs.filter(t=>t.kind==='move').length,new Set(S.txs.map(t=>t.id)).size===S.txs.length]}"); check(f'계좌를 이리저리 옮기기 (씨앗 {seed}): 날마다의 총자산, 원금, 수입, 지출, 매도, 기록 수가 그대로', ok, why); check(f'모두 한 장부로 모으면 장부 이동이 하나도 남지 않음 (씨앗 {seed})', last == [0, 0, True], last); c.close()

    # ------------------------------------------------ 무작위 사용자: 장부 세 개에 아무 일이나 하고, 따로 적어 둔 정답과 견준다
    bad = []; ops = 0
    for u in range(USERS):
        rnd = random.Random(900 + u); c, pg = ctx(); ev(pg, "()=>{Store.addAccount({name:'a0',opening:1000000,openingDate:'2027-01-01'});Store.addAccount({name:'a1',opening:500000,openingDate:'2027-01-01'})}"); wait(pg, 80); model = {'a0': [0, 1000000], 'a1': [0, 500000]}; books = ['개인']; txs = []; cur = 0; flows = {0: [0, 0], 1: [0, 0], 2: [0, 0]}
        # model: 계좌 이름 → [장부, 잔액], txs: [종류, 계좌, 상대, 금액, 살아 있음, 장부별 수입지출]
        for k in range(60):
            op = rnd.random(); here = [a for a in model if model[a][0] == cur]
            if op < .06 and len(books) < 3:
                books.append(f'b{len(books)}'); ev(pg, "async n=>{await Store.createBook({name:n,first:Store.bookList().length===1?'개인':null,categories:kindCats('biz')});S=Store.get()}", books[-1]); cur = len(books) - 1; nm = f'a{len(model)}'; bal = rnd.randrange(1, 90) * 10000; model[nm] = [cur, bal]; ev(pg, "async([n,b])=>{Store.addAccount({name:n,opening:b,openingDate:'2027-01-01'});await Store.flush()}", [nm, bal])
            elif op < .22 and len(books) > 1:
                cur = rnd.randrange(len(books)); ev(pg, "async i=>{await Store.openBook(Store.bookList()[i].id);S=Store.get()}", cur)
            elif op < .34 and here:
                a = rnd.choice(here); amt = rnd.randrange(1, 500) * 100; inc = rnd.random() < .4; ev(pg, "([n,m,i,k])=>{Store.addTx({kind:i?'income':'expense',accountId:S.accounts.find(a=>a.name===n).id,amount:m,date:'2027-03-0'+(1+k%9),categoryId:i?'i_etc':'c_etc_e',memo:'t'+k})}", [a, amt, inc, k]); model[a][1] += amt if inc else -amt; txs.append(['in' if inc else 'out', a, None, amt, True, f't{k}'])
            elif op < .50 and len(here) > 1:
                a, z = rnd.sample(here, 2); amt = rnd.randrange(1, 300) * 100; ev(pg, "([n,z,m,k])=>{const f=x=>S.accounts.find(a=>a.name===x).id;Store.addTx({kind:'transfer',accountId:f(n),toAccountId:f(z),amount:m,date:'2027-03-0'+(1+k%9),memo:'t'+k})}", [a, z, amt, k]); model[a][1] -= amt; model[z][1] += amt; txs.append(['tr', a, z, amt, True, f't{k}'])
            elif op < .66 and here and len(books) > 1:
                far = [a for a in model if model[a][0] != cur]
                if far:
                    a, z = rnd.choice(here), rnd.choice(far); amt = rnd.randrange(1, 300) * 100
                    ok = ev(pg, "async([n,z,m,k])=>{await Store.flush();await Store.refreshOthers();const e=Object.entries(Store.others()).find(([,d])=>d.accounts.some(a=>a.name===z));return !!Store.sendTo(e[0],e[1].accounts.find(a=>a.name===z).id,{accountId:S.accounts.find(a=>a.name===n).id,amount:m,date:'2027-03-0'+(1+k%9),rate:1,memo:'t'+k})}", [a, z, amt, k]); model[a][1] -= amt; model[z][1] += amt; txs.append(['tr', a, z, amt, True, f't{k}'])
            elif op < .78 and here and len(books) > 1:
                a = rnd.choice(here); to = rnd.choice([i for i in range(len(books)) if i != cur]); ev(pg, "async([n,i])=>{Store.moveAccount(S.accounts.find(a=>a.name===n).id,Store.bookList()[i].id);await Store.flush()}", [a, to]); model[a][0] = to
            elif op < .90:
                live = [t for t in txs if t[4] and (model[t[1]][0] == cur or (t[2] and model[t[2]][0] == cur))]
                if live:
                    t = rnd.choice(live); t[4] = False; ev(pg, "async m=>{Store.removeTx(S.txs.find(t=>t.memo===m).id);await Store.flush()}", t[5]); k1, a, z, amt = t[:4]
                    if k1 == 'in': model[a][1] -= amt
                    elif k1 == 'out': model[a][1] += amt
                    else: model[a][1] += amt; model[z][1] -= amt
            else: ev(pg, '()=>Store.flush()'); go(pg)
            ops += 1
        ev(pg, '()=>Store.flush()'); go(pg); got = ev(pg, "async()=>{await Store.refreshOthers();const o={...Store.others(),[Store.book()]:S},out={};let n=0,inc=0,exp=0;Store.bookList().forEach((b,i)=>inBook(o[b.id],()=>{const v=Store.balances();S.accounts.forEach(a=>{out[a.name]=[i,v[a.id].bal]});n+=S.txs.reduce((s,t)=>s+(t.kind==='move'?.5:1),0);const f=Store.flow('2027-03-01','2027-03-31');inc+=f.income;exp+=f.expense;S.txs.forEach(t=>{if(t.kind==='move'){const p=o[t.peer.book]&&o[t.peer.book].txs.find(x=>x.id===t.peer.tx);if(!p||p.amount!==-t.amount||p.peer.tx!==t.id||o[p.peer.book].txs.indexOf(t)<0)out['짝 '+t.memo]=1}else if(!S.accounts.some(a=>a.id===t.accountId))out['길 잃은 '+t.memo]=1})}));return [out,n,inc,exp]}")
        want = [{a: v for a, v in model.items()}, sum(1 for t in txs if t[4]), sum(t[3] for t in txs if t[4] and t[0] == 'in'), sum(t[3] for t in txs if t[4] and t[0] == 'out')]
        if got != want: bad.append((u, got, want))
        c.close()
    check(f'무작위 사용자 {USERS}명, 동작 {ops}번: 잔액·기록 수·수입·지출이 정답과 같음', not bad, bad[:1])
    errs = [e for e in errs if 'full' not in e and 'QuotaExceeded' not in e]; check('화면 오류 없음', not errs, errs[:3]); b.close()
n = [x for x, ok in R if not ok]; print(f'\n{len(R)-len(n)}/{len(R)} 통과'); sys.exit(1 if n else 0)
