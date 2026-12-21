import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { argola, chumbo, garateia } from '../pecas.ts'
import { BARBELA, simular } from '../simular.ts'
import { ALCANCE, encaixar, escrever, ler, MAX_PECAS, type Projeto } from './formato.ts'
import { doLink, paraLink } from './link.ts'

let semente = 7
const sortear = ([min, max]: readonly [number, number]) => {
  semente = (semente * 1103515245 + 12345) % 2 ** 31
  return min + (semente / 2 ** 31) * (max - min)
}
const sorteado = (i: number): Projeto => {
  const forma = Object.fromEntries(Object.entries(ALCANCE).map(([k, faixa]) => [k, sortear(faixa)])) as unknown as Projeto['isca']['forma']
  if (i % 3) forma.cortes = i % 3 === 1 ? [sortear([0.2, 0.8])] : [sortear([0.2, 0.4]), sortear([0.6, 0.8])]
  if (i % 2) forma.barbela = { comprimento: sortear(BARBELA.comprimento), largura: sortear(BARBELA.largura), angulo: sortear(BARBELA.angulo) }
  const lugar = () => [sortear([0, forma.comprimento]), sortear([-forma.altura, forma.altura])] as const
  return {
    pintura: (['tucunare', 'lambari', 'osso'] as const)[i % 3],
    acabamento: (['fosca', 'verniz', 'cromada', 'holografica'] as const)[i % 4],
    isca: {
      forma,
      agua: i % 2 ? 'doce' : 'salgada',
      corpo: i % 4 ? { tipo: 'estimado', densidade: 1.24, preenchimento: sortear([0.1, 1]) } : { tipo: 'medido', massa: sortear([0.1, 300]) },
      pecas: [chumbo(sortear([0.05, 10]), [0, 0, 0]), garateia(sortear([0.05, 5]), [0, 0, 0]), argola(sortear([0.05, 5]), [0, 0, 0])].map((p) => encaixar(forma, p, ...lugar())),
    },
  }
}
const projetos = [
  ...Object.values(EXEMPLOS).map((isca): Projeto => ({ isca, pintura: 'osso', acabamento: 'verniz' })),
  ...Array.from({ length: 200 }, (_, i) => sorteado(i)),
]
const BOIA = projetos[0]
/** Texto da isca que boia, com uma mudança. */
const mexido = (mudar: (o: any) => unknown) => {
  const o = JSON.parse(escrever(BOIA))
  return JSON.stringify(mudar(o) ?? o)
}

test('vai e volta sem mudar nada, no arquivo e no link', () => {
  for (const projeto of projetos) {
    expect(ler(escrever(projeto))).toEqual({ ok: true, projeto })
    expect(doLink(paraLink(projeto))).toEqual({ ok: true, projeto })
  }
  for (const projeto of projetos.slice(0, 12)) {
    const lido = doLink(paraLink(projeto))
    if (!lido?.ok) throw new Error('não leu')
    expect(simular(lido.projeto.isca)).toEqual(simular(projeto.isca))
  }
})

test.each([{ angulo: 5 }, { largura: 900 }, { comprimento: 'dez' }])('barbela fora da medida é recusada: %o', (ruim) => {
  expect(ler(mexido((o) => { o.forma.barbela = { comprimento: 20, largura: 16, angulo: 45, ...ruim } }))).toEqual({ ok: false, motivo: 'estragado' })
})

test('arquivo de versão mais nova é reconhecido', () => {
  expect(ler(mexido((o) => { o.versao = 2 }))).toEqual({ ok: false, motivo: 'versao-nova' })
})

