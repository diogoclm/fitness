import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import Estrela from '../components/Estrela'
import { getMetas, saveMetas } from '../lib/api'
import {
  DIAS_NIVEL,
  NOME_NIVEL,
  PONTOS,
  contarDias,
  diasTreinados,
  intervalo,
  intervaloAnterior,
  nivelSemana,
  placar,
  rotuloPeriodo,
  semanasDoIntervalo,
  type Nivel,
} from '../lib/datas'
import type { MetaPeriodo, Periodo, UnidadeMeta } from '../types'

const ROTULO: Record<Periodo, string> = {
  semana: 'Semana',
  mes: 'Mês',
  semestre: 'Semestre',
  ano: 'Ano',
}
const NIVEIS: Nivel[] = ['ouro', 'prata', 'bronze']

function unidadeTxt(u: UnidadeMeta, n: number) {
  if (u === 'pontos') return n === 1 ? 'ponto' : 'pontos'
  return n === 1 ? 'treino' : 'treinos'
}

function Barra({ valor, alvo }: { valor: number; alvo: number }) {
  const pct = Math.min(100, (valor / alvo) * 100)
  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cardalt">
      <div
        className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-400' : 'bg-accent'}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export default function Progresso() {
  const { sessions } = useAuth()
  const [metas, setMetas] = useState<MetaPeriodo[] | null>(null)
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState(false)

  useEffect(() => {
    getMetas()
      .then(setMetas)
      .catch((e) => {
        setMetas([])
        setErro(e instanceof Error ? e.message : 'Erro ao carregar metas.')
      })
  }, [])

  const dias = useMemo(() => diasTreinados(sessions), [sessions])
  const hoje = new Date()

  // Valor atingido de uma meta num intervalo.
  function valor(u: UnidadeMeta, ini: Date, fim: Date) {
    return u === 'pontos'
      ? placar(semanasDoIntervalo(dias, ini, fim, hoje)).pontos
      : contarDias(dias, ini, fim)
  }
  const meta = (p: Periodo) => metas?.find((m) => m.periodo === p)

  // Semana atual
  const sem = intervalo('semana', hoje)
  const diasSemana = contarDias(dias, sem.ini, sem.fim)
  const nivelAtual = nivelSemana(diasSemana)
  const proximo = [...NIVEIS]
    .reverse()
    .find((n) => DIAS_NIVEL[n] > diasSemana) as Nivel | undefined

  // Estrelas do ano e do semestre
  const ano = intervalo('ano', hoje)
  const semestre = intervalo('semestre', hoje)
  const semanasAno = semanasDoIntervalo(dias, ano.ini, ano.fim, hoje)
  const semanasSemestre = semanasDoIntervalo(dias, semestre.ini, semestre.fim, hoje)
  const placarAno = placar(semanasAno)
  const placarSemestre = placar(semanasSemestre)

  const cartoes: Periodo[] = ['semana', 'mes', 'ano']

  return (
    <div className="px-5 py-8">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Progresso</h1>
        <button
          onClick={() => setEditando(true)}
          disabled={!metas}
          className="rounded-lg px-3 py-2 text-sm font-medium text-accent ring-1 ring-accent/30 disabled:opacity-50 active:scale-95"
        >
          🎯 Metas
        </button>
      </header>

      {erro && <p className="mb-4 text-sm text-red-400">{erro}</p>}

      {/* Semana atual: rumo à próxima estrela */}
      <section className="mb-4 flex items-center gap-4 rounded-2xl bg-card p-5">
        <Estrela nivel={nivelAtual} size={56} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">Esta semana</p>
          <p className="text-2xl font-extrabold">
            {diasSemana} {diasSemana === 1 ? 'dia' : 'dias'}
          </p>
          <p className="text-sm text-muted">
            {nivelAtual ? `${NOME_NIVEL[nivelAtual]} garantida!` : 'Nenhuma estrela ainda.'}{' '}
            {proximo &&
              `Falta${DIAS_NIVEL[proximo] - diasSemana > 1 ? 'm' : ''} ${DIAS_NIVEL[proximo] - diasSemana} para a ${NOME_NIVEL[proximo]}.`}
          </p>
        </div>
      </section>

      {/* Contadores com meta */}
      <div className="mb-4 grid grid-cols-3 gap-3">
        {cartoes.map((p) => {
          const { ini, fim } = intervalo(p, hoje)
          const m = meta(p)
          const n = contarDias(dias, ini, fim)
          return (
            <div key={p} className="rounded-2xl bg-card p-3">
              <p className="text-xs text-muted">{ROTULO[p]}</p>
              <p className="text-2xl font-extrabold tabular-nums">
                {n}
                {m && m.unidade === 'treinos' && (
                  <span className="text-sm font-medium text-muted">/{m.alvo}</span>
                )}
              </p>
              {m && m.unidade === 'treinos' ? (
                <Barra valor={n} alvo={m.alvo} />
              ) : (
                <p className="mt-1 text-[11px] text-muted">treinos</p>
              )}
            </div>
          )
        })}
      </div>

      {/* Quadro de estrelas */}
      <section className="mb-4 rounded-2xl bg-card p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-bold">Estrelas de {hoje.getFullYear()}</h2>
          <span className="text-sm text-muted">{placarAno.pontos} pontos</span>
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {NIVEIS.map((n) => (
            <div key={n} className="flex items-center gap-2 rounded-xl bg-cardalt p-3">
              <Estrela nivel={n} size={26} />
              <div>
                <p className="text-lg font-extrabold leading-none tabular-nums">
                  {placarAno[n]}
                </p>
                <p className="text-[11px] text-muted">{DIAS_NIVEL[n]}+ dias</p>
              </div>
            </div>
          ))}
        </div>

        <p className="mb-2 text-xs text-muted">
          {rotuloPeriodo('semestre', semestre.ini)} · {placarSemestre.pontos} pontos
        </p>
        {semanasSemestre.length === 0 ? (
          <p className="text-sm text-muted">O semestre está começando.</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {semanasSemestre.map((s) => (
              <div
                key={s.ini.getTime()}
                title={`${rotuloPeriodo('semana', s.ini)}: ${s.dias} dias`}
                className={s.emAndamento ? 'rounded-md ring-1 ring-accent/50' : ''}
              >
                <Estrela nivel={s.nivel} size={22} />
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-muted">
          Ouro = {PONTOS.ouro} pts · Prata = {PONTOS.prata} pts · Bronze = {PONTOS.bronze} pt
        </p>
      </section>

      {/* Metas com prêmio (semestre e ano) */}
      {(['semestre', 'ano'] as Periodo[]).map((p) => {
        const m = meta(p)
        if (!m) return null
        const atual = intervalo(p, hoje)
        const ant = intervaloAnterior(p, hoje)
        const v = valor(m.unidade, atual.ini, atual.fim)
        const vAnt = valor(m.unidade, ant.ini, ant.fim)
        const ok = v >= m.alvo
        return (
          <section key={p} className="mb-4 rounded-2xl bg-card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold">
                Meta {p === 'ano' ? 'de' : 'do'} {rotuloPeriodo(p, atual.ini)}
              </h2>
              <span className="shrink-0 text-sm tabular-nums text-muted">
                {v}/{m.alvo} {unidadeTxt(m.unidade, m.alvo)}
              </span>
            </div>
            <Barra valor={v} alvo={m.alvo} />
            {m.premio && (
              <p className={`mt-3 text-sm ${ok ? 'text-emerald-400' : ''}`}>
                {ok ? '🏆 Prêmio liberado: ' : '🎁 Prêmio: '}
                <span className="font-medium">{m.premio}</span>
              </p>
            )}
            {!ok && (
              <p className="mt-1 text-xs text-muted">
                Faltam {m.alvo - v} {unidadeTxt(m.unidade, m.alvo - v)}.
              </p>
            )}
            {vAnt > 0 && (
              <p className="mt-3 border-t border-white/5 pt-3 text-xs text-muted">
                {rotuloPeriodo(p, ant.ini)}: {vAnt} {unidadeTxt(m.unidade, vAnt)} —{' '}
                {vAnt >= m.alvo ? 'meta batida ✅' : 'meta não atingida'}
              </p>
            )}
          </section>
        )
      })}

      {metas && !metas.length && (
        <button
          onClick={() => setEditando(true)}
          className="w-full rounded-2xl border border-dashed border-white/15 p-5 text-center text-sm text-muted"
        >
          Defina metas semanais, mensais e anuais — e um prêmio para o semestre e o
          ano. 🎯
        </button>
      )}

      {editando && metas && (
        <EditorMetas
          metas={metas}
          onFechar={() => setEditando(false)}
          onSalvar={async (novas) => {
            setMetas(await saveMetas(novas))
            setEditando(false)
          }}
        />
      )}
    </div>
  )
}

// ---- Editor de metas (folha inferior) ----
interface Linha {
  alvo: string
  unidade: UnidadeMeta
  premio: string
}

const DICA: Record<Periodo, string> = {
  semana: 'dias de treino por semana',
  mes: 'dias de treino por mês',
  semestre: 'no semestre',
  ano: 'no ano',
}

function EditorMetas({
  metas,
  onFechar,
  onSalvar,
}: {
  metas: MetaPeriodo[]
  onFechar: () => void
  onSalvar: (m: MetaPeriodo[]) => Promise<void>
}) {
  const [linhas, setLinhas] = useState<Record<Periodo, Linha>>(() => {
    const r = {} as Record<Periodo, Linha>
    for (const p of ['semana', 'mes', 'semestre', 'ano'] as Periodo[]) {
      const m = metas.find((x) => x.periodo === p)
      r[p] = {
        alvo: m ? String(m.alvo) : '',
        unidade: m?.unidade ?? 'treinos',
        premio: m?.premio ?? '',
      }
    }
    return r
  })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const set = (p: Periodo, patch: Partial<Linha>) =>
    setLinhas((l) => ({ ...l, [p]: { ...l[p], ...patch } }))

  async function salvar() {
    const lista: MetaPeriodo[] = []
    for (const [p, l] of Object.entries(linhas) as [Periodo, Linha][]) {
      if (!l.alvo.trim()) continue // vazio = sem meta
      const alvo = Number(l.alvo)
      if (!Number.isInteger(alvo) || alvo < 1) {
        setErro(`Meta de ${ROTULO[p].toLowerCase()} inválida.`)
        return
      }
      lista.push({ periodo: p, alvo, unidade: l.unidade, premio: l.premio.trim() })
    }
    setSalvando(true)
    setErro('')
    try {
      await onSalvar(lista)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar.')
      setSalvando(false)
    }
  }

  const campo =
    'min-h-11 w-full rounded-xl bg-cardalt px-3 text-base outline-none ring-1 ring-white/10 focus:ring-accent'

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70 lg:items-center lg:p-6" onClick={onFechar}>
      <div
        className="mx-auto max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-card p-5 pb-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Metas e prêmios</h2>
          <button onClick={onFechar} className="text-sm text-muted">
            Fechar
          </button>
        </div>
        <p className="mb-4 text-xs text-muted">
          Deixe o número em branco para não ter meta naquele período.
        </p>

        <div className="space-y-5">
          {(['semana', 'mes', 'semestre', 'ano'] as Periodo[]).map((p) => {
            const l = linhas[p]
            const longo = p === 'semestre' || p === 'ano'
            return (
              <div key={p}>
                <p className="mb-2 text-sm font-bold">{ROTULO[p]}</p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    placeholder="—"
                    value={l.alvo}
                    onChange={(e) => set(p, { alvo: e.target.value })}
                    className={`${campo} w-24 shrink-0 text-center`}
                  />
                  {longo ? (
                    <select
                      value={l.unidade}
                      onChange={(e) =>
                        set(p, { unidade: e.target.value as UnidadeMeta })
                      }
                      className={campo}
                    >
                      <option value="treinos">dias de treino {DICA[p]}</option>
                      <option value="pontos">pontos de estrela {DICA[p]}</option>
                    </select>
                  ) : (
                    <span className="flex items-center text-sm text-muted">
                      {DICA[p]}
                    </span>
                  )}
                </div>
                {longo && (
                  <input
                    type="text"
                    maxLength={200}
                    placeholder="Prêmio ao bater a meta (ex.: tênis novo)"
                    value={l.premio}
                    onChange={(e) => set(p, { premio: e.target.value })}
                    className={`${campo} mt-2`}
                  />
                )}
              </div>
            )
          })}
        </div>

        {erro && <p className="mt-4 text-sm text-red-400">{erro}</p>}

        <button
          onClick={() => void salvar()}
          disabled={salvando}
          className="mt-6 min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-60 active:scale-[0.99]"
        >
          {salvando ? 'Salvando…' : 'Salvar metas'}
        </button>
      </div>
    </div>
  )
}
