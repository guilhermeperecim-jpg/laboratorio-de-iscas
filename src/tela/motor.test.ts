import { expect, test } from 'vitest'
import { EXEMPLOS } from '../exemplos.ts'
import { simular, type Isca, type Resultado } from '../simular.ts'
import { criarMotor } from './motor.ts'

/** Worker que só responde quando o teste manda. */
class Falso {
  onmessage: ((e: { data: Resultado }) => void) | null = null
  onerror: (() => void) | null = null
  recebidos: Isca[] = []
  fechado = false
  postMessage(i: Isca) { this.recebidos.push(i) }
  terminate() { this.fechado = true }
  responder() { this.onmessage?.({ data: simular(this.recebidos.at(-1)!) }) }
}

function montar() {
  const abertos: Falso[] = []
  const respostas: { r: Resultado; isca: Isca }[] = []
  const motor = criarMotor((r, isca) => respostas.push({ r, isca }), () => {
    abertos.push(new Falso())
    return abertos.at(-1) as unknown as Worker
  })
  return { motor, abertos, respostas }
}
const iscas = Array.from({ length: 50 }, (_, i): Isca => ({ ...EXEMPLOS.boia, corpo: { tipo: 'medido', massa: 5 + i / 100 } }))

test('50 pedidos seguidos geram 2 contas, a primeira e a última', () => {
  const { motor, abertos, respostas } = montar()
  iscas.forEach(motor.pedir)
  abertos[0].responder()
  abertos[0].responder()
  expect(abertos[0].recebidos).toEqual([iscas[0], iscas[49]])
  expect(respostas.map((x) => x.isca)).toEqual([iscas[0], iscas[49]])
})

test('worker que quebra vira erro, e o próximo pedido abre outro', () => {
  const { motor, abertos, respostas } = montar()
  motor.pedir(iscas[0])
  abertos[0].onerror?.()
  expect(respostas).toEqual([{ r: { estado: 'erro', motivo: 'nao-convergiu' }, isca: iscas[0] }])
  expect(abertos[0].fechado).toBe(true)
  motor.pedir(iscas[1])
  abertos[1].responder()
  expect(respostas[1].r.estado).toBe('boia')
})

test('se quebrar com pedido na fila, o pedido da fila é calculado', () => {
  const { motor, abertos, respostas } = montar()
  motor.pedir(iscas[0])
  motor.pedir(iscas[1])
  abertos[0].onerror?.()
  abertos[1].responder()
  expect(respostas.at(-1)!.isca).toBe(iscas[1])
})

test('fechado, não responde mais', () => {
  const { motor, abertos, respostas } = montar()
  motor.pedir(iscas[0])
  motor.fechar()
  abertos[0].responder()
  expect(respostas).toHaveLength(0)
  expect(abertos[0].fechado).toBe(true)
})
