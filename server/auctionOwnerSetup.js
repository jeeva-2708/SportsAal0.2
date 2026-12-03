import bcrypt from 'bcryptjs';
import { bootstrapDatabase } from './seed.js';
import { query, pool } from './db.js';
import { AUCTION_OWNER_PASSWORD } from './config.js';

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return '';
}

async function main() {
  const password = (
    parseArg('--password') ||
    AUCTION_OWNER_PASSWORD ||
    ''
  ).trim();

  if (password.length < 8) {
    console.error(
      'Usage: npm run auction:owner-setup -- --password YourOwnerPassword8Plus\n(or set AUCTION_OWNER_PASSWORD in .env)'
    );
    process.exit(1);
  }

  await bootstrapDatabase();
  const hash = await bcrypt.hash(password, 10);

  await query(
    `INSERT INTO auc_owner (id, pass_hash) VALUES (1, ?)
     ON DUPLICATE KEY UPDATE pass_hash = VALUES(pass_hash)`,
    [hash]
  );
  await query('DELETE FROM auc_owner_sessions');

  console.log('Auction owner password saved and previous owner sessions cleared.');
  await pool.end();
}

main().catch((err) => {
  console.error('Auction owner setup failed:', err.message);
  process.exit(1);
});
