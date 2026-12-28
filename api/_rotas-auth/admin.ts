import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from '../_db.js'
import { SENHA_MIN, emailValido, hashSenha, lerSessao, normalizarEmail } from '../_auth.js'
import { garantirTabelas } from '../_schema.js'
import { ErroEntrada, gravarPerfil } from '../_dados.js'
import type { AdminDetalhe, AdminUsuario, Meta, Sexo, User } from '../../src/types'

// Administração (/api/auth/admin). Fica dentro da função de auth por causa do
// limite de 12 funções do plano Hobby. Só para contas com users.admin.
//   GET            -> AdminUsuario[]   (contas e gasto de IA)
//   GET ?id=<id>   -> AdminDetalhe     (perfil e gasto detalhado)
//   PUT ?id=<id>   { email?, senha?, perfil? }
const TZ = 'America/Sao_Paulo'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SEXOS: Sexo[] = ['Masculino', 'Feminino', 'Outro']
const METAS: Meta[] = ['Emagrecimento', 'Hipertrofia', 'Condicionamento', 'Saúde geral']

async function listar(): Promise<AdminUsuario[]> {
  const rows = await sql`
    select u.id, u.email, u.admin, u.created_at, p.nome,
      coalesce(t.n, 0) as treinos, t.ultimo,
      coalesce(g.mes, 0) as custo_mes, coalesce(g.total, 0) as custo_total,
      coalesce(g.n, 0) as chamadas
    from users u
    left join profiles p on p.user_id = u.id
    left join (
      select user_id, count(*) as n, max(data) as ultimo
      from workout_sessions group by user_id
    ) t on t.user_id = u.id
    left join (
      select user_id, count(*) as n, sum(custo_usd) as total,
        sum(custo_usd) filter (where date_trunc('month', criado_em at time zone ${TZ})
          = date_trunc('month', now() at time zone ${TZ})) as mes
      from ai_usage group by user_id
    ) g on g.user_id = u.id
    order by custo_total desc, u.email`
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    nome: r.nome ?? null,
    admin: r.admin,
    criadoEm: r.created_at ? new Date(r.created_at).toISOString() : null,
    treinos: Number(r.treinos),
    ultimoTreino: r.ultimo ? new Date(r.ultimo).toISOString() : null,
    chamadasIA: Number(r.chamadas),
    custoMesUsd: Number(r.custo_mes),
    custoTotalUsd: Number(r.custo_total),
  }))
}

async function detalhar(id: string): Promise<AdminDetalhe> {
  const [[u], porOperacao, porMes] = await Promise.all([
    sql`
      select u.id, u.email, u.admin, p.user_id as tem_perfil,
        p.nome, p.idade, p.peso, p.altura, p.sexo, p.anamnese, p.meta
      from users u left join profiles p on p.user_id = u.id
      where u.id = ${id}`,
    sql`
      select operacao, count(*) as n, sum(custo_usd) as custo,
        sum(tokens_entrada + tokens_cache_escrita + tokens_cache_leitura) as entrada,
        sum(tokens_saida) as saida
      from ai_usage where user_id = ${id}
      group by operacao order by custo desc`,
    sql`
      select to_char(criado_em at time zone ${TZ}, 'YYYY-MM') as mes,
        count(*) as n, sum(custo_usd) as custo
      from ai_usage where user_id = ${id}
      group by 1 order by 1 desc limit 12`,
  ])
  if (!u) throw new ErroEntrada('Usuário não encontrado.', 404)
  return {
    id: u.id,
    email: u.email,
    admin: u.admin,
    perfil: u.tem_perfil
      ? {
          nome: u.nome,
          idade: u.idade,
          peso: u.peso,
          altura: u.altura,
          sexo: u.sexo,
          anamnese: u.anamnese ?? '',
          meta: u.meta,
        }
      : null,
    porOperacao: porOperacao.map((r) => ({
      operacao: r.operacao,
      chamadas: Number(r.n),
      tokensEntrada: Number(r.entrada),
      tokensSaida: Number(r.saida),
      custoUsd: Number(r.custo),
    })),
    porMes: porMes.map((r) => ({
      mes: r.mes,
      chamadas: Number(r.n),
      custoUsd: Number(r.custo),
    })),
  }
}

