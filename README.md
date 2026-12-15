# 橙C诚 · CXC1344

个人网站的静态源码。主页介绍两个开源项目和像素蜂 Bix，另有 BotHive 与 Taste Engine 的独立展示页。默认简体中文，顶部可切换英文，主站字体、3D 模型、音效逻辑和 29 份交互样本均在本地。

## 运行和发布

解压后从含有 `index.html` 的目录启动静态服务器。

```bash
python3 -m http.server 3000 --bind 127.0.0.1
```

打开 <http://127.0.0.1:3000/>。也可以使用任意静态 HTTP 服务。网站不需要 npm 构建、数据库、后端账号或模型密钥。直接双击 HTML 时，部分浏览器会限制本地脚本、剪贴板和内嵌页面，推荐通过 HTTP 预览。

**GitHub Pages** 可将解压后的内容放在 `cxc1344.github.io` 仓库的 Pages 发布目录，使 `index.html`、`.nojekyll`、`assets/`、`css/` 和 `js/` 同级。若使用分支发布，在仓库的 **Settings → Pages** 中选择实际存放这些文件的分支和目录。保留已有的 `CNAME`、工作流、域名设置及其他无关文件。切换域名时请更新 `index.html` 的 `og:image` 绝对地址。样本路径为相对路径，不需要 URL 重写。

## 从哪里开始

| 入口 | 能做什么 |
| --- | --- |
| [首页](./index.html#top) | 点击 Bix 拆解，拖动旋转，切换线框、材质和全屏 |
| [项目](./index.html#projects) | 在网格和列表之间切换 |
| [BotHive](./index.html#bothive) | 体验手机演示、底栏拖动、六个场景和可暂停的轮播 |
| [场景](./index.html#caps) · [模拟终端](./index.html#sandbox) | 体验浏览器接管、审批、记忆追溯、玻璃透镜和模拟命令 |
| [Taste Engine](./index.html#taste) | 拖动风格转盘，打开样本的说明或直接试玩 |
| [风格展廊](./index.html#styles) · [安装流程](./index.html#flow) | 搜索和筛选 29 个样本，查看使用步骤和安装命令 |
| [物理动效](./index.html#motion) | 材质开关、连续换卡、长按复制、调节弹簧刚度与音高 |
| [经纬织场](./index.html#loom) | 切换平纹、斜纹和缎纹，拖动分隔线对比织法 |
| [声音合成](./index.html#sounds) | 试听四段 Web Audio 拟音。展廊中另有可演奏的合成器 |
| [设计解码器](./index.html#decoder) | 通过 84 条本地规则和 798 个触发词条匹配设计建议 |
| [下载与安装](./index.html#get) | APK、源码、发布记录、ZIP、ChatGPT 技能包与安装命令 |

路径使用 URL 片段，支持前进、后退和直接访问。原站的 `#top`、`#bothive`、`#taste`、`#loom`、`#get` 均已保留。用 `?lang=en#taste` 打开英文主站，用 `?lang=zh` 打开中文主站，`?lang=auto` 根据浏览器语言选择。切换语言和项目布局的偏好仅保存在当前浏览器。

## 操作提示

- 按 **⌘ K**、**Ctrl K** 或 **/** 打开命令面板。方向键选择，回车执行，Esc 关闭。也可点击页头的放大镜。
- 在 Bix 上按左右键转向，上下键俯仰，回车或空格拆解和组装，Home 复位。全屏后按“零件”逐个查看。拆解到 100% 后，点选可见零件即可放大。通过左右按钮、下拉列表或 Page Up / Page Down 切换零件，Esc 先回到整机。
- 在风格转盘上使用左右键、Home、End、回车，或直接滑动卡片。样本在内嵌页中运行，关闭时会卸载。短片由 29 个样本的真实预览图在浏览器内编排播放，可暂停、变速或跳入当前样本。
- 实验室的标签可用方向键切换。蓄力复制需按住 0.8 秒，提前松开即可取消。直接复制入口也在 Taste Engine 和下载区。剪贴板权限受限时会显示可手动选择的命令。
- 界面音效默认关闭。开启系统的“减少动态效果”后，自动旋转改为逐次旋转，转场和滚动切换会收敛，短片默认暂停。
- 推荐使用近期版本的浏览器。Bix 优先用 WebGL 2，在不支持硬件渲染时使用同一网格的 CPU 光栅化。若浏览器无法解码模型，将改用预渲染图片，独立零件视图不可用。禁用 JavaScript 时仍可阅读项目、访问样本文件和下载软件。

## 维护

| 文件 | 用途 |
| --- | --- |
| `index.html` | 页面结构、图标、中文正文、英文副本、版本号、外链与分享信息 |
| `css/studio.css`、`css/projects.css`、`css/lab.css` | 公共界面与 Bix、产品页、实验室样式 |
| `js/studio.js` | 导航、历史记录、语言、命令面板、复制和界面声音 |
| `js/bix.js`、`js/sculpture.js`、`js/raster.js` | 模型交互、网格解码、点选与 GPU / CPU 渲染 |
| `js/phone.js`、`js/physics.js` | 手机状态、场景联动、模拟终端及物理函数 |
| `js/gallery.js`、`js/worlds.js` | 风格转盘、展廊、样本信息和短片 |
| `js/lab.js`、`js/taste-loom.js` | 动效、拟音和织机 |
| `js/dictionary.js`、`js/rules.js` | 本地检索、原始触发词条及双语建议 |
| `assets/bix/`、`assets/work/` | 编码网格、材质预览、项目渲染图和分享图 |
| `assets/styles/`、`assets/shots/`、`assets/fonts/` | 原始交互样本、预览和本地字体 |
| `qa/`、`index.html.taste-proof.json` | Taste Engine 的浏览器交互验证条件，只用于开发验收 |

修改文案时同步修改 `data-en` 和 `data-aria-en`。改版本时全局查找旧版本号，同时核实仓库、发布资产名称和项目许可。若改动了规则、样本数量或次序，记得更新对应的计数、下载文案、快捷入口和验证条件。项目封面、社交分享图及中文字体子集可用独立制作包里的工具重新生成。

更换风格样本时，请同时更新 `assets/shots/` 的横版封面、`sm/` 的缩略图和 `portrait/` 的竖版封面。制作包中运行 `python qa/samples.py --export` 可批量导出。复制选好的图片后，从制作包目录运行 `python previews.py ../cxc1344.github.io`，同步 `js/worlds.js` 中用于首帧显示的 56 × 35 小图。网站运行时不依赖这些制作工具。

## 内容与许可

- [BotHive v0.9.1「水珠」](https://github.com/cxc1344/BotHive/releases/tag/v0.9.1) 面向 Android 8.0 及以上的 ARM64 设备，许可为 MIT。演示中的手机、Bot、浏览器、审批和终端均为本地交互模拟，不调用模型，不请求密钥，不写入手机文件，不执行终端命令。实际应用需要配置模型服务。PRoot 不是虚拟机，不能提供完整的系统隔离。
- [Taste Engine v5.5.0](https://github.com/cxc1344/taste-engine/tree/325f84e07a248b557e47c46db2dfaf101ee8674e) 的 29 份样本保留源码、原有语言和独立交互。解码器使用原始触发词与为网站整理的中英文建议，不上传访客输入。
- 项目资料的许可见 `assets/work/BotHive-LICENSE.txt` 和 `assets/styles/LICENSE.txt`。字体的 SIL OFL 1.1 许可与作者信息见 `assets/fonts/LICENSE-OFL.txt` 和 `assets/fonts/NOTICE.txt`。项目许可只对应各自的内容。

