import { centroDeslocado, repousoBoiando, repousoSubmerso, type Postura } from './fisica/equilibrio.ts'
import { somar, type Peca, type PesoCorpo } from './fisica/massa.ts'
import { volumeTotal } from './fisica/volume.ts'
import { dentroDoCorpo, gerarMalha, VAO, type FormaCorpo, type V3 } from './forma/malha.ts'
import { ferragem } from './pecas.ts'

/** Medidas em mm, massas em g, volumes em mm³ e densidade em g/cm³. */
export interface Isca {
  forma: FormaCorpo
  corpo: PesoCorpo
  pecas: Peca[]
  agua: 'doce' | 'salgada'
}

export type Motivo = 'medida-invalida' | 'peso-invalido' | 'peso-fora-do-corpo' | 'pesos-sobrepostos' | 'nao-convergiu'

export type Resultado =
  | {
      estado: 'boia' | 'suspensa' | 'afunda'
      massa: number
      /** Em g. Positivo: pode ganhar peso. Negativo: sobra peso. */
      faltaParaSuspensa: number
      centroMassa: V3
      /** Centro do corpo inteiro com as peças, mesmo que parte fique fora da água. */
      centroVolume: V3
      postura: Extract<Postura, { tipo: 'definida' | 'indefinida' }>
    }
  | { estado: 'erro'; motivo: Motivo; peca?: number }

type Erro = Extract<Resultado, { estado: 'erro' }>

const AGUA = { doce: 0.998, salgada: 1.025 }
const POR_MM3 = 1 / 1000
/** Onde pode haver articulação, do nariz (0) à cauda (1), e a menor distância entre duas. */
export const CORTES = { faixa: [0.2, 0.8], entre: 0.18, maximo: 2 } as const
/** Medidas da barbela em mm, e o ângulo em graus. */
export const BARBELA = { comprimento: [8, 45], largura: [6, 45], angulo: [15, 85] } as const
/** Diferença que a balança e a impressão não garantem distinguir. */
const FAIXA_SUSPENSA = 0.01

// Comparações escritas para que NaN sempre dê falso.
const positivo = (x: number) => x > 0 && x < Infinity
const naoNegativo = (x: number) => x >= 0 && x < Infinity
const entre = (x: number, min: number, max: number) => x >= min && x <= max

/** Os 26 pontos vizinhos de um cubo, projetados na esfera. */
const DIRECOES: V3[] = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): V3 => [x, y, z])))
  .filter((d) => d.some((v) => v !== 0))
  .map((d) => d.map((v) => v / Math.hypot(...d)) as V3)

/** A peça, com `raio` mm em volta, pega no vão ou nos olhais de uma articulação? */
export const naArticulacao = (f: FormaCorpo, x: number, raio: number) =>
  (f.cortes ?? []).some((c) => { const d = x - c * f.comprimento; return d + raio > -VAO.pino - 3 && d - raio < VAO.meio + 1 })

function acharErro({ forma: f, corpo, pecas }: Isca): Erro | null {
  const formaValida =
    [f.comprimento, f.altura, f.largura].every(positivo) &&
    entre(f.pico, 0.05, 0.95) && entre(f.ventre, 0.1, 0.9) && entre(f.nariz, 0.5, 2) && entre(f.cauda, 0.5, 2) &&
    (f.cortes ?? []).length <= CORTES.maximo && (f.cortes ?? []).every((c, i, todos) => entre(c, ...CORTES.faixa) && (i === 0 || c - todos[i - 1] >= CORTES.entre - 1e-9)) &&
    (!f.barbela || (['comprimento', 'largura', 'angulo'] as const).every((m) => entre(f.barbela![m], BARBELA[m][0], BARBELA[m][1])))
  if (!formaValida) return { estado: 'erro', motivo: 'medida-invalida' }

  const corpoValido =
    corpo.tipo === 'medido'
      ? positivo(corpo.massa)
      : positivo(corpo.densidade) && corpo.preenchimento > 0 && corpo.preenchimento <= 1
  if (!corpoValido) return { estado: 'erro', motivo: 'peso-invalido' }

  for (const [i, p] of pecas.entries()) {
    const tamanhoValido = p.tipo === 'interno' ? positivo(p.diametro) : naoNegativo(p.volume)
    if (!naoNegativo(p.massa) || !tamanhoValido || !p.posicao.every(Number.isFinite)) {
      return { estado: 'erro', motivo: 'peso-invalido', peca: i }
    }
    if (naArticulacao(f, p.posicao[0], p.tipo === 'interno' ? p.diametro / 2 : 0)) return { estado: 'erro', motivo: 'peso-fora-do-corpo', peca: i }
    if (p.tipo !== 'interno') continue

    const superficie = DIRECOES.map((d) => p.posicao.map((x, e) => x + (d[e] * p.diametro) / 2) as V3)
    if (![p.posicao, ...superficie].every((ponto) => dentroDoCorpo(f, ponto))) {
      return { estado: 'erro', motivo: 'peso-fora-do-corpo', peca: i }
    }
    const encosta = pecas.slice(0, i).some(
      (o) => o.tipo === 'interno' && Math.hypot(...p.posicao.map((x, e) => x - o.posicao[e])) < (p.diametro + o.diametro) / 2,
    )
    if (encosta) return { estado: 'erro', motivo: 'pesos-sobrepostos', peca: i }
  }
  return null
}

export function simular(isca: Isca, detalhe = 48): Resultado {
  const erro = acharErro(isca)
  if (erro) return erro

  const malha = gerarMalha(isca.forma, detalhe, detalhe)
  const corpo = volumeTotal(malha)
  const peso = isca.corpo.tipo === 'estimado' ? { ...isca.corpo, densidade: isca.corpo.densidade * POR_MM3 } : isca.corpo
  const conjunto = somar(corpo, peso, [...isca.pecas, ...ferragem(isca.forma, peso.tipo === 'medido')])

  const agua = AGUA[isca.agua] * POR_MM3
  const massaDeslocada = agua * (corpo.volume + conjunto.volumePecas)
  const faltaParaSuspensa = massaDeslocada - conjunto.massa
  const folga = faltaParaSuspensa / massaDeslocada
  const estado = folga > FAIXA_SUSPENSA ? 'boia' : folga < -FAIXA_SUSPENSA ? 'afunda' : 'suspensa'

  const postura = estado === 'boia' ? repousoBoiando(malha, conjunto, agua) : repousoSubmerso(corpo, conjunto)
  if (postura.tipo === 'nao-convergiu') return { estado: 'erro', motivo: 'nao-convergiu' }
  return { estado, massa: conjunto.massa, faltaParaSuspensa, centroMassa: conjunto.centroMassa, centroVolume: centroDeslocado(corpo, conjunto), postura }
}
