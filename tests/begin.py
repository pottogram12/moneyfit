"""2.5.2 화면 테스트: 둘러보고 통장 등록, 은행 고르기, 예산 보기 바꾸기, 새 테마, 그림.
사용법: python3 tests/begin.py <폴더>"""
import sys, os, json, re, threading, http.server, functools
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
    def ctx(day='2027-03-20',w=360,h=780,loc='ko-KR'):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,service_workers='block',timezone_id='Asia/Seoul',locale=loc); p=c.new_page(); p.set_default_timeout(5000); p.on('pageerror',lambda e:errs.append(str(e)[:300]))
        p.clock.install(time=f'{day}T09:00:00+09:00'); p.goto(URL); p.wait_for_function("()=>typeof S!=='undefined'&&S"); p.wait_for_timeout(250); return c,p
    def setup(p,js): p.evaluate("()=>{Store.reset();S=Store.get();closeSheets();"+js+";S=Store.get();S.settings.backupSnooze='2099-01-01';boot()}"); p.wait_for_timeout(150)
    save=lambda p:(p.locator('.sheet').last.locator('[data-x="save"]').click(),p.wait_for_timeout(200)); view=lambda p:p.inner_text('#view'); top=lambda p:p.locator('.sheet').last; title=lambda p:top(p).locator('.sh h2').inner_text()
    acct=lambda p:p.evaluate("()=>S.accounts.map(a=>[a.name,a.bank,a.type])"); wide=lambda p:p.evaluate("()=>document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('.sheet:last-child *')].some(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1})")

    # ---- 시작하기: 등록 창이 뜨지 않고 둘러볼 수 있다
    c,p=ctx(); r=p.locator('.hello .btn,.hello .lnk').all_inner_texts() or p.locator('#view .btn,#view .lnk').all_inner_texts(); check('첫 화면 단추',r==['시작하기','예시로 둘러보기','백업 불러오기'],r)
    p.click('[data-act="begin"]'); p.wait_for_timeout(150); check('시작하기: 등록 창 없이 달력',p.locator('.sheet').count()==0 and p.locator('.days').count()==1 and '편하게 둘러보세요' in view(p))
    r=[]
    for t in ('cal','list','budget','stats','assets'): p.evaluate(f"()=>home('{t}')"); r.append([p.inner_text('#fab'),p.locator('.sheet').count(),p.locator('#view [data-act="addAccount"]').count()])
    check('모든 화면을 둘러볼 수 있고 통장 등록 단추는 하나',all(x==['통장 등록',0,0] for x in r),r)
    p.reload(); p.wait_for_timeout(500); check('다시 열어도 첫 화면으로 돌아가지 않음',p.locator('.days').count()==1 and p.locator('.sheet').count()==0)
    p.evaluate("()=>go('mile')"); p.click('[data-act="goal"]'); a=title(p); p.click('[data-x="no"]'); p.wait_for_timeout(200); b=p.locator('.sheet').count(); check('통장이 없을 때 목표: 이유를 말하고 돌아갈 수 있음',a=='통장이 필요해요' and b==0,(a,b))
    p.evaluate("()=>{home('cal');txForm({kind:'expense'})}"); a=title(p); p.click('[data-x="go"]'); p.fill('#a_name','지갑'); save(p); b=title(p); p.click('[data-x="no"]'); p.wait_for_timeout(200); check('통장이 없을 때 기록: 등록까지 이어짐',a=='통장이 필요해요' and b=='또 다른 통장을 등록할까요?' and acct(p)==[['지갑','','cash']] and p.inner_text('#fab')=='기록',(a,b,acct(p)))
    p.evaluate("()=>{Store.reset();boot()}"); p.wait_for_timeout(200); check('모두 지우면 첫 화면부터',p.locator('.hello').count()==1); c.close()

    # ---- 은행 고르기
    c,p=ctx(); p.click('[data-act="begin"]'); p.click('#fab'); r={}
    for t in ('cash','save','invest','bond','pension','debt','point','estate','other'):
        p.click(f'#a_types [data-t="{t}"]'); r[t]=p.inner_text('#a_bankl') if p.locator('#a_bankbox').is_visible() else None
    check('종류에 맞는 이름표',r=={'cash':'은행','save':'은행','invest':'증권사','bond':'증권사','pension':'증권사','debt':'카드사','point':'페이','estate':None,'other':None},r)
    r=[]
    for t,f in (('cash','KB국민'),('invest','토스증권'),('debt','신한카드'),('point','네이버페이')): p.click(f'#a_types [data-t="{t}"]'); p.click('#a_bank'); p.wait_for_timeout(80); r.append((title(p),top(p).locator('[data-n]').first.inner_text(),wide(p))); p.evaluate("()=>closeSheet()"); p.wait_for_timeout(120)
    check('종류마다 맞는 목록이 먼저',r==[('은행 고르기','KB국민',False),('증권사 고르기','토스증권',False),('카드사 고르기','신한카드',False),('페이 고르기','네이버페이',False)],r)
    p.click('#a_types [data-t="cash"]'); ph=p.get_attribute('#a_name','placeholder'); col=p.evaluate("()=>{const g=(s,ps)=>getComputedStyle(document.querySelector(s),ps).color.match(/\\d+/g).map(Number);return [g('#a_name','::placeholder'),g('#a_bank .none')]}"); check('예시는 예)를 붙여 연한 회색',ph=='예) 생활비 통장' and col==[[163,163,163]]*2,(ph,col))
    p.click('#a_bank'); p.click('[data-n="카카오뱅크"]'); p.wait_for_timeout(150); a=p.inner_text('#a_bank'); p.fill('#a_bal','1000'); save(p); check('은행을 고르고 이름을 비우면 은행 이름으로',a=='카카오뱅크' and acct(p)==[['카카오뱅크','카카오뱅크','cash']],(a,acct(p)))
    p.click('[data-x="yes"]'); p.click('#a_bank'); p.click('[data-n="카카오뱅크"]'); p.wait_for_timeout(150); save(p); check('같은 이름이면 번호를 붙임',acct(p)[1]==['카카오뱅크 2','카카오뱅크','cash'],acct(p))
    p.click('[data-x="yes"]'); p.click('#a_bank'); p.fill('#bk_own','별빛저축은행'); p.click('[data-x="own"]'); p.wait_for_timeout(150); p.fill('#a_name','비상금'); save(p); check('목록에 없으면 직접 적기',acct(p)[2]==['비상금','별빛저축은행','cash'],acct(p))
    p.click('[data-x="yes"]'); p.click('#a_bank'); p.click('[data-n="신한"]'); p.wait_for_timeout(150); p.click('#a_types [data-t="estate"]'); p.fill('#a_name','우리 집'); save(p); p.wait_for_timeout(100); p.evaluate("()=>closeSheets()"); check('부동산으로 바꾸면 은행을 남기지 않음',acct(p)[3]==['우리 집','','estate'],acct(p))
    p.evaluate("()=>accountForm(S.accounts[2].id)"); a=p.inner_text('#a_bank'); p.click('#a_bank'); b=p.input_value('#bk_own'); p.click('[data-x="none"]'); p.wait_for_timeout(150); d=p.inner_text('#a_bank'); save(p); check('고칠 때: 적어 둔 곳이 보이고 비울 수 있음',(a,b,d)==('별빛저축은행','별빛저축은행','고르기') and acct(p)[2][1]=='',(a,b,d,acct(p)))
    p.evaluate("()=>{closeSheets();accountForm(S.accounts[0].id)}"); p.click('#a_bank'); check('고른 곳에 표시',top(p).locator('[data-n][aria-pressed="true"]').all_inner_texts()==['카카오뱅크']); p.go_back(); p.wait_for_timeout(200); check('뒤로 가면 등록 창으로',p.locator('.sheet').count()==1 and p.locator('#a_name').count()==1)
    dup=p.evaluate("()=>{const a=Object.values(PLACES).flat();return a.length-new Set(a).size}"); check('목록에 같은 이름이 없음',dup==0,dup); c.close()
    for w,fs in ((320,'xl'),(360,'l'),(412,'m'),(768,'m')):
        c,p=ctx(w=w); setup(p,"S.settings.begun=true;S.settings.fs='%s'"%fs); p.click('#fab'); p.click('#a_bank'); p.wait_for_timeout(80); cut=p.evaluate("()=>[...document.querySelectorAll('.places button')].filter(b=>b.scrollWidth>b.clientWidth+1||b.getBoundingClientRect().height<48).map(b=>b.textContent)"); check(f'은행 목록이 잘리지 않음 {w} {fs}',not cut and not wide(p),cut); c.close()
    c,p=ctx(loc='en-US'); p.click('[data-act="begin"]'); p.click('#fab'); r=p.evaluate("()=>document.querySelector('#a_bank').tagName"); p.fill('#a_bank','Starlight Bank'); save(p); check('다른 언어: 은행을 직접 적음',r=='INPUT' and acct(p)==[['Starlight Bank','Starlight Bank','cash']],(r,acct(p))); c.close()

    # ---- 붙여 넣은 문자: 이름에 은행이 없어도 고른 은행으로 계좌를 찾는다
    c,p=ctx(); setup(p,"const A=o=>Store.addAccount({opening:0,...o});A({name:'생활비',bank:'카카오뱅크'});A({name:'월급',bank:'KB국민'});A({name:'투자',bank:'우리투자증권',type:'invest'});A({name:'용돈',bank:'신한'});A({name:'모임',bank:'신한'})")
    r=p.evaluate("()=>['카카오뱅크','국민은행','우리은행','신한은행'].map(n=>{const id=Quick.account({who:Quick.bankIn(n)},S.accounts);return id?Store.account(id).name:null})"); check('고른 은행으로 계좌 찾기, 둘이면 묻기',r==['생활비','월급',None,None],r); c.close()

    # ---- 예산: 남은 금액과 지출한 금액을 바꿔 보기
    B="const a=Store.addAccount({name:'통장',opening:900000});const T=(m,c)=>Store.addTx({date:'2027-03-05',accountId:a.id,amount:m,categoryId:c});T(120000,'c_food');T(55000,'c_cafe');T(9000,'c_trans');S=Store.get();Object.assign(S.budgets,{c_food:200000,c_cafe:50000});"
    c,p=ctx(); setup(p,B+"App.tab='budget'"); p.evaluate("()=>home('budget')"); rows=lambda:[x.replace('\n',' ') for x in p.locator('#view .bud').all_inner_texts()]
    a=rows(); t=p.inner_text('.flip'); check('남은 금액 보기: 예산과 남은 금액',a[0]=='식비 80,000원 남음 예산 200,000원' and a[1]=='카페·간식 5,000원 초과 예산 50,000원' and t=='지출 보기',(a,t))
    p.click('.flip'); a=rows(); t=p.inner_text('.flip'); red=p.locator('.bud .a.red').all_inner_texts(); check('지출 보기: 예산과 지출한 금액, 사용률',a[0]=='식비 지출 120,000원 (60%) 예산 200,000원' and a[1]=='카페·간식 지출 55,000원 (110%) 예산 50,000원' and t=='남은 금액 보기' and red==['지출 55,000원 (110%)'],(a,t,red))
    check('예산을 정하지 않은 지출은 금액만',a[2].endswith(' 9,000원') and '예산' not in a[2],a); near=p.evaluate("()=>{const a=document.querySelector('.flip').getBoundingClientRect(),b=document.querySelector('.budset [data-act=budget]').getBoundingClientRect(),s=parseFloat(getComputedStyle(document.querySelector('.flip small')).fontSize);return [Math.abs(a.top+a.height/2-b.top-b.height/2)<2,b.left-a.right<16,a.height>=44,s]}"); check('바꾸기는 고치기 바로 옆에 작은 글씨로',near[:3]==[True]*3 and near[3]<15,near)
    p.reload(); p.wait_for_timeout(500); p.evaluate("()=>home('budget')"); check('고른 보기를 기억함','(60%)' in rows()[0]); p.evaluate("()=>{S.budgets={};render()}"); check('정한 예산이 없으면 단추도 없음',p.locator('.flip').count()==0); c.close()
    for w,fs in ((320,'xl'),(320,'m'),(360,'xl'),(412,'m')):
        c,p=ctx(w=w); setup(p,"const a=Store.addAccount({name:'통장',opening:0});Store.addTx({date:'2027-03-05',accountId:a.id,amount:123456789,categoryId:'c_food'});S=Store.get();Object.assign(S.budgets,{c_food:234567890,c_cafe:5000});S.settings.fs='%s'"%fs); p.evaluate("()=>home('budget')"); r=[]
        for v in ('left','used'): p.evaluate(f"()=>{{S.settings.budView='{v}';render()}}"); r+=p.evaluate("()=>[...document.querySelectorAll('.bud .ellip,.bud .a,.budh h2,.flip small')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth||e.getBoundingClientRect().right>innerWidth-16).map(e=>e.textContent)"); r+=['넓음'] if wide(p) else []
        check(f'예산 줄이 잘리지 않음 {w} {fs}',not r,r); c.close()

    # ---- 예시 글자: 앱의 모든 입력 칸에서 같은 모양과 같은 색
    c,p=ctx(); setup(p,"const A=o=>Store.addAccount({openingDate:'2026-01-01',...o});window.a={cash:A({name:'통장',opening:900000}).id,save:A({name:'예금',type:'save',opening:900000}).id,inv:A({name:'펀드',type:'invest',opening:900000}).id,lot:A({name:'증권',type:'invest',opening:900000}).id,bond:A({name:'채권',type:'bond',opening:900000}).id,est:A({name:'집',type:'estate',opening:900000}).id,debt:A({name:'카드',type:'debt',opening:-90000}).id,pt:A({name:'페이',type:'point',opening:9000}).id,pen:A({name:'연금',type:'pension',opening:9000}).id,oth:A({name:'차',type:'other',opening:9000}).id}")
    OPEN=["txForm({kind:'expense'})","txForm({kind:'income'})","txForm({kind:'transfer'})"]+[f"txForm({{accountId:a.{k}}})" for k in ('save','inv','bond','est','debt','pt','pen','oth')]+["accountForm()","goalForm()","categoryForm()","ruleForm()","bookForm()","budgetForm()","holdForm(a.lot)","buyForm(a.lot)","sellForm(a.inv)","termForm(a.save)","matureForm(a.save)","estForm(a.est)","bondForm(a.bond)","valuationForm(a.inv)","ratesForm()","restartForm()","pasteSheet('')","exportForm()","(txForm({kind:'expense'}),dateSheet(document.querySelector('.sheet input[type=date]')))"]
    GUIDE={'바뀌었으면 적어 주세요','없으면 비워 두기','모르면 비워 두기','적지 않아도 돼요','비워 두면 위 금액과 같아요','정해지지 않았으면 비워 두기'}; eg=set(); odd=[]; col=set(); fail=[]
    for o in OPEN:
        try: r=p.evaluate("()=>{closeSheets();"+o+";const out=[],get=()=>document.querySelectorAll('.sheet [placeholder]').forEach(e=>out.push([e.placeholder.split('\\n')[0],getComputedStyle(e,'::placeholder').color,!!e.closest('.amt')]));get();const s=Sheets[Sheets.length-1];if(s)s.querySelectorAll('.seg button,#a_types button').forEach(b=>{b.click();get()});return out}")
        except Exception as e: fail.append((o,str(e)[:160])); continue
        for t,cl,big in r:
            if not big: col.add(cl)
            if t.startswith('예) '): eg.add(t)
            elif not (big or t in GUIDE or re.match(r'^(약 )?[-\d.,•]*$',t) or t.startswith('평균')): odd.append((o,t))
    check('입력 창을 모두 열어 봄',not fail and len(eg)>=16,(fail,len(eg),sorted(eg))); check('예시는 모두 예)로 시작',not odd,odd[:6]); check('예시 글자색이 모두 같은 연한 회색',col=={'rgb(163, 163, 163)'},col); c.close()

    # ---- 테마와 그림
    c,p=ctx(); r=p.evaluate("()=>[THEMES['단색'].length,THEMES['단색'].some(x=>x[0]==='c-indian'&&x[1]==='인디안 핑크')]"); check('단색 27가지, 인디안 핑크',r==[27,True],r)
    r=p.evaluate("""()=>{const px=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),lab=s=>{const [r,g,b]=px(s),l=Math.cbrt(.4122*r+.5363*g+.0514*b),m=Math.cbrt(.2119*r+.6807*g+.1074*b),n=Math.cbrt(.0883*r+.2817*g+.63*b);return [.2105*l+.7936*m-.0041*n,1.978*l-2.4286*m+.4506*n,.0259*l+.7828*m-.8087*n]},T=THEMES['단색'].map(x=>[x[1],lab(x[2])]),out=[];T.forEach((a,i)=>T.slice(i+1).forEach(b=>{const d=Math.hypot(...a[1].map((v,k)=>v-b[1][k]));if(d<.02)out.push([a[0],b[0],+d.toFixed(3)])}));return out}"""); check('단색끼리 눈으로 구별됨',not r,r)
    r=p.evaluate("""()=>{const bad=[],box=document.body.appendChild(document.createElement('div')),ks=[...new Set([...Object.keys(Icon.NAMES),...Object.values(Icon.ACCT)])];for(const k of ks){box.innerHTML=Icon.pic(k,48);const b=box.querySelector('path').getBBox();if(b.x<.5||b.y<.5||b.x+b.width>23.5||b.y+b.height>23.5||Math.max(b.width,b.height)<12&&k!=='more')bad.push([k,b.x,b.y,b.width,b.height])}box.remove();return [ks.length,bad]}"""); check('그림이 모두 칸 안에 있고 너무 작지 않음',r[0]>100 and not r[1],r)
    setup(p,"const a=Store.addAccount({name:'통장',opening:900000});Store.addTx({date:'2027-03-20',accountId:a.id,amount:1000,categoryId:'c_food'})"); r=[]
    for k in ('c-indian','c-choco','p-moon','birch'): r.append(p.evaluate("k=>{S.settings.wood=k;boot();const e=document.querySelector('.tx .pic'),s=getComputedStyle(e);return [s.fill!=='none'&&s.fill!=='rgb(0, 0, 0)',s.fill!==getComputedStyle(e.parentNode).backgroundColor,Math.round(e.parentNode.getBoundingClientRect().width)]}",k))
    check('그림 안쪽을 테마 색으로 칠함',r==[[True,True,44]]*4,r); c.close()

    # ---- 휴대폰 아래 막대: 열 때 처음 읽는 색이 지난번 테마의 색 (2.5.3)
    c,p=ctx(); p.add_init_script("new MutationObserver((l,o)=>{const m=document.querySelector('meta[name=theme-color]');if(m){window.firstTop=m.content;o.disconnect()}}).observe(document,{childList:true,subtree:true})"); p.reload(); p.wait_for_timeout(400); a=p.evaluate("()=>firstTop")
    setup(p,"Store.addAccount({name:'통장',opening:1000});S=Store.get();S.settings.wood='c-latte'"); p.evaluate("async()=>{Store.save(true);await Store.flush()}"); p.reload(); p.wait_for_timeout(400); r=p.evaluate("()=>[firstTop,document.querySelectorAll('meta[name=theme-color]').length,themeOf('c-latte')[2]]"); check('아래 막대 색이 테마를 따라감',a=='#F5E8D0' and r[0]==r[2] and r[1]==1,(a,r)); c.close()
    # ---- 기록 창의 카테고리는 카테고리 화면과 같은 순서 (2.5.3)
    c,p=ctx(); setup(p,"const a=Store.addAccount({name:'통장',opening:900000});for(let i=0;i<9;i++){Store.addTx({amount:1000,accountId:a.id,categoryId:'c_gift'});Store.addTx({kind:'income',amount:1000,accountId:a.id,categoryId:'i_int'})}"); r=[]
    for k in ('expense','income'):
        p.evaluate(f"()=>{{closeSheets();txForm({{kind:'{k}'}})}}"); more=p.locator('[data-c="__all"]')
        if more.count(): more.click()
        r.append(p.evaluate("k=>{const a=[...document.querySelectorAll('#f_cats [data-c]')].map(b=>b.dataset.c).filter(x=>!x.startsWith('__')),b=S.categories.filter(c=>c.type===k&&c.id!=='i_refund').map(c=>c.id);return [a.join()===b.join(),a.length,document.querySelector('#f_cats .on').dataset.c===b[0]]}",k))
    check('지출과 수입 모두 카테고리 화면과 같은 순서',all(x[0] and x[2] and x[1]>5 for x in r),r); c.close()
    br.close()
check('자바스크립트 오류 없음',not errs,errs[:3]); print(f'2.5.2 화면 {ok}개 통과, {bad}개 실패'); sys.exit(1 if bad else 0)
