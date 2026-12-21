import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { EXEMPLOS } from '../src/exemplos.ts'
import { chumbo } from '../src/pecas.ts'
import { escrever } from '../src/projeto/formato.ts'
import { paraLink } from '../src/projeto/link.ts'
import { comprimento, escala, expect, peca, puxar, test, veredito } from './pagina.ts'

const abrirPainel = (page: Page) => page.getByRole('button', { name: 'Salvar e imprimir' }).click()
const painel = (page: Page) => page.getByRole('dialog')
const desfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer' })
async function esticar(page: Page, mm: string) {
  await comprimento(page).fill(mm)
  await comprimento(page).press('Enter')
  await expect(comprimento(page)).toHaveValue(mm)
}
const SUSPENSA = paraLink({ isca: EXEMPLOS.suspensa, pintura: 'osso', acabamento: 'verniz' })
const arquivo = (texto: string, name = 'isca.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(texto) })

test('recarregar mantém a isca e a pintura', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Osso' }).check({ force: true })
  await esticar(page, '95')
  await page.reload()
  await expect(comprimento(page)).toHaveValue('95')
  await expect(page.getByRole('radio', { name: 'Osso' })).toBeChecked()
  await expect(desfazer(page)).toBeDisabled()
})

test('link abre a isca dele sem apagar a minha', async ({ page }) => {
  await page.goto('/')
  await esticar(page, '95')
  // Colar um link com a página aberta só troca o que vem depois do #.
  await page.goto('/' + SUSPENSA)
  await expect(veredito(page)).toHaveText('Suspensa')
  await expect(page.getByText('Desfazer traz a sua de volta')).toBeVisible()
  await page.reload()
  await expect(veredito(page)).toHaveText('Suspensa')
  await page.goto('about:blank')
  await page.goto('/')
  await expect(comprimento(page)).toHaveValue('95')

  await page.goto('/' + SUSPENSA)
  await expect(veredito(page)).toHaveText('Suspensa')
  await page.keyboard.press('Control+z')
  await expect(comprimento(page)).toHaveValue('95')
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('')
  await expect(page.getByText('veio do link')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(comprimento(page)).toHaveValue('80')
  await page.reload()
  await expect(comprimento(page)).toHaveValue('80')
})

test('link estragado avisa e mantém a isca', async ({ page }) => {
  await page.goto('/')
  await esticar(page, '95')
  await page.goto('/' + SUSPENSA.slice(0, -9))
  await expect(page.getByText('Este link está incompleto ou estragado')).toBeVisible()
  await expect(comprimento(page)).toHaveValue('95')
  await page.getByRole('button', { name: 'Fechar aviso' }).click()
  await expect(page.getByText('Este link está incompleto')).toHaveCount(0)
})

test('copiar link leva a isca que está na tela', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await esticar(page, '95')
  await abrirPainel(page)
  await page.getByRole('button', { name: 'Copiar link' }).click()
  await expect(painel(page)).toContainText('Link copiado')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  await page.evaluate(() => localStorage.clear())
  await page.goto('about:blank')
  await page.goto(link)
  await expect(comprimento(page)).toHaveValue('95')
})

test('se o navegador não deixa copiar, o link fica selecionado', async ({ page }) => {
  await page.addInitScript(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('não')) })
  await page.goto('/')
  await abrirPainel(page)
  await page.getByRole('button', { name: 'Copiar link' }).click()
  await expect(painel(page)).toContainText('Copie o link selecionado')
  expect(await page.evaluate(() => getSelection()!.toString() || (document.activeElement as HTMLInputElement).value)).toContain('#i=')
})

test('baixar o arquivo, mudar tudo e abrir de novo traz a isca de volta', async ({ page }) => {
  await page.goto('/')
  await esticar(page, '95')
  await abrirPainel(page)
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar arquivo' }).click()
  const baixado = await espera
  expect(baixado.suggestedFilename()).toBe('isca-95mm.json')
  const texto = await readFile(await baixado.path(), 'utf8')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Que afunda' }).click()
  await expect(veredito(page)).toHaveText('Afunda')
  await abrirPainel(page)
  await page.getByLabel('Abrir arquivo').setInputFiles(arquivo(texto))
  await expect(painel(page)).toBeHidden()
  await expect(comprimento(page)).toHaveValue('95')
  await page.keyboard.press('Control+z')
  await expect(comprimento(page)).toHaveValue('62')
})

test('arquivo que não serve avisa e não muda a isca', async ({ page }) => {
  await page.goto('/')
  await abrirPainel(page)
  const abrir = page.getByLabel('Abrir arquivo')
  await abrir.setInputFiles(arquivo('{"name":"outro"}'))
  await expect(painel(page)).toContainText('não é de uma isca')
  await abrir.setInputFiles(arquivo(escrever({ isca: EXEMPLOS.boia, pintura: 'osso', acabamento: 'verniz' }).replace('"versao": 1', '"versao": 2')))
  await expect(painel(page)).toContainText('versão mais nova')
  await page.keyboard.press('Escape')
  await expect(comprimento(page)).toHaveValue('110')
  await expect(desfazer(page)).toBeDisabled()
})

