// Sinkron data dengan server. Data dipecah per catatan supaya antar komputer tidak saling menimpa.
const API = window.SERVER_MBL || '';
const keLogin = () => { sessionStorage.removeItem('mbl-token'); location.replace('loginadmin/index.html'); };
async function api(jalur, isi) {
  let r;
  try {
    r = await fetch(API + jalur, {
      method: isi ? 'POST' : 'GET', body: isi && JSON.stringify(isi), signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + sessionStorage.getItem('mbl-token'), ...(isi && { 'Content-Type': 'application/json' }) }
    });
  } catch { throw new Error('Server tidak bisa dihubungi. Pastikan komputer server menyala dan internet tersambung.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { keLogin(); throw new Error('Silakan login lagi.'); }
  if (!r.ok) throw new Error(d.pesan || 'Server bermasalah.');
  return d;
}
async function keluar() { try { await api('/api/keluar', {}); } catch {} keLogin(); }

const kunciScan = x => `scan:${x.waktu}|${x.kode}`;
function pecah(d) {
  const m = new Map([['tarif', JSON.stringify(d.tarif)]]);
  for (const t of d.trx) m.set('trx:' + t.id, JSON.stringify(t));
  for (const x of d.scan) m.set(kunciScan(x), JSON.stringify(x));
  for (const [k, v] of Object.entries(d.barang)) m.set('barang:' + k, JSON.stringify(v));
  for (const [k, v] of Object.entries(d.set)) m.set('set:' + k, JSON.stringify(v));
  return m;
}
function rakit(m) {
  const d = structuredClone(AWAL);
  for (const [k, v] of m) {
    if (v === null || v === undefined) continue;
    const i = k.indexOf(':'), jenis = i < 0 ? k : k.slice(0, i), isi = JSON.parse(v);
    if (jenis === 'tarif') d.tarif = isi;
    else if (jenis === 'trx' || jenis === 'scan') d[jenis].push(isi);
    else d[jenis][k.slice(i + 1)] = isi;
  }
  const turun = f => (a, b) => f(a) < f(b) ? 1 : f(a) > f(b) ? -1 : 0;
  d.trx.sort(turun(t => t.id)); d.scan.sort(turun(x => x.waktu));
  return d;
}

const bayang = new Map(); // isi terakhir dari server: k -> { v, ver }
let sejak = 0, antre = Promise.resolve(), segarkan = null;
const versi = k => bayang.get(k)?.ver ?? 0;

function terima(rows, terkirim) {
  if (!rows.length) return;
  const m = pecah(db);
  for (const { k, v, ver } of rows) {
    const lokal = m.get(k) ?? null, lama = bayang.get(k)?.v ?? null;
    if (ver < versi(k)) continue;
    bayang.set(k, { v, ver });
    // Perubahan lokal yang belum terkirim tidak ditimpa.
    if (lokal === lama || lama === null && !terkirim || terkirim && lokal === terkirim.get(k)) m.set(k, v);
  }
  db = rakit(m);
}
const urut = f => { const p = antre.then(f); antre = p.catch(() => {}); return p; };
const tarik = () => urut(async () => {
  const { rows } = await api('/api/data?sejak=' + sejak);
  terima(rows);
  for (const r of rows) sejak = Math.max(sejak, r.ver);
  return rows.length;
});

// Kirim semua yang berubah. Bila gagal, data dikembalikan ke isi server.
const simpan = () => urut(async () => {
  const kini = pecah(db), awal = pecah(AWAL), ops = [];
  for (const [k, v] of kini) {
    const b = bayang.get(k);
    if (b ? b.v !== v : awal.get(k) !== v) ops.push({ k, v, ver: versi(k) });
  }
  for (const [k, b] of bayang) if (b.v !== null && !kini.has(k)) ops.push({ k, v: null, ver: b.ver });
  if (!ops.length) return true;
  try {
    // "sejak" tidak dimajukan di sini: perubahan komputer lain di antaranya harus tetap terambil.
    terima((await api('/api/simpan', { ops })).rows, new Map(ops.map(o => [o.k, o.v])));
    return true;
  } catch (e) {
    db = rakit(new Map([...bayang].map(([k, b]) => [k, b.v])));
    alert('Gagal menyimpan: ' + e.message);
    return false;
  }
}).then(ok => { if (!ok) tarik().catch(() => {}).then(() => segarkan?.()); return ok; });

setInterval(() => { if (!document.hidden && sejak >= 0) tarik().then(n => { if (n) segarkan?.(); }).catch(() => {}); }, 10000);
