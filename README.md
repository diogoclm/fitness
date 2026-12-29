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
2. **Plano gerado** — 3 fichas (A, B, C) com 5–6 exercícios cada (séries, repetições, dica e foto).
   Dois agentes de IA trabalham em sequência: o **técnico** monta as fichas (divisão, qual grupo começa,
   volume) com base em estudos publicados, e o **médico do esporte** confere cada exercício com a
   anamnese, troca o que oferece risco e pode pedir avaliação antes de treinar. Se houver sinal de
   alerta sem avaliação (ex.: dor no peito), nenhum plano é criado. As fichas aparecem assim que o técnico
   termina, bloqueadas até a revisão acabar. A tela mostra o motivo das escolhas,
   as trocas e os estudos. É análise de IA e não substitui consulta médica.
3. **Execução do treino** — exercício atual em destaque com foto do movimento (alterna posição inicial/final), navegação anterior/próximo, timer de intervalo (60s, com −15s/+15s, beep e vibração) e "Finalizar Treino".
4. **Histórico** — calendário mensal com os dias treinados (e a estrela de cada semana; tocar num dia filtra a lista) + lista dos treinos concluídos (data, ficha, duração).
5. **Progresso** — dias de treino na semana, no mês e no ano, com metas; estrelas semanais
   (**5+ dias = Dourada**, **4 = Prata**, **3 = Bronze**; valem 3/2/1 pontos); metas de
   semestre e ano (em dias ou pontos de estrela) com um prêmio que é liberado ao bater a meta.
6. **Desafios** — competição em grupo estilo GymRats: crie um desafio (nome + datas), convide
   por código ou link (`/convite/CODIGO`), ranking por check-ins (1 por dia com treino;
   desempate pelo tempo total) e feed de atividade dos participantes.

7. **Lançar treino** (Histórico → "+ Lançar") — registra treinos já feitos (dia, hora, ficha, duração).
8. **Importar plano** (Planos anteriores → "+ Importar") — cola a ficha antiga em texto livre, a
   Claude organiza em fichas, você confere e salva no histórico ou como plano atual.
9. **API e integrações** (Perfil) — tokens pessoais e documentação da API pública.

Navegação inferior: **Plano · Histórico · Progresso · Desafios · Perfil**.

> Treinos lançados à mão ou pela API contam no calendário, metas e estrelas, mas **não nos
> desafios** (coluna `workout_sessions.origem`: `app` | `manual` | `api`).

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

## API pública (`/api/v1`)

Para cada pessoa enviar dados à própria conta (scripts, planilhas, outros apps). Token pessoal
criado em **Perfil → API e integrações**; vai no cabeçalho `Authorization: Bearer fit_…`.
Só o hash SHA-256 do token fica no banco; revogar corta o acesso na hora. Limite de 60
requisições/minuto por token. Sem CORS (não é para ser chamada de outros sites).

| Método | Rota | O que faz |
| --- | --- | --- |
| POST | `/api/v1/pair` | troca um código de pareamento por um token (única rota sem token) |
| GET | `/api/v1/me` | conta e perfil |
| PUT | `/api/v1/me/peso` | `{ peso, medidoEm }`; só vale se for mais novo que o peso atual |
| GET | `/api/v1/sessions?de=&ate=&limite=` | lista treinos |
| POST | `/api/v1/sessions` | lança 1 treino ou lote (até 500); `externalId` evita duplicar |
| DELETE | `/api/v1/sessions/{id}` | apaga um treino |
| GET | `/api/v1/plans` | plano atual + anteriores |
| POST | `/api/v1/plans` | importa plano (`fichas` ou `texto`; `ativar: true` vira o atual) |
| GET | `/api/v1/stats` | dias de treino (semana/mês/ano), estrelas do ano e metas |

Tudo roda numa única função (`api/v1.ts`); o `vercel.json` reescreve `/api/v1/<rota>` para
`/api/v1?rota=<rota>`. Exemplos prontos em `curl` ficam na própria tela do app.

