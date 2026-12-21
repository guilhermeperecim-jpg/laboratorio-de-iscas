import type { Locator, Page } from '@playwright/test'
import { angulo, comprimento, escala, expect, peca, puxar, test, veredito } from './pagina.ts'

test.beforeEach(async ({ page }) => { await page.goto('/') })

test('abre com a isca que boia, e cada exemplo mostra o seu resultado', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  await page.getByRole('button', { name: 'Suspensa', exact: true }).click()
  await expect(veredito(page)).toHaveText('Suspensa')
  await page.getByRole('button', { name: 'Que afunda' }).click()
  await expect(veredito(page)).toHaveText('Afunda')
  await expect(page.getByText('sem contar a força da água na queda')).toBeVisible()
})

test('a animação assenta e o desenho para', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao', { timeout: 25_000 })
})

test('levar o chumbo para a cauda levanta o nariz, e um Ctrl+Z desfaz o arraste inteiro', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  const antes = await angulo(page)
  await puxar(page, peca(page, /^Chumbo/), 14 * (await escala(page)), 0)
  await expect.poll(() => angulo(page)).toBeGreaterThan(antes + 8)
  await page.keyboard.press('Control+z')
  await expect.poll(() => angulo(page)).toBe(antes)
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(() => angulo(page)).toBeGreaterThan(antes + 8)
})

test('chumbo fora do corpo diz o motivo, e puxar de volta resolve', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  const s = await escala(page)
  await puxar(page, peca(page, /^Chumbo/), 45 * s, 0)
  await expect(veredito(page)).toHaveText('Não coube')
  await expect(page.locator('#veredito')).toContainText('saindo do corpo')
  await puxar(page, peca(page, /^Chumbo/), -45 * s, 0)
  await expect(veredito(page)).toHaveText('Boia')
})

test('puxar a cauda no corte estica a isca', async ({ page }) => {
  await expect(comprimento(page)).toHaveValue('110')
  await puxar(page, page.getByRole('slider', { name: 'Puxar a cauda' }), -20 * (await escala(page)), 0)
  await expect.poll(async () => Number(await comprimento(page).inputValue())).toBeLessThan(93)
  expect(Number(await comprimento(page).inputValue())).toBeGreaterThan(87)
})

test('puxar o nariz deixa a cauda no lugar', async ({ page }) => {
  const cauda = page.getByRole('slider', { name: 'Puxar a cauda' })
  const nariz = page.getByRole('slider', { name: 'Puxar o nariz' })
  await nariz.scrollIntoViewIfNeeded()
  const x = async (l: Locator) => { const c = (await l.boundingBox())!; return c.x + c.width / 2 }
  const c = (await nariz.boundingBox())!
  const antes = await x(cauda)
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
  await page.mouse.down()
  await page.mouse.move(c.x + c.width / 2 + 25, c.y + c.height / 2, { steps: 5 })
  expect(Math.abs((await x(cauda)) - antes)).toBeLessThan(1)
  expect(Math.abs((await x(nariz)) - (c.x + c.width / 2 + 25))).toBeLessThan(2)
  await page.mouse.up()
})

test('número digitado vale; número inválido volta ao anterior com aviso', async ({ page }) => {
  await comprimento(page).fill('95,5')
  await comprimento(page).press('Enter')
  await expect(comprimento(page)).toHaveValue('95,5')
  await comprimento(page).fill('abc')
  await comprimento(page).press('Enter')
  await expect(comprimento(page)).toHaveValue('95,5')
  await expect(page.getByText('Use um número de 40 a 200')).toBeVisible()
  await comprimento(page).fill('9999')
  await comprimento(page).blur()
  await expect(comprimento(page)).toHaveValue('95,5')
})

test('dá para montar só com o teclado', async ({ page }) => {
  await page.getByRole('button', { name: 'Adicionar chumbo' }).focus()
  await page.keyboard.press('Enter')
  const novo = peca(page, /^Chumbo de 1 g/)
  await expect(novo).toBeVisible()
  await novo.focus()
  const mm = async () => Number((await novo.getAttribute('aria-label'))!.match(/a (\d+) mm/)![1])
  const antes = await mm()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  expect(await mm()).toBe(antes + 6)
  await page.keyboard.press('Delete')
  await expect(novo).toHaveCount(0)
  await page.getByRole('slider', { name: 'Puxar a cauda' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(comprimento(page)).toHaveValue('111')
})

test('peso da balança entra na conta e volta a ser estimado', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  await page.getByLabel('Pesei o corpo na balança').check()
  const campo = page.getByRole('textbox', { name: 'Peso do corpo' })
  await campo.fill('30')
  await campo.press('Enter')
  await expect(veredito(page)).toHaveText('Afunda')
  await page.getByLabel('Pesei o corpo na balança').uncheck()
  await expect(veredito(page)).toHaveText('Boia')
})

test('“Deixar suspensa” acerta o chumbo num passo só, mesmo com a isca sendo puxada', async ({ page }) => {
  const botao = page.getByRole('button', { name: 'Deixar suspensa' })
  await page.getByRole('radio', { name: 'Normal' }).check({ force: true })
  await botao.click()
  await expect(veredito(page)).toHaveText('Suspensa')
  await expect(botao).toBeDisabled()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(veredito(page)).toHaveText('Boia')
})

test('a isca suspensa quase em pé não fica atrás dos controles da cena', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('textbox', { name: 'Peso da peça' }).fill('4,44')
  await page.keyboard.press('Enter')
  await expect(veredito(page)).toHaveText('Suspensa')
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao')
  const [controles, rotulo] = await Promise.all(['.puxada', '.rotulo-angulo'].map(async (s) => (await page.locator(s).boundingBox())!))
  expect(rotulo.y).toBeGreaterThan(controles.y + controles.height)
})

