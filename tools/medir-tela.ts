// Fluidez de verdade: arrasta o comprimento por 10 s no Edge, com a tela já servida em localhost:5189.
// Com `recolhendo`, a isca articulada nada na puxada mais rápida enquanto isso.
import { chromium } from '@playwright/test'

const METAS = { mexida: 8, quadro: 17, resultado: 50 }

const navegador = await chromium.launch({ channel: 'msedge', headless: false })
const page = await navegador.newPage({ viewport: { width: 1366, height: 768 } })
await page.addInitScript(() => {
  const dados = { respostas: [] as { mm: number; quando: number }[] }
  Object.assign(window, { dados })
  const Original = Worker
  window.Worker = class extends Original {
    postMessage(pedido: { forma?: { comprimento: number } }) {
      const mm = pedido.forma?.comprimento
      // O nado tem outro worker, e o pedido dele não traz a forma solta.
      if (mm) this.addEventListener('message', () => dados.respostas.push({ mm, quando: performance.now() }), { once: true })
      super.postMessage(pedido)
    }
  } as typeof Worker
})
await page.goto('http://localhost:5189')
await page.waitForFunction(() => document.querySelector('#veredito h1')?.textContent)
if (process.argv[2] === 'recolhendo') {
  await page.getByRole('button', { name: /Articulada|Jointed/ }).click()
  await page.getByText(/^(Rápido|Fast)$/).click()
}
await page.waitForTimeout(1500)

const { placa, mexidas, quadros, esperas } = await page.evaluate(async () => {
  const { dados } = window as unknown as { dados: { respostas: { mm: number; quando: number }[] } }
  const controle = document.querySelector<HTMLInputElement>('main section input[type=range]')!
  const escrever = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  const quadro = () => new Promise<number>((ok) => requestAnimationFrame(ok))
  const mexidas: number[] = [], quadros: number[] = []
  const quando = new Map<number, number>()
  dados.respostas.length = 0
  let antes = await quadro()
  const fim = antes + 10_000
  for (let i = 0; antes < fim; i++) {
    const agora = await quadro()
    quadros.push(agora - antes)
    antes = agora
    // Vai e volta de 60 a 180 mm; a fração torna cada valor único.
    const mm = 60 + Math.abs(((i * 1.5) % 240) - 120) + i * 1e-5
    controle.step = 'any'
    const inicio = performance.now()
    quando.set(mm, inicio)
    escrever.call(controle, String(mm))
    controle.dispatchEvent(new Event('input', { bubbles: true }))
    await Promise.resolve()
    mexidas.push(performance.now() - inicio)
  }
  await new Promise((ok) => setTimeout(ok, 300))
  const gl = document.createElement('canvas').getContext('webgl')!
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    placa: info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '?',
    mexidas, quadros: quadros.slice(1),
    esperas: dados.respostas.filter((r) => quando.has(r.mm)).map((r) => r.quando - quando.get(r.mm)!),
  }
})
await navegador.close()

console.log(placa)
const linha = (nome: string, valores: number[], meta: number) => {
  const o = valores.toSorted((a, b) => a - b)
  const [m, p95, pior] = [0.5, 0.95, 1].map((q) => o[Math.ceil(q * o.length) - 1])
  console.log(`${nome.padEnd(26)} n ${o.length}   mediana ${m.toFixed(1)}   p95 ${p95.toFixed(1)}   pior ${pior.toFixed(1)} ms   ${p95 <= meta ? 'dentro' : 'FORA'} da meta de ${meta}`)
}
linha('trabalho por mexida', mexidas, METAS.mexida)
linha('tempo entre quadros', quadros, METAS.quadro)
linha('da mexida ao resultado', esperas, METAS.resultado)
