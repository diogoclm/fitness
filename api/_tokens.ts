// Tokens pessoais da API pública. O token completo só é mostrado ao criar;
// no banco fica apenas o hash SHA-256.
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { sql } from './_db.js'
import type { EscopoToken } from '../src/types'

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
  | { ok: true; userId: string; tokenId: string; escopo: EscopoToken }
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
    returning id, user_id, escopo`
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

  return {
    ok: true,
    userId: t.user_id as string,
    tokenId: t.id as string,
    escopo: t.escopo as EscopoToken,
  }
}

// ---- Pareamento (Apple Watch / app Saúde) ----
// O app web gera um código curto; o aparelho troca o código por um token.
export type EscopoAparelho = Exclude<EscopoToken, 'api'>
export const ehEscopoAparelho = (v: unknown): v is EscopoAparelho =>
  v === 'watch' || v === 'saude'

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sem 0/O/1/I
const TAM_CODIGO = 8
const MINUTOS_CODIGO = 10
const TENTATIVAS_POR_MINUTO = 10

// Um código ativo por usuário e escopo: gerar outro invalida o anterior.
export async function criarCodigoPareamento(
  userId: string,
  escopo: EscopoAparelho,
): Promise<{ codigo: string; expiraEm: string }> {
  let codigo = ''
  for (let i = 0; i < TAM_CODIGO; i++) codigo += ALFABETO[randomInt(ALFABETO.length)]
  const [r] = await sql`
    insert into pair_codes (user_id, escopo, hash, expira_em)
    values (${userId}, ${escopo}, ${hashToken(codigo)},
      now() + make_interval(mins => ${MINUTOS_CODIGO}))
    on conflict (user_id, escopo) do update set
      hash = excluded.hash, expira_em = excluded.expira_em
    returning expira_em`
  return { codigo, expiraEm: new Date(r.expira_em).toISOString() }
}

// Limite por IP na troca de códigos (rota sem token). Só o hash do IP é salvo.
async function dentroDoLimite(req: { headers: Record<string, unknown> }): Promise<boolean> {
  // x-real-ip é definido pela Vercel; em dev não existe.
  const ip = String(req.headers['x-real-ip'] ?? 'local')
  const [r] = await sql`
    insert into pair_rate (chave, janela, n)
    values (${hashToken(ip)}, date_trunc('minute', now()), 1)
    on conflict (chave, janela) do update set n = pair_rate.n + 1
    returning n`
  if (Math.random() < 0.02)
    await sql`delete from pair_rate where janela < now() - interval '1 hour'`
  return Number(r.n) <= TENTATIVAS_POR_MINUTO
}

export type ResultadoPareamento =
  | { ok: true; token: string; escopo: EscopoAparelho }
  | { ok: false; status: 400 | 429; error: string }

export async function trocarCodigo(
  req: { headers: Record<string, unknown> },
  codigoBruto: unknown,
  nomeBruto: unknown,
): Promise<ResultadoPareamento> {
  if (!(await dentroDoLimite(req)))
    return { ok: false, status: 429, error: 'Muitas tentativas. Aguarde um minuto.' }

  const codigo = String(codigoBruto ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  const nome = String(nomeBruto ?? '').trim().slice(0, 60)
  const { token, prefixo, hash } = gerarToken()
  // Consome o código e cria o token no mesmo comando: dois pedidos simultâneos
  // com o mesmo código geram um token só.
  const [t] = await sql`
    with c as (
      delete from pair_codes
      where hash = ${hashToken(codigo)} and expira_em > now()
      returning user_id, escopo
    )
    insert into api_tokens (user_id, nome, prefixo, hash, escopo)
    select user_id,
      coalesce(nullif(${nome}::text, ''),
        case escopo when 'watch' then 'Apple Watch' else 'App Saúde' end),
      ${prefixo}, ${hash}, escopo
    from c
    returning escopo`
  if (!t) return { ok: false, status: 400, error: 'Código inválido ou expirado.' }
  return { ok: true, token, escopo: t.escopo as EscopoAparelho }
}
