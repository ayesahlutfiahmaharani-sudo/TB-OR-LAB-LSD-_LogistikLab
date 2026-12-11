import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { env } from './environment.js';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: {
    ca: readFileSync(env.DB_SSL_CA),
    rejectUnauthorized: true,
  },
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
});

export async function verifyDatabaseConnection() {
  await pool.query('SELECT 1');
}