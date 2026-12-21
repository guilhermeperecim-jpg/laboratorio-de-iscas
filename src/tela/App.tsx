import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { EXEMPLOS } from '../exemplos.ts'
import { MAX_PECAS, type Acabamento, type Pintura, type Projeto } from '../projeto/formato.ts'
import type { Isca, Resultado } from '../simular.ts'
import { pesarBarbela } from '../forma/barbela.ts'
import { partes } from '../forma/malha.ts'
import { suspender } from '../suspender.ts'
import { Arquivo, type Falha, type Recado } from './Arquivo.tsx'
import { AGUAS, ambiente, type Cor, type CorDaAgua, type Luz } from './cena/ambiente.ts'
import { Cena } from './cena/cena.ts'
import { Corpo, Material, MedidasDaBarbela, PecaEscolhida } from './Controles.tsx'
import { reduzir } from './estado.ts'
import { comecar, useGuardar } from './guardar.ts'
import { criarMotor, criarMotorDoNado } from './motor.ts'
import { Prancha } from './Prancha.tsx'
import { TEXTOS, type Lingua, type Textos } from './textos.ts'
import { Veredito, type Nadando } from './Veredito.tsx'

const ABERTURA: Record<keyof typeof EXEMPLOS, Projeto> = {
  boia: { isca: EXEMPLOS.boia, pintura: 'tucunare', acabamento: 'verniz' },
  suspensa: { isca: EXEMPLOS.suspensa, pintura: 'lambari', acabamento: 'verniz' },
  afunda: { isca: EXEMPLOS.afunda, pintura: 'osso', acabamento: 'verniz' },
  articulada: { isca: EXEMPLOS.articulada, pintura: 'tucunare', acabamento: 'holografica' },
}
/** Em m/s, na ordem de `puxadas` nos textos. */
const VELOCIDADES = [0, 0.3, 0.6, 1]
const CHAVE_LINGUA = 'laboratorio-de-iscas:lingua'

