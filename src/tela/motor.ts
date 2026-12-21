import type { Isca, Resultado } from '../simular.ts'
import type { NadoMedido } from '../fisica/nado.ts'

const abrirWorker = () => new Worker(new URL('./motor.worker.ts', import.meta.url), { type: 'module' })

/** Uma conta por vez; enquanto ela roda, só o pedido mais novo fica esperando. */
export const criarMotor = (aoResponder: (r: Resultado, isca: Isca) => void, abrir: () => Worker = abrirWorker) =>
  criarFila<Isca, Resultado>(aoResponder, abrir, { estado: 'erro', motivo: 'nao-convergiu' })

export interface Puxada { isca: Isca; velocidade: number }
/** null: a isca não tem conta, então também não tem nado. */
export const criarMotorDoNado = (aoResponder: (r: NadoMedido | null, p: Puxada) => void) =>
  criarFila<Puxada, NadoMedido | null>(aoResponder, () => new Worker(new URL('./nado.worker.ts', import.meta.url), { type: 'module' }), null)

function criarFila<P, R>(aoResponder: (r: R, pedido: P) => void, abrir: () => Worker, falhou: R) {
  let worker: Worker | null = null
  let calculando: P | null = null
  let esperando: P | null = null

  function enviar(pedido: P) {
    calculando = pedido
    if (!worker) {
      worker = abrir()
      worker.onmessage = (e: MessageEvent<R>) => entregar(e.data)
      worker.onerror = () => {
        worker?.terminate()
        worker = null
        entregar(falhou)
      }
    }
    worker.postMessage(pedido)
  }

  function entregar(r: R) {
    const pedido = calculando
    const proxima = esperando
    calculando = esperando = null
    if (!pedido) return
    if (proxima) enviar(proxima)
    aoResponder(r, pedido)
  }

  return {
    pedir(pedido: P) {
      if (calculando) esperando = pedido
      else enviar(pedido)
    },
    fechar() {
      calculando = esperando = null
      worker?.terminate()
      worker = null
    },
  }
}
