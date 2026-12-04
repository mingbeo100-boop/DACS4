import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

function resolveServerRoot(): string {
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'prisma', 'schema.prisma'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(__dirname, '../..');
}

const serverRoot = resolveServerRoot();
const customEnvPath = process.env.PEEK_ENV_PATH?.trim();
dotenv.config({
  path: customEnvPath && fs.existsSync(customEnvPath)
    ? customEnvPath
    : path.join(serverRoot, '.env'),
});

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET phải có ít nhất 16 ký tự')
    .default('pulsechat-dev-secret-key-dacs4-2026'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  AI_PROVIDER: z.enum(['auto', 'gemini', 'openai', 'local']).default('auto'),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  OPENAI_API_KEY: z.string().trim().optional(),
  OPENAI_MODEL: z.string().trim().min(1).default('gpt-4o-mini'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Lỗi cấu hình biến môi trường:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const dataRoot = process.env.PEEK_DATA_DIR?.trim() || serverRoot;

export const env = {
  ...parsed.data,
  UPLOAD_DIR: path.join(dataRoot, 'uploads'),
  THUMBS_DIR: path.join(dataRoot, 'uploads', 'thumbs'),
  ALLOWED_ORIGINS: Array.from(
    new Set([
      ...parsed.data.CLIENT_ORIGIN.split(',')
        .map((o) => o.trim())
        .filter(Boolean),
      `http://localhost:${parsed.data.PORT}`,
      `http://127.0.0.1:${parsed.data.PORT}`,
    ]),
  ),
};
