import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getUsuarios } from '../lib/api'
import { fmtUsd } from '../lib/formato'
import type { AdminUsuario } from '../types'

const dia = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

export default function Admin() {
  const navigate = useNavigate()
  const [usuarios, setUsuarios] = useState<AdminUsuario[] | null>(null)
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    getUsuarios()
      .then(setUsuarios)
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao carregar.'))
  }, [])

  const termo = busca.trim().toLowerCase()
  const lista = usuarios?.filter((u) => `${u.nome ?? ''} ${u.email}`.toLowerCase().includes(termo))
  const soma = (k: 'custoMesUsd' | 'custoTotalUsd') =>
    fmtUsd((usuarios ?? []).reduce((n, u) => n + u[k], 0))

  return (
    <div className="px-5 py-8">
      <header className="mb-6 flex items-center gap-3">
        <button onClick={() => navigate('/perfil')} className="min-h-11 text-sm text-muted">
          ← Perfil
        </button>
        <h1 className="text-2xl font-extrabold">Usuários</h1>
      </header>

      {erro && <p className="text-sm text-red-400">{erro}</p>}
      {!usuarios && !erro && <p className="text-sm text-muted">Carregando…</p>}

      {usuarios && (
        <>
          <dl className="mb-4 grid grid-cols-3 gap-3">
            {[
              ['Contas', String(usuarios.length)],
              ['IA no mês', soma('custoMesUsd')],
              ['IA no total', soma('custoTotalUsd')],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-card p-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-1 font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          <input
            type="search"
            aria-label="Buscar usuário"
            placeholder="Buscar por nome ou e-mail"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="mb-4 min-h-12 w-full rounded-xl bg-cardalt px-4 text-base outline-none ring-1 ring-white/10 focus:ring-accent"
          />

          <ul className="space-y-3">
            {lista?.map((u) => (
              <li key={u.id}>
                <Link
                  to={`/admin/${u.id}`}
                  className="flex items-center gap-3 rounded-2xl bg-card p-4 hover:bg-cardalt"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">
                      {u.nome ?? 'Sem perfil'}
                      {u.admin && (
                        <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-accent">
                          admin
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-sm text-muted">{u.email}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {u.treinos} {u.treinos === 1 ? 'treino' : 'treinos'}
                      {u.ultimoTreino && ` · último em ${dia(u.ultimoTreino)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block font-bold text-accent">{fmtUsd(u.custoTotalUsd)}</span>
                    <span className="block text-xs text-muted">mês: {fmtUsd(u.custoMesUsd)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {lista?.length === 0 && (
            <p className="text-sm text-muted">Nenhum usuário encontrado.</p>
          )}
        </>
      )}
    </div>
  )
}
