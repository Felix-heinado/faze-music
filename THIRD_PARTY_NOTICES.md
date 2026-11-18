# 开源来源与修改

Faze Music 是 Faze up 团队基于 [YesPlayMusic](https://github.com/qier222/YesPlayMusic) 的二次开发，保留上游 MIT 许可和版权信息（见 LICENSE），不将上游代码声明为团队原创。

- YesPlayMusic：Copyright (c) 2020–2023 qier222，MIT。基础客户端、音乐库、搜索、歌单、播放、歌词和设置源于该项目。
- [NeteaseCloudMusicApiEnhanced/api-enhanced](https://github.com/NeteaseCloudMusicApiEnhanced/api-enhanced)：MIT，运行时依赖版本见 package-lock.json。完整网易云接口服务；原许可保留在依赖包 LICENSE。
- howler.js：MIT。音频播放。
- Vue 2、Vue Router、Vuex、Vite：MIT。界面与构建。
- 本版本未集成 applemusic-like-lyrics 的 AGPL 源码。歌词视觉可作为设计参考，新增实现遵循本项目许可。

团队新增工作：迁移 Vite 与现代 Node、统一 Web/API 部署、Faze 品牌与响应式界面、封面中央淡入并移至左侧的沉浸播放页、代码绘制的耳机轮廓与实际 PCM 低通音频律动、波形与定位、YRC 逐字歌词与无时间轴的文本歌词、歌词 PNG 卡片、本地歌单工作台、队列排序、播放历史和元数据备份、接口兼容修复、运行验证与 CloudBase 部署材料。耳机由 Canvas/SVG 路径绘制，未打包参考视频及其中的图片、音频。以实际提交的代码和验证记录为准。
