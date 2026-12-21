import abrirManifold from 'manifold-3d'
import { expect, test } from 'vitest'
import { EXEMPLOS } from './exemplos.ts'
import { gerarImpressao } from './exportar/metades.ts'
import type { Peca } from './fisica/massa.ts'
import { chumbo, garateia } from './pecas.ts'
import { simular, type Isca } from './simular.ts'
import { suspender } from './suspender.ts'

const aplicar = (i: Isca, a: { indice: number; peca: Peca }): Isca =>
  ({ ...i, pecas: i.pecas.map((p, k) => (k === a.indice ? a.peca : p)) })

test.each(['boia', 'afunda', 'articulada'] as const)('acerta o chumbo do exemplo "%s" até ficar suspensa, e ela ainda pode ser impressa', async (nome) => {
  const isca = EXEMPLOS[nome], ajuste = suspender(isca, null)!
  expect(isca.pecas[ajuste.indice].tipo).toBe('interno')
  const pronta = aplicar(isca, ajuste)
  expect(simular(pronta).estado).toBe('suspensa')
  const m = await abrirManifold()
  m.setup()
  expect(gerarImpressao(m, pronta)).toMatchObject({ ok: true })
})

test('mexe no chumbo escolhido, e passa para outro se ele não servir', () => {
  const base = EXEMPLOS.boia, isca = { ...base, pecas: [chumbo(0.5, [40, 0, 0]), chumbo(0.5, [60, 0, 0])] }
  expect(suspender(isca, 1)!.indice).toBe(1)
  // Na ponta do nariz, o primeiro não pode crescer.
  const presa = { ...base, pecas: [chumbo(0.2, [8, 0, 0]), chumbo(0.5, [60, 0, 0])] }
  expect(simular(presa).estado).toBe('boia')
  expect(suspender(presa, 0)!.indice).toBe(1)
})

test('sem chumbo, ou com a isca errada, não há o que acertar', () => {
  expect(suspender({ ...EXEMPLOS.boia, pecas: [garateia(1, [60, 0, -8])] }, 0)).toBeNull()
  expect(suspender({ ...EXEMPLOS.boia, pecas: [chumbo(1, [500, 0, 0])] }, 0)).toBeNull()
})
