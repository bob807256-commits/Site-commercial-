const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const config = require('./config');
if (!config.databaseUrl) console.warn('DATABASE_URL non configurée.');
const pool = new Pool({ connectionString: config.databaseUrl || undefined, ssl: config.pgSsl ? { rejectUnauthorized: false } : false, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8');
  await pool.query(sql);
  if (config.adminEmail && config.adminPasswordHash && !config.adminPasswordHash.includes('PASTE_')) {
    await pool.query('INSERT INTO admins(email,password_hash) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash', [config.adminEmail, config.adminPasswordHash]);
  }
}
module.exports = { pool, initDb };
