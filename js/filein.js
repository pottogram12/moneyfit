/* ===== 은행 파일 읽기 — 외부 라이브러리 없음 =====
   거래내역 파일(.xlsx, 비밀번호가 걸린 .xlsx, 옛 엑셀 .xls, .csv, 표로 된 .xls)을 줄과 칸으로 바꾼다. 휴대폰 안에서만 읽고 파일을 저장하지 않는다 */
const FileIn = (() => {
  const LIMIT = 20e6, err = code => Object.assign(new Error(code), { code }), dec = new TextDecoder();
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  /* ---------- 압축(zip) ---------- */
  async function inflate(u8, size) {
    if (typeof DecompressionStream === 'undefined') throw err('old');
    const r = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > LIMIT * 5) throw err('big'); parts.push(value); }
    const out = new Uint8Array(n); let at = 0; parts.forEach(p => { out.set(p, at); at += p.length; }); return out;
  }
  function entries(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = u8.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw err('bad'); const list = {}; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      if (v.getUint32(p, true) !== 0x02014b50) throw err('bad');
      const nl = v.getUint16(p + 28, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/').replace(/^\//, '');
      list[name] = { how: v.getUint16(p + 10, true), zip: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) };
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = list[name] || list[Object.keys(list).find(k => k.toLowerCase() === name.toLowerCase())]; if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u8.subarray(s, s + f.zip);
      return dec.decode(f.how === 0 ? raw : await inflate(raw, f.size));
    };
  }

  /* ---------- 엑셀(.xlsx) ---------- */
  const xml = s => new DOMParser().parseFromString(s, 'application/xml'), tag = (n, t) => Array.from(n.getElementsByTagNameNS('*', t));
  const colOf = ref => { let n = 0; for (const c of ref.replace(/\d+$/, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  async function sheets(u8) {
    const get = entries(u8), book = await get('xl/workbook.xml'); if (!book) throw err('bad');
    const words = await get('xl/sharedStrings.xml'), text = n => tag(n, 't').filter(t => !t.closest || !t.closest('rPh')).map(t => t.textContent).join(''), shared = words ? tag(xml(words), 'si').map(text) : [];
    const links = {}, rels = await get('xl/_rels/workbook.xml.rels'); if (rels) tag(xml(rels), 'Relationship').forEach(r => { links[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
    const out = [];
    for (const s of tag(xml(book), 'sheet')) {
      const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'), body = await get(links[id] || `xl/worksheets/sheet${out.length + 1}.xml`); if (!body) continue;
      const rows = [];
      tag(xml(body), 'row').forEach(r => {
        const row = []; let k = 0;
        tag(r, 'c').forEach(c => { const ref = c.getAttribute('r'), i = ref ? colOf(ref) : k; k = i + 1; if (i > 200) return; const t = c.getAttribute('t'), v = tag(c, 'v')[0]; row[i] = t === 's' ? shared[+(v ? v.textContent : -1)] || '' : t === 'inlineStr' ? text(c) : v ? v.textContent : ''; });
        rows.push(Array.from(row, x => (x == null ? '' : String(x).trim())));
      });
      out.push({ name: s.getAttribute('name') || '', rows });
    }
    return out;
  }

  /* ---------- 비밀번호가 걸린 엑셀 (ECMA-376) ----------
     바깥은 옛 오피스 파일(CFB) 상자이고, 그 안에 암호 정보와 잠긴 .xlsx가 들어 있다 */
  function box(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), S = 1 << v.getUint16(30, true), M = 1 << v.getUint16(32, true), cut = v.getUint32(56, true), at = n => (n + 1) * S, END = 0xFFFFFFFA;
    const fats = []; for (let i = 0; i < 109; i++) { const x = v.getUint32(76 + i * 4, true); if (x < END) fats.push(x); }
    for (let n = v.getUint32(68, true), k = 0; n < END && k < 1000; k++) { for (let i = 0; i < S / 4 - 1; i++) { const x = v.getUint32(at(n) + i * 4, true); if (x < END) fats.push(x); } n = v.getUint32(at(n) + S - 4, true); }
    const next = n => v.getUint32(at(fats[Math.floor(n / (S / 4))]) + (n % (S / 4)) * 4, true);
    const chain = n => { const parts = []; for (let k = 0; n < END && k < 1e6; k++) { parts.push(u8.subarray(at(n), at(n) + S)); n = next(n); } const o = new Uint8Array(parts.length * S); parts.forEach((p, i) => o.set(p, i * S)); return o; };
    const dir = chain(v.getUint32(48, true)), d = new DataView(dir.buffer), files = {}; let mini = null;
    for (let p = 0; p + 128 <= dir.length; p += 128) { const nl = d.getUint16(p + 64, true); if (nl < 2) continue; const name = new TextDecoder('utf-16le').decode(dir.subarray(p, p + nl - 2)), f = { kind: dir[p + 66], start: d.getUint32(p + 116, true), size: d.getUint32(p + 120, true) }; if (f.kind === 5) mini = f; else files[name] = f; }
    const mfat = v.getUint32(60, true) < END ? new DataView(chain(v.getUint32(60, true)).buffer) : null, pool = mini && mini.start < END ? chain(mini.start) : null;
    return { has: n => !!files[n], get: n => { const f = files[n]; if (!f) return null; if (f.size >= cut || !mfat || !pool) return chain(f.start).slice(0, f.size); const o = new Uint8Array(Math.ceil(f.size / M) * M); for (let s = f.start, i = 0; s < END && i * M < f.size; i++) { o.set(pool.subarray(s * M, s * M + M), i * M); s = mfat.getUint32(s * 4, true); } return o.slice(0, f.size); } };
  }
  const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; a.forEach(x => { o.set(x, at); at += x.length; }); return o; };
  const le = n => new Uint8Array([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255]), wide = s => { const o = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o[i * 2] = c & 255; o[i * 2 + 1] = c >> 8; } return o; };
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), fit = (u8, n, pad) => { const o = new Uint8Array(n).fill(pad); o.set(u8.subarray(0, n)); return o; };

  /* 비밀번호를 5만~10만 번 섞어 열쇠를 만든다. 브라우저의 digest는 한 번마다 기다려야 해서 느리므로, 많이 쓰는 두 가지는 직접 계산한다 */
  function sha1(m) {
    const n = m.length, N = (n + 72 >> 6) << 4, w = new Int32Array(N), W = new Int32Array(80); for (let i = 0; i < n; i++) w[i >> 2] |= m[i] << 24 - (i & 3) * 8; w[n >> 2] |= 0x80 << 24 - (n & 3) * 8; w[N - 1] = n * 8;
    let a0 = 0x67452301, b0 = 0xEFCDAB89 | 0, c0 = 0x98BADCFE | 0, d0 = 0x10325476, e0 = 0xC3D2E1F0 | 0;
    for (let p = 0; p < N; p += 16) {
      let a = a0, b = b0, c = c0, d = d0, e = e0;
      for (let i = 0; i < 80; i++) { if (i < 16) W[i] = w[p + i]; else { const x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16]; W[i] = x << 1 | x >>> 31; } const f = i < 20 ? (b & c | ~b & d) + 0x5A827999 : i < 40 ? (b ^ c ^ d) + 0x6ED9EBA1 : i < 60 ? (b & c | b & d | c & d) + 0x8F1BBCDC : (b ^ c ^ d) + 0xCA62C1D6, t = (a << 5 | a >>> 27) + f + e + W[i] | 0; e = d; d = c; c = b << 30 | b >>> 2; b = a; a = t; }
      a0 = a0 + a | 0; b0 = b0 + b | 0; c0 = c0 + c | 0; d0 = d0 + d | 0; e0 = e0 + e | 0;
    }
    const o = new Uint8Array(20); [a0, b0, c0, d0, e0].forEach((x, i) => { o[i * 4] = x >>> 24; o[i * 4 + 1] = x >>> 16; o[i * 4 + 2] = x >>> 8; o[i * 4 + 3] = x; }); return o;
  }
  const digest = name => { const s = String(name).toUpperCase().replace(/^SHA-?/, ''), W = { 1: 'SHA-1', 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' }[s]; if (!W) throw err('lock'); return s === '1' ? async m => sha1(m) : async m => new Uint8Array(await crypto.subtle.digest(W, m)); };
  async function spin(H, name, first, n) {
    if (/^SHA-?1$/i.test(name)) { let h = sha1(first); for (let i = 0; i < n; i++) h = sha1(join(le(i), h)); return h; }
    let h = await H(first); const m = new Uint8Array(4 + h.length); for (let i = 0; i < n; i++) { m[0] = i; m[1] = i >>> 8; m[2] = i >>> 16; m[3] = i >>> 24; m.set(h, 4); h = await H(m); } return h;
  }
  // 채움 없이 잠긴 CBC. 브라우저는 채움을 요구하므로, 이어 붙이면 채움이 되는 조각을 만들어 뒤에 붙인다
  async function cbc(key, iv, data) {
    const k = await crypto.subtle.importKey('raw', key, 'AES-CBC', false, ['encrypt', 'decrypt']), tail = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: data.length ? data.slice(-16) : iv }, k, new Uint8Array(0)));
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, k, join(data, tail)));
  }
  async function ecb(key, data) { const o = await cbc(key, new Uint8Array(16), data); for (let i = 16; i < o.length; i++) o[i] ^= data[i - 16]; return o; }
  async function unlock(u8, password) {
    const b = box(u8), info = b.get('EncryptionInfo'), pack = b.get('EncryptedPackage'); if (!info || !pack) { const old = b.get('Workbook') || b.get('Book'); if (!old) throw err('bad'); return { sheets: biff(old) }; }
    if (!password) throw err('password'); if (!crypto.subtle) throw err('old');
    const v = new DataView(info.buffer, info.byteOffset, info.byteLength), major = v.getUint16(0, true), minor = v.getUint16(2, true), pw = wide(password), size = new DataView(pack.buffer, pack.byteOffset).getUint32(0, true), data = pack.subarray(8), whole = data.subarray(0, data.length - data.length % 16);
    if (major === 4 && minor === 4) {
      const x = xml(dec.decode(info.subarray(8))), kd = tag(x, 'keyData')[0], ek = tag(x, 'encryptedKey')[0], at = (n, a) => n.getAttribute(a), H = digest(at(ek, 'hashAlgorithm')), salt = b64(at(ek, 'saltValue')), bits = +at(ek, 'keyBits') / 8, bs = +at(ek, 'blockSize');
      if (at(ek, 'cipherAlgorithm') !== 'AES' || !/CBC/.test(at(ek, 'cipherChaining'))) throw err('lock');
      const h = await spin(H, at(ek, 'hashAlgorithm'), join(salt, pw), +at(ek, 'spinCount')), key = async t => fit(await H(join(h, new Uint8Array(t))), bits, 0x36), iv = fit(salt, bs, 0x36);
      const input = await cbc(await key([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79]), iv, b64(at(ek, 'encryptedVerifierHashInput'))), mark = await cbc(await key([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e]), iv, b64(at(ek, 'encryptedVerifierHashValue'))), n = +at(ek, 'hashSize');
      if (!same(await H(input.slice(0, +at(ek, 'saltSize'))), mark.slice(0, n))) throw err('wrong');
      const secret = (await cbc(await key([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6]), iv, b64(at(ek, 'encryptedKeyValue')))).slice(0, bits), H2 = digest(at(kd, 'hashAlgorithm')), s2 = b64(at(kd, 'saltValue')), out = new Uint8Array(whole.length);
      for (let i = 0; i * 4096 < whole.length; i++) out.set(await cbc(secret, fit(await H2(join(s2, le(i))), +at(kd, 'blockSize'), 0x36), whole.subarray(i * 4096, i * 4096 + 4096)), i * 4096);
      return out.slice(0, size);
    }
    if ((major === 2 || major === 3 || major === 4) && minor === 2) {
      const hs = v.getUint32(8, true), bits = v.getUint32(12 + 16, true) / 8, p = 12 + hs, n = v.getUint32(p, true), salt = info.slice(p + 4, p + 4 + n), check = info.slice(p + 4 + n, p + 20 + n), mark = info.slice(p + 24 + n, p + 56 + n);
      const h = sha1(join(await spin(null, 'SHA1', join(salt, pw), 50000), le(0))), mix = c => { const o = new Uint8Array(64).fill(c); h.forEach((x, i) => { o[i] ^= x; }); return sha1(o); }, key = join(mix(0x36), mix(0x5c)).slice(0, bits);
      if (!same(sha1((await ecb(key, check)).slice(0, 16)), (await ecb(key, mark)).slice(0, 20))) throw err('wrong');
      return (await ecb(key, whole)).slice(0, size);
    }
    throw err('lock');
  }

  /* ---------- 옛 엑셀(.xls) ----------
     값이 든 칸만 읽는다. 기록은 [종류 2바이트][길이 2바이트][내용]이 이어진 것이고, 글자는 앞쪽의 글자 표(SST)에 모여 있다 */
  function biff(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true), wide16 = new TextDecoder('utf-16le'), kor = new TextDecoder('euc-kr');
    const old = u16(4) < 0x600, low = (p, n) => { if (old) return kor.decode(u8.subarray(p, p + n)); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(u8[p + i]); return s; };
    const words = [], list = [], num = x => String(+x.toPrecision(15)), rk = n => { let x; if (n & 2) x = n >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setInt32(4, n & -4, true); x = b.getFloat64(0, true); } return num(n & 1 ? x / 100 : x); };
    const str = (p, n) => (old ? low(p, n) : u8[p] & 1 ? wide16.decode(u8.subarray(p + 1, p + 1 + n * 2)) : low(p + 1, n));
    // 글자 표는 한 기록이 8,224바이트를 넘으면 이어지는 기록(0x3C)으로 나뉜다. 글자 중간에서 나뉘면 새 조각의 첫 바이트가 글자 폭을 다시 알려 준다
    function sst(parts) {
      let k = 0, p = parts[0][0] + 8, end = parts[0][1]; const total = u32(parts[0][0] + 4), room = () => { while (p >= end && k + 1 < parts.length) { k++; [p, end] = parts[k]; } };
      const skip = n => { while (n > 0) { room(); const m = Math.min(n, end - p); if (m <= 0) return; p += m; n -= m; } };
      for (let i = 0; i < total; i++) {
        room(); if (p + 3 > end) break; let n = u16(p), f = u8[p + 2], s = ''; p += 3; let runs = 0, ext = 0; if (f & 8) { runs = u16(p); p += 2; } if (f & 4) { ext = u32(p); p += 4; }
        while (n > 0) { if (p >= end) { if (k + 1 >= parts.length) break; k++; [p, end] = parts[k]; f = f & ~1 | u8[p] & 1; p++; } const w = f & 1 ? 2 : 1, m = Math.min(n, Math.floor((end - p) / w)); if (m <= 0) break; s += w === 2 ? wide16.decode(u8.subarray(p, p + m * 2)) : low(p, m); p += m * w; n -= m; }
        words.push(s); skip(runs * 4 + ext);
      }
    }
    let p = 0; const books = [];
    while (p + 4 <= u8.length) {
      const t = u16(p), n = u16(p + 2), d = p + 4; p = d + n; if (t === 0x2F) throw err('lock');
      if (t === 0x85) books.push({ at: u32(d), kind: u8[d + 5], name: old ? low(d + 7, u8[d + 6]) : str(d + 7, u8[d + 6]) });
      else if (t === 0xFC) { const parts = [[d, d + n]]; while (p + 4 <= u8.length && u16(p) === 0x3C) { parts.push([p + 4, p + 4 + u16(p + 2)]); p += 4 + u16(p + 2); } sst(parts); }
      else if (t === 0x0A) break;
    }
    books.filter(b => b.kind === 0 && b.at < u8.length).forEach(b => {
      const rows = [], put = (r, c, x) => { if (c > 200 || r > 65535) return; (rows[r] = rows[r] || [])[c] = String(x).trim(); }; let q = b.at, depth = 0, wait = null;
      while (q + 4 <= u8.length) {
        const t = u16(q), n = u16(q + 2), d = q + 4; q = d + n;
        if (t === 0x809) depth++; else if (t === 0x0A) { if (--depth <= 0) break; } else if (depth !== 1) continue;
        else if (t === 0xFD) put(u16(d), u16(d + 2), words[u32(d + 6)] || ''); else if (t === 0x204 || t === 0xD6) put(u16(d), u16(d + 2), str(d + 8, u16(d + 6)));
        else if (t === 0x203) put(u16(d), u16(d + 2), num(v.getFloat64(d + 6, true))); else if (t === 0x27E) put(u16(d), u16(d + 2), rk(v.getInt32(d + 6, true)));
        else if (t === 0xBD) for (let i = 0; i * 6 + 10 <= n; i++) put(u16(d), u16(d + 2) + i, rk(v.getInt32(d + 6 + i * 6, true)));
        else if (t === 0x06) { if (u16(d + 12) === 0xFFFF) wait = u8[d + 6] === 0 ? [u16(d), u16(d + 2)] : null; else put(u16(d), u16(d + 2), num(v.getFloat64(d + 6, true))); }
        else if (t === 0x207 && wait) { put(wait[0], wait[1], str(d + 2, u16(d))); wait = null; }
      }
      list.push({ name: b.name, rows: Array.from(rows, r => Array.from(r || [], x => (x == null ? '' : x))) });
    });
    return list;
  }

  /* ---------- 파일 종류 알아보기 ---------- */
  function words(u8) { if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8); try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { return new TextDecoder('euc-kr').decode(u8); } }
  function html(s) { const d = new DOMParser().parseFromString(s, 'text/html'); return Array.from(d.querySelectorAll('table')).filter(t => !t.querySelector('table')).map(t => { const g = []; Array.from(t.rows).forEach((r, y) => { const row = g[y] = g[y] || []; let x = 0; Array.from(r.cells).forEach(c => { while (row[x] !== undefined) x++; const s = c.textContent.replace(/\s+/g, ' ').trim(), w = Math.min(50, Math.max(1, c.colSpan)), h = Math.min(20, Math.max(1, c.rowSpan)); for (let i = 0; i < h; i++) { const to = g[y + i] = g[y + i] || []; for (let k = 0; k < w; k++) to[x + k] = i || !k ? (k ? '' : s) : ''; } x += w; }); }); return { name: '', rows: g.slice(0, t.rows.length).map(r => Array.from(r, x => (x === undefined ? '' : x))) }; }); }      // 합친 칸은 아래 줄에도 같은 값이 있는 것으로 본다
  // 표들을 돌려준다: [{ name, rows }]. 비밀번호가 필요하면 'password', 틀리면 'wrong' 오류를 낸다
  async function read(file, password) {
    if (file.size > LIMIT) throw err('big');
    let u8 = new Uint8Array(await file.arrayBuffer()); if (!u8.length) throw err('bad');
    if (u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) { const x = await unlock(u8, password); if (x.sheets) return x.sheets; u8 = x; }
    if (u8[0] === 0x50 && u8[1] === 0x4b) return sheets(u8);
    if (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44) throw err('pdf');
    const s = words(u8); if (/<table[\s>]/i.test(s)) return html(s.replace(/^[^<]*/, ''));
    return [{ name: '', text: s }];
  }
  return { read, _sha1: sha1 };
})();
