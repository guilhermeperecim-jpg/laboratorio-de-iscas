import { useEffect, useState } from 'react'
import type { Resultado } from '../simular.ts'
import { numero, type Textos } from './textos.ts'

type Certo = Extract<Resultado, { postura: unknown }>

function posicao(t: Textos, { postura: p }: Certo): string {
  if (p.tipo === 'indefinida') return t.semPosicao
  const graus = Math.abs(p.inclinacao)
  const cima = p.inclinacao > 0
  const nariz = graus < 0.5 ? t.reta : graus > 80 ? t.emPe(cima) : t.inclinada(numero(t, graus, 0), cima)
  const lado = p.rolagem === null ? (graus > 80 ? '' : t.giraLivre) : Math.abs(p.rolagem) > 5 ? t.deitada : ''
  return `${nariz}${lado}.`
}

function frases(t: Textos, r: Resultado): { palavra: string; linhas: string[] } {
  if (r.estado === 'erro') {
    const naoCoube = r.motivo === 'peso-fora-do-corpo' || r.motivo === 'pesos-sobrepostos'
    return { palavra: naoCoube ? t.naoCoube : t.semConta, linhas: [t.motivo[r.motivo]] }
  }
  const falta = numero(t, Math.abs(r.faltaParaSuspensa))
  const ajuste = r.estado === 'suspensa' ? t.noPonto : r.faltaParaSuspensa > 0 ? t.cabem(falta) : t.tire(falta)
  const linhas = [posicao(t, r), `${t.pesa(numero(t, r.massa))} ${ajuste}`]
  if (r.estado === 'afunda') linhas.push(t.semQueda)
  return { palavra: t.estado[r.estado], linhas }
}

export function Veredito({ t, resultado, falando }: { t: Textos; resultado: Resultado | null; falando: boolean }) {
  const f = resultado && frases(t, resultado)
  const texto = f ? `${f.palavra}. ${f.linhas.join(' ')}` : ''
  // O leitor de tela só ouve depois que a pessoa solta o controle.
  const [dito, setDito] = useState('')
  useEffect(() => {
    if (!falando) return
    const espera = setTimeout(() => setDito(texto), 500)
    return () => clearTimeout(espera)
  }, [falando, texto])

  return (
    <>
      <div id="veredito" className={resultado?.estado === 'erro' ? 'erro' : ''}>
        <h1>{f?.palavra}</h1>
        <div>{f?.linhas.map((l, i) => <p key={i}>{l}</p>)}</div>
      </div>
      <p className="so-leitor" aria-live="polite">{dito}</p>
    </>
  )
}
