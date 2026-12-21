import { expect, test } from 'vitest'
import { FOLGAS, lerFolgas } from './folgas.ts'

test('folgas guardadas voltam iguais', () => {
  const minhas = { pitao: 1.4, pino: 2.2, chumbo: 0.5, barbela: 0.7 }
  expect(lerFolgas(JSON.stringify(minhas))).toEqual(minhas)
})

test.each([null, '', 'null', '[]', '{"pitao":99}', '{"pitao":"1.4","pino":2.2,"chumbo":0.5}'])('guardado que não serve vira o padrão: %s', (texto) => {
  expect(lerFolgas(texto)).toEqual(FOLGAS)
})

test('folgas guardadas antes de existir a da barbela continuam valendo', () => {
  expect(lerFolgas('{"pitao":1.4,"pino":2.2,"chumbo":0.5}')).toEqual({ pitao: 1.4, pino: 2.2, chumbo: 0.5, barbela: 0.3 })
})