function validarPerfil(raw: unknown): User {
  const o = (raw ?? {}) as Record<string, unknown>
  const numero = (k: string, min: number, max: number) => {
    const n = o[k]
    if (typeof n !== 'number' || !(n >= min && n <= max))
      throw new ErroEntrada(`"${k}" deve ser um número entre ${min} e ${max}.`)
    return n
  }
  const nome = String(o.nome ?? '').trim().slice(0, 100)
  if (!nome) throw new ErroEntrada('Informe o nome.')
  if (!SEXOS.includes(o.sexo as Sexo)) throw new ErroEntrada('Sexo inválido.')
  if (!METAS.includes(o.meta as Meta)) throw new ErroEntrada('Meta inválida.')
  return {
    nome,
    idade: Math.round(numero('idade', 1, 120)),
    peso: numero('peso', 20, 500),
    altura: Math.round(numero('altura', 50, 260)),
    sexo: o.sexo as Sexo,
    anamnese: String(o.anamnese ?? '').trim().slice(0, 5000),
    meta: o.meta as Meta,
  }
}

async function editar(id: string, body: Record<string, unknown>): Promise<void> {
  // Valida tudo antes de gravar qualquer coisa.
  const perfil = body.perfil == null ? null : validarPerfil(body.perfil)
  const email = body.email == null ? null : normalizarEmail(body.email)
  if (email !== null && !emailValido(email)) throw new ErroEntrada('E-mail inválido.')
  const senha = body.senha == null ? null : String(body.senha)
  if (senha !== null && senha.length < SENHA_MIN)
    throw new ErroEntrada(`A senha deve ter ao menos ${SENHA_MIN} caracteres.`)
  if (email !== null) {
    const [outro] = await sql`select 1 from users where email = ${email} and id <> ${id}`
    if (outro) throw new ErroEntrada('Este e-mail já está em uso por outra conta.', 409)
  }

  const hash = senha === null ? null : await hashSenha(senha)
  const [u] = await sql`
    update users set email = coalesce(${email}::text, email),
      password_hash = coalesce(${hash}::text, password_hash)
    where id = ${id} returning id`
  if (!u) throw new ErroEntrada('Usuário não encontrado.', 404)
  if (perfil) await gravarPerfil(id, perfil)
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const userId = await lerSessao(req)
    if (!userId) {
      res.status(401).json({ error: 'Não autenticado.' })
      return
    }
    await garantirTabelas()
    // Conferido no banco a cada requisição: tirar o acesso vale na hora.
    const [eu] = await sql`select admin from users where id = ${userId}`
    if (!eu?.admin) {
      res.status(403).json({ error: 'Acesso restrito a administradores.' })
      return
    }
    res.setHeader('Cache-Control', 'no-store')

    const id = req.query?.id === undefined ? null : String(req.query.id)
    if (id !== null && !UUID_RE.test(id)) throw new ErroEntrada('Usuário não encontrado.', 404)

    if (req.method === 'GET') {
      res.status(200).json(id ? await detalhar(id) : await listar())
      return
    }
    if (req.method === 'PUT' && id) {
      await editar(id, (req.body ?? {}) as Record<string, unknown>)
      res.status(200).json({ ok: true })
      return
    }
    res.status(405).json({ error: 'Método não permitido.' })
  } catch (e) {
    if (e instanceof ErroEntrada) {
      res.status(e.status).json({ error: e.message })
      return
    }
    res.status(500).json({ error: e instanceof Error ? e.message : 'Erro na administração.' })
  }
}
