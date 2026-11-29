import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

// Vuelta de "Continuar con Google": cambia el código por la sesión (queda guardada en las cookies)
// y manda a /auth/continuar, que decide a dónde va cada persona (igual que el inicio de sesión con email).
export async function GET(req: NextRequest) {
  const { origin, searchParams } = req.nextUrl
  const code = searchParams.get('code')
  // si Google/Supabase devolvió un error (por ejemplo, al asociar una cuenta de Google que ya está en uso), se lo pasamos a /auth/continuar
  const motivo = searchParams.get('error_code') || searchParams.get('error')
  if (!code) return NextResponse.redirect(`${origin}/auth/continuar?error=${encodeURIComponent(motivo || 'sin_codigo')}`)

  const almacen = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return almacen.getAll() },
        setAll(lista) { lista.forEach(({ name, value, options }) => almacen.set(name, value, options)) },
      },
    }
  )
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('auth/callback:', error.message)
    return NextResponse.redirect(`${origin}/auth/continuar?error=intercambio`)
  }
  return NextResponse.redirect(`${origin}/auth/continuar`)
}
