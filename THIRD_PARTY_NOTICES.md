# 开源来源与修改

Heina Radio（原 Faze Music）由 heinado 在 [YesPlayMusic](https://github.com/qier222/YesPlayMusic) 的基础上二次开发，保留上游 MIT 许可和版权信息（见 LICENSE），不将上游代码声明为团队原创。

- YesPlayMusic：Copyright (c) 2020–2023 qier222，MIT。基础客户端、音乐库、搜索、歌单、播放、歌词和设置源于该项目。
- [NeteaseCloudMusicApiEnhanced/api-enhanced](https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced)：MIT，运行时依赖版本见 package-lock.json。完整网易云接口服务；原许可保留在依赖包 LICENSE。
- howler.js：MIT。音频播放。
- Vue 2、Vue Router、Vuex、Vite：MIT。界面与构建。
- [Discflow v2.0.7](https://github.com/JiAng10es/Discflow/releases/tag/v2.0.7)，作者 JiAng10es，采用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)。Heina Radio 参考其唱片与唱臂、双色玻璃控件、歌词对照和时间轴交互，使用 Vue、CSS 与现有播放器重新实现。发布版 EXE、截图、图标和源码未随 Heina Radio 分发。
- 本版本未集成 applemusic-like-lyrics 的 AGPL 源码。歌词视觉可作为设计参考，新增实现遵循本项目许可。
- 《ティミッドカレッジ》与《スピリチュアルペイン》的补充逐句时间戳由本机 stable-ts（MIT）和 OpenAI Whisper（MIT）离线对齐生成，标明音频对齐。模型与音频不打包、不提交仓库；歌词、封面及歌曲元数据权利归各自权利人。运行时不依赖对齐模型。
- 歌曲详情使用网易云实际歌曲、专辑与百科信息；不根据封面或歌曲名称猜测 BPM、曲风和乐器。公开乐评署名 heinado 并保留原文。

团队新增工作：迁移 Vite 与现代 Node、统一 Web/API 部署、Heina Radio 品牌与响应式界面、封面中央淡入并移至左侧的沉浸播放页、代码绘制的耳机轮廓与实际 PCM 低通音频律动、波形与定位、YRC 逐字歌词与无时间轴的文本歌词、歌词 PNG 卡片、本地歌单工作台、队列排序、播放历史和元数据备份、接口兼容修复、运行验证与 CloudBase 部署材料。耳机由 Canvas/SVG 路径绘制，未打包参考视频及其中的图片、音频。以实际提交的代码和验证记录为准。
