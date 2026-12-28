// Registro do consumo de IA por usuário (tabela ai_usage).
import type Anthropic from '@anthropic-ai/sdk'
import { sql } from './_db.js'
import { MODEL } from './_core.js'
import { garantirTabelas } from './_schema.js'
import type { OperacaoIA } from '../src/types'

// US$ por milhão de tokens. Trocar o MODEL sem pôr o preço aqui não compila.
// cacheEscrita = 1,25x a entrada (cache de 5 min); cacheLeitura = 0,1x.
const PRECOS: Record<
  typeof MODEL,
  { entrada: number; saida: number; cacheEscrita: number; cacheLeitura: number }
> = {
  'claude-sonnet-4-6': { entrada: 3, saida: 15, cacheEscrita: 3.75, cacheLeitura: 0.3 },
}

export function custoUsd(u: Anthropic.Usage): number {
  const p = PRECOS[MODEL]
  return (
    (u.input_tokens * p.entrada +
      u.output_tokens * p.saida +
      (u.cache_creation_input_tokens ?? 0) * p.cacheEscrita +
      (u.cache_read_input_tokens ?? 0) * p.cacheLeitura) /
    1_000_000
  )
}

// Chamar logo após a resposta, antes de interpretá-la: a chamada é cobrada
// mesmo que o conteúdo não sirva. Falha no registro não derruba a operação.
export async function registrarUso(
  userId: string,
  operacao: OperacaoIA,
  u: Anthropic.Usage,
): Promise<void> {
  try {
    await garantirTabelas()
    await sql`
      insert into ai_usage (user_id, operacao, modelo, tokens_entrada, tokens_saida,
        tokens_cache_escrita, tokens_cache_leitura, custo_usd)
      values (${userId}, ${operacao}, ${MODEL}, ${u.input_tokens}, ${u.output_tokens},
        ${u.cache_creation_input_tokens ?? 0}, ${u.cache_read_input_tokens ?? 0},
        ${custoUsd(u)})`
  } catch (e) {
    console.error('Falha ao registrar uso de IA:', e)
  }
}
