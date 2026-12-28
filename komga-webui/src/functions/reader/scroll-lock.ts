// 阅读器滚动锁定与防回弹：解决 iOS（尤其是「添加到主屏幕」模式）下按住图片能上下拖动画面的问题

export interface ScrollState {
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
}

/**
 * 判断一次单指拖动是否需要阻止默认行为（纯函数，方便单元测试）
 * @param dx 手指本次横向移动距离，向右为正
 * @param dy 手指本次纵向移动距离，向下为正（手指向下拖 = 内容想往上滚）
 * @param s 滚动容器当前的滚动状态
 * @return true 表示这次拖动会造成回弹或拖动整个页面，应当阻止
 */
export function shouldBlockTouchMove(dx: number, dy: number, s: ScrollState): boolean {
  const vertical = Math.abs(dy) >= Math.abs(dx)
  const delta = vertical ? dy : dx
  if (delta === 0) return false

  const pos = vertical ? s.scrollTop : s.scrollLeft
  const max = vertical ? s.scrollHeight - s.clientHeight : s.scrollWidth - s.clientWidth
  // 内容不需要滚动：任何拖动都只会带来回弹
  if (max <= 1) return true
  // 已经在顶部（左侧）还往下（右）拖，或已经在底部（右侧）还往上（左）拖
  if (delta > 0) return pos <= 0
  return pos >= max - 1
}

function readScrollState(el: Element): ScrollState {
  return {
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollLeft: el.scrollLeft,
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }
}

const TAP_SLOP = 4

/**
 * 在阅读区域上挂载拖动拦截：CSS 的 overscroll-behavior 在 iOS 主屏幕模式和 iOS 15 及以下不可靠，这里用 JS 兜底
 * - 只处理单指拖动，双指缩放不拦截
 * - 页面已被双指放大时不拦截，方便在放大状态下拖动查看
 * @param target 监听触摸事件的元素（阅读区域根元素）
 * @param getScrollElement 返回当前真正负责滚动的元素
 * @return 用于移除监听的函数
 */
export function attachOverscrollGuard(target: HTMLElement, getScrollElement: () => Element | null): () => void {
  let lastX = 0
  let lastY = 0
  let startX = 0
  let startY = 0
  let multiTouch = false

  const onTouchStart = (e: TouchEvent) => {
    multiTouch = e.touches.length > 1
    if (e.touches.length === 1) {
      lastX = startX = e.touches[0].clientX
      lastY = startY = e.touches[0].clientY
    }
  }

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 1) multiTouch = true
    if (multiTouch || !e.cancelable) return
    if ((window.visualViewport?.scale ?? 1) > 1.01) return

    const touch = e.touches[0]
    // 手指只是轻微抖动（点击时常见）时不拦截，避免影响点击翻页；iOS 开始滚动的阈值远大于这个值
    if (Math.abs(touch.clientX - startX) < TAP_SLOP && Math.abs(touch.clientY - startY) < TAP_SLOP) return
    const dx = touch.clientX - lastX
    const dy = touch.clientY - lastY
    lastX = touch.clientX
    lastY = touch.clientY

    const scrollElement = getScrollElement()
    if (!scrollElement || shouldBlockTouchMove(dx, dy, readScrollState(scrollElement))) {
      e.preventDefault()
    }
  }

  // 必须显式声明 passive: false，否则 iOS 会忽略 preventDefault
  target.addEventListener('touchstart', onTouchStart, {passive: true})
  target.addEventListener('touchmove', onTouchMove, {passive: false})
  return () => {
    target.removeEventListener('touchstart', onTouchStart)
    target.removeEventListener('touchmove', onTouchMove)
  }
}

const LOCK_CLASS = 'html-reader-locked'

/**
 * 锁住整个网页（html/body 不再滚动和回弹），分页阅读器使用
 * @return 解锁函数，会恢复锁定前的滚动位置
 */
export function lockDocumentScroll(): () => void {
  if (typeof document === 'undefined') return () => undefined
  const root = document.documentElement
  if (root.classList.contains(LOCK_CLASS)) return () => undefined
  const scrollY = window.scrollY
  root.classList.add(LOCK_CLASS)
  return () => {
    root.classList.remove(LOCK_CLASS)
    window.scrollTo(0, scrollY)
  }
}

/**
 * 是否以「添加到主屏幕」的独立应用模式运行
 */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  // navigator.standalone 是 iOS Safari 的私有属性
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

/**
 * 是否为触屏设备（手机、平板）
 */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(pointer: coarse)').matches === true
}
