import {ScrollState, shouldBlockTouchMove} from '@/functions/reader/scroll-lock'

function state(partial: Partial<ScrollState>): ScrollState {
  return {
    scrollTop: 0,
    scrollHeight: 800,
    clientHeight: 800,
    scrollLeft: 0,
    scrollWidth: 400,
    clientWidth: 400,
    ...partial,
  }
}

describe('内容不需要滚动（适应屏幕）', () => {
  test('上下拖动都要阻止', () => {
    expect(shouldBlockTouchMove(0, 10, state({}))).toBe(true)
    expect(shouldBlockTouchMove(0, -10, state({}))).toBe(true)
  })

  test('左右拖动也要阻止（翻页手势只依赖按下和抬起的位置，不受影响）', () => {
    expect(shouldBlockTouchMove(10, 1, state({}))).toBe(true)
  })

  test('没有移动时不阻止', () => {
    expect(shouldBlockTouchMove(0, 0, state({}))).toBe(false)
  })
})

describe('内容比屏幕高（适应宽度看长图）', () => {
  const tall = {scrollHeight: 2000, clientHeight: 800}

  test('在中间时上下都可以滚动', () => {
    expect(shouldBlockTouchMove(0, 10, state({...tall, scrollTop: 500}))).toBe(false)
    expect(shouldBlockTouchMove(0, -10, state({...tall, scrollTop: 500}))).toBe(false)
  })

  test('在顶部时往下拖会回弹，要阻止；往上拖正常滚动', () => {
    expect(shouldBlockTouchMove(0, 10, state({...tall, scrollTop: 0}))).toBe(true)
    expect(shouldBlockTouchMove(0, -10, state({...tall, scrollTop: 0}))).toBe(false)
  })

  test('在底部时往上拖会回弹，要阻止；往下拖正常滚动', () => {
    expect(shouldBlockTouchMove(0, -10, state({...tall, scrollTop: 1200}))).toBe(true)
    expect(shouldBlockTouchMove(0, 10, state({...tall, scrollTop: 1200}))).toBe(false)
  })
})

describe('内容比屏幕宽（原始大小）', () => {
  const wide = {scrollWidth: 1200, clientWidth: 400}

  test('横向可以滚动时不阻止', () => {
    expect(shouldBlockTouchMove(-10, 0, state({...wide, scrollLeft: 0}))).toBe(false)
  })

  test('已经在最左侧还往右拖要阻止', () => {
    expect(shouldBlockTouchMove(10, 0, state({...wide, scrollLeft: 0}))).toBe(true)
  })
})
