// Server data Sistem AWB. Tanpa paket tambahan: node server/server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.MBL_PORT || 8790);
const DATA = process.env.MBL_DATA || path.join(__dirname, 'data');
const WEB = path.join(__dirname, '..');
const ASAL = ['https://reizakur.github.io'];
const UMUR_SESI = 12 * 3600e3;

fs.mkdirSync(DATA, { recursive: true });
const sql = new DatabaseSync(path.join(DATA, 'mbl.db'));
sql.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS rec (k TEXT PRIMARY KEY, v TEXT, ver INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS rec_ver ON rec(ver);
  CREATE TABLE IF NOT EXISTS sesi (token TEXT PRIMARY KEY, habis INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS kunci (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT, hash TEXT);`);

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const seq = () => sql.prepare('SELECT COALESCE(MAX(ver),0) n FROM rec').get().n;
class Tolak extends Error { constructor(kode, pesan) { super(pesan); this.kode = kode; } }

function resiBaru() {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  const p = `MBL-${z(d.getFullYear() % 100)}${z(d.getMonth() + 1)}${z(d.getDate())}-`;
  const semua = sql.prepare("SELECT json_extract(v,'$.resi') r FROM rec WHERE k LIKE 'trx:%' AND v IS NOT NULL").all();
  const max = semua.reduce((m, x) => x.r?.startsWith(p) ? Math.max(m, Number(x.r.slice(p.length)) || 0) : m, 0);
  return p + String(max + 1).padStart(3, '0');
}

// Semua perubahan dalam satu permintaan berhasil bersama atau batal bersama.
function simpan(ops) {
  if (!Array.isArray(ops)) throw new Tolak(400, 'Format salah.');
  sql.exec('BEGIN IMMEDIATE');
  try {
    const ver = seq() + 1, hasil = [];
    const ambil = sql.prepare('SELECT ver FROM rec WHERE k=?');
    const tulis = sql.prepare('INSERT INTO rec(k,v,ver) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, ver=excluded.ver');
    const kembar = sql.prepare("SELECT 1 FROM rec WHERE k LIKE 'trx:%' AND k<>? AND v IS NOT NULL AND json_extract(v,'$.resi')=?");
    // Hapus dulu, supaya nomor resi lama boleh dipakai saat memulihkan backup.
    for (const o of [...ops].sort((a, b) => (a.v !== null) - (b.v !== null))) {
      if (typeof o.k !== 'string' || !/^(tarif$|(trx|scan|barang|set):.)/.test(o.k) || !(o.v === null || typeof o.v === 'string')) throw new Tolak(400, 'Format salah.');
      if ((ambil.get(o.k)?.ver ?? 0) !== o.ver) throw new Tolak(409, 'Data ini baru saja diubah dari komputer lain.');
      let v = o.v;
      if (v !== null) {
        let isi;
        try { isi = JSON.parse(v); } catch { throw new Tolak(400, 'Format salah.'); }
        if (o.k.startsWith('trx:')) {
          if (!isi || !Array.isArray(isi.items)) throw new Tolak(400, 'Format resi salah.');
          if (!isi.resi) { isi.resi = resiBaru(); v = JSON.stringify(isi); }
          else if (kembar.get(o.k, isi.resi)) throw new Tolak(409, `Nomor resi ${isi.resi} sudah dipakai.`);
        }
      }
      tulis.run(o.k, v, ver);
      hasil.push({ k: o.k, v, ver });
    }
    sql.exec('COMMIT');
    return hasil;
  } catch (e) { sql.exec('ROLLBACK'); throw e; }
}

const gagal = new Map(); // ip -> { n, sampai }
function login(ip, pw) {
  const now = Date.now();
  for (const [k, x] of gagal) if (x.sampai < now) gagal.delete(k);
  const g = gagal.get(ip) || { n: 0 };
  if (g.n >= 8) throw new Tolak(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  const p = sql.prepare('SELECT salt, hash FROM kunci WHERE id=1').get();
  if (!p) throw new Tolak(503, 'Password belum dibuat. Jalankan atur-password.bat di komputer server.');
  const h = crypto.scryptSync(String(pw ?? '').slice(0, 200), p.salt, 32);
  if (!crypto.timingSafeEqual(h, Buffer.from(p.hash, 'hex'))) {
    gagal.set(ip, { n: g.n + 1, sampai: now + 15 * 60e3 });
    throw new Tolak(401, 'Password salah.');
  }
  gagal.delete(ip);
  const token = crypto.randomBytes(32).toString('hex');
  sql.prepare('DELETE FROM sesi WHERE habis<?').run(now);
  sql.prepare('INSERT INTO sesi VALUES(?,?)').run(sha(token), now + UMUR_SESI);
  return token;
}

const baca = (req, maks) => new Promise((ok, no) => {
  let n = 0; const b = [];
  req.on('data', c => { n += c.length; if (n > maks) { no(new Tolak(413, 'Data terlalu besar.')); req.pause(); } else b.push(c); });
  req.on('end', () => { try { ok(JSON.parse(Buffer.concat(b).toString() || '{}') || {}); } catch { no(new Tolak(400, 'Format salah.')); } });
  req.on('error', no);
});

const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };
const BOLEH = /^\/(index\.html|sistem\.html|[a-z]+\.(js|css)|(assets|data|lib|loginadmin)\/[\w-]+(\.[\w-]+)*)$/;
function berkas(u, res) {
  if (u.endsWith('/')) u += 'index.html';
  // Dibuka langsung dari server ini: pakai alamat yang sama, bukan alamat tunnel.
  if (u === '/data/server.js') { res.writeHead(200, { 'Content-Type': TIPE['.js'] }); return res.end("window.SERVER_MBL = '';\n"); }
  if (!BOLEH.test(u)) { res.writeHead(404); return res.end('Tidak ditemukan'); }
  fs.readFile(path.join(WEB, u), (e, d) => {
    res.writeHead(e ? 404 : 200, { 'Content-Type': TIPE[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(e ? 'Tidak ditemukan' : d);
  });
}

async function api(req, res, url) {
  const rute = `${req.method} ${url.pathname}`;
  if (rute === 'GET /api/cek') return { ok: true };
  if (rute === 'POST /api/login') return { token: login(req.headers['cf-connecting-ip'] || req.socket.remoteAddress, (await baca(req, 2000)).password) };
  const token = sha((req.headers.authorization || '').replace(/^Bearer /, ''));
  if (!sql.prepare('SELECT 1 FROM sesi WHERE token=? AND habis>?').get(token, Date.now())) throw new Tolak(401, 'Silakan login lagi.');
  if (rute === 'POST /api/keluar') { sql.prepare('DELETE FROM sesi WHERE token=?').run(token); return { ok: true }; }
  if (rute === 'GET /api/data') return { rows: sql.prepare('SELECT k,v,ver FROM rec WHERE ver>?').all(Number(url.searchParams.get('sejak')) || 0) };
  if (rute === 'POST /api/simpan') return { rows: simpan((await baca(req, 30e6)).ops) };
  throw new Tolak(404, 'Tidak ditemukan.');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) return berkas(url.pathname, res);
  if (ASAL.includes(req.headers.origin)) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let kode = 200, isi;
  try { isi = await api(req, res, url); }
  catch (e) {
    kode = e.kode || 500; isi = { pesan: e.kode ? e.message : 'Kesalahan di server.' };
    if (!e.kode) console.error(new Date().toISOString(), e);
  }
  res.writeHead(kode, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(isi));
});

function backup() {
  const dir = path.join(DATA, 'backup'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `mbl-${new Date().toISOString().slice(0, 10)}.db`);
  try {
    if (!fs.existsSync(f)) sql.prepare('VACUUM INTO ?').run(f);
    for (const x of fs.readdirSync(dir).filter(x => /^mbl-\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -30)) fs.unlinkSync(path.join(dir, x));
  } catch (e) { console.error('Backup gagal:', e.message); }
}

server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} sudah dipakai. Server mungkin sudah jalan.` : e); process.exit(1); });
// Hanya komputer ini; akses luar lewat tunnel.
server.listen(PORT, '127.0.0.1', () => { console.log(`Server MBL jalan di http://127.0.0.1:${PORT}/`); backup(); setInterval(backup, 3600e3); });