test('soltar um arquivo na página abre a isca', async ({ page }) => {
  await page.goto('/')
  const soltar = (texto: string) => page.evaluate((texto) => {
    const dados = new DataTransfer()
    dados.items.add(new File([texto], 'isca.json'))
    for (const tipo of ['dragover', 'drop']) document.querySelector('main')!.dispatchEvent(new DragEvent(tipo, { dataTransfer: dados, bubbles: true, cancelable: true }))
  }, texto)
  await soltar('lixo')
  await expect(page.getByText('não é de uma isca')).toBeVisible()
  await soltar(escrever({ isca: EXEMPLOS.afunda, pintura: 'osso', acabamento: 'verniz' }))
  await expect(comprimento(page)).toHaveValue('62')
  await expect(page.getByText('não é de uma isca')).toHaveCount(0)
})

test('sem poder guardar, a tela funciona e avisa uma vez', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('bloqueado', 'SecurityError') } })
  })
  await page.goto('/')
  await expect(veredito(page)).toHaveText('Boia')
  await esticar(page, '95')
  const aviso = page.getByRole('status').getByText('Este navegador não deixa guardar')
  await expect(aviso).toBeVisible()
  await abrirPainel(page)
  await expect(painel(page)).toContainText('não deixa guardar')
  await expect(painel(page)).not.toContainText('guarda sozinho')
  await page.keyboard.press('Escape')
  await esticar(page, '96')
  await page.waitForTimeout(700)
  await expect(aviso).toHaveCount(0)
})

test('isca guardada estragada não impede de abrir, e o aviso aparece', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('laboratorio-de-iscas:isca', '{"versao":1,'))
  await page.reload()
  await expect(veredito(page)).toHaveText('Boia')
  await expect(page.getByText('A isca guardada neste navegador não abriu')).toBeVisible()
})

test('baixa o STL da isca do momento do clique', async ({ page }) => {
  const pedidos: string[] = []
  page.on('request', (r) => pedidos.push(r.url()))
  await page.goto('/')
  await expect(veredito(page)).toHaveText('Boia')
  expect(pedidos.filter((u) => /wasm|manifold|exportar/.test(u))).toEqual([])
  // Segura a biblioteca até a isca já ser outra.
  let soltar = () => {}
  const segurado = new Promise<void>((r) => { soltar = r })
  await page.route(/\.wasm/, async (r) => { await segurado; await r.continue() })
  await abrirPainel(page)
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar STL' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Que afunda' }).click()
  await expect(comprimento(page)).toHaveValue('62')
  soltar()
  const baixado = await espera
  expect(baixado.suggestedFilename()).toBe('isca-110mm-metades.stl')
  const stl = await readFile(await baixado.path())
  const triangulos = stl.readUInt32LE(80)
  expect(triangulos).toBeGreaterThan(20_000)
  expect(stl.length).toBe(84 + 50 * triangulos)
  let maior = 0
  for (let i = 0; i < triangulos; i++) maior = Math.max(maior, stl.readFloatLE(84 + 50 * i + 12))
  expect(maior).toBeGreaterThan(108)
})

