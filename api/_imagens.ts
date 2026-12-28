// Imagens dos exercícios: casa o nome em português gerado pela Claude com um
// exercício do free-exercise-db (fotos de domínio público, posição inicial e
// final). A escolha é feita pela Claude uma vez por nome e fica em cache na
// tabela exercise_images.
import Anthropic from '@anthropic-ai/sdk'
import { CATALOGO } from './_catalogo-exercicios.js'
import { MODEL } from './_core.js'
import { registrarUso } from './_uso.js'

const CDN = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises'

const porId = new Map(CATALOGO.map((e) => [e.id, e]))

// Chave de cache: minúsculas, sem acentos, espaços colapsados.
export function normalizarNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// URLs das fotos de um exercício do catálogo (null se não houver).
export function urlsImagens(id: string | null | undefined): string[] | null {
  if (!id) return null
  const e = porId.get(id)
  if (!e || e.imagens === 0) return null
  return Array.from({ length: e.imagens }, (_, i) => `${CDN}/${e.id}/${i}.jpg`)
}

const CATALOGO_TEXTO = CATALOGO.map(
  (e) => `${e.id} | ${e.nome} | ${e.equipamento || '-'} | ${e.musculos.join(', ')}`,
).join('\n')

const SYSTEM = `Você casa nomes de exercícios de musculação em português do Brasil com um
catálogo de exercícios em inglês. Para cada nome recebido, devolva o id do exercício do
catálogo que corresponde ao MESMO movimento, com o mesmo grupo muscular principal e
equipamento equivalente (halteres = dumbbell, barra = barbell, polia/pulley/cabo/cross =
cable, máquina/cadeira = machine, kettlebell = kettlebells, peso do corpo = body only,
bola suíça = exercise ball, elástico/faixa = bands, barra W = e-z curl bar).
Detalhes entre parênteses ou adjetivos como "unilateral", "pegada neutra", "no Bosu",
"na escada sueca" descrevem variações: se não houver a variação exata, escolha a versão
base do mesmo movimento. Prefira um exercício muito parecido a nenhum, mas se não existir
nada do mesmo movimento no catálogo, devolva id vazio ("").
Devolva exatamente um resultado por nome recebido, repetindo o nome exatamente como veio.
Use somente ids que existam no catálogo.`

const schema = {
  type: 'object',
  properties: {
    resultados: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nome: { type: 'string' },
          id: { type: 'string' },
        },
        required: ['nome', 'id'],
        additionalProperties: false,
      },
    },
  },
  required: ['resultados'],
  additionalProperties: false,
} as const

// Para cada nome, o id do catálogo escolhido pela Claude (ou null).
// O Map é indexado pelo nome normalizado.
export async function casarExercicios(
  nomes: string[],
  apiKey: string,
  userId: string,
): Promise<Map<string, string | null>> {
  const client = new Anthropic({ apiKey })

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: [
      { type: 'text', text: SYSTEM },
      {
        type: 'text',
        text: `Catálogo (id | nome | equipamento | músculos):\n${CATALOGO_TEXTO}`,
        // O catálogo é grande e idêntico em toda chamada: fica em cache.
        cache_control: { type: 'ephemeral' },
      },
    ],
    messages: [
      {
        role: 'user',
        content: `Exercícios para casar:\n${nomes.map((n) => `- ${n}`).join('\n')}`,
      },
    ],
    output_config: { format: { type: 'json_schema', schema } },
  })
  await registrarUso(userId, 'fotos', response.usage)

  const bloco = response.content.find((b) => b.type === 'text')
  if (!bloco || bloco.type !== 'text') {
    throw new Error('Resposta inesperada da Claude (sem texto).')
  }
  const dados = JSON.parse(bloco.text) as {
    resultados: { nome: string; id: string }[]
  }

  const resultado = new Map<string, string | null>()
  for (const nome of nomes) resultado.set(normalizarNome(nome), null)
  for (const r of dados.resultados ?? []) {
    const chave = normalizarNome(r.nome)
    if (!resultado.has(chave)) continue
    resultado.set(chave, porId.has(r.id) ? r.id : null)
  }
  return resultado
}
