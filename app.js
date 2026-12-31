const KUNCI = 'mbl-sistem-v1';
const AWAL = {
  set: { agen: 'MITRA BISNIS LOGISTIK CGK', admin: 25000, ppn: 1.1, margin: 0, minKg: 0, printerLabel: 'DT640', printerBiasa: 'Printer biasa (A4)', gudang: 'Gudang Pasar Kemis, RA BST Soewarna', status: 'Diterima, Masuk RA, Berangkat, Sampai, Diambil', rekening: 'Pembayaran ke: (isi nomor rekening di menu Pengaturan)', logo: {} },
  tarif: { maskapai: [], rute: [], sumber: '' },
  trx: [],
  scan: [],
  barang: {}
};
let db = structuredClone(AWAL);
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
let draft, tab = 'buat';

const itemKosong = () => ({ jenis: '', qty: 1, kg: '', p: '', l: '', t: '', ket: '' });
const trxBaru = () => ({
  id: '', resi: '', tanggal: hariIni(), awb: '', asal: 'CGK', tujuan: '', maskapai: '', flight: '', tglTerbang: hariIni(), jam: '',
  pengirim: '', telpPengirim: '', alamatPengirim: '', penerima: '', telpPenerima: '', alamatPenerima: '', komoditi: 'GENERAL', catatan: '',
  items: [itemKosong()], divisor: 5000, modal: 0, tarif: '', admin: db.set.admin, ppn: db.set.ppn, lain: 0, diskon: 0, pakaiSch: true,
  lunas: false, metode: 'Transfer'
});

const inp = (k, label, extra = '') => `<label>${label}<input name="${k}" value="${esc(draft[k])}" ${extra}></label>`;
const opsi = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');

/* ---------- Buat AWB ---------- */
function vBuat() {
  const kota = [...new Map(db.tarif.rute.map(r => [r.kode, r.kota])).entries()];
  view.innerHTML = `
  ${db.tarif.rute.length ? '' : '<div class="card warn">Tarif belum diimpor. Buka menu <b>Tarif</b> lalu pilih file Excel Genco. Tarif tetap bisa diketik manual.</div>'}
  <form id="f" autocomplete="off">
  <div class="card"><h2>${draft.id ? 'Edit ' + esc(draft.resi) : 'Penerbangan'}</h2><div class="grid">
    ${inp('tanggal', 'Tanggal kirim', 'type="date" required')}
    ${inp('awb', 'Nomor AWB / SMU', 'required placeholder="888-15757350"')}
    ${inp('asal', 'Origin', 'required maxlength="3"')}
    ${inp('tujuan', 'Kode tujuan', 'required maxlength="3" list="kota"')}
    <datalist id="kota">${kota.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</datalist>
    <label>Tarif tersedia<select id="pilih"></select></label>
    ${inp('maskapai', 'Nama maskapai di label', 'required')}
    ${inp('flight', 'No. flight', 'placeholder="GA-0580"')}
    ${inp('tglTerbang', 'Tanggal terbang', 'type="date"')}
    ${inp('jam', 'Jam', 'type="time"')}
    ${inp('komoditi', 'Jenis komoditi di label')}
  </div><div class="warn" id="awbWarn"></div></div>
  <div class="card"><h2>Pengirim & Penerima</h2><div class="grid">
    ${inp('pengirim', 'Pengirim', 'required')}${inp('telpPengirim', 'No. telp pengirim')}${inp('alamatPengirim', 'Alamat pengirim')}
    ${inp('penerima', 'Penerima', 'required')}${inp('telpPenerima', 'No. telp penerima')}${inp('alamatPenerima', 'Alamat penerima')}
  </div></div>
  <div class="card"><h2>Barang</h2><div class="scroll"><table>
    <thead><tr><th>Jenis barang</th><th>Jumlah koli</th><th>Berat/koli (kg)</th><th>P (cm)</th><th>L (cm)</th><th>T (cm)</th><th>Keterangan</th><th></th></tr></thead>
    <tbody id="items"></tbody></table></div>
    <div class="row"><button type="button" id="tambah">+ Tambah baris</button></div></div>
  <div class="card"><h2>Biaya</h2><div class="grid">
    ${inp('tarif', 'Tarif jual / kg (Rp)', 'type="number" min="0" required')}
    ${inp('divisor', 'Pembagi volume', 'type="number" min="1"')}
    ${inp('admin', 'Admin per SMU (Rp)', 'type="number" min="0"')}
    ${inp('ppn', 'PPN (%)', 'type="number" min="0" step="0.1"')}
    ${inp('lain', 'Biaya lain (Rp)', 'type="number" min="0"')}
    ${inp('diskon', 'Diskon (Rp)', 'type="number" min="0"')}
    <label>Status bayar<select name="lunas">${opsi([['', 'Belum lunas'], ['1', 'Lunas']], draft.lunas ? '1' : '')}</select></label>
    <label>Metode<select name="metode">${opsi(['Transfer', 'Tunai', 'QRIS', 'Tempo'].map(x => [x, x]), draft.metode)}</select></label>
    ${inp('catatan', 'Keterangan tambahan')}
  </div>
  <div class="row"><label><input type="checkbox" name="pakaiSch" ${draft.pakaiSch ? 'checked' : ''}> Surcharge koli berat (71-100 kg 50%, 101-150 kg 100%, 151-200 kg 200%)</label></div>
  <div id="ringkas"></div>
  <div class="row"><button class="primary">Simpan</button><button type="button" id="baru">Form baru</button></div></div>
  </form>`;
  gambarItems(); isiPilihan(); ringkas();

  const f = $('#f');
  f.addEventListener('input', e => {
    const el = e.target, tr = el.closest('tr[data-i]');
    if (el.id === 'pilih') return pakaiTarif(el.value);
    if (tr) draft.items[tr.dataset.i][el.name] = el.value;
    else if (el.type === 'checkbox') draft[el.name] = el.checked;
    else if (el.name === 'lunas') draft.lunas = !!el.value;
    else if (el.name) {
      if (el.name === 'asal' || el.name === 'tujuan') el.value = el.value.toUpperCase();
      draft[el.name] = el.value;
      if (el.name === 'asal' || el.name === 'tujuan') isiPilihan();
      if (el.name === 'tarif') draft.modal = 0, $('#pilih').value = '';
    }
    ringkas();
  });
  $('#tambah').onclick = () => { draft.items.push(itemKosong()); gambarItems(); ringkas(); };
  $('#baru').onclick = () => { draft = trxBaru(); vBuat(); };
  f.onsubmit = e => { e.preventDefault(); simpanTrx(); };
}

