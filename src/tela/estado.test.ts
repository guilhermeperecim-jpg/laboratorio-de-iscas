import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { simular } from '../simular.ts'
import { iniciar, reduzir, type Acao, type Estado } from './estado.ts'

const aplicar = (e: Estado, ...acoes: Acao[]) => acoes.reduce(reduzir, e)
const inicio = () => iniciar({ isca: { ...EXEMPLOS.boia, forma: { ...EXEMPLOS.boia.forma, comprimento: 90 } }, pintura: 'tucunare', acabamento: 'verniz' })
const comprimento = (mm: number): Acao => ({ tipo: 'forma', mudanca: { comprimento: mm } })

test('um gesto inteiro vira um passo de desfazer', () => {
  const antes = inicio()
  const mexidas = Array.from({ length: 30 }, (_, i) => comprimento(91 + i))
  const depois = aplicar(antes, { tipo: 'comecar-gesto' }, ...mexidas, { tipo: 'terminar-gesto' })
  expect(depois.atual.isca.forma.comprimento).toBe(120)
  expect(depois.passado).toHaveLength(1)
  expect(reduzir(depois, { tipo: 'desfazer' }).atual).toEqual(antes.atual)
})

test('gesto sem mexida não cria passo', () => {
  expect(aplicar(inicio(), { tipo: 'comecar-gesto' }, { tipo: 'terminar-gesto' }).passado).toHaveLength(0)
})

test('refazer volta ao mesmo projeto, e mudança nova apaga o futuro', () => {
  const mudado = aplicar(inicio(), comprimento(100), comprimento(110))
  const voltou = aplicar(mudado, { tipo: 'desfazer' }, { tipo: 'refazer' })
  expect(voltou.atual).toEqual(mudado.atual)
  expect(aplicar(mudado, { tipo: 'desfazer' }, comprimento(130)).futuro).toHaveLength(0)
})

test('desfazer sem passado não muda nada', () => {
  const e = inicio()
  expect(aplicar(e, { tipo: 'desfazer' }, { tipo: 'refazer' }).atual).toEqual(e.atual)
})

test('guarda 100 passos', () => {
  expect(aplicar(inicio(), ...Array.from({ length: 130 }, (_, i) => comprimento(60 + i / 2))).passado).toHaveLength(100)
})

test('esticar o corpo leva as peças junto', () => {
  const e = aplicar(inicio(), { tipo: 'mover-peca', indice: 0, x: 30, z: -4 }, comprimento(180), { tipo: 'forma', mudanca: { altura: EXEMPLOS.boia.forma.altura * 2 } })
  expect(e.atual.isca.pecas[0].posicao[0]).toBeCloseTo(60, 9)
  expect(e.atual.isca.pecas[0].posicao[2]).toBeCloseTo(-8, 9)
})

test('garateia gruda no ventre, e nas pontas gruda no eixo', () => {
  const i = EXEMPLOS.boia.pecas.findIndex((p) => p.tipo === 'pendurado')
  const { altura, ventre, pico } = EXEMPLOS.boia.forma
  const mover = (x: number, z: number) => reduzir(inicio(), { tipo: 'mover-peca', indice: i, x, z }).atual.isca.pecas[i].posicao
  expect(mover(90 * pico, 50)).toEqual([90 * pico, 0, expect.closeTo(-altura * ventre, 9)])
  expect(mover(500, -50)).toEqual([90, 0, 0])
  expect(mover(-500, -50)).toEqual([0, 0, 0])
})

test('argola pode ficar no dorso', () => {
  const e = reduzir(inicio(), { tipo: 'adicionar', peca: 'argola' })
  const i = e.atual.isca.pecas.length - 1
  expect(e.selecionada).toBe(i)
  const { altura, ventre, pico } = e.atual.isca.forma
  expect(reduzir(e, { tipo: 'mover-peca', indice: i, x: 90 * pico, z: 3 }).atual.isca.pecas[i].posicao[2]).toBeCloseTo(altura * (1 - ventre), 9)
})

test('mudar a massa muda o tamanho da peça', () => {
  const e = reduzir(inicio(), { tipo: 'mudar-peca', indice: 0, massa: 8 })
  const p = e.atual.isca.pecas[0]
  if (p.tipo !== 'interno') throw new Error(p.tipo)
  expect((Math.PI / 6) * p.diametro ** 3 * 0.01134).toBeCloseTo(8, 9)
})

test('chumbo novo não nasce em cima de outro', () => {
  const e = aplicar(inicio(), { tipo: 'adicionar', peca: 'chumbo' }, { tipo: 'adicionar', peca: 'chumbo' })
  const internos = e.atual.isca.pecas.filter((p) => p.tipo === 'interno')
  expect(internos).toHaveLength(3)
  for (const [i, a] of internos.entries()) for (const b of internos.slice(0, i)) {
    expect(Math.hypot(...a.posicao.map((v, k) => v - b.posicao[k]))).toBeGreaterThan((a.diametro + b.diametro) / 2)
  }
})

