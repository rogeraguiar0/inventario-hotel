type InputQuantidadeProps = {
  value: string
  onChange: (value: string) => void
}

export function InputQuantidade({ value, onChange }: InputQuantidadeProps) {
  function alterarQuantidade(diferenca: number) {
    const atual = value === '' ? 0 : Number(value)

    const proxima = Math.max(
      0,
      Math.min(100000, atual + diferenca)
    )

    onChange(String(proxima))
  }

  return (
    <div className="quantidade-controle">
      <button
        type="button"
        className="quantidade-botao"
        onClick={() => alterarQuantidade(-1)}
        aria-label="Diminuir quantidade"
      >
        −
      </button>

      <input
        type="number"
        inputMode="numeric"
        min="0"
        max="100000"
        step="1"
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label="Quantidade"
      />

      <button
        type="button"
        className="quantidade-botao"
        onClick={() => alterarQuantidade(1)}
        aria-label="Aumentar quantidade"
      >
        +
      </button>
    </div>
  )
}
