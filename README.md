# FitAI 🏋️

MVP de app de fitness (mobile-first, em português do Brasil) que gera planos de
treino personalizados com a **Claude API**. O frontend é uma SPA (Vite/React) e
toda a lógica de servidor roda em **funções serverless** (`api/`): autenticação
(login/senha) e dados ficam no **Postgres**; a chave da Claude fica **somente no
servidor**. Cada usuário tem conta própria — perfil, plano e histórico
sincronizam entre dispositivos.

## Telas

0. **Login / Cadastro** — email + senha.
1. **Onboarding** — nome, idade, peso, altura, sexo, anamnese e meta.
2. **Plano gerado** — 3 fichas (A, B, C) com 5–6 exercícios cada (séries, repetições, dica e foto), criadas pela Claude.
3. **Execução do treino** — exercício atual em destaque com foto do movimento (alterna posição inicial/final), navegação anterior/próximo, timer de intervalo (60s, com −15s/+15s, beep e vibração) e "Finalizar Treino".
4. **Histórico** — calendário mensal com os dias treinados (e a estrela de cada semana; tocar num dia filtra a lista) + lista dos treinos concluídos (data, ficha, duração).
5. **Progresso** — dias de treino na semana, no mês e no ano, com metas; estrelas semanais
   (**5+ dias = Dourada**, **4 = Prata**, **3 = Bronze**; valem 3/2/1 pontos); metas de
   semestre e ano (em dias ou pontos de estrela) com um prêmio que é liberado ao bater a meta.
6. **Desafios** — competição em grupo estilo GymRats: crie um desafio (nome + datas), convide
   por código ou link (`/convite/CODIGO`), ranking por check-ins (1 por dia com treino;
   desempate pelo tempo total) e feed de atividade dos participantes.

Navegação inferior: **Plano · Histórico · Progresso · Desafios · Perfil**.

> "Treino" nas contagens = **dia** com pelo menos uma sessão; a semana vai de segunda a
> domingo. Os desafios contam os dias no fuso de Brasília.

## Fotos dos exercícios

