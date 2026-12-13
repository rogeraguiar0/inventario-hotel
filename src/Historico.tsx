import { useEffect, useState } from 'react'
import { supabase, SETORES } from './supabase'

type Linha = { item_id: number; quantidade: number; validade: string | null; unidade: string; aberto: boolean; itens: { nome: string; setor: string } }
type Registro = {
  id: string; data_plantao: string; criado_em: string
  lancamentos: Linha[]
}
type Total = { nome: string; setor: string; unidade: string; aberto: boolean; total: number; validades: Map<string, number> }

const LIMITE = 300
const data = (d: string) => d.split('-').reverse().join('/')

// Soma o mesmo item de todos os lançamentos. Unidades diferentes nunca se somam.
function somar(linhas: Linha[]) {
  const totais = new Map<string, Total>()
  for (const l of linhas) {
    const chave = `${l.item_id}-${l.unidade}-${l.aberto}`
    const t = totais.get(chave) ?? { ...l.itens, unidade: l.unidade, aberto: l.aberto, total: 0, validades: new Map<string, number>() }
    t.total += l.quantidade
    t.validades.set(l.validade ?? '', (t.validades.get(l.validade ?? '') ?? 0) + l.quantidade)
    totais.set(chave, t)
  }
  return [...totais.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export default function Historico() {
  const [registros, setRegistros] = useState<Registro[]>()
  const [erro, setErro] = useState(false)
  const [gerando, setGerando] = useState<string>()
  const [falha, setFalha] = useState<string>()

  async function baixar(dia: string, linhas: Linha[]) {
    setGerando(dia)
    setFalha(undefined)
    try {
      // Carregado só no clique, para não pesar a abertura do app.
      const { gerarRelatorio } = await import('./relatorio')
      await gerarRelatorio(dia, linhas)
    } catch {
      setFalha(dia)
    }
    setGerando(undefined)
  }

  useEffect(() => {
    supabase.from('inventarios')
      .select('id,data_plantao,criado_em,lancamentos(item_id,quantidade,validade,unidade,aberto,itens(nome,setor))')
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
            <button className="baixar" disabled={gerando === dia}
              onClick={() => baixar(dia, envios.flatMap(e => e.lancamentos))}>
              {gerando === dia ? 'Gerando…' : 'Baixar Excel'}
            </button>
            {falha === dia && <p role="alert" className="erro">Não gerou o arquivo. Recarregue a página e tente de novo.</p>}
            <table>
              <caption>Total do plantão</caption>
              <thead><tr><th>Item</th><th>Validade</th><th className="num">Qtd.</th></tr></thead>
              {SETORES.map(([id, nome]) => {
                const doSetor = totais.filter(t => t.setor === id)
                return doSetor.length > 0 && (
                  <tbody key={id}>
                    <tr className="setor"><th colSpan={3} scope="rowgroup">{nome}</th></tr>
                    {doSetor.map(t => (
                      <tr key={`${t.nome}-${t.unidade}-${t.aberto}`}>
                        <td>{t.nome}{t.aberto && <small className="selo">em aberto</small>}</td>
                        <td>{[...t.validades].map(([v, q]) => (
                          <div key={v}>{v ? data(v) : '—'}{t.validades.size > 1 && <small> ({q})</small>}</div>
                        ))}</td>
                        <td className="num"><strong>{t.total}</strong> {t.unidade}</td>
                      </tr>
                    ))}
                  </tbody>
                )
              })}
            </table>
          </details>
        )
      })}
    </>
  )
}
