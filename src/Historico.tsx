import { useEffect, useState } from 'react'
import { supabase, SETORES } from './supabase'

type Linha = { item_id: number; quantidade: number; validade: string | null; itens: { nome: string; setor: string } }
type Registro = {
  id: string; data_plantao: string; criado_em: string
  colaboradores: { nome: string }
  lancamentos: Linha[]
}
type Total = { nome: string; setor: string; total: number; validades: Map<string, number> }

const LIMITE = 300
const data = (d: string) => d.split('-').reverse().join('/')
const hora = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })

// Soma o mesmo item de todos os lançamentos, separando por validade.
function somar(linhas: Linha[]) {
  const totais = new Map<number, Total>()
  for (const l of linhas) {
    const t = totais.get(l.item_id) ?? { ...l.itens, total: 0, validades: new Map<string, number>() }
    t.total += l.quantidade
    t.validades.set(l.validade ?? '', (t.validades.get(l.validade ?? '') ?? 0) + l.quantidade)
    totais.set(l.item_id, t)
  }
  return [...totais.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export default function Historico() {
  const [registros, setRegistros] = useState<Registro[]>()
  const [erro, setErro] = useState(false)

  useEffect(() => {
    supabase.from('inventarios')
      .select('id,data_plantao,criado_em,colaboradores(nome),lancamentos(item_id,quantidade,validade,itens(nome,setor))')
      .order('criado_em', { ascending: false }).limit(LIMITE)
      .then(({ data, error }) => error ? setErro(true) : setRegistros(data as unknown as Registro[]))
  }, [])

  if (erro) return <p className="erro">Erro ao carregar o histórico.</p>
  if (!registros) return <p>Carregando…</p>
  if (!registros.length) return <p>Nenhum lançamento salvo ainda.</p>

  const plantoes = new Map<string, Registro[]>()
  for (const r of registros) plantoes.set(r.data_plantao, [...(plantoes.get(r.data_plantao) ?? []), r])
  const lista = [...plantoes]
  // Se bateu no limite, o plantão mais antigo pode estar incompleto: não mostra total errado.
  if (registros.length === LIMITE) lista.pop()

  return (
    <>
      {lista.map(([dia, envios], i) => {
        const totais = somar(envios.flatMap(e => e.lancamentos))
        return (
          <details key={dia} open={i === 0}>
            <summary>
              Plantão {data(dia)}
              <small>{envios.length} {envios.length === 1 ? 'lançamento' : 'lançamentos'}</small>
            </summary>
            {SETORES.map(([id, nome]) => {
              const doSetor = totais.filter(t => t.setor === id)
              return doSetor.length > 0 && (
                <div key={id}>
                  <h2>{nome}</h2>
                  <ul>{doSetor.map(t => (
                    <li key={t.nome}>
                      {t.nome}: <strong>{t.total}</strong>
                      {[...t.validades.keys()].some(Boolean) && (
                        <small> ({[...t.validades].map(([v, q]) => `${v ? `val. ${data(v)}` : 'sem validade'}: ${q}`).join('; ')})</small>
                      )}
                    </li>
                  ))}</ul>
                </div>
              )
            })}
            <h2>Quem lançou</h2>
            <ul>{envios.map(e => (
              <li key={e.id}>
                {e.colaboradores.nome}, {hora(e.criado_em)}
                <small> · {e.lancamentos.map(l => `${l.itens.nome}: ${l.quantidade}`).join(', ')}</small>
              </li>
            ))}</ul>
          </details>
        )
      })}
    </>
  )
}