### Apple Watch e app Saúde

Base para os apps nativos (ainda não existem neste repositório):

1. No app web, com a sessão do usuário: `POST /api/tokens`
   `{ "acao": "parear", "escopo": "watch" | "saude" }` devolve `{ codigo, expiraEm }`.
   O código tem 8 caracteres, vale 10 minutos e só funciona uma vez.
2. No aparelho: `POST /api/v1/pair` `{ codigo, nome? }` devolve `{ token, escopo }`.
   Limite de 10 tentativas por minuto por IP.

O escopo do token define a origem dos treinos. Treinos `watch` contam nos desafios; `saude`,
não. Esses tokens só apagam treinos da própria origem e não importam planos.

- **Treinos** aceitam `calorias`, `fcMedia` e `fcMax` (opcionais). Para `watch` e `saude`,
  `data` é o **fim** do treino; em `manual` e `api`, o começo.
- **Sem duplicar:** use o UUID do `HKWorkout` como `id`. Um treino do Saúde que se sobrepõe a
  um do FitAI (metade do mais curto ou mais) é combinado com ele, em qualquer ordem de
  chegada: fica o do FitAI, com as métricas do Saúde. A resposta conta esses em `combinadas`.
- **Exclusão:** `DELETE /api/v1/sessions/{UUID do HKWorkout}` apaga o treino importado ou, se
  ele foi combinado, remove só as métricas.

## Administração

Contas com `users.admin` veem **Perfil → Gerenciar usuários**: lista de contas com o gasto de
IA de cada uma, edição de e-mail, senha e perfil. Para dar (ou tirar) o acesso, no banco do
`DATABASE_URL`:

```bash
npm run admin -- email@exemplo.com            # torna admin
npm run admin -- email@exemplo.com --remover  # tira o acesso
```

Cada chamada à Claude (montar fichas, revisão de segurança, importar ficha em texto, escolher fotos) grava tokens e
custo em `ai_usage`. O custo é calculado com a tabela de preços de `api/_uso.ts`: ao trocar o
modelo, atualize os preços lá. Rota: `/api/auth/admin` (403 para quem não é admin).

## Stack

- React + Vite + TypeScript
- Tailwind CSS v4
- `@anthropic-ai/sdk` no servidor (fichas: `claude-sonnet-5-6`; importação e fotos: `claude-sonnet-4-6`)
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
  _core.ts         # os dois agentes: técnico (monta) e médico do esporte (revisa)
  _evidencias.ts   # estudos que embasam os agentes (achado + link)
  _db.ts           # conexão Postgres (Neon)
  _auth.ts         # hash de senha, JWT, cookies de sessão
  _imagens.ts      # casa nome do exercício com o free-exercise-db (via Claude)
  _catalogo-exercicios.ts  # catálogo enxuto do free-exercise-db (gerado)
  gerar-plano.ts   # etapa 'montar' (rascunho) e 'revisar' (corrige e salva o plano)
  imagens-exercicios.ts    # POST fotos dos exercícios (cache em exercise_images)
  profile.ts       # GET/PUT perfil
  plan.ts          # GET/PUT plano
  sessions.ts      # GET/POST histórico de treinos (app e lançados à mão)
  tokens.ts        # GET/POST/DELETE tokens pessoais da API
  v1.ts            # API pública (token) — todas as rotas /api/v1/*
  _dados.ts        # validação/gravação de treinos, importação de planos, texto -> fichas
  _tokens.ts       # geração, hash e verificação de tokens + limite por minuto
  goals.ts         # GET/PUT metas (semana/mes/semestre/ano + prêmio)
  challenges.ts    # desafios: listar, detalhar (ranking + feed), criar, entrar, sair, excluir
  _schema.ts       # cria as tabelas de metas/desafios sob demanda (idempotente)
  auth.ts          # /api/auth/* numa função só (limite de 12 funções do plano Hobby)
  _rotas-auth/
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
