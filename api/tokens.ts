import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { garantirTabelas } from './_schema.js'
import { MAX_TOKENS_ATIVOS, gerarToken } from './_tokens.js'
import type { TokenApi } from '../src/types'

// Gestão dos tokens pessoais (pelo app, com a sessão do usuário).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  try {
    await garantirTabelas()

    if (req.method === 'GET') {
      const rows = await sql`
        select id, nome, prefixo, criado_em, ultimo_uso from api_tokens
        where user_id = ${userId} and revogado_em is null
        order by criado_em desc`
      const tokens: TokenApi[] = rows.map((r) => ({
        id: r.id,
        nome: r.nome,
        prefixo: r.prefixo,
        criadoEm: new Date(r.criado_em).toISOString(),
        ultimoUso: r.ultimo_uso ? new Date(r.ultimo_uso).toISOString() : null,
      }))
      res.status(200).json(tokens)
      return
    }

    // Cria um token. O valor completo volta só nesta resposta.
    if (req.method === 'POST') {
      const nome = String((req.body as { nome?: unknown })?.nome ?? '')
        .trim()
        .slice(0, 60)
      if (!nome) {
        res.status(400).json({ error: 'Dê um nome ao token (ex.: "Planilha").' })
        return
      }
      const [{ n }] = await sql`
        select count(*) as n from api_tokens
        where user_id = ${userId} and revogado_em is null`
      if (Number(n) >= MAX_TOKENS_ATIVOS) {
        res.status(400).json({
          error: `Máximo de ${MAX_TOKENS_ATIVOS} tokens ativos. Revogue algum antes.`,
        })
        return
      }
      const { token, prefixo, hash } = gerarToken()
      const [r] = await sql`
        insert into api_tokens (user_id, nome, prefixo, hash)
        values (${userId}, ${nome}, ${prefixo}, ${hash})
        returning id, criado_em`
      const criado: TokenApi & { token: string } = {
        id: r.id,
        nome,
        prefixo,
        criadoEm: new Date(r.criado_em).toISOString(),
        ultimoUso: null,
        token,
      }
      res.status(200).json(criado)
      return
    }

    // Revoga (para de funcionar na hora).
    if (req.method === 'DELETE') {
      const id = String(req.query?.id ?? '')
      await sql`
        update api_tokens set revogado_em = now()
        where id::text = ${id} and user_id = ${userId} and revogado_em is null`
      res.status(200).json({ ok: true })
      return
    }

    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro nos tokens.',
    })
  }
}
