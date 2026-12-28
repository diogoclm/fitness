import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { ErroEntrada, importarPlano, textoParaFichas, validarFichas } from './_dados.js'
import type { PlanoArquivado } from '../src/types'

// A conversão de texto pela Claude pode passar do timeout padrão.
export const config = { maxDuration: 60 }

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  try {
    if (req.method === 'GET') {
      const rows = await sql`
        select id, fichas, gerado_em, semanas, arquivado_em
        from plans_history where user_id = ${userId}
        order by arquivado_em desc`
      const planos: PlanoArquivado[] = rows.map((r) => ({
        id: r.id,
        fichas: r.fichas,
        geradoEm: new Date(r.gerado_em).toISOString(),
        semanas: r.semanas ?? 6,
        arquivadoEm: new Date(r.arquivado_em).toISOString(),
      }))
      res.status(200).json(planos)
      return
    }

    // Importação de plano antigo:
    //   { acao: 'converter', texto }  -> { fichas }   (prévia, nada é salvo)
    //   { acao: 'importar', fichas, geradoEm, semanas, ativar } -> { plano }
    if (req.method === 'POST') {
      const body = (req.body ?? {}) as Record<string, unknown>
      if (body.acao === 'converter') {
        res.status(200).json({ fichas: await textoParaFichas(body.texto, userId) })
        return
      }
      if (body.acao === 'importar') {
        const plano = await importarPlano(userId, {
          fichas: validarFichas(body.fichas),
          geradoEm: body.geradoEm,
          semanas: body.semanas,
          ativar: body.ativar,
        })
        res.status(200).json({ plano, ativado: body.ativar === true })
        return
      }
      res.status(400).json({ error: 'Ação inválida.' })
      return
    }

    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    if (e instanceof ErroEntrada) {
      res.status(e.status).json({ error: e.message })
      return
    }
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro no histórico de planos.',
    })
  }
}
