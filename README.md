# 冬日礼物网页 · Winter Gift 2026

一份可定制的 3D 手势交互与 AR 围巾试戴冬日礼物网页作品（生日 + 圣诞双主题），包含完整 Web 作品、零代码可视化定制工坊、单文件早期原型、实现方案与上架交付资料。

- **在线体验（GitHub Pages）**：<https://vincent-create-lab.github.io/winter-gift-2026/>
- **可视化定制工坊**：<https://vincent-create-lab.github.io/winter-gift-2026/%E5%BC%80%E5%A7%8B%E5%AE%9A%E5%88%B6.html>
- **可定制版安装包下载**：见 [Releases (`v1.0`)](https://github.com/Vincent-create-lab/winter-gift-2026/releases/tag/v1.0) 中的 `冬日礼物-可定制版-v1.0.zip`
- **项目进度记录**：详见 [PROGRESS.md](./PROGRESS.md)

---

## 项目亮点

1. **六幕沉浸式礼物旅程**：开场雪橇来信 → 3D 粒子圣诞树（照片挂树 + 手势旋转/散开/聚焦）→ 羊绒围巾展示与 AR 实时试戴 → 许愿吹蜡烛（麦克风检测）→ 拆礼物与逐字信件。
2. **手势 & 触摸双通道交互**：基于 Three.js + MediaPipe Hand/Face Landmarker，支持摄像头手势识别与移动端触摸/点击备用操作，所有画面均在浏览器本地处理。
3. **双轨背景音乐平滑淡入淡出**：内置圣诞 / 生日双主题八音盒程序化音频，同时支持替换为自定义 MP3/M4A/WAV。
4. **零代码定制工坊（`开始定制.html`）**：无需写代码即可修改称呼、落款、照片、围巾面料、铭文、信件与音乐，支持直接写入本地目录或导出配置包。

---

## 目录结构

```text
winter-gift-2026/
├── index.html                  # 礼物网页主入口（GitHub Pages 首页）
├── config.js                   # 个性化内容配置（文案、照片、围巾、音乐）
├── 开始定制.html                # 零代码可视化定制工坊入口
├── 使用说明.html                # 买家/使用者图文操作说明
├── customizer/                 # 定制工坊前端源码（app.js / style.css）
├── src/                        # 核心 3D 场景、手势、音频与照片存储模块
│   ├── main.js                 # 主流程与六幕状态机
│   ├── media.js                # 摄像头、麦克风与 MediaPipe 封装
│   ├── audio.js                # 双轨音乐与程序化八音盒音频
│   ├── textures.js             # 羊绒格纹、相框与文字纹理生成
│   ├── photoStore.js           # IndexedDB 本地照片持久化
│   └── three/                  # santa.js / tree.js / scarf.js / wish.js / gift.js
├── vendor/                     # 离线依赖（Three.js + MediaPipe WASM & 模型）
├── assets/                     # 自定义素材放置目录（photos / scarf / bgm）
├── preview.py                  # 本地 HTTP 预览服务脚本
├── 本地预览.command             # macOS 一键本地预览启动器
├── 本地预览.bat                 # Windows 一键本地预览启动器
├── 授权说明.txt                 # 作品使用授权说明
├── THIRD_PARTY_LICENSES.txt    # 第三方开源许可声明
├── prototype/                  # 早期单文件原型（圣诞树.html / 圣诞树Ai代码.txt）
├── docs/                       # 项目设计文档与上架交付资料
│   ├── 实现方案.md              # 架构设计与逐幕实现方案
│   └── 小红书上架资料/          # 上架与交付指南、笔记文案、接单 SOP 与验收清单
├── scripts/                    # 发布一致性校验脚本（check-release.sh）
├── PROGRESS.md                 # 项目阶段进度与里程碑记录
└── README.md                   # 项目总览
```

---

## 本地运行

需要 Python 3 环境：

- **macOS**：双击 `本地预览.command`，或在终端执行 `python3 preview.py`
- **Windows**：双击 `本地预览.bat`，或在命令行执行 `python preview.py`

启动后浏览器会自动打开定制工坊（`http://127.0.0.1:8080/开始定制.html`），完整礼物预览地址为 `http://127.0.0.1:8080/index.html`。

> 提示：浏览器要求在 `HTTPS` 或 `http://127.0.0.1`（localhost）环境下才允许调用摄像头与麦克风。

---

## 版本发布

- **`v1.0`（2026-12-15）**：首个完整可交付版本，包含可定制版离线打包压缩包 `冬日礼物-可定制版-v1.0.zip`（见 GitHub Release）。
