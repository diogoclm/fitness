import { useEffect, useState } from 'react'
import { getNoticias, type Noticia } from '../lib/api'

// Guardadas no módulo: abrir e fechar o descanso várias vezes no mesmo
// treino não refaz a busca (o servidor já cacheia por 15 min).
const VALIDADE_MS = 10 * 60 * 1000
let guardadas: { em: number; itens: Noticia[] } | null = null
let emVoo: Promise<Noticia[]> | null = null

function carregar(): Promise<Noticia[]> {
  if (guardadas && Date.now() - guardadas.em < VALIDADE_MS) {
    return Promise.resolve(guardadas.itens)
  }
  emVoo ??= getNoticias()
    .then((itens) => {
      guardadas = { em: Date.now(), itens }
      return itens
    })
    .finally(() => {
      emVoo = null
    })
  return emVoo
}

function haQuanto(iso: string | null): string {
  if (!iso) return ''
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'ontem' : `há ${d} dias`
}

// Lista só de leitura: sem links, para o usuário não sair da tela do descanso.
export default function ListaNoticias() {
  const [itens, setItens] = useState<Noticia[] | null>(guardadas?.itens ?? null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let vivo = true
    carregar()
      .then((n) => vivo && setItens(n))
      .catch(() => vivo && setErro(true))
    return () => {
      vivo = false
    }
  }, [])

  return (
    <section aria-label="Notícias" className="flex flex-col gap-3">
      <p className="text-xs uppercase tracking-widest text-muted">Enquanto descansa</p>

      {erro && !itens && (
        <p className="rounded-2xl bg-card p-4 text-sm text-muted">
          Não foi possível carregar as notícias agora.
        </p>
      )}

      {!erro && !itens &&
        Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-card" />
        ))}

      {itens?.map((n) => (
        <article key={n.id} className="rounded-2xl bg-card p-4">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
            {n.fonte}
            {n.publicadoEm && (
              <span className="font-normal normal-case tracking-normal text-muted">
                {' '}· {haQuanto(n.publicadoEm)}
              </span>
            )}
          </p>
          <h3 className="font-bold leading-snug">{n.titulo}</h3>
          {n.resumo && <p className="mt-1.5 text-sm leading-relaxed text-white/70">{n.resumo}</p>}
        </article>
      ))}
    </section>
  )
}