function gambarItems() {
  const tb = $('#items');
  const sel = (i, k, type) => `<td><input name="${k}" value="${esc(draft.items[i][k])}" ${type === 'n' ? 'type="number" min="0" step="any"' : ''} ${k === 'kg' || k === 'qty' ? 'required' : ''}></td>`;
  tb.innerHTML = draft.items.map((_, i) => `<tr data-i="${i}">${sel(i, 'jenis')}${sel(i, 'qty', 'n')}${sel(i, 'kg', 'n')}${sel(i, 'p', 'n')}${sel(i, 'l', 'n')}${sel(i, 't', 'n')}${sel(i, 'ket')}<td>${draft.items.length > 1 ? '<button type="button" class="danger">×</button>' : ''}</td></tr>`).join('');
  tb.querySelectorAll('button').forEach(b => b.onclick = () => { draft.items.splice(b.closest('tr').dataset.i, 1); gambarItems(); ringkas(); });
}

function pilihanTarif() {
  return db.tarif.rute.filter(r => r.asal === draft.asal && r.kode === draft.tujuan)
    .flatMap(r => Object.entries(r.harga).map(([m, h]) => ({ key: `${r.no}|${m}`, maskapai: m, modal: h, no: r.no })));
}
function isiPilihan() {
  const list = pilihanTarif(), cur = list.find(x => x.maskapai === draft.maskapai && x.modal === draft.modal);
  $('#pilih').innerHTML = `<option value="">${list.length ? '-- pilih maskapai --' : 'tidak ada di daftar tarif'}</option>` +
    opsi(list.map(x => [x.key, `${x.maskapai} · ${rp(x.modal + H.num(db.set.margin))} (baris ${x.no})`]), cur?.key);
}
function pakaiTarif(key) {
  const x = pilihanTarif().find(v => v.key === key);
  if (!x) return;
  Object.assign(draft, { maskapai: x.maskapai, modal: x.modal, tarif: x.modal + H.num(db.set.margin), divisor: /GARUDA/i.test(x.maskapai) ? 6000 : 5000 });
  for (const k of ['maskapai', 'tarif', 'divisor']) $(`#f [name=${k}]`).value = draft[k];
  ringkas();
}

