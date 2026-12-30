"""빨리 적기 화면 테스트: 어디서나 기록, 저장하고 하나 더, 이름만 고르기, 카드 문자, 가게 이름으로 카테고리.
사용법: python3 tests/quick.py <폴더>"""
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
D=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.')
H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
ok=bad=0; errs=[]
def check(n,v,x=None):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('실패',n,x,flush=True)
AC="const a=Store.addAccount({name:'통장',opening:1000000}),b=Store.addAccount({name:'신한카드',type:'debt',opening:0})"
SMS='[Web발신]\n신한카드(1234)승인 홍*동 6,500원(일시불)03/08 14:30 스타벅스강남점 누적1,234,567원'
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def ctx(day='2027-03-10',w=360,h=780,clip=True):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR',**({'permissions':['clipboard-read','clipboard-write']} if clip else {})); c.route('**/accounts.google.com/**',lambda r:r.abort()); p=c.new_page(); p.set_default_timeout(6000); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.clock.set_fixed_time(f'{day}T12:00:00+09:00'); p.goto(f'http://localhost:{srv.server_port}/'); p.wait_for_timeout(700); return c,p
    def setup(p,js): p.evaluate("()=>{Store.reset();S=Store.get();closeSheets();"+js+";S=Store.get();S.settings.backupSnooze='2099-01-01';boot()}"); p.wait_for_timeout(200)
    box=lambda p:p.locator('.sheet').last; last=lambda p:p.evaluate("()=>{const t=Store.get().txs[Store.get().txs.length-1];return [t.kind,t.amount,t.memo,t.categoryId,t.accountId&&Store.account(t.accountId).name,t.date]}"); n=lambda p:p.evaluate("()=>Store.get().txs.length"); toast=lambda p:p.inner_text('#toast'); foc=lambda p:p.evaluate("()=>document.activeElement.id")
    on=lambda p:p.inner_text('#f_cats .on')

    # ---- 어디서나 기록
    c,p=ctx(clip=False); check('계좌가 없으면 기록 단추 대신 통장 등록',p.locator('#fab').is_hidden())
    setup(p,AC+";for(let i=0;i<40;i++)Store.addTx({date:U.addDays('2027-03-10',-i),accountId:a.id,amount:7000+i,categoryId:'c_food',memo:'밥'+i})"); r=[]
    for t in ('cal','list','budget','stats','assets'):
        p.evaluate(f"()=>home('{t}')"); r.append(p.inner_text('#fab')); p.click('#fab'); p.wait_for_timeout(120); r.append([p.locator('.rec').count(),foc(p),p.input_value('#f_date'),p.inner_text('#f_kind .on')]); p.evaluate("()=>closeSheets()")
    check('다섯 메뉴에서 오늘 날짜 지출로 열림',r==['기록',[1,'f_amt','2027-03-10','지출']]*5,r)
    p.evaluate("()=>home('cal')"); p.click('.day[data-d="2027-03-04"]'); a=p.inner_text('#fab'); p.click('[data-act="calKind"][data-v="income"]'); b=p.inner_text('#fab'); p.click('#fab'); r=[a,b,p.input_value('#f_date'),p.inner_text('#f_kind .on')]; check('달력에서는 고른 날과 수입 보기를 따름',r==['4일 기록','4일 수입 기록','2027-03-04','수입'],r); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>home('list')"); p.click('[data-act="filter"][data-v="transfer"]'); a=p.inner_text('#fab'); p.click('#fab'); check('내역에서는 고른 종류를 따름',[a,p.inner_text('#f_kind .on')]==['이체 기록','이체'],a); p.evaluate("()=>{closeSheets();App.filter='all';App.calKind='expense'}")
    p.evaluate("()=>go('settings')"); check('안쪽 화면에서는 숨김',p.locator('#fab').is_hidden()); p.evaluate("()=>goBack()"); r=[]
    for t in ('cal','list','budget','stats','assets'):
        p.evaluate(f"()=>{{home('{t}');window.scrollTo(0,99999)}}"); p.wait_for_timeout(80); r.append(p.evaluate("()=>{const f=document.querySelector('#fab').getBoundingClientRect(),v=document.querySelector('#view'),l=[...v.querySelectorAll('button,p,.tx,.li,span')].map(e=>e.getBoundingClientRect()).filter(b=>b.height);return Math.max(...l.map(b=>b.bottom))<=f.top}"))
    check('맨 아래까지 내리면 마지막 줄이 단추에 가리지 않음',all(r),r)
    for w,fs in ((320,'xl'),(360,'xl'),(412,'m')):
        p.set_viewport_size({'width':w,'height':780}); p.evaluate(f"()=>{{S.settings.fs='{fs}';home('cal');App.sel='2027-03-04';App.calKind='income';render()}}"); r=p.evaluate("()=>{const f=document.querySelector('#fab').getBoundingClientRect(),t=document.querySelector('#tabbar').getBoundingClientRect();return [f.left>=0,f.right<=innerWidth,f.bottom<=t.top,f.height>=48,document.documentElement.scrollWidth<=innerWidth]}"); check(f'단추가 화면 안에 들어감 {w} {fs}',all(r),r)
    c.close()

    # ---- 이름만 고르기, 가게 이름으로 카테고리
    c,p=ctx(); setup(p,AC+";[32000,41000,28000].forEach((n,i)=>Store.addTx({date:'2027-03-0'+(i+1),accountId:b.id,amount:n,categoryId:'c_life',memo:'이마트'}));[1,2,3].forEach(i=>Store.addTx({date:'2027-03-0'+(i+4),accountId:a.id,amount:1500,categoryId:'c_trans',memo:'버스'}));Store.addTx({date:'2027-02-20',accountId:a.id,amount:9000,categoryId:'c_gift',memo:'김밥천국'})")
    p.evaluate("()=>{window.a0=()=>S.accounts[0].id}"); p.click('#fab'); chips=p.locator('#f_freq .chip').all_inner_texts(); check('자주 적는 이름: 금액이 늘 같으면 금액까지',[x.replace('\n',' ') for x in chips]==['버스 1,500원','이마트','김밥천국'],chips)
    p.click('#f_freq .chip >> text=이마트'); check('이름을 고르면 메모·카테고리·계좌가 채워지고 금액 칸으로',[p.input_value('#f_memo'),on(p),p.evaluate("()=>document.querySelector('#f_acct').selectedOptions[0].text"),foc(p),p.input_value('#f_amt')]==['이마트','생활용품','신한카드','f_amt',''])
    p.keyboard.type('35500'); p.click('[data-x="save"]'); p.wait_for_timeout(250); check('이름 고르고 금액만 쳐서 저장',last(p)==['expense',35500,'이마트','c_life','신한카드','2027-03-10'],last(p))
    p.click('#fab'); p.click('#f_freq .chip >> text=버스'); a=p.input_value('#f_amt'); p.click('#f_freq .chip >> text=이마트'); b=p.input_value('#f_amt'); p.fill('#f_amt','777'); p.click('#f_freq .chip >> text=버스'); check('채워 준 금액은 바뀌고, 손으로 친 금액은 그대로',[a,b,p.input_value('#f_amt')]==['1,500','','777'],(a,b))
    p.evaluate("()=>{closeSheets();[5500,6500,5500,6500,7000].forEach((n,i)=>Store.addTx({date:'2027-03-0'+(i+1),accountId:a0(),amount:n,categoryId:'c_food',memo:'점심'}));render();txForm()}"); q0=p.locator('#f_quick button').all_inner_texts(); p.click('#f_freq .chip >> text=점심'); q1=p.locator('#f_quick button').all_inner_texts(); p.click('#f_quick button >> text=6,500원'); r=[q0,q1,p.input_value('#f_amt'),p.locator('#f_quick .on').inner_text(),p.inner_text('[data-x="save"]')]; check('이름을 고르면 자주 적은 금액이 나오고, 누르면 채워짐',r==[['+1천','+5천','+1만','+5만'],['5,500원','6,500원'],'6,500','6,500원','6,500원 저장'],r)
    p.evaluate("()=>{closeSheets();for(let i=0;i<8;i++)for(let k=0;k<3;k++)Store.addTx({date:'2027-03-09',accountId:a0(),amount:1000+i*k,categoryId:'c_food',memo:'긴 가게 이름 '+i});render();txForm()}"); p.evaluate("()=>{document.querySelector('#f_freq .freq').scrollLeft=300}"); x=p.locator('#f_freq .chip').nth(4).inner_text().split('\n')[0]; p.locator('#f_freq .chip').nth(4).click(); r=p.evaluate("()=>document.querySelector('#f_freq .freq').scrollLeft"); check('이름을 골라도 옆으로 밀어 둔 자리가 그대로',r>=200 and p.input_value('#f_memo')==x,r); p.evaluate("()=>{S.txs.filter(t=>/긴 가게/.test(t.memo)).map(t=>t.id).forEach(i=>Store.removeTx(i));S=Store.get();closeSheets();render();txForm()}")
    p.click('#f_freq .chip >> text=버스'); r=[p.input_value('#f_amt'),p.locator('#f_quick button').all_inner_texts()]; check('다른 이름을 고르면 금액도 그 이름 것으로',r==['1,500',['+1천','+5천','+1만','+5만']],r)
    p.evaluate("()=>{closeSheets();txForm()}"); p.fill('#f_memo','이'); r=p.locator('#f_sug .chip').all_inner_texts(); check('치는 동안 비슷한 이름',r==['이마트'],r); p.click('#f_sug .chip'); check('비슷한 이름 고르기',p.input_value('#f_memo')=='이마트' and on(p)=='생활용품' and p.locator('#f_sug .chip').count()==0)
    p.evaluate("()=>{closeSheets();txForm()}"); p.fill('#f_memo','스타벅스 강남'); r=[on(p),p.inner_text('#f_sug')]; check('처음 보는 가게도 카테고리를 고르고 알려 줌',r==['카페·간식','카테고리를 카페·간식으로 골랐어요.'],r)
    p.fill('#f_memo','김밥천국 판교점'); check('전에 적은 대로가 먼저',on(p)=='경조사·선물',on(p)); p.fill('#f_memo','구름상점'); check('모르는 이름이면 처음 카테고리로',p.inner_text('#f_sug')=='' and on(p)!='경조사·선물',on(p))
    p.click('#f_cats button >> text=문화·여가'); p.fill('#f_memo','스타벅스'); check('손으로 고른 카테고리는 바꾸지 않음',on(p)=='문화·여가',on(p))
    p.click('#f_kind [data-k="income"]'); p.evaluate("()=>{closeSheets();txForm({kind:'income'})}"); p.fill('#f_memo','3월 급여'); check('수입 이름',on(p)=='급여',on(p)); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>openTx(S.txs[0].id)"); p.wait_for_timeout(150); r=[p.locator('#f_freq .chip').count(),p.locator('[data-x="more"]').count(),p.locator('#f_sms').count()]; p.fill('#f_memo','스타벅스'); r.append(on(p)); check('고칠 때는 이름 목록이 없고 카테고리를 멋대로 바꾸지 않음',r==[0,0,0,'생활용품'],r); p.evaluate("()=>closeSheets()")
    p.evaluate("()=>{S.settings.hideAmounts=true;render()}"); p.click('#fab'); check('금액 가리기: 이름 옆 금액도 가림','1,500' not in p.inner_text('#f_freq')); p.evaluate("()=>{closeSheets();S.settings.hideAmounts=false;render()}")

    # ---- 저장하고 하나 더
    p.evaluate("()=>{App.sel='2027-03-05';home('cal')}"); p.click('.day[data-d="2027-03-05"]'); k=n(p); p.click('#fab'); p.keyboard.type('4500'); p.fill('#f_memo','커피'); p.select_option('#f_acct',label='신한카드'); p.click('[data-x="more"]'); p.wait_for_timeout(200)
    r=[n(p)-k,p.locator('.rec').count(),p.input_value('#f_amt'),p.input_value('#f_memo'),foc(p),p.input_value('#f_date'),p.evaluate("()=>document.querySelector('#f_acct').selectedOptions[0].text"),toast(p)]; check('저장하고 하나 더: 창과 날짜와 계좌는 그대로, 나머지는 비움',r==[1,1,'','','f_amt','2027-03-05','신한카드','커피 4,500원 저장했어요'],r)
    p.keyboard.type('12000'); p.click('[data-x="more"]'); p.wait_for_timeout(150); check('이어서 또 저장, 메모가 없으면 카테고리 이름으로 알림',n(p)-k==2 and '12,000원 저장했어요' in toast(p),toast(p)); p.click('[data-x="more"]'); check('두 번 눌러도 한 건만 저장하고 저장 알림이 남음',n(p)-k==2 and '저장했어요' in toast(p),toast(p)); p.wait_for_timeout(600); p.click('[data-x="more"]'); p.wait_for_timeout(100); check('금액 없이 누르면 저장하지 않고 알림',n(p)-k==2 and toast(p)=='금액을 적어 주세요')
    p.keyboard.type('900'); p.click('[data-x="save"]'); p.wait_for_timeout(250); check('마지막은 저장으로 닫힘',n(p)-k==3 and p.locator('.sheet').count()==0 and p.evaluate("()=>App.sel")=='2027-03-05'); r=p.inner_text('.panel'); check('달력에 세 건이 모두 보임','4,500원' in r and '12,000원' in r and '900원' in r)
    p.reload(); p.wait_for_timeout(600); check('다시 열어도 남아 있음',n(p)==k+3)
    p.click('#fab'); p.click('#f_kind [data-k="transfer"]'); p.keyboard.type('30000'); p.select_option('#f_to',label='신한카드') if p.input_value('#f_acct')!=p.evaluate("()=>S.accounts[1].id") else None; p.click('[data-x="more"]'); p.wait_for_timeout(200); check('이체도 이어서',p.inner_text('#f_kind .on')=='이체' and '이체 30,000원' in toast(p),toast(p)); p.evaluate("()=>closeSheets()")
    p.click('#fab'); p.click('#f_kind [data-k="income"]'); p.keyboard.type('5000'); p.click('[data-c="__back"]'); p.click('[data-x="more"]'); p.wait_for_timeout(200); check('환급을 저장한 뒤에는 환급이 풀림',p.locator('#f_backbox').is_hidden() and p.evaluate("()=>S.txs[S.txs.length-1].kind")=='refund'); p.evaluate("()=>closeSheets()")
    setup(p,AC+";const s=Store.addAccount({name:'주식',type:'invest',opening:0});Store.addTx({kind:'transfer',accountId:a.id,toAccountId:s.id,amount:100000,date:'2027-03-01'});Store.addTx({kind:'valuation',accountId:s.id,amount:500000,date:'2027-03-10'})"); p.click('#fab'); p.click('#f_kind [data-k="transfer"]'); p.keyboard.type('200000'); p.select_option('#f_acct',label='통장'); p.select_option('#f_to',label='주식'); p.click('[data-x="more"]'); p.wait_for_timeout(150); r=box(p).inner_text(); box(p).locator('[data-x="y"]').click(); p.wait_for_timeout(200); check('평가금액을 물은 뒤에도 이어서 적기','이미 평가금액에' in r and p.locator('.rec').count()==1 and p.locator('.sheet').count()==1 and n(p)==3 and p.evaluate("()=>Object.values(Store.balances())[2].bal")==500000,(r[:40],n(p)))
    c.close()

    # ---- 카드 문자
    c,p=ctx(); setup(p,AC); put=lambda s:p.evaluate("s=>navigator.clipboard.writeText(s)",s)
    put(SMS); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); r=[p.input_value('#f_amt'),p.input_value('#f_memo'),p.input_value('#f_date'),on(p),p.evaluate("()=>document.querySelector('#f_acct').selectedOptions[0].text"),p.inner_text('#f_day')]; check('복사해 둔 문자를 한 번에 채움',r==['6,500','스타벅스강남점','2027-03-08','카페·간식','신한카드','3월 8일 월요일'],r)
    p.click('[data-x="save"]'); p.wait_for_timeout(250); check('문자로 채운 기록 저장',last(p)==['expense',6500,'스타벅스강남점','c_cafe','신한카드','2027-03-08'],last(p)); check('문자 내용은 저장하지 않음',not p.evaluate("()=>/누적|승인|1234|홍/.test(Store.exportJSON())"))
    p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); check('같은 문자를 또 붙이면 알려 줌','이미 있어요' in toast(p),toast(p)); p.evaluate("()=>closeSheets()")
    put('[Web발신]\n신한카드(1234)승인취소 홍*동 6,500원 03/09 10:00 스타벅스강남점'); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(250); r=[p.input_value('#f_amt'),p.locator('[data-x="del"]').count(),'취소된 결제' in toast(p),p.locator('.sheet').count()]; check('취소 문자는 적어 둔 기록을 열어 줌',r==['6,500',1,True,1],r); p.evaluate("()=>closeSheets()")
    put('[Web발신]\n신한카드(1234)승인취소 홍*동 99,000원 03/09 10:00 구름상점'); k=n(p); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(250); check('없는 결제의 취소는 알리기만',p.input_value('#f_amt')=='' and '취소 문자' in toast(p)); p.evaluate("()=>closeSheets()")
    put(SMS.replace('6,500','1,100')+'\n'+SMS.replace('6,500','2,200')+'\n'+SMS.replace('6,500','3,300')); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); r=[p.input_value('#f_amt'),'3통' in toast(p)]; p.click('[data-x="more"]'); p.wait_for_timeout(250); r.append(p.input_value('#f_amt')); p.click('[data-x="more"]'); p.wait_for_timeout(250); r.append(p.input_value('#f_amt')); p.click('[data-x="more"]'); p.wait_for_timeout(250); r+=[p.input_value('#f_amt'),n(p)-k]; check('여러 통이면 하나 더로 이어서 채움',r==['1,100',True,'2,200','3,300','',3],r); p.evaluate("()=>closeSheets()")
    put('[Web발신]\n신한03/10 09:00\n110-***-123456\n입금 2,850,000\n잔액 4,234,567\n구름상사급여'); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); r=[p.inner_text('#f_kind .on'),p.input_value('#f_amt'),on(p)]; check('입금 문자는 수입으로',r==['수입','2,850,000','급여'],r); p.evaluate("()=>closeSheets()")
    put('[Web발신]\n신한체크해외승인 홍*동 USD 12.34 03/09 10:11 NETFLIX.COM'); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); r=[p.input_value('#f_amt'),p.input_value('#f_memo'),on(p),'해외' in toast(p) or '환율' in toast(p)]; check('해외 결제',r[1:]==['NETFLIX.COM','문화·여가',True],(r,toast(p))); p.evaluate("()=>closeSheets()")
    put('내일 만나요'); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); check('문자가 아니면 붙여넣는 칸을 엶',p.locator('#sms_t').count()==1); p.click('[data-x="fill"]'); a=toast(p); p.fill('#sms_t','아무 말'); p.click('[data-x="fill"]'); check('빈 칸과 엉뚱한 글을 알려 줌','붙여 넣어' in a and '금액을 찾지 못' in toast(p),(a,toast(p)))
    put(SMS.replace('6,500','8,800')); p.fill('#sms_t',''); p.focus('#sms_t'); p.keyboard.press('Control+v'); p.wait_for_timeout(250); check('칸에 붙이면 바로 채움',p.locator('#sms_t').count()==0 and p.input_value('#f_amt')=='8,800',p.locator('.sheet').count()); p.evaluate("()=>closeSheets()")
    for f in ('#f_amt','#f_memo'):
        p.click('#fab'); p.focus(f); p.keyboard.press('Control+v'); p.wait_for_timeout(200); check('금액·메모 칸에 바로 붙여도 알아봄 '+f,[p.input_value('#f_amt'),p.input_value('#f_memo')]==['8,800','스타벅스강남점']); p.evaluate("()=>closeSheets()")
    put('점심 김밥 12개'); p.click('#fab'); p.focus('#f_memo'); p.keyboard.press('Control+v'); check('보통 글은 그대로 붙음',p.input_value('#f_memo')=='점심 김밥 12개'); p.evaluate("()=>closeSheets()"); c.close()
    c,p=ctx(clip=False); setup(p,AC); p.evaluate("()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})"); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); p.fill('#sms_t',SMS); p.click('[data-x="fill"]'); p.wait_for_timeout(150); check('붙여넣기를 막은 휴대폰에서도 손으로 붙여 채움',p.input_value('#f_amt')=='6,500' and p.locator('.sheet').count()==1); p.evaluate("()=>closeSheets()")
    setup(p,"const a=Store.addAccount({name:'달러 통장',currency:'USD',opening:100}),b=Store.addAccount({name:'통장',opening:1000});Store.addTx({date:'2027-03-01',accountId:a.id,amount:3,currency:'USD',categoryId:'c_food'})"); p.evaluate("()=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>'[Web발신]\\n현대카드 M 승인 홍*동 15,000원 일시불 이마트'},configurable:true})"); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(150); check('원화 결제를 외화 계좌에 적지 않음',p.evaluate("()=>document.querySelector('#f_acct').selectedOptions[0].text")=='통장'); p.evaluate("()=>closeSheets()"); c.close()

    # ---- 자판이 올라온 높이에서 (자판이 화면을 밀어 올리게 되어 있음)
    check('자판이 올라오면 화면이 줄어들게 함','interactive-widget=resizes-content' in open(os.path.join(D,'index.html')).read())
    for w,h,fs in ((360,440,'m'),(360,470,'xl'),(412,500,'m')):
        c,p=ctx(w=w,h=h); setup(p,AC+";for(let k=0;k<6;k++)for(let i=1;i<4;i++)Store.addTx({date:'2027-03-0'+i,accountId:a.id,amount:3000+i,categoryId:'c_food',memo:'가게'+k});Store.get().settings.fs='"+fs+"'"); p.click('#fab'); p.wait_for_timeout(200)
        r=p.evaluate("()=>{const g=s=>document.querySelector(s).getBoundingClientRect(),f=g('.rec .foot .row'),x=g('#f_freq .chip'),a=g('#f_amt');return [a.top>=0,x.bottom<=f.top,f.bottom<=innerHeight,document.documentElement.scrollWidth<=innerWidth]}"); check(f'자판 위로 금액, 이름, 저장 단추가 보임 {w}x{h} {fs}',all(r),r)
        p.focus('#f_memo'); p.keyboard.type('가게'); p.wait_for_timeout(500); r=p.evaluate("()=>{const g=s=>document.querySelector(s).getBoundingClientRect(),f=g('.rec .foot .row'),x=g('#f_sug .chip'),m=g('#f_memo');return [m.top>=0,x.bottom<=f.top]}"); check(f'메모를 칠 때 비슷한 이름이 단추에 가리지 않음 {w}x{h} {fs}',all(r),r); c.close()
    # ---- 기록이 2만 건이어도 버벅이지 않음
    c,p=ctx('2036-12-31'); setup(p,AC+";const m=['이마트','스타벅스','버스','점심','약국'];for(let i=0;i<20000;i++)S.txs.push({id:'x'+i,kind:'expense',date:U.addDays('2036-12-31',-(i%3650)),accountId:a.id,amount:1000+i%977,krw:1000+i%977,currency:'KRW',rate:1,categoryId:'c_food',memo:m[i%5]+(i%50),createdAt:i})"); t=p.evaluate("()=>{const a=performance.now();txForm();const b=performance.now(),m=document.querySelector('#f_memo');for(const w of ['이','이마','이마트','이마트1','스타벅스 새 지점']){m.value=w;m.dispatchEvent(new Event('input',{bubbles:true}))}return [b-a,(performance.now()-b)/5]}"); check('기록 2만 건: 창 열기와 한 글자 치기',t[0]<400 and t[1]<80,t); print('2만 건에서 창 열기 %.0fms, 한 글자 %.0fms'%tuple(t)); c.close(); br.close()
check('화면 오류 없음',not errs,errs[:3]); print(f'{ok}/{ok+bad} 통과'); sys.exit(bad>0)
