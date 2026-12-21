import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { partes } from '../forma/malha.ts'
import { lerFolgas, OPCOES, type Folgas } from '../exportar/folgas.ts'
import type { Bloqueio, Impressao } from '../exportar/metades.ts'
import { escrever, ler, type Projeto } from '../projeto/formato.ts'
import { paraLink } from '../projeto/link.ts'
import type { Isca } from '../simular.ts'
import type { Pedido } from './exportar.worker.ts'
import { baixar } from './guardar.ts'
import { nomeDaPeca, numero, type Aviso, type Textos } from './textos.ts'

/** Por que a impressão não saiu, e de qual isca se tratava. */
export interface Falha { isca: Isca; motivo: Bloqueio; peca?: number }
export type Recado = Aviso | Falha

/** As folgas são da impressora, não da isca: ficam no navegador e não vão no link. */
const CHAVE_FOLGAS = 'laboratorio-de-iscas:folgas'
function folgasGuardadas(): Folgas {
  try { return lerFolgas(localStorage.getItem(CHAVE_FOLGAS)) } catch { return lerFolgas(null) }
}

function dizer(t: Textos, recado: Recado): string {
  if (typeof recado === 'string') return t.aviso[recado]
  const p = recado.peca === undefined ? null : recado.isca.pecas[recado.peca]
  const qual = p && t.descricao(nomeDaPeca(t, p), numero(t, p.massa, 2), numero(t, p.posicao[0], 0))
  return qual ? `${qual}: ${t.bloqueio[recado.motivo]}` : t.bloqueio[recado.motivo]
}

interface Props {
  t: Textos
  projeto: Projeto
  naoGuarda: boolean
  aberto: boolean
  fechar: () => void
  recado: Recado | null
  avisar: (r: Recado | null) => void
  abrir: (p: Projeto) => void
  aoImprimir: (falha: Falha | null) => void
}

