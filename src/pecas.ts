import type { Pendurado, PesoInterno, PesoLivre } from './fisica/massa.ts'
import { pesarBarbela } from './forma/barbela.ts'
import { raioRelativo, VAO, type FormaCorpo, type V3 } from './forma/malha.ts'

/** g/mm³ */
const CHUMBO = 0.01134
const ACO = 0.00785

/** Diâmetro da esfera de chumbo com essa massa. */
export const diametroChumbo = (massa: number) => Math.cbrt((6 * massa) / (Math.PI * CHUMBO))
export const volumeAco = (massa: number) => massa / ACO

export const chumbo = (massa: number, posicao: V3): PesoInterno => ({ tipo: 'interno', massa, diametro: diametroChumbo(massa), posicao })
const pendurado = (modelo: Pendurado['modelo']) => (massa: number, posicao: V3): Pendurado =>
  ({ tipo: 'pendurado', modelo, massa, volume: volumeAco(massa), posicao })
export const garateia = pendurado('garateia')
export const argola = pendurado('argola')

/** Dois olhais de arame de 1,2 mm, em g. */
const OLHAIS = 0.36
/** Os dois rasgos por onde os olhais entram, em mm³. */
const RASGOS = 178
/**
 * A barbela, que nunca vai na balança com o corpo, e o que cada articulação põe e tira dele:
 * olhais e pino de aço, nos rasgos, que enchem de água.
 */
export function ferragem(f: FormaCorpo, naBalanca: boolean): PesoLivre[] {
  const barbela = pesarBarbela(f)
  const juntas = (f.cortes ?? []).map((c): PesoLivre => {
    const x = c * f.comprimento - VAO.pino
    const aco = OLHAIS + Math.PI * 0.6 ** 2 * f.altura * raioRelativo(f, x / f.comprimento) * ACO
    return { tipo: 'livre', massa: naBalanca ? 0 : aco, volume: aco / ACO - RASGOS, posicao: [x, 0, 0] }
  })
  return barbela ? [...juntas, barbela] : juntas
}
