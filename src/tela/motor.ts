import type { Isca, Resultado } from '../simular.ts'

const abrirWorker = () => new Worker(new URL('./motor.worker.ts', import.meta.url), { type: 'module' })

/** Uma conta por vez; enquanto ela roda, só o pedido mais novo fica esperando. */
export function criarMotor(aoResponder: (r: Resultado, isca: Isca) => void, abrir: () => Worker = abrirWorker) {
  let worker: Worker | null = null
  let calculando: Isca | null = null
  let esperando: Isca | null = null

  function enviar(isca: Isca) {
    calculando = isca
    if (!worker) {
      worker = abrir()
      worker.onmessage = (e: MessageEvent<Resultado>) => entregar(e.data)
      worker.onerror = () => {
        worker?.terminate()
        worker = null
        entregar({ estado: 'erro', motivo: 'nao-convergiu' })
      }
    }
    worker.postMessage(isca)
  }

  function entregar(r: Resultado) {
    const isca = calculando
    const proxima = esperando
    calculando = esperando = null
    if (!isca) return
    if (proxima) enviar(proxima)
    aoResponder(r, isca)
  }

  return {
    pedir(isca: Isca) {
      if (calculando) esperando = isca
      else enviar(isca)
    },
    fechar() {
      calculando = esperando = null
      worker?.terminate()
      worker = null
    },
  }
}
