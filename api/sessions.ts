import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import type { Sessao } from '../src/types'
import { randomUUID } from 'node:crypto'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  try {
    if (req.method === 'GET') {
      const rows = await sql`
        select id, ficha_id, ficha_nome, data, duracao_seg
        from workout_sessions where user_id = ${userId}
        order by data desc`
      const sessoes: Sessao[] = rows.map((r) => ({
        id: r.id,
        fichaId: r.ficha_id,
        fichaNome: r.ficha_nome,
        data: new Date(r.data).toISOString(),
        duracaoSeg: r.duracao_seg,
      }))
      res.status(200).json(sessoes)
      return
    }

    if (req.method === 'POST') {
      const s = (req.body ?? {}) as Sessao
      if (!s.fichaId) {
        res.status(400).json({ error: 'Sessão inválida.' })
        return
      }
      // Usa o id gerado no app (para que apagar logo depois funcione sem recarregar).
      const id =
        typeof s.id === 'string' && UUID_RE.test(s.id) ? s.id : randomUUID()
      await sql`
        insert into workout_sessions (id, user_id, ficha_id, ficha_nome, data, duracao_seg)
        values (${id}, ${userId}, ${s.fichaId}, ${s.fichaNome}, ${s.data}, ${s.duracaoSeg})
        on conflict (id) do nothing`
      res.status(200).json({ ok: true, id })
      return
    }

    if (req.method === 'DELETE') {
      const id = (req.query?.id as string | undefined) ?? undefined
      if (id) {
        await sql`
          delete from workout_sessions where user_id = ${userId} and id = ${id}`
      } else {
        // sem id => limpa todo o histórico do usuário
        await sql`delete from workout_sessions where user_id = ${userId}`
      }
      res.status(200).json({ ok: true })
      return
    }

    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro nas sessões.',
    })
  }
}
