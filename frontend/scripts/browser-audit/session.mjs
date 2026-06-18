import path from 'node:path'

const VIEWPORTS = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 }
}
const CONTEXT_ERRORS = new WeakMap()

function getViewport(viewportName) {
  return VIEWPORTS[viewportName] || VIEWPORTS.desktop
}

function hasBlockingError(entry) {
  return entry.type === 'error' || entry.type === 'pageerror'
}

export function slugifyRoute(route) {
  return route.replace(/^[\\/]+/, '').replace(/[?=&/:]+/g, '-')
}

export async function createBrowserSession(browser, config) {
  const context = await browser.newContext({
    viewport: getViewport(config.viewport)
  })
  await context.addInitScript(({ token, refresh, currentCourse, theme }) => {
    if (token) {
      localStorage.setItem('access_token', token)
      localStorage.setItem('token', token)
    }
    if (refresh) {
      localStorage.setItem('refresh_token', refresh)
    }
    if (currentCourse) {
      localStorage.setItem('current_course', JSON.stringify(currentCourse))
    }
    if (theme) {
      localStorage.setItem('theme_mode', theme)
      localStorage.setItem('adaptive-edu-theme', theme)
    }
  }, {
    token: config.token,
    refresh: config.refresh,
    currentCourse: config.currentCourse,
    theme: config.theme
  })

  const page = await context.newPage()
  const errors = []
  const failedRequests = []
  CONTEXT_ERRORS.set(context, errors)

  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      errors.push({
        route: page.url(),
        type: message.type(),
        text: message.text()
      })
    }
  })
  page.on('pageerror', (error) => {
    errors.push({
      route: page.url(),
      type: 'pageerror',
      text: error.message
    })
  })
  page.on('requestfailed', (request) => {
    failedRequests.push({
      route: page.url(),
      url: request.url(),
      method: request.method(),
      failure: request.failure()?.errorText || 'requestfailed'
    })
  })

  return { context, page, errors, failedRequests }
}

export async function captureRoute(page, frontendUrl, route, screenshotDir, label = null) {
  const targetUrl = `${frontendUrl}${route}`
  const contextErrors = CONTEXT_ERRORS.get(page.context()) || []
  const errorCountBefore = contextErrors.length
  await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 60000 })
  const fileName = `${label || slugifyRoute(route)}.png`
  await page.screenshot({
    path: path.join(screenshotDir, fileName),
    fullPage: true
  })
  const newBlockingErrors = contextErrors.slice(errorCountBefore).filter(hasBlockingError)
  return {
    route,
    url: page.url(),
    screenshot: fileName,
    ok: newBlockingErrors.length === 0,
    errors: newBlockingErrors
  }
}

export async function captureCurrentPage(page, screenshotDir, label) {
  const contextErrors = CONTEXT_ERRORS.get(page.context()) || []
  const errorCountBefore = contextErrors.length
  const fileName = `${label}.png`
  await page.screenshot({
    path: path.join(screenshotDir, fileName),
    fullPage: true
  })
  const newBlockingErrors = contextErrors.slice(errorCountBefore).filter(hasBlockingError)
  return {
    route: page.url(),
    url: page.url(),
    screenshot: fileName,
    ok: newBlockingErrors.length === 0,
    errors: newBlockingErrors
  }
}
