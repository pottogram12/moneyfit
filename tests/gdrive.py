"""구글 드라이브 백업 테스트. 진짜 구글 대신 문서대로 답하는 가짜 드라이브를 쓴다 (진짜 로그인 창은 확인하지 못한다).
사용법: python3 tests/gdrive.py [앱 폴더]"""
import sys, os, json, re, gzip, threading, http.server, urllib.parse
from playwright.sync_api import sync_playwright; from through import through
D = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=D, **k)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://localhost:{srv.server_port}/index.html'
R = []
def check(n, ok, info=''): R.append((n, bool(ok))); print(('PASS ' if ok else 'FAIL ') + n, '' if ok else info, flush=True)
GSI = """window.google={accounts:{oauth2:{initTokenClient(c){window.GCFG=c;return{requestAccessToken(){window.GN=(window.GN||0)+1;const m=window.GMODE||'ok';setTimeout(()=>{
  if(m==='closed'||m==='popup')c.error_callback({type:m==='popup'?'popup_failed_to_open':'popup_closed'});else if(m==='denied')c.callback({error:'access_denied'});else if(m==='partial')c.callback({access_token:'T1',expires_in:3599,scope:'openid'});else c.callback({access_token:'T'+window.GN,expires_in:window.GEXP||3599,scope:'openid https://www.googleapis.com/auth/drive.appdata',token_type:'Bearer'})},30)}}},revoke(t,d){window.GREV=t;d({successful:true})}}}};"""
class Cloud:
    def __init__(s): s.files = {}; s.n = 0; s.mode = None; s.log = []; s.up = {}; s.badsize = False
    def handle(s, route):
        q = route.request; u = urllib.parse.urlparse(q.url); qs = dict(urllib.parse.parse_qsl(u.query)); cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location'}
        def out(code, body=b'', h={}): route.fulfill(status=code, headers={**cors, 'Content-Type': 'application/json', **h}, body=body if isinstance(body, (bytes, str)) else json.dumps(body))
        if q.method == 'OPTIONS': out(204); return
        s.log.append((q.method, u.path, qs))
        if s.mode == 'offline': route.abort('internetdisconnected'); return
        if not re.fullmatch(r'Bearer T\d+', q.headers.get('authorization', '')) or s.mode == '401': s.mode = None; out(401, {'error': {'errors': [{'reason': 'authError'}]}}); return
        if s.mode in ('storageQuotaExceeded', 'accessNotConfigured', 'backendError'): out(403 if s.mode != 'backendError' else 500, {'error': {'errors': [{'reason': s.mode}]}}); return
        def add(meta, data):
            assert meta['parents'] == ['appDataFolder']; s.n += 1; i = f'f{s.n}'; s.files[i] = {'id': i, 'name': meta['name'], 'data': data}; out(200, {'id': i, 'size': str(len(data) - (1 if s.badsize else 0))})
        if u.path == '/upload/drive/v3/files' and q.method == 'POST' and qs['uploadType'] == 'multipart':
            cut = re.search(r'boundary=(\S+)', q.headers['content-type']).group(1).encode(); body = q.post_data_buffer; parts = body.split(b'--' + cut); assert parts[0] == b'' and parts[3] == b'--' and len(parts) == 4, len(parts)
            h1, b1 = parts[1].split(b'\r\n\r\n', 1); h2, b2 = parts[2].split(b'\r\n\r\n', 1); assert b'application/json' in h1; add(json.loads(b1), b2[:-2]); return
        if u.path == '/upload/drive/v3/files' and q.method == 'POST' and qs['uploadType'] == 'resumable': s.n += 1; k = f'https://www.googleapis.com/upload/session/{s.n}'; s.up[k] = json.loads(q.post_data); out(200, b'', {'Location': k}); return
        if q.method == 'PUT' and q.url in s.up: add(s.up.pop(q.url), q.post_data_buffer); return
        if u.path == '/drive/v3/files' and q.method == 'GET':
            assert qs['spaces'] == 'appDataFolder'; L = list(s.files.values()); a = int(qs.get('pageToken', 0)); size = 4; page = L[a:a + size]; out(200, {'files': [{'id': f['id'], 'name': f['name'], 'size': str(len(f['data']))} for f in page], **({'nextPageToken': str(a + size)} if a + size < len(L) else {})}); return
        m = re.fullmatch(r'/drive/v3/files/(\w+)', u.path)
        if m and m.group(1) in s.files:
            if q.method == 'DELETE': del s.files[m.group(1)]; out(204); return
            if qs.get('alt') == 'media': out(200, s.files[m.group(1)]['data'], {'Content-Type': 'application/gzip'}); return
        out(404, {'error': {'errors': [{'reason': 'notFound'}]}})
