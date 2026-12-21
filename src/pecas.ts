import type { Pendurado, PesoInterno } from './fisica/massa.ts'
import type { V3 } from './forma/malha.ts'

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
