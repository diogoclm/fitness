import { useEffect, useMemo, useState } from 'react'
import type { Ficha, ImagensExercicios } from '../types'
import { getImagensExercicios } from '../lib/api'

// Cache em memória (vive enquanto a aba estiver aberta): navegar entre
// Plano e Treino não refaz a busca.
const cache = new Map<string, string[] | null>()

function doCache(nomes: string[]): ImagensExercicios {
  const out: ImagensExercicios = {}
  for (const n of nomes) if (cache.has(n)) out[n] = cache.get(n)!
  return out
}

// Fotos dos exercícios das fichas. No mapa devolvido:
//   ausente  -> ainda carregando
//   null     -> não há foto para esse exercício
//   string[] -> URLs das fotos
export function useImagensExercicios(
  fichas: Ficha[] | null | undefined,
): ImagensExercicios {
  const chave =
    fichas?.flatMap((f) => f.exercicios.map((e) => e.nome.trim())).join('\u0000') ??
    ''
  const nomes = useMemo(
    () => Array.from(new Set(chave ? chave.split('\u0000') : [])).filter(Boolean),
    [chave],
  )

  const [mapa, setMapa] = useState<ImagensExercicios>(() => doCache(nomes))

  useEffect(() => {
    const faltam = nomes.filter((n) => !cache.has(n))
    if (faltam.length === 0) {
      setMapa(doCache(nomes))
      return
    }
    let ativo = true
    getImagensExercicios(faltam)
      .then((res) => {
        for (const n of faltam) cache.set(n, res[n] ?? null)
        if (ativo) setMapa(doCache(nomes))
      })
      .catch(() => {
        // Falhou: mostra sem foto agora, mas não cacheia, para tentar de novo
        // na próxima vez que a tela abrir.
        if (!ativo) return
        const semFoto: ImagensExercicios = {}
        for (const n of faltam) semFoto[n] = null
        setMapa({ ...doCache(nomes), ...semFoto })
      })
    return () => {
      ativo = false
    }
  }, [nomes])

  return mapa
}