test('sem chumbo para acertar, “Deixar suspensa” diz o que fazer, e o aviso some quando a isca muda', async ({ page }) => {
  await page.getByRole('button', { name: 'Tirar da isca' }).click()
  await page.getByRole('button', { name: 'Deixar suspensa' }).click()
  const aviso = page.getByText('Ponha outro chumbo')
  await expect(aviso).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar chumbo' }).click()
  await expect(aviso).toHaveCount(0)
})

test('água salgada segura mais', async ({ page }) => {
  await page.getByRole('button', { name: 'Suspensa', exact: true }).click()
  await expect(veredito(page)).toHaveText('Suspensa')
  await page.getByRole('radio', { name: 'Salgada' }).check({ force: true })
  await expect(veredito(page)).toHaveText('Boia')
})

test('em inglês não sobra texto em português', async ({ page }) => {
  await page.getByRole('button', { name: 'English' }).click()
  await expect(veredito(page)).toHaveText('Floats')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const tudo = await page.locator('body').evaluate((b) =>
    (b as HTMLElement).innerText + [...b.querySelectorAll('[aria-label],[title]')].map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('title')}`).join(' '))
  expect(tudo).not.toMatch(/[ãõçáéíóú]|chumbo|garateia|peso|nariz|cauda|água/i)
  await page.reload()
  await expect(veredito(page)).toHaveText('Floats')
})

test('não rola para o lado, e a cena continua à vista ao rolar', async ({ page }, info) => {
  await expect(veredito(page)).toHaveText('Boia')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (info.project.name !== 'celular') return
  await page.getByLabel('Pesei o corpo na balança').scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200)
  await expect(veredito(page)).toBeInViewport({ ratio: 1 })
})

test('com movimento reduzido, a isca vai direto ao lugar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(veredito(page)).toHaveText('Boia')
  await expect(page.locator('#cena')).toHaveAttribute('data-movimento', 'nao', { timeout: 3000 })
})

test('sem 3D, o corte e o resultado continuam', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      return tipo.startsWith('webgl') ? null : (original as (...a: unknown[]) => unknown).call(this, tipo, ...resto)
    } as typeof original
    // O Three.js escreve um erro esperado quando não há WebGL.
    const erro = console.error
    console.error = (...a: unknown[]) => { if (!String(a[0]).includes('WebGL')) erro(...a) }
  })
  await page.reload()
  await expect(page.getByText('Este navegador não mostra 3D')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ver por dentro' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'Tucunaré' })).toHaveCount(0)
  await expect(veredito(page)).toHaveText('Boia')
  await expect(peca(page, /^Chumbo/)).toBeVisible()
})

const meio = async (alvo: Locator) => {
  await alvo.scrollIntoViewIfNeeded()
  const c = (await alvo.boundingBox())!
  return [c.x + c.width / 2, c.y + c.height / 2] as const
}
const alca = (page: Page, nome: string) => page.getByRole('slider', { name: nome })

test('Delete e Ctrl+Z no meio de um arraste não atrapalham', async ({ page }) => {
  await page.getByRole('button', { name: 'Adicionar chumbo' }).click()
  const novo = peca(page, /^Chumbo de 1 g/)
  const [x, y] = await meio(novo)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 10, y, { steps: 4 })
  for (const tecla of ['Delete', 'Control+z', 'Tab', 'Delete']) await page.keyboard.press(tecla)
  await page.mouse.move(x + 30, y, { steps: 10 })
  await page.mouse.up()
  await expect(novo).toBeVisible()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect(novo).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
})

for (const [nome, dy] of [['Puxar o dorso', 40], ['Puxar o dorso', -90], ['Puxar a barriga', -40]] as const) {
  test(`${nome} ${dy} px e voltar deixa tudo como estava`, async ({ page }) => {
    await page.getByText('Ajuste fino da forma').click()
    const campos = ['Altura', 'Barriga', 'Ponto mais alto'].map((n) => page.getByRole('textbox', { name: n }))
    const antes = await Promise.all(campos.map((c) => c.inputValue()))
    const [x, y] = await meio(alca(page, nome))
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + dy, { steps: 12 })
    await page.mouse.move(x, y, { steps: 12 })
    await page.mouse.up()
    await expect.poll(() => Promise.all(campos.map((c) => c.inputValue()))).toEqual(antes)
  })
}

test('peso digitado vale mesmo clicando direto em outra peça', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Peso da peça' }).fill('5')
  const [x, y] = await meio(peca(page, /^Garateia/).first())
  await page.mouse.click(x, y)
  await expect(peca(page, /^Chumbo de 5 g/)).toBeVisible()
})

test('puxar logo depois de usar um controle deslizante continua sendo um passo só', async ({ page }) => {
  await page.locator('main input[type=range]').first().focus()
  await puxar(page, peca(page, /^Chumbo/), 30, 0)
  await page.keyboard.press('Control+z')
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
})

test('Ctrl+Z desfaz mesmo com o cursor no campo e com o controle em foco', async ({ page }) => {
  await comprimento(page).focus()
  await page.keyboard.type('150')
  await comprimento(page).press('Enter')
  await comprimento(page).press('Control+z')
  await expect(comprimento(page)).toHaveValue('110')
  await page.locator('main input[type=range]').first().press('ArrowRight')
  await expect(comprimento(page)).toHaveValue('111')
  await page.keyboard.press('Control+z')
  await expect(comprimento(page)).toHaveValue('110')
})

test('pelo teclado, a argola vai ao dorso, e segurar a seta é um passo só', async ({ page }) => {
  const desfazer = page.getByRole('button', { name: 'Desfazer' })
  await page.getByRole('button', { name: 'Adicionar argola' }).click()
  const argola = peca(page, /^Argola/).last()
  await argola.focus()
  const y = async () => Number((await argola.getAttribute('transform'))!.match(/ (-?[\d.]+)\)/)![1])
  for (let i = 0; i < 6; i++) await page.keyboard.down('ArrowLeft')
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.press('ArrowUp')
  expect(await y()).toBeLessThan(-1)
  await page.keyboard.press('ArrowDown')
  expect(await y()).toBeGreaterThan(1)
  for (let i = 0; i < 4; i++) await desfazer.click()
  await expect(desfazer).toBeDisabled()
})

test('chumbo com problema é marcado sem depender da cor', async ({ page }) => {
  await puxar(page, peca(page, /^Chumbo/), 45 * (await escala(page)), 0)
  await expect(page.locator('#veredito')).toContainText('marcada com “!”')
  await expect(peca(page, /^Chumbo.*fora do lugar/)).toContainText('!')
})

test('no celular, dá para acertar tudo com o dedo e o foco nunca fica escondido', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular')
  await expect(veredito(page)).toHaveText('Boia')
  const pequenos = await page.locator('button, select, summary, #corte .toque, input[type=range], .campo input, .opcoes label, .aparencia label, .marcar').evaluateAll((es) =>
    es.filter((e) => !e.closest('dialog')).map((e) => ({ e: e.outerHTML.slice(0, 80), h: e.getBoundingClientRect().height })).filter(({ h }) => h < 43.5))
  expect(pequenos).toEqual([])

  const escondidos = () => page.evaluate(() => {
    const e = document.activeElement!
    const palco = document.getElementById('palco')!
    return !palco.contains(e) && getComputedStyle(palco).position === 'sticky' && e.getBoundingClientRect().top < palco.getBoundingClientRect().bottom - 1 ? e.outerHTML.slice(0, 80) : null
  })
  await page.locator('main > details summary').focus()
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await escondidos()).toBeNull()
  }
  await page.setViewportSize({ width: 667, height: 375 })
  await expect(page.locator('#palco')).toHaveCSS('position', 'relative')
})

test('se a placa de vídeo falha no meio do uso, aparece o aviso, e some quando ela volta', async ({ page }) => {
  await expect(veredito(page)).toHaveText('Boia')
  const aviso = page.getByText('Este navegador não mostra 3D')
  await expect(aviso).toHaveCount(0)
  await page.locator('#cena canvas').evaluate((c) => {
    const gl = (c as HTMLCanvasElement).getContext('webgl2')!
    ;(window as any).perda = gl.getExtension('WEBGL_lose_context')
    ;(window as any).perda.loseContext()
  })
  await expect(aviso).toBeVisible()
  await expect(peca(page, /^Chumbo/)).toBeVisible()
  await page.evaluate(() => (window as any).perda.restoreContext())
  await expect(aviso).toHaveCount(0)
})

test('com 30 peças, os botões de adicionar desligam e dizem por quê', async ({ page }) => {
  const mais = page.getByRole('button', { name: 'Adicionar garateia' })
  await expect(page.getByText('Cabem até 30 peças')).toHaveCount(0)
  for (let i = 0; i < 26; i++) await mais.click()
  await expect(mais).toBeDisabled()
  await expect(page.getByText('Cabem até 30 peças')).toBeVisible()
})

test('“Ver por dentro” ligado continua legível com o mouse em cima', async ({ page }) => {
  await page.goto('/')
  const botao = page.getByRole('button', { name: 'Ver por dentro' })
  const cores = () => botao.evaluate((b) => { const s = getComputedStyle(b); return `${s.color} em ${s.backgroundColor}` })
  await botao.click()
  await expect(botao).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.move(0, 0)
  const longe = await cores()
  await botao.hover()
  expect(await cores()).toBe(longe)
})
