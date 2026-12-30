"""한꺼번에 넣기 화면 테스트: 문자 여러 통, 거래내역 표, 은행 파일(비밀번호 포함), 겹침, 되돌리기.
문자와 파일의 내용은 모두 지어낸 것이다.   사용법: python3 tests/paste.py <폴더>"""
import sys, os, json, time, threading, http.server, functools
from playwright.sync_api import sync_playwright
D=os.path.abspath(sys.argv[1] if len(sys.argv)>1 else '.'); F=D+'/tests/files/'
H=functools.partial(type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None}),directory=D); srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); URL=f'http://localhost:{srv.server_port}/index.html'
ok=bad=0; errs=[]
def check(n,v,x=None):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('실패',n,x,flush=True)
KB='[카카오뱅크] 12/30 11:07\n홍*동님(1234)계좌\n입금 150,000원\n(구름상사인건비)'; HN='2026.12.30 07:35:20\n김밥천국별빛점\n출금 3,100원'; SMS='[Web발신]\n신한카드(1234)승인 홍*동 6,500원(일시불)12/28 14:30 스타벅스별빛점 누적1,234,567원'
AC="const a=Store.addAccount({name:'카카오뱅크',opening:1000000}),b=Store.addAccount({name:'나라사랑카드',opening:100000}),c=Store.addAccount({name:'신한카드',type:'debt',opening:0})"
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def ctx(day='2026-12-30',w=360,h=780,clip=True):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale='ko-KR',**({'permissions':['clipboard-read','clipboard-write']} if clip else {})); c.route('**/accounts.google.com/**',lambda r:r.abort()); p=c.new_page(); p.set_default_timeout(7000); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.clock.set_fixed_time(f'{day}T12:00:00+09:00'); p.goto(URL); p.wait_for_timeout(700); return c,p
    def setup(p,js): p.evaluate("()=>{Store.reset();S=Store.get();closeSheets();"+js+";S=Store.get();S.settings.backupSnooze='2099-01-01';boot()}"); p.wait_for_timeout(200)
    n=lambda p:p.evaluate("()=>Store.get().txs.length"); toast=lambda p:p.inner_text('#toast'); btn=lambda p:p.locator('.sheet').last.locator('[data-x="save"]').inner_text()
    txs=lambda p:p.evaluate("()=>Store.get().txs.map(t=>[t.date,t.kind,t.amount,t.memo,t.categoryId,acctName(t.accountId),t.toAccountId?acctName(t.toAccountId):''])"); rows=lambda p:p.evaluate("()=>[...document.querySelectorAll('.pick')].map(e=>[e.querySelector('.ck').classList.contains('on'),e.querySelector('.ellip').textContent,e.querySelector('small').textContent,e.querySelector('.a').textContent])")
    def paste(p,s): p.evaluate("s=>navigator.clipboard.writeText(s)",s); p.evaluate("()=>closeSheets()"); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(250)
    def save(p): p.locator('.sheet').last.locator('[data-x="save"]').click(); p.wait_for_timeout(250)

    # ---- 은행 이름이 있는 문자와 없는 문자
    c,p=ctx(); setup(p,AC); paste(p,KB+'\n\n'+HN); r=[rows(p),p.locator('#p_from label').all_inner_texts(),p.evaluate("()=>[...document.querySelectorAll('#p_from select')].map(e=>e.value?e.selectedOptions[0].text:'')"),btn(p)]
    check('두 통을 한 화면에',r==[[[True,'구름상사인건비','급여','+150,000원'],[True,'김밥천국별빛점','식비','-3,100원']],['카카오뱅크 1234, 1건','은행 이름이 없는 내역, 1건'],['카카오뱅크',''],'2건 저장'],r)
    save(p); check('계좌를 모르면 묻고 저장하지 않음',n(p)==0 and '어느 계좌인지' in toast(p),toast(p)); p.select_option('#p_a1',label='나라사랑카드'); save(p); r=txs(p); check('두 건 저장',r==[['2026-12-30','expense',3100,'김밥천국별빛점','c_food','나라사랑카드',''],['2026-12-30','income',150000,'구름상사인건비','i_salary','카카오뱅크','']] and p.locator('.sheet').count()==0,r)
    raw=p.evaluate("()=>Store.exportJSON()"); check('문자 원문을 저장하지 않음',not any(x in raw for x in ('홍*동','입금 150','07:35','님(')))
    paste(p,HN.replace('3,100','12,000').replace('07:35','19:20')); r=p.evaluate("()=>document.querySelector('#p_a0').selectedOptions[0].text"); check('한 번 고른 계좌를 다음부터 저절로 고름',r=='나라사랑카드' and p.locator('#p_from .hint').count()==0,r); save(p); check('한 통은 바로 저장',n(p)==3 and txs(p)[-1][5]=='나라사랑카드')
    p.reload(); p.wait_for_timeout(600); paste(p,HN.replace('3,100','700')); check('닫았다 열어도 기억함',p.evaluate("()=>document.querySelector('#p_a0').selectedOptions[0].text")=='나라사랑카드')
    p.evaluate("()=>{closeSheets();Store.updateAccount?0:0;S.accounts.find(a=>a.name==='나라사랑카드').archived=true;Store.save(true)}"); paste(p,HN.replace('3,100','800')); check('숨긴 계좌는 고르지 않고 다시 물음',p.evaluate("()=>document.querySelector('#p_a0').value")==''); p.evaluate("()=>{S.accounts.forEach(a=>a.archived=false);closeSheets()}")

    # ---- 겹침, 두 번 붙임, 취소
    setup(p,AC+";Store.addTx({date:'2026-12-30',accountId:a.id,amount:3100,categoryId:'c_food',memo:'아침'})"); paste(p,HN); r=rows(p); check('이미 적은 기록은 빼 둠',r==[[False,'김밥천국별빛점','식비, 이미 적은 기록 (아침)','-3,100원']],r); p.click('.ck'); check('누르면 다시 넣음',rows(p)[0][0] and btn(p)=='1건 저장')
    paste(p,HN+'\n\n'+HN); r=rows(p); check('같은 금액 두 건이면 하나만 겹침, 두 번 붙은 것도 뺌',[x[0] for x in r]==[False,False] and any('두 번' in x[2] for x in r),r); paste(p,HN+'\n\n'+HN.replace('07:35','18:45')); r=rows(p); check('같은 날 두 번 샀으면 하나는 넣음',sorted(x[0] for x in r)==[False,True],r)
    p.evaluate("()=>{closeSheets();Store.addTx({date:'2026-12-28',accountId:S.accounts[2].id,amount:6500,categoryId:'c_cafe',memo:'스타벅스'});S=Store.get()}"); paste(p,SMS.replace('승인','승인취소')); r=[p.locator('[data-x="del"]').count(),p.input_value('#f_amt'),'취소된 결제' in toast(p)]; check('취소 문자는 적어 둔 결제를 엶',r==[1,'6,500',True],r)
    paste(p,SMS.replace('승인','승인취소').replace('6,500','99,000')); check('모르는 취소는 알리기만',p.locator('#p_list').count()==0 and '취소 문자' in toast(p)); a=SMS.replace('6,500','8,800'); paste(p,a+'\n'+a.replace('승인','승인취소').replace('14:30','15:30')); r=rows(p); check('결제와 취소가 함께 있으면 둘 다 뺌',[x[0] for x in r]==[False,False],r)

    # ---- 겹침을 가리는 규칙: 계좌, 날짜, 문자와 표의 차이
    TB=lambda *r:'\n'.join('\t'.join(x) for x in [['카카오뱅크 거래내역'],['계좌번호','3333-00-0001234'],['거래일시','구분','거래금액','내용'],*r]); COF=['2026.12.30 08:30:00','출금','-4,500','스타벅스별빛점']
    setup(p,AC+";Store.addTx({date:'2026-12-29',accountId:b.id,amount:4500,categoryId:'c_cafe',memo:'스타벅스'});S=Store.get();S.settings.from={}"); paste(p,HN.replace('김밥천국별빛점','스타벅스별빛점').replace('3,100','4,500')); p.select_option('#p_a0',label='나라사랑카드'); check('어제와 같은 커피는 문자에서 겹침이 아님',rows(p)[0][0],rows(p))
    paste(p,TB(COF)); check('다른 계좌에 어제 적은 같은 금액도 겹침이 아님',rows(p)[0][0],rows(p)); setup(p,AC+";Store.addTx({date:'2026-12-29',accountId:a.id,amount:4500,categoryId:'c_etc_e',memo:'모닝'})"); paste(p,TB(COF,['2026.12.28 08:30:00','출금','-900','껌'])); r=rows(p); check('표에서는 날짜를 하루 잘못 적은 기록도 찾음',r[0][0] is False and '모닝' in r[0][2],r)
    setup(p,AC+";Store.addTx({date:'2026-12-30',accountId:b.id,amount:4500,categoryId:'c_etc_e',memo:'복권'})"); paste(p,TB(COF)); r=rows(p); check('다른 계좌의 다른 지출이면 넣되 알려 줌',r==[[True,'스타벅스별빛점','카페·간식, 나라사랑카드에 같은 금액이 있어요','-4,500원']],r); p.select_option('#p_a0',label='나라사랑카드'); r=rows(p); check('계좌를 바꾸면 겹침을 다시 봄',r[0][0] is False and '이미 적은 기록 (복권)' in r[0][2],r); p.click('.ck'); p.select_option('#p_a0',label='카카오뱅크'); p.select_option('#p_a0',label='나라사랑카드'); check('손으로 고른 것은 바꾸지 않음',rows(p)[0][0])
    setup(p,AC+";Store.addTx({date:'2026-12-30',accountId:b.id,amount:4500,categoryId:'c_cafe',memo:'커피'})"); paste(p,TB(COF)); r=rows(p); check('다른 계좌라도 카테고리가 같으면 겹친 것으로 보고 계좌를 알려 줌',r[0][0] is False and '(커피, 나라사랑카드)' in r[0][2],r)

    # ---- 고치기, 이체
    setup(p,AC); T='\n'.join('\t'.join(r) for r in [['카카오뱅크 거래내역'],['성명','홍길동'],['계좌번호','3333-00-0001234'],['거래일시','구분','거래금액','거래 후 잔액','거래구분','내용','메모'],['2026.12.30 10:00:00','출금','-5,000','1','체크카드결제','별빛문방','' ],['2026.12.29 10:00:00','출금','-7,000','1','체크카드결제','별빛문방',''],['2026.12.28 09:00:00','출금','-300,000','1','일반이체','홍길동','옮기기'],['2026.12.27 09:00:00','입금','20,000','1','일반입금','김별빛',''],['2026.12.26 09:00:00','출금','-410,000','1','자동이체','신한카드대금','']]); paste(p,T); r=rows(p)
    check('표를 붙여 넣기: 내 이름과 카드 대금은 이체로',[x[1:3] for x in r]==[['별빛문방','기타 지출'],['별빛문방','기타 지출'],['홍길동','카카오뱅크 → 나라사랑카드, 내 이름'],['김별빛','기타 수입'],['신한카드대금','카카오뱅크 → 신한카드']],r); check('처음 보는 이름을 알려 줌','처음 보는 이름 3건은 기타로' in p.inner_text('.pickall'),p.inner_text('.pickall'))
    p.click('.pick .tx >> nth=0'); p.select_option('#e_cat',label='교육·자기계발'); p.click('[data-x="ok"]'); r=rows(p); check('같은 이름을 함께 바꿈',r[0][2]==r[1][2]=='교육·자기계발' and '같은 이름 1건도' in toast(p),(r[:2],toast(p)))
    p.click('.pick .tx >> nth=3'); p.click('#e_kind [data-k="transfer"]'); p.click('[data-x="ok"]'); check('이체는 계좌를 골라야 함','보낸 계좌를 골라' in toast(p),toast(p)); p.select_option('#e_to',label='나라사랑카드'); p.fill('#e_name','모은 돈'); p.click('[data-x="ok"]'); r=rows(p)[3]; check('들어온 이체는 방향이 반대',r[1:3]==['모은 돈','나라사랑카드 → 카카오뱅크'],r)
    p.click('.pick .tx >> nth=1'); p.fill('#e_amt',''); p.click('[data-x="ok"]'); check('금액을 비우면 알려 줌','금액을 적어' in toast(p)); p.fill('#e_amt','7100'); p.click('[data-x="ok"]'); p.click('[data-x="all"]'); check('모두 빼면 저장할 수 없음',p.locator('[data-x="save"]').last.is_disabled()); p.click('[data-x="all"]'); save(p); r=txs(p)
    check('오래된 것부터 바르게 저장',r==[['2026-12-26','transfer',410000,'신한카드대금',None,'카카오뱅크','신한카드'],['2026-12-27','transfer',20000,'모은 돈',None,'나라사랑카드','카카오뱅크'],['2026-12-28','transfer',300000,'홍길동',None,'카카오뱅크','나라사랑카드'],['2026-12-29','expense',7100,'별빛문방','c_edu','카카오뱅크',''],['2026-12-30','expense',5000,'별빛문방','c_edu','카카오뱅크','']],r); r=p.evaluate("()=>Object.values(Store.balances()).map(b=>b.bal)"); check('잔액',r==[1000000-410000+20000-300000-12100,100000-20000+300000,410000],r)
    paste(p,T); r=rows(p); check('같은 표를 또 넣으면 모두 겹침(고친 금액만 남음)',[x[0] for x in r]==[False,True,False,False,False],r); p.evaluate("()=>closeSheets()")
    paste(p,HN.replace('김밥천국별빛점','별빛문방').replace('3,100','900')+'\n\n'+KB.replace('입금 150,000','출금 50,000').replace('구름상사인건비','홍길동')); r=rows(p); check('전에 고른 카테고리와 이체를 다음에도 씀',sorted(x[2] for x in r)==['교육·자기계발','카카오뱅크 → 나라사랑카드'],r); p.evaluate("()=>closeSheets()")

    # ---- 되돌리기
    p.evaluate("()=>go('inbox')"); check('한꺼번에 넣은 것을 되돌리는 단추','5건' in p.inner_text('#view')); k=n(p); p.evaluate("()=>{Store.addTx({date:'2026-12-30',accountId:S.accounts[0].id,amount:1,categoryId:'c_food',memo:'직접'});render()}"); p.click('[data-act="unbatch"]'); p.locator('.sheet').last.locator('[data-x="yes"]').click(); p.wait_for_timeout(250); check('넣은 것만 지우고 직접 적은 것은 남김',n(p)==1 and k==5 and p.locator('[data-act="unbatch"]').count()==0,n(p))

    # ---- 평가금액을 적은 계좌, 해외, 외화 계좌, 계좌 없음
    setup(p,"const a=Store.addAccount({name:'카카오뱅크',type:'invest',opening:0});Store.addAccount({name:'다른 통장',opening:0});Store.addTx({kind:'transfer',accountId:S.accounts[1]?S.accounts[1].id:a.id,toAccountId:a.id,amount:100000,date:'2026-12-01'});Store.addTx({kind:'valuation',accountId:a.id,amount:500000,date:'2026-12-30'})"); paste(p,KB); save(p); r='이미 평가금액에' in p.locator('.sheet').last.inner_text(); p.locator('.sheet').last.locator('[data-x="y"]').click(); p.wait_for_timeout(250); check('평가금액에 든 돈인지 묻고 두 번 더하지 않음',r and p.evaluate("()=>Object.values(Store.balances())[0].bal")==500000)
    setup(p,AC); O='[Web발신]\n신한체크해외승인 홍*동 USD 12.34 12/29 10:11 NETFLIX.COM'; paste(p,O); r=rows(p); check('환율을 모르는 해외 결제는 금액을 적게 함',r[0][0] is False and '원화 금액' in r[0][2],r); p.click('.ck'); check('넣으려 하면 금액 칸을 엶',p.locator('#e_amt').count()==1); p.evaluate("()=>{closeSheets();Store.setRate?Store.setRate('USD',1400):(S.rates.USD=1400)}"); paste(p,O); r=rows(p); check('환율을 알면 어림해서 채움',r[0][0] and r[0][3]=='-17,276원' and '어림' in r[0][2],r)
    setup(p,"Store.addAccount({name:'달러',currency:'USD',opening:10});Store.addAccount({name:'통장',opening:1000})"); paste(p,HN); check('원화 계좌가 하나면 그것을 고름',p.evaluate("()=>document.querySelector('#p_a0').selectedOptions[0].text")=='통장'); p.select_option('#p_a0',index=0); save(p); check('외화 계좌에는 넣지 않음',n(p)==0 and '원화 계좌' in toast(p),toast(p)); p.evaluate("()=>closeSheets()")

    # ---- 붙여넣기 창, 칸에 바로 붙이기
    setup(p,AC); paste(p,'내일 만나요'); check('내역이 아니면 붙여넣는 칸을 엶',p.locator('#sms_t').count()==1); p.click('[data-x="fill"]'); a=toast(p); p.fill('#sms_t','아무 말'); p.click('[data-x="fill"]'); check('빈 칸과 엉뚱한 글을 알려 줌','붙여 넣어' in a and '금액을 찾지 못' in toast(p)); p.fill('#sms_t',KB+'\n'+HN); p.click('[data-x="fill"]'); p.wait_for_timeout(200); check('칸에 붙여 읽기',len(rows(p))==2)
    for f in ('#f_amt','#f_memo'): p.evaluate("()=>closeSheets()"); p.evaluate("s=>navigator.clipboard.writeText(s)",HN); p.click('#fab'); p.focus(f); p.keyboard.press('Control+v'); p.wait_for_timeout(200); check('금액·메모 칸에 바로 붙여도 알아봄 '+f,p.locator('.pick').count()==1)
    p.evaluate("()=>{closeSheets();navigator.clipboard.writeText('점심 김밥 12개')}"); p.click('#fab'); p.focus('#f_memo'); p.keyboard.press('Control+v'); p.wait_for_timeout(100); check('보통 글은 그대로 붙음',p.input_value('#f_memo')=='점심 김밥 12개'); p.evaluate("()=>closeSheets()")

    # ---- 은행 파일
    def file(name,pw=None):
        p.evaluate("()=>{closeSheets();App.pages=[];go('inbox')}"); p.set_input_files('#bankfile',name if isinstance(name,dict) else F+name)
        if pw: p.wait_for_selector('#pw'); p.fill('#pw',pw); p.click('[data-x="open"]')
        p.wait_for_function("()=>document.querySelector('#p_list')||/읽지 못했|맞지 않아요/.test((document.querySelector('.sheet:last-child')||{}).innerText||'')",timeout=30000); p.wait_for_timeout(80)
    file('kakao.xlsx'); base=rows(p); check('카카오뱅크 모양의 엑셀',len(base)==7 and base[0]==[True,'구름상사인건비','급여','+150,000원'] and base[3][2]=='카카오뱅크 → 나라사랑카드, 내 이름' and p.evaluate("()=>document.querySelector('#p_a0').selectedOptions[0].text")=='카카오뱅크',base)
    for f in ('kakao_lock.xlsx','kakao_std.xlsx'):
        t=time.time(); file(f,'000101'); check('비밀번호가 걸린 엑셀 '+f,rows(p)==base,rows(p)[:2]); check('5초 안에 열림 '+f,time.time()-t<5,time.time()-t); file(f,'999999'); check('틀린 비밀번호를 알려 줌 '+f,'맞지 않아요' in p.locator('.sheet').last.inner_text() and p.locator('#pw').count()==1)
    file('two.csv'); r=rows(p); check('EUC-KR CSV, 출금액과 입금액이 따로',[x[1]+x[3] for x in r]==['구름편의점별빛점-3,100원','별빛상사+100,000원'],r); file('card.xls'); r=rows(p); check('표로 된 .xls, 카드 이름과 취소',[x[0] for x in r]==[True,False] and p.evaluate("()=>document.querySelector('#p_a0').selectedOptions[0].text")=='신한카드',r)
    for nm,buf,say in (('a.pdf',b'%PDF-1.4 abc','PDF'),('b.xlsx',b'PK\x03\x04broken','읽지 못했'),('c.csv','이름,나이\n가,1\n'.encode(),'표를 찾지'),('d.xls',open(F+'kakao_std.xlsx','rb').read().replace('EncryptionInfo'.encode('utf-16le'),'WorkbookOldXls'.encode('utf-16le')),'파일')): file({'name':nm,'mimeType':'application/octet-stream','buffer':buf}); check('읽지 못하는 파일은 까닭을 알려 줌 '+nm,say in p.locator('.sheet').last.inner_text(),p.locator('.sheet').last.inner_text()[:80])
    t=time.time(); file('many_lock.xlsx','000101'); a=time.time()-t; check('600건 파일',p.locator('.pick').count()==600 and a<8,a); t=time.time(); p.select_option('#p_a0',label='카카오뱅크'); save(p); p.wait_for_function("()=>!document.querySelector('.sheet')",timeout=20000); b=time.time()-t; check('600건 저장',n(p)==600 and b<6,(n(p),b)); print('600건: 여는 데 %.1f초, 저장 %.1f초'%(a,b)); file('many_lock.xlsx','000101'); check('다시 넣으면 모두 겹침',p.locator('.ck.on').count()==0,p.locator('.ck.on').count()); p.evaluate("()=>closeSheets()"); t=time.time(); p.click('[data-act="unbatch"]'); p.locator('.sheet').last.locator('[data-x="yes"]').click(); p.wait_for_timeout(300); check('600건 되돌리기',n(p)==0,n(p)); c.close()

    # ---- 화면 크기, 바로 들어오기, 붙여넣기를 막은 휴대폰
    for w,fs in ((320,'xl'),(360,'m'),(360,'xl'),(412,'l'),(768,'m')):
        c,p=ctx(w=w); setup(p,AC+f";S.settings.fs='{fs}'"); paste(p,KB.replace('150,000','123,456,789').replace('구름상사인건비','아주아주 긴 이름을 가진 구름상사 별빛 지점')+'\n\n'+HN); r=p.evaluate("()=>{const s=document.querySelector('.sheet .sp');return [s.scrollWidth<=s.clientWidth,[...document.querySelectorAll('.pick .a')].every(e=>e.getBoundingClientRect().right<=innerWidth-10),[...document.querySelectorAll('.ck')].every(e=>e.getBoundingClientRect().width>=44&&e.getBoundingClientRect().height>=44)]}"); check(f'확인 화면이 넘치지 않고 누르는 자리가 충분함 {w} {fs}',all(r),r); p.click('.pick .tx'); p.wait_for_timeout(150); r=p.evaluate("()=>{const s=[...document.querySelectorAll('.sheet .sp')].pop();return s.scrollWidth<=s.clientWidth}"); check(f'고치기 창이 넘치지 않음 {w} {fs}',r); p.evaluate("()=>{closeSheets();go('inbox')}"); check(f'가져오기 화면이 넘치지 않음 {w} {fs}',p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth")); c.close()
    c,p=ctx(clip=False); setup(p,AC); p.evaluate("()=>Store.flush()"); p.goto('about:blank'); p.goto(URL+'#new'); p.wait_for_timeout(900); r=[p.locator('.rec #f_amt').count(),p.evaluate("()=>location.hash"),p.evaluate("()=>document.activeElement.id")]; check('길게 눌러 지출 적기로 바로 들어옴',r==[1,'','f_amt'],r); p.evaluate("()=>{closeSheets();location.hash='#paste'}"); p.wait_for_timeout(300); check('열려 있을 때 내역 가져오기로',p.locator('[data-act="bankFile"]').count()==1); m=json.load(open(D+'/manifest.webmanifest')); check('홈 화면 바로 가기 목록',[x['url'] for x in m['shortcuts']]==['./index.html#new','./index.html#paste'])
    p.evaluate("()=>{home('cal');Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})}"); p.click('#fab'); p.click('#f_sms'); p.wait_for_timeout(200); p.fill('#sms_t',HN); p.click('[data-x="fill"]'); p.wait_for_timeout(150); check('붙여넣기를 막은 휴대폰에서도 손으로 붙여 읽음',p.locator('.pick').count()==1); c.close()
    c,p=ctx(); setup(p,"Store.addAccount({name:'통장',opening:1000})"); r=[]
    for op in ("txForm({kind:'expense'})","ACTIONS.ruleNew({dataset:{}})"): p.evaluate("()=>{closeSheets();"+op+"}"); p.locator('.sheet').last.get_by_role('button',name='이체',exact=True).click(); r.append(p.evaluate("()=>[...document.querySelectorAll('#f_to,#q_to')].map(e=>[e.value,e.options[0]&&e.options[0].text])"))
    check('계좌가 하나면 옮길 계좌가 없다고 적음',r==[[['','옮길 다른 계좌가 없어요']]]*2,r); c.close()
    c,p=ctx(clip=False); p.evaluate("()=>{Store.reset();boot()}"); p.evaluate("()=>{location.hash='#new'}"); p.wait_for_timeout(200); check('계좌가 없으면 바로 가기를 넘김',p.locator('.rec').count()==0); c.close(); br.close()
check('화면 오류 없음',not errs,errs[:3]); print(f'{ok}/{ok+bad} 통과'); sys.exit(bad>0)
