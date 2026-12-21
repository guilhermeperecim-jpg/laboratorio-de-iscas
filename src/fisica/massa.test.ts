import { expect, test } from 'vitest'
import { somar, type PesoInterno } from './massa.ts'
import type { V3 } from '../forma/malha.ts'

const corpo = { volume: 10000, centro: [50, 0, 0] as V3 }
const macico = { tipo: 'estimado', densidade: 0.001, preenchimento: 1 } as const
const CAVIDADE = (Math.PI / 6) * 1000
const interno = (massa: number, posicao: V3): PesoInterno => ({ tipo: 'interno', massa, diametro: 10, posicao })

test('estimado sem peças', () => {
  const c = somar(corpo, { tipo: 'estimado', densidade: 0.001, preenchimento: 0.5 }, [])
  expect(c.massa).toBeCloseTo(5, 10)
  expect(c.centroMassa).toEqual([50, 0, 0])
  expect(c.volumePecas).toBe(0)
})

test('peso interno tira material da cavidade', () => {
  expect(somar(corpo, macico, [interno(5, [50, 0, 0])]).massa).toBeCloseTo((10000 - CAVIDADE) * 0.001 + 5, 10)
})

test('cavidade à frente joga o centro do corpo para trás', () => {
  const x = somar(corpo, macico, [interno(0, [30, 0, 0])]).centroMassa[0]
  expect(x).toBeCloseTo((10000 * 50 - CAVIDADE * 30) / (10000 - CAVIDADE), 10)
  expect(x).toBeGreaterThan(50)
})

test('medido usa o valor da balança, sem descontar a cavidade', () => {
  expect(somar(corpo, { tipo: 'medido', massa: 7 }, [interno(5, [50, 0, 0])]).massa).toBeCloseTo(12, 10)
})

test('pendurado soma volume; interno não', () => {
  const c = somar(corpo, macico, [interno(5, [50, 0, 0]), { tipo: 'pendurado', modelo: 'garateia', massa: 1.5, volume: 190, posicao: [90, 0, -3] }])
  expect(c.volumePecas).toBe(190)
  expect(c.centroPecas).toEqual([90, 0, -3])
})
