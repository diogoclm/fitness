import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type {
  Ficha,
  FichaPrevia,
  ImagensExercicios,
  Plano as PlanoType,
  PlanoNaoLiberado,
  Sessao,
} from '../types'
import { useAuth } from '../auth/AuthProvider'
import ImagemExercicio from '../components/ImagemExercicio'
import { useImagensExercicios } from '../hooks/useImagensExercicios'
import { useDesktop } from '../hooks/useDesktop'
import { NaoLiberado, ParecerPlano } from '../components/ParecerPlano'
import LancarTreino from '../components/LancarTreino'
import { DesafioAtivo, ResumoPeriodos, ResumoProgresso, SemanaAtual } from '../components/PainelInicio'

// ---- datas / validade ----
function fmtData(d: Date) {
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}
function calcPeriodo(plano: PlanoType) {
  const inicio = new Date(plano.geradoEm)
  const fim = new Date(inicio)
  fim.setDate(fim.getDate() + plano.semanas * 7)
  const venceu = Date.now() > fim.getTime()
  const diasRestantes = Math.ceil((fim.getTime() - Date.now()) / 86400000)
  return { inicio, fim, venceu, diasRestantes }
}

// Próxima ficha da rotação: a seguinte à do último treino feito no app com
// uma ficha deste plano (sessões vêm da mais recente para a mais antiga).
function proximaFicha(plano: PlanoType, sessoes: Sessao[]): Ficha {
  const ids = plano.fichas.map((f) => f.id)
  const ultima = sessoes.find((s) => ids.includes(s.fichaId))
  if (!ultima) return plano.fichas[0]
  return plano.fichas[(ids.indexOf(ultima.fichaId) + 1) % ids.length]
}

