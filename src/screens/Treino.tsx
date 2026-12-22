import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import RestTimer from '../components/RestTimer'
import ImagemExercicio from '../components/ImagemExercicio'
import type { Sessao } from '../types'
import { useAuth } from '../auth/AuthProvider'
import { useImagensExercicios } from '../hooks/useImagensExercicios'
import { useDesktop } from '../hooks/useDesktop'

export default function Treino() {
  const navigate = useNavigate()
  const { fichaId } = useParams<{ fichaId: string }>()
  const { plan, adicionarSessao } = useAuth()
  const ficha = plan?.fichas.find((f) => f.id === fichaId)
  const imagens = useImagensExercicios(ficha ? [ficha] : null)

  const [idx, setIdx] = useState(0)
  const [mostrarTimer, setMostrarTimer] = useState(false)
  const [finalizando, setFinalizando] = useState(false)
  const inicioRef = useRef(Date.now())
  const desktop = useDesktop()

  // Cronômetro de duração da sessão (apenas para exibição).
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - inicioRef.current) / 1000)),
      1000,
    )
    return () => clearInterval(id)
  }, [])

  // Atalhos de teclado (desktop): ← → trocam de exercício; Espaço abre ou
  // fecha o descanso. Ignorados enquanto se digita num campo.
  const total0 = ficha?.exercicios.length ?? 0
  useEffect(() => {
    if (!desktop) return
    function onKey(e: KeyboardEvent) {
      const alvo = e.target as HTMLElement | null
      if (alvo && /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') setIdx((i) => Math.min(total0 - 1, i + 1))
      else if (e.key === ' ') setMostrarTimer((m) => !m)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [desktop, total0])

  if (!ficha) return <Navigate to="/plano" replace />

  const total = ficha.exercicios.length
  const ex = ficha.exercicios[idx]

  async function finalizar() {
    if (finalizando) return
    setFinalizando(true)
    const sessao: Sessao = {
      id: crypto.randomUUID(),
      fichaId: ficha!.id,
      fichaNome: ficha!.nome,
      data: new Date().toISOString(),
      duracaoSeg: Math.floor((Date.now() - inicioRef.current) / 1000),
    }
    try {
      await adicionarSessao(sessao)
    } catch {
      // mesmo se falhar o save, libera o usuário; histórico mostra o que persistiu
    }
    navigate('/historico')
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')

  if (desktop) {
    return (
      <div className="flex min-h-screen flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 py-5">
          <div className="flex items-center gap-5">
            <button onClick={() => navigate('/plano')} className="text-sm text-muted hover:text-white">
              ← Sair do treino
            </button>
            <span className="h-6 w-px bg-white/15" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold">
              Ficha {ficha.id} · {ficha.nome}
            </h1>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-right">
              <p className="text-xs text-muted">Tempo de treino</p>
              <p className="text-2xl font-extrabold tabular-nums">
                {mm}:{ss}
              </p>
            </div>
            <button
              onClick={finalizar}
              disabled={finalizando}
              className="min-h-11 rounded-xl bg-accent px-6 font-bold text-bg hover:brightness-105 disabled:opacity-60"
            >
              {finalizando ? 'Salvando…' : 'Finalizar treino'}
            </button>
          </div>
        </header>

        <div className="grid flex-1 grid-cols-[260px_minmax(0,1fr)_280px] items-start gap-6 py-6">
          <nav aria-label="Exercícios da ficha" className="flex flex-col gap-1 rounded-2xl bg-card p-3">
            <p className="px-2 pb-2 pt-1 text-xs uppercase tracking-wider text-muted">
              Exercícios · {idx + 1} de {total}
            </p>
            {ficha.exercicios.map((e, i) => (
              <button
                key={i}
                onClick={() => setIdx(i)}
                aria-current={i === idx ? 'step' : undefined}
                className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm transition-colors ${
                  i === idx ? 'bg-cardalt font-bold' : 'hover:bg-cardalt/60'
                }`}
              >
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    i < idx ? 'bg-accent text-bg' : i === idx ? 'bg-white text-bg' : 'bg-cardalt text-white/80'
                  }`}
                >
                  {i < idx ? '✓' : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{e.nome}</span>
                  <span className="block text-xs font-normal text-muted">
                    {e.series} × {e.repeticoes}
                  </span>
                </span>
              </button>
            ))}
          </nav>

          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-start gap-8">
              <ImagemExercicio
                urls={imagens[ex.nome.trim()]}
                nome={ex.nome}
                animar
                className="aspect-[4/3] w-full max-w-md"
              />
              <div className="min-w-[240px] flex-1">
                <p className="text-sm font-semibold text-accent">
                  Exercício {idx + 1} de {total}
                </p>
                <h2 className="mt-2 text-4xl font-extrabold leading-tight">{ex.nome}</h2>
                <p className="mt-6 text-6xl font-black tabular-nums text-accent">
                  {ex.series} <span className="text-3xl text-white">×</span> {ex.repeticoes}
                </p>
                <p className="mt-2 text-sm uppercase tracking-widest text-muted">
                  séries × repetições
                </p>
                {ex.dica && (
                  <p className="mt-6 max-w-prose rounded-xl bg-card p-4 text-sm text-muted">
                    💡 {ex.dica}
                  </p>
                )}
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-card">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${((idx + 1) / total) * 100}%` }}
              />
            </div>
            <div className="flex justify-between gap-3">
              <button
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
                disabled={idx === 0}
                className="min-h-11 rounded-xl px-4 text-sm font-medium ring-1 ring-white/15 hover:bg-card disabled:opacity-40"
              >
                ← {idx > 0 ? ficha.exercicios[idx - 1].nome : 'Anterior'}
              </button>
              <button
                onClick={() => setIdx((i) => Math.min(total - 1, i + 1))}
                disabled={idx === total - 1}
                className="min-h-11 rounded-xl px-4 text-sm font-medium ring-1 ring-white/15 hover:bg-card disabled:opacity-40"
              >
                {idx < total - 1 ? ficha.exercicios[idx + 1].nome : 'Próximo'} →
              </button>
            </div>
          </section>

          <aside className="flex flex-col gap-4">
            {mostrarTimer ? (
              <RestTimer modo="painel" onClose={() => setMostrarTimer(false)} />
            ) : (
              <section className="flex flex-col items-center gap-3 rounded-2xl bg-card p-5 text-center">
                <p className="text-xs uppercase tracking-widest text-muted">Descanso</p>
                <p className="text-sm text-muted">Terminou a série? Comece o intervalo.</p>
                <button
                  onClick={() => setMostrarTimer(true)}
                  className="min-h-11 w-full rounded-xl bg-cardalt font-bold ring-1 ring-white/10 hover:brightness-125"
                >
                  Iniciar descanso
                </button>
              </section>
            )}
            <section className="rounded-2xl bg-card p-5">
              <p className="mb-3 text-xs uppercase tracking-widest text-muted">Atalhos</p>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
                <dt><kbd className="rounded-md bg-cardalt px-2 py-1 text-xs font-semibold">Espaço</kbd></dt>
                <dd className="text-white/80">Iniciar / fechar descanso</dd>
                <dt><kbd className="rounded-md bg-cardalt px-2 py-1 text-xs font-semibold">← →</kbd></dt>
                <dd className="text-white/80">Exercício anterior / próximo</dd>
              </dl>
            </section>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col px-5 py-6">
      <header className="mb-6 flex items-center justify-between">
        <button
          onClick={() => navigate('/plano')}
          className="text-sm text-muted"
        >
          ← Sair
        </button>
        <span className="rounded-lg bg-card px-3 py-1 text-sm tabular-nums text-muted">
          ⏱ {mm}:{ss}
        </span>
      </header>

      <div className="mb-4">
        <p className="text-sm text-muted">
          Ficha {ficha.id} · Exercício {idx + 1} de {total}
        </p>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-card">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${((idx + 1) / total) * 100}%` }}
          />
        </div>
      </div>

      {/* Exercício atual — grande e legível */}
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <ImagemExercicio
          urls={imagens[ex.nome.trim()]}
          nome={ex.nome}
          animar
          className="mb-5 aspect-[3/2] w-full max-w-xs"
        />
        <h1 className="text-3xl font-extrabold leading-tight">{ex.nome}</h1>
        <p className="mt-6 text-6xl font-black tabular-nums text-accent">
          {ex.series} <span className="text-3xl text-white">×</span>{' '}
          {ex.repeticoes}
        </p>
        <p className="mt-2 text-sm uppercase tracking-widest text-muted">
          séries × repetições
        </p>
        {ex.dica && (
          <p className="mt-8 max-w-xs rounded-xl bg-card p-4 text-sm text-muted">
            💡 {ex.dica}
          </p>
        )}
      </div>

      {/* Controles */}
      <div className="mt-6 space-y-3">
        <button
          onClick={() => setMostrarTimer(true)}
          className="min-h-14 w-full rounded-xl bg-cardalt text-lg font-bold ring-1 ring-white/10 active:scale-[0.99]"
        >
          Intervalo
        </button>

        <div className="flex gap-3">
          <button
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            disabled={idx === 0}
            className="min-h-14 flex-1 rounded-xl bg-card font-bold disabled:opacity-40 active:scale-[0.99]"
          >
            ‹ Anterior
          </button>
          <button
            onClick={() => setIdx((i) => Math.min(total - 1, i + 1))}
            disabled={idx === total - 1}
            className="min-h-14 flex-1 rounded-xl bg-card font-bold disabled:opacity-40 active:scale-[0.99]"
          >
            Próximo ›
          </button>
        </div>

        <button
          onClick={finalizar}
          disabled={finalizando}
          className="min-h-14 w-full rounded-xl bg-accent text-lg font-extrabold text-bg disabled:opacity-60 active:scale-[0.99]"
        >
          {finalizando ? 'Salvando…' : 'Finalizar Treino'}
        </button>
      </div>

      {mostrarTimer && <RestTimer onClose={() => setMostrarTimer(false)} />}
    </div>
  )
}
