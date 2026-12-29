// Tiga dokumen cetak: label stiker, struk, surat tanda kirim; plus tagihan.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const tgl = s => s ? new Date(s + 'T00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

function labelHtml(t, set) {
  const h = H.hitung(t, set), logo = set.logo?.[t.maskapai];
  const koli = [];
  for (const i of t.items) for (let k = 0; k < Math.floor(H.num(i.qty)); k++) koli.push(i);
  return koli.map((i, idx) => `
  <div class="page label">
    <div class="air">${logo ? `<img src="${esc(logo)}" alt="">` : esc(t.maskapai)}</div>
    <div class="two">
      <div class="qr">${qrSvg(`${t.awb}|${t.tujuan}|${idx + 1}/${koli.length}`)}</div>
      <div><small>Gross weight per piece</small><b class="big">${esc(i.kg)} KG</b><small>Chargeable ${h.chargeable} KG</small></div>
    </div>
    <div class="cap">Air Waybill No</div>
    <div class="awb">${esc(t.awb)}</div>
    <div class="flight">${esc(t.flight)} &nbsp; ${esc(tgl(t.tglTerbang))} ${esc(t.jam)}</div>
    <div class="two cap"><div>Destination</div><div>No of Pieces</div></div>
    <div class="two huge"><div>${esc(t.tujuan)}</div><div>${idx + 1}/${koli.length}</div></div>
    <div class="two cap"><div>Total Weight</div><div>Origin</div></div>
    <div class="two mid"><div>${h.aktual.toFixed(1)}</div><div>${esc(t.asal)}</div></div>
    <div class="bars"><svg class="bc" data-v="${esc(t.awb.replace(/\D/g, '').length === 11 ? t.awb.replace(/\D/g, '') : t.resi)}-${idx + 1}"></svg></div>
    <div class="agent">${esc(set.agen)} · ${esc(t.resi)}</div>
    <div class="goods">${esc(t.komoditi || i.jenis)}</div>
  </div>`).join('');
}

function strukHtml(t, set, lebar) {
  const h = H.hitung(t, set);
  const baris = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  return `<div class="page struk w${lebar}">
    <div class="c"><img src="assets/logo.png" alt=""><b>PT. MITRA BISNIS LOGISTIK</b><br>RA BST Soewarna Park Blok J Lot 2A, Soetta<br>0812-9262-9298</div><hr>
    <table>${baris('No. Resi', esc(t.resi))}${baris('AWB', esc(t.awb))}${baris('Tanggal', esc(tgl(t.tanggal)))}${baris('Rute', `${esc(t.asal)} - ${esc(t.tujuan)}`)}${baris('Maskapai', esc(t.maskapai))}${baris('Pengirim', esc(t.pengirim))}${baris('Penerima', esc(t.penerima))}</table><hr>
    <table>${baris('Koli', h.koli)}${baris('Berat aktual', h.aktual + ' kg')}${baris('Berat volume', h.volume + ' kg')}${baris('Berat ditagih', h.chargeable + ' kg')}${baris('Tarif / kg', rp(t.tarif))}</table><hr>
    <table>${baris('Ongkos kirim', rp(h.ongkir))}${h.surcharge ? baris('Surcharge berat', rp(h.surcharge)) : ''}${h.admin ? baris('Admin SMU', rp(h.admin)) : ''}${h.lain ? baris('Biaya lain', rp(h.lain)) : ''}${h.ppn ? baris(`PPN ${esc(t.ppn)}%`, rp(h.ppn)) : ''}${h.diskon ? baris('Diskon', '-' + rp(h.diskon)) : ''}</table>
    <table class="tot">${baris('TOTAL', rp(h.total))}</table>
    <div class="c"><b>${t.lunas ? `LUNAS (${esc(t.metode)})` : 'BELUM LUNAS'}</b><br>Terima kasih atas kepercayaan Anda</div>
  </div>`;
}

