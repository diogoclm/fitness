import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { criarToken, getTokens, revogarToken } from '../lib/api'
import type { TokenApi } from '../types'

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function Codigo({ children }: { children: string }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl bg-bg p-3 pr-16 text-[12px] leading-relaxed text-white/90 ring-1 ring-white/10">
        {children}
      </pre>
      <button
        onClick={() => {
          void navigator.clipboard.writeText(children).then(() => {
            setCopiado(true)
            setTimeout(() => setCopiado(false), 1500)
          })
        }}
        className="absolute right-2 top-2 rounded-md bg-cardalt px-2 py-1 text-[11px] text-muted active:scale-95"
      >
        {copiado ? 'copiado' : 'copiar'}
      </button>
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-2xl bg-card p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between font-bold">
        {titulo}
        <span className="text-muted transition group-open:rotate-180">▾</span>
      </summary>
      <div className="mt-3 space-y-3 text-sm text-white/85">{children}</div>
    </details>
  )
}

export default function ApiIntegracoes() {
  const navigate = useNavigate()
  const [tokens, setTokens] = useState<TokenApi[] | null>(null)
  const [nome, setNome] = useState('')
  const [novo, setNovo] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    getTokens()
      .then(setTokens)
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar.'))
  }, [])

  async function criar(e: React.FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setErro('')
    try {
      const { token, ...t } = await criarToken(nome)
      setTokens((l) => [t, ...(l ?? [])])
      setNovo(token)
      setNome('')
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao criar.')
    } finally {
      setOcupado(false)
    }
  }

  async function revogar(t: TokenApi) {
    if (!confirm(`Revogar o token "${t.nome}"? O que usa ele vai parar de funcionar.`)) return
    try {
      await revogarToken(t.id)
      setTokens((l) => l?.filter((x) => x.id !== t.id) ?? null)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao revogar.')
    }
  }

  const base = `${location.origin}/api/v1`
  const tk = novo ?? 'fit_SEU_TOKEN'

  return (
    <div className="px-5 py-8">
      <header className="mb-2 flex items-center gap-3">
        <button onClick={() => navigate('/perfil')} className="text-sm text-muted">
          ← Perfil
        </button>
        <h1 className="text-2xl font-extrabold">API</h1>
      </header>
      <p className="mb-6 text-sm text-muted">
        Envie treinos e fichas para a sua conta a partir de scripts, planilhas ou outros
        apps. Cada token dá acesso só à sua conta.
      </p>

      {/* Tokens */}
      <section className="mb-6 rounded-2xl bg-card p-4">
        <h2 className="mb-3 font-bold">Seus tokens</h2>
        <form onSubmit={criar} className="mb-3 flex gap-2">
          <input
            className="min-h-11 min-w-0 flex-1 rounded-xl bg-cardalt px-3 text-base outline-none ring-1 ring-white/10 focus:ring-accent"
            placeholder='Nome (ex.: "Planilha")'
            maxLength={60}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
          />
          <button
            disabled={ocupado}
            className="shrink-0 rounded-xl bg-accent px-4 font-bold text-bg disabled:opacity-50 active:scale-95"
          >
            Criar
          </button>
        </form>

        {novo && (
          <div className="mb-3 rounded-xl bg-accent/10 p-3 ring-1 ring-accent/40">
            <p className="mb-2 text-xs font-medium text-accent">
              Copie agora — este token não será mostrado de novo. Guarde como uma senha.
            </p>
            <Codigo>{novo}</Codigo>
          </div>
        )}

        {erro && <p className="mb-2 text-sm text-red-400">{erro}</p>}
        {!tokens && !erro && <p className="text-sm text-muted">Carregando…</p>}
        {tokens?.length === 0 && (
          <p className="text-sm text-muted">Nenhum token ainda.</p>
        )}
        <ul className="divide-y divide-white/5">
          {tokens?.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.nome}</p>
                <p className="text-[11px] text-muted">
                  <span className="font-mono">{t.prefixo}…</span> · criado {fmt(t.criadoEm)} ·{' '}
                  {t.ultimoUso ? `usado ${fmt(t.ultimoUso)}` : 'nunca usado'}
                </p>
              </div>
              <button
                onClick={() => void revogar(t)}
                className="shrink-0 rounded-lg px-2 py-1 text-sm text-red-400 ring-1 ring-red-400/30 active:scale-95"
              >
                Revogar
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Documentação */}
      <h2 className="mb-3 font-bold">Como usar</h2>
      <div className="space-y-3">
        <Secao titulo="Autenticação">
          <p>
            Mande o token no cabeçalho <code className="text-accent">Authorization</code> de
            toda requisição. Limite: 60 requisições por minuto por token.
          </p>
          <Codigo>{`curl ${base}/me \\
  -H "Authorization: Bearer ${tk}"`}</Codigo>
        </Secao>

        <Secao titulo="Lançar treinos">
          <p>
            Um treino, uma lista (até 500) ou <code>{'{ "sessoes": [...] }'}</code>. Campos:{' '}
            <code>data</code> (ISO 8601, com fuso), <code>fichaNome</code>,{' '}
            <code>duracaoSeg</code> (opcional) e <code>externalId</code> (opcional: com ele,
            reenviar o mesmo treino não duplica).
          </p>
          <Codigo>{`curl -X POST ${base}/sessions \\
  -H "Authorization: Bearer ${tk}" \\
  -H "Content-Type: application/json" \\
  -d '[
    {"data": "2025-03-14T07:30:00-03:00", "fichaNome": "Ficha A - Peito",
     "duracaoSeg": 3600, "externalId": "planilha-42"},
    {"data": "2025-03-15T18:00:00-03:00", "fichaNome": "Corrida 5 km",
     "duracaoSeg": 1800, "externalId": "planilha-43"}
  ]'`}</Codigo>
          <p className="text-xs text-muted">
            Resposta: <code>{'{ "criadas": 2, "combinadas": 0, "ignoradas": 0, "ids": [...] }'}</code>.
            Treinos enviados pela API contam no calendário, nas metas e nas estrelas, mas
            não nos desafios.
          </p>
        </Secao>

        <Secao titulo="Listar e apagar treinos">
          <Codigo>{`curl "${base}/sessions?de=2025-01-01&ate=2025-12-31&limite=200" \\
  -H "Authorization: Bearer ${tk}"

curl -X DELETE ${base}/sessions/ID_DO_TREINO \\
  -H "Authorization: Bearer ${tk}"`}</Codigo>
        </Secao>

        <Secao titulo="Importar fichas antigas">
          <p>
            Mande o <code>texto</code> da ficha como estiver (a IA organiza) ou as{' '}
            <code>fichas</code> já estruturadas. Use <code>"ativar": true</code> para virar
            o plano atual; sem isso vai para os planos anteriores.
          </p>
          <Codigo>{`curl -X POST ${base}/plans \\
  -H "Authorization: Bearer ${tk}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "texto": "Treino A: Supino reto 4x10, Crucifixo 3x12\\nTreino B: Puxada 4x10, Remada 3x12",
    "geradoEm": "2024-08-01",
    "semanas": 8
  }'`}</Codigo>
          <Codigo>{`{
  "fichas": [
    { "nome": "Ficha A - Peito", "foco": "Peito e tríceps",
      "exercicios": [
        { "nome": "Supino reto", "series": 4, "repeticoes": "10", "dica": "" }
      ] }
  ],
  "ativar": false
}`}</Codigo>
          <p className="text-xs text-muted">
            <code>GET {base}/plans</code> devolve o plano atual e os anteriores.
          </p>
        </Secao>

        <Secao titulo="Estatísticas">
          <p>Dias de treino na semana, no mês e no ano, estrelas do ano e suas metas.</p>
          <Codigo>{`curl ${base}/stats \\
  -H "Authorization: Bearer ${tk}"`}</Codigo>
        </Secao>
      </div>
    </div>
  )
}
