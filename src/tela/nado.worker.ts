import { medirNado } from '../fisica/nado.ts'
import { simular } from '../simular.ts'
import type { Puxada } from './motor.ts'

self.onmessage = ({ data: { isca, velocidade } }: MessageEvent<Puxada>) => {
  const r = simular(isca)
  self.postMessage(r.estado === 'erro' ? null : medirNado(isca, velocidade, r))
}
