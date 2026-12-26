import type { VercelRequest, VercelResponse } from '@vercel/node'
import { randomInt } from 'node:crypto'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { garantirTabelas } from './_schema.js'
import type { DesafioDetalhe, DesafioResumo } from '../src/types'

// Desafios em grupo (estilo GymRats): cada dia com treino feito no app entre
// início e fim (inclusive) vale 1 check-in (app web ou Apple Watch). Treinos
// lançados à mão, pela API ou importados do app Saúde não contam (evita encher o ranking com treinos retroativos). Os dias são contados no fuso de
// Brasília, igual ao app.
const TZ = 'America/Sao_Paulo'
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sem 0/O/1/I
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function gerarCodigo(): string {
  let c = ''
  for (let i = 0; i < 6; i++) c += ALFABETO[randomInt(ALFABETO.length)]
  return c
}

class ErroUsuario extends Error {
  status: number
  constructor(msg: string, status = 400) {
    super(msg)
    this.status = status
  }
}

async function listar(userId: string): Promise<DesafioResumo[]> {
  const rows = await sql`
    select c.id, c.nome, c.codigo,
      to_char(c.inicio, 'YYYY-MM-DD') as inicio,
      to_char(c.fim, 'YYYY-MM-DD') as fim,
      c.criador_id = ${userId} as sou_criador,
      (select count(*) from challenge_members x where x.challenge_id = c.id) as membros
    from challenges c
    join challenge_members m on m.challenge_id = c.id and m.user_id = ${userId}
    order by c.fim desc, c.criado_em desc`
  return rows.map((r) => ({
    id: r.id,
    nome: r.nome,
    codigo: r.codigo,
    inicio: r.inicio,
    fim: r.fim,
    membros: Number(r.membros),
    souCriador: r.sou_criador,
  }))
}

async function detalhar(userId: string, id: string): Promise<DesafioDetalhe> {
  if (!UUID_RE.test(id)) throw new ErroUsuario('Desafio não encontrado.', 404)
  const [c] = await sql`
    select c.id, c.nome, c.codigo,
      to_char(c.inicio, 'YYYY-MM-DD') as inicio,
      to_char(c.fim, 'YYYY-MM-DD') as fim,
      c.criador_id = ${userId} as sou_criador
    from challenges c
    join challenge_members m on m.challenge_id = c.id and m.user_id = ${userId}
    where c.id = ${id}`
  if (!c) throw new ErroUsuario('Desafio não encontrado.', 404)

  const [ranking, feed] = await Promise.all([
    sql`
      select m.user_id, coalesce(nullif(p.nome, ''), 'Atleta') as nome,
        count(distinct (s.data at time zone ${TZ})::date) as dias,
        -- Une os intervalos (data = fim do treino): o mesmo treino gravado no
        -- celular e no relógio não soma tempo em dobro.
        coalesce((
          select round(sum(extract(epoch from upper(i) - lower(i))))
          from unnest(range_agg(tstzrange(
            s.data - make_interval(secs => s.duracao_seg), s.data))) as i
        ), 0) as segundos
      from challenge_members m
      left join profiles p on p.user_id = m.user_id
      left join workout_sessions s on s.user_id = m.user_id
        and s.origem in ('app', 'watch')
        and (s.data at time zone ${TZ})::date between ${c.inicio}::date and ${c.fim}::date
      where m.challenge_id = ${id}
      group by m.user_id, p.nome
      order by dias desc, segundos desc, nome asc`,
    sql`
      select s.id, s.user_id, coalesce(nullif(p.nome, ''), 'Atleta') as nome,
        s.ficha_nome, s.data, s.duracao_seg
      from workout_sessions s
      join challenge_members m on m.user_id = s.user_id and m.challenge_id = ${id}
      left join profiles p on p.user_id = s.user_id
      where s.origem in ('app', 'watch')
        and (s.data at time zone ${TZ})::date between ${c.inicio}::date and ${c.fim}::date
      order by s.data desc
      limit 40`,
  ])

  return {
    id: c.id,
    nome: c.nome,
    codigo: c.codigo,
    inicio: c.inicio,
    fim: c.fim,
    membros: ranking.length,
    souCriador: c.sou_criador,
    ranking: ranking.map((r) => ({
      nome: r.nome,
      dias: Number(r.dias),
      segundos: Number(r.segundos),
      souEu: r.user_id === userId,
    })),
    feed: feed.map((s) => ({
      id: s.id,
      nome: s.nome,
      fichaNome: s.ficha_nome ?? 'Treino',
      data: new Date(s.data).toISOString(),
      duracaoSeg: s.duracao_seg,
      souEu: s.user_id === userId,
    })),
  }
}

