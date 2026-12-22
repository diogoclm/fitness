import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { getDesafio, getDesafios, getMetas } from '../lib/api'
import {
  DIAS_NIVEL,
  NOME_NIVEL,
  addDias,
  chaveDia,
  contarDias,
  diasTreinados,
  intervalo,
  nivelSemana,
  placar,
  semanasDoIntervalo,
  situacaoDesafio,
  type Nivel,
} from '../lib/datas'
import type { DesafioDetalhe, MetaPeriodo, Periodo } from '../types'

// Blocos da tela inicial na versão desktop (lg+): resumo de períodos com
// metas, a semana atual e o desafio em andamento.

function useDias() {
  const { sessions } = useAuth()
  return useMemo(() => diasTreinados(sessions), [sessions])
}

const ROTULO: Partial<Record<Periodo, string>> = { semana: 'Esta semana', mes: 'Este mês', ano: 'Este ano' }

export function ResumoPeriodos() {
  const dias = useDias()
  const [metas, setMetas] = useState<MetaPeriodo[]>([])
  useEffect(() => {
    getMetas().then(setMetas).catch(() => setMetas([]))
  }, [])

  const hoje = new Date()
  const sem = intervalo('semana', hoje)
  const diasSemana = contarDias(dias, sem.ini, sem.fim)
  const proximo = (['bronze', 'prata', 'ouro'] as Nivel[]).find(
    (n) => DIAS_NIVEL[n] > diasSemana,
  )
  const nivel = nivelSemana(diasSemana)
  const ano = intervalo('ano', hoje)
  const p = placar(semanasDoIntervalo(dias, ano.ini, ano.fim, hoje))

  function cartao(per: Periodo) {
    const { ini, fim } = intervalo(per, hoje)
    const n = contarDias(dias, ini, fim)
    const m = metas.find((x) => x.periodo === per && x.unidade === 'treinos')
    let rodape = m ? `Meta ${Math.min(100, Math.round((n / m.alvo) * 100))}%` : 'Sem meta definida'
    if (per === 'semana') {
      rodape = proximo
        ? `Falta${DIAS_NIVEL[proximo] - diasSemana > 1 ? 'm' : ''} ${DIAS_NIVEL[proximo] - diasSemana} para a ${NOME_NIVEL[proximo]}`
        : `${NOME_NIVEL[nivel!]} garantida!`
    }
    return (
      <div key={per} className="rounded-2xl bg-card px-5 py-4">
        <p className="text-sm text-muted">{ROTULO[per]}</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">
          {n}
          {m && <span className="text-base font-medium text-muted"> / {m.alvo}</span>}
        </p>
        <p className={`mt-1 text-sm ${per === 'semana' ? 'text-amber-300' : 'text-muted'}`}>
          {rodape}
        </p>
      </div>
    )
  }

  return (
    <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {(['semana', 'mes', 'ano'] as Periodo[]).map(cartao)}
      <div className="rounded-2xl bg-card px-5 py-4">
        <p className="text-sm text-muted">Estrelas no ano</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">{p.ouro + p.prata + p.bronze}</p>
        <p className="mt-1 text-sm text-muted">
          {p.ouro} ouro · {p.prata} prata · {p.bronze} bronze
        </p>
      </div>
    </section>
  )
}

const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export function SemanaAtual() {
  const dias = useDias()
  const hoje = new Date()
  const chaveHoje = chaveDia(hoje)
  const ini = intervalo('semana', hoje).ini
  return (
    <section className="rounded-2xl bg-card p-5">
      <h2 className="mb-4 text-lg font-bold">Semana</h2>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {LETRAS.map((l, i) => {
          const d = addDias(ini, i)
          const k = chaveDia(d)
          const feito = dias.has(k)
          const ehHoje = k === chaveHoje
          return (
            <div key={k} className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] text-muted">{l}</span>
              <span
                className={`flex size-8 items-center justify-center rounded-full text-xs font-semibold ${
                  feito
                    ? 'bg-accent text-bg'
                    : ehHoje
                      ? 'border border-dashed border-accent text-white'
                      : 'border border-white/10 text-white/80'
                }`}
                title={feito ? 'Treinou' : undefined}
              >
                {d.getDate()}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// Primeiro desafio em andamento (ou o mais próximo de começar).
export function DesafioAtivo() {
  const [d, setD] = useState<DesafioDetalhe | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    getDesafios()
      .then((lista) => {
        const hoje = chaveDia(new Date())
        const alvo =
          lista.find((x) => x.inicio <= hoje && x.fim >= hoje) ??
          lista.find((x) => x.inicio > hoje)
        return alvo ? getDesafio(alvo.id) : null
      })
      .then((det) => vivo && setD(det))
      .catch(() => vivo && setD(null))
    return () => {
      vivo = false
    }
  }, [])

  if (d === undefined) return null
  if (d === null)
    return (
      <section className="rounded-2xl bg-card p-5 text-sm text-muted">
        <h2 className="mb-1 text-lg font-bold text-white">Desafios</h2>
        Nenhum desafio em andamento.{' '}
        <Link to="/desafios" className="font-medium text-accent">
          Criar ou entrar
        </Link>
      </section>
    )

  const sit = situacaoDesafio(d)
  return (
    <section className="rounded-2xl bg-card p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <Link to={`/desafios/${d.id}`} className="truncate text-lg font-bold hover:text-accent">
          {d.nome}
        </Link>
        <span className={`shrink-0 text-xs ${sit.cor}`}>{sit.txt}</span>
      </div>
      <ol className="space-y-2.5">
        {d.ranking.slice(0, 5).map((r, i) => (
          <li key={i} className="flex items-center gap-3 text-sm">
            <span className="w-4 font-semibold text-muted">{i + 1}</span>
            <span className="flex size-8 items-center justify-center rounded-full bg-cardalt text-xs font-semibold uppercase">
              {r.nome.slice(0, 2)}
            </span>
            <span className={`min-w-0 flex-1 truncate ${r.souEu ? 'font-bold text-accent' : ''}`}>
              {r.souEu ? 'Você' : r.nome}
            </span>
            <span className="font-semibold tabular-nums">
              {r.dias} {r.dias === 1 ? 'dia' : 'dias'}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
