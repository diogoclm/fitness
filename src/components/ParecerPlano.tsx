import type { FontePlano, ResultadoGeracao, RevisaoPlano } from '../types'

const AVISO =
  'Análise feita por inteligência artificial. Não é uma consulta e não substitui avaliação médica.'

function Fontes({ fontes }: { fontes: FontePlano[] }) {
  if (!fontes.length) return null
  return (
    <div>
      <h3 className="font-semibold text-white">Estudos usados</h3>
      <ul className="mt-1 space-y-1">
        {fontes.map((f) => (
          <li key={f.url}>
            <a href={f.url} target="_blank" rel="noreferrer" className="underline hover:text-white">
              {f.texto}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

const Alertas = ({ itens }: { itens: string[] }) => (
  <ul className="mt-2 list-disc space-y-1 pl-5">
    {itens.map((a, i) => (
      <li key={i}>{a}</li>
    ))}
  </ul>
)

// Parecer do plano atual. Os alertas ficam sempre à vista; o resto, recolhido.
export function ParecerPlano({ r }: { r: RevisaoPlano }) {
  return (
    <section aria-label="Parecer da IA sobre o plano" className="mb-5 space-y-3">
      {(r.avaliarAntes || r.alertas.length > 0) && (
        <div
          className={`rounded-xl p-4 text-sm ring-1 ${
            r.avaliarAntes
              ? 'bg-amber-400/10 text-amber-200 ring-amber-400/40'
              : 'bg-card text-white/85 ring-white/10'
          }`}
        >
          <h2 className="font-bold">
            {r.avaliarAntes ? '⚠️ Passe por um médico antes de começar' : 'Atenção no seu caso'}
          </h2>
          {r.avaliarAntes && <p className="mt-1">{r.resumo}</p>}
          {r.alertas.length > 0 && <Alertas itens={r.alertas} />}
        </div>
      )}

      <details className="group rounded-xl bg-card p-4 text-sm text-muted ring-1 ring-white/10">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-white">
          Por que este plano
          <span className="text-muted transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3 space-y-4 leading-relaxed">
          {r.editado && (
            <p className="text-amber-200">Você editou as fichas depois desta análise.</p>
          )}
          <div>
            <h3 className="font-semibold text-white">Montagem</h3>
            <p>{r.justificativa}</p>
          </div>
          <div>
            <h3 className="font-semibold text-white">Revisão de segurança</h3>
            {!r.avaliarAntes && <p>{r.resumo}</p>}
            {r.trocas.length > 0 && (
              <ul className="mt-2 space-y-2">
                {r.trocas.map((t, i) => (
                  <li key={i}>
                    <span className="text-white">
                      Ficha {t.ficha}: {t.de === t.para ? `${t.de} (ajustado)` : `${t.de} → ${t.para}`}
                    </span>
                    <span className="block">{t.motivo}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Fontes fontes={r.fontes} />
          <p className="text-xs">{AVISO}</p>
        </div>
      </details>
    </section>
  )
}

export function NaoLiberado({
  r,
  onFechar,
  onEditarPerfil,
}: {
  r: Extract<ResultadoGeracao, { liberado: false }>
  onFechar: () => void
  onEditarPerfil: () => void
}) {
  return (
    <div className="mx-auto max-w-lg px-5 py-10">
      <div role="alert" className="rounded-2xl bg-red-500/10 p-5 text-sm text-red-100 ring-1 ring-red-500/40">
        <h1 className="text-xl font-extrabold">Procure um médico antes de treinar</h1>
        <p className="mt-2 text-base">{r.resumo}</p>
        {r.alertas.length > 0 && <Alertas itens={r.alertas} />}
      </div>
      <p className="mt-4 text-sm text-muted">
        Nenhum plano novo foi criado. Depois da avaliação, escreva na anamnese do seu perfil o que o
        médico liberou e gere de novo.
      </p>
      <div className="mt-3 space-y-3 text-sm text-muted">
        <Fontes fontes={r.fontes} />
        <p className="text-xs">{AVISO}</p>
      </div>
      <button
        onClick={onEditarPerfil}
        className="mt-6 min-h-12 w-full rounded-xl bg-card font-medium text-accent ring-1 ring-accent/30"
      >
        Atualizar anamnese
      </button>
      <button onClick={onFechar} className="mt-3 min-h-12 w-full rounded-xl bg-card font-medium ring-1 ring-white/10">
        Voltar
      </button>
    </div>
  )
}
