import { expect, test } from 'vitest'
import { FOLGAS, lerFolgas } from './folgas.ts'

test('folgas guardadas voltam iguais', () => {
  const minhas = { pitao: 1.4, pino: 2.2, chumbo: 0.5 }
  expect(lerFolgas(JSON.stringify(minhas))).toEqual(minhas)
})

test.each([null, '', 'null', '[]', '{"pitao":99}', '{"pitao":"1.4","pino":2.2,"chumbo":0.5}'])('guardado que não serve vira o padrão: %s', (texto) => {
  expect(lerFolgas(texto)).toEqual(FOLGAS)
})
