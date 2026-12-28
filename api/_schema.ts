import { sql } from './_db.js'

// Tabelas de metas e desafios. Criadas sob demanda (idempotente) na primeira
// requisição de cada instância — assim o deploy não depende de rodar migração.
// O mesmo SQL está em scripts/init-db.ts.
let pronto: Promise<void> | null = null

export function garantirTabelas(): Promise<void> {
  pronto ??= (async () => {
    await sql`create table if not exists goals (
      user_id uuid references users(id) on delete cascade,
      periodo text not null,
      alvo int not null,
      unidade text not null default 'treinos',
      premio text not null default '',
      primary key (user_id, periodo)
    )`
    await sql`create table if not exists challenges (
      id uuid primary key default gen_random_uuid(),
      nome text not null,
      codigo text unique not null,
      criador_id uuid references users(id) on delete cascade,
      inicio date not null,
      fim date not null,
      criado_em timestamptz not null default now()
    )`
    await sql`create table if not exists challenge_members (
      challenge_id uuid references challenges(id) on delete cascade,
      user_id uuid references users(id) on delete cascade,
      entrou_em timestamptz not null default now(),
      primary key (challenge_id, user_id)
    )`
    await sql`create index if not exists challenge_members_user_idx
      on challenge_members (user_id)`
    await sql`create index if not exists workout_sessions_user_data_idx
      on workout_sessions (user_id, data)`
    // Origem do treino (app | manual | api) e id externo para não duplicar
    // importações repetidas. Só treinos 'app' contam nos desafios.
    await sql`alter table workout_sessions
      add column if not exists origem text not null default 'app'`
    await sql`alter table workout_sessions add column if not exists external_id text`
    await sql`create unique index if not exists workout_sessions_external_idx
      on workout_sessions (user_id, origem, external_id)`
    // Tokens pessoais de API (só o hash SHA-256 fica salvo).
    await sql`create table if not exists api_tokens (
      id uuid primary key default gen_random_uuid(),
      user_id uuid references users(id) on delete cascade,
      nome text not null,
      prefixo text not null,
      hash text unique not null,
      criado_em timestamptz not null default now(),
      ultimo_uso timestamptz,
      revogado_em timestamptz
    )`
    // Contador de requisições por token e minuto (limite de uso da API).
    await sql`create table if not exists api_rate (
      token_id uuid references api_tokens(id) on delete cascade,
      janela timestamptz not null,
      n int not null default 0,
      primary key (token_id, janela)
    )`
    // Apple Watch / app Saúde: métricas do treino. metricas_id = id do treino do
    // Saúde de onde elas vieram, quando ele foi combinado com um já existente.
    await sql`alter table workout_sessions add column if not exists calorias int`
    await sql`alter table workout_sessions add column if not exists fc_media int`
    await sql`alter table workout_sessions add column if not exists fc_max int`
    await sql`alter table workout_sessions add column if not exists metricas_id uuid`
    // Quando o peso foi medido/editado: uma medição antiga não sobrescreve uma
    // edição mais nova. Perfis já existentes ficam com a data desta migração.
    await sql`alter table profiles
      add column if not exists peso_em timestamptz not null default now()`
    // Escopo do token: api (pessoal) | watch | saude (criados por pareamento).
    await sql`alter table api_tokens
      add column if not exists escopo text not null default 'api'`
    // Códigos de pareamento de uso único (só o hash) e tentativas por minuto.
    await sql`create table if not exists pair_codes (
      user_id uuid references users(id) on delete cascade,
      escopo text not null,
      hash text unique not null,
      expira_em timestamptz not null,
      primary key (user_id, escopo)
    )`
    await sql`create table if not exists pair_rate (
      chave text not null,
      janela timestamptz not null,
      n int not null default 0,
      primary key (chave, janela)
    )`
    // Administração: quem é admin e o consumo de IA de cada usuário.
    await sql`alter table users add column if not exists admin boolean not null default false`
    await sql`create table if not exists ai_usage (
      id bigint generated always as identity primary key,
      user_id uuid references users(id) on delete set null,
      operacao text not null,
      modelo text not null,
      tokens_entrada int not null,
      tokens_saida int not null,
      tokens_cache_escrita int not null default 0,
      tokens_cache_leitura int not null default 0,
      custo_usd numeric(12,6) not null,
      criado_em timestamptz not null default now()
    )`
    await sql`create index if not exists ai_usage_user_idx on ai_usage (user_id, criado_em)`
    // Parecer dos agentes sobre o plano atual e rascunho à espera da revisão.
    await sql`alter table plans add column if not exists revisao jsonb`
    await sql`create table if not exists plan_drafts (
      user_id uuid primary key references users(id) on delete cascade,
      rascunho jsonb not null,
      criado_em timestamptz not null default now()
    )`
  })().catch((e) => {
    pronto = null
    throw e
  })
  return pronto
}
