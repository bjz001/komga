<template>
  <div>
    <div :class="`d-flex flex-column px-0 mx-0` "
         v-scroll="onScroll"
    >
      <img v-for="(page, i) in pages"
           :key="`page${i}`"
           :alt="`Page ${page.number}`"
           :src="shouldLoad(i) ? page.url : undefined"
           :height="calcHeight(page)"
           :width="calcWidth(page)"
           :id="`page${page.number}`"
           :style="`margin: ${i === 0 ? 0 : pageMargin}px auto;`"
           v-intersect="onIntersect"
      />
    </div>

    <!-- 点击热区：条漫模式固定按纵向处理，上一页/下一页对应向上/向下滚动一屏 -->
    <tap-zone-overlay
      :layout="tapZoneLayout"
      vertical
      :invert="tapZoneInvert"
      :preview-key="tapZonePreviewKey"
      @prev="prev()"
      @next="next()"
      @menu="centerClick()"
    />
  </div>
</template>

<script lang="ts">
import Vue from 'vue'
import {ContinuousScaleType} from '@/types/enum-reader'
import {PageDtoWithUrl} from '@/types/komga-books'
import {throttle} from 'lodash'
import {TapZoneLayout} from '@/functions/reader/tap-zones'
import {readSafeAreaInsets} from '@/functions/reader/safe-area'
import {attachOverscrollGuard} from '@/functions/reader/scroll-lock'
import TapZoneOverlay from '@/components/readers/TapZoneOverlay.vue'

// 图片加载窗口：当前页之前保留 2 张、之后预加载 3 张，超出范围的图片会被释放
const LOAD_BEHIND = 2
const LOAD_AHEAD = 3
// 点击翻屏时滚动的距离（屏高的比例），留一点重叠方便接着读
const SCROLL_STEP = 0.85

