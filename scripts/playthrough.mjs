import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = new URL('../release/boom-island.html', import.meta.url)
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const capture = process.env.SCREENSHOTS
try {
  for (const [width, height, touch] of [
    [1366, 768, false],
    [844, 390, true],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, offline: true })
    const errors = []
    page.setDefaultTimeout(30000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Network dependency ' + r.url())
    })
    const shot = async (name) => {
      if (!capture) return
      await mkdir(capture, { recursive: true })
      await page.screenshot({
        path: capture + '/' + width + '-' + name + '.png',
        animations: name === 'guess' ? 'allow' : 'disabled',
      })
    }
    // Advance waiting time faster without accessing any game state or changing rules.
    await page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window)
      let time = 0,
        prev = -1
      window.requestAnimationFrame = (fn) =>
        raf((ts) => {
          if (prev !== ts) {
            const d = prev < 0 ? 0 : ts - prev
            prev = ts
            const yourTurn = document.querySelector('.game[data-active="0"]')
            const quick =
              !document.querySelector('.guess') &&
              (window.finishGame ||
                !yourTurn ||
                (!window.controls &&
                  Number(document.querySelector('.time')?.textContent) > 2 &&
                  yourTurn.dataset.phase !== 'charge'))
            time += quick ? Math.max(0, 155 - d) : 0
          }
          fn(ts + time)
        })
    })
    await page.goto(url.href)
    await page.waitForSelector('.ticket')
    assert.equal(await page.title(), '轰隆岛')
    assert.equal(await page.innerText('.brand'), '轰隆岛')
    assert.equal(await page.getAttribute('.brand', 'aria-label'), '轰隆岛')
    const hit = (s) => (touch ? page.tap(s) : page.click(s))
    const at = async (selector, ratio = 0.5) => {
      const box = await page.locator(selector).boundingBox()
      return { x: box.x + ratio * box.width, y: box.y + box.height / 2 }
    }
    await shot('home')
    // Reuse old preferences but ignore the obsolete cross-match angle.
    await page.evaluate(() => {
      localStorage.setItem('sky-isles.lastLaunch', '81')
      localStorage.setItem('sky-isles.weapon', 'drill')
    })
    await page.reload()
    await page.waitForSelector('.ticket')
    assert.equal(await page.innerText('.weapon-title b'), '地心钻头')
    await hit('.book')
    for (let i = 1; i <= 3; i++) {
      const choice = '.catalog nav button:nth-child(' + i + ')'
      await hit(choice)
      assert.equal(await page.getAttribute(choice, 'aria-pressed'), 'true')
      assert.match(await page.innerText('.ownership'), /免费.*永久有效/s)
    }
    if (touch) await hit('.catalog nav button:nth-child(2)')
    const equipped = touch ? '地心钻头' : '暴躁辣椒'
    await shot('book')
    await hit(touch ? '.close' : '.equip-summary button')
    assert.equal(await page.innerText('.weapon-title b'), equipped)
    assert.equal(
      await page.evaluate(() => localStorage.getItem('boom-island.weapon')),
      touch ? 'drill' : 'chili',
    )
    await page.reload()
    await page.waitForSelector('.ticket')
    assert.equal(await page.innerText('.weapon-title b'), equipped)
    await page.evaluate(() => {
      window.controls = true
    })
    if (touch) await hit('.crew-choice:nth-of-type(2)')
    await hit('.start')
    const aim = '.game[data-active="0"][data-phase="aim"]'
    await page.waitForSelector('.guess .chant')
    assert.equal(await page.getAttribute('.game', 'data-active'), 'pending')
    await page.waitForSelector('.guess .first')
    await shot('guess')
    await page.waitForSelector(aim)
    assert.equal(
      await page
        .locator('.game')
        .evaluate((el) => getComputedStyle(el).backgroundImage.startsWith('url("data:image/png;base64,')),
      true,
      'The offline battlefield must include its panorama',
    )
    assert.equal(await page.getAttribute('.game', 'data-weapon'), touch ? 'drill' : 'chili')
    const firedAngle = await page.locator('.dial text').textContent()
    const getWind = () =>
      page.locator('.wind').evaluate((el) => {
        const sign = el.title === '向左吹' ? -1 : 1
        return sign * Number(el.querySelector('b').textContent)
      })
    const firedWind = await getWind()
    const checkWind = async (value) => {
      const history = page.locator('.turn-center .previous-wind')
      assert.equal(Number(await history.getAttribute('data-wind')), value)
      const expected = value === 0 ? '无风' : (value < 0 ? '←' : '→') + Math.abs(value).toFixed(1)
      assert.equal((await history.textContent()).replace(/\s/g, ''), '上回合' + expected)
      const wind = await page.locator('.wind').boundingBox()
      const prev = await history.boundingBox()
      const ribbon = await page.locator('.turn-state').boundingBox()
      assert.ok(prev.y >= wind.y + wind.height && prev.x + prev.width <= ribbon.x)
      assert.equal(await page.locator('.angle-history .previous-wind').count(), 0)
    }
    const checkMarker = async (selector, power) => {
      const marker = page.locator(selector)
      assert.equal(await marker.textContent(), '')
      const box = await marker.boundingBox()
      const ruler = await page.locator('.ruler').boundingBox()
      const percent = ((box.x + box.width / 2 - ruler.x) / ruler.width) * 100
      assert.ok(Math.abs(percent - Number(power)) < 0.51)
    }
    assert.equal(await page.locator('.angle-history, .previous-wind, .previous-power').count(), 0)
    assert.equal(await page.locator('.inventory .slot').count(), 3)
    assert.equal(await page.locator('.tools .slot').count(), 4)
    assert.equal(await page.getByRole('button', { name: '跳过回合' }).isEnabled(), true)
    const initial = Number(await page.getAttribute('.game', 'data-facing'))
    for (const facing of [-initial, initial]) {
      const i = facing < 0 ? 0 : 1
      if (touch) await hit('.dir-' + i)
      else await page.keyboard.press(i ? 'ArrowRight' : 'ArrowLeft')
      await page.waitForSelector('.game[data-facing="' + facing + '"]')
      assert.equal(await page.innerText('.energy b'), '100')
    }
    assert.equal(await page.innerText('.slot.plane small'), '60')
    await hit('.slot.plane')
    assert.equal(await page.innerText('.energy b'), '40')
    assert.equal(await page.textContent('.dial text'), '65°')
    await shot('plane')
    assert.equal(await page.locator('.ult-flames').count(), 0)
    await hit('.choices button')
    assert.equal(await page.innerText('.energy b'), '100')
    assert.equal(await page.textContent('.dial text'), firedAngle)
    await hit('[aria-label="暂停"]')
    await page.waitForFunction(
      () => Number(getComputedStyle(document.querySelector('.pause-card')).opacity) === 1,
    )
    await shot('pause')
    await hit('.pause button:nth-child(2)')
    await shot('help')
    await hit('.panel .center')
    await hit('.pause-card .center')
    await page.evaluate(() => {
      window.controls = false
    })
    await page.keyboard.press('F2')
    assert.equal(await page.locator('.debug').count(), 0)
    assert.equal(await page.locator('.debug-trigger').count(), 0)
    const mark = async (n) => {
      const { x, y } = await at('.ruler', n / 100)
      if (touch) await page.touchscreen.tap(x, y)
      else await page.mouse.click(x, y)
    }
    await mark(33)
    await checkMarker('.power-anchor', 33)
    await mark(33)
    assert.equal(await page.locator('.power-anchor').count(), 0)
    await mark(58)
    await checkMarker('.power-anchor', 58)
    await shot('aim')
    await hit('.extra')
    assert.equal(await page.innerText('.energy b'), '55')
    const cdp = await page.context().newCDPSession(page)
    const launch = { ...(await at('.launch')), id: 1 }
    const split = { ...(await at('.split')), id: 2 }
    const down = () =>
      touch
        ? cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [launch],
          })
        : page.keyboard.down('Space')
    const up = () =>
      touch
        ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        : page.keyboard.up('Space')
    await page.waitForFunction(() => document.querySelector('.time').textContent === '1')
    await down()
    await page.waitForSelector('.game[data-phase="charge"]')
    assert.equal(await page.locator('.skip').isDisabled(), true)
    if (touch) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [launch, split] })
    } else {
      await page.keyboard.press('Digit3')
    }
    await page.waitForFunction(() => document.querySelector('.energy b').textContent === '20')
    assert.equal(await page.locator('.choices button').count(), 2)
    assert.equal(await page.locator('.plane').isDisabled(), true)
    await page.waitForFunction(() => document.querySelector('.turn-state').textContent === '力度回退')
    assert.equal(await page.innerText('.time'), '0')
    await up()
    await page.waitForSelector('.game[data-active="0"][data-phase="flight"]')
    const firedPower = await page.innerText('.force > b')
    await shot('shot')
    await page.waitForSelector(aim)
    await page.evaluate(() => {
      window.controls = true
    })
    assert.equal(await page.innerText('.angle-history b'), firedAngle)
    assert.match(await page.innerText('.angle-history'), /上回合/)
    await checkWind(firedWind)
    await checkMarker('.previous-power', firedPower)
    assert.equal(await page.locator('.reverse-tip').count(), 0)
    assert.equal(await page.getAttribute('.ruler', 'aria-valuenow'), '58')
    await shot('history')
    const nearPower = Number(firedPower) + (Number(firedPower) > 50 ? -2 : 2)
    await mark(30)
    await mark(nearPower)
    await checkMarker('.power-anchor', nearPower)
    await checkMarker('.previous-power', firedPower)
    const opacity = await page.locator('.power-anchor').evaluate((el) => Number(getComputedStyle(el).opacity))
    assert.ok(opacity > 0 && opacity < 1)
    assert.equal(await page.locator('.ticks span:visible').count(), 11)
    await mark(Number(firedPower))
    assert.equal(await page.locator('.power-anchor.coincident').count(), 1)
    await checkMarker('.power-anchor', firedPower)
    await checkMarker('.previous-power', firedPower)
    await shot('overlap')
    const cancelWind = await getWind()
    await down()
    await page.waitForSelector('.game[data-phase="charge"]')
    await checkMarker('.previous-power', firedPower)
    await page.waitForSelector('.game[data-phase="settle"]')
    assert.match(await page.innerText('.message'), /取消/)
    await up()
    await page.waitForSelector('.game[data-active="1"]')
    console.log(width, 'OK · 离线图鉴、力度锚点、蓄力中强化、超时后发射、回退取消')
    await page.waitForSelector(aim)
    assert.match(await page.innerText('.angle-history'), /未发射/)
    assert.equal(await page.locator('.previous-power').count(), 0)
    await checkWind(cancelWind)
    if (touch) await hit('.skip')
    else await page.keyboard.press('p')
    await page.waitForSelector('.game[data-active="0"][data-phase="settle"]')
    assert.match(await page.innerText('.message'), /跳过/)
    await page.evaluate(() => {
      window.finishGame = true
      const tick = () => {
        document.querySelector('.skip:not(:disabled)')?.click()
        if (!document.querySelector('.endstats')) requestAnimationFrame(tick)
      }
      tick()
    })
    await page.waitForSelector('.endstats', { timeout: 240000 })
    console.log(width, await page.innerText('.endstats b'))
    await shot('end')
    const opening = await page.evaluate(() => localStorage.getItem('boom-island.lastSpawns'))
    await page.evaluate(() => {
      window.finishGame = false
      window.controls = true
    })
    await hit('.report-actions .gold')
    await page.waitForSelector('.guess')
    await hit('[aria-label="暂停"]')
    assert.notEqual(await page.evaluate(() => localStorage.getItem('boom-island.lastSpawns')), opening)
    await hit('.pause button:last-child')
    await page.waitForSelector('.ticket')
    await hit('.start')
    await page.waitForSelector('.game[data-phase="rps"]')
    assert.equal(
      await page.locator('.angle-history, .previous-wind, .previous-power, .power-anchor').count(),
      0,
    )
    await page.waitForSelector(aim)
    const { x, y } = await at('.dir-0')
    for (let n = 0; n < 2; n++) {
      if (touch) await page.touchscreen.tap(x, y)
      else await page.keyboard.press('ArrowLeft')
    }
    await page.waitForFunction(() => document.querySelector('.energy b').textContent === '98')
    console.log(width, 'OK · 连点迈一步，剩余体力 98')
    assert.deepEqual(errors, [])
    console.log(width, 'OK · 结算和重开，未发现控制台错误或外部请求')
    await page.close()
  }
} finally {
  await browser.close()
}
