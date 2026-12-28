import type { VercelRequest, VercelResponse } from '@vercel/node'
import { sql } from './_db.js'
import { lerSessao } from './_auth.js'
import { casarExercicios, normalizarNome, urlsImagens } from './_imagens.js'

// A primeira vez que um nome aparece, a Claude escolhe a foto (alguns segundos).
export const config = { maxDuration: 60 }

const MAX_NOMES = 100

// POST { nomes: string[] } -> { [nome]: string[] | null }
// Devolve as URLs das fotos de cada exercício (ou null quando não há foto
// equivalente no catálogo). Imagens são um extra: em caso de falha na
// escolha, devolve null em vez de erro, para a tela continuar funcionando.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' })
    return
  }

  const userId = await lerSessao(req)
  if (!userId) {
    res.status(401).json({ error: 'Não autenticado.' })
    return
  }

  const body = (req.body ?? {}) as { nomes?: unknown }
  const nomes = Array.isArray(body.nomes)
    ? body.nomes
        .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
        .slice(0, MAX_NOMES)
    : []
  if (nomes.length === 0) {
    res.status(200).json({})
    return
  }

  try {
    // chave normalizada -> um nome representativo (o primeiro que apareceu)
    const chaves = new Map<string, string>()
    for (const nome of nomes) {
      const chave = normalizarNome(nome)
      if (!chaves.has(chave)) chaves.set(chave, nome)
    }
    const lista = [...chaves.keys()]

    // 1) Cache no banco.
    const porChave = new Map<string, string | null>()
    const rows = await sql`
      select chave, exercicio_id from exercise_images
      where chave = any(${lista}::text[])`
    for (const r of rows) {
      porChave.set(r.chave as string, (r.exercicio_id as string | null) ?? null)
    }

    // 2) O que faltou, a Claude escolhe (e entra no cache, inclusive os "sem foto").
    const faltam = lista.filter((c) => !porChave.has(c))
    const apiKey = process.env.ANTHROPIC_API_KEY
    if (faltam.length > 0 && apiKey) {
      try {
        const nomesFaltam = faltam.map((c) => chaves.get(c)!)
        const casados = await casarExercicios(nomesFaltam, apiKey, userId)
        const ids = faltam.map((c) => casados.get(c) ?? null)
        faltam.forEach((c, i) => porChave.set(c, ids[i]))
        await sql`
          insert into exercise_images (chave, nome, exercicio_id)
          select * from unnest(${faltam}::text[], ${nomesFaltam}::text[], ${ids}::text[])
          on conflict (chave) do nothing`
      } catch (e) {
        console.error('Falha ao casar exercícios com o catálogo:', e)
      }
    }

    const out: Record<string, string[] | null> = {}
    for (const nome of nomes) {
      out[nome] = urlsImagens(porChave.get(normalizarNome(nome)))
    }
    res.status(200).json(out)
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : 'Erro ao buscar imagens.',
    })
  }
}
