import { expect, test } from 'vitest'
import { gerarMalha, type FormaCorpo, type V3 } from '../forma/malha.ts'
import { repousoBoiando, repousoSubmerso, type Postura } from './equilibrio.ts'
import { somar, type Conjunto, type Peca } from './massa.ts'
import { submerso, volumeTotal } from './volume.ts'

const AGUA = 0.000998
const forma = (comprimento: number, altura: number, largura: number, resto: Partial<FormaCorpo> = {}): FormaCorpo =>
  ({ comprimento, altura, largura, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5, ...resto })
const livre = (massa: number, posicao: V3): Peca => ({ tipo: 'livre', massa, volume: 0, posicao })

function boiar(f: FormaCorpo, densidade: number, pecas: Peca[], detalhe = 48) {
  const malha = gerarMalha(f, detalhe, detalhe)
  const conjunto = somar(volumeTotal(malha), { tipo: 'estimado', densidade, preenchimento: 1 }, pecas)
  return { malha, conjunto, postura: repousoBoiando(malha, conjunto, AGUA) }
}

function definida(p: Postura) {
  if (p.tipo !== 'definida') throw new Error(`postura ${p.tipo}`)
  return p
}

const perto = (valor: number, esperado: number, folga: number) => expect(Math.abs(valor - esperado)).toBeLessThanOrEqual(folga)

test('esfera com chumbo fora do centro para com o chumbo embaixo', () => {
  const p = definida(boiar(forma(40, 40, 40), 0.0005, [livre(5, [26, 0, -8])]).postura)
  perto(p.inclinacao, 36.87, 0.3)
  perto(p.rolagem!, 0, 0.3)
})

test('corpo alto e fino deita', () => {
  const p = definida(boiar(forma(100, 30, 10), 0.000499, []).postura)
  perto(p.inclinacao, 0, 0.5)
  perto(Math.abs(p.rolagem!), 90, 0.5)
})

test('boiando desloca o próprio peso', () => {
  const { malha, conjunto, postura } = boiar(forma(100, 20, 14), 0.0005, [livre(2, [60, 0, -5])])
  const p = definida(postura)
  perto(submerso(malha, p.cima, p.nivel!).volume * AGUA, conjunto.massa, 1e-4)
})

test('esfera sem peso: indefinida', () => {
  expect(boiar(forma(40, 40, 40), 0.0005, []).postura.tipo).toBe('indefinida')
})

test('muito leve termina e deita', () => {
  perto(Math.abs(definida(boiar(forma(100, 20, 14), 0.00005, []).postura).rolagem!), 90, 0.5)
})

test('quase suspensa termina com postura definida', () => {
  definida(boiar(forma(100, 20, 14), 0.0008, [livre(2.6, [60, 0, -4])]).postura)
})

test('malha 48 e 128 dão o mesmo ângulo', () => {
  const f = forma(100, 20, 14, { pico: 0.4, nariz: 0.6, cauda: 0.9 })
  const garateia = (posicao: V3): Peca => ({ tipo: 'pendurado', modelo: 'garateia', massa: 1.5, volume: 190, posicao })
  const pecas = [livre(2, [65, 0, -4]), garateia([45, 0, -10]), garateia([97, 0, 0])]
  const grossa = definida(boiar(f, 0.00045, pecas).postura)
  const fina = definida(boiar(f, 0.00045, pecas, 128).postura)
  perto(grossa.inclinacao, fina.inclinacao, 0.5)
})

test('espelhar a isca em y espelha só a rolagem', () => {
  const a = definida(boiar(forma(100, 20, 14), 0.0005, [livre(3, [60, 3, -4])]).postura)
  const b = definida(boiar(forma(100, 20, 14), 0.0005, [livre(3, [60, -3, -4])]).postura)
  // Chumbo no lado +y: esse lado desce, então a vertical vai para −y.
  expect(a.rolagem).toBeLessThan(-1)
  perto(a.rolagem!, -b.rolagem!, 0.05)
  perto(a.inclinacao, b.inclinacao, 0.05)
})

const CORPO = { volume: 10000, centro: [50, 0, 0] as V3 }
const comCentro = (centroMassa: V3): Conjunto => ({ massa: 12, centroMassa, volumePecas: 0, centroPecas: [0, 0, 0] })

test('submersa: centro de massa 3 mm atrás e 4 abaixo', () => {
  const p = definida(repousoSubmerso(CORPO, comCentro([53, 0, -4])))
  perto(p.inclinacao, 36.87, 0.01)
  perto(p.rolagem!, 0, 0.01)
  expect(p.nivel).toBeNull()
})

test('submersa com centros a 0.4 mm: indefinida', () => {
  expect(repousoSubmerso(CORPO, comCentro([50.4, 0, 0])).tipo).toBe('indefinida')
})

test('peso só um pouco de lado: a isca deita com ele para baixo', () => {
  const f = forma(166, 30, 20, { pico: 0.4, nariz: 0.6, cauda: 0.8, ventre: 0.55 })
  const deitar = (y: number) => {
    const malha = gerarMalha(f)
    const c = somar(volumeTotal(malha), { tipo: 'medido', massa: 25 }, [livre(2, [66, y, 0])])
    return definida(repousoBoiando(malha, c, AGUA)).rolagem!
  }
  perto(deitar(0.6), -91.5, 1)
  perto(deitar(-0.6), 91.5, 1)
})

test('isca redonda com peso no eixo: inclinação definida, rolagem livre', () => {
  const malha = gerarMalha(forma(100, 20, 20))
  const pecas: Peca[] = [livre(4, [65, 0, 0]), { tipo: 'pendurado', modelo: 'garateia', massa: 1.2, volume: 153, posicao: [100, 0, 0] }]
  const p = definida(repousoBoiando(malha, somar(volumeTotal(malha), { tipo: 'medido', massa: 8 }, pecas), AGUA))
  perto(p.inclinacao, 9.35, 0.3)
  expect(p.rolagem).toBeNull()
})

test('isca redonda extrema, quase livre para girar, também termina', () => {
  const malha = gerarMalha(forma(158.647, 37.691, 37.691, { pico: 0.95, nariz: 2, cauda: 2 }))
  const pecas: Peca[] = [livre(0.05914, [134.26, 0.0584, 2.8435]), { tipo: 'pendurado', modelo: 'garateia', massa: 2.0098, volume: 375.44, posicao: [158.647, 0, 0] }]
  const c = somar(volumeTotal(malha), { tipo: 'estimado', densidade: 0.0008153, preenchimento: 0.61 }, pecas)
  definida(repousoBoiando(malha, c, 0.001025))
})

test('na vertical não existe rolagem', () => {
  const p = definida(repousoSubmerso(CORPO, comCentro([55, 0, 0])))
  perto(p.inclinacao, 90, 1e-9)
  expect(p.rolagem).toBeNull()
})

test('o volume das peças também empurra para cima', () => {
  // 10000 mm³ em x=50 e 1000 em x=61: o centro deslocado é x=51, bem acima do centro de massa.
  const p = definida(repousoSubmerso(CORPO, { massa: 12, centroMassa: [51, 0, -5], volumePecas: 1000, centroPecas: [61, 0, 0] }))
  perto(p.inclinacao, 0, 1e-9)
})
