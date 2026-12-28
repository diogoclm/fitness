// Torna uma conta administradora (ou tira o acesso, com --remover).
// Uso: npm run admin -- email@exemplo.com [--remover]
// Vale para o banco do DATABASE_URL no .env.
import { neon } from '@neondatabase/serverless'

const args = process.argv.slice(2)
const remover = args.includes('--remover')
const email = args.find((a) => !a.startsWith('--'))?.trim().toLowerCase()
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url || !email) {
  console.error(
    url
      ? '❌ Informe o e-mail: npm run admin -- email@exemplo.com'
      : '❌ DATABASE_URL não definida. Coloque no .env e tente de novo.',
  )
  process.exit(1)
}

try {
  const sql = neon(url)
  await sql`alter table users add column if not exists admin boolean not null default false`
  const rows = await sql`
    update users set admin = ${!remover} where email = ${email} returning email`
  if (!rows.length) {
    console.error(`❌ Nenhuma conta com o e-mail ${email} neste banco.`)
    process.exit(1)
  }
  console.log(remover ? `✅ ${email} não é mais admin.` : `✅ ${email} agora é admin.`)
} catch (e) {
  console.error('❌ Erro:', e instanceof Error ? e.message : e)
  process.exit(1)
}
