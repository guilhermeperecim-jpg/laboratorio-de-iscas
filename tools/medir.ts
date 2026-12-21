// Tempo de simular() enquanto alguém arrasta o controle de comprimento. Meta: p95 até 16 ms.
import { EXEMPLOS } from '../src/exemplos.ts'
import { simular, type Isca } from '../src/simular.ts'

const VEZES = 300
const META_MS = 16

// A redonda é a mais lenta: quase nada segura a rolagem.
const redonda: Isca = { ...EXEMPLOS.boia, forma: { ...EXEMPLOS.boia.forma, largura: EXEMPLOS.boia.forma.altura, ventre: 0.5 } }

for (const [nome, isca] of Object.entries({ ...EXEMPLOS, redonda })) {
  const rodar = (i: number) => {
    const inicio = performance.now()
    const r = simular({ ...isca, forma: { ...isca.forma, comprimento: isca.forma.comprimento * (1 + (i % 100) / 500) } })
    if (r.estado === 'erro') throw new Error(`${nome}: ${r.motivo}`)
    return performance.now() - inicio
  }
  for (let i = 0; i < 50; i++) rodar(i) // aquecimento
  const tempos = Array.from({ length: VEZES }, (_, i) => rodar(i)).sort((a, b) => a - b)
  const [mediana, p95, pior] = [0.5, 0.95, 1].map((q) => tempos[Math.ceil(q * VEZES) - 1].toFixed(1))
  console.log(`${nome.padEnd(9)} mediana ${mediana} ms   p95 ${p95} ms   pior ${pior} ms   ${Number(p95) <= META_MS ? 'dentro' : 'FORA'} da meta`)
}
