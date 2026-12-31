// Menjalankan server data + tunnel Cloudflare gratis, lalu mencatat alamatnya di data/server.js.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'server.js');
const PORT = Number(process.env.MBL_PORT || 8790), LOKAL = `http://127.0.0.1:${PORT}`;
const tidur = ms => new Promise(r => setTimeout(r, ms));
const hidup = () => fetch(LOKAL + '/api/cek', { signal: AbortSignal.timeout(3000) }).then(r => r.ok, () => false);
// Cloudflare kadang memberi alamat yang tidak pernah terbit di DNS. Dicek lewat DNS publik, bukan cache komputer ini.
const dns = new (require('dns').promises.Resolver)({ timeout: 4000, tries: 1 });
dns.setServers(['1.1.1.1', '8.8.8.8']);
const cekLuar = host => dns.resolve4(host).then(([ip]) => new Promise(ok => {
  const r = require('https').get({ host: ip, servername: host, path: '/api/cek', headers: { Host: host }, timeout: 8000 }, x => { x.resume(); ok(x.statusCode === 200); });
  r.on('timeout', () => r.destroy()); r.on('error', () => ok(false));
}), () => false);
const anak = new Set();
const jalankan = (cmd, arg, opsi) => { const p = spawn(cmd, arg, opsi); anak.add(p); p.on('error', e => console.error(e.message)); p.on('close', () => anak.delete(p)); return p; };

async function server() {
  for (;;) {
    if (!await hidup()) await new Promise(r => jalankan(process.execPath, ['--no-warnings', path.join(__dirname, 'server.js')], { stdio: 'inherit' }).on('close', r));
    await tidur(5000);
  }
}
async function tunnel() {
  for (;;) {
    await new Promise(selesai => {
      const p = jalankan(path.join(__dirname, 'bin', 'cloudflared.exe'), ['tunnel', '--no-autoupdate', '--url', LOKAL], { stdio: ['ignore', 'ignore', 'pipe'] });
      let teks = '', ada = false;
      p.stderr.on('data', async d => {
        if (ada) return;
        teks = (teks + d).slice(-20000);
        const m = teks.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
        if (!m) return;
        ada = true;
        const host = m[0].slice(8), batas = Date.now() + 600000;
        console.log('Mengecek ' + m[0] + ' ...');
        let bisa = false;
        while (!bisa && Date.now() < batas && anak.has(p)) { await tidur(10000); bisa = await cekLuar(host); }
        if (!bisa) { console.log('Alamat tidak bisa dibuka, minta alamat baru.'); p.kill(); return; }
        const isi = `// Alamat server data (tunnel), tanpa garis miring di akhir.\nwindow.SERVER_MBL = '${m[0]}';\n`;
        if (fs.readFileSync(FILE, 'utf8') !== isi) fs.writeFileSync(FILE, isi);
        console.log(`\nAlamat online: ${m[0]}\nAlamat ini berubah setiap tunnel dinyalakan ulang. File data/server.js harus di-push ke GitHub setelah berubah.\n`);
      });
      p.on('close', () => { console.log('Tunnel terputus, dicoba lagi 15 detik lagi.'); selesai(); });
      p.on('error', selesai);
    });
    await tidur(15000);
  }
}
process.on('exit', () => anak.forEach(p => p.kill()));
for (const s of ['SIGINT', 'SIGBREAK', 'SIGHUP']) process.on(s, () => process.exit());
server(); tunnel();
