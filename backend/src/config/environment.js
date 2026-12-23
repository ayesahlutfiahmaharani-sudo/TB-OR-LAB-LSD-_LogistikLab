import 'dotenv/config';
import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z
    .string()
    .url()
    .refine((value) => new URL(value).origin === value, {
      message: 'Harus berupa origin saja, misalnya http://localhost:5173',
    }),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_SSL_CA: z.string().min(1).optional(),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET harus memiliki minimal 32 karakter')
    .refine((value) => !/^(ganti|replace|change[-_ ]?me)/i.test(value.trim()), {
      message: 'Ganti JWT_SECRET placeholder dengan secret acak yang tidak dibagikan',
    }),
  JWT_EXPIRES_IN: z.string().min(1).default('8h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(31).default(10),
});

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `- ${issue.path.join('.') || 'environment'}: ${issue.message}`)
    .join('\n');

  throw new Error(`Konfigurasi environment tidak valid:\n${details}`);
}

export const env = result.data;