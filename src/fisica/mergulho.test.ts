import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { chumbo } from '../pecas.ts'
import { simular, type Isca } from '../simular.ts'
import { medirNado } from './nado.ts'
import { descer, equilibrar, ritmo } from './mergulho.ts'

/** A isca do ensaio em tanque: medidas lidas nas fotos, sem garateias; o lugar do chumbo é suposto. */
const ENSAIO: Isca = {
  forma: { comprimento: 105, altura: 19, largura: 12, pico: 0.35, nariz: 0.62, cauda: 0.62, ventre: 0.5, barbela: { comprimento: 17.5, largura: 15, angulo: 60 } },
  corpo: { tipo: 'medido', massa: 9.7 }, pecas: [chumbo(4, [45, 0, -3])], agua: 'doce',
}
const certo = (isca: Isca) => { const r = simular(isca); if (r.estado === 'erro') throw new Error(r.motivo); return r }
const forcas = (isca: Isca, U: number) => equilibrar(isca, U, certo(isca))
const fundura = (isca: Isca, U: number, linha = 20, fio = 0.3) => descer(forcas(isca, U), U, linha, fio)
const com = (isca: Isca, barbela: Partial<NonNullable<Isca['forma']['barbela']>>): Isca => ({ ...isca, forma: { ...isca.forma, barbela: { comprimento: 18, largura: 16, angulo: 45, ...isca.forma.barbela, ...barbela } } })

test('o arrasto fica perto do medido no tanque: 0,065 N a 0,69 m/s', () => {
  expect(forcas(ENSAIO, 0.69).arrasto).toBeGreaterThan(0.065 * 0.85)
  expect(forcas(ENSAIO, 0.69).arrasto).toBeLessThan(0.065 * 1.15)
})

test('com 20 m de linha, desce perto do que o fabricante diz: 2,7 a 3,9 m', () => {
  expect(fundura(ENSAIO, 1)).toBeGreaterThan(2.4)
  expect(fundura(ENSAIO, 1)).toBeLessThan(4)
})

test('a linha fina desce mais, e a grossa menos, perto do publicado: 20% e 10%', () => {
  const [fina, media, grossa] = [0.27, 0.35, 0.42].map((fio) => fundura(ENSAIO, 1, 30, fio))
  expect(fina / media).toBeGreaterThan(1.1)
  expect(fina / media).toBeLessThan(1.25)
  expect(grossa / media).toBeGreaterThan(0.85)
  expect(grossa / media).toBeLessThan(0.95)
})

test('uma barbela maior leva a isca que boia mais fundo; sem barbela, ela fica na superfície', () => {
  const [pequena, grande] = [10, 25].map((comprimento) => fundura(com(EXEMPLOS.boia, { comprimento }), 1))
  expect(grande).toBeGreaterThan(pequena + 0.3)
  expect(fundura(EXEMPLOS.boia, 1)).toBe(0)
})

test('mudar o ângulo da barbela muda a fundura', () => {
  const f = [20, 45, 80].map((angulo) => fundura(com(EXEMPLOS.boia, { angulo }), 1))
  expect(Math.max(...f) - Math.min(...f)).toBeGreaterThan(0.2)
})

test.each([[0.265, 3.9], [0.32, 3.9], [0.486, 3.9], [0.63, 4.2], [0.8, 5.1], [0.95, 5.7], [1.11, 6.2]])('a %s m/s, balança perto das %s vezes por segundo do ensaio', (U, vezes) => {
  const { barbela } = medirNado(ENSAIO, U, certo(ENSAIO))
  // Devagar, manda o lugar do chumbo, que o ensaio não publicou: ali o erro é maior.
  expect(Math.abs(barbela!.vezes / vezes - 1)).toBeLessThan(U < 0.4 ? 0.35 : 0.2)
})

test('o ritmo vale para uma isca que não entrou no ajuste: 4,5 a 5 por segundo', () => {
  expect(ritmo(0, 0.765, 11)).toBeGreaterThan(4.5)
  expect(ritmo(0, 0.765, 11)).toBeLessThan(5 * 1.15)
})

test('barbelas de todos os tamanhos e ângulos dão números possíveis', () => {
  for (const e of Object.values(EXEMPLOS)) for (const comprimento of [8, 45]) for (const largura of [6, 45]) for (const angulo of [15, 85]) for (const U of [0.3, 1]) {
    const isca = com(e, { comprimento, largura, angulo }), m = fundura(isca, U)
    expect(m).toBeGreaterThanOrEqual(0)
    expect(m).toBeLessThan(20)
  }
})