test.each<[string, string]>([
  ['vazio', ''],
  ['null', 'null'],
  ['lista', '[]'],
  ['número', '3'],
  ['não é JSON', '<html>'],
  ['outro JSON', '{"name":"x","version":1}'],
  ['sem versão', mexido((o) => { delete o.versao })],
  ['versão em texto', mexido((o) => { o.versao = '1' })],
  ['número em texto', mexido((o) => { o.forma.altura = '18' })],
  ['número infinito', escrever(BOIA).replace(/"altura":\s*18/, '"altura":1e999')],
  ['medida que falta', mexido((o) => { delete o.forma.nariz })],
  ['medida fora da faixa', mexido((o) => { o.forma.comprimento = 201 })],
  ['massa negativa', mexido((o) => { o.pecas[0].massa = -1 })],
  ['peça desconhecida', mexido((o) => { o.pecas[0].peca = 'barbela' })],
  ['peça nula', mexido((o) => { o.pecas[0] = null })],
  ['peças que não são lista', mexido((o) => { o.pecas = { length: 1 } })],
  ['pintura desconhecida', mexido((o) => { o.pintura = 'constructor' })],
  ['acabamento desconhecido', mexido((o) => { o.acabamento = 'toString' })],
  ['água desconhecida', mexido((o) => { o.agua = 'suja' })],
  ['corpo sem peso', mexido((o) => { o.corpo = {} })],
  ['peças demais', mexido((o) => { o.pecas = Array(MAX_PECAS + 1).fill(o.pecas[0]) })],
  ['texto enorme', escrever(BOIA) + ' '.repeat(20_000)],
])('estragado: %s', (_, texto) => {
  expect(ler(texto)).toEqual({ ok: false, motivo: 'estragado' })
})

test('isca guardada antes de existir acabamento abre com verniz', () => {
  expect(ler(mexido((o) => { delete o.acabamento }))).toEqual({ ok: true, projeto: BOIA })
  const semAcabamento = JSON.stringify(JSON.parse(atob(paraLink(BOIA).slice(3).replaceAll('-', '+').replaceAll('_', '/'))).slice(0, 6))
  expect(doLink('#i=' + btoa(semAcabamento).replaceAll('=', ''))).toEqual({ ok: true, projeto: BOIA })
})

test('campo a mais é ignorado', () => {
  expect(ler(mexido((o) => { o.extra = 1; o.forma.extra = 1; o.pecas[0].diametro = 99 }))).toEqual({ ok: true, projeto: BOIA })
})

test('garateia fora do contorno volta para ele', () => {
  const lido = ler(mexido((o) => { o.pecas[1].z = 500 }))
  expect(lido).toEqual({ ok: true, projeto: BOIA })
})

test('sobra de arredondamento no limite não estraga o arquivo', () => {
  const lido = ler(mexido((o) => { o.forma.altura = 40.00000000000001 }))
  expect(lido.ok && lido.projeto.isca.forma.altura).toBe(40)
})

test('link é curto, e com uma letra a menos não abre', () => {
  const link = paraLink(BOIA)
  expect(link.length).toBeLessThan(300)
  expect(link).toMatch(/^#i=[\w-]+$/)
  for (let i = 3; i < link.length; i++) expect(doLink(link.slice(0, i))).toEqual({ ok: false, motivo: 'estragado' })
  for (let i = 3; i < link.length; i++) {
    expect(doLink(link.slice(0, i) + link.slice(i + 1))).toEqual({ ok: false, motivo: 'estragado' })
  }
})

test('endereço sem isca não é erro', () => {
  expect(doLink('')).toBeNull()
  expect(doLink('#')).toBeNull()
  expect(doLink('#outra-coisa')).toBeNull()
})

test('isca de antes das articulações abre inteira', () => {
  expect(ler(mexido(() => {}))).toMatchObject({ ok: true })
  expect(escrever(BOIA)).not.toContain('cortes')
  expect(doLink(paraLink(BOIA))).toEqual({ ok: true, projeto: BOIA })
})

test.each([['0.5'], [[0.1]], [[0.5, 0.55]], [[0.7, 0.3]], [[0.2, 0.5, 0.8]], [[null]]])('articulação estragada não abre: %j', (cortes) => {
  expect(ler(mexido((o) => { o.forma.cortes = cortes }))).toEqual({ ok: false, motivo: 'estragado' })
})
