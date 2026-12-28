import type { VercelRequest, VercelResponse } from '@vercel/node'
import admin from './_rotas-auth/admin.js'
import login from './_rotas-auth/login.js'
import logout from './_rotas-auth/logout.js'
import me from './_rotas-auth/me.js'
import register from './_rotas-auth/register.js'

// Uma única função para /api/auth/* (o plano Hobby da Vercel aceita no
// máximo 12 funções por deploy). O vercel.json reescreve
// /api/auth/<acao> para /api/auth?acao=<acao>; em dev a ação vem da URL.
const ACOES: Record<string, (req: VercelRequest, res: VercelResponse) => unknown> = {
  admin,
  login,
  logout,
  me,
  register,
}

function acaoDe(req: VercelRequest): string {
  const q = req.query.acao
  if (typeof q === 'string' && q) return q
  const caminho = new URL(req.url ?? '', 'http://x').pathname
  return caminho.replace(/^\/api\/auth\/?/, '').split('/')[0]
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const fn = ACOES[acaoDe(req)]
  if (!fn) {
    res.status(404).json({ error: 'Rota não encontrada.' })
    return
  }
  await fn(req, res)
}
