import type { V3 } from '../forma/malha.ts'

/** Fica numa cavidade fechada do corpo: não desloca água a mais. */
export interface PesoInterno { tipo: 'interno'; massa: number; diametro: number; posicao: V3 }
/** Garateia ou argola. `posicao` é o ponto de fixação, por onde ela puxa o corpo. */
export interface Pendurado { tipo: 'pendurado'; modelo: 'garateia' | 'argola'; massa: number; volume: number; posicao: V3 }
export interface PesoLivre { tipo: 'livre'; massa: number; volume: number; posicao: V3 }
export type Peca = PesoInterno | Pendurado | PesoLivre

export type PesoCorpo =
  | { tipo: 'estimado'; densidade: number; preenchimento: number }
  | { tipo: 'medido'; massa: number }

/** Massas em g, volumes em mm³. `volumePecas` não inclui os pesos internos. */
export interface Conjunto { massa: number; centroMassa: V3; volumePecas: number; centroPecas: V3 }

/** Média das posições, ponderada pelo peso de cada uma. */
function centroide(itens: { valor: number; posicao: V3 }[]): { total: number; centro: V3 } {
  const total = itens.reduce((s, i) => s + i.valor, 0)
  const eixo = (e: 0 | 1 | 2) => (total === 0 ? 0 : itens.reduce((s, i) => s + i.valor * i.posicao[e], 0) / total)
  return { total, centro: [eixo(0), eixo(1), eixo(2)] }
}

export function somar(corpo: { volume: number; centro: V3 }, peso: PesoCorpo, pecas: Peca[]): Conjunto {
  const cavidades = pecas
    .filter((p) => p.tipo === 'interno')
    .map((p) => ({ valor: -(Math.PI / 6) * p.diametro ** 3, posicao: p.posicao }))
  const material = centroide([{ valor: corpo.volume, posicao: corpo.centro }, ...cavidades])
  const massaCorpo = peso.tipo === 'medido' ? peso.massa : material.total * peso.densidade * peso.preenchimento

  const massas = centroide([
    { valor: massaCorpo, posicao: material.centro },
    ...pecas.map((p) => ({ valor: p.massa, posicao: p.posicao })),
  ])
  const volumes = centroide(pecas.filter((p) => p.tipo !== 'interno').map((p) => ({ valor: p.volume, posicao: p.posicao })))
  return { massa: massas.total, centroMassa: massas.centro, volumePecas: volumes.total, centroPecas: volumes.centro }
}
