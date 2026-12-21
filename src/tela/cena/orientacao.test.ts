import { Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import type { V3 } from '../../forma/malha.ts'
import { orientar } from './orientacao.ts'

const nariz = (q: Quaternion) => new Vector3(-1, 0, 0).applyQuaternion(q)
const inclinada = (graus: number): V3 => [-Math.sin((graus * Math.PI) / 180), 0, Math.cos((graus * Math.PI) / 180)]
const tortas = [0, 0.5, -0.5, 2, -2, 3.1].map((giro) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), giro))

test.each(tortas)('acaba com o nariz para a esquerda, venha de onde vier (%#)', (inicio) => {
  const q = inicio.clone()
  let falta = 1
  for (let i = 0; i < 240; i++) falta = orientar(q, inclinada(20), 0.07)
  expect(falta).toBeLessThan(1e-3)
  expect(nariz(q).x).toBeCloseTo(-Math.cos(Math.PI / 9), 3)
  expect(nariz(q).y).toBeCloseTo(Math.sin(Math.PI / 9), 3)
  expect(nariz(q).z).toBeCloseTo(0, 3)
})

test('a vertical da isca fica sempre na vertical da água', () => {
  const q = tortas[3].clone()
  for (const g of [0, 40, 89, 90, 91, 140, 180]) {
    orientar(q, inclinada(g), 0.1)
    expect(new Vector3(...inclinada(g)).applyQuaternion(q).y).toBeCloseTo(1, 6)
  }
})

test('de pé, não gira à procura do nariz', () => {
  const q = new Quaternion()
  orientar(q, [-1, 0, 0], 1)
  const antes = q.clone()
  expect(orientar(q, [-1, 0, 0], 1)).toBe(0)
  expect(q.angleTo(antes)).toBeLessThan(1e-6)
})