test('a folga escolhida entra no STL e fica guardada, e a peça de teste baixa', async ({ page }) => {
  await page.goto('/')
  await abrirPainel(page)
  const baixar = async (botao: string) => {
    const espera = page.waitForEvent('download')
    await page.getByRole('button', { name: botao }).click()
    const d = await espera
    return { nome: d.suggestedFilename(), stl: await readFile(await d.path()) }
  }
  const normal = await baixar('Baixar STL')
  await expect(painel(page)).toContainText('STL baixado. Abra')
  await page.getByText('Ajustar para a impressora').click()
  const teste = await baixar('Baixar peça de teste')
  expect(teste.nome).toBe('peca-de-teste.stl')
  expect(teste.stl.length).toBe(84 + 50 * teste.stl.readUInt32LE(80))
  await expect(painel(page)).toContainText('Peça de teste baixada')
  await page.getByLabel('Furo do pino').selectOption({ label: 'Coluna 4: 2,4 mm' })
  expect((await baixar('Baixar STL')).stl.equals(normal.stl)).toBe(false)
  await page.reload()
  await abrirPainel(page)
  await page.getByText('Ajustar para a impressora').click()
  await expect(page.getByLabel('Furo do pino')).toHaveValue('2.4')
  await expect(page.getByLabel('Folga da barbela')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('.liga label').click()
  await abrirPainel(page)
  await expect(page.getByLabel('Folga da barbela')).toBeVisible()
})

test('impressão bloqueada diz o motivo e marca a peça no corte', async ({ page }) => {
  const isca = { ...EXEMPLOS.boia, pecas: [...EXEMPLOS.boia.pecas, chumbo(1, [30, 0, -4.5])] }
  await page.goto('/' + paraLink({ isca, pintura: 'osso', acabamento: 'verniz' }))
  await expect(peca(page, /^Chumbo de 1 g/)).toBeVisible()
  await abrirPainel(page)
  await page.getByRole('button', { name: 'Baixar STL' }).click()
  await expect(painel(page)).toContainText('menos de 1,2 mm')
  await expect(painel(page)).toContainText('Chumbo de 1 g, a 30 mm do nariz')
  await page.keyboard.press('Escape')
  const marcado = peca(page, /^Chumbo de 1 g.*fora do lugar/)
  await expect(marcado).toContainText('!')
  // O motivo continua à vista na hora de consertar, e some quando a isca muda.
  await expect(page.getByText('menos de 1,2 mm')).toBeVisible()
  await puxar(page, marcado, 0, -4 * (await escala(page)))
  await expect(peca(page, /fora do lugar/)).toHaveCount(0)
  await expect(page.getByText('menos de 1,2 mm')).toHaveCount(0)
})

test('sem internet para baixar a parte do corte, explica e deixa tentar de novo', async ({ page, erros }) => {
  await page.goto('/')
  await page.route(/\.wasm/, (r) => r.fulfill({ status: 200, contentType: 'application/wasm', body: 'nada' }))
  await abrirPainel(page)
  const baixar = page.getByRole('button', { name: 'Baixar STL' })
  await baixar.click()
  await expect(painel(page)).toContainText('Não consegui gerar')
  await page.unroute(/\.wasm/)
  const espera = page.waitForEvent('download')
  await baixar.click()
  await espera
  await expect(painel(page)).not.toContainText('Não consegui gerar')
  // A biblioteca escreve no console a falha que este teste provoca.
  expect(erros.splice(0).filter((e) => !/wasm|WebAssembly|ArrayBuffer instantiation/i.test(e))).toEqual([])
})

test('o painel fecha com Esc e com o botão, e devolve o foco', async ({ page }) => {
  await page.goto('/')
  const botao = page.getByRole('button', { name: 'Salvar e imprimir' })
  await botao.focus()
  await page.keyboard.press('Enter')
  await expect(painel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(painel(page)).toBeHidden()
  await expect(botao).toBeFocused()
  await page.keyboard.press('Enter')
  await painel(page).getByRole('button', { name: 'Fechar' }).click()
  await expect(botao).toBeFocused()
})

test('painel em inglês, sem rolar para o lado e com alvos bons para o dedo', async ({ page }, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: 'Save and print' }).click()
  const p = painel(page)
  expect(await p.innerText()).not.toMatch(/[ãõçáéíóú]|chumbo|peso|arquivo/i)
  expect(await p.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (info.project.name !== 'celular') return
  const alturas = await p.locator('button, .botao, input[readonly]').evaluateAll((es) => es.map((e) => e.getBoundingClientRect().height))
  expect(Math.min(...alturas)).toBeGreaterThanOrEqual(43.5)
})

for (const w of [360, 768, 900, 990]) {
  test(`o botão de salvar não cobre o resultado com ${w} px de largura`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 1024 })
    await page.goto('/')
    await expect(veredito(page)).toHaveText('Boia')
    const linhas = await page.locator('header').evaluate((h) => new Set([...h.children].map((e) => { const c = e.getBoundingClientRect(); return Math.round((c.top + c.bottom) / 20) })).size)
    expect(linhas).toBe(w < 760 ? 2 : 1)
  })
}

test('mexer na isca de um link e fechar não perde a minha', async ({ page }) => {
  await page.goto('/')
  await esticar(page, '95')
  await page.goto('about:blank')
  await page.goto('/' + SUSPENSA)
  await esticar(page, '81')
  await page.goto('about:blank')
  await page.goto('/')
  await expect(comprimento(page)).toHaveValue('81')
  await desfazer(page).click()
  await expect(comprimento(page)).toHaveValue('95')
})

test('abrir o próprio link não promete um desfazer que não existe', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Suspensa', exact: true }).click()
  await page.getByRole('radio', { name: 'Osso' }).check({ force: true })
  await page.goto('about:blank')
  await page.goto('/' + SUSPENSA)
  await expect(veredito(page)).toHaveText('Suspensa')
  await expect(desfazer(page)).toBeDisabled()
  await expect(page.getByText('veio do link')).toHaveCount(0)
})

test('link de versão mais nova continua no endereço para tentar de novo', async ({ page }) => {
  await page.goto('/#i=' + btoa('[2]'))
  await expect(page.getByText('versão mais nova')).toBeVisible()
  await page.reload()
  await expect(page.getByText('versão mais nova')).toBeVisible()
})

test('Ctrl+Z com o painel aberto não muda a isca escondida', async ({ page }) => {
  await page.goto('/')
  await esticar(page, '95')
  await abrirPainel(page)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Escape')
  await expect(comprimento(page)).toHaveValue('95')
})

test('geração que não termina desiste e explica', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.route(/\.wasm/, () => { /* nunca responde */ })
  await abrirPainel(page)
  await page.getByRole('button', { name: 'Baixar STL' }).click()
  await expect(painel(page)).toContainText('Gerando')
  await page.clock.runFor(61_000)
  await expect(painel(page)).toContainText('Não consegui gerar')
  await expect(page.getByRole('button', { name: 'Baixar STL' })).toBeVisible()
})
