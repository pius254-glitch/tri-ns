require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const db = new Database(require('path').join(__dirname, 'trins.sqlite'));

function prompt(label, hidden = false) {
  return new Promise(resolve => {
    if (!hidden) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(label, answer => { rl.close(); resolve(answer.trim()); });
      return;
    }

    process.stdout.write(label);
    let value = '';
    process.stdin.setEncoding('utf8');
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') process.exit(130);
        if (char === '\b' || char === '\u007f') {
          if (value) { value = value.slice(0, -1); process.stdout.write('\b \b'); }
        } else {
          value += char;
          process.stdout.write('*');
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

(async () => {
  db.exec(`CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  if (db.prepare('SELECT COUNT(*) AS c FROM admins').get().c) {
    console.log('An administrator is already configured.');
    process.exit(0);
  }

  const username = await prompt('Administrator username: ');
  const password = await prompt('Administrator password: ', true);
  if (username.length < 3 || password.length < 10) {
    console.error('Username must be at least 3 characters and password at least 10 characters.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  db.prepare('INSERT INTO admins (username,password_hash) VALUES (?,?)').run(username, hash);
  console.log(`Administrator "${username}" created securely.`);
  db.close();
})();
