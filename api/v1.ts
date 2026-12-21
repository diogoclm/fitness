// API pública v1 — uma única função serverless para todas as rotas /api/v1/*
// (o vercel.json reescreve /api/v1/<rota> para /api/v1?rota=<rota>).
// Autenticação: "Authorization: Bearer fit_…" (token pessoal criado em
// Perfil → API). Não usa cookie e não habilita CORS: é para scripts e
// integrações, não para outros sites no navegador.
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { garantirTabelas } from './_schema.js'
import { autenticarToken } from './_tokens.js'
import {
  ErroEntrada,
  MAX_LOTE,
  fichasDaEntrada,
  importarPlano,
  inserirSessoes,
  linhaParaSessao,
  validarSessao,
} from './_dados.js'

// A conversão de texto em fichas (Claude) pode levar alguns segundos.
export const config = { maxDuration: 60 }

const TZ = 'America/Sao_Paulo'
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_CORPO = 1_000_000 // ~1 MB de JSON

const ROTAS = [
  'GET    /api/v1/me',
  'GET    /api/v1/sessions?de=AAAA-MM-DD&ate=AAAA-MM-DD&limite=200',
  'POST   /api/v1/sessions',
  'DELETE /api/v1/sessions/{id}',
  'GET    /api/v1/plans',
  'POST   /api/v1/plans',
  'GET    /api/v1/stats',
]

// Segmentos depois de /api/v1/ (ex.: ['sessions', '<id>']).
function caminho(req: VercelRequest): string[] {
  const q = req.query?.rota
  if (Array.isArray(q) && q.length) return q
  if (typeof q === 'string' && q) return q.split('/').filter(Boolean)
  return new URL(req.url ?? '', 'http://x').pathname
    .replace(/^\/api\/v1\/?/, '')
    .split('/')
    .filter(Boolean)
}

const corpo = (req: VercelRequest) => (req.body ?? {}) as Record<string, unknown>

// ---- Rotas ----
async function me(userId: string) {
  const [u] = await sql`
    select u.email, p.nome, p.idade, p.peso, p.altura, p.sexo, p.meta
    from users u left join profiles p on p.user_id = u.id
    where u.id = ${userId}`
  return {
    email: u.email,
    perfil: u.nome
      ? { nome: u.nome, idade: u.idade, peso: u.peso, altura: u.altura, sexo: u.sexo, meta: u.meta }
      : null,
  }
}

async function listarSessoes(userId: string, req: VercelRequest) {
  const de = String(req.query?.de ?? '')
  const ate = String(req.query?.ate ?? '')
  if ((de && !DATA_RE.test(de)) || (ate && !DATA_RE.test(ate)))
    throw new ErroEntrada('"de" e "ate" devem estar no formato AAAA-MM-DD.')
  const lim = Math.round(Number(req.query?.limite ?? 200))
  const limite = lim >= 1 && lim <= 1000 ? lim : 200
  const rows = await sql`
    select id, ficha_id, ficha_nome, data, duracao_seg, origem, external_id
    from workout_sessions
    where user_id = ${userId}
      and (${de || null}::date is null or (data at time zone ${TZ})::date >= ${de || null}::date)
      and (${ate || null}::date is null or (data at time zone ${TZ})::date <= ${ate || null}::date)
    order by data desc
    limit ${limite}`
  return rows.map(linhaParaSessao)
}

// Aceita um treino, uma lista, ou { sessoes: [...] }.
async function criarSessoes(userId: string, req: VercelRequest) {
  const b = req.body
  const lista: unknown[] = Array.isArray(b)
    ? b
    : Array.isArray((b as { sessoes?: unknown })?.sessoes)
      ? (b as { sessoes: unknown[] }).sessoes
      : [b]
  if (!lista.length) throw new ErroEntrada('Envie pelo menos um treino.')
  if (lista.length > MAX_LOTE)
    throw new ErroEntrada(`Máximo de ${MAX_LOTE} treinos por requisição.`)
  const validos = lista.map((s, i) => validarSessao(s, lista.length > 1 ? i : undefined))
  const ids = await inserirSessoes(userId, 'api', validos)
  return { criadas: ids.length, ignoradas: validos.length - ids.length, ids }
}

async function apagarSessao(userId: string, id: string | undefined) {
  if (!id || !UUID_RE.test(id)) throw new ErroEntrada('Informe o id do treino: /sessions/{id}.')
  const rows = await sql`
    delete from workout_sessions where user_id = ${userId} and id = ${id} returning id`
  if (!rows.length) throw new ErroEntrada('Treino não encontrado.', 404)
  return { ok: true }
}

