# 基于官方 Komga 镜像，只替换前端（komga-webui）的定制镜像
# application.jar 由 patch_jar.py 生成，后端代码与官方镜像完全一致
#
# BASE_IMAGE 必须与生成 application.jar 时使用的官方镜像版本一致，
# 否则后端依赖（/app/lib）与 jar 不匹配
ARG BASE_IMAGE=gotson/komga:1.30.3
FROM ${BASE_IMAGE}

COPY application.jar /app/application.jar

LABEL org.opencontainers.image.source="https://github.com/bjz001/komga" \
      org.opencontainers.image.description="Komga 官方镜像 + 针对 iOS Safari 优化翻页体验的 webui"
