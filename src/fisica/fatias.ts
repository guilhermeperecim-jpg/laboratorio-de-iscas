import { raioRelativo, VAO } from '../forma/malha.ts'
import { ferragem } from '../pecas.ts'
import type { Isca } from '../simular.ts'

/** Contas em metro, quilo e segundo. */
const FATIAS = 32
export const RO = { doce: 998, salgada: 1025 }
/** Arrasto de lado, atrito ao longo do corpo e arrasto da garateia. */
export const DE_LADO = 1.1, ATRITO = 0.012, GARATEIA = 1.1
/** Onde o corpo afina, a água descola e só devolve parte da força. */
export const DEVOLVE = 0.3
/** Área de frente de uma garateia de 1,2 g. */
const AREA_GARATEIA = 35e-6

export interface Fatia { parte: number; braco: number; massa: number; agua: number; muda: number; alto: number; largo: number; volta: number; gancho: number; x: number }

export function fatiar(isca: Isca) {
  const f = isca.forma, L = f.comprimento / 1000, ds = L / FATIAS
  const raio = (u: number) => (u <= 0 || u >= 1 ? 0 : raioRelativo(f, u))
  /** Massa de água que um metro de corpo leva junto ao andar de lado. */
  const agua = (u: number) => (RO[isca.agua] * Math.PI * ((f.altura / 1000) * raio(u)) ** 2) / 4
  const pinos = [0, ...(f.cortes ?? []).map((c) => c * L - VAO.pino / 1000)]
  const meios = Array.from({ length: FATIAS }, (_, k) => (k + 0.5) / FATIAS)
  const areas = meios.map((u) => raio(u) ** 2), soma = areas.reduce((a, b) => a + b)
  const c = isca.corpo
  const massaCorpo = (c.tipo === 'medido' ? c.massa : (Math.PI / 4) * f.altura * f.largura * soma * (f.comprimento / FATIAS) * (c.densidade / 1000) * c.preenchimento) / 1000
  const fatias = meios.map((u, k): Fatia => {
    const x = u * L, parte = pinos.filter((p) => x > p).length - 1
    return {
      parte, x, braco: x - pinos[parte], massa: (massaCorpo * areas[k]) / soma, agua: agua(u), muda: agua((k + 1) / FATIAS) - agua(k / FATIAS),
      alto: (f.altura / 1000) * raio(u), largo: (f.largura / 1000) * raio(u), volta: ((Math.PI * (f.altura + f.largura)) / 2000) * raio(u), gancho: 0,
    }
  })
  for (const p of [...isca.pecas, ...ferragem(f, c.tipo === 'medido')]) {
    const fatia = fatias[Math.max(0, Math.min(FATIAS - 1, Math.floor((p.posicao[0] / f.comprimento) * FATIAS)))]
    fatia.massa += p.massa / 1000
    if (p.tipo === 'pendurado' && p.modelo === 'garateia') fatia.gancho += AREA_GARATEIA * Math.cbrt(p.massa / 1.2) ** 2
  }
  return { fatias, ds, L, ro: RO[isca.agua], tamanhos: pinos.map((p, i) => (pinos[i + 1] ?? L) - p) }
}
