// Cálculos de calendário, contagem de treinos e estrelas — tudo no fuso local.
// "Treino" aqui = dia com pelo menos uma sessão (dois treinos no mesmo dia contam 1).
// Semana = segunda a domingo.
import type { Periodo, Sessao } from '../types'

export type Nivel = 'ouro' | 'prata' | 'bronze'

export const PONTOS: Record<Nivel, number> = { ouro: 3, prata: 2, bronze: 1 }
export const NOME_NIVEL: Record<Nivel, string> = {
  ouro: 'Estrela Dourada',
  prata: 'Estrela de Prata',
  bronze: 'Estrela de Bronze',
}
// Dias na semana necessários para cada estrela.
export const DIAS_NIVEL: Record<Nivel, number> = { ouro: 5, prata: 4, bronze: 3 }

export function nivelSemana(dias: number): Nivel | null {
  if (dias >= DIAS_NIVEL.ouro) return 'ouro'
  if (dias >= DIAS_NIVEL.prata) return 'prata'
  if (dias >= DIAS_NIVEL.bronze) return 'bronze'
  return null
}

// ---- Datas ----
const p2 = (n: number) => String(n).padStart(2, '0')

export function chaveDia(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

export function deChave(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDias(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

export function inicioSemana(d: Date): Date {
  const dow = (d.getDay() + 6) % 7 // segunda = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow)
}

// Intervalo [ini, fim) do período que contém `ref`.
export function intervalo(p: Periodo, ref = new Date()): { ini: Date; fim: Date } {
  const y = ref.getFullYear()
  const m = ref.getMonth()
  switch (p) {
    case 'semana': {
      const ini = inicioSemana(ref)
      return { ini, fim: addDias(ini, 7) }
    }
    case 'mes':
      return { ini: new Date(y, m, 1), fim: new Date(y, m + 1, 1) }
    case 'semestre':
      return m < 6
        ? { ini: new Date(y, 0, 1), fim: new Date(y, 6, 1) }
        : { ini: new Date(y, 6, 1), fim: new Date(y + 1, 0, 1) }
    case 'ano':
      return { ini: new Date(y, 0, 1), fim: new Date(y + 1, 0, 1) }
  }
}

// Mesmo tipo de período, imediatamente anterior.
export function intervaloAnterior(p: Periodo, ref = new Date()) {
  return intervalo(p, addDias(intervalo(p, ref).ini, -1))
}

export function rotuloPeriodo(p: Periodo, ini: Date): string {
  switch (p) {
    case 'semana':
      return `semana de ${ini.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
    case 'mes':
      return ini.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    case 'semestre':
      return `${ini.getMonth() < 6 ? '1º' : '2º'} semestre de ${ini.getFullYear()}`
    case 'ano':
      return String(ini.getFullYear())
  }
}

// ---- Contagens ----
export function diasTreinados(sessoes: Sessao[]): Set<string> {
  return new Set(sessoes.map((s) => chaveDia(new Date(s.data))))
}

export function contarDias(dias: Set<string>, ini: Date, fim: Date): number {
  let n = 0
  for (const k of dias) {
    const d = deChave(k)
    if (d >= ini && d < fim) n++
  }
  return n
}

export interface Semana {
  ini: Date
  dias: number
  nivel: Nivel | null
  emAndamento: boolean
}

// Semanas cuja segunda-feira cai em [ini, fim), até a semana atual.
export function semanasDoIntervalo(
  dias: Set<string>,
  ini: Date,
  fim: Date,
  hoje = new Date(),
): Semana[] {
  const atual = inicioSemana(hoje)
  let w = inicioSemana(ini)
  if (w < ini) w = addDias(w, 7)
  const out: Semana[] = []
  while (w < fim && w <= atual) {
    const n = contarDias(dias, w, addDias(w, 7))
    out.push({
      ini: w,
      dias: n,
      nivel: nivelSemana(n),
      emAndamento: w.getTime() === atual.getTime(),
    })
    w = addDias(w, 7)
  }
  return out
}

export interface Placar {
  ouro: number
  prata: number
  bronze: number
  pontos: number
}

export function placar(semanas: Semana[]): Placar {
  const r: Placar = { ouro: 0, prata: 0, bronze: 0, pontos: 0 }
  for (const s of semanas) {
    if (!s.nivel) continue
    r[s.nivel]++
    r.pontos += PONTOS[s.nivel]
  }
  return r
}

// Situação de um desafio (datas "YYYY-MM-DD", fim inclusive) em relação a hoje.
export function situacaoDesafio(d: { inicio: string; fim: string }): {
  txt: string
  cor: string
} {
  const hoje = deChave(chaveDia(new Date()))
  const ini = deChave(d.inicio)
  const fim = deChave(d.fim)
  const dia = 86_400_000
  if (hoje < ini) {
    const n = Math.round((ini.getTime() - hoje.getTime()) / dia)
    return { txt: `começa em ${n} ${n === 1 ? 'dia' : 'dias'}`, cor: 'text-sky-300' }
  }
  if (hoje > fim) return { txt: 'encerrado', cor: 'text-muted' }
  const n = Math.round((fim.getTime() - hoje.getTime()) / dia)
  return {
    txt: n === 0 ? 'último dia!' : `faltam ${n} ${n === 1 ? 'dia' : 'dias'}`,
    cor: 'text-emerald-400',
  }
}

// Data "YYYY-MM-DD" (sem fuso) → texto curto pt-BR.
export function fmtDiaCurto(k: string): string {
  return deChave(k).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}