function suratHtml(t, set) {
  const pages = [];
  for (let s = 0; s < Math.max(1, t.items.length); s += 5) {
    const rows = [0, 1, 2, 3, 4].map(k => {
      const i = t.items[s + k];
      return `<tr><td>${s + k + 1}</td><td>${esc(i?.jenis)}</td><td>${i ? esc(i.qty) + ' koli' : ''}</td><td>${i ? +(H.num(i.qty) * H.num(i.kg)).toFixed(2) : ''}</td><td>${esc(i?.ket)}</td></tr>`;
    }).join('');
    const f = (a, b) => `<div class="f"><span>${a}</span>:<u>${b}</u></div>`;
    pages.push(`<div class="page surat">
      <div class="kop"><img src="assets/logo.png" alt="">
        <div><h1>PT. MITRA BISNIS LOGISTIK</h1><div class="kantor">
          <p><b>Kantor Pusat:</b><br>Kp. Bugel RT. 003 RW. 001<br>Kel. Pangadegan Kec. Pasar Kemis<br>Kab. Tangerang Banten 15560</p>
          <p><b>Kantor Cabang:</b><br>RA BST Soewarna Park Blok J Lot 2A<br>Soekarno Hatta International Airport<br>15126</p>
          <p><br>0812-9262-9298<br>mitrabisnislogistik@gmail.com</p></div></div>
      </div>
      <h2>SURAT TANDA KIRIM BARANG</h2>
      <div class="box data">
        <div>${f('No. Resi', `${esc(t.resi)} / ${esc(t.awb)}`)}${f('Tanggal Kirim', esc(tgl(t.tanggal)))}${f('Pengirim', `${esc(t.pengirim)} ${esc(t.telpPengirim)}`)}${f('Alamat Pengirim', esc(t.alamatPengirim))}</div>
        <div>${f('Penerima', esc(t.penerima))}${f('Alamat Penerima', esc(t.alamatPenerima))}${f('No. Telp Penerima', esc(t.telpPenerima))}${f('Tujuan', `${esc(t.asal)} - ${esc(t.tujuan)} (${esc(t.maskapai)})`)}</div>
      </div>
      <table><thead><tr><th>No.</th><th>Jenis Barang</th><th>Jumlah</th><th>Berat (Kg)</th><th>Keterangan</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="ttd"><div class="box note"><b>Keterangan Tambahan:</b><br>${esc(t.catatan)}</div><i>Terima Kasih Atas Kepercayaan Anda</i>
        <div class="box sign"><b>Pengirim</b><span>${esc(t.pengirim)}</span></div><div class="box sign"><b>Penerima</b><span>................................</span></div></div>
      <div class="kaki"><span>https://mitrabisnislogistik.vercel.app/</span><i>Your Trusted Cargo Partner</i></div>
    </div>`);
  }
  return pages.join('');
}

function tagihanHtml(list, set, pelanggan) {
  let sum = 0;
  const rows = list.map((t, i) => {
    const h = H.hitung(t, set); sum += h.total;
    return `<tr><td>${i + 1}</td><td>${esc(tgl(t.tanggal))}</td><td>${esc(t.resi)}</td><td>${esc(t.awb)}</td><td>${esc(t.tujuan)}</td><td class="r">${h.chargeable} kg</td><td class="r">${rp(h.total)}</td></tr>`;
  }).join('');
  return `<div class="page tagihan">
    <div class="kop"><img src="assets/logo.png" alt=""><div><h1>PT. MITRA BISNIS LOGISTIK</h1>RA BST Soewarna Park Blok J Lot 2A, Soekarno Hatta 15126<br>0812-9262-9298 · mitrabisnislogistik@gmail.com</div></div>
    <h2>TAGIHAN / INVOICE</h2>
    <p>Kepada: <b>${esc(pelanggan)}</b><br>Tanggal: ${esc(tgl(hariIni()))}</p>
    <table><thead><tr><th>No</th><th>Tanggal</th><th>Resi</th><th>AWB</th><th>Tujuan</th><th>Berat</th><th>Jumlah</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td colspan="6" class="r">TOTAL TAGIHAN</td><td class="r">${rp(sum)}</td></tr></tfoot></table>
    <p>${esc(set.rekening)}</p>
    <div class="hormat">Hormat kami,<br><br><br><br>(..............................)</div>
  </div>`;
}

const hariIni = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

const UKURAN = {
  label: ['100mm 145mm', 'Printer DT640, kertas 100 × 145 mm. Di dialog cetak: Margins = None, Scale = 100.'],
  struk100: ['100mm 145mm', 'Struk di kertas stiker 100 × 145 mm. Margins = None, Scale = 100.'],
  struk80: ['80mm 200mm', 'Kertas rol 80 mm (bisa di DT640 bila rol 80 mm dipasang). Margins = None.'],
  surat: ['A5 landscape', 'A5 mendatar di printer biasa, bukan DT640 (maks. 108 mm). Kertas A4 juga bisa.'],
  tagihan: ['A4 portrait', 'A4, printer biasa.']
};

function tampilCetak(judul, jenis, html) {
  const [size, hint] = UKURAN[jenis];
  document.getElementById('pagesize').textContent = `@page{size:${size};margin:0}`;
  document.getElementById('pvTitle').textContent = judul;
  document.getElementById('pvHint').textContent = hint;
  const thermal = jenis === 'label' || jenis.startsWith('struk'), p = document.getElementById('pvPrinter');
  p.textContent = 'Pilih printer: ' + (thermal ? db.set.printerLabel : db.set.printerBiasa);
  p.className = thermal ? 'thermal' : 'biasa';
  const el = document.getElementById('sheets');
  el.innerHTML = html;
  el.querySelectorAll('svg.bc').forEach(s => JsBarcode(s, s.dataset.v, { format: 'CODE128', displayValue: false, margin: 0, height: 60, width: 2 }));
  el.querySelectorAll('svg.bc').forEach(s => { s.setAttribute('preserveAspectRatio', 'none'); });
  document.getElementById('preview').hidden = false;
}
