// Perhitungan murni (tanpa tampilan), dipakai juga oleh tes.
const H = {
  num: v => Number(String(v ?? '').replace(',', '.')) || 0,

  // Aturan dari catatan file Genco: berat koli >70 kg kena surcharge.
  surchargePct: kg => kg > 150 ? 2 : kg > 100 ? 1 : kg > 70 ? 0.5 : 0,

  hitung(t, o) {
    const n = H.num;
    let koli = 0, aktual = 0, volume = 0, beratSch = 0;
    for (const i of t.items) {
      const q = Math.max(0, Math.floor(n(i.qty))), kg = n(i.kg);
      koli += q;
      aktual += q * kg;
      volume += q * n(i.p) * n(i.l) * n(i.t) / (n(t.divisor) || 5000);
      if (kg <= 200) beratSch += q * kg * H.surchargePct(kg);
    }
    const chargeable = Math.max(Math.ceil(Math.max(aktual, volume) - 1e-9), koli ? n(o.minKg) : 0);
    const ongkir = Math.round(chargeable * n(t.tarif));
    const surcharge = t.pakaiSch ? Math.round(beratSch * n(t.tarif)) : 0;
    const admin = n(t.admin), lain = n(t.lain), diskon = n(t.diskon);
    const ppn = Math.round((ongkir + surcharge) * n(t.ppn) / 100);
    return {
      koli, aktual: +aktual.toFixed(2), volume: +volume.toFixed(2), chargeable,
      ongkir, surcharge, admin, lain, diskon, ppn,
      total: ongkir + surcharge + admin + lain + ppn - diskon,
      modal: Math.round(chargeable * n(t.modal)),
      terlaluBerat: t.items.some(i => n(i.kg) > 200)
    };
  },

  // Data untuk simulasi publik: hanya harga jual, tanpa modal dan nama maskapai.
  tarifPublik(tarif, set) {
    const rute = {};
    for (const r of tarif.rute.filter(r => r.asal === 'CGK')) {
      const x = rute[r.kode] ||= { kota: r.kota, opsi: [] };
      for (const [m, h] of Object.entries(r.harga)) x.opsi.push([h + H.num(set.margin), /GARUDA/i.test(m) ? 6000 : 5000]);
    }
    return { tanggal: new Date().toISOString(), admin: H.num(set.admin), ppn: H.num(set.ppn), minKg: H.num(set.minKg), rute };
  },

  simulasi(pub, kode, item) {
    const opsi = pub?.rute[kode]?.opsi || [];
    return opsi.map(([tarif, divisor]) => H.hitung({ items: [item], tarif, divisor, admin: pub.admin, ppn: pub.ppn, pakaiSch: true }, { minKg: pub.minKg }))
      .sort((a, b) => a.total - b.total)[0] || null;
  },

  // Isi barcode label: "<11 digit AWB>-<koli>" atau "<resi>-<koli>"; QR: "AWB|tujuan|koli/total".
  bacaKode(kode, trx) {
    const s = String(kode).trim();
    let dasar = s, koli = 0, m;
    if ((m = s.match(/^([^|]+)\|[^|]*\|(\d+)\/\d+$/))) [, dasar, koli] = m;
    else if ((m = s.match(/^(\d{11}|MBL-\d{6}-\d{3,})-(\d+)$/i))) [, dasar, koli] = m;
    const digit = v => String(v).replace(/\D/g, '');
    const t = trx.find(t => t.resi === dasar.toUpperCase()) ||
      (/^\d{3}-?\d{8}$/.test(dasar) ? trx.find(t => digit(t.awb) === digit(dasar)) : undefined);
    return { t, koli: Number(koli) };
  },

  // Nomor SMU/AWB: 3 digit prefix + 8 digit; digit terakhir = 7 digit sebelumnya mod 7.
  cekAwb(s) {
    const d = String(s).replace(/\D/g, '');
    if (d.length !== 11) return 'Nomor AWB biasanya 11 digit (contoh 888-15757350).';
    return Number(d.slice(3, 10)) % 7 === Number(d[10]) ? '' : 'Digit cek AWB tidak cocok, periksa lagi nomornya.';
  },

  // Sheet format Genco: baris header "NO | ORIGIN | DESTINATION | DEST | maskapai..."
  bacaTarif(rows) {
    const teks = v => String(v ?? '').trim();
    const h = rows.findIndex(r => r && teks(r[0]).toUpperCase() === 'NO' && teks(r[1]).toUpperCase() === 'ORIGIN');
    if (h < 0) throw new Error('Baris judul "NO | ORIGIN | ..." tidak ditemukan.');
    const maskapai = [];
    for (let c = 4; c < rows[h].length; c++) {
      const nama = `${teks(rows[h][c])} ${teks(rows[h + 1]?.[c])}`.trim();
      if (nama) maskapai.push({ c, nama: nama.replace('GOUP', 'GROUP') });
    }
    const rute = [];
    for (const r of rows.slice(h + 1)) {
      if (!r || typeof r[0] !== 'number') continue;
      const harga = {};
      for (const m of maskapai) {
        const v = Number(r[m.c]);
        // Di file, 35.544 artinya Rp35.544 per kg.
        if (v > 0) harga[m.nama] = Math.round(v < 1000 ? v * 1000 : v);
      }
      if (teks(r[3]) && Object.keys(harga).length)
        rute.push({ no: r[0], asal: teks(r[1]) || 'CGK', kota: teks(r[2]), kode: teks(r[3]), harga });
    }
    return { maskapai: maskapai.map(m => m.nama), rute };
  }
};
if (typeof module !== 'undefined') module.exports = H;
