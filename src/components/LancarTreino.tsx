import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { chaveDia } from '../lib/datas'

const campo =
  'min-h-12 w-full rounded-xl bg-cardalt px-3 text-base text-white outline-none ring-1 ring-white/10 focus:ring-accent'

// Folha para lançar um treino já feito (ex.: antes de usar o app).
// Conta no calendário, nas metas e nas estrelas — mas não nos desafios.
export default function LancarTreino({
  diaInicial,
  onFechar,
}: {
  diaInicial?: string | null
  onFechar: () => void
}) {
  const { plan, adicionarSessao } = useAuth()
  const hoje = chaveDia(new Date())
  const fichas = plan?.fichas ?? []

  const [dia, setDia] = useState(diaInicial ?? hoje)
  const [hora, setHora] = useState('18:00')
  const [fichaSel, setFichaSel] = useState(fichas[0]?.id ?? 'outro')
  const [nomeLivre, setNomeLivre] = useState('')
  const [minutos, setMinutos] = useState('60')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    const data = new Date(`${dia}T${hora || '12:00'}`)
    if (Number.isNaN(data.getTime())) return setErro('Data inválida.')
    if (data.getTime() > Date.now()) return setErro('A data não pode estar no futuro.')
    const ficha = fichas.find((f) => f.id === fichaSel)
    const fichaNome = ficha ? ficha.nome : nomeLivre.trim()
    if (!fichaNome) return setErro('Diga qual foi o treino.')
    const min = Math.round(Number(minutos))
    if (!(min >= 0 && min <= 360)) return setErro('Duração entre 0 e 360 minutos.')

    setSalvando(true)
    setErro('')
    try {
      await adicionarSessao({
        id: crypto.randomUUID(),
        fichaId: ficha?.id ?? '',
        fichaNome,
        data: data.toISOString(),
        duracaoSeg: min * 60,
        origem: 'manual',
      })
      onFechar()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao salvar.')
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/70 lg:items-center lg:p-6" onClick={onFechar}>
      <form
        onSubmit={salvar}
        onClick={(e) => e.stopPropagation()}
        className="mx-auto max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-card p-5 pb-8"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Lançar treino</h2>
          <button type="button" onClick={onFechar} className="text-sm text-muted">
            Fechar
          </button>
        </div>
        <p className="text-xs text-muted">
          Para treinos já feitos. Conta no calendário, nas metas e nas estrelas — não
          nos desafios.
        </p>

        <div className="flex gap-3">
          <label className="flex-[3] text-xs text-muted">
            Dia
            <input
              type="date"
              className={`${campo} mt-1`}
              value={dia}
              max={hoje}
              onChange={(e) => setDia(e.target.value)}
              required
            />
          </label>
          <label className="flex-[2] text-xs text-muted">
            Hora
            <input
              type="time"
              className={`${campo} mt-1`}
              value={hora}
              onChange={(e) => setHora(e.target.value)}
            />
          </label>
        </div>

        <label className="block text-xs text-muted">
          Treino
          <select
            className={`${campo} mt-1`}
            value={fichaSel}
            onChange={(e) => setFichaSel(e.target.value)}
          >
            {fichas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
            <option value="outro">Outro (escrever)</option>
          </select>
        </label>
        {fichaSel === 'outro' && (
          <input
            className={campo}
            placeholder="Ex.: Ficha antiga - Pernas, Corrida 5 km…"
            maxLength={100}
            value={nomeLivre}
            onChange={(e) => setNomeLivre(e.target.value)}
          />
        )}

        <label className="block text-xs text-muted">
          Duração (minutos)
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={360}
            className={`${campo} mt-1`}
            value={minutos}
            onChange={(e) => setMinutos(e.target.value)}
          />
        </label>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        <button
          disabled={salvando}
          className="min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-60 active:scale-[0.99]"
        >
          {salvando ? 'Salvando…' : 'Lançar treino'}
        </button>
      </form>
    </div>
  )
}
