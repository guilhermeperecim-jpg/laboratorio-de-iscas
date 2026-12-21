import type { Page } from '@playwright/test'
import { EXEMPLOS } from '../src/exemplos.ts'
import { chumbo } from '../src/pecas.ts'
import { paraLink } from '../src/projeto/link.ts'
import { expect, puxar, test, veredito } from './pagina.ts'

const abrir = async (page: Page) => {
  await expect(veredito(page)).not.toBeEmpty()
  await page.getByRole('button', { name: 'Salvar e imprimir' }).click()
}
const previa = (page: Page) => page.getByRole('img', { name: /^Prévia/ })
const pronta = (page: Page) => expect(previa(page)).toHaveAttribute('data-estado', 'parada')
const foto = async (page: Page) => (await previa(page).screenshot()).toString('base64')
const ver = (page: Page, como: string) => page.getByRole('group', { name: 'Como ver' }).getByText(como).click()

test('ao abrir, mostra a isca montada; arrastar gira, e cada vista é diferente', async ({ page }) => {
  await page.goto('/')
  await abrir(page)
  await pronta(page)
  const vistas = [await foto(page)]
  await puxar(page, previa(page), 90, 0)
  await pronta(page)
  vistas.push(await foto(page))
  for (const como of ['Por dentro', 'Na mesa']) {
    await ver(page, como)
    await pronta(page)
    vistas.push(await foto(page))
  }
  expect(new Set(vistas).size).toBe(4)
})

test('a prévia gira com as setas do teclado', async ({ page }) => {
  await page.goto('/')
  await abrir(page)
  await pronta(page)
  const antes = await foto(page)
  await previa(page).focus()
  await page.keyboard.press('ArrowRight')
  await pronta(page)
  expect(await foto(page)).not.toBe(antes)
})

test('baixar usa o que já está na prévia, sem gerar de novo', async ({ page }) => {
  let geradores = 0
  page.on('worker', (w) => { if (w.url().includes('exportar')) geradores++ })
  await page.goto('/')
  await abrir(page)
  await pronta(page)
  const espera = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar STL' }).click()
  await espera
  expect(geradores).toBe(1)
})

test('isca que não dá para imprimir: a prévia diz o motivo ao abrir', async ({ page }) => {
  await page.goto('/' + paraLink({ isca: { ...EXEMPLOS.boia, pecas: [...EXEMPLOS.boia.pecas, chumbo(1, [30, 0, -4.5])] }, pintura: 'osso', acabamento: 'verniz' }))
  await abrir(page)
  await expect(page.locator('.previa')).toContainText('menos de 1,2 mm')
  await expect(page.getByRole('group', { name: 'Como ver' })).toHaveCount(0)
})

test('a prévia e o botão de baixar aparecem sem rolar', async ({ page }) => {
  await page.goto('/')
  await abrir(page)
  await pronta(page)
  await expect(previa(page)).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Baixar STL' })).toBeInViewport({ ratio: 1 })
})
