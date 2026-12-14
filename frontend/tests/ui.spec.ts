import { test, expect, type Page } from '@playwright/test'
const password = process.env.DEMO_PASSWORD!
test.beforeEach(async ({ request }) => {
  expect((await (await request.get('/api/v1/ready')).json()).isolated, 'Requires bike_e2e').toBe(true)
})
export async function login(page: Page, user: string) {
  await page.goto('/giris')
  await page.getByLabel('E-posta').fill(user + '@bisikletim.test')
  await page.getByLabel('Parola').fill(password)
  await page.getByRole('button', { name: 'Giriş Yap' }).click()
  await expect(page.locator('.metrics')).toBeVisible()
}
test('responsive public UI', async ({ page }) => {
  page.on('pageerror', (e) => console.log('page error', e.message))
  page.on('requestfailed', (r) => console.log('request failed', r.url(), r.failure()?.errorText))
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 980 })
    await page.goto('/')
    await expect(page.locator('.stats')).toBeVisible()
    await page
      .waitForFunction(
        () =>
          document.querySelectorAll('.leaflet-tile-loaded').length > 0 &&
          [...document.querySelectorAll<HTMLImageElement>('.leaflet-tile')].every((t) => t.complete),
        undefined,
        { timeout: 6000 },
      )
      .catch(() => console.warn('Basemap tiles unavailable'))
    await expect(page.locator('.map .leaflet-overlay-pane path').first()).toBeAttached()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    if (process.env.SHOTS)
      await page.screenshot({
        path: '../docs/screenshots/home-' + width + '.jpg',
        fullPage: true,
        quality: 85,
      })
  }
})

