export type Sexo = 'Masculino' | 'Feminino' | 'Outro'

export type Meta =
  | 'Emagrecimento'
  | 'Hipertrofia'
  | 'Condicionamento'
  | 'Saúde geral'

export interface User {
  nome: string
  idade: number
  peso: number // kg
  altura: number // cm
  sexo: Sexo
  anamnese: string
  meta: Meta
}

export interface Exercicio {
  nome: string
  series: number
  repeticoes: string // ex.: "10-12" ou "30s"
  dica: string
}

export interface Ficha {
  id: string // letra: A, B, C… (planos importados podem ter mais fichas)
  nome: string
  foco: string
  exercicios: Exercicio[]
}

export interface Plano {
  fichas: Ficha[]
  geradoEm: string // ISO date
  semanas: number // duração sugerida do plano (rotação ABC) → define a validade
  revisao?: RevisaoPlano | null // só em planos gerados pela IA
}

export interface FontePlano {
  texto: string
  url: string
}

// Parecer dos agentes: técnico (justificativa) e médico do esporte (o resto).
export interface RevisaoPlano {
  justificativa: string
  resumo: string
  avaliarAntes: boolean // passar por um médico antes de começar
  alertas: string[]
  trocas: { ficha: string; de: string; para: string; motivo: string }[]
  fontes: FontePlano[]
  editado?: boolean // fichas editadas à mão depois da revisão
}

// A revisão pode não liberar o treino (ex.: dor no peito sem avaliação).
export interface PlanoNaoLiberado {
  liberado: false
  resumo: string
  alertas: string[]
  fontes: FontePlano[]
}
export type ResultadoGeracao = { liberado: true; plano: Plano } | PlanoNaoLiberado

// Fichas do técnico antes da revisão: só para mostrar, ainda sem dicas.
export type FichaPrevia = Omit<Ficha, 'exercicios'> & {
  exercicios: (Omit<Exercicio, 'dica'> & { dica?: string })[]
}
export type ResultadoMontagem = { liberado: true; fichas: FichaPrevia[] } | PlanoNaoLiberado

// Plano arquivado (histórico de planos anteriores).
export interface PlanoArquivado extends Plano {
  id: string
  arquivadoEm: string // ISO date
}

// nome do exercício -> URLs das fotos (posição inicial/final) ou null se não há foto.
export type ImagensExercicios = Record<string, string[] | null>

// De onde veio o treino: feito no app, no Apple Watch, lançado à mão, enviado
// pela API ou importado do app Saúde. Só 'app' e 'watch' contam nos desafios.
export type OrigemSessao = 'app' | 'manual' | 'api' | 'watch' | 'saude'

// O que um token pode fazer. 'api' é o token pessoal; 'watch' e 'saude' são
// criados pelo pareamento dos apps da Apple e definem a origem dos treinos.
export type EscopoToken = 'api' | 'watch' | 'saude'

export interface Sessao {
  id: string
  fichaId: string // letra da ficha ('' quando lançado com nome livre)
  fichaNome: string
  data: string // ISO date
  duracaoSeg: number
  origem?: OrigemSessao
  // Métricas opcionais (Apple Watch / app Saúde)
  calorias?: number | null // kcal
  fcMedia?: number | null // bpm
  fcMax?: number | null // bpm
}

// Token pessoal de API (o valor completo só aparece uma vez, ao criar).
export interface TokenApi {
  id: string
  nome: string
  prefixo: string
  escopo: EscopoToken
  criadoEm: string
  ultimoUso: string | null
}

// ---- Metas e recompensas ----
export type Periodo = 'semana' | 'mes' | 'semestre' | 'ano'
// treinos = dias com treino; pontos = estrelas (ouro 3, prata 2, bronze 1)
export type UnidadeMeta = 'treinos' | 'pontos'

export interface MetaPeriodo {
  periodo: Periodo
  alvo: number
  unidade: UnidadeMeta
  premio: string
}

// ---- Desafios (competição em grupo) ----
export interface DesafioResumo {
  id: string
  nome: string
  codigo: string
  inicio: string // YYYY-MM-DD
  fim: string // YYYY-MM-DD (inclusive)
  membros: number
  souCriador: boolean
}

export interface DesafioDetalhe extends DesafioResumo {
  ranking: { nome: string; dias: number; segundos: number; souEu: boolean }[]
  feed: {
    id: string
    nome: string
    fichaNome: string
    data: string // ISO
    duracaoSeg: number
    souEu: boolean
  }[]
}

export interface AuthUser {
  id: string
  email: string
  admin: boolean
}

// ---- Administração ----
// Onde o app usa a Claude (cada chamada é registrada com o custo).
export type OperacaoIA = 'gerar-plano' | 'revisao-medica' | 'converter-ficha' | 'fotos'

export interface AdminUsuario {
  id: string
  email: string
  nome: string | null // null = ainda não preencheu o perfil
  admin: boolean
  criadoEm: string | null
  treinos: number
  ultimoTreino: string | null
  chamadasIA: number
  custoMesUsd: number
  custoTotalUsd: number
}

export interface AdminDetalhe {
  id: string
  email: string
  admin: boolean
  perfil: User | null
  porOperacao: {
    operacao: OperacaoIA
    chamadas: number
    tokensEntrada: number
    tokensSaida: number
    custoUsd: number
  }[]
  porMes: { mes: string; chamadas: number; custoUsd: number }[] // mes: AAAA-MM
}