As fotos vêm do [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
(domínio público, ~870 exercícios com foto da posição inicial e final), servidas
pelo CDN jsDelivr — nenhuma imagem é gerada por IA nem armazenada por nós.

Como os nomes do plano são em português e variam ("Tríceps Polia Alta no Multi
Cross (Corda)"), a Claude escolhe, uma única vez por nome, o exercício
equivalente do catálogo (`api/_catalogo-exercicios.ts`, gerado a partir do
`dist/exercises.json` do projeto). A escolha fica em cache na tabela
`exercise_images` (nome normalizado → id), então nomes repetidos entre usuários
e planos não custam nada. Quando não há equivalente, o exercício fica sem foto.

Endpoint: `POST /api/imagens-exercicios` `{ nomes: string[] }` →
`{ [nome]: string[] | null }`.

## Stack

- React + Vite + TypeScript
- Tailwind CSS v4
- `@anthropic-ai/sdk` no servidor (modelo `claude-sonnet-4-6`)
- Funções serverless (Vercel) em `api/`
- **Postgres** (Vercel Postgres / Neon) via `@neondatabase/serverless`
- Auth caseiro: senha com **bcryptjs** + sessão **JWT** (`jose`) em cookie `httpOnly`

## Rodar localmente

```bash
npm install
cp .env.example .env      # preencha as 3 variáveis (abaixo)
npm run db:init           # cria as tabelas no Postgres (idempotente)
npm run dev
```

Abra http://localhost:5173.

No `.env` (nenhuma tem prefixo `VITE_`, então nada vai pro navegador):

```
ANTHROPIC_API_KEY=sk-ant-...        # https://console.anthropic.com (precisa saldo)
DATABASE_URL=postgresql://...        # connection string do Vercel Postgres / Neon
AUTH_SECRET=...                      # gere: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Em dev, um plugin do Vite serve as rotas `/api/*` (mesmos handlers que viram
serverless functions em produção) lendo essas variáveis via `process.env`.

> Editou o `.env` com o servidor rodando? **Reinicie** o `npm run dev`.

## Deploy (Vercel)

1. Vercel → projeto → aba **Storage** → **Create Database → Postgres** (Neon).
   Conecte ao projeto (injeta `DATABASE_URL` automaticamente).
2. **Settings → Environment Variables** (Production + Preview): adicione
   `ANTHROPIC_API_KEY` e `AUTH_SECRET`. (`DATABASE_URL` já entra pela integração.)
3. Crie as tabelas uma vez, apontando para o banco de produção:
   `DATABASE_URL` no `.env` local → `npm run db:init` (ou rode o SQL no editor do Neon).
4. Suba o repo no GitHub e faça o deploy. Framework **Vite** é detectado; a pasta
   `api/` vira serverless functions sozinha.
5. URL pública funciona em qualquer celular. (Opcional) "Adicionar à Tela de
   Início" pra usar como app.

> Chaves e segredos ficam só no servidor da Vercel — nunca vão ao navegador.
> O `.env` local está no `.gitignore` e não deve ser commitado.

## Segurança

- Senhas: hash **bcryptjs** (nunca texto puro).
- Sessão: **JWT** assinado com `AUTH_SECRET`, em cookie **`httpOnly`** (`SameSite=Lax`,
  `Secure` em produção) — resistente a roubo via XSS.
- Todo endpoint de dados valida a sessão e usa o `user_id` do token (nunca um id
  vindo do cliente) → contas isoladas.
- **Fora do escopo deste MVP** (melhorias recomendadas para produção real):
  rate-limiting no login, verificação de e-mail e recuperação de senha.

## Scripts

| Comando           | O que faz                       |
| ----------------- | ------------------------------- |
| `npm run dev`     | Servidor de desenvolvimento     |
| `npm run build`   | Type-check + build de produção  |
| `npm run preview` | Pré-visualiza o build           |

## Estrutura

```
api/
  _core.ts         # lógica da geração (servidor) — chamada à Claude
  _db.ts           # conexão Postgres (Neon)
  _auth.ts         # hash de senha, JWT, cookies de sessão
  _imagens.ts      # casa nome do exercício com o free-exercise-db (via Claude)
  _catalogo-exercicios.ts  # catálogo enxuto do free-exercise-db (gerado)
  gerar-plano.ts   # gera plano (exige sessão; lê perfil do banco; persiste)
  imagens-exercicios.ts    # POST fotos dos exercícios (cache em exercise_images)
  profile.ts       # GET/PUT perfil
  plan.ts          # GET/PUT plano
  sessions.ts      # GET/POST histórico de treinos
  goals.ts         # GET/PUT metas (semana/mes/semestre/ano + prêmio)
  challenges.ts    # desafios: listar, detalhar (ranking + feed), criar, entrar, sair, excluir
  _schema.ts       # cria as tabelas de metas/desafios sob demanda (idempotente)
  auth/
    register.ts  login.ts  logout.ts  me.ts
scripts/
  init-db.ts       # cria as tabelas (npm run db:init)
src/
  lib/api.ts       # frontend: wrapper fetch dos endpoints
  auth/AuthProvider.tsx  # contexto: sessão + dados do usuário
  lib/datas.ts     # calendário, contagens por período, estrelas e pontos
  components/      # BottomNav, RestTimer, ImagemExercicio, Calendario, Estrela
  hooks/           # useImagensExercicios (busca + cache em memória das fotos)
  screens/         # Login, Onboarding, Plano, Treino, Historico, Progresso,
                   # Desafios, Desafio, Convite, Perfil
  types.ts
  App.tsx          # rotas + proteção por sessão/perfil
vite.config.ts     # plugin que serve /api/* em dev
```
