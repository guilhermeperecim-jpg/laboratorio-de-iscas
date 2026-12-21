import { expect, test } from 'vitest'
import { gerarMalha, type Malha, type V3 } from '../forma/malha.ts'
import { submerso, volumeTotal } from './volume.ts'

const Z: V3 = [0, 0, 1]
const elipsoide = (comprimento: number, altura: number, largura: number) =>
  gerarMalha({ comprimento, altura, largura, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 })

/** De 0 a cx; y e z centrados em 0. */
function caixa(cx: number, cy: number, cz: number): Malha {
  const posicoes: number[] = []
  for (const x of [0, cx]) for (const y of [-cy / 2, cy / 2]) for (const z of [-cz / 2, cz / 2]) posicoes.push(x, y, z)
  const faces = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
  return {
    posicoes: Float64Array.from(posicoes),
    indices: Uint32Array.from(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])),
  }
}

function perto(v: V3, esperado: V3, folga: number) {
  v.forEach((x, i) => expect(Math.abs(x - esperado[i])).toBeLessThan(folga))
}

test('elipsoide: volume a até 0,5% da fórmula, centro no meio', () => {
  const { volume, centro } = volumeTotal(elipsoide(100, 20, 14))
  expect(Math.abs(volume / ((Math.PI / 6) * 100 * 20 * 14) - 1)).toBeLessThan(0.005)
  perto(centro, [50, 0, 0], 0.01)
})

test('esfera de 40: volume a até 0,5% da fórmula', () => {
  expect(Math.abs(volumeTotal(elipsoide(40, 40, 40)).volume / ((Math.PI / 6) * 40 ** 3) - 1)).toBeLessThan(0.005)
})

test('caixa 100×10×20 cortada em z=0', () => {
  const r = submerso(caixa(100, 10, 20), Z, 0)
  expect(r.volume).toBeCloseTo(10000, 6)
  expect(r.areaLinha).toBeCloseTo(1000, 6)
  perto(r.centro, [50, 0, -5], 1e-6)
})

test('caixa inclinada 30° cortada pelo centro: metade do volume', () => {
  const cima: V3 = [-0.5, 0, Math.sqrt(3) / 2]
  expect(submerso(caixa(100, 10, 20), cima, 50 * cima[0]).volume).toBeCloseTo(10000, 6)
})

test('fora da água dá volume 0; toda dentro dá o total', () => {
  const m = elipsoide(100, 20, 14)
  expect(submerso(m, Z, -11).volume).toBe(0)
  const dentro = submerso(m, Z, 11)
  expect(dentro.volume).toBeCloseTo(volumeTotal(m).volume, 6)
  expect(dentro.areaLinha).toBeCloseTo(0, 6)
})

test('submerso + parte de cima = total', () => {
  const m = elipsoide(100, 20, 14)
  const direcoes: V3[] = [[0, 0, 1], [1, 0, 0], [0, 1, 0], [-0.6, 0, 0.8], [2 / 3, 2 / 3, 1 / 3]]
  for (const cima of direcoes) {
    const nivel = 50 * cima[0] + 2
    const deCima = submerso(m, cima.map((x) => -x) as V3, -nivel)
    expect(submerso(m, cima, nivel).volume + deCima.volume).toBeCloseTo(volumeTotal(m).volume, 6)
  }
})
