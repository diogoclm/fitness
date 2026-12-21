// Tokens pessoais da API pública. O token completo só é mostrado ao criar;
// no banco fica apenas o hash SHA-256.
import { createHash, randomBytes } from 'node:crypto'
import { sql } from './_db.js'

export const LIMITE_POR_MINUTO = 60
export const MAX_TOKENS_ATIVOS = 10

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function gerarToken(): { token: string; prefixo: string; hash: string } {
  const token = `fit_${randomBytes(24).toString('base64url')}`
  return { token, prefixo: token.slice(0, 12), hash: hashToken(token) }
}

export type ResultadoToken =
  | { ok: true; userId: string; tokenId: string }
  | { ok: false; status: 401 | 429; error: string }

// Lê "Authorization: Bearer fit_…", confere o token e aplica o limite por minuto.
export async function autenticarToken(req: {
  headers: Record<string, unknown>
}): Promise<ResultadoToken> {
  const raw = req.headers['authorization']
  const m = typeof raw === 'string' ? /^Bearer\s+(fit_[A-Za-z0-9_-]{20,})\s*$/.exec(raw) : null
  if (!m)
    return {
      ok: false,
      status: 401,
      error: 'Envie o token no cabeçalho "Authorization: Bearer fit_…".',
    }

  const [t] = await sql`
    update api_tokens set ultimo_uso = now()
    where hash = ${hashToken(m[1])} and revogado_em is null
    returning id, user_id`
  if (!t) return { ok: false, status: 401, error: 'Token inválido ou revogado.' }

  const [r] = await sql`
    insert into api_rate (token_id, janela, n)
    values (${t.id}, date_trunc('minute', now()), 1)
    on conflict (token_id, janela) do update set n = api_rate.n + 1
    returning n`
  // Limpeza ocasional das janelas antigas.
  if (Math.random() < 0.02)
    await sql`delete from api_rate where janela < now() - interval '1 hour'`
  if (Number(r.n) > LIMITE_POR_MINUTO)
    return {
      ok: false,
      status: 429,
      error: `Limite de ${LIMITE_POR_MINUTO} requisições por minuto atingido. Tente de novo em instantes.`,
    }

  return { ok: true, userId: t.user_id as string, tokenId: t.id as string }
}
