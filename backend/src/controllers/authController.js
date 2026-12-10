import { z } from 'zod';
import { loginUser, registerUser, revokeToken } from '../services/authService.js';

const registerSchema = z
  .object({
    nama: z.string().max(100),
    username: z
      .string()
      .min(3)
      .max(50)
      .regex(/^[a-zA-Z0-9_.]+$/),
    password: z.string().min(8).max(72),
  })
  .strict();

const loginSchema = z
  .object({
    username: z.string(),
    password: z.string(),
  })
  .strict();

export async function register(req, res) {
  const input = registerSchema.parse(req.body);
  const pengguna = await registerUser(input);

  res.status(201).json({
    status: 'success',
    data: pengguna,
  });
}

export async function login(req, res) {
  const input = loginSchema.parse(req.body);
  const data = await loginUser(input);

  res.status(200).json({
    status: 'success',
    data,
  });
}

export async function logout(req, res) {
  await revokeToken(req.auth);

  res.status(200).json({
    status: 'success',
    data: { message: 'Berhasil logout' },
  });
}

export function me(req, res) {
  res.status(200).json({
    status: 'success',
    data: req.user,
  });
}
