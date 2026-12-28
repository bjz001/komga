import {hitTestTapZone, TapAction, TapZoneLayout} from '@/functions/reader/tap-zones'

describe('L 型布局', () => {
  const layout = TapZoneLayout.L_SHAPE

  test('左侧竖条和顶部横条为上一页', () => {
    expect(hitTestTapZone(0.1, 0.9, {layout})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.9, 0.1, {layout})).toEqual(TapAction.PREV)
  })

  test('中央小矩形为菜单', () => {
    expect(hitTestTapZone(0.5, 0.5, {layout})).toEqual(TapAction.MENU)
  })

  test('其余区域为下一页', () => {
    expect(hitTestTapZone(0.9, 0.9, {layout})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.5, 0.8, {layout})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.5, 0.3, {layout})).toEqual(TapAction.NEXT)
  })

  test('从右到左阅读时左右镜像', () => {
    expect(hitTestTapZone(0.9, 0.9, {layout, rtl: true})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.1, 0.9, {layout, rtl: true})).toEqual(TapAction.NEXT)
    // 顶部横条仍然是上一页
    expect(hitTestTapZone(0.1, 0.1, {layout, rtl: true})).toEqual(TapAction.PREV)
  })

  test('纵向模式不做左右镜像', () => {
    expect(hitTestTapZone(0.1, 0.9, {layout, rtl: true, vertical: true})).toEqual(TapAction.PREV)
  })

  test('反转后上一页和下一页互换，菜单不变', () => {
    expect(hitTestTapZone(0.1, 0.9, {layout, invert: true})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.9, 0.9, {layout, invert: true})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.5, 0.5, {layout, invert: true})).toEqual(TapAction.MENU)
  })
})

describe('左右分栏布局', () => {
  const layout = TapZoneLayout.LEFT_RIGHT

  test('横向：左上一页，右下一页，中间菜单', () => {
    expect(hitTestTapZone(0.2, 0.5, {layout})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.8, 0.5, {layout})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.5, 0.1, {layout})).toEqual(TapAction.MENU)
  })

  test('从右到左阅读：左下一页，右上一页', () => {
    expect(hitTestTapZone(0.2, 0.5, {layout, rtl: true})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.8, 0.5, {layout, rtl: true})).toEqual(TapAction.PREV)
  })

  test('纵向：上方上一页，下方下一页', () => {
    expect(hitTestTapZone(0.1, 0.2, {layout, vertical: true})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.9, 0.8, {layout, vertical: true})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.1, 0.5, {layout, vertical: true})).toEqual(TapAction.MENU)
  })
})

describe('边缘布局', () => {
  const layout = TapZoneLayout.EDGE

  test('左侧和顶部为上一页，右侧和底部为下一页，中央为菜单', () => {
    expect(hitTestTapZone(0.1, 0.5, {layout})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.5, 0.05, {layout})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(0.9, 0.5, {layout})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.5, 0.95, {layout})).toEqual(TapAction.NEXT)
    expect(hitTestTapZone(0.5, 0.5, {layout})).toEqual(TapAction.MENU)
  })
})

describe('关闭', () => {
  test('任何位置都呼出菜单', () => {
    const layout = TapZoneLayout.DISABLED
    expect(hitTestTapZone(0.1, 0.1, {layout})).toEqual(TapAction.MENU)
    expect(hitTestTapZone(0.9, 0.9, {layout, invert: true})).toEqual(TapAction.MENU)
  })
})

describe('越界坐标', () => {
  test('超出 0~1 范围的坐标会被截断', () => {
    expect(hitTestTapZone(-1, 0.9, {layout: TapZoneLayout.L_SHAPE})).toEqual(TapAction.PREV)
    expect(hitTestTapZone(2, 2, {layout: TapZoneLayout.L_SHAPE})).toEqual(TapAction.NEXT)
  })
})
