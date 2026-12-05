import { closeDb, getDbMode, initDb, query } from './index.js';

async function inspect() {
  await initDb();
  console.log(`\nNEXUS ARENA Database Engine: ${getDbMode()}`);

  const tablesRes = await query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
     ORDER BY table_name ASC`
  );

  console.log(`\nFound ${tablesRes.rows.length} PostgreSQL tables:\n`);
  for (const row of tablesRes.rows) {
    const t = row.table_name;
    const countRes = await query(`SELECT COUNT(*)::int AS cnt FROM "${t}"`);
    console.log(`  - ${t.padEnd(28)} ${countRes.rows[0].cnt} rows`);
  }

  const sampleUsers = await query(
    `SELECT u.email, u.display_name, p.gamer_id
     FROM users u
     LEFT JOIN player_profiles p ON p.user_id = u.id
     ORDER BY u.created_at ASC
     LIMIT 10`
  );
  console.log('\nSample users & Universal Gamer IDs:');
  console.table(sampleUsers.rows);
  await closeDb();
}

inspect().catch(async (err) => {
  console.error('[db:inspect] Error:', err.message);
  await closeDb();
  process.exit(1);
});
