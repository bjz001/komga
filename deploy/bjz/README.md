# bjz 分支：定制 webui 的部署说明

本分支只修改了前端 `komga-webui`（阅读器翻页体验优化），后端代码与上游完全一致。
所以部署时**不需要重新编译后端**：只把新的前端文件替换进官方镜像的 `application.jar`，再基于官方镜像构建一个定制镜像。

## 本分支相对上游的改动（P0）

- 可配置的点击翻页区域：L 型（手机默认）、左右分栏（平板/桌面默认）、四周边缘、关闭；支持反转，切换时显示热区预览
- 翻页时自动收起工具栏
- iOS Safari 适配：`100vh` 改为 `dvh`、阅读器内启用 `viewport-fit=cover` 并让工具栏避开安全区、禁止长按弹出系统菜单、禁用双击缩放带来的点击延迟
- 降低内存占用：分页模式只保留当前页前后各 2 个跨页的图片，条漫模式释放离开窗口的图片
- 翻页时对 URL 更新做防抖，避免 Safari 的 `history.replaceState` 频率限制
- 补充 PWA 相关 meta，方便在 iPhone 上“添加到主屏幕”后全屏阅读

## 部署步骤

> 前提：DSM 上已经在运行官方 Komga 容器（下面以 1.30.3 为例），且**官方镜像版本必须与本分支所基于的上游版本一致**。

1. **构建前端**（本机，需要 Node 22）：

   ```bash
   cd komga-webui
   npm ci
   npm run test:unit
   npm run build
   ```

2. **导出官方 jar 并备份镜像**（DSM，root）：

   ```bash
   docker tag "$(docker inspect --format '{{.Image}}' komga)" komga-official:1.30.3
   docker cp komga:/app/application.jar /volume3/docker/komga/build/application-official.jar
   ```

3. **生成替换了前端的 jar**（本机，Python 3）：

   ```bash
   python3 deploy/bjz/patch_jar.py application-official.jar komga-webui/dist application.jar
   ```

4. **构建定制镜像**（DSM，把 `application.jar` 和 `deploy/bjz/Dockerfile` 放到同一目录）：

   ```bash
   docker build --build-arg BASE_IMAGE=komga-official:1.30.3 -t komga-bjz:1.30.3-bjz-<日期> .
   ```

5. **切换镜像**：把 `compose.yaml` 中的 `image:` 改为上面的标签，然后执行 `docker-compose up -d`，并检查容器健康状态和日志。

## 回滚

把 `compose.yaml` 的 `image:` 改回 `komga-official:1.30.3`（或原来的官方镜像地址），再执行 `docker-compose up -d`。

## 升级上游版本

1. 把上游新版本合并到本分支（`git fetch upstream && git merge <新版本 tag>`）
2. 在 DSM 上拉取同版本的官方镜像，然后按上面的步骤重新执行一遍
