import { useEffect, useState } from 'react'
import { supabase, SETORES } from './supabase'

type Registro = {
  id: string; data_plantao: string; criado_em: string
  colaboradores: { nome: string }
  lancamentos: { id: number; quantidade: number; validade: string | null; itens: { nome: string; setor: string } }[]
}

const data = (d: string) => d.split('-').reverse().join('/')

export default function Historico() {
  const [registros, setRegistros] = useState<Registro[]>()
  const [erro, setErro] = useState(false)

  useEffect(() => {
    supabase.from('inventarios')
      .select('id,data_plantao,criado_em,colaboradores(nome),lancamentos(id,quantidade,validade,itens(nome,setor))')
      .order('criado_em', { ascending: false }).limit(30)
      .then(({ data, error }) => error ? setErro(true) : setRegistros(data as unknown as Registro[]))
  }, [])

  if (erro) return <p className="erro">Erro ao carregar o histórico.</p>
  if (!registros) return <p>Carregando…</p>
  if (!registros.length) return <p>Nenhum inventário salvo ainda.</p>

  return (
    <>
      {registros.map(r => (
        <details key={r.id}>
          <summary>
            Plantão {data(r.data_plantao)} · {r.colaboradores.nome}
            <small> salvo em {new Date(r.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</small>
          </summary>
          {SETORES.map(([id, nome]) => {
            const linhas = r.lancamentos.filter(l => l.itens.setor === id)
            return linhas.length > 0 && (
              <div key={id}>
                <h2>{nome}</h2>
                <ul>{linhas.map(l => (
                  <li key={l.id}>{l.itens.nome}: <strong>{l.quantidade}</strong>{l.validade && ` · val. ${data(l.validade)}`}</li>
                ))}</ul>
              </div>
            )
          })}
        </details>
      ))}
    </>
  )
}
