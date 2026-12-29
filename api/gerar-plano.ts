import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { Plano, User } from '../src/types'
import {
  montarFichas,
  revisarFichas,
  triar,
  type ContextoTreino,
  type Rascunho,
} from './_core.js'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { garantirTabelas } from './_schema.js'

// Cada agente usa uma requisição própria: juntos passariam dos 60 s do Hobby.
//   POST { etapa: 'montar' }  -> { liberado: true, fichas } (prévia; o rascunho fica no servidor)
//                              | { liberado: false, resumo, alertas, fontes }
//   POST { etapa: 'revisar' } -> { liberado: true, plano } (plano salvo)
//                              | { liberado: false, resumo, alertas, fontes }
export const config = { maxDuration: 60 }

const TZ = 'America/Sao_Paulo'

async function contexto(userId: string): Promise<ContextoTreino> {
  const [r] = await sql`
    select count(*) as total,
      count(distinct (data at time zone ${TZ})::date)
        filter (where data > now() - interval '28 days') as dias
    from workout_sessions where user_id = ${userId}`
  const dias = Number(r.dias)
  return {
    treinosRegistrados: Number(r.total),
    treinosPorSemana: dias ? Math.max(1, Math.round(dias / 4)) : null,
  }
}

async function montar(userId: string, user: User) {
  const [atual] = await sql`select fichas from plans where user_id = ${userId}`
  const ctx = await contexto(userId)
  const cancelar = new AbortController()
  const montagem = montarFichas(
    userId,
    user,
    ctx,
    atual?.fichas as Plano['fichas'] | undefined,
    cancelar.signal,
  )
  montagem.catch(() => {}) // o erro é tratado no await abaixo, se chegar lá
  const negado = await triar(userId, user, ctx)
  if (negado) {
    cancelar.abort()
    await sql`delete from plan_drafts where user_id = ${userId}`
    return negado
  }
  const rascunho = await montagem
  await sql`
    insert into plan_drafts (user_id, rascunho) values (${userId}, ${JSON.stringify(rascunho)}::jsonb)
    on conflict (user_id) do update set rascunho = excluded.rascunho, criado_em = now()`
  return { liberado: true, fichas: rascunho.fichas }
}

async function revisar(userId: string, user: User) {
  // Só revisa um rascunho recente: o perfil pode ter mudado desde um antigo.
  const [d] = await sql`
    select rascunho from plan_drafts
    where user_id = ${userId} and criado_em > now() - interval '15 minutes'`
  if (!d) return null
  const r = await revisarFichas(userId, user, await contexto(userId), d.rascunho as Rascunho)
  if (!r.liberado) {
    await sql`delete from plan_drafts where user_id = ${userId}`
    return r
  }

  // Mantém a duração do plano anterior (se houver) e o arquiva no histórico.
  const [atual] = await sql`
    select fichas, gerado_em, semanas from plans where user_id = ${userId}`
  const plano: Plano = {
    fichas: r.fichas,
    geradoEm: new Date().toISOString(),
    semanas: (atual?.semanas as number | undefined) ?? 6,
    revisao: r.revisao,
  }
  if (atual) {
    await sql`
      insert into plans_history (user_id, fichas, gerado_em, semanas)
      values (${userId}, ${JSON.stringify(atual.fichas)}::jsonb, ${atual.gerado_em}, ${atual.semanas})`
  }
  await sql`
    insert into plans (user_id, fichas, gerado_em, semanas, revisao)
    values (${userId}, ${JSON.stringify(plano.fichas)}::jsonb, ${plano.geradoEm}, ${plano.semanas},
      ${JSON.stringify(plano.revisao)}::jsonb)
    on conflict (user_id) do update set
      fichas = excluded.fichas, gerado_em = excluded.gerado_em, semanas = excluded.semanas,
      revisao = excluded.revisao`
  await sql`delete from plan_drafts where user_id = ${userId}`
  return { liberado: true, plano }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }

  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  const etapa = (req.body as { etapa?: unknown } | undefined)?.etapa
  if (etapa !== 'montar' && etapa !== 'revisar') {
    // Aba aberta com a versão antiga do app, que não enviava a etapa.
    res.status(400).json({ error: 'O app foi atualizado. Recarregue a página e tente de novo.' })
    return
  }

  try {
    await garantirTabelas()
    // Perfil vem do banco (fonte de verdade), não do corpo da requisição.
    const rows = await sql`
      select nome, idade, peso, altura, sexo, anamnese, meta
      from profiles where user_id = ${userId}`
    if (rows.length === 0) {
      res.status(400).json({ error: 'Complete seu perfil antes de gerar o plano.' })
      return
    }
    const user = rows[0] as User

    const r = etapa === 'montar' ? await montar(userId, user) : await revisar(userId, user)
    if (!r) {
      res.status(409).json({ error: 'As fichas expiraram antes da revisão. Gere de novo.' })
      return
    }
    res.status(200).json(r)
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro ao gerar o plano.',
    })
  }
}
