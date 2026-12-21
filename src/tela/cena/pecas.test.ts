import abrirManifold from 'manifold-3d'
import * as T from 'three'
import { beforeAll, expect, test } from 'vitest'
import { EXEMPLOS } from '../../exemplos.ts'
import { gerarImpressao } from '../../exportar/metades.ts'
import { lugarDaBarbela } from '../../forma/barbela.ts'
import { alturaDoLado, partes } from '../../forma/malha.ts'
import type { Isca } from '../../simular.ts'
import { separarPecas, type Vista } from './pecas.ts'

let m: Awaited<ReturnType<typeof abrirManifold>>
beforeAll(async () => { m = await abrirManifold(); m.setup() })

const comBarbela = (i: Isca): Isca => ({ ...i, forma: { ...i.forma, barbela: { comprimento: 20, largura: i.forma.largura, angulo: 45 } } })
function pecas(isca: Isca) {
  const r = gerarImpressao(m, isca)
  if (!r.ok) throw new Error(r.motivo)
  return { r, lista: separarPecas(r.stl, isca.forma) }
}
const caixa = (p: ReturnType<typeof separarPecas>[number], vista: Vista) => new T.Box3().setFromBufferAttribute(p.geometria.clone().applyMatrix4(p.poses[vista]).attributes.position as T.BufferAttribute)

test.each(Object.entries(EXEMPLOS))('no exemplo %s, a prévia usa todos os triângulos do arquivo', (_, exemplo) => {
  const { r, lista } = pecas(comBarbela(exemplo))
  expect(lista).toHaveLength(2 * partes(exemplo.forma) + 1)
  expect(lista.reduce((s, p) => s + p.geometria.attributes.position.count / 3, 0)).toBe((r.stl.byteLength - 84) / 50)
})

test.each(Object.entries(EXEMPLOS))('no exemplo %s, montada tem o tamanho da isca, e as metades se encontram no meio', (_, exemplo) => {
  const f = exemplo.forma, metades = pecas(exemplo).lista.map((p) => caixa(p, 'montada'))
  const toda = metades.reduce((a, b) => a.union(b), new T.Box3())
  // O furo do pitão come um pouco da ponta.
  expect(Math.abs(toda.min.x)).toBeLessThan(0.6)
  expect(Math.abs(toda.max.x - f.comprimento)).toBeLessThan(0.6)
  expect(toda.max.z).toBeCloseTo(alturaDoLado(f, 1), 1)
  expect(toda.min.z).toBeCloseTo(-alturaDoLado(f, -1), 1)
  for (const c of metades) expect(Math.min(Math.abs(c.min.y), Math.abs(c.max.y))).toBeCloseTo(0, 3)
  expect(toda.max.y - toda.min.y).toBeCloseTo(f.largura, 0)
})

test('montada, a barbela aponta do lugar certo', () => {
  const isca = comBarbela(EXEMPLOS.boia), { raiz, direcao } = lugarDaBarbela(isca.forma)!
  const c = caixa(pecas(isca).lista.find((p) => p.barbela)!, 'montada')
  // A placa tem 1,6 mm, e a quina passa um pouco da ponta.
  expect(Math.abs(c.min.x - (raiz[0] + 20 * direcao[0]))).toBeLessThan(0.7)
  expect(Math.abs(c.min.z - (raiz[2] + 20 * direcao[2]))).toBeLessThan(0.7)
  expect(c.min.y).toBeCloseTo(-c.max.y, 3)
})

test('por dentro, o corte fica para cima e nada atravessa a mesa', () => {
  for (const p of pecas(comBarbela(EXEMPLOS.articulada)).lista) {
    expect(caixa(p, 'dentro').min.z).toBeGreaterThan(-0.01)
    if (p.barbela) continue
    const g = p.geometria.clone().applyMatrix4(p.poses.dentro), z = g.attributes.position as T.BufferAttribute, n = g.attributes.normal as T.BufferAttribute
    const alto = caixa(p, 'dentro').max.z
    let corte = 0
    for (let i = 0; i < z.count; i++) if (Math.abs(z.getZ(i) - alto) < 1e-3 && n.getZ(i) > 0.99) corte++
    expect(corte).toBeGreaterThan(50)
  }
})

test('na articulada montada, as partes seguem o mesmo eixo: a cauda termina na altura do nariz', () => {
  for (const p of pecas(EXEMPLOS.articulada).lista) {
    const v = p.geometria.clone().applyMatrix4(p.poses.montada).attributes.position as T.BufferAttribute
    const f = EXEMPLOS.articulada.forma
    for (let i = 0; i < v.count; i++) if (v.getX(i) > f.comprimento - 1.5) expect(Math.abs(v.getZ(i))).toBeLessThan(3)
  }
})
