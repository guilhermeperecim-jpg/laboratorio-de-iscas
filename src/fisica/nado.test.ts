import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { chumbo, garateia } from '../pecas.ts'
import { simular, type Isca, type Resultado } from '../simular.ts'
import { criarNado, LIMITE, medirNado, resolver } from './nado.ts'

const com = (isca: Isca, cortes: number[]): Isca => ({ ...isca, forma: { ...isca.forma, cortes } })
const DUAS = [0.5], TRES = [0.36, 0.66]
const certo = { massa: 10, centroMassa: [50, 0, 0], centroVolume: [50, 0, 0], estado: 'suspensa', faltaParaSuspensa: 0 } as unknown as Extract<Resultado, { postura: unknown }>
const medir = (isca: Isca, v = 0.6) => medirNado(isca, v, certo)

test.each(Object.entries(EXEMPLOS).filter(([, e]) => !e.forma.cortes))('sem articulação nem barbela, o exemplo %s vai reto', (_, isca) => {
  expect(medir(isca)).toMatchObject({ vezes: 0, varre: 0 })
})

test('duas partes fazem curvas abertas; três nadam mais fechado e mais rápido', () => {
  const duas = medir(com(EXEMPLOS.boia, DUAS)), tres = medir(com(EXEMPLOS.boia, TRES))
  expect(duas.nariz).toBeGreaterThan(2 * tres.nariz)
  expect(tres.vezes).toBeGreaterThan(1.4 * duas.vezes)
  expect(tres.varre).toBeGreaterThan(15)
})

test('puxar mais rápido faz bater mais rápido, quase na mesma proporção', () => {
  const isca = com(EXEMPLOS.boia, TRES)
  const [lenta, rapida] = [0.3, 0.9].map((v) => medir(isca, v).vezes)
  expect(rapida / lenta).toBeGreaterThan(2.3)
  expect(rapida / lenta).toBeLessThan(3.8)
})

test('o nado é o mesmo em telas de 60 e de 144 Hz', () => {
  const [a, b] = [60, 144].map((hz) => {
    const n = criarNado(com(EXEMPLOS.boia, TRES))
    for (let i = 0; i < 1.5 * hz; i++) n.passo(1 / hz, 0.6)
    return n
  })
  a.angulos.forEach((x, i) => expect(Math.abs(x - b.angulos[i])).toBeLessThan(0.08))
})

test('sem puxar, nada se mexe sozinho', () => {
  const n = criarNado(com(EXEMPLOS.boia, TRES))
  for (let i = 0; i < 60; i++) n.passo(1 / 60, 0.8)
  for (let i = 0; i < 600; i++) n.passo(1 / 60, 0)
  const antes = [...n.angulos]
  for (let i = 0; i < 60; i++) n.passo(1 / 60, 0)
  n.angulos.forEach((x, i) => expect(Math.abs(x - antes[i])).toBeLessThan(0.06))
})

test('60 iscas quaisquer, na puxada mais rápida: nenhuma estoura, e a articulação segura', () => {
  let s = 7
  const sorte = (a: number, b: number) => { s = (s * 16807) % 2147483647; return a + ((b - a) * s) / 2147483647 }
  for (let i = 0; i < 60; i++) {
    const forma = {
      comprimento: sorte(40, 200), altura: sorte(8, 40), largura: sorte(6, 40), pico: sorte(0.2, 0.8), ventre: sorte(0.2, 0.8), nariz: sorte(0.5, 2), cauda: sorte(0.5, 2),
      cortes: [[], [sorte(0.2, 0.8)], [sorte(0.2, 0.4), sorte(0.6, 0.8)]][i % 3],
    }
    const x = sorte(0.1, 0.9) * forma.comprimento
    const n = criarNado({ forma, corpo: { tipo: 'medido', massa: sorte(0.1, 60) }, pecas: [chumbo(sorte(0.05, 10), [x, 0, 0]), garateia(sorte(0.05, 5), [x, 0, -1])], agua: 'doce' })
    for (let k = 0; k < 240; k++) n.passo(1 / 60, 1)
    expect(n.angulos.every(Number.isFinite), JSON.stringify(forma)).toBe(true)
    expect(Math.abs(n.lado)).toBeLessThan(1500)
    n.angulos.slice(1).forEach((a, k) => expect(Math.abs(a - n.angulos[k])).toBeLessThan(LIMITE + 0.25))
  }
}, 30_000)

test('devagar, a isca que afunda arrasta a cauda baixa; mais rápido, ela endireita; a que boia corre reta na superfície', () => {
  const inclinacao = (isca: Isca, v: number) => { const r = simular(isca); if (r.estado === 'erro') throw new Error(r.motivo); return medirNado(isca, v, r).inclinacao }
  const pesada: Isca = { ...EXEMPLOS.afunda, pecas: [chumbo(6, [35, 0, 0])] }
  expect(inclinacao(pesada, 0.3)).toBeGreaterThan(inclinacao(pesada, 1) + 3)
  expect(inclinacao(pesada, 1)).toBeGreaterThan(0)
  expect(inclinacao(EXEMPLOS.boia, 0.3)).toBe(0)
})

test('mudar uma medida com a isca nadando continua o nado de onde ele estava', () => {
  const n = criarNado(com(EXEMPLOS.boia, TRES))
  for (let i = 0; i < 180; i++) n.passo(1 / 60, 0.6)
  expect(criarNado(com(EXEMPLOS.suspensa, TRES), n).angulos).toEqual(n.angulos)
  expect(criarNado(com(EXEMPLOS.boia, DUAS), n).angulos).toHaveLength(2)
})

test('resolver lida com zero na diagonal e rejeita matriz singular', () => {
  const x = resolver([Float64Array.from([0, 2]), Float64Array.from([3, 1])], [4, 7])
  expect(x[0]).toBeCloseTo(5 / 3)
  expect(x[1]).toBeCloseTo(2)
  expect(() => resolver([Float64Array.from([1, 2]), Float64Array.from([2, 4])], [1, 2])).toThrow()
})
