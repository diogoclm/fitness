// Custos pequenos (frações de centavo) ainda precisam aparecer.
export function fmtUsd(v: number): string {
  const casas = v > 0 && v < 0.1 ? 4 : 2
  return `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`
}