function linguaInicial(): Lingua {
  try {
    const salva = localStorage.getItem(CHAVE_LINGUA)
    if (salva === 'pt' || salva === 'en') return salva
  } catch { /* sem armazenamento, segue a língua do navegador */ }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

const css = (c: Cor) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`
/** Tudo que não vai na balança com o corpo. */
const massaDasPecas = (i: Isca) => i.pecas.reduce((s, p) => s + p.massa, pesarBarbela(i.forma)?.massa ?? 0)

export function App() {
  const [lingua, setLingua] = useState(linguaInicial)
  const t = TEXTOS[lingua]
  const [inicio] = useState(() => comecar(ABERTURA.boia))
  const [estado, agir] = useReducer(reduzir, inicio.estado)
  const [recado, setRecado] = useState<Recado | null>(null)
  const [naoGuarda, setNaoGuarda] = useState(false)
  const [painel, setPainel] = useState(false)
  const [falha, setFalha] = useState<Falha | null>(null)
  /** A isca em que o ajuste não deu certo; mudou, o aviso some. */
  const [semAjuste, setSemAjuste] = useState<Isca | null>(null)
  const [sem3D, setSem3D] = useState(false)
  const [calculado, setCalculado] = useState<{ r: Resultado; isca: Isca } | null>(null)
  const [dentro, setDentro] = useState(false)
  const [corDaAgua, setCorDaAgua] = useState<CorDaAgua>('cha')
  const [luz, setLuz] = useState<Luz>('dia')
  const [velocidade, setVelocidade] = useState(0)
  const [nado, setNado] = useState<Nadando | null>(null)
  const motor = useRef<ReturnType<typeof criarMotor>>(null)
  const motorDoNado = useRef<ReturnType<typeof criarMotorDoNado>>(null)
  const { isca, pintura, acabamento } = estado.atual

  useEffect(() => {
    motor.current = criarMotor((r, i) => setCalculado({ r, isca: i }))
    motorDoNado.current = criarMotorDoNado((n, p) => n && setNado({ ...n, velocidade: p.velocidade, comprimento: p.isca.forma.comprimento, partes: partes(p.isca.forma) }))
    return () => { motor.current?.fechar(); motorDoNado.current?.fechar() }
  }, [])
  useEffect(() => { motor.current?.pedir(isca) }, [isca])
  useEffect(() => { if (velocidade) motorDoNado.current?.pedir({ isca, velocidade }) }, [isca, velocidade])
  useGuardar(estado.atual, () => { setNaoGuarda(true); setRecado('nao-guarda') })
  // O leitor de tela só fala o que muda depois de a página aparecer.
  useEffect(() => setRecado(inicio.aviso), [inicio])
  // Estes recados falam da isca que estava na tela; mudou a isca, deixaram de valer.
  const falada = useRef(estado.atual)
  useEffect(() => {
    if (falada.current === estado.atual) return
    falada.current = estado.atual
    setRecado((r) => (r === 'veio-do-link' || typeof r === 'object' ? null : r))
  }, [estado.atual])

  useEffect(() => {
    document.documentElement.lang = t.codigo
    document.title = t.titulo
  }, [t])

  useEffect(() => {
    const atalho = (e: globalThis.KeyboardEvent) => {
      const escrevendo = e.target instanceof HTMLElement && 'digitando' in e.target.dataset
      const tecla = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || escrevendo || (tecla !== 'z' && tecla !== 'y')) return
      e.preventDefault()
      if (document.querySelector('dialog[open]')) return
      agir({ tipo: tecla === 'y' || e.shiftKey ? 'refazer' : 'desfazer' })
    }
    // O número digitado precisa valer antes de o toque mudar a seleção ou começar um arraste.
    const largarCampo = (e: PointerEvent) => {
      const foco = document.activeElement
      if (foco instanceof HTMLElement || foco instanceof SVGElement) if (!foco.contains(e.target as Node)) foco.blur()
    }
    addEventListener('keydown', atalho)
    addEventListener('pointerdown', largarCampo, true)
    return () => { removeEventListener('keydown', atalho); removeEventListener('pointerdown', largarCampo, true) }
  }, [])

  function trocarLingua() {
    const nova = lingua === 'pt' ? 'en' : 'pt'
    setLingua(nova)
    try { localStorage.setItem(CHAVE_LINGUA, nova) } catch { /* só não lembra na próxima visita */ }
  }

  function deixarSuspensa() {
    const ajuste = suspender(isca, estado.selecionada)
    if (!ajuste) return setSemAjuste(isca)
    // Sendo puxada, o resultado não diria que ficou suspensa.
    setVelocidade(0)
    agir({ tipo: 'trocar-peca', ...ajuste })
  }

  const r = calculado?.r ?? null
  const cheia = isca.pecas.length >= MAX_PECAS
  const massaCorpo = calculado && calculado.r.estado !== 'erro' ? Math.max(0.1, calculado.r.massa - massaDasPecas(calculado.isca)) : 7

  return (
    <>
      <Palco t={t} projeto={estado.atual} resultado={r} dentro={dentro} corDaAgua={corDaAgua} luz={luz} velocidade={velocidade} nado={velocidade ? nado : null} sem3D={sem3D} mudar3D={setSem3D} falando={estado.gesto === 'nenhum'}>
        <header>
          <strong>{t.titulo}</strong>
          <div role="group" aria-label={t.exemplos} className="exemplos">
            {(Object.keys(ABERTURA) as (keyof typeof ABERTURA)[]).map((e) => (
              <button key={e} type="button" onClick={() => agir({ tipo: 'abrir', projeto: ABERTURA[e] })}>{t.exemplo[e]}</button>
            ))}
          </div>
          <div>
            <button type="button" aria-label={t.desfazer} title={t.desfazer} disabled={!estado.passado.length} onClick={() => agir({ tipo: 'desfazer' })}><Volta /></button>
            <button type="button" aria-label={t.refazer} title={t.refazer} disabled={!estado.futuro.length} onClick={() => agir({ tipo: 'refazer' })}><Volta espelhada /></button>
            <button type="button" className="lingua" aria-label={t.outraLingua} onClick={trocarLingua}><span>{t.outraLingua}</span><span>{lingua === 'pt' ? 'EN' : 'PT'}</span></button>
          </div>
          <button type="button" className="principal" aria-label={t.salvarImprimir} onClick={() => { setRecado(null); setPainel(true) }}>
            {t.salvar}<span>&nbsp;{t.eImprimir}</span>
          </button>
        </header>
      </Palco>

      <div className="puxada">
        <fieldset className="opcoes" aria-label={t.partes}>
          {t.quantasPartes.map((nome, i) => (
            <label key={i}><input type="radio" name="partes" checked={(isca.forma.cortes?.length ?? 0) === i} onChange={() => agir({ tipo: 'partes', quantas: (i + 1) as 1 | 2 | 3 })} />{nome}</label>
          ))}
        </fieldset>
        <div className="opcoes liga">
          <label><input type="checkbox" checked={!!isca.forma.barbela} onChange={(e) => agir({ tipo: 'barbela', tem: e.target.checked })} />{t.barbela}</label>
        </div>
        <fieldset className="opcoes" aria-label={t.puxada}>
          {VELOCIDADES.map((v, i) => (
            <label key={v}><input type="radio" name="puxada" checked={velocidade === v} onChange={() => setVelocidade(v)} />{t.puxadas[i]}</label>
          ))}
        </fieldset>
      </div>

      {!sem3D && <div className="aparencia">
        <fieldset className="aguas" aria-label={t.corDaAgua}>
          <span aria-hidden="true">{t.aguaCor[corDaAgua]}</span>
          {(Object.keys(AGUAS) as CorDaAgua[]).map((a) => (
            <label key={a} title={t.aguaCor[a]}>
              <input type="radio" name="cor-da-agua" aria-label={t.aguaCor[a]} checked={corDaAgua === a} onChange={() => setCorDaAgua(a)} />
              <i style={{ background: `linear-gradient(${css(AGUAS[a].raso)}, ${css(AGUAS[a].fundo)})` }} />
            </label>
          ))}
        </fieldset>
        <fieldset aria-label={t.luz}>
          {(['dia', 'noite'] as const).map((l) => (
            <label key={l}><input type="radio" name="luz" checked={luz === l} onChange={() => setLuz(l)} />{t.luzes[l]}</label>
          ))}
        </fieldset>
        <fieldset>
          <legend>{t.pintura}</legend>
          {(Object.keys(t.pinturas) as Pintura[]).map((p) => (
            <label key={p}>
              <input type="radio" name="pintura" checked={pintura === p} onChange={() => agir({ tipo: 'pintura', pintura: p })} />
              <i className={`amostra ${p}`} />{t.pinturas[p]}
            </label>
          ))}
        </fieldset>
        <select aria-label={t.acabamento} title={t.acabamento} value={acabamento} onChange={(e) => agir({ tipo: 'acabamento', acabamento: e.target.value as Acabamento })}>
          {Object.entries(t.acabamentos).map(([a, nome]) => <option key={a} value={a}>{nome}</option>)}
        </select>
        <button type="button" aria-pressed={dentro} onClick={() => setDentro(!dentro)}>{t.porDentro}</button>
      </div>}

      <main>
        <div className="corte">
          <Prancha t={t} estado={estado} agir={agir} resultado={r} bloqueada={falha?.isca === isca ? falha.peca : undefined} />
          <div className="acoes">
            {(['chumbo', 'garateia', 'argola'] as const).map((p) => (
              <button key={p} type="button" disabled={cheia} aria-label={t.adicionar[p]} onClick={() => agir({ tipo: 'adicionar', peca: p })}>+ {t.peca[p === 'chumbo' ? 'interno' : p]}</button>
            ))}
            <button type="button" disabled={!r || r.estado === 'erro' || r.estado === 'suspensa'} onClick={deixarSuspensa}>{t.deixarSuspensa}</button>
            {cheia && <span>{t.limite(MAX_PECAS)}</span>}
            <span className="legenda">
              <span><b className="massa">↓</b> {t.centroPeso}</span>
              <span><b className="volume">↑</b> {t.centroVolume}</span>
            </span>
            <p role="status" className="aviso">{semAjuste === isca && t.naoSuspende}</p>
          </div>
          <MedidasDaBarbela t={t} estado={estado} agir={agir} />
        </div>
        <Corpo t={t} estado={estado} agir={agir} />
        <div className="coluna">
          <PecaEscolhida t={t} estado={estado} agir={agir} />
          <Material t={t} estado={estado} agir={agir} massaCorpo={massaCorpo} />
        </div>
        <details><summary>{t.ignora}</summary><p>{t.ignorado}</p></details>
      </main>

      <Arquivo
        t={t} projeto={estado.atual} naoGuarda={naoGuarda} aberto={painel} fechar={() => setPainel(false)} recado={recado} avisar={setRecado}
        abrir={(projeto) => agir({ tipo: 'abrir', projeto })}
        aoImprimir={setFalha}
      />
    </>
  )
}

interface PalcoProps { t: Textos; projeto: Projeto; resultado: Resultado | null; dentro: boolean; corDaAgua: CorDaAgua; luz: Luz; velocidade: number; nado: Nadando | null; sem3D: boolean; mudar3D: (sem: boolean) => void; falando: boolean; children: ReactNode }

/** Junta a cena 3D, que tem laço próprio, com os textos por cima dela. */
function Palco({ t, projeto, resultado, dentro, corDaAgua, luz, velocidade, nado, sem3D, mudar3D, falando, children }: PalcoProps) {
  const caixa = useRef<HTMLDivElement>(null)
  const cena = useRef<Cena | null>(null)

  useLayoutEffect(() => {
    const el = caixa.current!
    const perdeu = () => mudar3D(true)
    const voltou = () => mudar3D(false)
    // Estes avisos não sobem da tela 3D para a caixa: só dá para ouvir na descida.
    el.addEventListener('webglcontextlost', perdeu, true)
    el.addEventListener('webglcontextrestored', voltou, true)
    try { cena.current = new Cena(el) } catch { mudar3D(true) }
    return () => {
      el.removeEventListener('webglcontextlost', perdeu, true)
      el.removeEventListener('webglcontextrestored', voltou, true)
      cena.current?.fechar()
      cena.current = null
    }
  }, [])
  useLayoutEffect(() => cena.current?.mostrar(projeto), [projeto])
  useLayoutEffect(() => { if (resultado) cena.current?.assentar(resultado) }, [resultado])
  useLayoutEffect(() => cena.current?.porDentro(dentro), [dentro])
  useLayoutEffect(() => cena.current?.cercar(corDaAgua, luz), [corDaAgua, luz])
  useLayoutEffect(() => cena.current?.recolher(velocidade, nado), [velocidade, nado])

  // Com erro, os textos ficam onde estavam: a isca também não sai do lugar.
  const lugar = useRef('boia')
  if (resultado && resultado.estado !== 'erro') lugar.current = resultado.estado

  function girar(e: KeyboardEvent) {
    const lado = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!lado) return
    e.preventDefault()
    cena.current?.girar(lado * 0.25)
  }

  // Sem 3D, o fundo é um degradê do CSS com estas mesmas cores.
  const cores = ambiente(corDaAgua, luz)
  return (
    <section id="palco" data-estado={nado ? 'puxada' : lugar.current} data-luz={luz}
      style={{ '--ceu': css(cores.ceuAlto), '--rio': css(cores.raso), '--fundo': css(cores.fundo) } as CSSProperties}>
      <div id="cena" ref={caixa} tabIndex={sem3D ? undefined : 0} role="img" aria-label={t.cena} onKeyDown={girar} />
      {children}
      <Veredito t={t} resultado={resultado} nadando={nado} falando={falando} />
      {sem3D && <p className="sem-3d" role="status">{t.sem3D}</p>}
    </section>
  )
}

const Volta = ({ espelhada = false }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2"
    strokeLinecap="round" strokeLinejoin="round" style={espelhada ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M9 3 4 8l5 5M4 8h10a6 6 0 0 1 0 12h-3" />
  </svg>
)
