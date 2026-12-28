<template>
  <!-- 阅读舞台：固定铺满屏幕，只有图片比屏幕大的缩放模式才允许在舞台内部滚动 -->
  <div
    class="reader-stage"
    :class="scrollable ? 'reader-stage--scroll' : 'reader-stage--fixed'"
    v-touch="{
               left: () => {if(swipe) {turnRight()}},
               right: () => {if(swipe) {turnLeft()}},
               up: () => {if(swipe) {verticalNext()}},
               down: () => {if(swipe) {verticalPrev()}}
             }"
  >
    <v-carousel v-model="carouselPage"
                :show-arrows="false"
                :continuous="false"
                :reverse="flipDirection"
                :vertical="vertical"
                hide-delimiters
                touchless
                :height="scrollable ? 'auto' : '100%'"
    >
      <!--  Carousel: pages  -->
      <!-- 只有当前页附近的页面会加载图片，远处已访问过的页面会释放图片，避免 iOS Safari 内存耗尽后刷新标签页 -->
      <v-carousel-item v-for="(spread, i) in spreads"
                       :key="`spread${i}`"
                       :eager="eagerLoad(i)"
                       class="full-height"
                       :class="preRender(i) ? 'pre-render' : ''"
                       :transition="animations ? undefined : false"
                       :reverse-transition="animations ? undefined : false"
      >
        <div class="full-height d-flex flex-column justify-center">
          <div :class="`d-flex flex-row${flipDirection ? '-reverse' : ''} justify-center px-0 mx-0`">
            <img v-for="(page, j) in spread"
                 :alt="`Page ${page.number}`"
                 :key="`spread${i}-${j}`"
                 :src="eagerLoad(i) ? page.url : undefined"
                 :class="imgClass(spread)"
                 class="img-fit-all"
            />
          </div>
        </div>
      </v-carousel-item>
    </v-carousel>

    <!-- 点击热区：布局可在设置中切换，从右到左阅读时自动左右镜像 -->
    <tap-zone-overlay
      :layout="tapZoneLayout"
      :rtl="flipDirection"
      :vertical="vertical"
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
import {ReadingDirection} from '@/types/enum-books'
import {PagedReaderLayout, ScaleType} from '@/types/enum-reader'
import {shortcutsLTR, shortcutsRTL, shortcutsVertical} from '@/functions/shortcuts/paged-reader'
import {PageDtoWithUrl} from '@/types/komga-books'
import {buildSpreads} from '@/functions/book-spreads'
import {TapZoneLayout} from '@/functions/reader/tap-zones'
import TapZoneOverlay from '@/components/readers/TapZoneOverlay.vue'
import {attachOverscrollGuard} from '@/functions/reader/scroll-lock'

// 预加载窗口：当前页前后各 2 个跨页会加载图片，超出范围的图片会被释放
const LOAD_WINDOW = 2

