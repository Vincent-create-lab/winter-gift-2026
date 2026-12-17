#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$ROOT/gift-web"
RELEASE="$ROOT/冬日礼物网页-可定制版"
ZIP="$ROOT/冬日礼物-可定制版-v1.0.zip"

required=(index.html config.js 使用说明.html 开始定制.html 授权说明.txt THIRD_PARTY_LICENSES.txt preview.py 本地预览.command 本地预览.bat src vendor assets)
for item in "${required[@]}"; do
  [[ -e "$RELEASE/$item" ]] || { echo "缺少交付文件: $item" >&2; exit 1; }
done

for dir in src vendor; do
  diff -qr "$SOURCE/$dir" "$RELEASE/$dir" -x .DS_Store >/dev/null || {
    echo "源码与交付版不一致: $dir" >&2
    exit 1
  }
done
diff -qr "$SOURCE/assets" "$RELEASE/assets" -x .DS_Store >/dev/null || {
  echo "源码与交付版 assets 不一致" >&2
  exit 1
}
diff -q "$SOURCE/index.html" "$RELEASE/index.html" >/dev/null || {
  echo "源码与交付版不一致: index.html" >&2
  exit 1
}
diff -q "$SOURCE/config.js" "$RELEASE/config.js" >/dev/null || {
  echo "源码与交付版配置不一致: config.js" >&2
  exit 1
}

if find "$RELEASE" -type d -name .git -print -quit | grep -q .; then
  echo "交付目录包含 .git" >&2
  exit 1
fi
if find "$RELEASE/assets" -type f ! -name README.md ! -name .gitkeep -print -quit | grep -q .; then
  echo "交付 assets 含非默认素材，请检查是否包含买家照片或音乐" >&2
  exit 1
fi
if [[ -f "$ZIP" ]]; then
  if unzip -Z1 "$ZIP" | grep -Eq '(^|/)(\.git|小红书上架资料|DEPLOY_AND_CUSTOMIZE\.md)(/|$)'; then
    echo "ZIP 包含内部文件或仓库元数据" >&2
    exit 1
  fi
  if unzip -Z1 "$ZIP" | grep -Eq '(^|/)assets/(photos/[^.]|scarf\.|(bgm|bgm-christmas|bgm-birthday)\.)'; then
    echo "ZIP 含个性化素材，请确认没有买家照片或音乐" >&2
    exit 1
  fi
  echo "ZIP 文件检查通过；建议解压到临时目录后再人工检查页面和素材。"
else
  echo "未找到项目根目录 ZIP: $ZIP（跳过 ZIP 检查）"
fi

echo "交付版与源码一致；未发现 .git 或自带个性化素材。"
