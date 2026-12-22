import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Estrela from './Estrela'
import { getDesafio, getDesafios, getMetas } from '../lib/api'
import {
  DIAS_NIVEL,
  NOME_NIVEL,
  PONTOS,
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

// Metas são usadas por mais de um bloco: uma requisição só por vez.
let metasEmVoo: Promise<MetaPeriodo[]> | null = null
function carregarMetas(): Promise<MetaPeriodo[]> {
  metasEmVoo ??= getMetas()
    .catch(() => [] as MetaPeriodo[])
    .finally(() => {
      metasEmVoo = null
    })
  return metasEmVoo
}

function useMetas() {
  const [metas, setMetas] = useState<MetaPeriodo[]>([])
  useEffect(() => {
    let vivo = true
    void carregarMetas().then((m) => vivo && setMetas(m))
    return () => {
      vivo = false
    }
  }, [])
  return metas
}

const ROTULO: Partial<Record<Periodo, string>> = { semana: 'Esta semana', mes: 'Este mês', ano: 'Este ano' }

export function ResumoPeriodos() {
  const dias = useDias()
  const metas = useMetas()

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

const NIVEIS: Nivel[] = ['ouro', 'prata', 'bronze']

// Resumo de estrelas: progresso da semana rumo à próxima estrela, estrelas do
// semestre e do ano e, se houver, a meta de pontos (estrelas) com prêmio.
export function ResumoProgresso() {
  const dias = useDias()
  const metas = useMetas()
  const hoje = new Date()

  const sem = intervalo('semana', hoje)
  const n = contarDias(dias, sem.ini, sem.fim)
  const nivel = nivelSemana(n)
  const proximo = (['bronze', 'prata', 'ouro'] as Nivel[]).find((x) => DIAS_NIVEL[x] > n)

  const semestre = intervalo('semestre', hoje)
  const ano = intervalo('ano', hoje)
  const pSem = placar(semanasDoIntervalo(dias, semestre.ini, semestre.fim, hoje))
  const pAno = placar(semanasDoIntervalo(dias, ano.ini, ano.fim, hoje))

  // Meta em pontos: a do semestre tem prioridade (prazo mais curto).
  const metaPontos =
    metas.find((m) => m.periodo === 'semestre' && m.unidade === 'pontos') ??
    metas.find((m) => m.periodo === 'ano' && m.unidade === 'pontos')
  const pontosMeta = metaPontos?.periodo === 'semestre' ? pSem.pontos : pAno.pontos

  return (
    <section className="rounded-2xl bg-card p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">Progresso</h2>
        <Link to="/progresso" className="text-xs font-medium text-accent hover:underline">
          Ver tudo
        </Link>
      </div>

      {/* Semana: rumo à próxima estrela (5 dias = ouro) */}
      <div className="flex items-center gap-3">
        <Estrela nivel={nivel} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {n} {n === 1 ? 'dia' : 'dias'} nesta semana
          </p>
          <p className="text-xs text-muted">
            {proximo
              ? `Falta${DIAS_NIVEL[proximo] - n > 1 ? 'm' : ''} ${DIAS_NIVEL[proximo] - n} para a ${NOME_NIVEL[proximo]}`
              : `${NOME_NIVEL[nivel!]} garantida!`}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full ${i <= n ? 'bg-accent' : 'bg-cardalt'}`}
          />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-5 text-center text-[10px] text-muted" aria-hidden="true">
        <span />
        <span />
        <span>bronze</span>
        <span>prata</span>
        <span>ouro</span>
      </div>

      {/* Estrelas do semestre e do ano */}
      <div className="mt-5 space-y-2 text-sm">
        {[
          { rot: `${semestre.ini.getMonth() < 6 ? '1º' : '2º'} semestre`, p: pSem },
          { rot: String(hoje.getFullYear()), p: pAno },
        ].map(({ rot, p }) => (
          <div key={rot} className="flex items-center gap-3">
            <span className="w-24 text-muted">{rot}</span>
            <span className="flex flex-1 items-center gap-2.5">
              {NIVEIS.map((nv) => (
                <span key={nv} className="flex items-center gap-1 tabular-nums" title={NOME_NIVEL[nv]}>
                  <Estrela nivel={nv} size={16} />
                  {p[nv]}
                </span>
              ))}
            </span>
            <span className="text-xs text-muted tabular-nums">{p.pontos} pts</span>
          </div>
        ))}
      </div>

      {/* Meta em pontos com prêmio */}
      {metaPontos && (
        <div className="mt-5 rounded-xl bg-cardalt p-3">
          <div className="flex items-baseline justify-between text-sm">
            <span>Meta do {metaPontos.periodo === 'semestre' ? 'semestre' : 'ano'}</span>
            <span className="font-bold tabular-nums">
              {pontosMeta} / {metaPontos.alvo} pts
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg">
            <div
              className={`h-full rounded-full ${pontosMeta >= metaPontos.alvo ? 'bg-emerald-400' : 'bg-accent'}`}
              style={{ width: `${Math.min(100, (pontosMeta / metaPontos.alvo) * 100)}%` }}
            />
          </div>
          {metaPontos.premio && (
            <p className="mt-2 text-xs text-muted">🎁 {metaPontos.premio}</p>
          )}
        </div>
      )}
      <p className="mt-4 text-[11px] text-muted">
        Ouro {PONTOS.ouro} pts · Prata {PONTOS.prata} · Bronze {PONTOS.bronze}
      </p>
    </section>
  )
}
