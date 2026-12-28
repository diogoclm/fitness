// Base científica dos agentes que montam e revisam as fichas. Cada item traz só
// o que o estudo conclui; os agentes citam pelo id, e o endereço vem daqui (a
// IA nunca escreve referências). Conferido no PubMed/PMC em dezembro de 2026.
import type { FontePlano } from '../src/types'

interface Evidencia extends FontePlano {
  achado: string
}

const doi = (d: string) => `https://doi.org/${d}`

export const EVIDENCIAS_TREINO = {
  acsm2026: {
    texto: 'Currier et al., 2026 — posicionamento do ACSM sobre treino de força (Med Sci Sports Exerc)',
    url: doi('10.1249/MSS.0000000000003897'),
    achado:
      'Revisão de 137 revisões sistemáticas em adultos saudáveis. Força: cargas altas (≥80% de 1RM), amplitude completa, 2-3 séries, exercício no início da sessão, ≥2 sessões por semana. Hipertrofia: volume maior (≥10 séries semanais por grupo muscular). Potência: 30-70% de 1RM com fase concêntrica rápida. Falha muscular, tipo de equipamento (máquina ou peso livre), complexidade do exercício e periodização não mudaram os resultados de forma consistente.',
  },
  nunes2021: {
    texto: 'Nunes et al., 2021 — ordem dos exercícios, meta-análise (Eur J Sport Sci)',
    url: doi('10.1080/17461391.2020.1733672'),
    achado:
      'O ganho de força é maior nos exercícios feitos no começo da sessão. Para hipertrofia, começar por multiarticulares ou por monoarticulares dá resultado parecido.',
  },
  schoenfeld2017volume: {
    texto: 'Schoenfeld et al., 2017 — volume semanal e massa muscular, meta-análise (J Sports Sci)',
    url: doi('10.1080/02640414.2016.1210197'),
    achado: 'Relação dose-resposta: mais séries semanais por músculo, mais hipertrofia.',
  },
  pelland2026: {
    texto: 'Pelland et al., 2026 — dose-resposta de volume e frequência (Sports Med)',
    url: doi('10.1007/s40279-025-02344-w'),
    achado:
      'Força e hipertrofia crescem com o volume semanal, com retornos decrescentes. Séries indiretas (ex.: tríceps no supino) contam como meia série. A frequência ajuda a força; na hipertrofia o efeito dela é compatível com desprezível.',
  },
  schoenfeld2017carga: {
    texto: 'Schoenfeld et al., 2017 — cargas baixas e altas, meta-análise (J Strength Cond Res)',
    url: doi('10.1519/JSC.0000000000002200'),
    achado:
      'Força máxima melhora mais com cargas altas. A hipertrofia é semelhante numa faixa ampla de cargas, com séries levadas até a falha.',
  },
  refalo2023: {
    texto: 'Refalo et al., 2023 — proximidade da falha, meta-análise (Sports Med)',
    url: doi('10.1007/s40279-022-01784-y'),
    achado: 'Não há evidência de que treinar até a falha momentânea seja superior para hipertrofia.',
  },
  singer2024: {
    texto: 'Singer et al., 2024 — intervalo entre séries, meta-análise (Front Sports Act Living)',
    url: doi('10.3389/fspor.2024.1429789'),
    achado:
      'Pequeno benefício provável para hipertrofia com descanso acima de 60 s; sem diferença apreciável acima de 90 s.',
  },
  wewege2022: {
    texto: 'Wewege et al., 2022 — treino de força e gordura corporal, meta-análise (Sports Med)',
    url: doi('10.1007/s40279-021-01562-2'),
    achado:
      'Treino de força do corpo todo reduz o percentual de gordura (cerca de 1,5 ponto) em adultos saudáveis. O volume não se associou ao tamanho do efeito.',
  },
} satisfies Record<string, Evidencia>

