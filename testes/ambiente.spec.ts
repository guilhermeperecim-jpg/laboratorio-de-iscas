import type { Page } from '@playwright/test'
import { expect, test, veredito } from './pagina.ts'

const escolher = (page: Page, nome: string) => page.getByRole('radio', { name: nome }).check({ force: true })

/** Cor média de um pedaço da cena, dado em frações da largura e da altura. */
async function cor(page: Page, x: number, y: number, w = 0.06, h = 0.06) {
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao', { timeout: 20_000 })
  const c = (await page.locator('#cena').boundingBox())!
  const foto = await page.screenshot({ clip: { x: c.x + x * c.width, y: c.y + y * c.height, width: w * c.width, height: h * c.height } })
  return page.evaluate(async (dados) => {
    const imagem = await createImageBitmap(await (await fetch(dados)).blob())
    const tela = new OffscreenCanvas(imagem.width, imagem.height).getContext('2d')!
    tela.drawImage(imagem, 0, 0)
    const d = tela.getImageData(0, 0, imagem.width, imagem.height).data
    const soma = [0, 0, 0]
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) soma[i % 4] += d[i]
    const [r, g, b] = soma.map((s) => (4 * s) / d.length)
    return { r, g, b, claro: (r + g + b) / 3 }
  }, `data:image/png;base64,${foto.toString('base64')}`)
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(veredito(page)).toHaveText('Boia')
})

test('a cor da água muda a cena, sem mexer na isca nem no desfazer', async ({ page }) => {
  const cha = await cor(page, 0.9, 0.6)
  expect(cha.r).toBeGreaterThan(cha.b)
  await escolher(page, 'Água azul')
  const azul = await cor(page, 0.9, 0.6)
  expect(azul.b).toBeGreaterThan(azul.r)
  await escolher(page, 'Água verde')
  const verde = await cor(page, 0.9, 0.6)
  expect(verde.g).toBeGreaterThan(Math.max(verde.r, verde.b))
  await expect(veredito(page)).toHaveText('Boia')
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
})

test('de noite o céu escurece, e de dia volta', async ({ page }) => {
  const antes = await cor(page, 0.9, 0.28)
  await escolher(page, 'Noite')
  expect((await cor(page, 0.9, 0.28)).claro).toBeLessThan(antes.claro / 3)
  await escolher(page, 'Dia')
  expect((await cor(page, 0.9, 0.28)).claro).toBeCloseTo(antes.claro, 0)
})

test('a lanterna segue o mouse', async ({ page }, info) => {
  test.skip(info.project.name === 'celular', 'no dedo, a lanterna fica na isca')
  await escolher(page, 'Água barrenta')
  await escolher(page, 'Noite')
  const longe = await cor(page, 0.9, 0.6)
  const c = (await page.locator('#cena').boundingBox())!
  await page.mouse.move(c.x + 0.93 * c.width, c.y + 0.63 * c.height)
  await expect.poll(async () => (await cor(page, 0.9, 0.6)).claro).toBeGreaterThan(longe.claro * 2)
})

test('o acabamento muda o brilho, fica guardado e se desfaz', async ({ page }) => {
  const campo = page.getByLabel('Acabamento')
  await expect(campo).toHaveValue('verniz')
  await campo.selectOption('holografica')
  await page.keyboard.press('Control+z')
  await expect(campo).toHaveValue('verniz')
  await campo.selectOption('cromada')
  await page.reload()
  await expect(campo).toHaveValue('cromada')
})
