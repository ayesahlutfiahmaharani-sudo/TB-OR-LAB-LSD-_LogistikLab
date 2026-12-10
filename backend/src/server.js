import app from './app.js';
import { pool, verifyDatabaseConnection } from './config/database.js';
import { env } from './config/environment.js';

async function startServer() {
  await verifyDatabaseConnection();

  const server = app.listen(env.PORT, () => {
    console.info(`LogistikLab API berjalan di http://localhost:${env.PORT}/api/v1`);
  });

  server.on('error', async (error) => {
    console.error(`Gagal menjalankan HTTP server: ${error.message}`);
    try {
      await pool.end();
    } catch (closeError) {
      console.error(`Gagal menutup koneksi database: ${closeError.message}`);
    }
    process.exitCode = 1;
  });

  return server;
}

startServer().catch(async (error) => {
  console.error(`Gagal menjalankan backend: ${error.message}`);
  try {
    await pool.end();
  } catch (closeError) {
    console.error(`Gagal menutup koneksi database: ${closeError.message}`);
  }
  process.exitCode = 1;
});