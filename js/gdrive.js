/* ===== 구글 드라이브 백업 =====
   서버 없이 구글 로그인 창에서 받은 1시간짜리 열쇠(토큰)로 내 드라이브의 앱 전용 공간(appDataFolder)에만 쓴다.
   열쇠는 메모리에만 두고 저장하지 않는다. 이 공간은 머니핏만 볼 수 있고, 다른 드라이브 파일은 볼 수 없다 */
const Drive = (() => {
  const CLIENT = '758742114754-ufqp31ssj25j2tbkhbdd24se1n64s18h.apps.googleusercontent.com', SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  const LIB = 'https://accounts.google.com/gsi/client', API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', KEEP = 10;
  let token = null, until = 0, loading = null;
  const fail = (code, more) => Object.assign(new Error(code), { code, more });

  // 구글 로그인 코드는 백업 화면을 열 때만 받아 온다
  function ready() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!loading) loading = new Promise((res, rej) => {
      const s = document.createElement('script'), t = setTimeout(() => { loading = null; s.remove(); rej(fail('offline')); }, 15000); s.src = LIB; s.async = true;
      s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); loading = null; s.remove(); rej(fail('offline')); }; document.head.appendChild(s);
    });
    return loading;
  }
  // 단추를 누른 바로 그때 불러야 로그인 창이 막히지 않는다
  async function auth() {
    if (token && Date.now() < until) return token;
    await ready();
    return new Promise((res, rej) => {
      const c = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT, scope: SCOPE, prompt: '',
        callback: r => {
          if (r.error) { rej(fail(r.error === 'access_denied' ? 'denied' : 'auth', r.error)); return; }
          if (!String(r.scope || '').split(' ').includes(SCOPE)) { rej(fail('denied')); return; }
          token = r.access_token; until = Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000; res(token);
        },
        error_callback: e => rej(fail(e && e.type === 'popup_failed_to_open' ? 'popup' : e && e.type === 'popup_closed' ? 'closed' : 'auth', e && e.type)),
      });
      c.requestAccessToken();
    });
  }
  async function call(url, opt = {}) {
    let r; try { r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: `Bearer ${token}` } }); } catch (e) { throw fail('offline'); }
    if (r.ok) return r;
    let why = ''; try { const j = await r.json(); why = ((j.error && j.error.errors && j.error.errors[0]) || {}).reason || ''; } catch (e) { /* 이유가 없을 수도 있다 */ }
    if (r.status === 401) { token = null; throw fail('expired'); }
    throw fail(/quota/i.test(why) && /storage/i.test(why) ? 'full' : /accessNotConfigured|SERVICE_DISABLED/i.test(why) ? 'setup' : r.status === 404 ? 'gone' : 'server', `${r.status} ${why}`);
  }

  // 기록이 많아도 가볍게 올리도록 압축한다. 압축을 못 하는 옛 브라우저에서는 그대로 올린다
  const pipe = (blob, stream) => new Response(blob.stream().pipeThrough(stream)).blob();
  async function pack(text) { const b = new Blob([text], { type: 'application/json' }); return typeof CompressionStream === 'undefined' ? { blob: b, ext: 'json' } : { blob: await pipe(b, new CompressionStream('gzip')), ext: 'json.gz' }; }
  async function unpack(blob) {
    const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer()); if (h[0] !== 0x1f || h[1] !== 0x8b) return blob.text();
    if (typeof DecompressionStream === 'undefined') throw fail('old');
    return (await pipe(blob, new DecompressionStream('gzip'))).text();
  }
  // 파일 이름에 날짜와 건수를 적어 두어, 받지 않고도 목록에서 고를 수 있게 한다: moneyfit_20261228-193005_n1234_b2.json.gz
  const nameOf = (at, n, b, ext) => { const d = new Date(at), p = U.pad; return `moneyfit_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_n${n}_b${b}.${ext}`; };
  function read(f) { const m = /^moneyfit_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)_n(\d+)_b(\d+)\./.exec(f.name || ''); return m ? { id: f.id, date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, key: m.slice(1, 7).join(''), count: +m[7], books: +m[8], size: +f.size || 0 } : null; }
  async function list() {
    const out = []; let page = '';
    do { const j = await (await call(`${API}?spaces=appDataFolder&pageSize=100&fields=nextPageToken,files(id,name,size)${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`)).json(); out.push(...(j.files || [])); page = j.nextPageToken; } while (page && out.length < 1000);
    return out.map(read).filter(Boolean).sort((a, b) => (a.key < b.key ? 1 : -1));
  }
  async function upload(name, blob) {
    const meta = JSON.stringify({ name, parents: ['appDataFolder'] }), type = blob.type || 'application/gzip';
    let r;
    if (blob.size < 4.5e6) {
      const cut = 'moneyfit' + Math.random().toString(36).slice(2), body = new Blob([`--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${cut}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${cut}--`]);
      r = await call(`${UP}?uploadType=multipart&fields=id,size`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${cut}` }, body });
    } else {
      const s = await call(`${UP}?uploadType=resumable&fields=id,size`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type }, body: meta }), to = s.headers.get('Location'); if (!to) throw fail('server', 'location');
      r = await call(to, { method: 'PUT', headers: { 'Content-Type': type }, body: blob });
    }
    const f = await r.json(); if (!f.id || (f.size != null && +f.size !== blob.size)) throw fail('server', 'size'); return f.id;
  }
  // 백업은 덮어쓰지 않고 새로 쌓는다. 올린 것이 확인된 뒤에만 오래된 것을 지운다
  async function backup(text, count, books) {
    await auth(); const { blob, ext } = await pack(text), id = await upload(nameOf(Date.now(), count, books, ext), blob);
    try { const all = await list(); for (const f of all.filter(x => x.id !== id).slice(KEEP - 1)) await call(`${API}/${encodeURIComponent(f.id)}`, { method: 'DELETE' }); } catch (e) { /* 정리는 다음에 해도 된다 */ }
    return id;
  }
  async function files() { await auth(); return list(); }
  async function download(id) { await auth(); return unpack(await (await call(`${API}/${encodeURIComponent(id)}?alt=media`)).blob()); }
  // 드라이브의 백업을 모두 지우고 연결을 끊는다
  async function forget() { await auth(); for (const f of await list()) await call(`${API}/${encodeURIComponent(f.id)}`, { method: 'DELETE' }); await new Promise(res => google.accounts.oauth2.revoke(token, res)); token = null; until = 0; }
  return { ready, auth, backup, files, download, forget, KEEP, SCOPE };
})();
