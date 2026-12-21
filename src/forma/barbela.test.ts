import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { simular } from '../simular.ts'
import { contornoDaBarbela, lugarDaBarbela, pesarBarbela } from './barbela.ts'
import { alturaDoLado, raioRelativo } from './malha.ts'

const f = { ...EXEMPLOS.boia.forma, barbela: { comprimento: 20, largura: 16, angulo: 30 } }

test('sai da barriga e aponta para a frente e para baixo, no ângulo pedido', () => {
  const { raiz, direcao } = lugarDaBarbela(f)!
  expect(raiz[2]).toBeCloseTo(-alturaDoLado(f, -1) * raioRelativo(f, raiz[0] / f.comprimento))
  expect(Math.atan2(-direcao[2], -direcao[0]) * 180 / Math.PI).toBeCloseTo(30)
  expect(lugarDaBarbela(EXEMPLOS.boia.forma)).toBeNull()
})

test('o contorno tem o comprimento e a largura pedidos', () => {
  const c = contornoDaBarbela(f)
  expect(Math.max(...c.map(([s]) => s))).toBeCloseTo(20)
  expect(2 * Math.max(...c.map(([, y]) => y))).toBeCloseTo(16, 1)
})

test('pesa como uma placa de plástico, e o peso fica no meio dela, à frente da raiz', () => {
  const { massa, volume, posicao } = pesarBarbela(f)!
  expect(volume).toBeGreaterThan(0.7 * 20 * 16 * 1.6)
  expect(volume).toBeLessThan(20 * 16 * 1.6)
  expect(massa).toBeCloseTo(volume * 0.00124)
  expect(posicao[0]).toBeLessThan(lugarDaBarbela(f)!.raiz[0])
})

test('entra na conta da isca parada: mais pesada e com o nariz mais baixo', () => {
  const [sem, comBarbela] = [EXEMPLOS.suspensa, { ...EXEMPLOS.suspensa, forma: { ...EXEMPLOS.suspensa.forma, barbela: f.barbela } }].map((i) => simular(i))
  if (sem.estado === 'erro' || comBarbela.estado === 'erro') throw new Error()
  expect(comBarbela.massa).toBeCloseTo(sem.massa + pesarBarbela({ ...EXEMPLOS.suspensa.forma, barbela: f.barbela })!.massa)
  expect(comBarbela.centroMassa[0]).toBeLessThan(sem.centroMassa[0])
})

test.each([{ comprimento: 0 }, { largura: NaN }, { angulo: 200 }])('medida que não vale: %o', (ruim) => {
  expect(simular({ ...EXEMPLOS.boia, forma: { ...f, barbela: { ...f.barbela, ...ruim } } })).toMatchObject({ estado: 'erro', motivo: 'medida-invalida' })
})
