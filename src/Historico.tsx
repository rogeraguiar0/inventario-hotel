
import { useEffect, useState } from 'react'
import { supabase, SETORES } from './supabase'

type Linha = {
  item_id: number
  quantidade: number
  validade: string | null
  unidade: string
  aberto: boolean
  itens: {
    nome: string
    setor: string
  }
}

type Registro = {
  id: string
  data_plantao: string
  criado_em: string
  lancamentos: Linha[]
}

type Total = {
  nome: string
  setor: string
  unidade: string
  aberto: boolean
  total: number
  validades: Map<string, number>
}

const LIMITE = 300

const data = (d: string) =>
  d.split('-').reverse().join('/')

// Soma o mesmo item de todos os lançamentos.
// Unidades diferentes nunca se somam.
function somar(linhas: Linha[]) {
  const totais = new Map<string, Total>()

  for (const l of linhas) {
    const chave = `${l.item_id}-${l.unidade}-${l.aberto}`

    const t = totais.get(chave) ?? {
      ...l.itens,
      unidade: l.unidade,
      aberto: l.aberto,
      total: 0,
      validades: new Map<string, number>(),
    }

    t.total += l.quantidade

    t.validades.set(
      l.validade ?? '',
      (t.validades.get(l.validade ?? '') ?? 0) + l.quantidade
    )

    totais.set(chave, t)
  }

  return [...totais.values()].sort(
    (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')
  )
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
      // Carregado somente quando solicitado.
      const { gerarRelatorio } = await import('./relatorio')

      await gerarRelatorio(dia, linhas)
    } catch {
      setFalha(dia)
    }

    setGerando(undefined)
  }

  useEffect(() => {
    supabase
      .from('inventarios')
      .select(
        'id,data_plantao,criado_em,lancamentos(item_id,quantidade,validade,unidade,aberto,itens(nome,setor))'
      )
      .order('criado_em', { ascending: false })
      .limit(LIMITE)
      .then(({ data, error }) => {
        if (error) {
          setErro(true)
        } else {
          setRegistros(data as unknown as Registro[])
        }
      })
  }, [])

  if (erro) {
    return (
      <div className="estado erro">
        Erro ao carregar o histórico.
      </div>
    )
  }

  if (!registros) {
    return (
      <div className="estado">
        Carregando histórico…
      </div>
    )
  }

  if (!registros.length) {
    return (
      <div className="estado">
        Nenhum lançamento salvo ainda.
      </div>
    )
  }

  // Agrupa todos os registros pela data do plantão.
  const plantoes = new Map<string, Registro[]>()

  for (const r of registros) {
    plantoes.set(
      r.data_plantao,
      [
        ...(plantoes.get(r.data_plantao) ?? []),
        r,
      ]
    )
  }

  const lista = [...plantoes]

  // Se bateu no limite, o plantão mais antigo pode
  // estar incompleto: não mostra total errado.
  if (registros.length === LIMITE) {
    lista.pop()
  }

  if (!lista.length) {
    return (
      <div className="estado">
        Não há plantões completos disponíveis no histórico.
      </div>
    )
  }

  return (
    <>
      <div className="secao-cabecalho">
        <div>
          <h2>Histórico de inventários</h2>
          <p className="secao-descricao">
            Consulte os plantões anteriores e exporte os relatórios.
          </p>
        </div>
      </div>

      <div className="historico-lista">
        {lista.map(([dia, envios], i) => {
          const linhas = envios.flatMap(e => e.lancamentos)

          const totais = somar(linhas)

          // Quantidade de setores com registros.
          const setoresAtivos = SETORES.filter(([id]) =>
            totais.some(t => t.setor === id)
          ).length

          // Total de itens distintos, considerando unidade
          // e estado de aberto separadamente.
          const quantidadeItens = totais.length

          return (
            <details
              key={dia}
              className="plantao"
              open={i === 0}
            >
              <summary>
                <div className="plantao-data">
                  <strong>Plantão · {data(dia)}</strong>

                  <small>
                    {envios.length}{' '}
                    {envios.length === 1
                      ? 'lançamento registrado'
                      : 'lançamentos registrados'
                    }
                  </small>
                </div>
              </summary>

              <div className="plantao-conteudo">

                {/* Resumo */}

                <div className="plantao-resumo">
                  <div className="plantao-resumo-item">
                    <small>Itens registrados</small>
                    <strong>{quantidadeItens}</strong>
                  </div>

                  <div className="plantao-resumo-item">
                    <small>Setores</small>
                    <strong>{setoresAtivos}</strong>
                  </div>

                  <div className="plantao-resumo-item">
                    <small>Lançamentos</small>
                    <strong>{envios.length}</strong>
                  </div>
                </div>

                {/* Exportação */}

                <button
                  className="baixar"
                  disabled={gerando === dia}
                  onClick={() =>
                    baixar(dia, linhas)
                  }
                >
                  {gerando === dia
                    ? 'Gerando relatório…'
                    : '↓  Baixar relatório Excel'
                  }
                </button>

                {falha === dia && (
                  <p role="alert" className="erro">
                    Não foi possível gerar o arquivo.
                    Recarregue a página e tente novamente.
                  </p>
                )}

                {/* Setores e tabelas */}

                {SETORES.map(([id, nome]) => {
                  const doSetor = totais.filter(
                    t => t.setor === id
                  )

                  if (!doSetor.length) return null

                  return (
                    <section
                      key={id}
                      className="grupo-setor"
                    >
                      <div className="grupo-setor-titulo">
                        <strong>{nome}</strong>

                        <small>
                          {doSetor.length}{' '}
                          {doSetor.length === 1
                            ? 'item'
                            : 'itens'
                          }
                        </small>
                      </div>

                      <div className="tabela-wrapper">
                        <table>
                          <thead>
                            <tr>
                              <th>Item</th>
                              <th>Validade</th>
                              <th className="num">
                                Quantidade
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {doSetor.map(t => (
                              <tr
                                key={`${t.nome}-${t.unidade}-${t.aberto}`}
                              >
                                <td>
                                  <strong>{t.nome}</strong>

                                  {t.aberto && (
                                    <span className="selo">
                                      Em aberto
                                    </span>
                                  )}
                                </td>

                                <td>
                                  {[...t.validades].map(
                                    ([v, q]) => (
                                      <div key={v}>
                                        {v ? data(v) : '—'}

                                        {t.validades.size > 1 && (
                                          <small>
                                            {' '}({q})
                                          </small>
                                        )}
                                      </div>
                                    )
                                  )}
                                </td>

                                <td className="num">
                                  <strong>{t.total}</strong>
                                  {' '}
                                  {t.unidade}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )
                })}
              </div>
            </details>
          )
        })}
      </div>
    </>
  )
}
