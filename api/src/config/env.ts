import { z } from 'zod'

const nonEmpty = (fallback: string) =>
  z.preprocess((val) => (val === '' ? undefined : val), z.string().min(1).default(fallback))

const schema = z.object({
  DATABASE_URL: z
    .string()
    .min(1)
    .optional()
    .transform((val, ctx) => {
      if (val) return val
      if (process.env.NODE_ENV === 'test') {
        return 'postgresql://balcao:balcao@127.0.0.1:5432/balcao_test'
      }
      ctx.addIssue({ code: 'custom', message: 'DATABASE_URL is required' })
      return z.NEVER
    }),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.number().int().positive().default(4000)),
  CORS_ORIGIN: nonEmpty('http://localhost:5173'),
  JWT_SECRET: nonEmpty('dev-secret'),
  AI_MODE: z.preprocess((val) => (val === '' ? undefined : val), z.enum(['fake', 'openai']).default('fake')),
  OPENAI_API_KEY: z.string().optional().default(''),
  UPLOAD_DIR: nonEmpty('/tmp/balcao/uploads'),
  TRIAGE_INTERVAL_MS: z.preprocess(
    (val) => (val === '' ? undefined : val),
    z.coerce.number().int().positive().default(2000),
  ),
})

export const env = schema.parse(process.env)
