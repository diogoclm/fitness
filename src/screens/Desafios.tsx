import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { criarDesafio, entrarDesafio, getDesafios } from '../lib/api'
import { addDias, chaveDia, fmtDiaCurto, situacaoDesafio as situacao } from '../lib/datas'
import type { DesafioResumo } from '../types'

const campo =
  'min-h-12 w-full rounded-xl bg-cardalt px-3 text-base outline-none ring-1 ring-white/10 focus:ring-accent'

export default function Desafios() {
  const navigate = useNavigate()
  const [lista, setLista] = useState<DesafioResumo[] | null>(null)
  const [erro, setErro] = useState('')
  const [modo, setModo] = useState<'criar' | 'entrar' | null>(null)

  useEffect(() => {
    getDesafios()
      .then(setLista)
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar.'))
  }, [])

  return (
    <div className="px-5 py-8">
      <h1 className="mb-1 text-2xl font-extrabold">Desafios</h1>
      <p className="mb-6 text-sm text-muted">
        Compita com amigos: cada dia com treino feito no app vale 1 check-in.
        Treinos lançados à mão ou pela API não contam.
      </p>

      <div className="mb-6 flex gap-3">
        <button
          onClick={() => setModo(modo === 'criar' ? null : 'criar')}
          className={`min-h-12 flex-1 rounded-xl font-bold active:scale-[0.99] ${
            modo === 'criar' ? 'bg-accent text-bg' : 'bg-card ring-1 ring-white/10'
          }`}
        >
          + Criar
        </button>
        <button
          onClick={() => setModo(modo === 'entrar' ? null : 'entrar')}
          className={`min-h-12 flex-1 rounded-xl font-bold active:scale-[0.99] ${
            modo === 'entrar' ? 'bg-accent text-bg' : 'bg-card ring-1 ring-white/10'
          }`}
        >
          Entrar com código
        </button>
      </div>

      {modo === 'criar' && (
        <FormCriar onCriado={(id) => navigate(`/desafios/${id}`)} />
      )}
      {modo === 'entrar' && (
        <FormEntrar onEntrou={(id) => navigate(`/desafios/${id}`)} />
      )}

      {erro && <p className="text-sm text-red-400">{erro}</p>}
      {!lista && !erro && <p className="text-muted">Carregando…</p>}

      {lista && lista.length === 0 && !modo && (
        <div className="rounded-2xl bg-card p-8 text-center text-muted">
          Você ainda não participa de nenhum desafio.
          <br />
          Crie um e chame a galera! 🔥
        </div>
      )}

      <div className="space-y-3">
        {lista?.map((d) => {
          const s = situacao(d)
          return (
            <button
              key={d.id}
              onClick={() => navigate(`/desafios/${d.id}`)}
              className="flex w-full items-center gap-3 rounded-2xl bg-card p-4 text-left active:scale-[0.99]"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cardalt text-2xl">
                🏆
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{d.nome}</p>
                <p className="text-xs text-muted">
                  {fmtDiaCurto(d.inicio)} – {fmtDiaCurto(d.fim)} · {d.membros}{' '}
                  {d.membros === 1 ? 'participante' : 'participantes'}
                </p>
              </div>
              <span className={`shrink-0 text-xs font-medium ${s.cor}`}>{s.txt}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function FormCriar({ onCriado }: { onCriado: (id: string) => void }) {
  const hoje = new Date()
  const [nome, setNome] = useState('')
  const [inicio, setInicio] = useState(chaveDia(hoje))
  const [fim, setFim] = useState(chaveDia(addDias(hoje, 29)))
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    try {
      const { id } = await criarDesafio(nome, inicio, fim)
      onCriado(id)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao criar.')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mb-6 space-y-3 rounded-2xl bg-card p-4">
      <input
        className={campo}
        placeholder="Nome do desafio (ex.: Verão 2027)"
        maxLength={60}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        required
      />
      <div className="flex gap-3">
        <label className="flex-1 text-xs text-muted">
          Início
          <input
            type="date"
            className={`${campo} mt-1 text-white`}
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            required
          />
        </label>
        <label className="flex-1 text-xs text-muted">
          Fim
          <input
            type="date"
            className={`${campo} mt-1 text-white`}
            value={fim}
            min={inicio}
            onChange={(e) => setFim(e.target.value)}
            required
          />
        </label>
      </div>
      {erro && <p className="text-sm text-red-400">{erro}</p>}
      <button
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-60 active:scale-[0.99]"
      >
        {enviando ? 'Criando…' : 'Criar desafio'}
      </button>
    </form>
  )
}

function FormEntrar({ onEntrou }: { onEntrou: (id: string) => void }) {
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    try {
      const { id } = await entrarDesafio(codigo)
      onEntrou(id)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao entrar.')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mb-6 space-y-3 rounded-2xl bg-card p-4">
      <input
        className={`${campo} text-center font-mono text-lg uppercase tracking-[0.3em]`}
        placeholder="CÓDIGO"
        maxLength={6}
        autoCapitalize="characters"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.toUpperCase())}
        required
      />
      {erro && <p className="text-sm text-red-400">{erro}</p>}
      <button
        disabled={enviando}
        className="min-h-12 w-full rounded-xl bg-accent font-extrabold text-bg disabled:opacity-60 active:scale-[0.99]"
      >
        {enviando ? 'Entrando…' : 'Entrar no desafio'}
      </button>
    </form>
  )
}
