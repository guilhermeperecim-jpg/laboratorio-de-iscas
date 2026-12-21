import { expect, test } from 'vitest'
import { EXEMPLOS } from './exemplos.ts'
import type { FormaCorpo, V3 } from './forma/malha.ts'
import { chumbo, garateia } from './pecas.ts'
import { simular, type Isca, type Resultado } from './simular.ts'

const FORMA: FormaCorpo = { comprimento: 100, altura: 20, largura: 14, pico: 0.5, nariz: 0.5, cauda: 0.5, ventre: 0.5 }
const BASE: Isca = { forma: FORMA, corpo: { tipo: 'medido', massa: 8 }, pecas: [], agua: 'doce' }
const interno = (posicao: V3, diametro = 6) => ({ tipo: 'interno' as const, massa: 1, diametro, posicao })

function certo(r: Resultado) {
  if (r.estado === 'erro') throw new Error(r.motivo)
  return r
}

const deslocado = (() => {
  const r = certo(simular(BASE))
  return r.massa + r.faltaParaSuspensa
})()
const comMassa = (vezes: number, agua: Isca['agua'] = 'doce') =>
  simular({ ...BASE, corpo: { tipo: 'medido', massa: deslocado * vezes }, agua }).estado

test.each(['boia', 'suspensa', 'afunda'] as const)('exemplo %s cai no estado que o nome diz, com folga', (nome) => {
  const r = certo(simular(EXEMPLOS[nome]))
  expect(r.estado).toBe(nome)
  const folga = Math.abs(r.faltaParaSuspensa) / (r.massa + r.faltaParaSuspensa)
  if (nome === 'suspensa') expect(folga).toBeLessThan(0.005)
  else expect(folga).toBeGreaterThan(0.03)
  if (r.postura.tipo !== 'definida') throw new Error(r.postura.tipo)
  expect(Math.abs(r.postura.rolagem!)).toBeLessThan(5)
})

test('os exemplos são corpos diferentes', () => {
  expect(new Set(Object.values(EXEMPLOS).map((e) => JSON.stringify(e.forma))).size).toBe(Object.keys(EXEMPLOS).length)
})

test('devolve os dois centros que explicam a posição', () => {
  const r = certo(simular({ ...BASE, pecas: [{ tipo: 'livre', massa: 8, volume: 0, posicao: [70, 0, -4] }] }))
  // Corpo de 8 g com centro em [50, 0, 0] mais 8 g em [70, 0, -4].
  expect(r.centroMassa[0]).toBeCloseTo(60, 6)
  expect(r.centroMassa[2]).toBeCloseTo(-2, 6)
  expect(r.centroVolume[0]).toBeCloseTo(50, 6)
})

test('limite de 1%', () => {
  expect(comMassa(0.985)).toBe('boia')
  expect(comMassa(1.005)).toBe('suspensa')
  expect(comMassa(1.015)).toBe('afunda')
})

test('água salgada segura mais', () => {
  expect(comMassa(1.015, 'doce')).toBe('afunda')
  expect(comMassa(1.015, 'salgada')).toBe('boia')
})

test('densidade da água salgada', () => {
  const r = certo(simular({ ...BASE, agua: 'salgada' }))
  expect((r.massa + r.faltaParaSuspensa) / deslocado).toBeCloseTo(1.025 / 0.998, 10)
})

test('isca que boia usa a conta de quem boia', () => {
  // Pela conta de isca submersa daria cerca de 71°.
  const pecas = [chumbo(1, [30, 0, -4]), garateia(1.2, [38, 0, -11]), garateia(1.2, [90, 0, 0])]
  const forma = { comprimento: 90, altura: 20, largura: 14, pico: 0.4, nariz: 0.6, cauda: 0.8, ventre: 0.55 }
  const { postura } = certo(simular({ forma, corpo: { tipo: 'estimado', densidade: 1.24, preenchimento: 0.45 }, pecas, agua: 'doce' }))
  if (postura.tipo !== 'definida') throw new Error(postura.tipo)
  expect(Math.abs(postura.inclinacao - 11.5)).toBeLessThan(0.5)
  expect(postura.nivel).not.toBeNull()
})

test('somar faltaParaSuspensa deixa suspensa', () => {
  const massa = certo(simular(EXEMPLOS.boia)).faltaParaSuspensa
  expect(massa).toBeGreaterThan(0)
  const pecas: Isca['pecas'] = [...EXEMPLOS.boia.pecas, { tipo: 'livre', massa, volume: 0, posicao: [50, 0, 0] }]
  expect(simular({ ...EXEMPLOS.boia, pecas }).estado).toBe('suspensa')
})

const comForma = (f: Partial<FormaCorpo>): Isca => ({ ...BASE, forma: { ...FORMA, ...f } })
const comPeca = (p: Isca['pecas'][number]): Isca => ({ ...BASE, pecas: [p] })

test.each<[string, Isca]>([
  ['comprimento 0', comForma({ comprimento: 0 })],
  ['altura NaN', comForma({ altura: NaN })],
  ['largura infinita', comForma({ largura: Infinity })],
  ['largura negativa', comForma({ largura: -5 })],
  ['pico 0', comForma({ pico: 0 })],
  ['pico 1', comForma({ pico: 1 })],
  ['ventre 0', comForma({ ventre: 0 })],
  ['nariz 0.4', comForma({ nariz: 0.4 })],
  ['cauda 2.1', comForma({ cauda: 2.1 })],
])('medida-invalida: %s', (_, isca) => {
  expect(simular(isca)).toEqual({ estado: 'erro', motivo: 'medida-invalida' })
})

