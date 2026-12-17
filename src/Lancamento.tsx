
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase, SETORES, UNIDADES, type Item } from './supabase'
import { InputQuantidade } from './compontents/inputQuantidade'
import { ChevronDown, ClipboardCheck, Search } from 'lucide-react'

type Lote = {
  quantidade: string
  validade: string
  unidade?: string
  aberto?: boolean
}

type Rascunho = {
  id: string
  lotes: Record<number, Lote[]>
}

const novo = (): Rascunho => ({
  id: crypto.randomUUID(),
  lotes: {},
})

const VAZIO: Lote = {
  quantidade: '',
  validade: '',
}

// Busca sem diferenciar maiúsculas e acentos.
const normalizar = (t: string) =>
  t.normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

function ler(chave: string): Rascunho {
  try {
    const salvo = localStorage.getItem(chave)
    if (salvo) return JSON.parse(salvo)
  } catch {
    // Armazenamento indisponível: segue sem rascunho.
  }

  return novo()
}

export default function Lancamento({ usuario }: { usuario: string }) {
  const chave = `inventario-rascunho-${usuario}`

  const [itens, setItens] = useState<Item[]>([])
  const [setor, setSetor] = useState<string>(SETORES[0][0])
  const [rascunho, setRascunho] = useState(() => ler(chave))

  const [aviso, setAviso] = useState<{
    texto: string
    erro?: boolean
  }>()

  const [salvando, setSalvando] = useState(false)
  const [editando, setEditando] = useState<number>()
  const [busca, setBusca] = useState('')
  const [recentes, setRecentes] = useState<number[]>([])
  const [adicionando, setAdicionando] = useState(false)
  const [quantidadeNova, setQuantidadeNova] = useState('1')

  const campoNome = useRef<HTMLInputElement>(null)

  async function carregar() {
    const { data, error } = await supabase
      .from('itens')
      .select('id,setor,nome')
      .eq('ativo', true)
      .order('nome')

    if (error) {
      setAviso({
        texto: 'Erro ao carregar os itens. Verifique a internet e recarregue.',
        erro: true,
      })
    } else {
      setItens(data)
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  // O rascunho sobrevive a recarregar a página.
  useEffect(() => {
    try {
      localStorage.setItem(chave, JSON.stringify(rascunho))
    } catch {
      // Ignora indisponibilidade do armazenamento.
    }
  }, [chave, rascunho])

  const lotes = (id: number) =>
    rascunho.lotes[id] ?? [VAZIO]

  const mudar = (
    id: number,
    i: number,
    campo: keyof Lote,
    valor: string | boolean
  ) => {
    setRascunho(r => {
      const lista = [...(r.lotes[id] ?? [VAZIO])]

      lista[i] = {
        ...lista[i],
        [campo]: valor,
      }

      return {
        ...r,
        lotes: {
          ...r.lotes,
          [id]: lista,
        },
      }
    })
  }

  const contado = (id: number) =>
    lotes(id).some(l => l.quantidade !== '')

  const contar = (id: number, lote: Lote) =>
    setRascunho(r => {
      const atuais = (r.lotes[id] ?? [])
        .filter(l => l.quantidade !== '' || l.validade !== '')

      return {
        ...r,
        lotes: {
          ...r.lotes,
          [id]: [...atuais, lote],
        },
      }
    })

  async function criarItem(nome: string): Promise<number | undefined> {
    const existente = itens.find(
      i => i.setor === setor &&
        normalizar(i.nome) === normalizar(nome)
    )

    if (existente) return existente.id

    const criado = await supabase
      .from('itens')
      .insert({ setor, nome })
      .select('id')
      .single()

    if (!criado.error) return criado.data.id

    if (criado.error.code !== '23505') return

    // Existe, mas foi excluído: reativa em vez de duplicar.
    const literal = nome.replace(/[\\%_]/g, '\\$&')

    const reativado = await supabase
      .from('itens')
      .update({ ativo: true, nome })
      .eq('setor', setor)
      .eq('ativo', false)
      .ilike('nome', literal)
      .select('id')

    return reativado.data?.[0]?.id
  }

  async function adicionarItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const form = e.currentTarget
    const f = new FormData(form)

    const nome = String(f.get('nome')).trim()

    const lote = {
      quantidade: quantidadeNova,
      validade: String(f.get('validade')),
      unidade: String(f.get('unidade')),
      aberto: f.has('aberto'),
    }

    if (!nome) return

    if (lote.validade && !lote.quantidade) {
      return setAviso({
        texto: 'Informe a quantidade para essa validade.',
        erro: true,
      })
    }

    setAdicionando(true)

    const id = await criarItem(nome)

    if (id === undefined) {
      setAdicionando(false)

      return setAviso({
        texto: 'Não foi possível adicionar o item.',
        erro: true,
      })
    }

    await carregar()

    if (lote.quantidade) contar(id, lote)

    setRecentes(r => [id, ...r.filter(x => x !== id)])
    setBusca('')
    setAdicionando(false)
    setQuantidadeNova("1  ")

    form.reset()

    // Mantém o comportamento original de foco automático.
    campoNome.current?.focus()

    setAviso({
      texto: lote.quantidade
        ? `${nome} incluído. Falta salvar o lançamento.`
        : `${nome} adicionado à lista.`,
    })
  }

  async function alterar(
    id: number,
    campos: {
      nome?: string
      setor?: string
      ativo?: boolean
    }
  ) {
    const { data, error } = await supabase
      .from('itens')
      .update(campos)
      .eq('id', id)
      .select('id')

    if (error || !data.length) {
      setAviso({
        texto: error?.code === '23505'
          ? 'Já existe um item com esse nome no setor (ativo ou excluído).'
          : 'Não foi possível alterar o item.',
        erro: true,
      })

      return
    }

    setEditando(undefined)
    setAviso(undefined)

    await carregar()

    return true
  }

  function editar(e: FormEvent<HTMLFormElement>, id: number) {
    e.preventDefault()

    const f = new FormData(e.currentTarget)
    const nome = String(f.get('nome')).trim()

    if (nome) {
      alterar(id, {
        nome,
        setor: String(f.get('setor')),
      })
    }
  }

  function excluir(item: Item) {
    if (
      window.confirm(
        `Excluir "${item.nome}" da lista? Os inventários já salvos continuam no histórico.`
      )
    ) {
      alterar(item.id, { ativo: false }).then(ok => {
        if (!ok) return

        setRascunho(r => {
          const { [item.id]: _, ...lotes } = r.lotes

          return {
            ...r,
            lotes,
          }
        })
      })
    }
  }

  async function salvar() {
    const linhas: {
      item_id: number
      quantidade: number
      validade: string | null
      unidade: string
      aberto: boolean
    }[] = []

    for (const item of itens) {
      for (const l of lotes(item.id)) {
        if (l.quantidade === '') {
          if (l.validade) {
            return setAviso({
              texto: `${item.nome}: há validade sem quantidade.`,
              erro: true,
            })
          }

          continue
        }

        const q = Number(l.quantidade)

        if (!Number.isInteger(q) || q < 0 || q > 100000) {
          return setAviso({
            texto: `${item.nome}: quantidade inválida.`,
            erro: true,
          })
        }

        const unidade = l.unidade ?? 'Un'
        const aberto = l.aberto ?? false

        const repetida = linhas.find(
          x =>
            x.item_id === item.id &&
            x.validade === (l.validade || null) &&
            x.unidade === unidade &&
            x.aberto === aberto
        )

        if (repetida) {
          repetida.quantidade += q
        } else {
          linhas.push({
            item_id: item.id,
            quantidade: q,
            validade: l.validade || null,
            unidade,
            aberto,
          })
        }
      }
    }

    if (!linhas.length) {
      return setAviso({
        texto: 'Preencha pelo menos uma quantidade.',
        erro: true,
      })
    }

    setSalvando(true)

    const { error } = await supabase.rpc('salvar_inventario', {
      p_id: rascunho.id,
      p_linhas: linhas,
    })

    setSalvando(false)

    if (error) {
      return setAviso({
        texto: 'Não salvou. Sua contagem continua aqui; tente novamente.',
        erro: true,
      })
    }

    setRascunho(novo())
    setRecentes([])
    setBusca('')

    setAviso({
      texto: 'Lançamento salvo e somado ao plantão.',
    })
  }


  const termo = normalizar(busca)

  const posicao = (id: number) =>
    (recentes.indexOf(id) + 1) || Infinity

  const correspondeBusca = (item: Item) =>
    !termo ||
    normalizar(item.nome).includes(termo)

  // Itens que fazem parte do lançamento atual:
  // - itens que receberam quantidade;
  // - itens adicionados durante a sessão atual.
  const itensDoLancamento = itens
    .filter(item =>
      (contado(item.id) || recentes.includes(item.id)) &&
      correspondeBusca(item) &&
      (termo || item.setor === setor)
    )
    .sort((a, b) =>
      posicao(a.id) - posicao(b.id)
    )

  // Catálogo: itens que ainda não fazem parte
  // do lançamento atual.
  const itensAnteriores = itens.filter(item =>
    !contado(item.id) &&
    !recentes.includes(item.id) &&
    correspondeBusca(item) &&
    (termo || item.setor === setor)
  )

  const nomeSetor = (id: string) =>
    SETORES.find(s => s[0] === id)?.[1]

  const totalSetor = itens.filter(i => i.setor === setor).length

  const contadosSetor = itens.filter(
    i => i.setor === setor && contado(i.id)
  ).length


  function renderItem(item: Item) {
    return (
      <li
        key={item.id}
        className={`item-card ${contado(item.id) ? 'contado' : ''}`}
      >
        {editando === item.id ? (
          <form
            className="editar"
            onSubmit={e => editar(e, item.id)}
          >
            <input
              name="nome"
              defaultValue={item.nome}
              maxLength={80}
              required
              autoFocus
              aria-label="Nome do item"
            />

            <select
              name="setor"
              defaultValue={item.setor}
              aria-label="Setor"
            >
              {SETORES.map(([id, nome]) => (
                <option key={id} value={id}>{nome}</option>
              ))}
            </select>

            <button className="link">Salvar item</button>

            <button
              type="button"
              className="link"
              onClick={() => setEditando(undefined)}
            >
              Cancelar
            </button>
          </form>
        ) : (
          <div className="titulo">
            <strong>
              {item.nome}
              {termo && <small> · {nomeSetor(item.setor)}</small>}
            </strong>

            <span className={`item-status ${contado(item.id) ? 'contado' : ''}`}>
              {contado(item.id) ? 'Contado' : 'Pendente'}
            </span>

            <div className="item-acoes">
              <button
                className="link"
                onClick={() => setEditando(item.id)}
                aria-label={`Editar ${item.nome}`}
              >
                Editar
              </button>

              <button
                className="link perigo"
                onClick={() => excluir(item)}
                aria-label={`Excluir ${item.nome}`}
              >
                Excluir
              </button>
            </div>
          </div>
        )}

        {lotes(item.id).map((l, i) => (
          <div className="lote" key={i}>
            <label>
              Quantidade
              <InputQuantidade
                value={l.quantidade}
                onChange={valor =>
                  mudar(item.id, i, 'quantidade', valor)
                }
              />
            </label>

            <label className="unidade">
              Unidade
              <select
                value={l.unidade ?? 'Un'}
                onChange={e =>
                  mudar(item.id, i, 'unidade', e.target.value)
                }
              >
                {UNIDADES.map(u => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>

            <label className="validade">
              Validade (opcional)
              <input
                type="date"
                value={l.validade}
                onChange={e =>
                  mudar(item.id, i, 'validade', e.target.value)
                }
              />
            </label>

            <label className="aberto">
              <input
                type="checkbox"
                checked={l.aberto ?? false}
                onChange={e =>
                  mudar(item.id, i, 'aberto', e.target.checked)
                }
              />
              Em aberto (não lacrado)
            </label>
          </div>
        ))}

        <button
          className="link item-adicionar-lote"
          onClick={() =>
            setRascunho(r => ({
              ...r,
              lotes: {
                ...r.lotes,
                [item.id]: [
                  ...(r.lotes[item.id] ?? [VAZIO]),
                  VAZIO,
                ],
              },
            }))
          }
        >
          + Outra linha (validade, unidade ou em aberto)
        </button>
      </li>
    )
  }


  return (
    <>
      <div className="secao-cabecalho">
        <div>
          <h2>Lançamento de estoque</h2>
          <p className="secao-descricao">
            Selecione um setor e informe as quantidades.
          </p>
        </div>
      </div>

      {/* Navegação interna dos setores */}

      <div className="setores" aria-label="Setores">
        {SETORES.map(([id, nome]) => {
          const total = itens.filter(i => i.setor === id)

          const contados = total.filter(
            i => contado(i.id)
          ).length

          return (
            <button
              key={id}
              aria-pressed={setor === id}
              onClick={() => {
                setSetor(id)
                setBusca('')
              }}
            >
              {nome}
              <small>{contados}/{total.length}</small>
            </button>
          )
        })}
      </div>

      {/* Formulário de adição */}

      <form onSubmit={adicionarItem} className="adicionar">
        <div className="adicionar-cabecalho">
          <div className="adicionar-icone" aria-hidden="true">
            +
          </div>

          <div>
            <h2>Adicionar item</h2>
            <p className="secao-descricao">
              Novo item em {nomeSetor(setor)}
            </p>
          </div>
        </div>

        <input
          ref={campoNome}
          name="nome"
          maxLength={80}
          required
          placeholder="Nome do item"
          aria-label="Nome do novo item"
        />

        <div className="lote">
          <label>
            Quantidade
            <InputQuantidade
              value={quantidadeNova}
              onChange={setQuantidadeNova}
            />
          </label>

          <label className="unidade">
            Unidade
            <select name="unidade">
              {UNIDADES.map(u => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>

          <label className="validade">
            Validade (opcional)
            <input name="validade" type="date" />
          </label>

          <label className="aberto">
            <input name="aberto" type="checkbox" />
            Em aberto (não lacrado)
          </label>
        </div>

        <button disabled={adicionando}>
          {adicionando ? 'Adicionando…' : '+ Adicionar item'}
        </button>
      </form>

      <div className="busca-wrapper">
        <span className="busca-icone" aria-hidden="true">
          <Search />
        </span>

        <input
          type="search"
          className="busca"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          placeholder="Pesquisar item em todos os setores..."
          aria-label="Pesquisar item"
        />
      </div>


      {/* Lançamento atual */}

      <div className="secao-cabecalho">
        <div>
          <h2>
            {termo ? 'Resultados da busca' : 'Lançamento atual'}
          </h2>

          <p className="secao-descricao">
            {itensDoLancamento.length} itens nesta lista
          </p>
        </div>
      </div>

      {itensDoLancamento.length > 0 ? (
        <ul className="lista-lancamento">
          {itensDoLancamento.map(renderItem)}
        </ul>
      ) : (
        <div className="lista-vazia">
          <span className="lista-vazia-icone">
            <ClipboardCheck />
          </span>

          <strong>Nenhum item contabilizado</strong>

          <p>
            Os itens que você adicionar ou contabilizar aparecerão aqui.
          </p>
        </div>
      )}

      {/* Catálogo anterior */}

      <details
        className="catalogo-anterior"
        open={Boolean(termo)}
      >
        <summary>
          <div className="catalogo-resumo">
            <div>
              <strong>
                {termo ? 'Outros itens encontrados' : 'Itens anteriores'}
              </strong>

              <small>
                {itensAnteriores.length} itens
              </small>
            </div>

            <span className="catalogo-seta">
              <ChevronDown />
            </span>
          </div>
        </summary>

        {itensAnteriores.length > 0 ? (
          <ul className="lista-lancamento">
            {itensAnteriores.map(renderItem)}
          </ul>
        ) : (
          <p className="catalogo-vazio">
            {termo
              ? 'Nenhum outro item encontrado.'
              : 'Não existem outros itens neste setor.'
            }
          </p>
        )}
      </details>


      {/* Salvamento fixo */}

      <footer>
        {aviso && (
          <p
            role="alert"
            className={aviso.erro ? 'erro' : 'ok'}
          >
            {aviso.texto}
          </p>
        )}

        <button
          className="principal"
          disabled={salvando}
          onClick={salvar}
        >
          {salvando ? 'Salvando…' : 'Salvar lançamento'}
        </button>
      </footer>
    </>
  )
}
