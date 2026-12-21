import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { converterTextoEmFichas, importarPlanoAntigo } from '../lib/api'
import { chaveDia } from '../lib/datas'
import type { Ficha } from '../types'

const campo =
  'min-h-12 w-full rounded-xl bg-cardalt px-3 text-base text-white outline-none ring-1 ring-white/10 focus:ring-accent'

const EXEMPLO = `Treino A - Peito e tríceps
Supino reto 4x10
Crucifixo inclinado 3x12
Tríceps corda 3x15

Treino B - Costas e bíceps
Puxada frente 4x10
Remada baixa 3x12
Rosca direta 3x10`

// Importa uma ficha antiga: cola o texto (de outro app, planilha, anotação),
// a Claude organiza em fichas, você confere e salva.
export default function ImportarPlano() {
  const navigate = useNavigate()
  const { recarregarPlano } = useAuth()
  const [texto, setTexto] = useState('')
  const [fichas, setFichas] = useState<Ficha[] | null>(null)
  const [dia, setDia] = useState(chaveDia(new Date()))
  const [semanas, setSemanas] = useState('6')
  const [ativar, setAtivar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function converter() {
    setOcupado(true)
    setErro('')
    try {
      const r = await converterTextoEmFichas(texto)
      setFichas(r.fichas)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao converter.')
    } finally {
      setOcupado(false)
    }
  }

  async function salvar() {
    if (!fichas) return
    if (ativar && !confirm('Usar este plano como o atual? O plano atual vai para "Planos anteriores".'))
      return
    setOcupado(true)
    setErro('')
    try {
      await importarPlanoAntigo({
        fichas,
        geradoEm: new Date(`${dia}T12:00`).toISOString(),
        semanas: Number(semanas) || 6,
        ativar,
      })
      if (ativar) {
        await recarregarPlano()
        navigate('/plano', { replace: true })
      } else {
        navigate('/planos', { replace: true })
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar.')
      setOcupado(false)
    }
  }

  return (
    <div className="px-5 py-8">
      <header className="mb-6 flex items-center gap-3">
        <button
          onClick={() => (fichas ? setFichas(null) : navigate('/planos'))}
          className="text-sm text-muted"
        >
          ← Voltar
        </button>
        <h1 className="text-2xl font-extrabold">Importar plano</h1>
      </header>

      {!fichas ? (
        <>
          <p className="mb-3 text-sm text-muted">
            Cole a ficha como estiver (de outro app, planilha ou anotação). A IA organiza
            em fichas e você confere antes de salvar.
          </p>
          <textarea
            className="min-h-64 w-full rounded-xl bg-cardalt p-3 font-mono text-sm text-white outline-none ring-1 ring-white/10 focus:ring-accent"
            placeholder={EXEMPLO}
            maxLength={20000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {erro && <p className="mt-3 text-sm text-red-400">{erro}</p>}
          <button
            onClick={() => void converter()}
            disabled={ocupado || !texto.trim()}
            className="mt-4 min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-50 active:scale-[0.99]"
          >
            {ocupado ? 'Organizando com IA…' : 'Organizar fichas'}
          </button>
        </>
      ) : (
        <>
          <div className="mb-5 space-y-3">
            {fichas.map((f) => (
              <section key={f.id} className="rounded-2xl bg-card p-4">
                <p className="font-bold text-accent">{f.nome}</p>
                {f.foco && <p className="mb-2 text-xs text-muted">{f.foco}</p>}
                <ul className="space-y-1">
                  {f.exercicios.map((ex, i) => (
                    <li key={i} className="flex justify-between gap-3 text-sm">
                      <span>{ex.nome}</span>
                      <span className="shrink-0 text-muted">
                        {ex.series} × {ex.repeticoes}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="mb-4 flex gap-3">
            <label className="flex-[3] text-xs text-muted">
              Quando começou
              <input
                type="date"
                className={`${campo} mt-1`}
                value={dia}
                max={chaveDia(new Date())}
                onChange={(e) => setDia(e.target.value)}
              />
            </label>
            <label className="flex-[2] text-xs text-muted">
              Semanas
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={52}
                className={`${campo} mt-1`}
                value={semanas}
                onChange={(e) => setSemanas(e.target.value)}
              />
            </label>
          </div>

          <label className="mb-5 flex items-center gap-3 rounded-xl bg-card p-4 text-sm">
            <input
              type="checkbox"
              checked={ativar}
              onChange={(e) => setAtivar(e.target.checked)}
              className="size-5 accent-[var(--color-accent)]"
            />
            Usar como meu plano atual
          </label>

          {erro && <p className="mb-3 text-sm text-red-400">{erro}</p>}
          <button
            onClick={() => void salvar()}
            disabled={ocupado}
            className="min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-50 active:scale-[0.99]"
          >
            {ocupado ? 'Salvando…' : ativar ? 'Salvar e usar' : 'Salvar nos planos anteriores'}
          </button>
          <p className="mt-3 text-center text-xs text-muted">
            Algo errado? Volte e ajuste o texto, ou edite o plano depois de ativá-lo.
          </p>
        </>
      )}
    </div>
  )
}
