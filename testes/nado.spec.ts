import type { Page } from '@playwright/test'
import { escala, expect, puxar, test, veredito } from './pagina.ts'

test.beforeEach(async ({ page }) => { await page.goto('/') })
const recolher = (page: Page, quanto: string) => page.getByRole('group', { name: 'Recolhimento' }).getByText(quanto, { exact: true }).click()
const partes = (page: Page) => page.getByRole('group', { name: 'Partes do corpo' })
const dividir = (page: Page, quantas: string) => partes(page).getByText(quantas, { exact: true }).click()
const nado = (page: Page) => page.locator('#veredito')

test('a isca articulada nada ao ser recolhida, e parada volta a boiar quieta', async ({ page }) => {
  await page.getByRole('button', { name: 'Articulada' }).click()
  await recolher(page, 'Devagar')
  await expect(veredito(page)).toHaveText('Nado fechado')
  const batidas = async () => Number((await nado(page).innerText()).match(/Bate a cauda ([\d,]+)/)![1].replace(',', '.'))
  const devagar = await batidas()
  await recolher(page, 'Rápido')
  await expect.poll(batidas).toBeGreaterThan(2 * devagar)
  await recolher(page, 'Parada')
  await expect(veredito(page)).toHaveText('Boia')
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao', { timeout: 25_000 })
})

test('inteira vai reta; dividida, nada; e o desfazer junta de novo', async ({ page }) => {
  await recolher(page, 'Normal')
  await expect(veredito(page)).toHaveText('Vai reta')
  await dividir(page, '2 partes')
  await expect(veredito(page)).toHaveText('Nado aberto')
  await dividir(page, '3 partes')
  await expect(veredito(page)).toHaveText('Nado fechado')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(partes(page).getByRole('radio', { name: 'Inteira' })).toBeChecked()
  await expect(veredito(page)).toHaveText('Vai reta')
})

for (const [largura, altura] of [[1366, 768], [1024, 768], [814, 794], [375, 667]] as const) {
  test(`em ${largura} × ${altura}, dá para dividir a isca sem rolar a tela`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    await expect(partes(page)).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('group', { name: 'Recolhimento' })).toBeInViewport({ ratio: 1 })
  })
}

test('a alça da articulação não fica em cima das outras', async ({ page }) => {
  for (const quantas of ['2 partes', '3 partes']) {
    await dividir(page, quantas)
    await expect(page.locator('.articulacao')).toHaveCount(quantas === '2 partes' ? 1 : 2)
    const juntas = await page.locator('.alca path').evaluateAll((alcas) => {
      const c = alcas.map((a) => a.getBoundingClientRect())
      return c.flatMap((a, i) => c.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length
    })
    expect(juntas, quantas).toBe(0)
  }
})

test('a articulação anda no corte, com o mouse e com o teclado, e em cima do chumbo avisa', async ({ page }) => {
  await dividir(page, '2 partes')
  const alca = page.getByRole('slider', { name: 'Mover a articulação 1' })
  const lugar = async () => Number(await alca.getAttribute('aria-valuenow'))
  const antes = await lugar()
  await alca.focus()
  await page.keyboard.press('ArrowRight')
  expect(await lugar()).toBe(antes + 1)
  await puxar(page, alca, -12 * (await escala(page)), 0)
  await expect(veredito(page)).toHaveText('Não coube')
  await expect(nado(page)).toContainText('em cima da articulação')
  await page.keyboard.press('Control+z')
  await expect(veredito(page)).toHaveText('Boia')
})

test('a articulada baixa em STL, com a montagem das articulações', async ({ page }) => {
  await page.getByRole('button', { name: 'Articulada' }).click()
  await page.getByRole('button', { name: 'Salvar e imprimir' }).click()
  await expect(page.getByText('Cole primeiro a cauda.')).toBeVisible()
  const [baixado] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar STL' }).click()])
  expect(baixado.suggestedFilename()).toBe('isca-135mm-metades.stl')
  await expect(page.getByText('STL baixado. Abra no programa da impressora.')).toBeVisible()
})

test('com movimento reduzido, o recolhimento mostra a isca sem animar', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce', locale: 'pt-BR' })).newPage()
  await page.goto('http://localhost:5189')
  await page.getByRole('button', { name: 'Articulada' }).click()
  await recolher(page, 'Normal')
  await expect(veredito(page)).toHaveText('Nado fechado')
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao')
  await page.close()
})
