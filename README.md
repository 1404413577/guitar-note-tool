# 吉他学习笔记

一个面向吉他练习与乐理整理的本地优先笔记工具。项目使用 Vue 3 构建，将 Markdown 编辑、交互式吉他指板、基础乐理分析和笔记导入导出整合在一个桌面端网页界面中。

笔记默认保存在当前浏览器的 IndexedDB 中，不依赖后端服务，也不会主动上传内容。

## 功能

- 创建、编辑和删除笔记，内容在停止输入约 500 ms 后自动保存
- 显示正在保存、已保存和保存失败状态，失败后可手动重试
- 使用 Markdown 编写内容，支持实时预览、图片、表格、代码块等常用语法
- 按“练习笔记”和“乐理知识”分类，并支持自定义标签
- 按标题、标签或正文搜索笔记
- 拖动侧边栏边缘调整列表宽度
- 在 Markdown 中插入交互式吉他指板
- 点击指板格位添加标记，并设置圆形/方形及多种颜色
- 点击格位播放由 Web Audio API 合成的参考音
- 根据已标记音符推测可能的音名、和弦与音阶
- 在 Markdown 中插入由 alphaTab 渲染的 AlphaTex 曲谱
- 支持浅色、深色和跟随系统三种主题
- 单篇导出为 Markdown 或 PDF
- 全部笔记导出为 Markdown ZIP 或合并 PDF
- 从 `.md` 文件或包含 Markdown 文件的 `.zip` 压缩包导入笔记
- 上传图片时自动压缩，并以内嵌 Base64 数据保存到笔记中

## 技术栈

| 类别 | 技术 |
| --- | --- |
| 前端框架 | Vue 3、Vue Router |
| 构建工具 | Vite 5 |
| 状态管理 | Pinia |
| UI 组件 | Element Plus |
| Markdown | md-editor-v3 |
| 本地存储 | localForage / IndexedDB |
| 导入导出 | JSZip、FileSaver.js、html2canvas、jsPDF |
| 音频 | Web Audio API |
| 曲谱渲染 | alphaTab |

## 快速开始

### 环境要求

- Node.js 18+
- npm 9+（也可使用与 `package-lock.json` 兼容的更新版本）
- 支持 IndexedDB、Web Audio API 和 Web Components 的现代浏览器

### 安装与运行

```bash
npm install
npm run dev
```

开发服务器默认运行在 <http://localhost:3000>，Vite 会尝试自动打开浏览器。

### 构建与预览

```bash
npm run build
npm run preview
```

生产文件输出到 `dist/` 目录。

## 使用说明

### 笔记管理

1. 点击左上角“新建”创建笔记。
2. 在编辑区填写标题，选择分类并添加标签。
3. 在 Markdown 编辑器中记录练习内容；标题和正文输入会自动保存，分类和标签修改会立即保存。
4. 使用左侧搜索框检索标题、标签和正文，或按分类筛选。
5. 将鼠标移到笔记条目上，可使用删除按钮移除笔记。

删除操作不可撤销。重要内容建议定期导出备份。

### 交互式指板

点击编辑器工具栏中的“插入指板”，应用会插入一个 `fretboard` 代码块：

````markdown
```fretboard
e |---|---|---|---|---|---|---|---|---|---|---|---|
B |---|---|---|---|---|---|---|---|---|---|---|---|
G |---|---|---|---|---|---|---|---|---|---|---|---|
D |---|---|---|---|---|---|---|---|---|---|---|---|
A |---|---|---|---|---|---|---|---|---|---|---|---|
E |---|---|---|---|---|---|---|---|---|---|---|---|
```
````

每一行代表一根弦，每个由 `|` 分隔的单元格代表一个品格。可直接编辑标记，也可以在预览区点击格位，通过弹窗设置标记内容、形状和颜色。

标记格式如下：

| 写法 | 效果 |
| --- | --- |
| `1` | 主色圆形标记，文字为 `1` |
| `(b3)` | 主色圆形标记，文字为 `b3` |
| `[A]` | 主色方形标记，文字为 `A` |
| `R(1)` | 红色圆形标记 |
| `B[5]` | 蓝色方形标记 |

