// iOS 安全区（刘海、灵动岛、Home 指示条）工具函数

export interface SafeAreaInsets {
  top: number,
  right: number,
  bottom: number,
  left: number,
}

const ZERO: SafeAreaInsets = {top: 0, right: 0, bottom: 0, left: 0}

/**
 * 读取当前的安全区内边距（单位 px）
 * 浏览器只能在 CSS 中读取 env(safe-area-inset-*)，这里用一个隐藏的探针元素换算成数值
 */
export function readSafeAreaInsets(): SafeAreaInsets {
  if (typeof document === 'undefined' || !document.body) return {...ZERO}
  const probe = document.createElement('div')
  probe.style.cssText = [
    'position: fixed',
    'visibility: hidden',
    'pointer-events: none',
    'padding-top: env(safe-area-inset-top, 0px)',
    'padding-right: env(safe-area-inset-right, 0px)',
    'padding-bottom: env(safe-area-inset-bottom, 0px)',
    'padding-left: env(safe-area-inset-left, 0px)',
  ].join(';')
  document.body.appendChild(probe)
  const style = window.getComputedStyle(probe)
  const insets = {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  }
  document.body.removeChild(probe)
  return insets
}

const VIEWPORT_FIT_COVER = 'viewport-fit=cover'

/**
 * 进入阅读器时让页面铺满整个屏幕（包括刘海和 Home 指示条区域），离开时恢复
 * 只在阅读器中开启，避免影响其它页面的布局
 * @return 用于恢复原始 viewport 设置的函数
 */
export function enableViewportFitCover(): () => void {
  if (typeof document === 'undefined') return () => undefined
  const meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null
  if (!meta) return () => undefined
  const original = meta.getAttribute('content') || ''
  if (!original.includes('viewport-fit')) {
    meta.setAttribute('content', original ? `${original},${VIEWPORT_FIT_COVER}` : VIEWPORT_FIT_COVER)
  }
  return () => meta.setAttribute('content', original)
}