export default function Plano() {
  const navigate = useNavigate()
  const { plan, sessions, gerarNovoPlano } = useAuth()
  const desktop = useDesktop()
  const [lancando, setLancando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [previa, setPrevia] = useState<FichaPrevia[] | null>(null)
  const [negado, setNegado] = useState<PlanoNaoLiberado | null>(null)
  const [erro, setErro] = useState('')
  const imagens = useImagensExercicios(plan?.fichas)

  async function gerar() {
    setGerando(true)
    setErro('')
    try {
      const r = await gerarNovoPlano(setPrevia)
      setNegado(r.liberado ? null : r)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao gerar o plano.')
    } finally {
      setGerando(false)
      setPrevia(null)
    }
  }

  function gerarNovo() {
    if (
      plan &&
      !confirm(
        'Gerar um novo plano? O plano atual será substituído (fica salvo em "Planos anteriores").',
      )
    )
      return
    void gerar()
  }

  if (previa) {
    return (
      <div className="mx-auto max-w-lg px-5 py-6 lg:max-w-6xl">
        <h1 className="text-2xl font-extrabold">Seu novo plano</h1>
        <p role="status" className="mb-5 mt-3 flex items-center gap-3 rounded-xl bg-card p-4 text-sm ring-1 ring-accent/40">
          <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-white/15 border-t-accent" />
          Conferindo a segurança de cada exercício. Alguns ainda podem mudar.
        </p>
        <div className="space-y-5 lg:grid lg:grid-cols-3 lg:gap-5 lg:space-y-0">
          {previa.map((f) => (
            <FichaCard key={f.id} ficha={f} imagens={{}} />
          ))}
        </div>
      </div>
    )
  }

  if (gerando) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="size-12 animate-spin rounded-full border-4 border-white/15 border-t-accent" />
        <p role="status">Montando suas fichas…</p>
        <p className="text-sm text-muted">Elas aparecem aqui em instantes. Não feche esta tela.</p>
      </div>
    )
  }

  if (negado) {
    return (
      <NaoLiberado
        r={negado}
        onFechar={() => setNegado(null)}
        onEditarPerfil={() => navigate('/onboarding')}
      />
    )
  }

  // ----- Sem plano: NÃO gera sozinho; usuário decide -----
  if (!plan) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="text-5xl">🏋️</div>
        <div>
          <h1 className="text-2xl font-extrabold">Você ainda não tem um plano</h1>
          <p className="mt-1 text-sm text-muted">
            Gere seu plano de treino personalizado com IA.
          </p>
        </div>
        {erro && <p className="text-sm text-red-400">{erro}</p>}
        <button
          onClick={() => void gerar()}
          className="min-h-14 w-full max-w-xs rounded-xl bg-accent text-lg font-bold text-bg active:scale-[0.99]"
        >
          Gerar meu plano
        </button>
      </div>
    )
  }

  // ----- Modo visualização -----
  const periodo = calcPeriodo(plan)
  const proxima = proximaFicha(plan, sessions)
  const hojeTxt = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return (
    <div className="px-5 py-8 lg:px-4 lg:py-10">
      {/* Cabeçalho desktop */}
      <header className="mb-6 hidden flex-wrap items-end justify-between gap-4 lg:flex">
        <div>
          <p className="text-sm capitalize text-muted">{hojeTxt}</p>
          <h1 className="mt-1 text-4xl font-extrabold tracking-tight">
            Hoje é dia de Ficha {proxima.id}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setLancando(true)}
            className="min-h-11 rounded-xl px-4 text-sm font-medium ring-1 ring-white/15 hover:bg-card"
          >
            + Lançar treino
          </button>
          <button
            onClick={() => navigate(`/treino/${proxima.id}`)}
            className="min-h-11 rounded-xl bg-accent px-5 font-bold text-bg hover:brightness-105"
          >
            Iniciar Ficha {proxima.id} →
          </button>
        </div>
      </header>

      {desktop && (
        <div className="mb-8">
          <ResumoPeriodos />
        </div>
      )}

      {/* Cabeçalho celular */}
      <header className="mb-4 flex items-start justify-between gap-2 lg:hidden">
        <div>
          <h1 className="text-2xl font-extrabold">Seu plano</h1>
          <p className="text-sm text-muted">Rotação A · B · C</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <button
            onClick={() => navigate('/plano/editar')}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-accent ring-1 ring-accent/40 active:scale-95"
          >
            Editar
          </button>
          <button
            onClick={gerarNovo}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted ring-1 ring-white/15 active:scale-95"
          >
            Gerar novo
          </button>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6">
        <div>
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <h2 className="text-xl font-bold">Seu plano</h2>
            <div className="flex gap-4 text-sm font-medium">
              <button onClick={() => navigate('/plano/editar')} className="text-accent hover:underline">
                Editar plano
              </button>
              <button onClick={gerarNovo} className="text-muted hover:text-white">
                Gerar novo
              </button>
            </div>
          </div>

          {/* Prazo / validade */}
          <div
            className={`mb-5 rounded-xl p-4 text-sm ring-1 ${
              periodo.venceu
                ? 'bg-red-500/10 text-red-300 ring-red-500/30'
                : 'bg-card text-muted ring-white/10'
            }`}
          >
            <div className="flex items-center justify-between">
              <span>
                📅 {fmtData(periodo.inicio)} → <b>{fmtData(periodo.fim)}</b>
              </span>
              <span className="text-xs">{plan.semanas} semanas</span>
            </div>
            <p className="mt-1 text-xs">
              {periodo.venceu
                ? 'Plano vencido — hora de renovar (Gerar novo).'
                : `Faltam ${periodo.diasRestantes} dia(s) para renovar.`}
            </p>
          </div>

          {erro && <p role="alert" className="mb-5 text-sm text-red-400">{erro}</p>}
          {plan.revisao && <ParecerPlano r={plan.revisao} />}

          <div className="space-y-5 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
            {plan.fichas.map((ficha) => (
              <FichaCard
                key={ficha.id}
                ficha={ficha}
                imagens={imagens}
                destaque={ficha.id === proxima.id}
                onIniciar={() => navigate(`/treino/${ficha.id}`)}
              />
            ))}
          </div>

          <button
            onClick={() => navigate('/planos')}
            className="mt-6 min-h-11 w-full rounded-xl bg-card text-sm font-medium text-muted ring-1 ring-white/10 active:scale-[0.99] lg:hover:text-white"
          >
            Ver planos anteriores
          </button>
        </div>

        {desktop && (
          <aside className="flex flex-col gap-5">
            <SemanaAtual />
            <DesafioAtivo />
            <ResumoProgresso />
          </aside>
        )}
      </div>

      {lancando && <LancarTreino diaInicial={null} onFechar={() => setLancando(false)} />}
    </div>
  )
}

function FichaCard({
  ficha,
  imagens,
  destaque = false,
  onIniciar,
}: {
  ficha: FichaPrevia
  imagens: ImagensExercicios
  destaque?: boolean
  onIniciar?: () => void // sem ele, a ficha ainda está em revisão
}) {
  return (
    <section
      className={`flex flex-col rounded-2xl bg-card p-5 ${destaque ? 'lg:ring-1 lg:ring-accent' : ''}`}
    >
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-lg font-extrabold text-bg">
          {ficha.id}
        </span>
        <div>
          <h2 className="font-bold leading-tight">{ficha.nome}</h2>
          <p className="text-xs text-muted">{ficha.foco}</p>
        </div>
      </div>

      <ul className="mb-4 flex-1 divide-y divide-white/5">
        {ficha.exercicios.map((ex, i) => (
          <li key={i} className="flex items-center gap-3 py-3">
            <ImagemExercicio
              urls={imagens[ex.nome.trim()]}
              nome={ex.nome}
              placeholder
              className="size-12 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{ex.nome}</span>
                <span className="shrink-0 text-sm text-accent">
                  {ex.series} × {ex.repeticoes}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted">{ex.dica}</p>
            </div>
          </li>
        ))}
      </ul>

      <button
        onClick={onIniciar}
        disabled={!onIniciar}
        className="min-h-12 w-full rounded-xl bg-accent font-bold text-bg enabled:active:scale-[0.99] disabled:bg-white/10 disabled:text-muted lg:enabled:hover:brightness-105"
      >
        {onIniciar ? 'Iniciar treino' : 'Em revisão…'}
      </button>
    </section>
  )
}