颜色前缀支持 `R`（红）、`B`（蓝）、`G`（绿）、`Y`（黄）和 `P`（紫）。当前乐理分析基于标准调弦和音高集合进行启发式匹配，结果适合作为练习参考，不等同于完整的和声分析。

### AlphaTex 曲谱

点击编辑器工具栏中的“插入曲谱”，或手动加入 `alphatex` 代码块：

````markdown
```alphatex
\title "练习片段"
\tempo 80
.
:4 0.6 2.5 2.4 | 0.6 3.5 2.4
```
````

曲谱进入预览视口后才会加载 alphaTab 和 Bravura 字体，不使用曲谱功能时不会进入首屏执行路径。当前版本提供静态标准谱/六线谱渲染，播放、变速和小节循环尚未接入。

### 导入与导出

单篇 Markdown 导出文件会带有以下 Frontmatter：

```yaml
---
title: 示例笔记
category: 练习笔记
tags: [音阶, 技巧]
date: 2026/7/26 12:00:00
---
```

- 单篇导入支持 `.md`；若没有 Frontmatter，会尝试使用首行一级标题作为标题
- 批量导入支持 `.zip`，程序会读取其中所有 `.md` 文件
- 全量 Markdown 导出会生成包含多篇 `.md` 的 ZIP 文件
- PDF 通过浏览器截图生成；单篇导出前应确保编辑器预览区处于显示状态

## 数据存储

数据保存在浏览器 IndexedDB 的以下位置：

- 数据库：`guitar_learning_tool`
- Store：`notes_collection`
- Key：`guitar_learning_notes_data`

应用会尝试从同名 `localStorage` Key 迁移旧数据。清除站点数据、更换浏览器或更换域名/端口都可能导致原有笔记不可见。图片以 Base64 形式随正文存储，较多或较大的图片会明显增加浏览器存储占用。

## 项目结构

```text
guitar-note-tool/
├─ public/                     # favicon 等静态资源
├─ src/
│  ├─ api/storage.js          # IndexedDB 读写及旧数据迁移
│  ├─ assets/styles/          # Element Plus 主题变量
│  ├─ components/
│  │  ├─ common/              # 侧边栏、搜索、导入导出入口
│  │  ├─ editor/              # Markdown 编辑器与交互式指板
│  │  ├─ notes/               # 笔记列表和卡片
│  │  ├─ export/              # 按需加载的全量 PDF 渲染
│  │  └─ preview/             # alphaTab 曲谱渲染组件和 Web Component
│  ├─ router/                 # 路由配置
│  ├─ stores/                 # 笔记和 UI 状态
│  ├─ utils/                  # 音频、乐理、导入导出、alphaTab 封装
│  ├─ views/home-page.vue     # 主页面布局
│  ├─ App.vue
│  └─ main.js
├─ index.html
├─ package.json
└─ vite.config.js
```

## npm 脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 构建生产版本 |
| `npm run preview` | 本地预览生产构建 |
| `npm run test` | 运行 Vitest 单元测试 |
| `npm run test:watch` | 以监听模式运行单元测试 |

## 当前限制

- 应用目前没有后端、账号系统或跨设备同步能力
- 指板识别只覆盖有限的常见和弦与音阶，复杂和弦、转位及调式可能出现多个候选或无法识别
- alphaTab 当前只提供静态曲谱渲染，尚未接入播放器、SoundFont、变速和循环
- PDF 本质上是 DOM 截图分页，超长内容可能在段落或图片中间分页
- 笔记仍作为一个数组写入同一个 IndexedDB Key，大量 Base64 图片会增加保存开销
- 已配置核心 Vitest 测试，但尚未配置 ESLint、格式化和完整端到端测试

## 后续开发建议

1. 将 IndexedDB 升级为按笔记、资产和设置分表的版本化结构。
2. 将 Base64 图片迁移为独立 Blob 资产并增加存储空间提示。
3. 为 alphaTab 增加播放、变速、节拍器和小节循环。
4. 继续推进 Element Plus 样式按需加载并建立包体预算。
5. 补充数据迁移、组件和 Playwright 端到端测试。
