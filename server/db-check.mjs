import { getSharedDatabase } from './db.mjs';
import { getEnvConfig } from './env.mjs';

async function main() {
  const config = getEnvConfig();
  const target = config.databaseUrl ? 'PostgreSQL (DATABASE_URL)' : `SQLite (${config.databasePath})`;
  console.log(`Conectando a ${target}...`);

  const db = await getSharedDatabase();
  const tablas =
    db.engine === 'postgresql'
      ? await db.all(
          "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
        )
      : await db.all(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        );

  const usersRow = await db.get('SELECT COUNT(*) AS c FROM usuarios');
  const prodsRow = await db.get('SELECT COUNT(*) AS c FROM productos');

  console.log(`Motor activo: ${db.engine.toUpperCase()}`);
  console.log(`Tablas listas (${tablas.length}): ${tablas.map((t) => t.name).join(', ')}`);
  console.log(`Usuarios: ${usersRow.c} · Productos: ${prodsRow.c}`);
  await db.close();
}

main().catch((err) => {
  console.error('Error al conectar con la base de datos:', err instanceof Error ? err.message : err);
  process.exit(1);
});
