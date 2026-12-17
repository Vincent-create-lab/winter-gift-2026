#!/bin/bash
# 双击运行：启动本地预览并打开定制工坊。
cd "$(dirname "$0")" || exit 1

if ! command -v python3 >/dev/null 2>&1; then
  echo "没有找到 python3。请先安装 Python 3：https://www.python.org/downloads/"
  echo "安装后再双击本文件。"
  read -r -p "按回车退出…" _
  exit 1
fi

exec python3 "./preview.py"
