import { ALCANCE, conferir, resumir, type Leitura, type Projeto } from './formato.ts'

const MARCA = '#i='
const MEDIDAS = Object.keys(ALCANCE) as (keyof typeof ALCANCE)[]

/** O mesmo conteúdo do arquivo, em listas, para o endereço ficar curto. Vai depois do #, que o navegador não envia. */
export function paraLink(p: Projeto): string {
  const { versao, pintura, acabamento, agua, forma, corpo, pecas } = resumir(p)
  const texto = JSON.stringify([versao, pintura, agua, MEDIDAS.map((m) => forma[m]), Object.values(corpo), pecas.map(Object.values), acabamento, ...(forma.cortes || forma.barbela ? [forma.cortes ?? []] : []), ...(forma.barbela ? [Object.values(forma.barbela)] : [])])
  return MARCA + btoa(texto).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** null: o endereço não traz isca nenhuma. */
export function doLink(hash: string): Leitura | null {
  if (!hash.startsWith(MARCA)) return null
  try {
    if (hash.length > 20_000) throw new Error('grande demais')
    const [versao, pintura, agua, forma, corpo, pecas, acabamento, cortes, barbela] = JSON.parse(atob(hash.slice(MARCA.length).replaceAll('-', '+').replaceAll('_', '/')))
    return conferir({
      versao, pintura, acabamento, agua,
      forma: { ...Object.fromEntries(MEDIDAS.map((m, i) => [m, forma?.[i]])), cortes, barbela: barbela && { comprimento: barbela[0], largura: barbela[1], angulo: barbela[2] } },
      corpo: corpo?.length === 1 ? { massa: corpo[0] } : { densidade: corpo?.[0], preenchimento: corpo?.[1] },
      pecas: pecas?.map(([peca, massa, x, z]: unknown[]) => ({ peca, massa, x, z })),
    })
  } catch {
    return { ok: false, motivo: 'estragado' }
  }
}
