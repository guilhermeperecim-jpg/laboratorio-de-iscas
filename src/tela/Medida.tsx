import { useId, useState, type CSSProperties, type Dispatch } from 'react'
import type { Acao } from './estado.ts'
import { ler, numero, type Textos } from './textos.ts'

interface Props {
  t: Textos
  nome: string
  valor: number
  min: number
  max: number
  passo: number
  unidade: string
  casas?: number
  mudar: (v: number) => void
  agir: Dispatch<Acao>
  semControle?: boolean
}

/** Campo para digitar e controle deslizante para o mesmo número. */
export function Medida({ t, nome, valor, min, max, passo, unidade, casas = 1, mudar, agir, semControle }: Props) {
  const [digitado, setDigitado] = useState<string | null>(null)
  const [aviso, setAviso] = useState(false)
  const id = useId()

  function confirmar() {
    if (digitado === null) return
    const v = ler(digitado)
    const vale = v >= min && v <= max
    setDigitado(null)
    setAviso(!vale)
    if (vale && numero(t, valor, casas) !== numero(t, v, casas)) mudar(v)
  }
  const terminar = () => agir({ tipo: 'terminar-gesto' })

  return (
    <div className="medida">
      <label htmlFor={id}>{nome}</label>
      <span className="campo">
        <input
          id={id} type="text" data-digitando={digitado !== null || undefined} inputMode="decimal" autoComplete="off"
          aria-invalid={aviso} aria-describedby={aviso ? `${id}-aviso` : undefined}
          value={digitado ?? numero(t, valor, casas)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => { setDigitado(e.target.value); setAviso(false) }}
          onBlur={confirmar}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirmar()
            if (e.key === 'Escape') setDigitado(null)
          }}
        />
        {unidade}
      </span>
      {!semControle && (
        <input
          type="range" aria-label={nome} min={min} max={max} step={passo} value={valor}
          aria-valuetext={`${numero(t, valor, casas)} ${unidade}`}
          style={{ '--cheio': `${(100 * (valor - min)) / (max - min)}%` } as CSSProperties}
          onPointerDown={(e) => e.button === 0 && agir({ tipo: 'comecar-gesto' })} onPointerUp={terminar} onPointerCancel={terminar}
          onKeyDown={(e) => { if (!e.repeat && /^(Arrow|Page|Home|End)/.test(e.key)) agir({ tipo: 'comecar-gesto' }) }} onKeyUp={terminar} onBlur={terminar}
          onChange={(e) => { setAviso(false); mudar(e.target.valueAsNumber) }}
        />
      )}
      {aviso && <p id={`${id}-aviso`} className="aviso" role="alert">{t.faixa(numero(t, min, casas), numero(t, max, casas))}</p>}
    </div>
  )
}