function ringkas() {
  const h = H.hitung(draft, db.set);
  $('#awbWarn').textContent = draft.awb ? H.cekAwb(draft.awb) : '';
  $('#ringkas').innerHTML = `<div class="row">
    <span>${h.koli} koli · aktual ${h.aktual} kg · volume ${h.volume} kg · <b>ditagih ${h.chargeable} kg</b></span></div>
    <div class="row muted">Ongkir ${rp(h.ongkir)} + surcharge ${rp(h.surcharge)} + admin ${rp(h.admin)} + lain ${rp(h.lain)} + PPN ${rp(h.ppn)} − diskon ${rp(h.diskon)}</div>
    <div class="total">${rp(h.total)}</div>
    ${h.modal ? `<div class="muted">Modal tarif ${rp(h.modal)} · selisih ongkir ${rp(h.ongkir - h.modal)} (tidak ikut dicetak)</div>` : ''}
    ${h.terlaluBerat ? '<div class="warn">Ada koli di atas 200 kg: surcharge tidak dihitung, isi manual di "Biaya lain".</div>' : ''}`;
}

async function simpanTrx() {
  const h = H.hitung(draft, db.set);
  if (!h.koli || draft.items.some(i => Math.floor(H.num(i.qty)) !== H.num(i.qty) || H.num(i.qty) < 1 || H.num(i.kg) <= 0))
    return alert('Jumlah koli harus bilangan bulat minimal 1 dan berat per koli harus lebih dari 0.');
  if (h.total < 0) return alert('Diskon melebihi total biaya.');
  const sama = db.trx.find(t => t.id !== draft.id && t.awb === draft.awb);
  if (sama && !confirm(`AWB ${draft.awb} sudah dipakai di ${sama.resi}. Tetap simpan?`)) return;
  const { idBaru, ver, ...isi } = structuredClone(draft);
  if (!isi.id) { draft.idBaru = isi.id = idBaru || Date.now().toString(36) + Math.random().toString(36).slice(2, 6); db.trx.unshift(isi); }
  else {
    const i = db.trx.findIndex(t => t.id === isi.id);
    if (i < 0 || versi('trx:' + isi.id) !== ver) return alert('Resi ini sudah diubah atau dihapus dari komputer lain. Buka lagi dari Daftar Resi.');
    db.trx[i] = isi;
  }
  const id = isi.id, tombol = $('#f button.primary');
  tombol.disabled = true;
  const ok = await simpan();
  tombol.disabled = false;
  if (!ok) return;
  draft = trxBaru();
  go('daftar', id);
}

/* ---------- Daftar Resi ---------- */
const tombolCetak = id => `<button data-c="label" data-id="${id}">Label</button> <button data-c="struk100" data-id="${id}">Struk</button> <button data-c="struk80" data-id="${id}">Struk 80</button> <button data-c="surat" data-id="${id}">Surat</button>`;

function cetak(jenis, id) {
  const t = db.trx.find(x => x.id === id);
  if (jenis === 'label') tampilCetak(`Label ${t.awb}`, jenis, labelHtml(t, db.set));
  if (jenis === 'struk100') tampilCetak(`Struk ${t.resi}`, jenis, strukHtml(t, db.set, 100));
  if (jenis === 'struk80') tampilCetak(`Struk ${t.resi}`, jenis, strukHtml(t, db.set, 80));
  if (jenis === 'surat') tampilCetak(`Surat kirim ${t.resi}`, jenis, suratHtml(t, db.set));
}

