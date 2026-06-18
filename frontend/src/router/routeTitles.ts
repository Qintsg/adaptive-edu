/**
 * 路由标题与面包屑解析工具。
 *
 * :Project: adaptive-edu
 * :File: routeTitles.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type {
  RouteLocationNormalized,
  RouteLocationNormalizedLoaded,
  RouteRecordNormalized
} from 'vue-router'

type TitleRoute = RouteLocationNormalized | RouteLocationNormalizedLoaded

export type RouteTitleResolver = (route: TitleRoute) => string
export type RouteTitle = string | RouteTitleResolver

export interface BreadcrumbItem {
  key: string
  title: string
  current: boolean
}

/**
 * 解析路由 meta.title，兼容静态标题与动态标题函数。
 *
 * :param title: 路由标题配置。
 * :param route: 当前路由。
 * :returns: 可展示标题。
 */
export function resolveRouteTitle(title: unknown, route: TitleRoute): string {
  if (typeof title === 'string') {
    return title.trim()
  }

  if (typeof title === 'function') {
    const resolvedTitle = (title as RouteTitleResolver)(route)
    return typeof resolvedTitle === 'string' ? resolvedTitle.trim() : ''
  }

  return ''
}

/**
 * 从 matched 路由记录生成最多两级面包屑。
 *
 * :param route: 当前路由。
 * :returns: 面包屑条目。
 */
export function buildBreadcrumbs(route: RouteLocationNormalizedLoaded): BreadcrumbItem[] {
  const titledRecords = route.matched
    .map((record: RouteRecordNormalized, index: number) => ({
      key: String(record.name ?? record.path ?? index),
      title: resolveRouteTitle(record.meta.title, route)
    }))
    .filter(item => item.title.length > 0)

  const compactRecords = titledRecords.length > 2
    ? [titledRecords[0], titledRecords[titledRecords.length - 1]]
    : titledRecords

  return compactRecords.map((item, index) => ({
    ...item,
    current: index === compactRecords.length - 1
  }))
}