export function Arquivo({ t, projeto, naoGuarda, aberto, fechar, recado, avisar, abrir, aoImprimir }: Props) {
  const painel = useRef<HTMLDialogElement>(null)
  const campoLink = useRef<HTMLInputElement>(null)
  const [gerando, setGerando] = useState<'isca' | 'teste' | null>(null)
  const [folgas, setFolgas] = useState(folgasGuardadas)
  const nome = `${t.nomeArquivo}-${numero(t, projeto.isca.forma.comprimento, 0)}mm`
  const link = aberto ? location.href.split('#')[0] + paraLink(projeto) : ''

  useEffect(() => {
    const el = painel.current!
    if (aberto && !el.open) el.showModal()
    else if (!aberto && el.open) el.close()
    // O aviso manda consertar uma peça: ela não pode ficar atrás dele.
    if (!aberto && recado && typeof recado !== 'string') document.querySelector('#corte')?.scrollIntoView({ block: 'center' })
  }, [aberto])

  async function abrirArquivo(arquivo: File | undefined) {
    if (!arquivo) return
    // Um arquivo gigante não chega a ser lido.
    const lido = arquivo.size > 100_000 ? null : ler(await arquivo.text().catch(() => ''))
    if (!lido?.ok) return avisar(lido?.motivo === 'versao-nova' ? 'versao-nova' : 'arquivo-estragado')
    fechar()
    avisar(null)
    abrir(lido.projeto)
  }

  const soltou = useEffectEvent((e: DragEvent) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    // Sem isto, o navegador trocaria a página pelo arquivo.
    e.preventDefault()
    if (e.type === 'drop') void abrirArquivo(e.dataTransfer.files[0])
  })
  useEffect(() => {
    const ouvir = (e: DragEvent) => soltou(e)
    addEventListener('dragover', ouvir)
    addEventListener('drop', ouvir)
    return () => { removeEventListener('dragover', ouvir); removeEventListener('drop', ouvir) }
  }, [])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      avisar('copiado')
    } catch {
      campoLink.current?.focus()
      campoLink.current?.select()
      avisar('copie-a-mao')
    }
  }

  function mudarFolga(qual: keyof Folgas, mm: number) {
    const novas = { ...folgas, [qual]: mm }
    setFolgas(novas)
    try { localStorage.setItem(CHAVE_FOLGAS, JSON.stringify(novas)) } catch { /* só não lembra na próxima visita */ }
  }

  function imprimir(qual: 'isca' | 'teste') {
    if (gerando) return
    const { isca } = projeto
    setGerando(qual)
    avisar(null)
    const worker = new Worker(new URL('./exportar.worker.ts', import.meta.url), { type: 'module' })
    const terminar = (r: Impressao) => {
      clearTimeout(limite)
      worker.terminate()
      setGerando(null)
      const falha = r.ok ? null : { isca, motivo: r.motivo, peca: r.peca }
      if (r.ok) baixar(qual === 'isca' ? `${nome}-${t.metades}.stl` : `${t.nomeTeste}.stl`, r.stl, 'model/stl')
      aoImprimir(falha)
      avisar(falha ?? (qual === 'teste' ? 'teste-pronto' : r.ok && r.pinos ? 'stl-pronto' : 'stl-sem-pinos'))
    }
    // Numa rede ruim, a biblioteca de corte pode nunca chegar.
    const limite = setTimeout(() => terminar({ ok: false, motivo: 'nao-gerou' }), 60_000)
    worker.onmessage = (e: MessageEvent<Impressao>) => terminar(e.data)
    worker.onerror = (e) => { e.preventDefault(); terminar({ ok: false, motivo: 'nao-gerou' }) }
    worker.postMessage({ isca, folgas: qual === 'isca' ? folgas : undefined } satisfies Pedido)
  }

  const faixa = (
    <div className="recado" role="status">
      {recado && (
        <p>
          <span>{dizer(t, recado)}</span>
          <button type="button" aria-label={t.fecharAviso} onClick={() => avisar(null)}>×</button>
        </p>
      )}
    </div>
  )

  return (
    <>
      {!aberto && faixa}
      <dialog
        ref={painel}
        aria-labelledby="titulo-painel"
        onCancel={(e) => { e.preventDefault(); if (aberto) { fechar(); if (typeof recado === 'string') avisar(null) } }}
        onClose={() => { if (!painel.current?.open && aberto) { fechar(); if (typeof recado === 'string') avisar(null) } }}
      >
        <div className="topo">
          <h2 id="titulo-painel">{t.salvarImprimir}</h2>
          <button type="button" onClick={() => painel.current!.close()}>{t.fechar}</button>
        </div>
        <div className="partes">
          <section>
            <h3>{t.link}</h3>
            <p>{t.sobreLink}</p>
            <input ref={campoLink} readOnly value={link} aria-label={t.link} />
            <button type="button" onClick={copiar}>{t.copiarLink}</button>
          </section>
          <section>
            <h3>{t.arquivo}</h3>
            <p>{naoGuarda ? t.aviso['nao-guarda'] : t.sobreArquivo}</p>
            <button type="button" onClick={() => baixar(`${nome}.json`, escrever(projeto), 'application/json')}>{t.baixarArquivo}</button>
            <label className="botao">
              {t.abrirArquivo}
              <input type="file" accept=".json,application/json" className="so-leitor"
                onChange={(e) => { void abrirArquivo(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </section>
          <section className="impressao">
            <h3>{t.impressao}</h3>
            <p>{t.sobreImpressao(numero(t, folgas.pitao), partes(projeto.isca.forma))}</p>
            <ol>{t.montagem(partes(projeto.isca.forma), !!projeto.isca.forma.barbela).map((passo) => <li key={passo}>{passo}</li>)}</ol>
            <button type="button" className="principal" aria-disabled={gerando !== null} onClick={() => imprimir('isca')}>{gerando === 'isca' ? t.gerando : t.baixarStl}</button>
            <details>
              <summary>{t.ajuste}</summary>
              <p>{t.sobreAjuste}</p>
              <button type="button" aria-disabled={gerando !== null} onClick={() => imprimir('teste')}>{gerando === 'teste' ? t.gerando : t.baixarTeste}</button>
              {(Object.keys(OPCOES) as (keyof Folgas)[]).map((qual) => (
                <label key={qual} className="linha">
                  {t.folga[qual]}
                  <select value={folgas[qual]} onChange={(e) => mudarFolga(qual, Number(e.target.value))}>
                    {OPCOES[qual].map((mm, i) => <option key={mm} value={mm}>{t.coluna(i + 1, numero(t, mm))}</option>)}
                  </select>
                </label>
              ))}
            </details>
          </section>
        </div>
        {aberto && faixa}
      </dialog>
    </>
  )
}
