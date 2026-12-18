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
  id: 'A' | 'B' | 'C'
  nome: string
  foco: string
  exercicios: Exercicio[]
}

export interface Plano {
  fichas: Ficha[]
  geradoEm: string // ISO date
  semanas: number // duração sugerida do plano (rotação ABC) → define a validade
}

// Plano arquivado (histórico de planos anteriores).
export interface PlanoArquivado extends Plano {
  id: string
  arquivadoEm: string // ISO date
}

// nome do exercício -> URLs das fotos (posição inicial/final) ou null se não há foto.
export type ImagensExercicios = Record<string, string[] | null>

export interface Sessao {
  id: string
  fichaId: 'A' | 'B' | 'C'
  fichaNome: string
  data: string // ISO date
  duracaoSeg: number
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
}
