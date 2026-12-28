#!/usr/bin/env python3
"""
把本地构建好的 komga-webui（dist 目录）替换进官方镜像里的 application.jar。

官方镜像用 Spring Boot 的 `jarmode=tools extract --layers` 解压，前端静态资源位于
/app/application.jar 内的 public/ 目录。本脚本只替换或新增前端文件，后端 class 与依赖保持不变，
因此不需要在本地安装 JDK 或执行 Gradle 构建。

用法：
    python3 patch_jar.py <原始 application.jar> <komga-webui/dist 目录> <输出 jar>
"""
import os
import re
import sys
import zipfile

# 与 komga/build.gradle.kts 中 webuiCopyIndex 任务的过滤规则保持一致：
# 给 index.html 里的相对资源路径加上 Thymeleaf 的 th:src / th:href / th:content 属性，
# 这样部署在子路径（server.servlet.context-path）下时资源地址也正确
_INDEX_PATTERN = re.compile(r'((?:src|content|href)=")([\w]*/.*?)(")')


def _thymeleaf_line(line: str) -> str:
    def repl(m: re.Match) -> str:
        path = m.group(2) if m.group(2).startswith('/') else '/' + m.group(2)
        return m.group(0) + ' th:' + m.group(1) + '@{' + path + '}' + m.group(3)

    return _INDEX_PATTERN.sub(repl, line)


def thymeleaf_index(content: str) -> str:
    # Gradle 的 filter 按行处理，这里同样逐行替换并保留原有换行符
    return ''.join(_thymeleaf_line(line) for line in content.splitlines(keepends=True))


def collect_dist(dist_dir: str) -> dict:
    """返回 {jar 内路径: 文件内容}"""
    files = {}
    for root, _, names in os.walk(dist_dir):
        for name in names:
            full = os.path.join(root, name)
            rel = os.path.relpath(full, dist_dir).replace(os.sep, '/')
            with open(full, 'rb') as f:
                data = f.read()
            if rel == 'index.html':
                data = thymeleaf_index(data.decode('utf-8')).encode('utf-8')
            files['public/' + rel] = data
    return files


def patch(src_jar: str, dist_dir: str, out_jar: str) -> None:
    if not os.path.isfile(os.path.join(dist_dir, 'index.html')):
        sys.exit(f'找不到 {dist_dir}/index.html，请先执行 npm run build')

    new_files = collect_dist(dist_dir)
    with zipfile.ZipFile(src_jar) as src:
        if 'public/index.html' not in src.namelist():
            sys.exit('原始 jar 中没有 public/index.html，可能不是 Komga 的 application.jar')

        with zipfile.ZipFile(out_jar, 'w', compression=zipfile.ZIP_DEFLATED) as out:
            existing = set()
            # 先按原顺序复制原始条目（META-INF/MANIFEST.MF 保持在最前面），跳过将被替换的前端文件
            for info in src.infolist():
                if info.filename in new_files:
                    continue
                out.writestr(info, src.read(info.filename))
                existing.add(info.filename)

            # 补齐新文件所需的目录条目
            for path in sorted(new_files):
                parts = path.split('/')[:-1]
                for i in range(1, len(parts) + 1):
                    d = '/'.join(parts[:i]) + '/'
                    if d not in existing:
                        out.writestr(zipfile.ZipInfo(d), b'')
                        existing.add(d)

            # 写入新的前端文件。旧版本带 hash 的 js/css 文件保留在 jar 中，不影响使用
            for path in sorted(new_files):
                out.writestr(path, new_files[path], compress_type=zipfile.ZIP_DEFLATED)

    print(f'已替换/新增 {len(new_files)} 个前端文件 -> {out_jar}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    patch(sys.argv[1], sys.argv[2], sys.argv[3])
