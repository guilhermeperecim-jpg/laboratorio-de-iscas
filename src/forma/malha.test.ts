import { expect, test } from 'vitest'
import { dentroDoCorpo, gerarMalha, type FormaCorpo, type Malha } from './malha.ts'

const ELIPSOIDE: FormaCorpo = { comprimento: 100, altura: 20, largura: 14, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 }

function limites(m: Malha, eixo: 0 | 1 | 2): [number, number] {
  const valores = m.posicoes.filter((_, i) => i % 3 === eixo)
  return [Math.min(...valores), Math.max(...valores)]
}

test.each([ELIPSOIDE, { ...ELIPSOIDE, pico: 0.3, cauda: 1.2, ventre: 0.7 }])('malha é fechada: cada aresta aparece uma vez em cada sentido', (forma) => {
  const { indices } = gerarMalha(forma)
  const arestas = new Map<string, number>()
  for (let i = 0; i < indices.length; i += 3) {
    const t = [indices[i], indices[i + 1], indices[i + 2]]
    for (let k = 0; k < 3; k++) {
      const chave = `${t[k]}>${t[(k + 1) % 3]}`
      arestas.set(chave, (arestas.get(chave) ?? 0) + 1)
    }
  }
  for (const [chave, vezes] of arestas) {
    const [a, b] = chave.split('>')
    expect(vezes).toBe(1)
    expect(arestas.get(`${b}>${a}`)).toBe(1)
  }
})

test('respeita as medidas pedidas', () => {
  const m = gerarMalha(ELIPSOIDE)
  expect(limites(m, 0)).toEqual([0, 100])
  const [yMin, yMax] = limites(m, 1)
  const [zMin, zMax] = limites(m, 2)
  for (const [valor, esperado] of [[yMin, -7], [yMax, 7], [zMin, -10], [zMax, 10]]) {
    expect(Math.abs(valor - esperado)).toBeLessThan(0.1)
  }
})

test('ventre 0.7 deixa 70% da altura embaixo', () => {
  const [zMin, zMax] = limites(gerarMalha({ ...ELIPSOIDE, ventre: 0.7 }), 2)
  expect(Math.abs(zMin + 14)).toBeLessThan(0.1)
  expect(Math.abs(zMax - 6)).toBeLessThan(0.1)
})

test('dentroDoCorpo', () => {
  expect(dentroDoCorpo(ELIPSOIDE, [50, 0, 0])).toBe(true)
  expect(dentroDoCorpo(ELIPSOIDE, [50, 0, 9.9])).toBe(true)
  expect(dentroDoCorpo(ELIPSOIDE, [50, 0, 10.1])).toBe(false)
  expect(dentroDoCorpo(ELIPSOIDE, [-1, 0, 0])).toBe(false)
  expect(dentroDoCorpo(ELIPSOIDE, [2, 0, 8])).toBe(false)
})

const ARTICULADA = { ...ELIPSOIDE, cortes: [0.35, 0.65] }

test('o corpo articulado são partes fechadas, com um vão entre elas', () => {
  const m = gerarMalha(ARTICULADA), arestas = new Map<string, number>()
  for (let i = 0; i < m.indices.length; i += 3) for (let k = 0; k < 3; k++) {
    const [a, b] = [m.indices[i + k], m.indices[i + ((k + 1) % 3)]]
    arestas.set(`${a}>${b}`, (arestas.get(`${a}>${b}`) ?? 0) + 1)
  }
  for (const [chave, vezes] of arestas) { expect(vezes).toBe(1); expect(arestas.get(chave.split('>').reverse().join('>'))).toBe(1) }
  for (let i = 0; i < m.posicoes.length; i += 3) for (const c of [35, 65]) expect(Math.abs(m.posicoes[i] - c)).toBeGreaterThan(0.39)
  expect(limites(m, 0)).toEqual([0, 100])
})

test('dentro do vão não é dentro do corpo, e ele abre para os lados', () => {
  expect(dentroDoCorpo(ARTICULADA, [35.2, 0, 0])).toBe(false)
  expect(dentroDoCorpo(ARTICULADA, [36, 0, 0])).toBe(true)
  expect(dentroDoCorpo(ARTICULADA, [36, 5, 0])).toBe(false)
})
