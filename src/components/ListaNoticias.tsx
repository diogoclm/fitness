import { useEffect, useId, useRef, useState } from 'react'
import {
  getNoticias,
  getTextoNoticia,
  type Noticia,
  type ParagrafoNoticia,
} from '../lib/api'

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

// Textos já abertos: reabrir no próximo descanso é instantâneo.
const textos = new Map<string, ParagrafoNoticia[]>()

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

function CartaoNoticia({ n }: { n: Noticia }) {
  const [aberta, setAberta] = useState(false)
  const [texto, setTexto] = useState(textos.get(n.id) ?? null)
  const [erro, setErro] = useState('')
  const cartao = useRef<HTMLElement>(null)
  const idTexto = useId()

  // O texto só é buscado quando a notícia é aberta.
  function abrir() {
    setAberta(true)
    setErro('')
    if (texto) return
    getTextoNoticia(n.id)
      .then(({ paragrafos }) => {
        textos.set(n.id, paragrafos)
        setTexto(paragrafos)
      })
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar o texto.'))
  }

  // Fechar pelo fim do texto: volta ao começo do cartão, sem perder o lugar na lista.
  function fecharNoFim() {
    setAberta(false)
    requestAnimationFrame(() => cartao.current?.scrollIntoView({ block: 'start' }))
  }

  const cabecalho = (
    <>
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-accent">
        {n.fonte}
        {n.publicadoEm && (
          <span className="font-normal normal-case tracking-normal text-muted">
            {' '}· {haQuanto(n.publicadoEm)}
          </span>
        )}
      </span>
      <span className="block font-bold leading-snug">{n.titulo}</span>
      {n.resumo && (
        <span className="mt-1.5 block text-sm leading-relaxed text-white/70">{n.resumo}</span>
      )}
    </>
  )

  if (!n.temTexto) return <article className="rounded-2xl bg-card p-4">{cabecalho}</article>

  return (
    // scroll-mt: o cronômetro fica preso no topo e cobriria o título.
    <article ref={cartao} className="scroll-mt-60 rounded-2xl bg-card lg:scroll-mt-80">
      <button
        onClick={() => (aberta ? setAberta(false) : abrir())}
        aria-expanded={aberta}
        aria-controls={idTexto}
        className="block w-full rounded-2xl p-4 text-left hover:bg-cardalt/40"
      >
        {cabecalho}
        <span className="mt-2 block text-sm font-semibold text-accent">
          {aberta ? 'Fechar ▴' : 'Ler notícia ▾'}
        </span>
      </button>
      <div id={idTexto} hidden={!aberta} className="px-4 pb-4">
        {erro ? (
          <p className="text-sm text-muted">
            {erro}{' '}
            <button onClick={abrir} className="min-h-11 font-semibold text-accent">
              Tentar de novo
            </button>
          </p>
        ) : !texto ? (
          <div role="status" aria-label="Carregando texto" className="h-24 animate-pulse rounded-xl bg-cardalt" />
        ) : (
          <>
            <div className="space-y-3 border-t border-white/10 pt-4 text-base leading-relaxed text-white/85">
              {texto.map((p, i) =>
                p.titulo ? (
                  <h4 key={i} className="pt-2 font-bold text-white">{p.texto}</h4>
                ) : (
                  <p key={i}>{p.texto}</p>
                ),
              )}
            </div>
            <button
              onClick={fecharNoFim}
              className="mt-4 min-h-11 w-full rounded-xl bg-cardalt text-sm font-semibold"
            >
              Fechar notícia
            </button>
          </>
        )}
      </div>
    </article>
  )
}

// Sem links, para o usuário não sair da tela do descanso.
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
        <CartaoNoticia key={n.id} n={n} />
      ))}
    </section>
  )
}
