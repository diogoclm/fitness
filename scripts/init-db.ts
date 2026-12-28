// Cria as tabelas do FitAI. Idempotente (CREATE ... IF NOT EXISTS).
// Uso: npm run db:init  (precisa de DATABASE_URL no .env)
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url) {
  console.error('❌ DATABASE_URL não definida. Coloque no .env e tente de novo.')
  process.exit(1)
}

const sql = neon(url)

const statements = [
  `create extension if not exists pgcrypto`,
  `create table if not exists users (
     id uuid primary key default gen_random_uuid(),
     email text unique not null,
     password_hash text not null,
     created_at timestamptz default now()
   )`,
  `create table if not exists profiles (
     user_id uuid primary key references users(id) on delete cascade,
     nome text, idade int, peso real, altura int,
     sexo text, anamnese text, meta text
   )`,
  `create table if not exists plans (
     user_id uuid primary key references users(id) on delete cascade,
     fichas jsonb not null,
     gerado_em timestamptz not null
   )`,
  // Duração sugerida do plano (rotação ABC) em semanas — define o prazo/validade.
  `alter table plans add column if not exists semanas int not null default 6`,
  // Planos anteriores arquivados (histórico de planos).
  `create table if not exists plans_history (
     id uuid primary key default gen_random_uuid(),
     user_id uuid references users(id) on delete cascade,
     fichas jsonb not null,
     gerado_em timestamptz not null,
     semanas int not null default 6,
     arquivado_em timestamptz not null default now()
   )`,
  `create index if not exists plans_history_user_idx
     on plans_history (user_id, arquivado_em desc)`,
  // Cache nome do exercício (normalizado) -> id no free-exercise-db (fotos).
  // exercicio_id nulo = já procurou e não há foto equivalente.
  `create table if not exists exercise_images (
     chave text primary key,
     nome text not null,
     exercicio_id text,
     criado_em timestamptz not null default now()
   )`,
  `create table if not exists workout_sessions (
     id uuid primary key default gen_random_uuid(),
     user_id uuid references users(id) on delete cascade,
     ficha_id text, ficha_nome text,
     data timestamptz not null, duracao_seg int not null
   )`,
  `create index if not exists workout_sessions_user_data_idx
     on workout_sessions (user_id, data)`,
  // Metas por período (semana/mes/semestre/ano) com prêmio opcional.
  // (As APIs também criam estas tabelas sozinhas — ver api/_schema.ts.)
  `create table if not exists goals (
     user_id uuid references users(id) on delete cascade,
     periodo text not null,
     alvo int not null,
     unidade text not null default 'treinos',
     premio text not null default '',
     primary key (user_id, periodo)
   )`,
  // Desafios em grupo (estilo GymRats).
  `create table if not exists challenges (
     id uuid primary key default gen_random_uuid(),
     nome text not null,
     codigo text unique not null,
     criador_id uuid references users(id) on delete cascade,
     inicio date not null,
     fim date not null,
     criado_em timestamptz not null default now()
   )`,
  `create table if not exists challenge_members (
     challenge_id uuid references challenges(id) on delete cascade,
     user_id uuid references users(id) on delete cascade,
     entrou_em timestamptz not null default now(),
     primary key (challenge_id, user_id)
   )`,
  `create index if not exists challenge_members_user_idx
     on challenge_members (user_id)`,
  // Origem do treino (app | manual | api) + id externo (evita duplicar importações).
  `alter table workout_sessions add column if not exists origem text not null default 'app'`,
  `alter table workout_sessions add column if not exists external_id text`,
  `create unique index if not exists workout_sessions_external_idx
     on workout_sessions (user_id, origem, external_id)`,
  // Tokens pessoais de API (só o hash) e limite de requisições por minuto.
  `create table if not exists api_tokens (
     id uuid primary key default gen_random_uuid(),
     user_id uuid references users(id) on delete cascade,
     nome text not null,
     prefixo text not null,
     hash text unique not null,
     criado_em timestamptz not null default now(),
     ultimo_uso timestamptz,
     revogado_em timestamptz
   )`,
  `create table if not exists api_rate (
     token_id uuid references api_tokens(id) on delete cascade,
     janela timestamptz not null,
     n int not null default 0,
     primary key (token_id, janela)
   )`,
  // Apple Watch / app Saúde: métricas, data do peso, escopo do token, pareamento.
  `alter table workout_sessions add column if not exists calorias int`,
  `alter table workout_sessions add column if not exists fc_media int`,
  `alter table workout_sessions add column if not exists fc_max int`,
  `alter table workout_sessions add column if not exists metricas_id uuid`,
  `alter table profiles
     add column if not exists peso_em timestamptz not null default now()`,
  `alter table api_tokens add column if not exists escopo text not null default 'api'`,
  `create table if not exists pair_codes (
     user_id uuid references users(id) on delete cascade,
     escopo text not null,
     hash text unique not null,
     expira_em timestamptz not null,
     primary key (user_id, escopo)
   )`,
  `create table if not exists pair_rate (
     chave text not null,
     janela timestamptz not null,
     n int not null default 0,
     primary key (chave, janela)
   )`,
  // Administração: quem é admin (npm run admin) e o consumo de IA por usuário.
  `alter table users add column if not exists admin boolean not null default false`,
  `create table if not exists ai_usage (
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
   )`,
  `create index if not exists ai_usage_user_idx on ai_usage (user_id, criado_em)`,
  // Parecer dos agentes sobre o plano atual e rascunho à espera da revisão.
  `alter table plans add column if not exists revisao jsonb`,
  `create table if not exists plan_drafts (
     user_id uuid primary key references users(id) on delete cascade,
     rascunho jsonb not null,
     criado_em timestamptz not null default now()
   )`,
]

try {
  for (const stmt of statements) {
    await sql.query(stmt)
  }
  console.log('✅ Tabelas criadas/atualizadas com sucesso.')
} catch (e) {
  console.error('❌ Erro ao criar tabelas:', e instanceof Error ? e.message : e)
  process.exit(1)
}
