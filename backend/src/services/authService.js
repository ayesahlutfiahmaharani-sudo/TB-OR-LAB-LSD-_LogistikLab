import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/environment.js';
import { pool } from '../config/database.js';

function toPublicUser(user) {
  return {
    id_pengguna: user.id_pengguna,
    nama: user.nama,
    username: user.username,
    peran: user.peran,
  };
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function registerUser({ nama, username, password }) {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  let result;

  try {
    [result] = await pool.execute(
      'INSERT INTO pengguna (nama, username, password, peran) VALUES (?, ?, ?, ?)',
      [nama, username, passwordHash, 'dosen_asisten'],
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'Username sudah digunakan');
    }

    throw error;
  }

  return toPublicUser({
    id_pengguna: result.insertId,
    nama,
    username,
    peran: 'dosen_asisten',
  });
}

export async function loginUser({ username, password }) {
  const [users] = await pool.execute(
    'SELECT id_pengguna, nama, username, password, peran FROM pengguna WHERE username = ?',
    [username],
  );
  const user = users[0];

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw httpError(401, 'Username atau password salah');
  }

  const token = jwt.sign(
    { jti: randomUUID() },
    env.JWT_SECRET,
    {
      subject: String(user.id_pengguna),
      expiresIn: env.JWT_EXPIRES_IN,
    },
  );

  return {
    token,
    pengguna: toPublicUser(user),
  };
}

export async function authenticateToken(token) {
  let claims;
  try {
    claims = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw httpError(401, 'Token tidak valid atau kedaluwarsa');
  }

  if (
    typeof claims !== 'object' ||
    !claims ||
    typeof claims.sub !== 'string' ||
    !/^[1-9]\d*$/.test(claims.sub) ||
    typeof claims.jti !== 'string' ||
    typeof claims.exp !== 'number'
  ) {
    throw httpError(401, 'Token tidak valid atau kedaluwarsa');
  }

  const [revokedTokens] = await pool.execute(
    'SELECT jti FROM auth_token_revocations WHERE jti = ? AND expires_at > UNIX_TIMESTAMP()',
    [claims.jti],
  );

  if (revokedTokens.length > 0) {
    throw httpError(401, 'Token tidak valid atau kedaluwarsa');
  }

  const [users] = await pool.execute(
    'SELECT id_pengguna, nama, username, peran FROM pengguna WHERE id_pengguna = ?',
    [Number(claims.sub)],
  );
  const user = users[0];

  if (!user) {
    throw httpError(401, 'Token tidak valid atau kedaluwarsa');
  }

  return {
    user: toPublicUser(user),
    auth: { jti: claims.jti, exp: claims.exp },
  };
}

export async function revokeToken({ jti, exp }) {
  await pool.execute(
    'DELETE FROM auth_token_revocations WHERE expires_at <= UNIX_TIMESTAMP()',
  );
  await pool.execute(
    'INSERT INTO auth_token_revocations (jti, expires_at) VALUES (?, ?)',
    [jti, exp],
  );
}