export default Vue.extend({
  name: 'PagedReader',
  components: {TapZoneOverlay},
  data: function () {
    return {
      logger: 'PagedReader',
      carouselPage: 0,
      spreads: [] as PageDtoWithUrl[][],
      detachOverscrollGuard: undefined as (() => void) | undefined,
    }
  },
  props: {
    pages: {
      type: Array as () => PageDtoWithUrl[],
      required: true,
    },
    page: {
      type: Number,
      required: true,
    },
    pageLayout: {
      type: String as () => PagedReaderLayout,
      required: true,
    },
    animations: {
      type: Boolean,
      required: true,
    },
    swipe: {
      type: Boolean,
      required: true,
    },
    readingDirection: {
      type: String as () => ReadingDirection,
      required: true,
    },
    scale: {
      type: String as () => ScaleType,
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
        this.spreads = buildSpreads(val, this.pageLayout)
      },
      immediate: true,
    },
    carouselPage(val, old) {
      this.$debug('[watch:carouselPage', `old:${old}`, `new:${val}`)
      if (this.carouselPage >= 0 && this.carouselPage < this.spreads.length && this.spreads.length > 0) {
        const currentSpread = this.spreads[this.carouselPage]
        const currentPage = currentSpread.length == 2 && currentSpread[1].mediaType ? currentSpread[1] : currentSpread[0]
        this.$emit('update:page', currentPage.number)
      } else {
        this.$emit('update:page', 1)
      }
    },
    page(val, old) {
      this.$debug('[watch:page]', `old:${old}`, `new:${val}`)
      const spreadIndex = this.toSpreadIndex(val)
      this.$debug('[watch:page]', `toSpreadIndex:${spreadIndex}`)
      this.carouselPage = spreadIndex
    },
    pageLayout: {
      handler(val) {
        const current = this.page
        this.spreads = buildSpreads(this.pages, val)
        this.carouselPage = this.toSpreadIndex(current)
      },
      immediate: true,
    },
  },
  created() {
    window.addEventListener('keydown', this.keyPressed)
  },
  mounted() {
    // 拦截会造成回弹或拖动画面的单指拖动
    this.detachOverscrollGuard = attachOverscrollGuard(this.$el as HTMLElement, () => this.$el)
  },
  beforeDestroy() {
    this.detachOverscrollGuard?.()
  },
  destroyed() {
    window.removeEventListener('keydown', this.keyPressed)
  },
  computed: {
    shortcuts(): any {
      const shortcuts = []
      switch (this.readingDirection) {
        case ReadingDirection.LEFT_TO_RIGHT:
          shortcuts.push(...shortcutsLTR)
          break
        case ReadingDirection.RIGHT_TO_LEFT:
          shortcuts.push(...shortcutsRTL)
          break
        case ReadingDirection.VERTICAL:
          shortcuts.push(...shortcutsVertical)
          break
      }
      return this.$_.keyBy(shortcuts, x => x.key)
    },
    flipDirection(): boolean {
      return this.readingDirection === ReadingDirection.RIGHT_TO_LEFT
    },
    vertical(): boolean {
      return this.readingDirection === ReadingDirection.VERTICAL
    },
    currentSlide(): number {
      return this.carouselPage + 1
    },
    slidesCount(): number {
      return this.spreads.length
    },
    canPrev(): boolean {
      return this.currentSlide > 1
    },
    canNext(): boolean {
      return this.currentSlide < this.slidesCount
    },
    isDoublePages(): boolean {
      return this.pageLayout === PagedReaderLayout.DOUBLE_PAGES || this.pageLayout === PagedReaderLayout.DOUBLE_NO_COVER
    },
    // 这些缩放模式下图片可能比屏幕大，需要允许在舞台内滚动
    scrollable(): boolean {
      return [ScaleType.WIDTH, ScaleType.WIDTH_SHRINK_ONLY, ScaleType.ORIGINAL].includes(this.scale)
    },
  },
  methods: {
    keyPressed(e: KeyboardEvent) {
      this.shortcuts[e.key]?.execute(this)
    },
    imgClass(spread: PageDtoWithUrl[]): string {
      const double = spread.length > 1
      switch (this.scale) {
        case ScaleType.WIDTH:
          return double ? 'img-double-fit-width' : 'img-fit-width'
        case ScaleType.WIDTH_SHRINK_ONLY:
          return double ? 'img-double-fit-width-shrink-only' : 'img-fit-width-shrink-only'
        case ScaleType.HEIGHT:
          return 'img-fit-height'
        case ScaleType.SCREEN:
          return double ? 'img-double-fit-screen' : 'img-fit-screen'
        default:
          return 'img-fit-original'
      }
    },
    eagerLoad(spreadIndex: number): boolean {
      return Math.abs(this.carouselPage - spreadIndex) <= LOAD_WINDOW
    },
    // 把即将翻到的页面提前放到屏幕外渲染，让图片提前解码，翻页时不闪烁
    // 只对预加载窗口内的页面生效，避免看过的所有页面都一直占用内存
    preRender(spreadIndex: number): boolean {
      const distance = Math.abs(this.carouselPage - spreadIndex)
      return distance > (this.animations ? 1 : 0) && distance <= LOAD_WINDOW
    },
    centerClick() {
      this.$emit('menu')
    },
    turnRight() {
      if (!this.vertical)
        this.flipDirection ? this.prev() : this.next()
    },
    turnLeft() {
      if (!this.vertical)
        this.flipDirection ? this.next() : this.prev()
    },
    verticalPrev() {
      if (this.vertical) this.prev()
    },
    verticalNext() {
      if (this.vertical) this.next()
    },
    prev() {
      this.$emit('turn')
      if (this.canPrev) {
        this.carouselPage--
        this.scrollToTop()
      } else {
        this.$emit('jump-previous')
      }
    },
    next() {
      this.$emit('turn')
      if (this.canNext) {
        this.carouselPage++
        this.scrollToTop()
      } else {
        this.$emit('jump-next')
      }
    },
    // 翻页后回到新页面的顶部（滚动发生在舞台内部，而不是整个网页）
    scrollToTop() {
      const stage = this.$el as HTMLElement
      stage.scrollTop = 0
      stage.scrollLeft = 0
    },
    toSpreadIndex(i: number): number {
      this.$debug('[toSpreadIndex]', `i:${i}`, `isDoublePages:${this.isDoublePages}`)
      if (this.spreads.length > 0) {
        if (this.isDoublePages) {
          for (let j = 0; j < this.spreads.length; j++) {
            for (let k = 0; k < this.spreads[j].length; k++) {
              if (this.spreads[j][k].number === i) {
                return j
              }
            }
          }
        } else {
          return i - 1
        }
      }
      return i - 1
    },
  },
})
</script>
<style scoped>
/*
 * 尺寸统一使用 --reader-vw / --reader-vh（定义在 DivinaReader.vue）：
 * iOS Safari 的 100vh 不随地址栏伸缩变化，会导致图片底部被遮挡；变量已换成 dvh 并扣除了安全区
 */