function vDaftar(baru) {
  view.innerHTML = `${baru ? `<div class="card"><h2>Tersimpan: ${esc(db.trx.find(t => t.id === baru).resi)}</h2><div class="row">${tombolCetak(baru)}</div></div>` : ''}
  <div class="card"><div class="grid"><label>Cari resi / AWB / nama / tujuan<input id="q"></label></div>
  <div class="scroll"><table><thead><tr><th>Resi</th><th>Tanggal</th><th>AWB</th><th>Pengirim</th><th>Tujuan</th><th class="num">Koli</th><th class="num">Total</th><th>Status</th><th>Cetak</th><th></th></tr></thead><tbody id="rows"></tbody></table></div></div>`;
  const isi = () => {
    const q = $('#q').value.toLowerCase();
    const list = db.trx.filter(t => [t.resi, t.awb, t.pengirim, t.penerima, t.tujuan].join(' ').toLowerCase().includes(q));
    $('#rows').innerHTML = list.map(t => {
      const h = H.hitung(t, db.set);
      return `<tr><td>${esc(t.resi)}</td><td>${esc(tgl(t.tanggal))}</td><td>${esc(t.awb)}</td><td>${esc(t.pengirim)}</td><td>${esc(t.tujuan)}</td><td class="num">${h.koli}</td><td class="num">${rp(h.total)}</td>
      <td><button data-bayar="${t.id}" title="Klik untuk ubah status"><span class="badge ${t.lunas ? 'ok' : ''}">${t.lunas ? 'Lunas' : 'Belum'}</span></button></td>
      <td>${tombolCetak(t.id)}</td><td><button data-edit="${t.id}">Edit</button> <button class="danger" data-hapus="${t.id}">Hapus</button></td></tr>`;
    }).join('') || '<tr><td colspan="10" class="muted">Belum ada data.</td></tr>';
  };
  isi(); segarkan = isi;
  $('#q').oninput = isi;
  view.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.c) cetak(d.c, d.id);
    if (d.edit) { draft = { ...structuredClone(db.trx.find(t => t.id === d.edit)), ver: versi('trx:' + d.edit) }; go('buat'); }
    if (d.bayar) { const t = db.trx.find(x => x.id === d.bayar); t.lunas = !t.lunas; simpan(); isi(); }
    if (d.hapus) {
      const t = db.trx.find(x => x.id === d.hapus);
      if (confirm(`Hapus ${t.resi} (${t.awb})? Data tidak bisa dikembalikan.`)) { db.trx = db.trx.filter(x => x !== t); simpan(); go('daftar'); }
    }
  };
}

