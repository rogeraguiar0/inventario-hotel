import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import Lancamento from './Lancamento'
import Historico from './Historico'

export default function App() {
  const [sessao, setSessao] = useState<Session | null>()
  const [aba, setAba] = useState<'lancar' | 'historico'>('lancar')

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) return <main>Carregando…</main>
  if (!sessao) return <Login />

  return (
    <main>
      <header>
        <h1>Inventário do plantão</h1>
        <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <nav>
        <button aria-pressed={aba === 'lancar'} onClick={() => setAba('lancar')}>Lançar</button>
        <button aria-pressed={aba === 'historico'} onClick={() => setAba('historico')}>Histórico</button>
      </nav>
      {aba === 'lancar' ? <Lancamento usuario={sessao.user.id} /> : <Historico />}
    </main>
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
      email: String(f.get('email')), password: String(f.get('senha')),
    })
    setEnviando(false)
    setErro(error ? 'Não foi possível entrar. Confira e-mail, senha e internet.' : '')
  }

  return (
    <main>
      <h1>Inventário do plantão</h1>
      <form onSubmit={entrar} className="login">
        <label>E-mail<input name="email" type="email" required autoComplete="username" /></label>
        <label>Senha<input name="senha" type="password" required autoComplete="current-password" /></label>
        <button className="principal" disabled={enviando}>Entrar</button>
        {erro && <p role="alert" className="erro">{erro}</p>}
      </form>
    </main>
  )
}
