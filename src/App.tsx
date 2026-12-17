
import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Lancamento from './Lancamento'
import Historico from './Historico'
import { ChevronRight, LogOut } from 'lucide-react'

export default function App() {
  const [sessao, setSessao] = useState<Session | null>()
  const [aba, setAba] = useState<'lancar' | 'historico'>('lancar')

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSessao(s)
    })

    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) {
    return <main><p>Carregando…</p></main>
  }

  if (!sessao) return <Login />

  return (
    <main>
      <header>
        <Marca />

        <button
          className="sair"
          onClick={() => supabase.auth.signOut()}
        >
          <span>Sair</span>
          <ChevronRight />
        </button>
      </header>

      <nav aria-label="Navegação principal">
        <button
          aria-pressed={aba === 'lancar'}
          onClick={() => setAba('lancar')}
        >
          Lançamento
        </button>

        <button
          aria-pressed={aba === 'historico'}
          onClick={() => setAba('historico')}
        >
          Histórico
        </button>
      </nav>

      {aba === 'lancar'
        ? <Lancamento usuario={sessao.user.id} />
        : <Historico />
      }
    </main>
  )
}

function Marca() {
  return (
    <div className="marca">
      <svg viewBox="0 0 40 44" aria-hidden="true">
        <path d="M20 1 39 12v20L20 43 1 32V12Z" />
        <path
          className="gota"
          d="M20 11c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15Z"
        />
      </svg>

      <div>
        <h1>Ouro Mel</h1>
        <p>Inventário do plantão</p>
      </div>
    </div>
  )
}

function Login() {
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const f = new FormData(e.currentTarget)

    setEnviando(true)

    const { error } = await supabase.auth.signInWithPassword({
      email: String(f.get('email')),
      password: String(f.get('senha')),
    })

    setEnviando(false)

    setErro(
      error
        ? 'Não foi possível entrar. Confira e-mail, senha e internet.'
        : ''
    )
  }

  return (
    <main className="entrada">
      <Marca />

      <form onSubmit={entrar} className="login">
        <label>
          E-mail
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            placeholder="seu@email.com"
          />
        </label>

        <label>
          Senha
          <input
            name="senha"
            type="password"
            required
            autoComplete="current-password"
            placeholder="Sua senha"
          />
        </label>

        <button className="principal" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>

        {erro && (
          <p role="alert" className="erro">
            {erro}
          </p>
        )}
      </form>
    </main>
  )
}
