const { initDb, pool } = require('../src/db');
initDb().then(()=>{console.log('Tables créées.');return pool.end();}).catch(e=>{console.error(e);process.exit(1);});
