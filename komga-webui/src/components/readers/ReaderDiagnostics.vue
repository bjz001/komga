<template>
  <!-- 临时诊断面板：只显示信息，不拦截任何操作 -->
  <div class="reader-diagnostics">
    <div v-for="line in lines" :key="line">{{ line }}</div>
  </div>
</template>

<script lang="ts">
import Vue from 'vue'
import {readSafeAreaInsets} from '@/functions/reader/safe-area'
import {isStandalone, isTouchDevice} from '@/functions/reader/scroll-lock'

// 用简短的文字描述一个元素，方便判断点击落在了哪里
function describe(el: Element | null): string {
  if (!el) return '-'
  const button = el.closest('button, a')
  if (button) return `按钮「${(button.textContent || '').trim().slice(0, 12) || button.className.split(' ')[0]}」`
  if (el.closest('.tap-zone-layer')) return '翻页区域'
  if (el.closest('.v-toolbar')) return '工具栏空白处'
  const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : ''
  return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`
}

export default Vue.extend({
  name: 'ReaderDiagnostics',
  data: () => {
    return {
      lines: [] as string[],
      lastTap: '-',
      lastMove: '-',
      timer: undefined as number | undefined,
    }
  },
  mounted() {
    // 使用捕获阶段，确保即使事件被其它元素拦截也能记录下来
    document.addEventListener('touchstart', this.onTouchStart, {capture: true, passive: true})
    document.addEventListener('touchmove', this.onTouchMove, {capture: true, passive: true})
    document.addEventListener('click', this.onClick, {capture: true, passive: true})
    this.refresh()
    this.timer = window.setInterval(this.refresh, 500)
  },
  beforeDestroy() {
    document.removeEventListener('touchstart', this.onTouchStart, {capture: true})
    document.removeEventListener('touchmove', this.onTouchMove, {capture: true})
    document.removeEventListener('click', this.onClick, {capture: true})
    window.clearInterval(this.timer)
  },
  methods: {
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0]
      if (!t) return
      const hit = document.elementFromPoint(t.clientX, t.clientY)
      this.lastTap = `按下 (${Math.round(t.clientX)}, ${Math.round(t.clientY)}) → ${describe(hit)}`
    },
    onTouchMove(e: TouchEvent) {
      this.lastMove = `拖动 cancelable=${e.cancelable} 手指数=${e.touches.length}`
    },
    onClick(e: MouseEvent) {
      this.lastTap += ` ｜ 点击 → ${describe(e.target as Element)}`
    },
    refresh() {
      const insets = readSafeAreaInsets()
      const doc = document.scrollingElement || document.documentElement
      const stage = document.querySelector('.reader-stage')
      const vv = window.visualViewport
      this.lines = [
        `主屏幕模式=${isStandalone()} 触屏=${isTouchDevice()}`,
        `安全区 上${insets.top} 右${insets.right} 下${insets.bottom} 左${insets.left}`,
        `窗口 ${window.innerWidth}×${window.innerHeight} 可视 ${Math.round(vv?.width ?? 0)}×${Math.round(vv?.height ?? 0)} 缩放${(vv?.scale ?? 1).toFixed(2)} 偏移${Math.round(vv?.offsetTop ?? 0)}`,
        `网页 滚动${Math.round(doc.scrollTop)} 高${doc.scrollHeight}/${doc.clientHeight}`,
        stage ? `舞台 滚动${Math.round(stage.scrollTop)} 高${stage.scrollHeight}/${stage.clientHeight}` : '舞台 -（条漫模式）',
        this.lastTap,
        this.lastMove,
      ]
    },
  },
})
</script>

<style scoped>
.reader-diagnostics {
  position: fixed;
  left: 4px;
  bottom: 50%;
  z-index: 300;
  max-width: calc(100vw - 8px);
  padding: 4px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.75);
  color: #0f0;
  font-family: monospace;
  font-size: 11px;
  line-height: 1.4;
  pointer-events: none;
  word-break: break-all;
}
</style>
