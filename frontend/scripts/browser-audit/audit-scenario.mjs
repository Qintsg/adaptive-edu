import path from 'node:path'

import { loginApi } from './api.mjs'
import { DEFAULT_PASSWORDS } from './constants.mjs'
import { buildRoutes, resolveStudentContext } from './context.mjs'
import { ensureDir, writeJson } from './files.mjs'
import { captureRoute, createBrowserSession } from './session.mjs'

async function auditRole(browser, config) {
  const roleDir = path.resolve(config.outputDir, 'screenshots', config.theme, config.viewport, config.role)
  const reportDir = path.resolve(config.outputDir, 'reports')
  await ensureDir(roleDir)
  await ensureDir(reportDir)

  const session = await createBrowserSession(browser, config)
  const routeResults = []

  for (const route of config.routes) {
    try {
      routeResults.push(await captureRoute(session.page, config.frontendUrl, route, roleDir))
    } catch (error) {
      routeResults.push({ route, url: `${config.frontendUrl}${route}`, ok: false, error: error.message })
    }
  }

  await writeJson(
    path.join(reportDir, `${config.role}-${config.theme}-${config.viewport}-audit.json`),
    {
      role: config.role,
      theme: config.theme,
      viewport: config.viewport,
      routes: routeResults,
      console: session.errors,
      failedRequests: session.failedRequests
    }
  )

  await session.context.close()
  const blockingConsoleErrors = session.errors.filter((entry) => ['error', 'pageerror'].includes(entry.type))
  const failedRoutes = routeResults.filter((result) => !result.ok)
  if (blockingConsoleErrors.length || failedRoutes.length) {
    throw new Error(
      `${config.role} 巡检失败：${failedRoutes.length} 个页面失败，${blockingConsoleErrors.length} 个控制台阻断错误`
    )
  }
}

export async function runAuditScenario(browser, args) {
  const studentLogin = await loginApi(args.apiBaseUrl, 'student1', DEFAULT_PASSWORDS.student1)
  const teacherLogin = await loginApi(args.apiBaseUrl, 'teacher1', DEFAULT_PASSWORDS.teacher1)
  const adminLogin = await loginApi(args.apiBaseUrl, 'admin', DEFAULT_PASSWORDS.admin)
  const studentContext = await resolveStudentContext(args.apiBaseUrl, studentLogin.token)

  const configs = [
    {
      role: 'student',
      token: studentLogin.token,
      refresh: studentLogin.refresh,
      currentCourse: studentContext.currentCourse,
      routes: buildRoutes('student', studentContext),
      frontendUrl: args.frontendUrl,
      outputDir: args.outputDir,
      theme: args.theme,
      viewport: args.viewport
    },
    {
      role: 'teacher',
      token: teacherLogin.token,
      refresh: teacherLogin.refresh,
      currentCourse: null,
      routes: buildRoutes('teacher', {}),
      frontendUrl: args.frontendUrl,
      outputDir: args.outputDir,
      theme: args.theme,
      viewport: args.viewport
    },
    {
      role: 'admin',
      token: adminLogin.token,
      refresh: adminLogin.refresh,
      currentCourse: null,
      routes: buildRoutes('admin', {}),
      frontendUrl: args.frontendUrl,
      outputDir: args.outputDir,
      theme: args.theme,
      viewport: args.viewport
    }
  ]

  for (const config of configs) {
    await auditRole(browser, config)
  }

  await studentLogin.client.dispose()
  await teacherLogin.client.dispose()
  await adminLogin.client.dispose()
}
