import type { VercelRequest, VercelResponse } from '@vercel/node'
import { lerSessao } from './_auth.js'

// GET          -> Noticia[] (manchete e resumo)
// GET ?id=<id> -> { paragrafos } (texto completo, só da notícia aberta)
// Para ler durante o intervalo entre séries. Junta alguns feeds RSS em
// português e devolve só texto (sem link), para o usuário não sair da tela.

type Noticia = {
  id: string
  titulo: string
  resumo: string
  fonte: string
  publicadoEm: string | null
  temTexto: boolean // dá para abrir o texto completo
}

type Paragrafo = { texto: string; titulo?: boolean }

// O que fica no servidor: a notícia, o endereço dela e o texto (quando já
// veio no feed ou já foi buscado).
type Item = { noticia: Noticia; url: string; paragrafos: Paragrafo[] | null }

const FEEDS = [
  { fonte: 'g1', url: 'https://g1.globo.com/rss/g1/' },
  { fonte: 'ge', url: 'https://ge.globo.com/rss/ge/' },
  { fonte: 'BBC Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml' },
]

const MAX_POR_FEED = 25
const MIN_TEXTO = 300 // menos que isso não acrescenta nada ao resumo
const MAX_TOTAL = 60
const CACHE_MS = 15 * 60 * 1000

// Cache em memória da instância (o CDN também guarda, via Cache-Control).
// "itens" guarda o feed inteiro, para que uma notícia que saiu da lista ainda abra.
let cache: { em: number; lista: Noticia[]; itens: Map<string, Item> } | null = null

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodificar(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : m
    }
    return ENTIDADES[e.toLowerCase()] ?? m
  })
}

// Conteúdo de uma tag, sem CDATA, sem HTML e com espaços normalizados.
function campo(item: string, tag: string): string {
  const m = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  if (!m) return ''
  const bruto = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  return decodificar(bruto.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

// g1 e ge mandam o texto da matéria no <description>, um parágrafo por linha.
const RUIDO = /^(reprodução|divulgação|arquivo pessoal|foto:|vídeos?:|leia também|leia mais)/i

function textoDoFeed(item: string): Paragrafo[] | null {
  const m = item.match(/<description>([\s\S]*?)<\/description>/i)
  if (!m) return null
  const linhas = decodificar(
    m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '\n'),
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    // Créditos de foto e chamadas para outras páginas (linhas curtas).
    .filter((l) => l && !(l.length < 100 && RUIDO.test(l)))
  const total = linhas.reduce((n, l) => n + l.length, 0)
  return total >= MIN_TEXTO ? linhas.map((texto) => ({ texto })) : null
}

// A BBC só manda o resumo no feed; o texto vem do JSON embutido na página.
const ARTIGO_BBC = /^https:\/\/www\.bbc\.(com|co\.uk)\/portuguese\/articles\//

type Bloco = { type?: string; model?: { text?: string; blocks?: Bloco[] } }

function textoDaBbc(html: string): Paragrafo[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) return []
  const blocos: Bloco[] =
    JSON.parse(m[1])?.props?.pageProps?.pageData?.content?.model?.blocks ?? []
  const out: Paragrafo[] = []
  const coletar = (b: Bloco, titulo: boolean) => {
    if (b.type === 'paragraph') {
      const texto = (b.model?.text ?? '').replace(/\s+/g, ' ').trim()
      if (texto) out.push(titulo ? { texto, titulo } : { texto })
      return
    }
    for (const f of b.model?.blocks ?? []) coletar(f, titulo)
  }
  // Só texto e intertítulos: fora legendas, anúncios e links relacionados.
  for (const b of blocos) {
    if (b.type === 'text') coletar(b, false)
    else if (b.type === 'subheadline') coletar(b, true)
  }
  return out
}

async function abrir(item: Item): Promise<Paragrafo[]> {
  if (item.paragrafos) return item.paragrafos
  const r = await fetch(item.url, {
    headers: { 'User-Agent': 'FitAI/1.0 (+rss)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const paragrafos = textoDaBbc(await r.text())
  if (!paragrafos.length) throw new Error('Página sem texto reconhecido.')
  item.paragrafos = paragrafos
  return paragrafos
}

function lerFeed(xml: string, fonte: string): Item[] {
  const itens = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []
  const out: Item[] = []
  for (const item of itens) {
    const titulo = campo(item, 'title')
    if (!titulo) continue
    const resumo = campo(item, 'atom:subtitle') || campo(item, 'description')
    const data = campo(item, 'pubDate')
    const t = data ? Date.parse(data) : NaN
    const guid = campo(item, 'guid') || campo(item, 'link') || titulo
    const url = campo(item, 'link')
    const paragrafos = textoDoFeed(item)
    out.push({
      noticia: {
        id: `${fonte}:${guid}`,
        titulo,
        resumo: resumo.length > 400 ? `${resumo.slice(0, 397)}…` : resumo,
        fonte,
        publicadoEm: Number.isNaN(t) ? null : new Date(t).toISOString(),
        temTexto: !!paragrafos || ARTIGO_BBC.test(url),
      },
      url,
      paragrafos,
    })
  }
  return out
}

async function buscar(): Promise<{ lista: Noticia[]; itens: Map<string, Item> }> {
  const resultados = await Promise.allSettled(
    FEEDS.map(async (f) => {
      const r = await fetch(f.url, {
        headers: { 'User-Agent': 'FitAI/1.0 (+rss)' },
        signal: AbortSignal.timeout(8000),
      })
      if (!r.ok) throw new Error(`${f.fonte}: HTTP ${r.status}`)
      return lerFeed(await r.text(), f.fonte)
    }),
  )
  const feeds = resultados.map((r) => (r.status === 'fulfilled' ? r.value : []))
  const todas = feeds.flatMap((f) => f.slice(0, MAX_POR_FEED).map((i) => i.noticia))
  // Mais recentes primeiro; sem data vão para o fim.
  todas.sort((a, b) => (b.publicadoEm ?? '').localeCompare(a.publicadoEm ?? ''))
  return {
    lista: todas.slice(0, MAX_TOTAL),
    itens: new Map(feeds.flat().map((i) => [i.noticia.id, i])),
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }
  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  if (!cache || Date.now() - cache.em > CACHE_MS) {
    const novas = await buscar()
    if (novas.lista.length > 0) cache = { em: Date.now(), ...novas }
    else if (!cache) {
      res.status(502).json({ error: 'Não foi possível carregar as notícias.' })
      return
    }
  }

  const id = req.query?.id
  if (id !== undefined) {
    // O endereço vem sempre do feed, nunca do cliente.
    const item = cache.itens.get(String(id))
    if (!item?.noticia.temTexto) {
      res.status(404).json({ error: 'Texto não disponível para esta notícia.' })
      return
    }
    try {
      const paragrafos = await abrir(item)
      res.setHeader('Cache-Control', 'private, max-age=600')
      res.status(200).json({ paragrafos })
    } catch {
      res.status(502).json({ error: 'Não foi possível carregar o texto da notícia.' })
    }
    return
  }

  res.setHeader('Cache-Control', 'private, max-age=600')
  res.status(200).json(cache.lista)
}
