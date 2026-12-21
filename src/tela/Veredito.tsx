import { useEffect, useState } from 'react'
import type { NadoMedido } from '../fisica/nado.ts'
import { FIO, LINHA } from '../fisica/mergulho.ts'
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

/** O que a isca faz sendo recolhida. */
export interface Nadando extends NadoMedido { velocidade: number; comprimento: number; partes: number }

function frasesDoNado(t: Textos, n: Nadando): { palavra: string; linhas: string[] } {
  const corre = Math.abs(n.inclinacao) >= 1.5 ? [t.corre(numero(t, Math.abs(n.inclinacao), 0), n.inclinacao > 0)] : []
  const fim = t.puxadaA(numero(t, n.velocidade))
  const cauda = n.vezes ? [t.bate(numero(t, n.vezes)), t.varre(numero(t, n.varre / 10, n.varre < 100 ? 1 : 0))] : []
  if (n.barbela) {
    const { fundura, vezes } = n.barbela, funda = fundura >= 0.1
    return {
      palavra: funda ? t.desce.funda : t.desce.rasa,
      linhas: [
        funda ? t.fundura(numero(t, fundura), numero(t, LINHA), numero(t, FIO)) : t.naSuperficie,
        [...(n.partes === 1 ? [t.balanca(numero(t, vezes, 0))] : cauda), ...corre].join(' '), fim,
      ],
    }
  }
  if (!n.vezes) return { palavra: t.nado.reta, linhas: [t.semNado(n.partes === 1), ...corre, fim] }
  return {
    palavra: n.nariz > n.comprimento / 2 ? t.nado.aberto : t.nado.fechado,
    linhas: [cauda[0], [cauda[1], ...corre].join(' '), fim],
  }
}

export function Veredito({ t, resultado, nadando, falando }: { t: Textos; resultado: Resultado | null; nadando: Nadando | null; falando: boolean }) {
  const f = nadando && resultado?.estado !== 'erro' ? frasesDoNado(t, nadando) : resultado && frases(t, resultado)
  const texto = f ? `${f.palavra}. ${f.linhas.join(' ')}` : ''
  // O leitor de tela só ouve depois que a pessoa solta o controle.
  const [dito, setDito] = useState<{ t: Textos; texto: string } | null>(null)
  useEffect(() => {
    if (!falando) return
    const espera = setTimeout(() => setDito({ t, texto }), 500)
    return () => clearTimeout(espera)
  }, [falando, t, texto])

  return (
    <>
      <div id="veredito" className={resultado?.estado === 'erro' ? 'erro' : ''}>
        <h1>{f?.palavra}</h1>
        <div>{f?.linhas.map((l, i) => <p key={i}>{l}</p>)}</div>
      </div>
      <p className="so-leitor" aria-live="polite">{dito?.t === t ? dito.texto : ''}</p>
    </>
  )
}
