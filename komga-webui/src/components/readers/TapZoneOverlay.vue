<template>
  <!-- 外层容器不设定位和 z-index，避免创建层叠上下文，让预览层可以盖在设置面板上方 -->
  <div>
    <!-- 统一点击层：所有点击都在这里按热区布局分发为 上一页 / 下一页 / 菜单 -->
    <div class="tap-zone-layer" @click="onClick"/>

    <!-- 热区预览：切换布局时短暂显示，不拦截任何操作 -->
    <div v-if="previewing" class="tap-zone-preview">
      <canvas ref="canvas" class="tap-zone-canvas" :width="grid" :height="grid"/>
      <div v-for="label in labels"
           :key="label.action"
           class="tap-zone-label"
           :style="`left: ${label.x * 100}%; top: ${label.y * 100}%;`"
      >
        {{ label.text }}
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import Vue from 'vue'
import {hitTestTapZone, TapAction, TapZoneLayout, TapZoneOptions} from '@/functions/reader/tap-zones'

// 预览网格精度：40×40 时各布局的分界线（0.15 / 0.2 / 0.3 / 0.35 / 0.375 等）都正好落在格线上
const GRID = 40
const PREVIEW_DURATION = 2500

const COLORS: Record<TapAction, string> = {
  [TapAction.PREV]: 'rgba(33, 150, 243, 0.5)',
  [TapAction.NEXT]: 'rgba(76, 175, 80, 0.5)',
  [TapAction.MENU]: 'rgba(255, 152, 0, 0.5)',
}

interface PreviewLabel {
  action: TapAction,
  text: string,
  x: number,
  y: number,
}

export default Vue.extend({
  name: 'TapZoneOverlay',
  props: {
    layout: {
      type: String as () => TapZoneLayout,
      required: true,
    },
    rtl: {
      type: Boolean,
      default: false,
    },
    vertical: {
      type: Boolean,
      default: false,
    },
    invert: {
      type: Boolean,
      default: false,
    },
    // 每次数值变化时显示一次热区预览
    previewKey: {
      type: Number,
      default: 0,
    },
  },
  data: () => {
    return {
      grid: GRID,
      previewing: false,
      labels: [] as PreviewLabel[],
      previewTimer: undefined as number | undefined,
    }
  },
  computed: {
    options(): TapZoneOptions {
      return {
        layout: this.layout,
        rtl: this.rtl,
        vertical: this.vertical,
        invert: this.invert,
      }
    },
  },
  watch: {
    previewKey() {
      this.showPreview()
    },
  },
  beforeDestroy() {
    window.clearTimeout(this.previewTimer)
  },
  methods: {
    onClick(e: MouseEvent) {
      // 预览期间的点击只用来关闭预览，不触发翻页
      if (this.previewing) {
        this.stopPreview()
        return
      }
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const x = (e.clientX - rect.left) / rect.width
      const y = (e.clientY - rect.top) / rect.height
      this.$emit(hitTestTapZone(x, y, this.options))
    },
    showPreview() {
      window.clearTimeout(this.previewTimer)
      this.previewing = true
      this.$nextTick(() => this.drawPreview())
      this.previewTimer = window.setTimeout(() => this.stopPreview(), PREVIEW_DURATION)
    },
    stopPreview() {
      window.clearTimeout(this.previewTimer)
      this.previewing = false
    },
    drawPreview() {
      const canvas = this.$refs.canvas as HTMLCanvasElement | undefined
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return

      ctx.clearRect(0, 0, GRID, GRID)
      // 按格子中心点逐格计算动作并着色
      const cells: TapAction[][] = []
      for (let row = 0; row < GRID; row++) {
        cells.push([])
        for (let col = 0; col < GRID; col++) {
          const action = hitTestTapZone((col + 0.5) / GRID, (row + 0.5) / GRID, this.options)
          cells[row].push(action)
          ctx.fillStyle = COLORS[action]
          ctx.fillRect(col, row, 1, 1)
        }
      }
      this.labels = Object.values(TapAction)
        .map(action => this.labelPosition(cells, action))
        .filter((label): label is PreviewLabel => label !== undefined)
    },
    // 计算文字摆放位置：L 型这类不规则区域的重心可能落在区域外，
    // 所以在“远离边界”的格子里挑一个离重心最近的
    labelPosition(cells: TapAction[][], action: TapAction): PreviewLabel | undefined {
      const own: { row: number, col: number }[] = []
      cells.forEach((r, row) => r.forEach((a, col) => {
        if (a === action) own.push({row, col})
      }))
      if (own.length === 0) return undefined

      const cy = own.reduce((acc, c) => acc + c.row, 0) / own.length
      const cx = own.reduce((acc, c) => acc + c.col, 0) / own.length
      const radius = 3
      const interior = own.filter(({row, col}) => {
        for (let dr = -radius; dr <= radius; dr++) {
          for (let dc = -radius; dc <= radius; dc++) {
            const a = cells[row + dr]?.[col + dc]
            // 超出屏幕的格子视为同一区域
            if (a !== undefined && a !== action) return false
          }
        }
        return true
      })
      const candidates = interior.length > 0 ? interior : own
      let best = candidates[0]
      let bestDist = Number.POSITIVE_INFINITY
      for (const c of candidates) {
        const d = (c.row - cy) ** 2 + (c.col - cx) ** 2
        if (d < bestDist) {
          best = c
          bestDist = d
        }
      }
      return {
        action,
        text: this.$t(`bookreader.tap_zone.${action}`).toString(),
        x: (best.col + 0.5) / GRID,
        y: (best.row + 0.5) / GRID,
      }
    },
  },
})
</script>

<style scoped>
.tap-zone-layer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 1;
}

.tap-zone-preview {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 250;
  pointer-events: none;
}

.tap-zone-canvas {
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}

.tap-zone-label {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 4px 12px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.7);
  color: white;
  font-size: 1.1rem;
  font-weight: bold;
  white-space: nowrap;
}
</style>