test.each<[string, Isca['corpo']]>([
  ['massa medida 0', { tipo: 'medido', massa: 0 }],
  ['massa medida NaN', { tipo: 'medido', massa: NaN }],
  ['densidade 0', { tipo: 'estimado', densidade: 0, preenchimento: 1 }],
  ['preenchimento 0', { tipo: 'estimado', densidade: 1.24, preenchimento: 0 }],
  ['preenchimento 1.1', { tipo: 'estimado', densidade: 1.24, preenchimento: 1.1 }],
])('peso-invalido no corpo: %s', (_, corpo) => {
  expect(simular({ ...BASE, corpo })).toEqual({ estado: 'erro', motivo: 'peso-invalido' })
})

test.each<[string, Isca]>([
  ['massa negativa', comPeca({ tipo: 'livre', massa: -1, volume: 0, posicao: [50, 0, 0] })],
  ['volume negativo', comPeca({ tipo: 'pendurado', modelo: 'argola', massa: 1, volume: -1, posicao: [50, 0, 0] })],
  ['volume NaN', comPeca({ tipo: 'livre', massa: 1, volume: NaN, posicao: [50, 0, 0] })],
  ['diâmetro 0', comPeca(interno([50, 0, 0], 0))],
  ['posição NaN', comPeca({ tipo: 'livre', massa: 1, volume: 0, posicao: [NaN, 0, 0] })],
])('peso-invalido na peça: %s', (_, isca) => {
  expect(simular(isca)).toEqual({ estado: 'erro', motivo: 'peso-invalido', peca: 0 })
})

test('peso interno saindo do corpo diz qual peça', () => {
  const erro = { estado: 'erro', motivo: 'peso-fora-do-corpo', peca: 1 }
  expect(simular({ ...BASE, pecas: [interno([50, 0, 0]), interno([98, 0, 0])] })).toEqual(erro)
  expect(simular({ ...BASE, pecas: [interno([50, 0, 0]), interno([70, 0, 0], 60)] })).toEqual(erro)
})

test('dois pesos no mesmo lugar', () => {
  expect(simular({ ...BASE, pecas: [interno([50, 0, 0]), interno([54, 0, 0])] })).toEqual({ estado: 'erro', motivo: 'pesos-sobrepostos', peca: 1 })
  expect(simular({ ...BASE, pecas: [interno([50, 0, 0]), interno([57, 0, 0])] }).estado).not.toBe('erro')
})

test('300 iscas válidas sorteadas: sempre termina, sem NaN', () => {
  let semente = 42
  const sortear = (min: number, max: number) => {
    semente = (semente * 1103515245 + 12345) % 2 ** 31
    return min + (semente / 2 ** 31) * (max - min)
  }
  const estados = new Set<string>()
  for (let i = 0; i < 300; i++) {
    const comprimento = sortear(40, 200)
    const altura = sortear(8, 40)
    const isca: Isca = {
      forma: {
        comprimento, altura, largura: sortear(6, 40), pico: sortear(0.2, 0.8),
        nariz: sortear(0.5, 2), cauda: sortear(0.5, 2), ventre: sortear(0.2, 0.8),
      },
      corpo: { tipo: 'estimado', densidade: sortear(0.3, 1.3), preenchimento: sortear(0.3, 1) },
      pecas: [
        { tipo: 'livre', massa: sortear(0, 8), volume: 0, posicao: [sortear(0.2, 0.8) * comprimento, 0, sortear(-0.3, 0.1) * altura] },
        { tipo: 'pendurado', modelo: 'garateia', massa: sortear(0.5, 3), volume: sortear(60, 380), posicao: [comprimento, 0, 0] },
      ],
      agua: i % 2 ? 'doce' : 'salgada',
    }
    const r = simular(isca)
    if (r.estado === 'erro') throw new Error(`${r.motivo}: ${JSON.stringify(isca)}`)
    estados.add(r.estado)
    const numeros = [r.massa, r.faltaParaSuspensa, ...(r.postura.tipo === 'definida' ? [r.postura.inclinacao, r.postura.rolagem ?? 0, ...r.postura.cima] : [])]
    expect(numeros.every(Number.isFinite)).toBe(true)
  }
  expect(estados.has('boia') && estados.has('afunda')).toBe(true)
}, 30_000)

const cortada = (isca: Isca, cortes: number[]): Isca => ({ ...isca, forma: { ...isca.forma, cortes } })
const limpa: Isca = { ...EXEMPLOS.boia, pecas: [] }

test('a articulação tira volume e soma aço, e o corpo pesado na balança já conta o aço', () => {
  const [inteira, duas] = [limpa, cortada(limpa, [0.5])].map((i) => simular(i))
  if (inteira.estado === 'erro' || duas.estado === 'erro') throw new Error('não calculou')
  expect(duas.faltaParaSuspensa).toBeLessThan(inteira.faltaParaSuspensa - 0.5)
  const pesada = simular({ ...cortada(limpa, [0.5]), corpo: { tipo: 'medido', massa: 9 } })
  expect(pesada).toMatchObject({ massa: 9 })
})

test.each([['chumbo', chumbo(1, [55, 0, 0])], ['garateia', garateia(1, [55, 0, -9])]])('%s em cima da articulação não cabe', (_, peca) => {
  expect(simular(cortada({ ...limpa, pecas: [peca] }, [0.5]))).toEqual({ estado: 'erro', motivo: 'peso-fora-do-corpo', peca: 0 })
})

test.each([[[0.1]], [[0.6, 0.4]], [[0.4, 0.45]], [[NaN]], [[0.3, 0.5, 0.7]]])('cortes %j não valem', (cortes) => {
  expect(simular(cortada(limpa, cortes))).toMatchObject({ motivo: 'medida-invalida' })
})
