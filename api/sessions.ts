import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { garantirTabelas } from './_schema.js'
import {
  ErroEntrada,
  inserirSessoes,
  linhaParaSessao,
  validarSessao,
} from './_dados.js'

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
        select id, ficha_id, ficha_nome, data, duracao_seg, origem, external_id,
          calorias, fc_media, fc_max
        from workout_sessions where user_id = ${userId}
        order by data desc`
      res.status(200).json(
        rows.map((r) => {
          const { externalId: _, ...sessao } = linhaParaSessao(r)
          return sessao
        }),
      )
      return
    }

    if (req.method === 'POST') {
      const body = (req.body ?? {}) as Record<string, unknown>
      // Pelo app: treino feito agora ('app') ou lançado à mão ('manual').
      const origem = body.origem === 'manual' ? 'manual' : 'app'
      const s = validarSessao(body)
      // Usa o id gerado no app (para que apagar logo depois funcione sem recarregar).
      await inserirSessoes(userId, origem, [s])
      res.status(200).json({ ok: true, id: s.id })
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
    if (e instanceof ErroEntrada) {
      res.status(e.status).json({ error: e.message })
      return
    }
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro nas sessões.',
    })
  }
}