export default Vue.extend({
  name: 'ContinuousReader',
  components: {TapZoneOverlay},
  data: () => {
    return {
      offsetTop: 0,
      totalHeight: 1000,
      currentPage: 1,
      seen: [] as boolean[],
      // 左右安全区（iPhone 横屏时的刘海区域），适应宽度时需要扣除
      safeAreaX: 0,
      detachOverscrollGuard: undefined as (() => void) | undefined,
    }
  },
  props: {
    pages: {
      type: Array as () => PageDtoWithUrl[],
      required: true,
    },
    animations: {
      type: Boolean,
      required: true,
    },
    page: {
      type: Number,
      required: true,
    },
    scale: {
      type: String as () => ContinuousScaleType,
      required: true,
    },
    sidePadding: {
      type: Number,
      required: true,
    },
    pageMargin: {
      type: Number,
      required: true,
    },
    tapZoneLayout: {
      type: String as () => TapZoneLayout,
      required: true,
    },
    tapZoneInvert: {
      type: Boolean,
      default: false,
    },
    tapZonePreviewKey: {
      type: Number,
      default: 0,
    },
  },
  watch: {
    pages: {
      handler(val) {
        this.seen = new Array(val.length).fill(false)
        if (this.page === 1) window.scrollTo(0, 0)
      },
      immediate: true,
    },
    page: {
      handler(val) {
        if (val != this.currentPage) {
          this.$vuetify.goTo(`#page${val}`, {
            duration: 0,
          })
        }
      },
      immediate: false,
    },
  },
  created() {
    window.addEventListener('keydown', this.keyPressed)
    window.addEventListener('resize', this.updateSafeArea)
    window.addEventListener('orientationchange', this.updateSafeArea)
  },
  destroyed() {
    this.detachOverscrollGuard?.()
    window.removeEventListener('keydown', this.keyPressed)
    window.removeEventListener('resize', this.updateSafeArea)
    window.removeEventListener('orientationchange', this.updateSafeArea)
  },
  mounted() {
    this.updateSafeArea()
    // 条漫需要整个网页滚动，这里只拦截顶部和底部的回弹拖动
    this.detachOverscrollGuard = attachOverscrollGuard(this.$el as HTMLElement, () => document.scrollingElement)
    if (this.page != this.currentPage) {
      this.$vuetify.goTo(`#page${this.page}`, {
        duration: 0,
      })
    }
  },
  computed: {
    canPrev(): boolean {
      return this.offsetTop > 0
    },
    canNext(): boolean {
      return this.offsetTop + this.$vuetify.breakpoint.height < this.totalHeight
    },
    goToOptions(): object | undefined {
      if (this.animations) return undefined
      return {duration: 0}
    },
    totalSidePadding(): number {
      return this.sidePadding * 2
    },
    // 可用宽度：窗口宽度扣除左右安全区
    availableWidth(): number {
      return this.$vuetify.breakpoint.width - this.safeAreaX
    },
  },
  methods: {
    keyPressed: throttle(function (this: any, e: KeyboardEvent) {
      switch (e.key) {
        case ' ':
        case 'PageDown':
        case 'ArrowDown':
          if (!this.canNext) this.$emit('jump-next')
          break
        case 'PageUp':
        case 'ArrowUp':
          if (!this.canPrev) this.$emit('jump-previous')
          break
      }
    }, 500),
    onScroll(e: any) {
      this.offsetTop = e.target.scrollingElement.scrollTop
      this.totalHeight = e.target.scrollingElement.scrollHeight
    },
    updateSafeArea() {
      // 旋转屏幕后安全区需要等布局稳定再读取
      this.$nextTick(() => {
        const insets = readSafeAreaInsets()
        this.safeAreaX = insets.left + insets.right
      })
    },
    onIntersect(entries: any) {
      if (entries[0].isIntersecting) {
        const page = parseInt(entries[0].target.id.replace('page', ''))
        this.seen.splice(page - 1, 1, true)
        this.currentPage = page
        this.$emit('update:page', page)
      }
    },
    // 是否加载某一页的图片（page 为从 0 开始的下标）
    shouldLoad(page: number): boolean {
      const offset = page - (this.currentPage - 1)
      if (page == 0 || (offset >= -LOAD_BEHIND && offset <= LOAD_AHEAD)) return true
      // 有宽高信息的页面已经用 width/height 属性占好位置，释放图片不会导致滚动跳动；
      // 没有宽高信息的页面保持原来的行为（看过就一直保留），避免布局塌陷
      const p = this.pages[page]
      return this.seen[page] && !(p?.width && p?.height)
    },
    calcHeight(page: PageDtoWithUrl): number | undefined {
      switch (this.scale) {
        case ContinuousScaleType.WIDTH:
          if (page.height && page.width)
            return page.height / (page.width / (this.availableWidth - (this.availableWidth * this.totalSidePadding) / 100))
          return undefined
        case ContinuousScaleType.ORIGINAL:
          return page.height || undefined
        default:
          return undefined
      }
    },
    calcWidth(page: PageDtoWithUrl): number | undefined {
      switch (this.scale) {
        case ContinuousScaleType.WIDTH:
          return this.availableWidth - (this.availableWidth * this.totalSidePadding) / 100
        case ContinuousScaleType.ORIGINAL:
          return page.width || undefined
        default:
          return undefined
      }
    },
    centerClick() {
      this.$emit('menu')
    },
    prev() {
      this.$emit('turn')
      if (this.canPrev) {
        const step = this.$vuetify.breakpoint.height * SCROLL_STEP
        this.$vuetify.goTo(this.offsetTop - step, this.goToOptions)
      } else {
        this.$emit('jump-previous')
      }
    },
    next() {
      this.$emit('turn')
      if (this.canNext) {
        const step = this.$vuetify.breakpoint.height * SCROLL_STEP
        this.$vuetify.goTo(this.offsetTop + step, this.goToOptions)
      } else {
        this.$emit('jump-next')
      }
    },
  },
})
</script>
