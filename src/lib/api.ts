import type {
  AdminDetalhe,
  AdminUsuario,
  AuthUser,
  Ficha,
  TokenApi,
  DesafioDetalhe,
  DesafioResumo,
  MetaPeriodo,
  ImagensExercicios,
  ResultadoGeracao,
  ResultadoMontagem,
  Plano,
  PlanoArquivado,
  Sessao,
  User,
} from '../types'

// Disparado quando uma chamada retorna 401 — o AuthProvider escuta e desloga.
export const onNaoAutenticado = new EventTarget()

async function req<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch {
    throw new Error('Falha de conexão com o servidor. Tente novamente.')
  }

  if (res.status === 401) {
    onNaoAutenticado.dispatchEvent(new Event('logout'))
    throw new Error('Sessão expirada. Entre novamente.')
  }

  if (!res.ok) {
    let msg = `Erro ${res.status}.`
    try {
      const data = (await res.json()) as { error?: string }
      if (data.error) msg = data.error
    } catch {
      // sem corpo JSON — mantém mensagem padrão
    }
    throw new Error(msg)
  }

  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

// ---- Auth ----
export const register = (email: string, senha: string) =>
  req<AuthUser>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  })

export const login = (email: string, senha: string) =>
  req<AuthUser>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  })

export const logout = () => req<{ ok: true }>('/api/auth/logout', { method: 'POST' })

export const me = () => req<AuthUser>('/api/auth/me')

// ---- Administração (só contas admin) ----
export const getUsuarios = () => req<AdminUsuario[]>('/api/auth/admin')
export const getUsuario = (id: string) =>
  req<AdminDetalhe>(`/api/auth/admin?id=${encodeURIComponent(id)}`)
export const editarUsuario = (
  id: string,
  dados: { email?: string; senha?: string; perfil?: User },
) =>
  req<{ ok: true }>(`/api/auth/admin?id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(dados),
  })

// ---- Dados ----
export const getProfile = () => req<User | null>('/api/profile')
export const saveProfile = (p: User) =>
  req<{ ok: true }>('/api/profile', { method: 'PUT', body: JSON.stringify(p) })

export const getPlan = () => req<Plano | null>('/api/plan')
export const savePlan = (p: Plano) =>
  req<{ ok: true }>('/api/plan', { method: 'PUT', body: JSON.stringify(p) })
export const getPlanHistory = () =>
  req<PlanoArquivado[]>('/api/plan-history')
// Importar plano antigo: texto livre -> fichas (prévia, via Claude) e salvar.
export const converterTextoEmFichas = (texto: string) =>
  req<{ fichas: Ficha[] }>('/api/plan-history', {
    method: 'POST',
    body: JSON.stringify({ acao: 'converter', texto }),
  })
export const importarPlanoAntigo = (p: {
  fichas: Ficha[]
  geradoEm: string
  semanas: number
  ativar: boolean
}) =>
  req<{ plano: Plano; ativado: boolean }>('/api/plan-history', {
    method: 'POST',
    body: JSON.stringify({ acao: 'importar', ...p }),
  })

export const getSessions = () => req<Sessao[]>('/api/sessions')
export const addSession = (s: Sessao) =>
  req<{ ok: true }>('/api/sessions', { method: 'POST', body: JSON.stringify(s) })
export const deleteSession = (id: string) =>
  req<{ ok: true }>(`/api/sessions?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
export const clearSessions = () =>
  req<{ ok: true }>('/api/sessions', { method: 'DELETE' })

// ---- Tokens da API pública ----
export const getTokens = () => req<TokenApi[]>('/api/tokens')
export const criarToken = (nome: string) =>
  req<TokenApi & { token: string }>('/api/tokens', {
    method: 'POST',
    body: JSON.stringify({ nome }),
  })
export const revogarToken = (id: string) =>
  req<{ ok: true }>(`/api/tokens?id=${encodeURIComponent(id)}`, { method: 'DELETE' })

// ---- Metas ----
export const getMetas = () => req<MetaPeriodo[]>('/api/goals')
export const saveMetas = (m: MetaPeriodo[]) =>
  req<MetaPeriodo[]>('/api/goals', { method: 'PUT', body: JSON.stringify(m) })

// ---- Desafios ----
// localStorage: código de convite guardado enquanto a pessoa faz login/cadastro.
export const CONVITE_PENDENTE = 'fitai_convite'

export const getDesafios = () => req<DesafioResumo[]>('/api/challenges')
export const getDesafio = (id: string) =>
  req<DesafioDetalhe>(`/api/challenges?id=${encodeURIComponent(id)}`)
const acaoDesafio = <T>(body: Record<string, string>) =>
  req<T>('/api/challenges', { method: 'POST', body: JSON.stringify(body) })
export const criarDesafio = (nome: string, inicio: string, fim: string) =>
  acaoDesafio<{ id: string }>({ acao: 'criar', nome, inicio, fim })
export const entrarDesafio = (codigo: string) =>
  acaoDesafio<{ id: string }>({ acao: 'entrar', codigo })
export const sairDesafio = (id: string) =>
  acaoDesafio<{ ok: true }>({ acao: 'sair', id })
export const excluirDesafio = (id: string) =>
  acaoDesafio<{ ok: true }>({ acao: 'excluir', id })

// Fotos dos exercícios (free-exercise-db), escolhidas pela Claude e cacheadas.
export const getImagensExercicios = (nomes: string[]) =>
  req<ImagensExercicios>('/api/imagens-exercicios', {
    method: 'POST',
    body: JSON.stringify({ nomes }),
  })

// Gera o plano em duas etapas (perfil é lido do servidor): o técnico monta as
// fichas e o médico do esporte revisa. O plano só é salvo depois da revisão.
const etapaPlano = <T>(etapa: 'montar' | 'revisar') =>
  req<T>('/api/gerar-plano', { method: 'POST', body: JSON.stringify({ etapa }) })
export const montarPlano = () => etapaPlano<ResultadoMontagem>('montar')
export const revisarPlano = () => etapaPlano<ResultadoGeracao>('revisar')

// ---- Notícias (lidas durante o intervalo) ----
export type Noticia = {
  id: string
  titulo: string
  resumo: string
  fonte: string
  publicadoEm: string | null
  temTexto: boolean
}
export type ParagrafoNoticia = { texto: string; titulo?: boolean }
export const getNoticias = () => req<Noticia[]>('/api/noticias')
export const getTextoNoticia = (id: string) =>
  req<{ paragrafos: ParagrafoNoticia[] }>(`/api/noticias?id=${encodeURIComponent(id)}`)
