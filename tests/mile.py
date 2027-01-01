"""2.5.0 화면 테스트: 이정표(목표, 한 문장, 비교, 한 해 결산, 지나온 길, 다시 시작), 자판, 계좌 칸의 안내.
사용법: python3 tests/mile.py <폴더>"""
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
D=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.')
H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); URL=f'http://localhost:{srv.server_port}/'
ok=bad=0; errs=[]
def check(n,v,x=None):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('실패',n,x,flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def ctx(day='2027-03-20',w=360,h=780,touch=True):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR'); p=c.new_page(); p.set_default_timeout(5000); p.on('pageerror',lambda e:errs.append(str(e)[:300]))
        p.clock.install(time=f'{day}T09:00:00+09:00'); p.goto(URL); p.wait_for_function("()=>typeof S!=='undefined'&&S"); p.wait_for_timeout(250); return c,p
    def setup(p,js): p.evaluate("()=>{Store.reset();S=Store.get();closeSheets();"+js+";S=Store.get();S.settings.backupSnooze='2099-01-01';boot()}"); p.wait_for_timeout(150)
    save=lambda p:(p.locator('.sheet').last.locator('[data-x="save"]').click(),p.wait_for_timeout(200)); toast=lambda p:p.inner_text('#toast'); go=lambda p,n:(p.evaluate("n=>{closeSheets();App.pages=[];go(n)}",n),p.wait_for_timeout(60)); view=lambda p:p.inner_text('#view')
    A="const A=o=>Store.addAccount({openingDate:'2026-01-01',...o});window.a={cash:A({name:'구름 통장',opening:3000000}),save:A({name:'적금',type:'save',opening:1000000}),usd:A({name:'달러',currency:'USD',opening:1000}),us:A({name:'미국 주식',type:'invest',currency:'USD',opening:500}),card:A({name:'카드',type:'debt',opening:-400000}),out:A({name:'부모님 돈',opening:9e8,include:false})};Store.setRate('USD',1400);"
    # 2026-01-05부터 2027-03-20까지 사흘에 한 번 지출, 달마다 급여와 적금
    B=A+"for(let d='2026-01-05',i=0;d<='2027-03-20';d=U.addDays(d,3),i++)Store.addTx({date:d,accountId:a.cash.id,amount:d>='2027-02-01'&&d<'2027-03-01'?30000:20000,categoryId:i%3?'c_food':'c_trans',memo:i%3?'김밥':'버스'});for(let m='2026-01-25';m<='2027-03-20';m=U.addMonths(m,1)){Store.addTx({date:m,kind:'income',accountId:a.cash.id,amount:1000000,categoryId:'i_salary',memo:'급여'});Store.addTx({date:m,kind:'transfer',accountId:a.cash.id,toAccountId:a.save.id,amount:300000})}"

    c,p=ctx(); setup(p,'')
    go(p,'mile'); check('기록이 없어도 열림','목표 정하기' in view(p) and '지나온 길' not in view(p)); p.click('[data-act="goal"]'); r=p.inner_text('.sheet .sh h2'); p.click('.sheet [data-x="go"]'); check('계좌가 없으면 이유를 말하고 계좌부터',r=='통장이 필요해요' and p.locator('#a_name').count()==1,r); p.evaluate("()=>closeSheets()")

    # 전체 기간: 한 번만 훑은 값이 날마다 처음부터 센 값과 같은지
    setup(p,B+";Store.addTx({date:'2026-06-10',kind:'valuation',accountId:a.us.id,amount:700});Store.addTx({date:'2026-07-10',kind:'transfer',accountId:a.usd.id,toAccountId:a.us.id,amount:100});Store.get().rateHistory=[{date:'2026-03-01',code:'USD',rate:1300},{date:'2026-09-01',code:'USD',rate:1450},{date:'2027-03-20',code:'USD',rate:1400}];Store.stampUp();const n=Store.addAccount({name:'늦은 통장',opening:777,openingDate:'2026-10-10'});Store.addAccount({name:'날짜 없는 통장',opening:55,openingDate:''})")
    r=p.evaluate("()=>{const tr=Store.track();let j=0,bad=[];for(let d=tr[0].date;d<=U.today();d=U.addDays(d,1)){while(j+1<tr.length&&tr[j+1].date<=d)j++;const x=Store.totalKRWAt(d).total;if(Math.abs(x-tr[j].total)>.01)bad.push([d,x,tr[j].total])}return [bad.slice(0,3),tr[tr.length-1].date,tr.find(x=>x.date==='2026-10-10').opened,Math.abs(nowTotal()-tr[tr.length-1].total)<.01]}"); check('총자산을 한 번만 훑어도 날마다 센 값과 같음',r==[[],'2027-03-20',777,True],r)

    # 목표
    go(p,'mile'); p.click('[data-act="goal"]'); r=[p.locator('#g_src option:checked').inner_text(),p.inner_text('#g_allh')]; save(p); r.append(toast(p)); p.fill('#g_name','제주 여행'); save(p); r.append(toast(p)); check('목표: 적금 계좌부터, 이름과 금액은 꼭',r==['적금','지금 5,200,000원이 있어요','이름을 적어 주세요','금액을 적어 주세요'],r)
    p.fill('#g_amt','5000000'); save(p); check('이미 넘은 금액이면 알려 줌','이미 그만큼' in toast(p)); p.fill('#g_amt','6100000'); p.evaluate("()=>{const e=document.querySelector('#g_due');e.value='2027-06-20'}"); save(p); r=view(p); check('남은 금액, 한 달에 얼마, 지금 속도','제주 여행' in r and '85%' in r and '900,000원 남았어요' in r and '2027년 6월까지 한 달에 300,000원씩' in r and '지금 속도면 2027년 6월' in r,r[:300])
    p.click('.goal'); p.click('#g_all'); r=p.inner_text('#g_allh'); save(p); g=p.evaluate("()=>S.goals[0]"); check('지금부터 모은 돈만',r=='지금부터 모은 돈만 세요' and g['base']==5200000 and '0%' in view(p),g); p.click('.goal'); check('다시 열어도 지금부터로',p.get_attribute('#g_all','aria-checked')=='false'); p.click('#g_all'); save(p)
    p.evaluate("()=>{home('cal');txForm({accountId:a.save.id,way:'in'})}"); p.fill('#f_amt','900000'); save(p); p.wait_for_timeout(900); g=p.evaluate("()=>S.goals[0].done"); check('닿으면 이룬 날을 적고 알림',g=='2027-03-20' and toast(p)=='‘제주 여행’ 목표를 이뤘어요',(g,toast(p))); t=p.evaluate("()=>S.txs[S.txs.length-1].id"); go(p,'mile'); r=view(p); check('이룬 목표와 지나온 자리','3월 20일에 이뤘어요' in r and '‘제주 여행’ 목표 이룸' in r and '‘제주 여행’ 목표를 이뤘어요.' in r)
    p.evaluate("t=>{Store.removeTx(t);S=Store.get();render()}",t); check('잘못 적은 것을 그날 지우면 되돌아감',p.evaluate("()=>S.goals[0].done")==None and '남았어요' in view(p))
    p.evaluate("()=>goalForm()"); p.fill('#g_name','카드 갚기'); p.select_option('#g_src',label='카드'); r=[p.inner_text('#g_amtl'),p.input_value('#g_amt'),p.locator('#g_allbox').is_hidden()]; save(p); check('빚은 갚을 금액이 저절로',r==['갚을 금액','400,000',True] and '400,000원 더 갚으면 돼요' in view(p),r); p.evaluate("()=>{Store.addTx({kind:'transfer',accountId:a.cash.id,toAccountId:a.card.id,amount:100000});S=Store.get();render()}"); check('갚은 만큼 올라감','25%' in view(p) and '300,000원 더 갚으면' in view(p))
    p.evaluate("()=>goalForm()"); p.fill('#g_name','<b>총</b>자산'); p.select_option('#g_src','total'); p.fill('#g_amt','99000000'); save(p); check('총자산 목표와 이름 속 꺾쇠','<b>총</b>자산' in view(p) and p.locator('.goal').count()==3)
    p.locator('.goal').nth(2).click(); p.click('[data-x="del"]'); p.locator('.sheet').last.locator('.btn.red, .btn.cta').last.click(); p.wait_for_timeout(200); check('목표 지우기',p.locator('.goal').count()==2,p.locator('.goal').count())
    r=p.evaluate("async()=>{const j=Store.exportJSON?Store.exportJSON():JSON.stringify(Store.get());await Store.flush();return JSON.parse(j).goals.length}"); p.reload(); p.wait_for_timeout(500); check('백업과 저장에 목표가 들어감',r==2 and p.evaluate("()=>S.goals.length")==2,r); p.evaluate("()=>{const id=S.accounts.find(x=>x.name==='카드').id;Store.removeAccount(id);S=Store.get();App.pages=[];go('mile')}"); check('계좌를 지우면 그 목표도',p.evaluate("()=>S.goals.length")==1 and p.locator('.goal').count()==1)

    # 비교와 한 문장
    setup(p,B); p.evaluate("()=>{home('stats');App.unit='month';App.dcursor='2027-03-20';render()}"); f=p.evaluate("()=>[Store.flow('2027-03-01','2027-03-20').expense,Store.flow('2027-02-01','2027-02-20').expense,Store.flow('2026-03-01','2026-03-20').expense,Store.flow('2027-02-01','2027-02-28').expense,Store.flow('2027-01-01','2027-01-31').expense]"); r=view(p)
    W=lambda n:f'{abs(n):,}원 '+('덜 썼어요' if n<0 else '더 썼어요') if n else '같아요'
    check('이번 달: 지난달과 작년의 같은 날까지',f'지난달 이맘때보다\n{W(f[0]-f[1])}' in r and f'작년 이맘때보다\n{W(f[0]-f[2])}' in r,(f,r[:260])); p.evaluate("()=>{App.dcursor='2027-02-10';render()}"); r=view(p); check('지난 달: 달 전체와',f'지난달보다\n{W(f[3]-f[4])}' in r and '작년 같은 달보다' in r,r[:260]); p.evaluate("()=>{App.dcursor='2026-01-10';render()}"); check('앞 달 기록이 없으면 견주지 않음','보다\n' not in view(p)[:300])
    p.evaluate("()=>{App.unit='year';App.dcursor='2027-03-20';render()}"); check('올해는 작년 이맘때와','작년 이맘때보다' in view(p)); p.evaluate("()=>{App.unit='week';render()}"); check('주는 견주지 않음','이맘때보다' not in view(p))
    says=p.evaluate("()=>monthSays()"); s=[x['s'] for x in says]; check('달마다 한 문장: 열두 달, 앞 달과 다른 이야기',len(s)==12 and says[0]['r']['from']=='2027-03-01' and all(x['s'] for x in says) and sum(says[i]['k']==says[i+1]['k'] for i in range(11))<=4,[(x['r']['from'],x['k'],x['s']) for x in says])
    gone=p.evaluate("()=>{S.txs.filter(t=>t.date>='2027-01-05'&&t.date<='2027-01-28').map(t=>t.id).forEach(i=>Store.removeTx(i));S=Store.get();App.unit='month';App.dcursor='2027-02-10';render();return document.querySelector('#view').innerText}"); check('두 주 넘게 비어 있는 달과는 견주지 않음','지난달보다' not in gone and '작년 같은 달보다' in gone,gone[:250])

    # 이정표 화면
    setup(p,B); go(p,'mile'); r=view(p); check('지나온 길',all(x in r for x in ('지나온 길','첫 기록','100번째 기록','기록한 지 1년','달마다 한 문장','한 해 결산','2027년','2026년')),r); check('등록할 때부터 넘은 금액은 자리로 치지 않음','총자산 500만원' not in r and '총자산 1,000만원' in r,[x for x in r.split('\n') if '총자산' in x])
    h0=p.inner_text('#roadh'); p.evaluate("()=>{const e=document.querySelector('#road input');e.value=0;e.dispatchEvent(new Event('input',{bubbles:true}))}"); h1=p.inner_text('#roadh'); check('그래프를 밀면 그날 금액','2027' not in h1 and h1!=h0 and '2026년 1월 5일' in h1 and p.evaluate("()=>document.querySelector('#road input').getAttribute('aria-valuetext')").startswith('2026년 1월 5일'),(h0,h1)); check('점은 60개까지',p.evaluate("()=>roadPts().length")==60)
    p.locator('.say1').nth(1).click(); check('문장을 누르면 그달 통계',p.evaluate("()=>[App.tab,App.unit,App.dcursor]")==['stats','month','2027-02-01'])
    go(p,'mile'); p.locator('[data-act="year"]').nth(1).click(); r=view(p); y=p.evaluate("()=>{const f=Store.flow('2026-01-01','2026-12-31');return [f.income,f.expense,f.net,S.txs.filter(t=>t.date<'2027').length]}"); check('한 해 결산',all(f'{x:,}' in r for x in y) and '가장 많이 쓴 곳' in r and '김밥' in r and '버스' in r and '돈을 쓰지 않은 날' in r and p.locator('[data-act="yearMove"]').count()==1,(y,r)); g=p.evaluate("()=>{const t=Store.track(),a=t[0].total,b=t.filter(x=>x.date<='2026-12-31').pop().total;return Math.round(b-a)}"); check('첫해의 총자산 변화는 등록한 돈을 빼고',f'+{g:,}원' in r,(g,r[:200])); p.click('[data-act="yearMove"]'); check('다음 해로',p.inner_text('.mnav h2')=='2027년' and '작년 이맘때보다' in view(p) and '오늘까지 센' in view(p))
    p.evaluate("()=>{S.settings.hideAmounts=true;Store.save(true);App.pages=[];go('mile')}"); r=view(p); check('금액 가리기','•••••' in r and '원' not in p.inner_text('#roadh') and not any(ch.isdigit() for ch in ''.join(x for x in r.split('\n') if '보다' in x).replace('월','').translate(str.maketrans('','','0123456789')))); p.evaluate("()=>{S.settings.hideAmounts=false;Store.save(true)}")

    # 시작 화면
    p.evaluate("()=>{Store.saveGoal({name:'비상금',amount:2e7,src:'total',base:0,start:U.today(),due:null,done:null});S=Store.get();App.pages=[{name:'hello'}];render()}"); r=p.inner_text('.hmile'); check('시작 화면: 이달 한 문장과 첫 목표','3월' in r and '비상금' in r and '%' in r and '결산' not in r,r); p.click('.hmile .li'); p.wait_for_timeout(80); check('누르면 이정표',p.inner_text('h1')=='이정표'); p.evaluate("()=>goBack()"); check('뒤로 가면 시작 화면',p.locator('.hmile').count()==1); c.close()
    c,p=ctx('2027-01-03'); setup(p,B.replace('2027-03-20','2027-01-03')); p.evaluate("()=>{App.pages=[{name:'hello'}];render()}"); r=p.inner_text('.hmile'); check('해가 바뀔 무렵: 지난달 문장과 지난해 결산','12월' in r and '2026년 결산 보기' in r,r); c.close()

    # 쉬었다 돌아온 날
    c,p=ctx('2027-03-20'); setup(p,B.replace("d<='2027-03-20'","d<='2027-02-20'").replace("m<='2027-03-20'","m<='2027-02-20'")+";S.txs.forEach(t=>{t.createdAt=+new Date(t.date+'T10:00:00+09:00')})"); p.evaluate("()=>{App.pages=[{name:'hello'}];render()}"); n=p.evaluate("()=>restDays()"); r=p.inner_text('.hmile'); check('두 주 넘게 쉬었으면 먼저 알림',n>=28 and f'{n}일 만이에요' in r,(n,r)); p.evaluate("()=>home('cal')"); check('달력에도 한 줄','지금 잔액부터 이어서' in view(p)); p.click('.alert [data-act="restart"]')
    r=p.locator('.sheet label').all_inner_texts(); check('잔액 하나로 맞출 계좌만',r==['구름 통장','적금','달러','미국 주식','카드','부모님 돈'],r); save(p); check('빈칸이면 알림',toast(p)=='금액을 적어 주세요'); m0=p.evaluate("()=>{const f=Store.flow('2027-03-01','2027-03-31');return [f.income,f.expense]}"); p.fill('#n_0','1234567'); h=p.inner_text('#n_h0'); p.fill('#n_3','650.5'); p.fill('#n_4','90000'); save(p); r=p.evaluate("()=>{const b=Store.balances(),x=S.txs.slice(-3).map(t=>[t.kind,t.amount]);const f=Store.flow('2027-03-01','2027-03-31');return [b[a.cash.id].bal,b[a.us.id].bal,b[a.card.id].bal,x,[f.income,f.expense]]}"); check('적은 계좌만 맞추고 수입·지출에는 넣지 않음',r==[1234567,650.5,-90000,[['adjust',1234567],['valuation',650.5],['adjust',-90000]],m0] and h.startswith('달라진 금액') and '계좌 3개' in toast(p),(r,h,toast(p))); check('맞춘 뒤에는 알림이 사라짐','지금 잔액부터 이어서' not in view(p)); c.close()

    # 자판: 손가락으로 쓰는 화면에서는 띄우지 않고, 컴퓨터에서는 바로 칠 수 있게
    foc="()=>document.activeElement.id"
    for touch in (True,False):
        c,p=ctx(touch=touch); setup(p,A); p.click('#fab'); p.wait_for_timeout(100); r=[p.evaluate(foc)]; p.click('#f_kind [data-k="income"]'); r.append(p.evaluate(foc)); p.evaluate("()=>{closeSheets();txForm({accountId:a.us.id,way:'sell'})}"); r.append(p.evaluate(foc)); check('자판 '+('띄우지 않음' if touch else '바로 치기'),r==(['','',''] if touch else ['f_amt','f_amt','s_got']) or (touch and not any(x in ('f_amt','s_got') for x in r)),r); c.close()

    # 계좌 칸의 안내
    c,p=ctx(); setup(p,A); lab=lambda:[p.inner_text('#f_acctl'),p.inner_text('#f_tol') if p.locator('#f_tobox').is_visible() else '']
    def way(k,w): p.evaluate("([k,w])=>{closeSheets();txForm({accountId:a[k].id,way:w})}",[k,w]); p.wait_for_timeout(50)
    r=[]
    for k,w in (('cash','expense'),('cash','income'),('cash','transfer'),('save','in'),('save','out'),('us','in')): way(k,w); r.append(lab())
    O,I='돈이 나가는 계좌','돈이 들어오는 계좌'; check('계좌마다 역할을 적어 둠',r==[[O,''],[I,''],[O,I],[I,O],[O,I],['산 주식을 담을 계좌',O]],r); r=p.inner_text('#f_way').split('\n'); check('금액을 적기 전: 어디서 나가 어디로',r==['달러','나감','미국 주식','들어옴'],r); p.fill('#f_amt','100'); p.fill('#f_fee','0.5'); r=p.inner_text('#f_way').split('\n'); check('적으면 금액까지, 수수료는 나가는 쪽에',r==['달러','-$100.50','미국 주식','+$100.00'],r); way('us','sell'); check('매도 창의 안내',[p.inner_text('#f_acctl'),p.inner_text('label[for="s_to"]')]==['판 주식이 있는 계좌',I])
    for w in (320,360,412):
        for fs in ('m','xl'):
            p.set_viewport_size({'width':w,'height':740}); p.evaluate("fs=>{S.settings.fs=fs;render()}",fs); way('us','in'); over=[p.evaluate("()=>document.documentElement.scrollWidth-innerWidth")]
            p.evaluate("()=>{closeSheets();Store.addTx({accountId:a.cash.id,amount:1000,categoryId:'c_food',date:'2027-01-02'});if(!S.goals.length)Store.saveGoal({name:'아주 긴 이름의 목표를 적어 보는 중이에요',amount:123456789012,src:'total',base:0,start:U.today(),due:'2030-01-01',done:null});S=Store.get()}")
            for n in ('mile','hello','menu'): go(p,n); over.append(p.evaluate("()=>document.documentElement.scrollWidth-innerWidth"))
            p.evaluate("()=>go('year',{y:2027})"); over.append(p.evaluate("()=>document.documentElement.scrollWidth-innerWidth")); check(f'가로로 넘치지 않음 {w} {fs}',max(over)<=0,over)
    c.close(); br.close()
check('자바스크립트 오류 없음',not errs,errs[:3]); print(f'2.5.0 화면 {ok}개 통과, {bad}개 실패'); sys.exit(1 if bad else 0)