with sync_playwright() as p:
    exe = '/usr/bin/google-chrome'; b = through(p.chromium.launch(executable_path=exe if os.path.exists(exe) else None)); errs = []; cloud = Cloud(); lib = {'ok': True}
    def ctx(when='2027-03-10T12:00:00+09:00', w=390):
        c = b.new_context(viewport={'width': w, 'height': 844}, timezone_id='Asia/Seoul', locale='ko-KR', service_workers='block', has_touch=True); c.on('weberror', lambda e: errs.append(str(e.error)))
        c.route('https://accounts.google.com/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body=GSI) if lib['ok'] else r.abort()); c.route('https://www.googleapis.com/**', cloud.handle)
        pg = c.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=when) if False else pg.clock.set_fixed_time(when); pg.goto(URL); pg.wait_for_selector('#view > *'); return c, pg
    ev = lambda pg, js, *a: pg.evaluate(js, *a); wait = lambda pg, ms=500: pg.wait_for_timeout(ms); toast = lambda pg: pg.inner_text('#toast')
    def sheet(pg, sel): pg.locator('.sheet').last.locator(sel).first.click()
    SNAP = "async()=>{await Store.flush();await Store.refreshOthers();const o={...Store.others(),[Store.book()]:Store.get()};return JSON.stringify(Store.bookList().map(b=>[b.name,o[b.id].accounts,o[b.id].txs,o[b.id].categories,o[b.id].budgets,o[b.id].recurring]))}"
    def page(pg): ev(pg, "()=>{closeSheets();home('cal')}"); pg.click('[data-v="menu"]'); pg.click('[data-v="backup"]'); wait(pg, 200)
    c, pg = ctx(); asked = []; pg.on('request', lambda r: asked.append(r.url) if 'google' in r.url else None); ev(pg, "()=>{const a=Store.addAccount({name:'통장',opening:1000000,openingDate:'2027-01-01'});for(let i=0;i<300;i++)Store.addTx({accountId:a.id,amount:100+i,date:'2027-03-0'+(1+i%9),categoryId:'c_food',memo:'점심 '+i})}"); wait(pg)
    for t in ('cal', 'list', 'budget', 'stats', 'assets'): ev(pg, f"()=>home('{t}')")
    check('백업 화면을 열기 전에는 구글에 아무것도 묻지 않음', not asked, asked); page(pg); check('백업 화면', '마지막 구글 백업' in pg.inner_text('#view') and '없음' in pg.inner_text('#view') and len(asked) == 1, asked)
    pg.click('[data-act="gBackup"]'); wait(pg, 900); f = list(cloud.files.values()); j = json.loads(gzip.decompress(f[0]['data'])) if f else {}; check('구글에 백업', len(f) == 1 and f[0]['name'] == 'moneyfit_20270310-120000_n300_b1.json.gz' and len(j['txs']) == 300 and '백업했어요' in toast(pg) and '3월 10일 12:00' in pg.inner_text('#view'), (f and f[0]['name'], toast(pg)))
    g = ev(pg, "()=>[GCFG.scope,GCFG.client_id.endsWith('.apps.googleusercontent.com'),GN]"); pg.click('[data-act="gBackup"]'); wait(pg, 900); check('전용 공간 권한만 요청하고, 한 시간 안에는 다시 묻지 않음', g[:2] == ['https://www.googleapis.com/auth/drive.appdata', True] and ev(pg, "()=>GN") == 1 and len(cloud.files) == 2, g)
    leak = ev(pg, "()=>new Promise(r=>{const q=indexedDB.open('moneyfit',1);q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').getAll();g.onsuccess=()=>r(JSON.stringify(g.result)+JSON.stringify(localStorage))}})"); check('로그인 열쇠를 저장하지 않음', '"T1"' not in leak and 'Bearer' not in leak)
    # 오류
    was = pg.inner_text('#view')
    for mode, say in (('401', '로그인 시간이 지났어요'), ('storageQuotaExceeded', '공간이 부족해요'), ('accessNotConfigured', '설정이 아직'), ('backendError', '통신하지 못했어요'), ('offline', '인터넷에 연결')):
        cloud.mode = mode; n = len(cloud.files); pg.click('[data-act="gBackup"]'); wait(pg, 700); cloud.mode = None; check(f'실패를 정확히 알림: {mode}', say in toast(pg) and len(cloud.files) == n and pg.inner_text('#view') == was and pg.locator('[data-act="gBackup"]').is_enabled(), toast(pg))
    pg.click('[data-act="gBackup"]'); wait(pg, 900); check('시간이 지나면 다시 로그인해서 이어짐', ev(pg, "()=>GN") == 2 and len(cloud.files) == 3, (ev(pg, "()=>GN"), len(cloud.files)))
    cloud.badsize = True; was = pg.inner_text('#view'); pg.click('[data-act="gBackup"]'); wait(pg, 700); cloud.badsize = False; check('덜 올라간 백업은 성공이라고 하지 않음', '통신하지 못했어요' in toast(pg) and pg.inner_text('#view') == was, toast(pg)); cloud.files = {k: v for k, v in list(cloud.files.items())[:3]}
    for mode, say in (('closed', '닫아서 멈췄어요'), ('denied', '허락하지 않아서'), ('partial', '허락하지 않아서'), ('popup', '팝업을 허용')):
        ev(pg, f"()=>{{location.reload()}}"); wait(pg, 700); page(pg); ev(pg, f"()=>{{window.GMODE='{mode}'}}"); pg.click('[data-act="gBackup"]'); wait(pg, 600); check(f'로그인 문제를 알림: {mode}', say in toast(pg) and len(cloud.files) == 3, toast(pg))
    # 여러 장부, 오래된 백업 정리, 새 휴대폰
    ev(pg, "()=>location.reload()"); wait(pg, 700); ev(pg, "async()=>{await Store.createBook({name:'사업',first:'개인',wood:'walnut',categories:kindCats('biz')});S=Store.get();const a=Store.addAccount({name:'사업 통장',opening:5000000,openingDate:'2027-03-01'});Store.sendTo('main',Store.others().main.accounts[0].id,{accountId:a.id,amount:70000,date:'2027-03-10',rate:1,memo:'생활비'});await Store.flush();boot()}"); page(pg)
    for k in range(12): pg.clock.set_fixed_time(f'2027-03-{11+k}T09:30:00+09:00'); pg.click('[data-act="gBackup"]'); wait(pg, 500)
    names = sorted(f['name'] for f in cloud.files.values()); check('최근 10개만 남김', len(names) == 10 and names[0].startswith('moneyfit_20270313') and names[-1] == 'moneyfit_20270322-093000_n302_b2.json.gz', names); want = ev(pg, SNAP)
    c2, p2 = ctx('2027-04-01T12:00:00+09:00'); p2.click('[data-act="page"][data-v="backup"]'); p2.click('[data-act="gRestore"]'); wait(p2, 900); t = p2.locator('.sheet').inner_text(); check('새 휴대폰에서 백업 목록', p2.locator('.sheet .li').count() == 10 and '3월 22일 09:30' in t and '가장 최근 백업' in t and '장부 2개, 302건' in t, t[:200]); sheet(p2, '.li'); wait(p2, 1500); check('새 휴대폰에서 장부까지 그대로 불러옴', ev(p2, SNAP) == want and '사업' in p2.inner_text('h1'), p2.inner_text('h1')); p2.goto(URL); wait(p2, 700); check('다시 열어도 그대로', ev(p2, SNAP) == want)
    ev(p2, "()=>{Store.addTx({accountId:S.accounts[0].id,amount:1});return Store.flush()}"); page(p2); p2.click('[data-act="gRestore"]'); wait(p2, 900); sheet(p2, '.li:nth-of-type(3)'); wait(p2, 900); t = p2.locator('.sheet').last.inner_text(); check('기록이 있으면 비교해서 보여주고 물어봄', '백업을 불러올까요?' in t and '장부 2개' in t and '백업 파일의 기록이 더 적어요' in t, t); sheet(p2, '[data-x="no"]')
    # 깨진 파일, 큰 파일
    k = next(i for i, f in cloud.files.items() if '20270322' in f['name']); keep = cloud.files[k]['data']; cloud.files[k]['data'] = gzip.compress(b'{"accounts":1}'); before = ev(p2, SNAP); page(p2); p2.click('[data-act="gRestore"]'); wait(p2, 900); sheet(p2, '.li'); wait(p2, 900); check('깨진 백업이면 지금 기록을 건드리지 않음', '깨져 있어요' in toast(p2) and ev(p2, SNAP) == before, toast(p2)); cloud.files[k]['data'] = keep; c2.close()
    ev(pg, "()=>{const o=window.CompressionStream;window.CompressionStream=undefined;window.OCS=o;const a=S.accounts[0].id,x=[];for(let i=0;i<30000;i++)x.push({id:'t_x'+i,date:'2027-03-0'+(1+i%9),kind:'expense',amount:10,currency:'KRW',rate:1,krw:10,accountId:a,toAccountId:null,toAmount:null,categoryId:'c_etc_e',memo:'많은 기록 '+i,createdAt:i});S.txs.push(...x);Store.save(true);return Store.flush()}"); cloud.log.clear(); pg.clock.set_fixed_time('2027-03-25T09:30:00+09:00'); pg.click('[data-act="gBackup"]'); wait(pg, 5000); big = [f for f in cloud.files.values() if '20270325' in f['name']]; check('압축을 못 하는 브라우저의 큰 백업도 나눠 올림', len(big) == 1 and big[0]['name'].endswith('_n30302_b2.json') and any(q.get('uploadType') == 'resumable' for _, _, q in cloud.log) and len(json.loads(big[0]['data'])['txs']) + sum(len(d['txs']) for d in json.loads(big[0]['data'])['books']['data'].values()) == 30302, toast(pg))
    # 알림에서 바로
    pg.clock.set_fixed_time('2027-05-01T09:30:00+09:00'); ev(pg, "()=>{window.CompressionStream=window.OCS;for(let i=0;i<12;i++)Store.addTx({accountId:S.accounts[0].id,amount:5,createdAt:Date.now()});home('cal')}"); wait(pg); t = pg.inner_text('.alert'); n = len(cloud.files); pg.click('.alert [data-act="gBackup"]'); wait(pg, 2500); check('백업 알림에서 바로 구글에 백업', '구글에 백업' in t and any('20270501' in f['name'] for f in cloud.files.values()) and not pg.locator('.alert').count(), (t, toast(pg)))
    # 끊기, 인터넷 없음, 빈 앱
    page(pg); pg.click('[data-act="gForget"]'); sheet(pg, '[data-x="yes"]'); wait(pg, 1200); check('구글 백업 지우고 끊기', not cloud.files and ev(pg, "()=>!!window.GREV") and '없음' in pg.inner_text('#view') and not pg.locator('[data-act="gForget"]').count(), toast(pg)); pg.click('[data-act="gRestore"]'); wait(pg, 900); check('백업이 없으면 없다고 알림', '백업이 없어요' in toast(pg), toast(pg)); c.close()
    lib['ok'] = False; c, pg = ctx(); ev(pg, "()=>Store.addAccount({name:'통장',opening:10})"); page(pg); pg.click('[data-act="gBackup"]'); wait(pg, 600); check('구글에 닿지 못하면 인터넷을 확인하라고 알림', '인터넷' in toast(pg), toast(pg)); lib['ok'] = True; pg.click('[data-act="gBackup"]'); wait(pg, 900); check('인터넷이 돌아오면 바로 됨', len(cloud.files) == 1, toast(pg)); c.close()
    c, pg = ctx(); pg.click('[data-act="page"][data-v="backup"]'); pg.click('[data-act="gBackup"]'); wait(pg, 600); check('빈 앱은 백업하지 않음', '백업할 기록이 없어요' in toast(pg) and len(cloud.files) == 1, toast(pg)); c.close()
    c, pg = ctx(w=360); ev(pg, "()=>loadSample()"); wait(pg); wide = []
    for fs in ('m', 'l', 'xl'):
        ev(pg, f"()=>{{S.settings.fs='{fs}';S.settings.gAt=Date.now()}}"); page(pg); o = ev(pg, "()=>[...document.querySelectorAll('#view *')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.right>innerWidth+1||b.left<-1)}).map(e=>e.className)"); wide += o
    check('백업 화면이 옆으로 넘치지 않음', not wide, wide[:4]); c.close()
    check('화면 오류 없음', not errs, errs[:3]); b.close()
n = [x for x, ok in R if not ok]; print(f'\n{len(R)-len(n)}/{len(R)} 통과'); sys.exit(1 if n else 0)
