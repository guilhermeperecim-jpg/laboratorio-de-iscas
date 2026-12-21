import abrirManifold from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import type { Folgas } from '../exportar/folgas.ts'
import { gerarImpressao, gerarTeste, type Impressao } from '../exportar/metades.ts'
import type { Isca } from '../simular.ts'

/** Sem folgas, o pedido é da peça de teste, que traz todas. */
export interface Pedido { isca: Isca; folgas?: Folgas }

self.onmessage = async ({ data }: MessageEvent<Pedido>) => {
  let r: Impressao
  try {
    const manifold = await abrirManifold({ locateFile: () => wasm })
    manifold.setup()
    r = data.folgas ? gerarImpressao(manifold, data.isca, data.folgas) : gerarTeste(manifold, data.isca)
  } catch {
    r = { ok: false, motivo: 'nao-gerou' }
  }
  self.postMessage(r, { transfer: r.ok ? [r.stl] : [] })
}
