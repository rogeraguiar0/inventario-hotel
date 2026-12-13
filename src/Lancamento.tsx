import { useEffect, useState, type FormEvent } from 'react'
import { supabase, SETORES, type Item } from './supabase'

type Lote = { quantidade: string; validade: string }
type Rascunho = { id: string; lotes: Record<number, Lote[]> }

const novo = (): Rascunho => ({ id: crypto.randomUUID(), lotes: {} })
const VAZIO: Lote = { quantidade: '', validade: '' }

function ler(chave: string): Rascunho {
  try {
    const salvo = localStorage.getItem(chave)
    if (salvo) return JSON.parse(salvo)
  } catch { /* armazenamento indisponível: segue sem rascunho */ }
  return novo()
}

export default function Lancamento({ usuario }: { usuario: string }) {
  const chave = `inventario-rascunho-${usuario}`
  const [itens, setItens] = useState<Item[]>([])
  const [setor, setSetor] = useState<string>(SETORES[0][0])
  const [rascunho, setRascunho] = useState(() => ler(chave))
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean }>()
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    const { data, error } = await supabase.from('itens').select('id,setor,nome').eq('ativo', true).order('nome')
    if (error) setAviso({ texto: 'Erro ao carregar os itens. Verifique a internet e recarregue.', erro: true })
    else setItens(data)
  }
  useEffect(() => { carregar() }, [])

  // O rascunho sobrevive a recarregar a página ou a uma interrupção no balcão.
  useEffect(() => {
    try { localStorage.setItem(chave, JSON.stringify(rascunho)) } catch { /* ignora */ }
  }, [chave, rascunho])

  const lotes = (id: number) => rascunho.lotes[id] ?? [VAZIO]
  const mudar = (id: number, i: number, campo: keyof Lote, valor: string) =>
    setRascunho(r => {
      const lista = [...(r.lotes[id] ?? [VAZIO])]
      lista[i] = { ...lista[i], [campo]: valor }
      return { ...r, lotes: { ...r.lotes, [id]: lista } }
    })
  const contado = (id: number) => lotes(id).some(l => l.quantidade !== '')

  async function adicionarItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const nome = String(new FormData(form).get('nome')).trim()
    if (!nome) return
    const { error } = await supabase.from('itens').insert({ setor, nome })
    if (error) {
      setAviso({ texto: error.code === '23505' ? 'Esse item já existe neste setor (se não aparece, está desativado).' : 'Não foi possível adicionar o item.', erro: true })
      return
    }
    form.reset()
    setAviso(undefined)
    await carregar()
  }

  async function salvar() {
    const linhas: { item_id: number; quantidade: number; validade: string | null }[] = []
    for (const item of itens) {
      for (const l of lotes(item.id)) {
        if (l.quantidade === '') {
          if (l.validade) return setAviso({ texto: `${item.nome}: há validade sem quantidade.`, erro: true })
          continue
        }
        const q = Number(l.quantidade)
        if (!Number.isInteger(q) || q < 0 || q > 100000)
          return setAviso({ texto: `${item.nome}: quantidade inválida.`, erro: true })
        if (linhas.some(x => x.item_id === item.id && x.validade === (l.validade || null)))
          return setAviso({ texto: `${item.nome}: validade repetida. Some as quantidades.`, erro: true })
        linhas.push({ item_id: item.id, quantidade: q, validade: l.validade || null })
      }
    }
    if (!linhas.length) return setAviso({ texto: 'Preencha pelo menos uma quantidade.', erro: true })

    const faltam = itens.filter(i => !contado(i.id)).length
    if (faltam && !window.confirm(`${faltam} item(ns) sem contagem. Salvar mesmo assim?`)) return

    setSalvando(true)
    const { error } = await supabase.rpc('salvar_inventario', { p_id: rascunho.id, p_linhas: linhas })
    setSalvando(false)
    if (error) return setAviso({ texto: 'Não salvou. Sua contagem continua aqui; tente novamente.', erro: true })
    setRascunho(novo())
    setAviso({ texto: 'Inventário salvo.' })
  }

  const doSetor = itens.filter(i => i.setor === setor)

  return (
    <>
      <div className="setores">
        {SETORES.map(([id, nome]) => {
          const total = itens.filter(i => i.setor === id)
          return (
            <button key={id} aria-pressed={setor === id} onClick={() => setSetor(id)}>
              {nome} <small>{total.filter(i => contado(i.id)).length}/{total.length}</small>
            </button>
          )
        })}
      </div>

      <ul>
        {doSetor.map(item => (
          <li key={item.id}>
            <strong>{item.nome}</strong>
            {lotes(item.id).map((l, i) => (
              <div className="lote" key={i}>
                <label>Quantidade
                  <input type="number" inputMode="numeric" min="0" step="1" value={l.quantidade}
                    onChange={e => mudar(item.id, i, 'quantidade', e.target.value)} />
                </label>
                <label>Validade (opcional)
                  <input type="date" value={l.validade} onChange={e => mudar(item.id, i, 'validade', e.target.value)} />
                </label>
              </div>
            ))}
            <button className="link" onClick={() =>
              setRascunho(r => ({ ...r, lotes: { ...r.lotes, [item.id]: [...(r.lotes[item.id] ?? [VAZIO]), VAZIO] } }))}>
              + outra validade
            </button>
          </li>
        ))}
        {!doSetor.length && <li>Nenhum item neste setor ainda.</li>}
      </ul>

      <form onSubmit={adicionarItem} className="adicionar">
        <input name="nome" maxLength={80} placeholder="Item que não está na lista" aria-label="Nome do novo item" />
        <button>Adicionar</button>
      </form>

      <footer>
        {aviso && <p role="alert" className={aviso.erro ? 'erro' : 'ok'}>{aviso.texto}</p>}
        <button className="principal" disabled={salvando} onClick={salvar}>
          {salvando ? 'Salvando…' : 'Salvar inventário'}
        </button>
      </footer>
    </>
  )
}
