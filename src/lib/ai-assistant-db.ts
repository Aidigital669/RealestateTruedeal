import { query, queryOne } from '@/lib/db';

let aiSchemaEnsured: Promise<void> | null = null;

export async function ensureAiAssistantSchema(): Promise<void> {
  if (!aiSchemaEnsured) {
    aiSchemaEnsured = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS ai_chat_sessions (
          session_id TEXT PRIMARY KEY,
          requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
          language TEXT NOT NULL DEFAULT 'en',
          pending_relaxation JSONB,
          message_count INT NOT NULL DEFAULT 0,
          total_tokens INT NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
        );

        CREATE TABLE IF NOT EXISTS ai_chat_messages (
          id SERIAL PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES ai_chat_sessions(session_id) ON DELETE CASCADE,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          matched_property_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_session ON ai_chat_messages(session_id, id);

        CREATE TABLE IF NOT EXISTS ai_usage_logs (
          id SERIAL PRIMARY KEY,
          session_id TEXT,
          model TEXT,
          input_tokens INT NOT NULL DEFAULT 0,
          output_tokens INT NOT NULL DEFAULT 0,
          latency_ms INT NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'ok',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      // Opportunistic retention cleanup of expired sessions
      await query(`DELETE FROM ai_chat_sessions WHERE expires_at < NOW();`).catch(() => {});
    })().catch((err) => {
      aiSchemaEnsured = null;
      throw err;
    });
  }
  return aiSchemaEnsured;
}

export interface AiExtractedRequirements {
  purpose?: 'Buy' | 'Rent' | null;
  minBudget?: number | null;
  maxBudget?: number | null;
  location?: string | null;
  city?: string | null;
  propertyType?: string | null;
  subtype?: string | null;
  configuration?: string | null;
  transactionType?: string | null;
  optionalPreferences?: string | null;
  language?: 'en' | 'hi' | 'hinglish';
}

// Simple in-memory sliding-window rate limiter (25 req / 5 min per key)
const rateBuckets = new Map<string, number[]>();

export function checkAiRateLimit(key: string, maxRequests = 25, windowMs = 5 * 60 * 1000): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxRequests) {
    rateBuckets.set(key, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(key, prev);
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.length === 0 || now - v[v.length - 1] > windowMs) rateBuckets.delete(k);
    }
  }
  return true;
}

export async function getOrCreateAiSession(sessionId: string) {
  await ensureAiAssistantSchema();
  let session = await queryOne<any>(
    `SELECT * FROM ai_chat_sessions WHERE session_id = $1 AND expires_at > NOW();`,
    [sessionId]
  );
  if (!session) {
    session = await queryOne<any>(
      `INSERT INTO ai_chat_sessions (session_id, requirements, language)
       VALUES ($1, '{}'::jsonb, 'en')
       ON CONFLICT (session_id) DO UPDATE SET
         expires_at = NOW() + INTERVAL '7 days',
         updated_at = NOW()
       RETURNING *;`,
      [sessionId]
    );
  }
  const messages = await query<any>(
    `SELECT role, content, created_at FROM ai_chat_messages WHERE session_id = $1 ORDER BY id ASC LIMIT 24;`,
    [sessionId]
  );
  return { session, messages };
}