/* ---------- Tagihan ---------- */
function unduh(nama, isi, tipe) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: tipe }));
  a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function vTagihan() {
  const nama = [...new Set(db.trx.map(t => t.pengirim))].sort();
  view.innerHTML = `<div class="card"><div class="grid">
    <label>Pengirim<select id="who"><option value="">Semua</option>${opsi(nama.map(n => [n, n]))}</select></label>
    <label>Dari tanggal<input type="date" id="a" value="${hariIni().slice(0, 8)}01"></label>
    <label>Sampai<input type="date" id="b" value="${hariIni()}"></label>
    <label>Status<select id="st">${opsi([['0', 'Belum lunas'], ['1', 'Lunas'], ['', 'Semua']], '0')}</select></label></div>
    <div class="row"><button class="primary" id="inv">Cetak tagihan</button><button id="csv">Unduh Excel (CSV)</button></div></div>
    <div class="card" id="sum"></div>`;
  const list = () => db.trx.filter(t => (!$('#who').value || t.pengirim === $('#who').value) && t.tanggal >= $('#a').value && t.tanggal <= $('#b').value && ($('#st').value === '' || t.lunas === ($('#st').value === '1'))).reverse();
  const isi = () => {
    const l = list(), hs = l.map(t => H.hitung(t, db.set)), sum = k => hs.reduce((s, h) => s + h[k], 0);
    $('#sum').innerHTML = `<div class="total">${rp(sum('total'))}</div><div>${l.length} resi · ${sum('chargeable')} kg</div>
      <div class="scroll"><table><tbody>${l.map((t, i) => `<tr><td>${esc(t.resi)}</td><td>${esc(tgl(t.tanggal))}</td><td>${esc(t.pengirim)}</td><td>${esc(t.tujuan)}</td><td class="num">${rp(hs[i].total)}</td></tr>`).join('')}</tbody></table></div>`;
  };
  isi(); segarkan = isi;
  view.oninput = isi;
  $('#inv').onclick = () => {
    if (!$('#who').value) return alert('Pilih satu pengirim dulu untuk mencetak tagihan.');
    if (!list().length) return alert('Tidak ada resi pada periode ini.');
    tampilCetak('Tagihan ' + $('#who').value, 'tagihan', tagihanHtml(list(), db.set, $('#who').value));
  };
  $('#csv').onclick = () => {
    // Awalan ' mencegah teks dibaca Excel sebagai rumus.
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const rows = [['Resi', 'Tanggal', 'AWB', 'Pengirim', 'Penerima', 'Tujuan', 'Maskapai', 'Koli', 'Berat ditagih', 'Total', 'Modal tarif', 'Status', 'Metode']]
      .concat(list().map(t => { const h = H.hitung(t, db.set); return [t.resi, t.tanggal, t.awb, t.pengirim, t.penerima, t.tujuan, t.maskapai, h.koli, h.chargeable, h.total, h.modal, t.lunas ? 'Lunas' : 'Belum', t.metode]; }));
    unduh(`rekap-mbl-${$('#a').value}-${$('#b').value}.csv`, '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
  };
}

/* ---------- Scan Gudang ---------- */
const daftar = s => String(s).split(',').map(x => x.trim()).filter(Boolean);
let pilihan = {};

function vScan() {
  const g = daftar(db.set.gudang), st = daftar(db.set.status);
  view.innerHTML = `<div class="card"><h2>Scan barang</h2><div class="grid">
    <label>Gudang<select id="gd">${opsi(g.map(x => [x, x]), pilihan.gudang)}</select></label>
    <label>Status<select id="st">${opsi(st.map(x => [x, x]), pilihan.status)}</select></label>
    <label>Barcode<input id="kode" autocomplete="off" placeholder="Arahkan scanner ke sini"></label></div>
    <p class="muted">Scanner USB mengetik kode lalu menekan Enter sendiri. Kode juga bisa diketik manual.</p>
    <div id="hasil"></div></div>
    <div class="card"><h2>Riwayat scan</h2><div class="grid"><label>Cari kode / resi / barang / gudang<input id="q"></label></div>
    <div class="scroll"><table><thead><tr><th>Waktu</th><th>Kode</th><th>Resi</th><th>Barang</th><th>Koli</th><th>Gudang</th><th>Status</th><th></th></tr></thead><tbody id="rows"></tbody></table></div></div>`;
  const info = x => {
    const t = db.trx.find(t => t.resi === x.resi);
    return { t, barang: t ? t.items.map(i => i.jenis).filter(Boolean).join(', ') || t.komoditi : db.barang[x.kode] || '' };
  };
  const riwayat = () => {
    const q = $('#q').value.toLowerCase();
    $('#rows').innerHTML = db.scan.map(x => ({ x, ...info(x) }))
      .filter(({ x, barang }) => [x.kode, x.resi, x.gudang, x.status, barang].join(' ').toLowerCase().includes(q))
      .slice(0, 300).map(({ x, barang }) => `<tr><td>${esc(new Date(x.waktu).toLocaleString('id-ID'))}</td><td>${esc(x.kode)}</td><td>${esc(x.resi)}</td><td>${esc(barang)}</td><td>${x.koli || ''}</td><td>${esc(x.gudang)}</td><td>${esc(x.status)}</td><td><button class="danger" data-i="${esc(kunciScan(x))}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Belum ada scan.</td></tr>';
  };
  const proses = kode => {
    pilihan = { gudang: $('#gd').value, status: $('#st').value };
    const { t, koli } = H.bacaKode(kode, db.trx);
    const total = t ? H.hitung(t, db.set).koli : 0;
    if (t && koli > total) return $('#hasil').innerHTML = `<p class="warn">Koli ${koli} tidak ada: ${esc(t.resi)} hanya ${total} koli.</p>`;
    const ganda = db.scan.some(x => x.kode === kode && x.gudang === pilihan.gudang && x.status === pilihan.status);
    if (!ganda) {
      db.scan.unshift({ waktu: new Date().toISOString(), kode, resi: t?.resi || '', koli, ...pilihan });
      simpan();
    }
    const sudah = t ? new Set(db.scan.filter(x => x.resi === t.resi && x.gudang === pilihan.gudang && x.status === pilihan.status && x.koli).map(x => x.koli)).size : 0;
    $('#hasil').innerHTML = `${ganda ? '<p class="warn">Sudah pernah di-scan untuk gudang dan status ini.</p>' : ''}` + (t
      ? `<p class="total">${esc(t.resi)} · ${esc(t.tujuan)}</p><p>AWB ${esc(t.awb)} · ${esc(t.pengirim)} → ${esc(t.penerima)} · ${esc(info({ resi: t.resi }).barang)}</p>
         <p><b>${sudah} dari ${total} koli</b> sudah "${esc(pilihan.status)}" di ${esc(pilihan.gudang)}${koli ? '' : ' (kode tanpa nomor koli tidak dihitung)'}</p>`
      : `<p class="total">${esc(db.barang[kode] || 'Barcode belum dikenal')}</p><p class="muted">Bukan label resi. Beri nama barang supaya dikenali di scan berikutnya.</p>
         <form id="nm" class="row"><input id="nama" value="${esc(db.barang[kode])}" placeholder="Nama barang / pemilik" required style="max-width:320px"><button>Simpan nama</button></form>`);
    if ($('#nm')) $('#nm').onsubmit = e => { e.preventDefault(); db.barang[kode] = $('#nama').value.trim(); simpan(); riwayat(); $('#kode').focus(); };
    riwayat();
  };
  riwayat(); segarkan = riwayat;
  $('#q').oninput = riwayat;
  $('#kode').onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const kode = e.target.value.trim(); e.target.value = '';
    if (kode) proses(kode);
  };
  view.onclick = e => {
    const i = e.target.closest('button[data-i]')?.dataset.i;
    if (i !== undefined && confirm('Hapus catatan scan ini?')) { db.scan = db.scan.filter(x => kunciScan(x) !== i); simpan(); riwayat(); }
  };
  $('#kode').focus();
}

/* ---------- Tarif ---------- */
function vTarif() {
  const m = db.tarif.maskapai;
  view.innerHTML = `<div class="card"><h2>Impor tarif dari Excel</h2>
    <input type="file" id="xl" accept=".xlsx,.xls">
    <p class="muted">${db.tarif.rute.length ? `${db.tarif.rute.length} baris rute dari ${esc(db.tarif.sumber)}.` : 'Belum ada tarif.'} Impor file baru akan mengganti seluruh tarif. Resi lama tidak berubah.</p></div>
    ${db.tarif.rute.length ? `<div class="card"><div class="grid"><label>Cari kota / kode<input id="q"></label></div><div class="scroll"><table>
    <thead><tr><th>Asal</th><th>Kode</th><th>Kota</th>${m.map(x => `<th class="num">${esc(x)}</th>`).join('')}</tr></thead><tbody id="rows"></tbody></table></div>
    <p class="muted">Harga di atas adalah tarif asli file. Harga jual = tarif + margin di Pengaturan.</p></div>` : ''}`;
  view.insertAdjacentHTML('beforeend', `<div class="card"><h2>Simulasi ongkir di website</h2>
    <p>Margin sekarang <b>${rp(db.set.margin)}/kg</b> (ubah di Pengaturan). Yang diterbitkan hanya harga jual per tujuan.</p>
    <div class="row"><button class="primary" id="terbit" ${db.tarif.rute.length ? '' : 'disabled'}>Terbitkan tarif simulasi</button></div>
    <p class="muted">Simulasi di komputer ini langsung berubah. Untuk pengunjung website, salin file tarif-publik.js yang terunduh ke folder <b>data</b> lalu online-kan ulang.</p></div>`);
  $('#terbit').onclick = () => {
    if (H.num(db.set.margin) <= 0 && !confirm('Margin masih Rp 0, jadi harga modal Genco akan terlihat oleh pengunjung. Tetap terbitkan?')) return;
    const pub = H.tarifPublik(db.tarif, db.set);
    localStorage.setItem('mbl-publik', JSON.stringify(pub));
    unduh('tarif-publik.js', `window.TARIF_PUBLIK = ${JSON.stringify(pub)};\n`, 'text/javascript');
  };
  $('#xl').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const t = H.bacaTarif(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }));
      if (!t.rute.length) throw new Error('Tidak ada baris tarif.');
      db.tarif = { ...t, sumber: file.name };
      if (await simpan()) alert(`Berhasil: ${t.rute.length} baris rute.`);
      vTarif();
    } catch (err) { alert('Gagal membaca file: ' + err.message); }
  };
  if (!db.tarif.rute.length) return;
  const isi = () => {
    const q = $('#q').value.toLowerCase();
    $('#rows').innerHTML = db.tarif.rute.filter(r => `${r.kode} ${r.kota}`.toLowerCase().includes(q))
      .map(r => `<tr><td>${esc(r.asal)}</td><td><b>${esc(r.kode)}</b></td><td>${esc(r.kota)}</td>${m.map(x => `<td class="num">${r.harga[x] ? r.harga[x].toLocaleString('id-ID') : ''}</td>`).join('')}</tr>`).join('');
  };
  isi();
  $('#q').oninput = isi;
}

/* ---------- Pengaturan ---------- */
function vAtur() {
  const s = db.set;
  const f = (k, l, type = 'number') => `<label>${l}<input name="${k}" type="${type}" ${type === 'number' ? 'step="any" min="0"' : ''} value="${esc(s[k])}"></label>`;
  view.innerHTML = `<div class="card"><h2>Pengaturan</h2><div class="grid" id="s">
    ${f('agen', 'Nama agen di label', 'text')}${f('margin', 'Margin per kg (Rp)')}${f('admin', 'Admin per SMU (Rp)')}${f('ppn', 'PPN (%)')}${f('minKg', 'Berat minimum (kg)')}${f('rekening', 'Info rekening di tagihan', 'text')}${f('printerLabel', 'Printer untuk label & struk', 'text')}${f('printerBiasa', 'Printer untuk surat & tagihan', 'text')}${f('gudang', 'Daftar gudang (pisahkan koma)', 'text')}${f('status', 'Daftar status (pisahkan koma)', 'text')}</div></div>
    <div class="card"><h2>Logo maskapai di label (opsional)</h2><div class="grid">
    ${db.tarif.maskapai.map(m => `<label>${esc(m)} ${s.logo[m] ? '✓' : ''}<input type="file" accept="image/png,image/jpeg" data-logo="${esc(m)}"></label>`).join('') || '<span class="muted">Impor tarif dulu.</span>'}</div></div>
    <div class="card"><h2>Backup data</h2><p class="muted">Data tersimpan di komputer server dan dipakai bersama. Server membuat backup harian; unduh juga secara rutin dan simpan di tempat lain.</p>
    <div class="row"><button class="primary" id="bk">Unduh backup</button><label>Pulihkan dari backup<input type="file" id="rs" accept=".json"></label></div>
    ${localStorage.getItem(KUNCI) ? '<p>Browser ini masih menyimpan data lama (sebelum memakai server).</p><button id="lama">Unduh data lama browser ini</button>' : ''}</div>`;
  if ($('#lama')) $('#lama').onclick = () => unduh('data-lama-mbl.json', localStorage.getItem(KUNCI), 'application/json');
  $('#s').onchange = e => { db.set[e.target.name] = e.target.type === 'number' ? H.num(e.target.value) : e.target.value; simpan(); };
  view.querySelectorAll('[data-logo]').forEach(el => el.onchange = () => {
    const file = el.files[0]; if (!file) return;
    if (file.size > 200000) return alert('Ukuran logo maksimal 200 KB.');
    const r = new FileReader();
    r.onload = () => { db.set.logo[el.dataset.logo] = r.result; simpan(); vAtur(); };
    r.readAsDataURL(file);
  });
  $('#bk').onclick = () => unduh(`backup-mbl-${hariIni()}.json`, JSON.stringify(db), 'application/json');
  $('#rs').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d.trx) || !d.set || !d.tarif) throw 0;
      if (!confirm(`Ganti data sekarang (${db.trx.length} resi) dengan isi backup (${d.trx.length} resi)? Ini berlaku untuk SEMUA komputer.`)) return;
      db = { ...structuredClone(AWAL), ...d }; db.set = { ...AWAL.set, ...d.set };
      if (await simpan()) alert('Data dipulihkan.');
      draft = trxBaru(); go('buat');
    } catch { alert('File backup tidak valid.'); }
  };
}

/* ---------- Navigasi ---------- */
function go(t, arg) {
  tab = t; segarkan = null; view.onclick = view.oninput = null;
  document.querySelectorAll('header [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  ({ buat: vBuat, daftar: vDaftar, tagihan: vTagihan, scan: vScan, tarif: vTarif, atur: vAtur })[t](arg);
  window.scrollTo(0, 0);
}
document.querySelectorAll('header [data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
$('#pvPrint').onclick = () => window.print();
$('#pvClose').onclick = () => { $('#preview').hidden = true; };
view.innerHTML = '<div class="card">Memuat data...</div>';
tarik().then(() => { draft = trxBaru(); go('buat'); })
  .catch(e => { view.innerHTML = `<div class="card warn">${esc(e.message)} <button onclick="location.reload()">Coba lagi</button></div>`; });
