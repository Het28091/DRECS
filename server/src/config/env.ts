import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  AGENCY_ID: z.string().regex(/^[a-z][a-z0-9_]{1,31}$/).default('local'),
  MFA_KEY: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  AUDIT_KEY: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  SECURITY_WEBHOOK: z.string().url().optional(),
  PORT: z.string().default('5000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string({ error: 'MONGODB_URI is required' }),
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().regex(/^[1-9]\d{0,6}[smhd]$/).default('8h'),
  CLIENT_URL: z.string().url().default('http://localhost:3000'),
  MAX_FILE_SIZE: z.string().default('5'),
  GEMINI_API_KEY: z.string().trim().default(''),
  GEMINI_MODEL: z.string().regex(/^gemini-[a-z0-9.-]+$/).default('gemini-3.1-flash-lite'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

if (env.NODE_ENV === 'development' && (env.JWT_SECRET.length < 32 || /replace-with|change-me|placeholder/i.test(env.JWT_SECRET))) {
  env.JWT_SECRET = randomBytes(32).toString('hex');
  console.warn('Using an ephemeral development session key. Sessions expire on server restart.');
}
if (env.NODE_ENV === 'production') {
  if (/[?&](?:tlsInsecure|tlsAllowInvalidCertificates|tlsAllowInvalidHostnames|tlsDisableCertificateRevocationCheck|tlsDisableOCSPEndpointCheck)=true(?:&|$)/i.test(env.MONGODB_URI))
    throw Error('Insecure database TLS settings are prohibited.');
  if (env.AGENCY_ID === 'local' || !env.MFA_KEY || !env.AUDIT_KEY ||
      [env.MFA_KEY, env.AUDIT_KEY].some(key => new Set(key.toLowerCase()).size < 10) ||
      new Set([env.MFA_KEY,env.AUDIT_KEY,env.JWT_SECRET].map(s=>s.toLowerCase())).size !== 3)
    throw Error('Configure an agency ID and separate random production keys.');
  if (!env.SECURITY_WEBHOOK || new URL(env.SECURITY_WEBHOOK).protocol !== 'https:')
    throw Error('Configure HTTPS security event delivery.');
  const origin = new URL(env.CLIENT_URL);
  if (origin.protocol !== 'https:' || origin.origin !== env.CLIENT_URL ||
      env.JWT_SECRET.length < 32 || /replace-with|change-me|placeholder/i.test(env.JWT_SECRET) ||
      new Set(env.JWT_SECRET).size < 12) {
    throw new Error('Production requires an HTTPS client origin and a strong JWT secret.');
  }
  for (const endpoint of [process.env.OVERPASS_URL, process.env.GEOCODER_URL]) {
    if (endpoint && new URL(endpoint).protocol !== 'https:') throw new Error('Use HTTPS for map providers.');
  }
}