async function listarPlanos(userId: string) {
  const [[atual], anteriores] = await Promise.all([
    sql`select fichas, gerado_em, semanas from plans where user_id = ${userId}`,
    sql`
      select id, fichas, gerado_em, semanas, arquivado_em from plans_history
      where user_id = ${userId} order by arquivado_em desc`,
  ])
  return {
    atual: atual
      ? {
          fichas: atual.fichas,
          geradoEm: new Date(atual.gerado_em).toISOString(),
          semanas: atual.semanas ?? 6,
        }
      : null,
    anteriores: anteriores.map((r) => ({
      id: r.id,
      fichas: r.fichas,
      geradoEm: new Date(r.gerado_em).toISOString(),
      semanas: r.semanas ?? 6,
      arquivadoEm: new Date(r.arquivado_em).toISOString(),
    })),
  }
}

async function criarPlano(userId: string, req: VercelRequest) {
  const b = corpo(req)
  const fichas = await fichasDaEntrada(b)
  const plano = await importarPlano(userId, {
    fichas,
    geradoEm: b.geradoEm,
    semanas: b.semanas,
    ativar: b.ativar,
  })
  return { plano, ativado: b.ativar === true }
}

// Mesmas regras do app: dias com treino; semana de segunda a domingo;
// estrela por semana (5+ dias ouro, 4 prata, 3 bronze = 3/2/1 pontos).
async function estatisticas(userId: string) {
  const [[c], semanas, metas] = await Promise.all([
    sql`
      with d as (
        select distinct (data at time zone ${TZ})::date as dia
        from workout_sessions where user_id = ${userId}
      ), h as (select (now() at time zone ${TZ})::date as hoje)
      select
        count(*) filter (where dia >= date_trunc('week', hoje)) as semana,
        count(*) filter (where dia >= date_trunc('month', hoje)) as mes,
        count(*) filter (where dia >= date_trunc('year', hoje)) as ano
      from d, h`,
    sql`
      with d as (
        select distinct (data at time zone ${TZ})::date as dia
        from workout_sessions where user_id = ${userId}
      )
      select count(*) as dias from d
      where date_trunc('week', dia) >= date_trunc('year', (now() at time zone ${TZ})::date)
      group by date_trunc('week', dia)`,
    sql`select periodo, alvo, unidade, premio from goals where user_id = ${userId}`,
  ])
  const estrelas = { ouro: 0, prata: 0, bronze: 0, pontos: 0 }
  for (const s of semanas) {
    const n = Number(s.dias)
    const nivel = n >= 5 ? 'ouro' : n === 4 ? 'prata' : n === 3 ? 'bronze' : null
    if (!nivel) continue
    estrelas[nivel]++
    estrelas.pontos += { ouro: 3, prata: 2, bronze: 1 }[nivel]
  }
  return {
    diasDeTreino: { semana: Number(c.semana), mes: Number(c.mes), ano: Number(c.ano) },
    estrelasNoAno: estrelas,
    metas,
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await garantirTabelas()

    const auth = await autenticarToken(req)
    if (!auth.ok) {
      if (auth.status === 429) res.setHeader('Retry-After', '60')
      res.status(auth.status).json({ error: auth.error })
      return
    }
    const { userId } = auth

    if (req.body && JSON.stringify(req.body).length > MAX_CORPO) {
      res.status(413).json({ error: 'Corpo da requisição muito grande (máx. ~1 MB).' })
      return
    }

    const [recurso, id] = caminho(req)
    const rota = `${req.method} ${recurso ?? ''}${id ? '/:id' : ''}`

    switch (rota) {
      case 'GET me':
        res.status(200).json(await me(userId))
        return
      case 'GET sessions':
        res.status(200).json(await listarSessoes(userId, req))
        return
      case 'POST sessions':
        res.status(201).json(await criarSessoes(userId, req))
        return
      case 'DELETE sessions/:id':
        res.status(200).json(await apagarSessao(userId, id))
        return
      case 'GET plans':
        res.status(200).json(await listarPlanos(userId))
        return
      case 'POST plans':
        res.status(201).json(await criarPlano(userId, req))
        return
      case 'GET stats':
        res.status(200).json(await estatisticas(userId))
        return
    }
    res.status(404).json({ error: 'Rota não encontrada.', rotas: ROTAS })
  } catch (e) {
    if (e instanceof ErroEntrada) {
      res.status(e.status).json({ error: e.message })
      return
    }
    res.status(500).json({ error: e instanceof Error ? e.message : 'Erro interno.' })
  }
}
