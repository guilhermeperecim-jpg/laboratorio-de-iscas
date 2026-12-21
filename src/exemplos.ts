import { alturaDoLado, raioRelativo, type FormaCorpo } from './forma/malha.ts'
import { argola, chumbo, garateia } from './pecas.ts'
import type { Isca } from './simular.ts'

/** Isca com chumbo em `lugar` (0 no nariz, 1 na cauda) e `fundura` (0 no eixo, 1 na barriga), duas garateias e argola no nariz. */
function isca(forma: FormaCorpo, massaChumbo: number, lugar: number, fundura: number, massaGarateia: number): Isca {
  const { comprimento, altura, ventre } = forma
  const pico = forma.pico * comprimento
  return {
    forma,
    corpo: { tipo: 'estimado', densidade: 1.24, preenchimento: 0.45 },
    pecas: [
      chumbo(massaChumbo, [lugar * comprimento, 0, -fundura * altura * ventre]),
      garateia(massaGarateia, [pico, 0, -altura * ventre]),
      garateia(massaGarateia, [comprimento, 0, 0]),
      argola(0.15, [0, 0, 0]),
    ],
    agua: 'doce',
  }
}

const LONGA: FormaCorpo = { comprimento: 135, altura: 25, largura: 19, pico: 0.34, nariz: 0.6, cauda: 0.6, ventre: 0.52, cortes: [0.38, 0.68] }
const ARTICULADA: Isca = {
  forma: LONGA,
  corpo: { tipo: 'estimado', densidade: 1.24, preenchimento: 0.45 },
  pecas: [
    chumbo(3.5, [36, 0, -4]),
    chumbo(1.2, [73, 0, -3]),
    garateia(1.4, [25, 0, -alturaDoLado(LONGA, -1) * raioRelativo(LONGA, 25 / 135)]),
    garateia(1.4, [135, 0, 0]),
    argola(0.15, [0, 0, 0]),
  ],
  agua: 'doce',
}

export const EXEMPLOS: { boia: Isca; suspensa: Isca; afunda: Isca; articulada: Isca } = {
  boia: isca({ comprimento: 110, altura: 18, largura: 16, pico: 0.45, nariz: 0.6, cauda: 0.65, ventre: 0.5 }, 2.2, 0.55, 0.4, 1.4),
  suspensa: isca({ comprimento: 80, altura: 21, largura: 13, pico: 0.36, nariz: 0.65, cauda: 0.62, ventre: 0.55 }, 2.4, 0.26, 0.4, 1.3),
  afunda: isca({ comprimento: 62, altura: 17, largura: 13, pico: 0.42, nariz: 0.7, cauda: 0.68, ventre: 0.52 }, 2.4, 0.31, 0.3, 1),
  articulada: ARTICULADA,
}
