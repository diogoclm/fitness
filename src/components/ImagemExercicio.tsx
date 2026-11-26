import { useEffect, useState } from 'react'

interface Props {
  // undefined = carregando · null/[] = sem foto · string[] = fotos
  urls: string[] | null | undefined
  nome: string
  className?: string
  // Alterna entre as fotos (posição inicial/final) para mostrar o movimento.
  animar?: boolean
  // Mostra um quadro neutro quando não há foto (mantém o alinhamento em listas).
  placeholder?: boolean
}

export default function ImagemExercicio({
  urls,
  nome,
  className = '',
  animar = false,
  placeholder = false,
}: Props) {
  const [idx, setIdx] = useState(0)
  const [erro, setErro] = useState(false)

  const fotos = urls ?? []
  const total = erro ? 0 : fotos.length

  // Alterna as fotos a cada 1,2s quando há mais de uma.
  useEffect(() => {
    setIdx(0)
    setErro(false)
    if (!animar || fotos.length < 2) return
    const id = setInterval(() => setIdx((i) => (i + 1) % fotos.length), 1200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animar, fotos.join('|')])

  const base = `overflow-hidden rounded-xl ${className}`

  if (urls === undefined) {
    return <div className={`${base} animate-pulse bg-cardalt`} aria-hidden />
  }

  if (total === 0) {
    if (!placeholder) return null
    return (
      <div
        className={`${base} flex items-center justify-center bg-cardalt text-xl opacity-40`}
        aria-hidden
      >
        🏋️
      </div>
    )
  }

  return (
    <div className={`${base} bg-cardalt`}>
      <img
        src={fotos[idx]}
        alt={nome}
        loading="lazy"
        onError={() => setErro(true)}
        className="size-full object-cover"
      />
      {/* Pré-carrega as outras fotos para a alternância não piscar. */}
      {animar &&
        fotos
          .filter((_, i) => i !== idx)
          .map((u) => <link key={u} rel="preload" as="image" href={u} />)}
    </div>
  )
}