test('remover a peça selecionada limpa a seleção', () => {
  const e = aplicar(inicio(), { tipo: 'selecionar', indice: 1 }, { tipo: 'remover', indice: 1 })
  expect(e.atual.isca.pecas).toHaveLength(EXEMPLOS.boia.pecas.length - 1)
  expect(e.selecionada).toBeNull()
})

test('desfazer não deixa selecionada uma peça que sumiu', () => {
  expect(aplicar(inicio(), { tipo: 'adicionar', peca: 'chumbo' }, { tipo: 'desfazer' }).selecionada).toBeNull()
})

test('no meio de um gesto, nada tira a peça de debaixo do dedo', () => {
  const e = aplicar(inicio(), comprimento(100), { tipo: 'comecar-gesto' }, comprimento(101))
  const abrir: Acao = { tipo: 'abrir', projeto: inicio().atual }
  for (const a of [{ tipo: 'remover', indice: 0 }, { tipo: 'desfazer' }, { tipo: 'refazer' }, abrir] as Acao[]) expect(reduzir(e, a)).toBe(e)
  expect(aplicar(e, { tipo: 'desfazer' }, comprimento(102), comprimento(103)).passado).toHaveLength(2)
})

test('ação que não muda nada não cria passo', () => {
  const e = iniciar({ isca: EXEMPLOS.boia, pintura: 'tucunare', acabamento: 'verniz' })
  const [x, , z] = e.atual.isca.pecas[0].posicao
  expect(aplicar(e, { tipo: 'mover-peca', indice: 0, x, z }, comprimento(EXEMPLOS.boia.forma.comprimento), { tipo: 'pintura', pintura: 'tucunare' }).passado).toHaveLength(0)
})

test('argola e garateia novas não nascem em cima de outra peça', () => {
  const e = aplicar(inicio(), ...(['argola', 'argola', 'garateia', 'garateia'] as const).map((peca): Acao => ({ tipo: 'adicionar', peca })))
  const xs = e.atual.isca.pecas.filter((p) => p.tipo === 'pendurado').map((p) => p.posicao[0]).sort((a, b) => a - b)
  for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(3)
})

test('para em 30 peças', () => {
  const e = aplicar(inicio(), ...Array.from({ length: 40 }, (): Acao => ({ tipo: 'adicionar', peca: 'garateia' })))
  expect(e.atual.isca.pecas).toHaveLength(30)
  expect(e.selecionada).toBe(29)
})

test('trocar o acabamento é um passo que se desfaz', () => {
  const e = reduzir(inicio(), { tipo: 'acabamento', acabamento: 'holografica' })
  expect(e.atual.acabamento).toBe('holografica')
  expect(reduzir(e, { tipo: 'desfazer' }).atual.acabamento).toBe('verniz')
})

test.each(Object.entries(EXEMPLOS).flatMap(([nome, isca]) => ([2, 3] as const).map((n) => [nome, n, isca] as const)))('%s em %s partes: as articulações acham lugar longe das peças', (_, quantas, isca) => {
  const e = aplicar(iniciar({ isca, pintura: 'osso', acabamento: 'verniz' }), { tipo: 'partes', quantas })
  expect(e.atual.isca.forma.cortes).toHaveLength(quantas - 1)
  expect(simular(e.atual.isca).estado).not.toBe('erro')
  const inteira = aplicar(e, { tipo: 'partes', quantas: 1 })
  expect(inteira.atual.isca.forma).not.toHaveProperty('cortes')
  expect(aplicar(inteira, { tipo: 'desfazer' }).atual).toEqual(e.atual)
})

test('articulação puxada para em cima da outra ou para a ponta fica no limite', () => {
  const e = aplicar(inicio(), { tipo: 'partes', quantas: 3 })
  const [, segunda] = e.atual.isca.forma.cortes!
  expect(aplicar(e, { tipo: 'mover-corte', indice: 0, lugar: 0.99 }).atual.isca.forma.cortes![0]).toBeCloseTo(segunda - 0.18, 9)
  expect(aplicar(e, { tipo: 'mover-corte', indice: 0, lugar: -1 }).atual.isca.forma.cortes![0]).toBe(0.2)
  expect(aplicar(e, { tipo: 'mover-corte', indice: 1, lugar: 2 }).atual.isca.forma.cortes![1]).toBe(0.8)
})

test('pôr e tirar a barbela não mexe no resto, e desfaz', () => {
  const antes = inicio(), com = reduzir(antes, { tipo: 'barbela', tem: true })
  expect(com.atual.isca.forma.barbela).toBeDefined()
  expect(com.atual.isca.pecas).toBe(antes.atual.isca.pecas)
  expect(simular(com.atual.isca).estado).not.toBe('erro')
  expect(reduzir(com, { tipo: 'barbela', tem: false }).atual).toEqual(antes.atual)
  expect(reduzir(com, { tipo: 'desfazer' }).atual).toEqual(antes.atual)
})

test('a barbela muda uma medida por vez e para no limite; dividir o corpo não a tira', () => {
  const e = aplicar(inicio(), { tipo: 'barbela', tem: true }, { tipo: 'mudar-barbela', mudanca: { angulo: 200 } }, { tipo: 'partes', quantas: 2 })
  expect(e.atual.isca.forma.barbela).toMatchObject({ angulo: 85 })
})
