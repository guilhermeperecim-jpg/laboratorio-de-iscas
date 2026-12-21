import { expect, test } from 'vitest'
import { AGUAS, ambiente, type CorDaAgua } from './ambiente.ts'

const media = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length
const passa = (a: CorDaAgua, luz: 'dia' | 'noite' = 'dia') => ambiente(a, luz).passa

test('quanto mais transparente a água, mais a isca aparece', () => {
  const ordem = (Object.keys(AGUAS) as CorDaAgua[]).sort((a, b) => AGUAS[a].secchi - AGUAS[b].secchi)
  expect(ordem[0]).toBe('barrenta')
  for (let i = 1; i < ordem.length; i++) expect(media(passa(ordem[i]))).toBeGreaterThan(media(passa(ordem[i - 1])))
})

test('a água cor de chá some com o azul, e a azul some com o vermelho', () => {
  expect(passa('cha')[0]).toBeGreaterThan(1.5 * passa('cha')[2])
  expect(passa('azul')[2]).toBeGreaterThan(passa('azul')[0])
})

test('à noite a luz da lanterna atravessa a água na ida e na volta', () => {
  for (const a of Object.keys(AGUAS) as CorDaAgua[]) {
    passa(a, 'noite').forEach((v, i) => expect(v).toBeCloseTo(passa(a)[i] ** 2, 6))
  }
})

test('o facho só acende a água à noite, e mais na barrenta que na limpa', () => {
  expect(ambiente('barrenta', 'dia').clarao).toEqual([0, 0, 0])
  expect(media(ambiente('barrenta', 'noite').clarao)).toBeGreaterThan(2 * media(ambiente('limpa', 'noite').clarao))
})

/** Contraste WCAG entre duas cores de tela. */
const contraste = (a: readonly number[], b: readonly number[]) => {
  const luz = (c: readonly number[]) => {
    const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [maior, menor] = [luz(a), luz(b)].sort((x, y) => y - x)
  return (maior + 0.05) / (menor + 0.05)
}
const CREME = [1, 0.965, 0.875]

test('o texto claro continua legível no meio de toda água, e no céu da noite', () => {
  for (const a of Object.keys(AGUAS) as CorDaAgua[]) {
    for (const luz of ['dia', 'noite'] as const) expect(contraste(CREME, ambiente(a, luz).meio)).toBeGreaterThan(4.5)
    expect(contraste(CREME, ambiente(a, 'noite').ceuBaixo)).toBeGreaterThan(7)
  }
})
