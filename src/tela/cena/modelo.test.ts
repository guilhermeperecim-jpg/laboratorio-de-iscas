import { expect, test } from 'vitest'
import { gerarMalha, gerarParte, type FormaCorpo } from '../../forma/malha.ts'
import { ANEIS, criarCasco, LADOS } from './modelo.ts'

const BASE: FormaCorpo = { comprimento: 90, altura: 20, largura: 14, pico: 0.4, nariz: 0.6, cauda: 0.8, ventre: 0.55 }
const FORMAS: [string, FormaCorpo][] = [
  ['comum', BASE],
  ['redonda', { ...BASE, comprimento: 40, altura: 40, largura: 40, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 }],
  ['comprida', { ...BASE, comprimento: 200, altura: 8, largura: 6 }],
  ['pontuda', { ...BASE, nariz: 2, cauda: 2 }],
  ['barriguda', { ...BASE, pico: 0.8, ventre: 0.9 }],
]

test.each(FORMAS)('a malha vista é a mesma forma da malha calculada: %s', (_, forma) => {
  const casco = criarCasco()
  casco.moldar(forma)
  const vista = casco.geometria.getAttribute('position').array
  const calculada = gerarMalha(forma, ANEIS, LADOS).posicoes
  expect(vista).toHaveLength(calculada.length)
  expect(calculada.every((v, i) => Math.abs(v - vista[i]) < 0.001)).toBe(true)
})

test.each(FORMAS)('as normais têm tamanho 1 e apontam para fora: %s', (_, forma) => {
  const casco = criarCasco()
  casco.moldar(forma)
  const p = casco.geometria.getAttribute('position')
  const n = casco.geometria.getAttribute('normal')
  for (let i = 0; i < n.count; i++) {
    expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4)
    expect(n.getY(i) * p.getY(i) + n.getZ(i) * p.getZ(i)).toBeGreaterThanOrEqual(-1e-6)
  }
  expect(n.getX(0)).toBeCloseTo(-1, 4)
  expect(n.getX(n.count - 1)).toBeCloseTo(1, 4)
})

test('mudar a forma reaproveita a mesma malha', () => {
  const casco = criarCasco()
  casco.moldar(BASE)
  const { geometria } = casco
  const antes = geometria.getAttribute('position').array
  casco.moldar({ ...BASE, comprimento: 150 })
  expect(casco.geometria).toBe(geometria)
  expect(geometria.getAttribute('position').array).toBe(antes)
  expect(Math.max(...antes)).toBeCloseTo(150, 3)
})

test.each([0, 1, 2])('a parte %s da isca articulada também é a mesma da calculada', (k) => {
  const forma = { ...BASE, cortes: [0.35, 0.7] }, casco = criarCasco()
  casco.moldar(forma, k)
  const vista = casco.geometria.getAttribute('position').array
  const calculada = gerarParte(forma, k, ANEIS, LADOS).posicoes
  expect(calculada.every((v, i) => Math.abs(v - vista[i]) < 0.001)).toBe(true)
  const lugar = casco.geometria.getAttribute('lugar')
  for (let i = 0; i < lugar.count; i++) expect(lugar.getX(i)).toBeCloseTo(vista[3 * i] / forma.comprimento, 5)
})
