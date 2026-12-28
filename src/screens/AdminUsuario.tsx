import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { editarUsuario, getUsuario } from '../lib/api'
import { fmtUsd } from '../lib/formato'
import type { AdminDetalhe, Meta, OperacaoIA, Sexo } from '../types'

const METAS: Meta[] = ['Emagrecimento', 'Hipertrofia', 'Condicionamento', 'Saúde geral']
const SEXOS: Sexo[] = ['Masculino', 'Feminino', 'Outro']
const OPERACOES: Record<OperacaoIA, string> = {
  'gerar-plano': 'Montar fichas',
  'revisao-medica': 'Revisão de segurança',
  'converter-ficha': 'Importar ficha em texto',
  fotos: 'Escolher fotos dos exercícios',
}
const campo =
  'mt-1.5 min-h-12 w-full rounded-xl bg-cardalt px-4 text-base text-white outline-none ring-1 ring-white/10 focus:ring-accent'
const rotulo = 'block text-sm font-medium text-muted'

const nomeMes = (m: string) =>
  new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

function Formulario({ u, aoSalvar }: { u: AdminDetalhe; aoSalvar: () => Promise<void> }) {
  const p = u.perfil
  const [email, setEmail] = useState(u.email)
  const [senha, setSenha] = useState('')
  const [f, setF] = useState({
    nome: p?.nome ?? '',
    idade: p ? String(p.idade) : '',
    peso: p ? String(p.peso) : '',
    altura: p ? String(p.altura) : '',
    sexo: p?.sexo ?? 'Masculino',
    meta: p?.meta ?? 'Hipertrofia',
    anamnese: p?.anamnese ?? '',
  })
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; msg: string } | null>(null)
  const muda =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setF((x) => ({ ...x, [k]: e.target.value }))

  // Conta sem perfil: só envia o perfil se o admin começou a preenchê-lo.
  const comPerfil = !!p || !!(f.nome.trim() || f.idade || f.peso || f.altura)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true)
    setAviso(null)
    try {
      await editarUsuario(u.id, {
        email,
        ...(senha ? { senha } : {}),
        ...(comPerfil
          ? {
              perfil: {
                nome: f.nome,
                idade: Number(f.idade),
                peso: Number(f.peso),
                altura: Number(f.altura),
                sexo: f.sexo as Sexo,
                meta: f.meta as Meta,
                anamnese: f.anamnese,
              },
            }
          : {}),
      })
      await aoSalvar()
      setSenha('')
      setAviso({ ok: true, msg: 'Alterações salvas.' })
    } catch (err) {
      setAviso({ ok: false, msg: err instanceof Error ? err.message : 'Erro ao salvar.' })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-4 rounded-2xl bg-card p-5">
      <h2 className="font-bold">Dados da conta</h2>
      <label className={rotulo}>
        E-mail
        <input className={campo} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className={rotulo}>
        Nova senha
        <input
          className={campo}
          type="password"
          autoComplete="new-password"
          minLength={8}
          placeholder="Deixe vazio para manter a atual"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
      </label>

      <h2 className="border-t border-white/10 pt-4 font-bold">Perfil</h2>
      {!p && <p className="text-sm text-muted">Esta pessoa ainda não preencheu o perfil.</p>}
      <label className={rotulo}>
        Nome
        <input className={campo} required={comPerfil} value={f.nome} onChange={muda('nome')} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className={rotulo}>
          Idade
          <input className={campo} type="number" min={1} max={120} required={comPerfil} value={f.idade} onChange={muda('idade')} />
        </label>
        <label className={rotulo}>
          Peso (kg)
          <input className={campo} type="number" step="any" min={20} max={500} required={comPerfil} value={f.peso} onChange={muda('peso')} />
        </label>
        <label className={rotulo}>
          Altura (cm)
          <input className={campo} type="number" min={50} max={260} required={comPerfil} value={f.altura} onChange={muda('altura')} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>
          Sexo
          <select className={campo} value={f.sexo} onChange={muda('sexo')}>
            {SEXOS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className={rotulo}>
          Meta
          <select className={campo} value={f.meta} onChange={muda('meta')}>
            {METAS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
      </div>
      <label className={rotulo}>
        Anamnese
        <textarea className={`${campo} min-h-24 py-3`} maxLength={5000} value={f.anamnese} onChange={muda('anamnese')} />
      </label>

      {aviso && (
        <p role="status" className={`text-sm ${aviso.ok ? 'text-accent' : 'text-red-400'}`}>
          {aviso.msg}
        </p>
      )}
      <button
        disabled={salvando}
        className="min-h-12 w-full rounded-xl bg-accent font-bold text-bg disabled:opacity-60 active:scale-[0.99]"
      >
        {salvando ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}

export default function AdminUsuario() {
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const { user, recarregarConta } = useAuth()
  const [u, setU] = useState<AdminDetalhe | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    getUsuario(id)
      .then(setU)
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar.'))
  }, [id])

  const total = u?.porOperacao.reduce((n, o) => n + o.custoUsd, 0) ?? 0

  return (
    <div className="px-5 py-8">
      <button onClick={() => navigate('/admin')} className="min-h-11 text-sm text-muted">
        ← Usuários
      </button>
      {erro && <p className="text-sm text-red-400">{erro}</p>}
      {!u && !erro && <p className="text-sm text-muted">Carregando…</p>}
      {u && (
        <>
          <h1 className="mb-6 break-words text-2xl font-extrabold">{u.perfil?.nome ?? u.email}</h1>

          <section className="mb-6 rounded-2xl bg-card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold">Gasto de IA</h2>
              <p className="text-lg font-extrabold tabular-nums text-accent">{fmtUsd(total)}</p>
            </div>
            {u.porOperacao.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nenhum uso registrado.</p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-white/5">
                  {u.porOperacao.map((o) => (
                    <li key={o.operacao} className="flex justify-between gap-3 py-2.5 text-sm">
                      <span>
                        {OPERACOES[o.operacao] ?? o.operacao}
                        <span className="block text-xs text-muted">
                          {o.chamadas}× · {o.tokensEntrada.toLocaleString('pt-BR')} tokens de entrada ·{' '}
                          {o.tokensSaida.toLocaleString('pt-BR')} de saída
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">{fmtUsd(o.custoUsd)}</span>
                    </li>
                  ))}
                </ul>
                <h3 className="mt-3 text-xs uppercase tracking-wider text-muted">Por mês</h3>
                <ul className="mt-1 text-sm">
                  {u.porMes.map((m) => (
                    <li key={m.mes} className="flex justify-between py-1.5">
                      <span>{nomeMes(m.mes)}</span>
                      <span className="tabular-nums">{fmtUsd(m.custoUsd)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <Formulario
            key={u.id}
            u={u}
            aoSalvar={async () => {
              setU(await getUsuario(u.id))
              if (u.id === user?.id) await recarregarConta()
            }}
          />
        </>
      )}
    </div>
  )
}
