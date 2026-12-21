import { expect, test as base, type Locator, type Page } from '@playwright/test'

export { expect }

/** Todo teste falha se a página soltar um erro. */
export const test = base.extend<{ erros: string[] }>({
  erros: [async ({ page }, usar) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()) })
    await usar(erros)
    expect(erros).toEqual([])
  }, { auto: true }],
})

export const veredito = (page: Page) => page.locator('#veredito h1')
export const comprimento = (page: Page) => page.getByRole('textbox', { name: 'Comprimento' })
export const peca = (page: Page, nome: RegExp) => page.locator('#corte').getByRole('button', { name: nome })
export const angulo = async (page: Page) => Number((await page.locator('#veredito').innerText()).match(/(\d+)°/)?.[1])

export async function puxar(page: Page, alvo: Locator, dx: number, dy: number) {
  await alvo.scrollIntoViewIfNeeded()
  const c = (await alvo.boundingBox())!
  const [x, y] = [c.x + c.width / 2, c.y + c.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 6 })
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}
/** Pixels por milímetro no corte. */
export const escala = (page: Page) => page.locator('#corte').evaluate((s) => (s as unknown as SVGSVGElement).getScreenCTM()!.a)