async function criar(
  userId: string,
  body: { nome?: string; inicio?: string; fim?: string },
): Promise<string> {
  const nome = String(body.nome ?? '').trim().slice(0, 60)
  const { inicio, fim } = body
  if (!nome) throw new ErroUsuario('Dê um nome ao desafio.')
  if (!inicio || !fim || !DATA_RE.test(inicio) || !DATA_RE.test(fim))
    throw new ErroUsuario('Datas inválidas.')
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86_400_000
  if (!(dias >= 0)) throw new ErroUsuario('O fim deve ser depois do início.')
  if (dias > 366) throw new ErroUsuario('O desafio pode durar no máximo 1 ano.')

  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const [row] = await sql`
      insert into challenges (nome, codigo, criador_id, inicio, fim)
      values (${nome}, ${gerarCodigo()}, ${userId}, ${inicio}::date, ${fim}::date)
      on conflict (codigo) do nothing
      returning id`
    if (row) {
      await sql`
        insert into challenge_members (challenge_id, user_id)
        values (${row.id}, ${userId})`
      return row.id
    }
  }
  throw new Error('Não foi possível gerar um código. Tente novamente.')
}

async function entrar(userId: string, codigoBruto: unknown): Promise<string> {
  const codigo = String(codigoBruto ?? '')
    .trim()
    .toUpperCase()
  if (!codigo) throw new ErroUsuario('Informe o código do desafio.')
  const [c] = await sql`
    select id, fim < (now() at time zone ${TZ})::date as encerrado
    from challenges where codigo = ${codigo}`
  if (!c) throw new ErroUsuario('Código não encontrado.', 404)
  if (c.encerrado) throw new ErroUsuario('Esse desafio já terminou.')
  await sql`
    insert into challenge_members (challenge_id, user_id)
    values (${c.id}, ${userId})
    on conflict do nothing`
  return c.id
}

async function sair(userId: string, id: string): Promise<void> {
  if (!UUID_RE.test(id)) return
  await sql`
    delete from challenge_members where challenge_id = ${id} and user_id = ${userId}`
  // Desafio sem ninguém não tem por que existir.
  await sql`
    delete from challenges c where c.id = ${id}
      and not exists (select 1 from challenge_members m where m.challenge_id = c.id)`
}

async function excluir(userId: string, id: string): Promise<void> {
  if (!UUID_RE.test(id)) return
  const rows = await sql`
    delete from challenges where id = ${id} and criador_id = ${userId} returning id`
  if (!rows.length)
    throw new ErroUsuario('Só quem criou o desafio pode excluí-lo.', 403)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  try {
    await garantirTabelas()

    if (req.method === 'GET') {
      const id = req.query?.id as string | undefined
      res.status(200).json(id ? await detalhar(userId, id) : await listar(userId))
      return
    }

    if (req.method === 'POST') {
      const body = (req.body ?? {}) as Record<string, string | undefined>
      switch (body.acao) {
        case 'criar':
          res.status(200).json({ id: await criar(userId, body) })
          return
        case 'entrar':
          res.status(200).json({ id: await entrar(userId, body.codigo) })
          return
        case 'sair':
          await sair(userId, String(body.id ?? ''))
          res.status(200).json({ ok: true })
          return
        case 'excluir':
          await excluir(userId, String(body.id ?? ''))
          res.status(200).json({ ok: true })
          return
      }
      res.status(400).json({ error: 'Ação inválida.' })
      return
    }

    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    if (e instanceof ErroUsuario) {
      res.status(e.status).json({ error: e.message })
      return
    }
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro nos desafios.',
    })
  }
}
