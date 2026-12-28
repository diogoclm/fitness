import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import Sidebar from './components/Sidebar'
import { useAuth } from './auth/AuthProvider'
import Login from './screens/Login'
import Onboarding from './screens/Onboarding'
import Plano from './screens/Plano'
import EditarPlano from './screens/EditarPlano'
import PlanosAnteriores from './screens/PlanosAnteriores'
import Treino from './screens/Treino'
import Historico from './screens/Historico'
import Perfil from './screens/Perfil'
import Progresso from './screens/Progresso'
import Desafios from './screens/Desafios'
import Desafio from './screens/Desafio'
import Convite from './screens/Convite'
import ImportarPlano from './screens/ImportarPlano'
import ApiIntegracoes from './screens/ApiIntegracoes'
import Admin from './screens/Admin'
import AdminUsuario from './screens/AdminUsuario'
import { CONVITE_PENDENTE } from './lib/api'

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="size-12 animate-spin rounded-full border-4 border-white/15 border-t-accent" />
    </div>
  )
}

// Exige usuário logado.
function RequireAuth() {
  const { user } = useAuth()
  return user ? <Outlet /> : <Navigate to="/" replace />
}

// Exige usuário logado E com perfil preenchido.
function RequireProfile() {
  const { user, profile } = useAuth()
  if (!user) return <Navigate to="/" replace />
  if (!profile) return <Navigate to="/onboarding" replace />
  return <Outlet />
}

// Só esconde as telas; quem protege os dados é a API (403).
function RequireAdmin() {
  const { user } = useAuth()
  return user?.admin ? <Outlet /> : <Navigate to="/perfil" replace />
}

function Layout() {
  const { pathname } = useLocation()
  const escondeNav = pathname.startsWith('/treino')

  // Convite aberto antes do login: retoma assim que entrar no app.
  const convite = localStorage.getItem(CONVITE_PENDENTE)
  if (convite) return <Navigate to={`/convite/${encodeURIComponent(convite)}`} replace />
  // Desktop (lg+): menu lateral e conteúdo mais largo nas telas redesenhadas
  // para a tela grande; as demais ficam numa coluna central confortável.
  const largo =
    pathname === '/plano' || pathname === '/historico' || pathname.startsWith('/treino')
  return (
    <div className={`min-h-full pb-20 lg:pb-0 ${escondeNav ? '' : 'lg:pl-60'}`}>
      <div
        className={`mx-auto max-w-md ${largo ? 'lg:max-w-6xl' : 'lg:max-w-3xl'} lg:px-6`}
      >
        <Outlet />
      </div>
      {!escondeNav && <Sidebar />}
      {!escondeNav && <BottomNav />}
    </div>
  )
}

export default function App() {
  const { user, profile, loading } = useAuth()
  if (loading) return <Splash />

  return (
    <Routes>
      <Route
        path="/"
        element={
          !user ? (
            <Login />
          ) : !profile ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <Navigate to="/plano" replace />
          )
        }
      />

      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<Onboarding />} />
      </Route>

      <Route element={<RequireProfile />}>
        <Route element={<Layout />}>
          <Route path="/plano" element={<Plano />} />
          <Route path="/planos" element={<PlanosAnteriores />} />
          <Route path="/planos/importar" element={<ImportarPlano />} />
          <Route path="/historico" element={<Historico />} />
          <Route path="/progresso" element={<Progresso />} />
          <Route path="/desafios" element={<Desafios />} />
          <Route path="/desafios/:id" element={<Desafio />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/perfil/api" element={<ApiIntegracoes />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/:id" element={<AdminUsuario />} />
          </Route>
        </Route>
        {/* Fora do Layout: telas sem bottom nav (barra de ações própria) */}
        <Route path="/plano/editar" element={<EditarPlano />} />
        <Route path="/treino/:fichaId" element={<Treino />} />
      </Route>

      {/* Link de convite: funciona logado ou não (guarda o código e retoma). */}
      <Route path="/convite/:codigo" element={<Convite />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