.full-height {
  height: 100%;
}

.reader-stage {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
}

/* 适应屏幕 / 适应高度：画面完全固定，不能上下拖动 */
.reader-stage--fixed {
  overflow: hidden;
}

/* 适应宽度 / 原始大小：只在舞台内滚动，滚到头不回弹 */
.reader-stage--scroll {
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}

.reader-stage--scroll::-webkit-scrollbar {
  display: none;
}

.img-fit-all {
  object-fit: contain;
  object-position: center;
}

.img-fit-width {
  width: var(--reader-vw, 100vw);
  min-height: var(--reader-vh, 100vh);
  align-self: flex-start;
}

.img-double-fit-width {
  width: calc(var(--reader-vw, 100vw) / 2);
  min-height: var(--reader-vh, 100vh);
  align-self: flex-start;
}

.img-fit-width-shrink-only {
  max-width: var(--reader-vw, 100vw);
  align-self: flex-start;
}

.img-double-fit-width-shrink-only {
  max-width: calc(var(--reader-vw, 100vw) / 2);
  align-self: flex-start;
}

.img-fit-original {
  width: auto;
  height: auto;
}

.img-fit-height {
  min-height: var(--reader-vh, 100vh);
  height: var(--reader-vh, 100vh);
}

.img-fit-screen {
  width: var(--reader-vw, 100vw);
  height: var(--reader-vh, 100vh);
}

.img-double-fit-screen {
  max-width: calc(var(--reader-vw, 100vw) / 2);
  height: var(--reader-vh, 100vh);
}

.pre-render {
  display: block !important;
  position: fixed;
  right: -1000vw;
  top: -1000vh;
}
</style>
