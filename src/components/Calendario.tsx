import { useState } from 'react'
import Estrela from './Estrela'
import { addDias, chaveDia, contarDias, inicioSemana, nivelSemana } from '../lib/datas'

const DIAS_SEMANA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

// Calendário mensal: dias com treino em destaque e, ao lado de cada semana,
// a estrela conquistada. Tocar num dia com treino filtra a lista do histórico.
export default function Calendario({
  dias,
  selecionado,
  onSelecionar,
}: {
  dias: Set<string>
  selecionado: string | null
  onSelecionar: (chave: string | null) => void
}) {
  const hoje = new Date()
  const [mes, setMes] = useState(
    () => new Date(hoje.getFullYear(), hoje.getMonth(), 1),
  )

  const primeiro = inicioSemana(mes)
  const proximoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)
  const semanas: Date[] = []
  for (let w = primeiro; w < proximoMes; w = addDias(w, 7)) semanas.push(w)

  const noMes = contarDias(dias, mes, proximoMes)
  const chaveHoje = chaveDia(hoje)
  const ehMesAtual =
    mes.getFullYear() === hoje.getFullYear() && mes.getMonth() === hoje.getMonth()

  function mudarMes(delta: number) {
    setMes(new Date(mes.getFullYear(), mes.getMonth() + delta, 1))
    onSelecionar(null)
  }

  return (
    <section className="rounded-2xl bg-card p-4">
      <header className="mb-3 flex items-center justify-between">
        <button
          onClick={() => mudarMes(-1)}
          aria-label="Mês anterior"
          className="flex size-9 items-center justify-center rounded-lg text-xl text-muted active:scale-90"
        >
          ‹
        </button>
        <div className="text-center">
          <p className="font-bold capitalize">
            {mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
          </p>
          <p className="text-xs text-muted">
            {noMes} {noMes === 1 ? 'dia' : 'dias'} de treino
          </p>
        </div>
        <button
          onClick={() => mudarMes(1)}
          disabled={ehMesAtual}
          aria-label="Próximo mês"
          className="flex size-9 items-center justify-center rounded-lg text-xl text-muted disabled:opacity-30 active:scale-90"
        >
          ›
        </button>
      </header>

      <div className="grid grid-cols-[repeat(7,1fr)_1.75rem] gap-y-1 text-center">
        {DIAS_SEMANA.map((d, i) => (
          <span key={i} className="pb-1 text-[11px] font-medium text-muted">
            {d}
          </span>
        ))}
        <span />

        {semanas.map((w) => {
          const fimSemana = addDias(w, 7)
          const nivel = nivelSemana(contarDias(dias, w, fimSemana))
          return [
            ...Array.from({ length: 7 }, (_, i) => {
              const d = addDias(w, i)
              const k = chaveDia(d)
              const fora = d.getMonth() !== mes.getMonth()
              const treinou = dias.has(k)
              const ativo = selecionado === k
              return (
                <div key={k} className="flex justify-center">
                  <button
                    disabled={!treinou}
                    onClick={() => onSelecionar(ativo ? null : k)}
                    className={[
                      'flex size-9 items-center justify-center rounded-full text-sm tabular-nums transition',
                      treinou
                        ? 'bg-accent font-bold text-bg active:scale-90'
                        : 'text-white/80',
                      fora && 'opacity-30',
                      k === chaveHoje && !treinou && 'ring-1 ring-accent/60',
                      ativo && 'ring-2 ring-white ring-offset-2 ring-offset-card',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {d.getDate()}
                  </button>
                </div>
              )
            }),
            <div key={`m${chaveDia(w)}`} className="flex items-center justify-center">
              {nivel && <Estrela nivel={nivel} size={18} />}
            </div>,
          ]
        })}
      </div>
    </section>
  )
}
