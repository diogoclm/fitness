import { useEffect, useRef, useState } from 'react'
import ListaNoticias from './ListaNoticias'

// Toca um beep curto via WebAudio (não precisa de arquivo de áudio).
function beep() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 880
    osc.connect(gain)
    gain.connect(ctx.destination)
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
    osc.onended = () => void ctx.close()
  } catch {
    // áudio bloqueado pelo navegador — ignora silenciosamente
  }
}

const DEFAULT_SEG = 60

// modo 'tela': sobreposição de tela cheia (celular).
// modo 'painel': cartão embutido na coluna lateral do treino (desktop).
export default function RestTimer({
  onClose,
  modo = 'tela',
}: {
  onClose: () => void
  modo?: 'tela' | 'painel'
}) {
  const [restante, setRestante] = useState(DEFAULT_SEG)
  // Referência da barra de progresso: cresce quando o usuário soma tempo.
  const [total, setTotal] = useState(DEFAULT_SEG)
  const [rodando, setRodando] = useState(true)
  const dispararRef = useRef(false)

  useEffect(() => {
    if (!rodando) return
    const id = setInterval(() => {
      setRestante((s) => Math.max(0, s - 1))
    }, 1000)
    return () => clearInterval(id)
  }, [rodando])

  useEffect(() => {
    if (restante === 0 && !dispararRef.current) {
      dispararRef.current = true
      setRodando(false)
      beep()
      navigator.vibrate?.([200, 100, 200])
    }
  }, [restante])

  function ajustar(delta: number) {
    dispararRef.current = false
    setRestante((s) => {
      const novo = Math.max(0, s + delta)
      setTotal((t) => Math.max(t, novo))
      return novo
    })
    if (delta > 0) setRodando(true)
  }

  const fim = restante === 0
  // Últimos 10 s: destaca para quem está lendo as notícias perceber.
  const acabando = !fim && restante <= 10
  const corTempo = fim ? 'text-accent' : acabando ? 'text-amber-400 animate-pulse' : 'text-white'
  const pct = total > 0 ? (restante / total) * 100 : 0
  const barra = (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
          acabando ? 'bg-amber-400' : 'bg-accent'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
  const mmss = `${String(Math.floor(restante / 60)).padStart(2, '0')}:${String(restante % 60).padStart(2, '0')}`

  if (modo === 'painel') {
    return (
      <div className="flex flex-col gap-4">
      <section className="sticky top-6 z-10 flex flex-col items-center gap-4 rounded-2xl bg-card p-5 ring-1 ring-accent">
        <p className="text-xs uppercase tracking-widest text-muted">Descanso</p>
        <p
          className={`text-6xl font-extrabold tabular-nums ${corTempo}`}
          aria-live="polite"
        >
          {mmss}
        </p>
        {barra}
        {fim && <p className="text-sm text-accent">Descanso concluído! 💪</p>}
        <div className="flex gap-2">
          <button
            onClick={() => ajustar(-15)}
            className="min-h-11 rounded-xl px-3 text-sm font-semibold ring-1 ring-white/15 hover:bg-cardalt"
          >
            −15s
          </button>
          <button
            onClick={() => setRodando((r) => !r)}
            className="min-h-11 rounded-xl bg-cardalt px-3 text-sm font-semibold hover:brightness-125"
          >
            {rodando ? 'Pausar' : 'Retomar'}
          </button>
          <button
            onClick={() => ajustar(15)}
            className="min-h-11 rounded-xl px-3 text-sm font-semibold ring-1 ring-white/15 hover:bg-cardalt"
          >
            +15s
          </button>
        </div>
        <button
          onClick={onClose}
          className="min-h-11 w-full rounded-xl bg-accent font-bold text-bg hover:brightness-105"
        >
          {fim ? 'Fechar' : 'Pular descanso'}
        </button>
      </section>
      <ListaNoticias />
      </div>
    )
  }

  // Tela cheia rolável: o cronômetro fica preso no topo e as notícias
  // rolam por baixo dele.
  return (
    <div className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-bg/95 backdrop-blur">
      <div className="sticky top-0 z-10 border-b border-white/10 bg-bg/95 px-6 pb-4 pt-6 backdrop-blur">
        <div className="mx-auto flex max-w-md flex-col items-center gap-4">
          <p className="text-xs uppercase tracking-widest text-muted">Intervalo</p>
          <div className={`text-6xl font-extrabold tabular-nums ${corTempo}`} aria-live="polite">
            {mmss}
          </div>
          {barra}
          {fim && <p className="text-sm text-accent">Descanso concluído! 💪</p>}
          <div className="flex w-full items-center gap-2">
            <button
              onClick={() => ajustar(-15)}
              className="min-h-12 flex-1 rounded-xl bg-card font-bold ring-1 ring-white/10 active:scale-95"
            >
              −15s
            </button>
            <button
              onClick={() => setRodando((r) => !r)}
              className="min-h-12 flex-1 rounded-xl bg-cardalt font-bold ring-1 ring-white/10 active:scale-95"
            >
              {rodando ? 'Pausar' : 'Retomar'}
            </button>
            <button
              onClick={() => ajustar(15)}
              className="min-h-12 flex-1 rounded-xl bg-card font-bold ring-1 ring-white/10 active:scale-95"
            >
              +15s
            </button>
            <button
              onClick={onClose}
              className="min-h-12 flex-1 rounded-xl bg-accent font-bold text-bg active:scale-[0.99]"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-md px-5 pb-10 pt-5">
        <ListaNoticias />
      </div>
    </div>
  )
}
