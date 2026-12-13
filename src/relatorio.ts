import ExcelJS from 'exceljs'
import { SETORES, UNIDADES } from './supabase'

export type LinhaRelatorio = {
  item_id: number; quantidade: number; validade: string | null; unidade: string; aberto: boolean
  itens: { nome: string; setor: string }
}

const MEL = 'FFF2B705', CLARO = 'FFFFF6D6', TINTA = 'FF2B2115', AMBAR = 'FF855B00'
const nomeSetor = (id: string) => SETORES.find(s => s[0] === id)?.[1] ?? id
const az = (a: string, b: string) => a.localeCompare(b, 'pt-BR')
// Datas em UTC para o Excel mostrar o mesmo dia.
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`)
const hojeISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

export async function gerarRelatorio(plantao: string, envios: LinhaRelatorio[]) {
  // Soma lançamentos repetidos do plantão.
  const somado = new Map<string, LinhaRelatorio>()
  for (const l of envios) {
    const chave = [l.item_id, l.unidade, l.aberto, l.validade].join('|')
    const atual = somado.get(chave)
    if (atual) atual.quantidade += l.quantidade
    else somado.set(chave, { ...l })
  }
  const ordem = SETORES.map(s => s[0] as string)
  const linhas = [...somado.values()].sort((a, b) =>
    ordem.indexOf(a.itens.setor) - ordem.indexOf(b.itens.setor) || az(a.itens.nome, b.itens.nome) ||
    (a.validade ?? '9').localeCompare(b.validade ?? '9'))

  const hoje = hojeISO()
  const dias = (v: string) => Math.round((dia(v).getTime() - dia(hoje).getTime()) / 86400000)
  const soma = (l: LinhaRelatorio[]) => l.reduce((t, x) => t + x.quantidade, 0)
  const produtos = (l: LinhaRelatorio[]) => new Set(l.map(x => x.item_id)).size
  const unidades = UNIDADES.filter(u => linhas.some(l => l.unidade === u))
  const setores = ordem.filter(s => linhas.some(l => l.itens.setor === s))

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Relatório', {
    views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    headerFooter: { oddFooter: '&CPágina &P de &N' },
  })
  const largura = Math.max(6, 2 + unidades.length)
  ws.columns = Array.from({ length: largura }, (_, i) => ({ width: [46, 14, 11, 12, 13, 9][i] ?? 10 }))

  type Valor = string | number | Date
  const linha = (valores: Valor[], estilo: { negrito?: boolean; italico?: boolean; fundo?: string; cor?: string; tamanho?: number; borda?: boolean } = {}) => {
    const row = ws.addRow(valores)
    row.eachCell((c, col) => {
      c.font = { name: 'Arial', size: estilo.tamanho ?? 10, bold: estilo.negrito, italic: estilo.italico, color: { argb: estilo.cor ?? TINTA } }
      c.alignment = { vertical: 'middle', horizontal: col === 1 ? 'left' : 'center' }
      if (estilo.borda !== false) c.border = { bottom: { style: 'thin', color: { argb: 'FFE9E2D0' } } }
      if (estilo.fundo) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: estilo.fundo } }
      if (c.value instanceof Date) c.numFmt = 'dd/mm/yyyy'
    })
    return row
  }
  const cabecalho = (nomes: string[]) => linha(nomes, { negrito: true, fundo: MEL })
  const titulo = (texto: string) => {
    ws.addRow([])
    linha([texto], { negrito: true, tamanho: 13, cor: AMBAR, borda: false })
  }
  const barras = (coluna: string, de: number, ate: number) => {
    if (ate < de) return
    ws.addConditionalFormatting({
      ref: `${coluna}${de}:${coluna}${ate}`,
      rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: MEL } } as unknown as ExcelJS.ConditionalFormattingRule],
    })
  }

  linha(['Ouro Mel: relatório de inventário do plantão'], { negrito: true, tamanho: 16, borda: false })
  linha(['Plantão', dia(plantao)])
  linha(['Emitido em', dia(hoje)])

  titulo('1. Resumo')
  cabecalho(['Indicador', 'Valor'])
  linha(['Itens lançados no plantão (produtos diferentes)', produtos(linhas)], { negrito: true })
  linha(['Total em estoque (todas as unidades)', soma(linhas)], { negrito: true })
  for (const u of unidades) linha([`   dos quais em ${u}`, soma(linhas.filter(l => l.unidade === u))])

  titulo('2. Divisão por setor')
  cabecalho(['Setor', 'Itens', ...unidades.map(u => `Qtd. ${u}`)])
  const inicioSetor = ws.rowCount + 1
  for (const s of setores) {
    const doSetor = linhas.filter(l => l.itens.setor === s)
    linha([nomeSetor(s), produtos(doSetor), ...unidades.map(u => soma(doSetor.filter(l => l.unidade === u)))])
  }
  barras('B', inicioSetor, ws.rowCount)

  titulo('3. Validade')
  const faixas = [
    { nome: 'Vencidos', de: -Infinity, ate: -1, cor: 'FFF6C7C3' },
    { nome: 'Vencem em até 7 dias', de: 0, ate: 7, cor: 'FFFFD0A8' },
    { nome: 'Vencem de 8 a 30 dias', de: 8, ate: 30, cor: 'FFFFE08A' },
    { nome: 'Vencem de 31 a 60 dias', de: 31, ate: 60, cor: CLARO },
  ].map(f => ({
    ...f,
    itens: linhas.filter(l => l.validade && l.quantidade > 0 && dias(l.validade) >= f.de && dias(l.validade) <= f.ate)
      .sort((a, b) => a.validade!.localeCompare(b.validade!)),
  }))
  cabecalho(['Faixa', 'Linhas', 'Quantidade'])
  for (const f of faixas) linha([f.nome, f.itens.length, soma(f.itens)])
  for (const f of faixas) {
    ws.addRow([])
    linha([f.nome], { negrito: true, borda: false })
    if (!f.itens.length) { linha(['Nenhum item'], { italico: true, borda: false }); continue }
    cabecalho(['Item', 'Setor', 'Unidade', 'Quantidade', 'Validade', 'Dias'])
    for (const l of f.itens)
      linha([l.itens.nome, nomeSetor(l.itens.setor), l.unidade, l.quantidade, dia(l.validade!), dias(l.validade!)], { fundo: f.cor })
  }

  // Ranking: total por item e unidade, somando validades e abertos.
  const totais = new Map<string, LinhaRelatorio>()
  for (const l of linhas) {
    const chave = `${l.item_id}|${l.unidade}`
    const t = totais.get(chave)
    if (t) t.quantidade += l.quantidade
    else totais.set(chave, { ...l })
  }
  const lista = [...totais.values()]
  const ranking = (nome: string, itens: LinhaRelatorio[]) => {
    titulo(nome)
    cabecalho(['Item', 'Setor', 'Unidade', 'Quantidade'])
    const de = ws.rowCount + 1
    for (const l of itens) linha([l.itens.nome, nomeSetor(l.itens.setor), l.unidade, l.quantidade])
    barras('D', de, ws.rowCount)
  }
  ws.getRow(ws.rowCount).addPageBreak()
  ranking('4. 10 itens com maior quantidade',
    [...lista].sort((a, b) => b.quantidade - a.quantidade || az(a.itens.nome, b.itens.nome)).slice(0, 10))
  const menores = [...lista].sort((a, b) => a.quantidade - b.quantidade || az(a.itens.nome, b.itens.nome))
  ranking('5. 10 itens com menor quantidade', menores.slice(0, 10))
  if (menores.length > 10 && menores[10].quantidade === menores[9].quantidade) {
    const q = menores[9].quantidade
    linha([`${menores.filter(l => l.quantidade === q).length} itens empatados com ${q}; entre eles, a ordem é alfabética.`], { italico: true, borda: false })
  }

  ws.getRow(ws.rowCount).addPageBreak()
  titulo('6. Todos os itens do plantão, por setor')
  for (const s of setores) {
    ws.addRow([])
    linha([nomeSetor(s)], { negrito: true, tamanho: 12, borda: false })
    cabecalho(['Item', 'Unidade', 'Quantidade', 'Validade', 'Em aberto'])
    for (const l of linhas.filter(x => x.itens.setor === s))
      linha([l.itens.nome, l.unidade, l.quantidade, l.validade ? dia(l.validade) : '—', l.aberto ? 'Sim' : ''])
  }

  const dados = wb.addWorksheet('Dados', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' },
  })
  dados.columns = ['Setor', 'Item', 'Unidade', 'Em aberto', 'Quantidade', 'Validade']
    .map((header, i) => ({ header, width: [14, 40, 10, 11, 13, 13][i] }))
  for (const l of linhas)
    dados.addRow([nomeSetor(l.itens.setor), l.itens.nome, l.unidade, l.aberto ? 'Sim' : 'Não', l.quantidade, l.validade ? dia(l.validade) : null])
  dados.getColumn(6).numFmt = 'dd/mm/yyyy'
  dados.getRow(1).font = { bold: true }
  dados.autoFilter = { from: 'A1', to: `F${linhas.length + 1}` }

  const buffer = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `Relatorio Ouro Mel ${plantao}.xlsx`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
