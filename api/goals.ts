import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { garantirTabelas } from './_schema.js'
import type { MetaPeriodo, Periodo, UnidadeMeta } from '../src/types'

const PERIODOS: Periodo[] = ['semana', 'mes', 'semestre', 'ano']
const UNIDADES: UnidadeMeta[] = ['treinos', 'pontos']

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
        select periodo, alvo, unidade, premio
        from goals where user_id = ${userId}`
      const metas: MetaPeriodo[] = rows.map((r) => ({
        periodo: r.periodo,
        alvo: r.alvo,
        unidade: r.unidade,
        premio: r.premio,
      }))
      res.status(200).json(metas)
      return
    }

    // PUT: substitui o conjunto de metas do usuário.
    if (req.method === 'PUT') {
      const lista = Array.isArray(req.body) ? (req.body as MetaPeriodo[]) : null
      if (!lista) {
        res.status(400).json({ error: 'Metas inválidas.' })
        return
      }
      const metas: MetaPeriodo[] = []
      for (const m of lista) {
        const alvo = Math.round(Number(m?.alvo))
        if (!PERIODOS.includes(m?.periodo) || !(alvo >= 1 && alvo <= 1000)) {
          res.status(400).json({ error: 'Meta inválida.' })
          return
        }
        // Pontos de estrela só fazem sentido em períodos com várias semanas.
        const unidade: UnidadeMeta =
          (m.periodo === 'semestre' || m.periodo === 'ano') &&
          UNIDADES.includes(m.unidade)
            ? m.unidade
            : 'treinos'
        const premio = String(m.premio ?? '').trim().slice(0, 200)
        metas.push({ periodo: m.periodo, alvo, unidade, premio })
      }

      for (const m of metas) {
        await sql`
          insert into goals (user_id, periodo, alvo, unidade, premio)
          values (${userId}, ${m.periodo}, ${m.alvo}, ${m.unidade}, ${m.premio})
          on conflict (user_id, periodo) do update set
            alvo = excluded.alvo, unidade = excluded.unidade, premio = excluded.premio`
      }
      const manter = metas.map((m) => m.periodo)
      await sql`
        delete from goals
        where user_id = ${userId} and not (periodo = any(${manter}::text[]))`
      res.status(200).json(metas)
      return
    }

    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro nas metas.',
    })
  }
}
