import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { CONVITE_PENDENTE, entrarDesafio } from '../lib/api'

// /convite/:codigo — link de convite para um desafio. Sem login, guarda o
// código e manda para o login; o Layout retoma o convite depois.
export default function Convite() {
  const { codigo = '' } = useParams<{ codigo: string }>()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [erro, setErro] = useState('')
  const feito = useRef(false)

  const pronto = !!user && !!profile

  useEffect(() => {
    if (!pronto || feito.current) return
    feito.current = true
    localStorage.removeItem(CONVITE_PENDENTE)
    entrarDesafio(codigo)
      .then(({ id }) => navigate(`/desafios/${id}`, { replace: true }))
      .catch((e) => setErro(e instanceof Error ? e.message : 'Erro ao entrar.'))
  }, [pronto, codigo, navigate])

  if (!pronto) {
    // Guarda o convite para depois do login/cadastro (idempotente).
    localStorage.setItem(CONVITE_PENDENTE, codigo)
    return <Navigate to="/" replace />
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-5 text-center">
      {erro ? (
        <>
          <p className="text-red-400">{erro}</p>
          <button
            onClick={() => navigate('/desafios', { replace: true })}
            className="font-medium text-accent"
          >
            Ir para Desafios
          </button>
        </>
      ) : (
        <p className="text-muted">Entrando no desafio…</p>
      )}
    </div>
  )
}
