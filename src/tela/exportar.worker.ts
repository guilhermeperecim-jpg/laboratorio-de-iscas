import abrirManifold from 'manifold-3d'
import wasm from 'manifold-3d/manifold.wasm?url'
import { gerarImpressao, type Impressao } from '../exportar/metades.ts'
import type { Isca } from '../simular.ts'

self.onmessage = async (e: MessageEvent<Isca>) => {
  let r: Impressao
  try {
    const manifold = await abrirManifold({ locateFile: () => wasm })
    manifold.setup()
    r = gerarImpressao(manifold, e.data)
  } catch {
    r = { ok: false, motivo: 'nao-gerou' }
  }
  self.postMessage(r, { transfer: r.ok ? [r.stl] : [] })
}
