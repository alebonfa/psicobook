import { expect, test, type Page } from '@playwright/test'

// Quinta-feira, 10/12/2026, 10h
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-10T10:00:00-03:00') })
})

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1000) <= 760
const nav = (page: Page, name: string) => page.locator(isMobile(page) ? 'nav.bottom' : 'nav.tabs').getByRole('link', { name })
const sheet = (page: Page) => page.getByRole('dialog')

async function noOverflow(page: Page, where: string) {
  const bad = await page.evaluate(() => {
    const W = document.documentElement.clientWidth
    const out: string[] = []
    document.querySelectorAll<HTMLElement>('button,input,select,textarea,.chip,.kpi,.pcard,.fcard,.sitem,h2,h3').forEach((e) => {
      if (!e.getClientRects().length || e.closest('.wk-body,.wk-head')) return
      const r = e.getBoundingClientRect()
      if (r.right > W + 0.5 || r.left < -0.5) out.push(`${e.tagName}.${e.className}`)
    })
    if (document.documentElement.scrollWidth > W + 1) out.push('rolagem horizontal')
    return out
  })
  expect(bad, `elementos fora da tela em ${where}`).toEqual([])
}

test('fluxo completo: paciente, horário fixo, falta, reposição e recebimento', async ({ page }) => {
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Cadastrar primeiro paciente' }).click()

  const d = sheet(page)
  await d.getByLabel('Nome').fill('Ana Souza')
  await d.getByLabel('Valor por sessão (R$)').fill('250')
  await d.getByRole('button', { name: '+ Horário' }).click()
  await d.getByLabel('Dia da semana').selectOption({ label: 'Quinta' })
  await d.getByLabel('Horário', { exact: true }).fill('14:00')
  await noOverflow(page, 'cadastro de paciente')
  await d.getByRole('button', { name: 'Salvar' }).click()

  // o horário fixo aparece sozinho na agenda de hoje
  const ana = page.locator('.ev, .sitem').filter({ hasText: 'Ana Souza' })
  await expect(ana).toHaveCount(1)
  await expect(ana).toHaveClass(/virt/)
  await ana.click()
  await expect(sheet(page).getByRole('heading')).toHaveText('Sessão (horário fixo)')
  await sheet(page).getByText('Realizada', { exact: true }).click()
  await noOverflow(page, 'sessão')
  await sheet(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(ana).toHaveClass(/st-realizada/)

  // semana que vem: falta a repor e reposição
  await page.getByRole('button', { name: 'Próxima semana' }).click()
  if (isMobile(page)) await page.locator('.days button').nth(3).click()
  await page.locator('.ev, .sitem').filter({ hasText: 'Ana Souza' }).click()
  await sheet(page).getByText('Falta', { exact: true }).click()
  await sheet(page).getByText('Repor', { exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Salvar' }).click()
  await page.getByRole('button', { name: /1 reposição pendente/ }).click()
  await sheet(page).getByRole('button', { name: 'Agendar' }).click()
  await expect(sheet(page).getByText(/Reposição da falta de 17\/12/)).toBeVisible()
  await sheet(page).getByLabel('Data').fill('2026-12-18')
  await sheet(page).getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('button', { name: /reposição pendente/ })).toHaveCount(0)

  // financeiro: só a sessão realizada está em aberto
  await nav(page, 'Financeiro').click()
  await expect(page.locator('.kpi').first()).toContainText('R$ 250,00')
  await noOverflow(page, 'pendências')
  await page.getByRole('button', { name: 'Receber R$ 250,00' }).click()
  await expect(page.getByText('Nada em aberto')).toBeVisible()
  await page.getByText('Mês a mês', { exact: true }).click()
  await expect(page.locator('.fcard').first()).toContainText('Pago')
  await noOverflow(page, 'mês a mês')

  // os dados continuam lá depois de recarregar
  await page.reload()
  await nav(page, 'Pacientes').click()
  await expect(page.locator('.pcard')).toContainText('Qui 14:00')
  await noOverflow(page, 'pacientes')
})

test('quinzenal pula uma semana', async ({ page }) => {
  await page.goto('/pacientes')
  await page.getByRole('button', { name: '+ Paciente' }).click()
  const d = sheet(page)
  await d.getByLabel('Nome').fill('Bruno Lima')
  await d.getByText('Pacote mensal', { exact: true }).click()
  await d.getByLabel('Valor do pacote (R$/mês)').fill('900')
  await d.getByRole('button', { name: '+ Horário' }).click()
  await d.getByLabel('Dia da semana').selectOption({ label: 'Sexta' })
  await d.getByLabel('Frequência').selectOption({ label: 'Quinzenal' })
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.locator('.pcard')).toContainText('quinzenal')

  await nav(page, 'Agenda').click()
  await expect(page.locator('h2.wl')).toBeVisible()
  const seen: number[] = []
  for (let w = 0; w < 4; w++) {
    if (isMobile(page)) await page.locator('.days button').nth(4).click()
    seen.push(await page.locator('.ev, .sitem').filter({ hasText: 'Bruno Lima' }).count())
    await page.getByRole('button', { name: 'Próxima semana' }).click()
  }
  expect(seen).toEqual([1, 0, 1, 0])
})