async function capture(page: Page, name: string) {
  if (!process.env.SHOTS) return
  if (await page.locator('[data-sonner-toast]').count())
    await page.locator('[data-sonner-toast]').first().waitFor({ state: 'hidden' })
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 960 })
    await page.waitForTimeout(width === 1440 ? 1100 : 450)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(
      width,
    )
    if (width === 1440 || width === 390)
      await page.screenshot({
        path: '../docs/screenshots/' + name + '-' + width + '.jpg',
        quality: 82,
        fullPage: !(await page.getByRole('dialog').isVisible()),
      })
  }
  await page.setViewportSize({ width: 1440, height: 960 })
}
test('public submission to final maintenance and filtered analytics', async ({ page }) => {
  test.setTimeout(180000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 160))
  })
  const description = 'Yol üzerinde derin bir çatlak var. Test kaydı ' + Date.now()
  const photo = 'public/kordon.jpg'
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true }).click({ timeout: 7000 })
  const act = async (name: string) => {
    await button(name)
    await page.getByRole('dialog').getByRole('button', { name: 'Onayla' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  const logout = async () => {
    await page.locator('aside').getByText('Çıkış Yap').click()
    await expect(page).toHaveURL(/giris/)
  }
  await page.goto('/')
  await page.getByRole('link', { name: 'Arıza Bildir' }).first().click()
  await page.getByLabel('Arıza Kategorisi').selectOption({ label: 'Bisiklet yolu hasarı' })
  await page.getByPlaceholder('İlçe ara veya seç').fill('Bornova')
  await page.locator('.map').click({ position: { x: 424, y: 73 } })
  await page.locator('textarea').fill(description)
  await page.locator('input[type=file]').setInputFiles(photo)
  await expect(page.getByAltText('Önizleme')).toBeVisible()
  await capture(page, 'report')
  await button('Bildirimi Gönder')
  await expect(page.getByText('Bildiriminiz başarıyla alındı.')).toBeVisible()
  await login(page, 'supervisor')
  await capture(page, 'supervisor')
  await page.goto('/panel/reports')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await capture(page, 'reports')
  await page.getByLabel('Ara', { exact: true }).fill(description)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.locator('tbody tr').click()
  await expect(page.getByText(description, { exact: true })).toBeVisible()
  const rid = page.url().split('/').pop()
  await page.getByLabel('Hasar düzeyi').selectOption('blocked')
  await act('İncelemeyi Başlat')
  await page.getByLabel('Son öncelik').selectOption('MEDIUM')
  await capture(page, 'details')
  await act('Bildirimi Onayla')
  await page.getByLabel('Saha personeli').selectOption({ label: 'Ada Örnek' })
  await act('Görevi Ata')
  await expect(page.getByText('Personele Atandı').first()).toBeVisible()
  await page.goto('/panel/tasks')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await capture(page, 'tasks')
  const taskLink = await page
    .getByRole('link', { name: 'Detay #' + rid, exact: true })
    .getAttribute('href')
  await logout()
  await login(page, 'worker2')
  await page.goto(taskLink!)
  await expect(page.getByText(/Görev size atanmadı/)).toBeVisible()
  await logout()
  await login(page, 'worker')
  await expect(page.locator('.taskgrid article').first()).toBeVisible()
  await capture(page, 'worker')
  await page
    .locator('.taskgrid article')
    .filter({ hasText: '#' + rid })
    .getByRole('link', { name: 'Görevi Aç' })
    .click()
  await act('Göreve Başla')
  await page.getByLabel('Bakım açıklaması').fill('Çatlak onarıldı, zemin düzeltildi.')
  await page.locator('input[type=file]').setInputFiles(photo)
  await capture(page, 'submission')
  await act('Kontrole Gönder')
  await expect(page.getByText('Kontrol Bekliyor').first()).toBeVisible()
  await logout()
  await login(page, 'supervisor')
  const count = async () =>
    Number(
      await page
        .locator('.metrics')
        .getByText('Tamamlanan Bakım')
        .locator('..')
        .locator('strong')
        .innerText(),
    )
  const before = (await (await page.request.get('/api/v1/analytics/overview')).json()).status.find(
    (s: { name: string }) => s.name === 'RESOLVED',
  ).value
  await page.goto(taskLink!)
  await act('Bakımı Onayla')
  await expect(page.getByText('Çözüldü').first()).toBeVisible()
  await expect(page.getByText(/Bakım kaydı #/)).toBeVisible()
  await logout()
  await login(page, 'admin')
  expect(await count()).toEqual(before + 1)
  await expect(page.locator('.recharts-area-area').first()).toBeVisible()
  await expect(page.locator('.recharts-pie-sector path').first()).toBeVisible()
  await capture(page, 'admin')
  await page.goto('/panel/analytics')
  await expect(page.locator('.chart').first()).toBeVisible()
  await expect(page.locator('.recharts-bar-rectangle path').first()).toBeVisible()
  await capture(page, 'analytics')
  await page.getByLabel('Tüm ilçeler').selectOption('Bornova')
  await page.getByLabel('Tüm durumlar').selectOption('RESOLVED')
  await expect.poll(count).toBeGreaterThan(0)
  const summary = await (
    await page.request.get('/api/v1/analytics/overview?status=RESOLVED&district=Bornova')
  ).json()
  await expect.poll(count).toBe(summary.total)
  expect(errors).toEqual([])
})
test('navigation, validation and states', async ({ page }) => {
  await page.goto('/panel')
  await expect(page).toHaveURL(/giris/)
  await capture(page, 'login')
  await page.getByLabel('E-posta').fill('unavailable@bisikletim.test')
  await page.getByLabel('Parola').fill('invalid')
  await page.getByRole('button', { name: 'Şifreyi göster' }).click()
  await expect(page.getByLabel('Parola')).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Şifreyi gizle' }).click()
  await expect(page.getByLabel('Parola')).toHaveAttribute('type', 'password')
  await expect(page.getByLabel('Parola')).toHaveValue('invalid')
  await page.getByRole('button', { name: 'Giriş Yap' }).click()
  await expect(page.getByRole('alert')).toContainText('hatalı')
  await page.goto('/bildir')
  await page.getByRole('button', { name: 'Bildirimi Gönder' }).click()
  await expect(page.getByText('Kategori seçin.', { exact: true })).toBeVisible()
  await page.goto('/harita')
  await expect(page.locator('.pin.parking').first()).toBeAttached()
  await capture(page, 'map')
  await page.getByRole('button', { name: 'Bisiklet Park Alanları' }).click()
  await expect(page.locator('.pin.parking')).toHaveCount(0)
  await login(page, 'worker')
  await page.goto('/panel/users')
  await expect(page).toHaveURL(/panel$/)
  await page.route('**/api/v1/tasks?*', async (route) => {
    await new Promise((r) => setTimeout(r, 800))
    await route.continue()
  })
  await page.goto('/panel/tasks?q=unmatched777777')
  await expect(page.locator('.skeleton').first()).toBeVisible()
  await expect(page.getByText('Kayıt bulunamadı.')).toBeVisible()
})

test('personnel administration and mobile navigation', async ({ page }) => {
  await login(page, 'admin')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Menü' }).click()
  await page.getByText('Personel Yönetimi').click()
  await expect(page.locator('article').first()).toBeVisible()
  await capture(page, 'personnel')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Personel Ekle' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Ad soyad').fill('Test Personeli')
  const email = 'test' + Date.now() + '@bisikletim.test'
  await form.getByLabel('E-posta').fill(email)
  await form.getByLabel('Parola').fill(crypto.randomUUID())
  await form.getByRole('combobox', { name: 'Rol' }).selectOption('supervisor')
  await form.getByRole('button', { name: 'Kaydet' }).click()
  const card = page.locator('article').filter({ hasText: email })
  await expect(card).toContainText('Bakım Sorumlusu')
  await card.getByRole('button', { name: 'Test Personeli düzenle' }).click()
  await form.getByLabel('Etkin').uncheck()
  await form.getByRole('button', { name: 'Kaydet' }).click()
  await expect(card).toContainText('Pasif')
  const remove = card.getByRole('button', { name: 'Test Personeli sil' })
  await expect(
    page
      .locator('article')
      .filter({ hasText: 'admin@bisikletim.test' })
      .getByRole('button', { name: / sil$/ }),
  ).toBeDisabled()
  await remove.click()
  await expect(form).toContainText(email)
  await capture(page, 'personnel-delete')
  await page.setViewportSize({ width: 390, height: 844 })
  await form.getByRole('button', { name: 'Vazgeç' }).click()
  await expect(card).toBeVisible()
  await remove.click()
  await form.getByRole('button', { name: 'Personeli Sil', exact: true }).click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Personel Ekle' })).toBeVisible()
  await expect(card).toHaveCount(0)
})

test('supervisor creates a field report and assigns a worker directly', async ({ page }) => {
  await login(page, 'supervisor')
  await page.getByRole('link', { name: 'Arıza Kaydı Oluştur' }).click()
  await expect(page.getByRole('heading', { name: 'Yeni Arıza Kaydı' })).toBeVisible()
  await page.getByLabel('Arıza Kategorisi').selectOption({ label: 'Zemin bozulması' })
  await page.getByPlaceholder('İlçe ara veya seç').fill('Bornova')
  const description = 'Saha kontrolünde park girişinde çukur tespit edildi.'
  await page.getByPlaceholder('Sorunu ve yakınındaki belirgin bir yeri anlatın.').fill(description)
  await page.getByLabel('Enlem').fill('38.45')
  await page.getByLabel('Boylam').fill('27.2')
  await page.getByRole('button', { name: 'Arızayı Kaydet' }).click()
  await expect(page.getByText('Hasar düzeyini seçin.')).toBeVisible()
  await page.getByLabel('Hasar düzeyi').selectOption('blocked')
  await page.getByLabel('Son öncelik').selectOption('HIGH')
  await page.getByLabel('Saha personeli').selectOption({ label: 'Ada Örnek' })
  const instructions = 'Park girişindeki zemini düzeltin.'
  await page.getByLabel('Talimat').fill(instructions)
  await capture(page, 'supervisor-report')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Kaydet ve Ata' }).click()
  await expect(page).toHaveURL(/panel\/reports\/\d+$/)
  await expect(page.getByText('Personele Atandı').first()).toBeVisible()
  await expect(page.getByText(/Bakım sorumlusu Ece Örnek kaydı oluşturdu/)).toBeVisible()
  const rid = page.url().split('/').pop()
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.locator('aside').getByText('Çıkış Yap').click()
  await expect(page).toHaveURL(/giris/)
  await login(page, 'worker')
  await expect(page.getByRole('link', { name: 'Arıza Kaydı Oluştur' })).toHaveCount(0)
  await page
    .locator('.taskgrid article')
    .filter({ hasText: '#' + rid })
    .getByRole('link', { name: 'Görevi Aç' })
    .click()
  await expect(page.getByText(description, { exact: true })).toBeVisible()
  await expect(page.getByText(instructions, { exact: true }).first()).toBeVisible()
  await page.goto('/panel/reports/new')
  await expect(page).toHaveURL(/\/panel$/)
})

test('supervisor schedules assignment later from the reports page', async ({ page }) => {
  await login(page, 'supervisor')
  await page.goto('/panel/reports')
  await page.getByRole('link', { name: 'Arıza Kaydı Oluştur' }).click()
  await page.getByLabel('Arıza Kategorisi').selectOption({ label: 'Tamir istasyonu arızası' })
  await page.getByPlaceholder('İlçe ara veya seç').fill('Konak')
  await page
    .getByPlaceholder('Sorunu ve yakınındaki belirgin bir yeri anlatın.')
    .fill('İstasyondaki pompa çalışmıyor.')
  await page.locator('.map').click({ position: { x: 181, y: 153 } })
  await page.getByLabel('Hasar düzeyi').selectOption('blocked')
  await page.getByRole('button', { name: 'Arızayı Kaydet' }).click()
  await expect(page).toHaveURL(/panel\/reports\/\d+$/)
  await expect(page.getByText('Onaylandı').first()).toBeVisible()
  await page.getByLabel('Saha personeli').selectOption({ label: 'Ada Örnek' })
  await page.getByRole('button', { name: 'Görevi Ata' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Onayla' }).click()
  await expect(page.getByText('Personele Atandı').first()).toBeVisible()
})
