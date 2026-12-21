import { useRef, type Dispatch } from 'react'
import type { PesoCorpo } from '../fisica/massa.ts'
import { BARBELA } from '../simular.ts'
import { ALCANCE, MASSA, PREENCHIMENTO } from '../projeto/formato.ts'
import type { Acao, Estado } from './estado.ts'
import { Medida } from './Medida.tsx'
import { nomeDaPeca, numero, type Textos } from './textos.ts'

interface Props { t: Textos; estado: Estado; agir: Dispatch<Acao> }

export function Corpo({ t, estado, agir }: Props) {
  const f = estado.atual.isca.forma
  const mm = (qual: 'comprimento' | 'altura' | 'largura', passo: number) => (
    <Medida t={t} agir={agir} nome={t[qual]} valor={f[qual]} min={ALCANCE[qual][0]} max={ALCANCE[qual][1]} passo={passo} unidade="mm"
      mudar={(v) => agir({ tipo: 'forma', mudanca: { [qual]: v } })} />
  )
  /** Mostra como porcentagem o que na forma vai de `de` a `ate`. */
  const parte = (qual: 'pico' | 'ventre' | 'nariz' | 'cauda', de: number, ate: number) => {
    const mostrar = (v: number) => (100 * (v - de)) / (ate - de)
    return (
      <Medida t={t} agir={agir} nome={t[qual]} valor={mostrar(f[qual])} min={mostrar(ALCANCE[qual][0])} max={mostrar(ALCANCE[qual][1])}
        passo={1} casas={0} unidade="%" mudar={(v) => agir({ tipo: 'forma', mudanca: { [qual]: de + (v / 100) * (ate - de) } })} />
    )
  }
  return (
    <section>
      <h2>{t.corpo}</h2>
      {mm('comprimento', 1)}
      {mm('altura', 0.5)}
      {mm('largura', 0.5)}
      <details>
        <summary>{t.ajusteFino}</summary>
        {parte('pico', 0, 1)}
        {parte('ventre', 0, 1)}
        {parte('nariz', 0.5, 2)}
        {parte('cauda', 0.5, 2)}
      </details>
    </section>
  )
}

export function MedidasDaBarbela({ t, estado, agir }: Props) {
  const b = estado.atual.isca.forma.barbela
  if (!b) return null
  const medida = (qual: 'comprimento' | 'largura' | 'angulo') => (
    <Medida t={t} agir={agir} nome={t[qual]} valor={b[qual]} min={BARBELA[qual][0]} max={BARBELA[qual][1]} passo={qual === 'angulo' ? 1 : 0.5}
      casas={qual === 'angulo' ? 0 : 1} unidade={qual === 'angulo' ? '°' : 'mm'} mudar={(v) => agir({ tipo: 'mudar-barbela', mudanca: { [qual]: v } })} />
  )
  return (
    <section aria-label={t.barbela} className="medidas-da-barbela">
      <h2>{t.barbela}</h2>
      {medida('comprimento')}
      {medida('largura')}
      {medida('angulo')}
    </section>
  )
}

export function PecaEscolhida({ t, estado, agir }: Props) {
  const i = estado.selecionada
  const p = i === null ? undefined : estado.atual.isca.pecas[i]
  return (
    <section>
      <h2>{p ? nomeDaPeca(t, p) : t.peca.livre}</h2>
      {i === null || !p ? <p>{t.escolha}</p> : (
        <>
          <Medida key={i} t={t} agir={agir} nome={t.massa} valor={p.massa} min={MASSA.chumbo[0]} max={MASSA[p.tipo === 'interno' ? 'chumbo' : 'garateia'][1]} passo={0.05} casas={2}
            unidade="g" mudar={(massa) => agir({ tipo: 'mudar-peca', indice: i, massa })} />
          <div className="linha">
            <span>{t.doNariz(numero(t, p.posicao[0], 0))}</span>
            <button type="button" onClick={() => agir({ tipo: 'remover', indice: i })}>{t.tirar}</button>
          </div>
        </>
      )}
    </section>
  )
}

/** g/cm³ */
const PLASTICOS = { PLA: 1.24, PETG: 1.27, ABS: 1.04 }

export function Material({ t, estado, agir, massaCorpo }: Props & { massaCorpo: number }) {
  const { corpo, agua } = estado.atual.isca
  const estimado = useRef<PesoCorpo>({ tipo: 'estimado', densidade: PLASTICOS.PLA, preenchimento: 0.45 })
  if (corpo.tipo === 'estimado') estimado.current = corpo
  return (
    <section>
      <h2>{t.material}</h2>
      {corpo.tipo === 'estimado' ? (
        <>
          <label className="linha">
            {t.plastico}
            <select value={corpo.densidade} onChange={(e) => agir({ tipo: 'corpo', corpo: { ...corpo, densidade: Number(e.target.value) } })}>
              {Object.entries(PLASTICOS).map(([nome, d]) => <option key={nome} value={d}>{nome}</option>)}
            </select>
          </label>
          <Medida t={t} agir={agir} nome={t.preenchimento} valor={corpo.preenchimento * 100} min={PREENCHIMENTO[0] * 100} max={PREENCHIMENTO[1] * 100} passo={1} casas={0} unidade="%"
            mudar={(v) => agir({ tipo: 'corpo', corpo: { ...corpo, preenchimento: v / 100 } })} />
        </>
      ) : (
        <Medida t={t} agir={agir} nome={t.pesoCorpo} valor={corpo.massa} min={MASSA.corpo[0]} max={MASSA.corpo[1]} passo={0.1} casas={2} unidade="g" semControle
          mudar={(massa) => agir({ tipo: 'corpo', corpo: { tipo: 'medido', massa } })} />
      )}
      <label className="marcar">
        <input type="checkbox" checked={corpo.tipo === 'medido'}
          onChange={(e) => agir({ tipo: 'corpo', corpo: e.target.checked ? { tipo: 'medido', massa: massaCorpo } : estimado.current })} />
        {t.pesei}
      </label>
      <fieldset className="linha">
        <legend>{t.agua}</legend>
        <span className="opcoes">
          {(['doce', 'salgada'] as const).map((a) => (
            <label key={a}>
              <input type="radio" name="agua" checked={agua === a} onChange={() => agir({ tipo: 'agua', agua: a })} />
              {t.aguas[a]}
            </label>
          ))}
        </span>
      </fieldset>
    </section>
  )
}
