import type { VercelRequest, VercelResponse } from '@vercel/node'
import { lerSessao } from './_auth.js'

// GET -> Noticia[]
// Manchetes para ler durante o intervalo entre séries. Junta alguns feeds RSS
// em português e devolve só texto (sem link), para o usuário não sair da tela.

type Noticia = {
  id: string
  titulo: string
  resumo: string
  fonte: string
  publicadoEm: string | null
}

const FEEDS = [
  { fonte: 'g1', url: 'https://g1.globo.com/rss/g1/' },
  { fonte: 'ge', url: 'https://ge.globo.com/rss/ge/' },
  { fonte: 'BBC Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml' },
]

const MAX_POR_FEED = 25
const MAX_TOTAL = 60
const CACHE_MS = 15 * 60 * 1000

// Cache em memória da instância (o CDN também guarda, via Cache-Control).
let cache: { em: number; itens: Noticia[] } | null = null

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

function lerFeed(xml: string, fonte: string): Noticia[] {
  const itens = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []
  const out: Noticia[] = []
  for (const item of itens.slice(0, MAX_POR_FEED)) {
    const titulo = campo(item, 'title')
    if (!titulo) continue
    const resumo = campo(item, 'atom:subtitle') || campo(item, 'description')
    const data = campo(item, 'pubDate')
    const t = data ? Date.parse(data) : NaN
    const guid = campo(item, 'guid') || campo(item, 'link') || titulo
    out.push({
      id: `${fonte}:${guid}`,
      titulo,
      resumo: resumo.length > 400 ? `${resumo.slice(0, 397)}…` : resumo,
      fonte,
      publicadoEm: Number.isNaN(t) ? null : new Date(t).toISOString(),
    })
  }
  return out
}

async function buscar(): Promise<Noticia[]> {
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
  const todas = resultados.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  // Mais recentes primeiro; sem data vão para o fim.
  todas.sort((a, b) => (b.publicadoEm ?? '').localeCompare(a.publicadoEm ?? ''))
  return todas.slice(0, MAX_TOTAL)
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
    const itens = await buscar()
    if (itens.length > 0) cache = { em: Date.now(), itens }
    else if (!cache) {
      res.status(502).json({ error: 'Não foi possível carregar as notícias.' })
      return
    }
  }

  res.setHeader('Cache-Control', 'private, max-age=600')
  res.status(200).json(cache.itens)
}
