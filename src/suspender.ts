import { chumbo } from './pecas.ts'
import { MASSA } from './projeto/formato.ts'
import type { PesoInterno } from './fisica/massa.ts'
import { simular, type Isca } from './simular.ts'

/** O que a impressão pede em volta: 1,2 mm de parede de cada lado, a maior folga do chumbo e um pouco de sobra. */
const EM_VOLTA = 3.3

/** O chumbo que deixa a isca suspensa e ainda cabe na impressão. Tenta primeiro o escolhido; null se nenhum serve. */
export function suspender(isca: Isca, escolhido: number | null): { indice: number; peca: PesoInterno } | null {
  const chumbos = isca.pecas.flatMap((p, i) => (p.tipo === 'interno' ? [i] : [])).sort((a, b) => Number(b === escolhido) - Number(a === escolhido))
  for (const indice of chumbos) {
    const { posicao: [x, y, fundura], massa: atual } = isca.pecas[indice]
    const com = (peca: PesoInterno) => simular({ ...isca, pecas: isca.pecas.map((p, k) => (k === indice ? peca : p)) })
    let massa = atual
    // O chumbo maior tira plástico do corpo, então a primeira conta quase acerta e as outras completam.
    for (let i = 0; i < 6; i++) {
      // Maior, ele pode encostar na barriga: sobe só o que precisar, até o eixo.
      const funduras = Array.from({ length: Math.ceil(Math.abs(fundura) * 4) + 1 }, (_, k) => Math.sign(fundura) * Math.max(0, Math.abs(fundura) - k / 4))
      const peca = funduras.map((z) => chumbo(massa, [x, y, z])).find((p) => com({ ...p, diametro: p.diametro + EM_VOLTA }).estado !== 'erro')
      const r = peca && com(peca)
      if (!r || r.estado === 'erro') break
      if (Math.abs(r.faltaParaSuspensa) < 0.02) return { indice, peca }
      massa = Math.round((massa + r.faltaParaSuspensa) * 100) / 100
      if (!(massa >= MASSA.chumbo[0] && massa <= MASSA.chumbo[1])) break
    }
  }
  return null
}
