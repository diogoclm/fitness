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
  })().catch((e) => {
    pronto = null
    throw e
  })
  return pronto
}
