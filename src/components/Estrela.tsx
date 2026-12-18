import type { Nivel } from '../lib/datas'
import { NOME_NIVEL } from '../lib/datas'

const COR: Record<Nivel, { fill: string; stroke: string }> = {
  ouro: { fill: '#F5C542', stroke: '#B8860B' },
  prata: { fill: '#D4D8DE', stroke: '#8A9099' },
  bronze: { fill: '#D08A4E', stroke: '#8B5A2B' },
}

// Estrela de recompensa. Sem nível = contorno apagado (semana sem estrela).
export default function Estrela({
  nivel,
  size = 20,
  className = '',
}: {
  nivel: Nivel | null
  size?: number
  className?: string
}) {
  const c = nivel ? COR[nivel] : null
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label={nivel ? NOME_NIVEL[nivel] : 'Sem estrela'}
    >
      <path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"
        fill={c ? c.fill : 'none'}
        stroke={c ? c.stroke : 'rgba(255,255,255,0.15)'}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </svg>
  )
}
