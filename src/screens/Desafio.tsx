import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { excluirDesafio, getDesafio, sairDesafio } from '../lib/api'
import { fmtDiaCurto, situacaoDesafio as situacao } from '../lib/datas'
import type { DesafioDetalhe } from '../types'

const PODIO = ['🥇', '🥈', '🥉']

function fmtHoras(seg: number): string {
  const h = Math.floor(seg / 3600)
  const m = Math.round((seg % 3600) / 60)
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`
}

function quando(iso: string): string {
  const d = new Date(iso)
  const min = Math.round((Date.now() - d.getTime()) / 60_000)
  if (min < 60) return min <= 1 ? 'agora' : `há ${min} min`
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export default function Desafio() {
  const navigate = useNavigate()
  const { id = '' } = useParams<{ id: string }>()
  const [d, setD] = useState<DesafioDetalhe | null>(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(() => {
    getDesafio(id)
      .then(setD)
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar.'))
  }, [id])
  useEffect(carregar, [carregar])

  async function convidar() {
    if (!d) return
    const url = `${location.origin}/convite/${d.codigo}`
    const texto = `Bora treinar! Entra no desafio "${d.nome}" no FitAI — código ${d.codigo}`
    try {
      if (navigator.share) {
        await navigator.share({ title: d.nome, text: texto, url })
        return
      }
      await navigator.clipboard.writeText(`${texto}\n${url}`)
      setAviso('Convite copiado!')
    } catch {
      // usuário cancelou o compartilhamento
    }
  }

  async function sair() {
    if (!d || ocupado) return
    const excluir = d.souCriador
    const msg = excluir
      ? 'Excluir este desafio para todos os participantes?'
      : 'Sair deste desafio?'
    if (!confirm(msg)) return
    setOcupado(true)
    try {
      await (excluir ? excluirDesafio(d.id) : sairDesafio(d.id))
      navigate('/desafios', { replace: true })
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro.')
      setOcupado(false)
    }
  }

  if (erro && !d)
    return (
      <div className="px-5 py-8">
        <button onClick={() => navigate('/desafios')} className="mb-4 text-sm text-muted">
          ← Desafios
        </button>
        <p className="text-sm text-red-400">{erro}</p>
      </div>
    )
  if (!d) return <p className="px-5 py-8 text-muted">Carregando…</p>

  const s = situacao(d)
  const lider = d.ranking[0]?.dias ?? 0

  return (
    <div className="px-5 py-8">
      <button onClick={() => navigate('/desafios')} className="mb-4 text-sm text-muted">
        ← Desafios
      </button>

      <header className="mb-5">
        <h1 className="text-2xl font-extrabold">{d.nome}</h1>
        <p className="text-sm text-muted">
          {fmtDiaCurto(d.inicio)} – {fmtDiaCurto(d.fim)} ·{' '}
          <span className={s.cor}>{s.txt}</span>
        </p>
      </header>

      <button
        onClick={() => void convidar()}
        className="mb-2 flex w-full items-center justify-between rounded-2xl bg-card p-4 ring-1 ring-accent/30 active:scale-[0.99]"
      >
        <span className="text-left">
          <span className="block text-xs text-muted">Código de convite</span>
          <span className="font-mono text-xl font-bold tracking-[0.25em] text-accent">
            {d.codigo}
          </span>
        </span>
        <span className="text-sm font-medium text-accent">Convidar ↗</span>
      </button>
      {aviso && <p className="mb-2 text-center text-xs text-emerald-400">{aviso}</p>}

      {/* Ranking */}
      <section className="mt-5 mb-6">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-bold">Ranking</h2>
          <button onClick={carregar} className="text-xs text-muted">
            ↻ atualizar
          </button>
        </div>
        <ol className="space-y-2">
          {d.ranking.map((r, i) => (
            <li
              key={i}
              className={`flex items-center gap-3 rounded-2xl p-3 ${
                r.souEu ? 'bg-accent/10 ring-1 ring-accent/40' : 'bg-card'
              }`}
            >
              <span className="w-7 shrink-0 text-center text-lg font-bold tabular-nums">
                {r.dias > 0 && PODIO[i] ? PODIO[i] : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">
                  {r.nome}
                  {r.souEu && <span className="font-normal text-muted"> (você)</span>}
                </p>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-cardalt">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: lider ? `${(r.dias / lider) * 100}%` : '0%' }}
                  />
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-extrabold tabular-nums">
                  {r.dias} <span className="text-xs font-medium text-muted">check-ins</span>
                </p>
                <p className="text-[11px] text-muted">{fmtHoras(r.segundos)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Feed */}
      <section className="mb-8">
        <h2 className="mb-2 font-bold">Atividade</h2>
        {d.feed.length === 0 ? (
          <p className="rounded-2xl bg-card p-5 text-center text-sm text-muted">
            Nenhum treino no período ainda. Seja o primeiro! 💪
          </p>
        ) : (
          <ul className="divide-y divide-white/5 rounded-2xl bg-card">
            {d.feed.map((f) => (
              <li key={f.id} className="flex items-center gap-3 p-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-cardalt text-sm font-bold">
                  {f.nome.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    <span className="font-bold">{f.souEu ? 'Você' : f.nome}</span>{' '}
                    <span className="text-muted">treinou</span> {f.fichaNome}
                  </p>
                  <p className="text-[11px] text-muted">
                    {quando(f.data)} · {fmtHoras(f.duracaoSeg)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {erro && <p className="mb-3 text-sm text-red-400">{erro}</p>}
      <button
        onClick={() => void sair()}
        disabled={ocupado}
        className="min-h-12 w-full rounded-xl bg-card font-medium text-red-400 ring-1 ring-red-400/20 disabled:opacity-50 active:scale-[0.99]"
      >
        {d.souCriador ? 'Excluir desafio' : 'Sair do desafio'}
      </button>
    </div>
  )
}
