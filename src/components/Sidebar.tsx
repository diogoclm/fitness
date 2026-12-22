import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Icone, { type NomeIcone } from './Icone'

const itens: { to: string; label: string; icone: NomeIcone }[] = [
  { to: '/plano', label: 'Plano', icone: 'plano' },
  { to: '/historico', label: 'Histórico', icone: 'historico' },
  { to: '/progresso', label: 'Progresso', icone: 'progresso' },
  { to: '/desafios', label: 'Desafios', icone: 'desafios' },
  { to: '/perfil', label: 'Perfil', icone: 'perfil' },
]

// Semana atual do plano (1-based) e total de semanas.
function semanaDoPlano(geradoEm: string, semanas: number) {
  const dias = Math.floor((Date.now() - new Date(geradoEm).getTime()) / 86400000)
  return { atual: Math.min(semanas, Math.max(1, Math.floor(dias / 7) + 1)), total: semanas }
}

// Menu lateral fixo, só em telas largas (lg+). No celular continua a BottomNav.
export default function Sidebar() {
  const { plan } = useAuth()
  const sem = plan ? semanaDoPlano(plan.geradoEm, plan.semanas) : null

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-7 border-r border-white/10 bg-bg px-4 py-7 lg:flex">
      <div className="flex items-center gap-2.5 px-2.5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-lg font-extrabold text-bg">
          F
        </span>
        <span className="text-xl font-extrabold">FitAI</span>
      </div>

      <nav className="flex flex-col gap-1">
        {itens.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors ${
                isActive
                  ? 'bg-card font-semibold text-accent'
                  : 'text-muted hover:bg-card/60 hover:text-white'
              }`
            }
          >
            <Icone nome={item.icone} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      {sem && (
        <div className="mt-auto rounded-2xl bg-card p-4">
          <p className="text-xs uppercase tracking-wider text-muted">Plano atual</p>
          <p className="mt-1 font-semibold">
            Semana {sem.atual} de {sem.total}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cardalt">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${(sem.atual / sem.total) * 100}%` }}
            />
          </div>
        </div>
      )}
    </aside>
  )
}
