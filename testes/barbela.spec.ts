import type { Page } from '@playwright/test'
import { escala, expect, puxar, test, veredito } from './pagina.ts'

test.beforeEach(async ({ page }) => { await page.goto('/') })
const por = (page: Page) => page.locator('.puxada').getByText('Barbela', { exact: true }).click()
const recolher = (page: Page, quanto: string) => page.getByRole('group', { name: 'Recolhimento' }).getByText(quanto, { exact: true }).click()
const texto = (page: Page) => page.locator('#veredito')
const fundura = async (page: Page) => Number((await texto(page).innerText()).match(/Desce até uns ([\d,]+) m/)?.[1].replace(',', '.'))
const alca = (page: Page) => page.getByRole('slider', { name: 'Puxar a ponta da barbela' })

test('com barbela, a isca que boia mergulha e balança; sem ela, volta a correr reta', async ({ page }) => {
  await recolher(page, 'Normal')
  await expect(veredito(page)).toHaveText('Vai reta')
  await por(page)
  await expect(veredito(page)).toHaveText('Mergulha')
  await expect(texto(page)).toContainText('com 20 m de linha de 0,3 mm')
  await expect(texto(page)).toContainText(/Balança cerca de [\d,]+ vezes por segundo/)
  await por(page)
  await expect(veredito(page)).toHaveText('Vai reta')
  await expect(alca(page)).toHaveCount(0)
})

test('puxar a ponta da barbela muda o tamanho e o ângulo, e com isso a fundura', async ({ page }) => {
  await por(page)
  await recolher(page, 'Normal')
  await expect.poll(() => fundura(page)).toBeGreaterThan(1)
  const antes = await fundura(page), mm = await escala(page)
  const medida = async (nome: string) => Number((await page.getByRole('region', { name: 'Barbela' }).getByRole('textbox', { name: nome }).inputValue()).replace(',', '.'))
  const [comprimento, angulo] = [await medida('Comprimento'), await medida('Ângulo')]
  await puxar(page, alca(page), -12 * mm, 0)
  expect(await medida('Comprimento')).toBeGreaterThan(comprimento + 4)
  expect(await medida('Ângulo')).toBeLessThan(angulo - 5)
  await expect.poll(() => fundura(page)).toBeGreaterThan(antes + 0.3)
  await page.keyboard.press('Control+z')
  expect(await medida('Ângulo')).toBe(angulo)
})

test('a barbela também responde ao teclado', async ({ page }) => {
  await por(page)
  const antes = await alca(page).getAttribute('aria-valuetext')
  await alca(page).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowLeft')
  expect(antes).toBe('19 mm, 45°')
  await expect(alca(page)).toHaveAttribute('aria-valuetext', '20 mm, 46°')
})

test('barbela em pé numa isca que boia: avisa que não mergulha', async ({ page }) => {
  await por(page)
  await recolher(page, 'Devagar')
  await page.getByRole('region', { name: 'Barbela' }).getByRole('textbox', { name: 'Ângulo' }).fill('85')
  await page.keyboard.press('Enter')
  await expect(veredito(page)).toHaveText('Não mergulha')
})

test('a barbela volta ao recarregar e sai no STL, com a montagem', async ({ page }) => {
  await por(page)
  await page.waitForTimeout(700)
  await page.reload()
  await expect(alca(page)).toBeVisible()
  await page.getByRole('button', { name: 'Salvar e imprimir' }).click()
  await expect(page.getByText('Imprima a barbela')).toBeVisible()
  const [baixado] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar STL' }).click()])
  expect(baixado.suggestedFilename()).toContain('.stl')
})

for (const [largura, altura] of [[1366, 768], [1280, 720], [1024, 768], [814, 794], [375, 667]] as const) {
  test(`em ${largura} × ${altura}, a escolha da barbela aparece sem rolar`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura })
    await expect(page.getByRole('checkbox', { name: 'Barbela', exact: true })).toBeInViewport({ ratio: 1 })
  })
}

for (const largura of [1181, 1341, 1366]) {
  test(`em ${largura} de largura, a palavra grande não passa por baixo dos botões`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 768 })
    const sobra = () => page.evaluate(() => {
      const r = document.createRange(); r.selectNodeContents(document.querySelector('#veredito h1')!)
      const [a, b] = [r.getBoundingClientRect(), document.querySelector('.puxada')!.getBoundingClientRect()]
      return a.right + 8 <= b.left || a.bottom <= b.top || a.top >= b.bottom
    })
    await por(page)
    await page.getByRole('region', { name: 'Barbela' }).getByRole('textbox', { name: 'Ângulo' }).fill('85')
    await recolher(page, 'Devagar')
    await expect(veredito(page)).toHaveText('Não mergulha')
    expect(await sobra()).toBe(true)
    await por(page)
    await page.getByRole('button', { name: 'Articulada' }).click()
    await expect(veredito(page)).toHaveText(/^Nado/)
    expect(await sobra()).toBe(true)
  })
}
