import { expect, test } from 'vitest'
import type { V3 } from '../forma/malha.ts'
import { parado, passoCorpo, passoGarateia, passoMola, type Corpo3D } from './movimento.ts'

const EM_PE: Corpo3D = { cima: [0, 0, 1], velCima: [0, 0, 0], nivel: { x: 0, v: 0 } }
const graus = (g: number): V3 => [-Math.sin((g * Math.PI) / 180), 0, Math.cos((g * Math.PI) / 180)]
function andar(c: Corpo3D, alvo: { cima: V3; nivel: number }, segundos: number, hz: number) {
  for (let i = 0; i < segundos * hz; i++) c = passoCorpo(c, alvo, 1 / hz)
  return c
}

test('o movimento é igual em 60 e em 144 Hz', () => {
  const alvo = { cima: graus(50), nivel: 12 }
  const a = andar(EM_PE, alvo, 1, 60)
  const b = andar(EM_PE, alvo, 1, 144)
  a.cima.forEach((v, i) => expect(v).toBeCloseTo(b.cima[i], 6))
  expect(a.nivel.x).toBeCloseTo(b.nivel.x, 6)
})

test('passa um pouco do ponto antes de assentar', () => {
  let m = { x: 0, v: 0 }
  let maior = 0
  for (let i = 0; i < 120; i++) { m = passoMola(m, 1, 1 / 60, 1.3, 0.45); maior = Math.max(maior, m.x) }
  expect(maior).toBeGreaterThan(1.05)
  expect(maior).toBeLessThan(1.35)
})

test('chega e fica parado', () => {
  const alvo = { cima: graus(50), nivel: 12 }
  expect(parado(EM_PE, alvo)).toBe(false)
  expect(parado(andar(EM_PE, alvo, 6, 60), alvo)).toBe(true)
})

test.each<[string, V3]>([['de cabeça para baixo', [0, 0, -1]], ['quase oposta', [1e-9, 0, -1]], ['de nariz para cima', [-1, 0, 0]]])('vira até ficar %s sem travar', (_, cima) => {
  let c = EM_PE
  for (let i = 0; i < 360; i++) {
    c = passoCorpo(c, { cima, nivel: 0 }, 1 / 60)
    expect(Math.hypot(...c.cima)).toBeCloseTo(1, 9)
  }
  expect(parado(c, { cima, nivel: 0 })).toBe(true)
})

test('trocar o alvo a cada quadro não gera NaN', () => {
  let c = EM_PE
  for (let i = 0; i < 600; i++) c = passoCorpo(c, { cima: graus((i * 37) % 360), nivel: i % 9 }, 1 / 60)
  expect([...c.cima, ...c.velCima, c.nivel.x].every(Number.isFinite)).toBe(true)
})

test('um minuto fora da aba: volta parada no alvo', () => {
  const alvo = { cima: graus(30), nivel: 5 }
  expect(parado(passoCorpo(EM_PE, alvo, 60), alvo)).toBe(true)
})

test('garateia fica para trás do movimento, com limite, e volta', () => {
  let m = { x: 0, v: 0 }
  for (let i = 0; i < 30; i++) m = passoGarateia(m, 1e6, 1 / 60)
  expect(m.x).toBeLessThan(0)
  expect(m.x).toBeGreaterThan(-Math.PI / 2)
  for (let i = 0; i < 600; i++) m = passoGarateia(m, 0, 1 / 60)
  expect(Math.abs(m.x)).toBeLessThan(1e-3)
})
