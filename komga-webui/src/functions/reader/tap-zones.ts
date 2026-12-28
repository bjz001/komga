// 阅读器点击热区：根据点击位置（归一化坐标）判断应执行的动作
// 枚举值同时作为 i18n 的 key，与 enum-reader.ts 的约定保持一致
export enum TapZoneLayout {
  L_SHAPE = 'bookreader.tap_zone_layout.l_shape',
  LEFT_RIGHT = 'bookreader.tap_zone_layout.left_right',
  EDGE = 'bookreader.tap_zone_layout.edge',
  DISABLED = 'bookreader.tap_zone_layout.disabled',
}

// 动作按“阅读顺序”定义：PREV 为上一页，NEXT 为下一页，与屏幕方向无关
export enum TapAction {
  PREV = 'prev',
  NEXT = 'next',
  MENU = 'menu',
}

export interface TapZoneOptions {
  layout: TapZoneLayout,
  // 横向从右到左阅读（日漫）时左右镜像
  rtl?: boolean,
  // 纵向翻页或条漫模式：左右分栏布局改为上下分栏
  vertical?: boolean,
  // 用户手动反转上一页/下一页（例如左手持握）
  invert?: boolean,
}

// L 型布局：左侧竖条 + 顶部横条为上一页，中央小矩形为菜单，其余区域都是下一页
const L_PREV_LEFT = 0.3
const L_PREV_TOP = 0.2
const L_MENU = {left: 0.35, right: 0.65, top: 0.375, bottom: 0.625}

// 左右分栏布局：两侧各 35%，中间 30% 为菜单
const LR_SIDE = 0.35

// 边缘布局：四周一圈翻页，中央大块区域为菜单
const EDGE_X = 0.2
const EDGE_Y = 0.15

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0.5
  return Math.min(1, Math.max(0, v))
}

/**
 * 判断点击位置对应的动作
 * @param x 归一化横坐标，0 为最左，1 为最右
 * @param y 归一化纵坐标，0 为最上，1 为最下
 */
export function hitTestTapZone(x: number, y: number, options: TapZoneOptions): TapAction {
  let nx = clamp01(x)
  const ny = clamp01(y)

  // 从右到左阅读时先做水平镜像，后续统一按从左到右的逻辑判断
  if (options.rtl && !options.vertical) nx = 1 - nx

  let action: TapAction
  switch (options.layout) {
    case TapZoneLayout.DISABLED:
      return TapAction.MENU

    case TapZoneLayout.LEFT_RIGHT: {
      // 纵向模式下改用纵坐标分栏：上方为上一页，下方为下一页
      const pos = options.vertical ? ny : nx
      if (pos < LR_SIDE) action = TapAction.PREV
      else if (pos > 1 - LR_SIDE) action = TapAction.NEXT
      else action = TapAction.MENU
      break
    }

    case TapZoneLayout.EDGE:
      if (nx < EDGE_X) action = TapAction.PREV
      else if (nx > 1 - EDGE_X) action = TapAction.NEXT
      else if (ny < EDGE_Y) action = TapAction.PREV
      else if (ny > 1 - EDGE_Y) action = TapAction.NEXT
      else action = TapAction.MENU
      break

    case TapZoneLayout.L_SHAPE:
    default:
      if (nx >= L_MENU.left && nx <= L_MENU.right && ny >= L_MENU.top && ny <= L_MENU.bottom) action = TapAction.MENU
      else if (nx < L_PREV_LEFT || ny < L_PREV_TOP) action = TapAction.PREV
      else action = TapAction.NEXT
      break
  }

  if (options.invert) {
    if (action === TapAction.PREV) return TapAction.NEXT
    if (action === TapAction.NEXT) return TapAction.PREV
  }
  return action
}

/**
 * 根据设备尺寸给出默认布局：
 * 手机（短边小于 600px）默认 L 型，方便单手拇指操作；平板和桌面默认左右分栏
 */
export function defaultTapZoneLayout(): TapZoneLayout {
  const w = typeof window !== 'undefined' ? window.screen?.width ?? window.innerWidth : 1024
  const h = typeof window !== 'undefined' ? window.screen?.height ?? window.innerHeight : 768
  return Math.min(w, h) < 600 ? TapZoneLayout.L_SHAPE : TapZoneLayout.LEFT_RIGHT
}

export function isTapZoneLayout(value: any): value is TapZoneLayout {
  return Object.values(TapZoneLayout).includes(value)
}