export const EVIDENCIAS_SEGURANCA = {
  riebe2015: {
    texto: 'Riebe et al., 2015 — triagem de saúde antes do exercício, ACSM (Med Sci Sports Exerc)',
    url: doi('10.1249/MSS.0000000000000664'),
    achado:
      'Sinais ou sintomas sugestivos de doença cardiovascular, metabólica ou renal: interromper o exercício e buscar liberação médica. Doença conhecida sem sintomas: liberação médica antes de começar, se a pessoa não treina regularmente; quem já treina pode manter intensidade moderada e precisa de liberação para intensidade vigorosa. Idade ou fatores de risco isolados não exigem liberação.',
  },
  aha2023: {
    texto: 'Paluch et al., 2023 — treino de força com e sem doença cardiovascular, AHA (Circulation)',
    url: doi('10.1161/CIR.0000000000001189'),
    achado:
      'Treino de força é seguro e benéfico para a maioria. Tontura, falta de ar excessiva, dor ou pressão no peito e palpitações exigem parar e avaliação imediata. Hipertensão controlada: intensidade baixa a moderada com respiração correta. Retinopatia proliferativa ativa: alta intensidade contraindicada. Cardiomiopatia hipertrófica: evitar. Marca-passo ou desfibrilador: consultar o médico antes de treinar membros superiores. Neuropatia diabética: cautela.',
  },
  kolber2014: {
    texto: 'Kolber et al., 2014 — impacto no ombro em praticantes de musculação (J Strength Cond Res)',
    url: doi('10.1519/JSC.0000000000000250'),
    achado:
      'Elevação lateral e remada alta acima de 90° se associaram a sinais de impacto subacromial. Fortalecer rotadores externos se associou a menos sinais.',
  },
  lombar2021: {
    texto: 'George et al., 2021 — diretriz de dor lombar (J Orthop Sports Phys Ther)',
    url: doi('10.2519/jospt.2021.0304'),
    achado:
      'Dor lombar crônica: deve-se usar exercício, incluindo força e resistência do tronco, ativação específica, aeróbico e exercício geral. Com dor irradiada para a perna: ativação específica do tronco e controle de movimento. O repouso não é a recomendação.',
  },
  joelho2019: {
    texto: 'Willy et al., 2019 — diretriz de dor patelofemoral (J Orthop Sports Phys Ther)',
    url: doi('10.2519/jospt.2019.0302'),
    achado:
      'Combinar exercícios de quadril (posterior e lateral) e de quadríceps reduz a dor. Cadeia aberta e fechada são igualmente eficazes. Não há um programa único recomendado.',
  },
  fragala2019: {
    texto: 'Fragala et al., 2019 — treino de força para idosos, NSCA (J Strength Cond Res)',
    url: doi('10.1519/JSC.0000000000003230'),
    achado:
      'Treino de força é recomendado para idosos, inclusive com fragilidade, sarcopenia e doenças crônicas, com o programa adaptado à pessoa.',
  },
  lloyd2014: {
    texto: 'Lloyd et al., 2014 — consenso internacional sobre treino de força para jovens (Br J Sports Med)',
    url: doi('10.1136/bjsports-2013-092952'),
    achado: 'Posicionamento de referência sobre treino de força em crianças e adolescentes.',
  },
} satisfies Record<string, Evidencia>

const TODAS: Record<string, Evidencia> = { ...EVIDENCIAS_TREINO, ...EVIDENCIAS_SEGURANCA }

export const emTexto = (e: Record<string, Evidencia>): string =>
  Object.entries(e)
    .map(([id, v]) => `[${id}] ${v.achado}`)
    .join('\n')

// ids citados -> fontes para a tela (sem repetição; id desconhecido é ignorado).
export const fontesDe = (ids: string[]): FontePlano[] =>
  [...new Set(ids)].flatMap((id) =>
    Object.hasOwn(TODAS, id) ? [{ texto: TODAS[id].texto, url: TODAS[id].url }] : [],
  )
