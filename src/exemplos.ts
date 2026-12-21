import type { Pendurado, PesoInterno } from './fisica/massa.ts'
import type { FormaCorpo, V3 } from './forma/malha.ts'
import type { Isca } from './simular.ts'

const FORMA: FormaCorpo = { comprimento: 90, altura: 20, largura: 14, pico: 0.4, nariz: 0.6, cauda: 0.8, ventre: 0.55 }

/** Esfera de chumbo (11,34 g/cm³), com o diâmetro que essa massa pede. */
const chumbo = (massa: number, posicao: V3): PesoInterno => ({
  tipo: 'interno',
  massa,
  diametro: Math.cbrt((6 * massa) / (Math.PI * 0.01134)),
  posicao,
})
/** Garateia com argola, de aço (7,85 g/cm³). */
const garateia = (posicao: V3): Pendurado => ({ tipo: 'pendurado', massa: 1.2, volume: 1.2 / 0.00785, posicao })

const isca = (massaChumbo: number): Isca => ({
  forma: FORMA,
  corpo: { tipo: 'estimado', densidade: 1.24, preenchimento: 0.45 },
  pecas: [chumbo(massaChumbo, [30, 0, -4]), garateia([38, 0, -11]), garateia([90, 0, 0])],
  agua: 'doce',
})

export const EXEMPLOS: { boia: Isca; suspensa: Isca; afunda: Isca } = {
  boia: isca(1),
  suspensa: isca(3.25),
  afunda: isca(4),
}
