// Membuat atau mengganti password karyawan. Semua yang sedang login akan keluar.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const DATA = process.env.MBL_DATA || path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });
const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
rl.question('Password karyawan baru (minimal 6 karakter): ', pw => {
  rl.close();
  if (pw.length < 6) { console.log('Gagal: password minimal 6 karakter.'); process.exitCode = 1; return; }
  const sql = new DatabaseSync(path.join(DATA, 'mbl.db')), salt = crypto.randomBytes(16).toString('hex');
  sql.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS kunci (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT, hash TEXT);
    CREATE TABLE IF NOT EXISTS sesi (token TEXT PRIMARY KEY, habis INTEGER NOT NULL);`);
  sql.prepare('INSERT OR REPLACE INTO kunci VALUES(1,?,?)').run(salt, crypto.scryptSync(pw, salt, 32).toString('hex'));
  sql.exec('DELETE FROM sesi');
  sql.close();
  console.log('Password tersimpan.');
});
