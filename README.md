# Faze Music

Faze up 团队开发的网易云音乐 Web 客户端，基于 MIT 许可的 [YesPlayMusic](https://github.com/qier222/YesPlayMusic) 二次开发。

在线地址：https://felix-heinado-d8ghzqtdi21ba5dc5-1394246534.ap-shanghai.app.tcloudbase.com

首次用浏览器访问腾讯云测试域名时，会出现平台提示页；倒计时结束后点击“确定访问”进入。此提示来自 CloudBase，后续可绑定自己的域名。

主分支为 `main`，开发分支为 `codex/faze-music`。展示图和比赛邮件草稿见 `submission/`。

![作品展示](submission/showcase.png)

## 功能

- 完整接入 `@neteasecloudmusicapienhanced/api` 4.41.1，前后端同源部署。
- 搜索歌曲、推荐歌单、排行榜、歌手和专辑、播放队列、循环与随机播放。
- 网易云账号二维码登录；收藏、个人音乐库等功能需要账号。
- 沉浸播放页：封面在中央淡入后滑向左侧，右侧耳机轮廓随音乐律动，底部居中显示歌词；背景从实际封面取色。
- 歌名与歌手位于进度条两端，下方显示真实音频驱动的心跳式声波；可展开整曲波形，点击或左右方向键定位。
- 歌曲详情页：封面半透明铺底，原封面与当前歌词在左，曲风、专辑、语种、发行、BPM、乐器和制作信息在右；底部为每首歌独立保留听后记。可点击底部封面／歌名、歌曲列表的 ↗ 或沉浸页“歌曲详情”进入。歌评待提供文风样本后写入，不使用通用评价填充。
- 《ティミッドカレッジ》（3337781969）的 64 行日文歌词增加本地音频对齐时间轴，支持逐句跟随、点击定位与详情页同步，明确标注音频对齐。仅在歌曲 ID 与完整正文匹配时使用；正式 LRC/YRC 优先。其他缺少时间戳的歌曲仍显示可滚动正文。
- 真实 YRC 逐字高亮；没有逐字数据时使用普通 LRC；只有文本的歌词提供可滚动正文并标明无时间轴。双歌词接口互为备用，支持失败重试和窗口缩放后自动居中。减少动态效果的系统设置会跳过封面入场动画。
- 歌词卡片：选取 1–6 句，切换暖白／夜色主题，导出带封面、歌曲信息与 Faze 标识的 1080×1440 PNG。
- 音乐工作台：拖拽或箭头调整队列、本地歌单、歌名／歌手／专辑搜索、最近 200 首实际播放记录、JSON 备份导入导出。
- 网易云歌单页提供可见搜索栏，也能保存到本地工作台；搜索范围会注明为已加载曲目。
- 中文默认界面，适配电脑与手机浏览器。

歌曲可用范围由网易云返回的版权与账号权限决定；部分歌曲仅可试听。未配置跨平台解锁服务。律动和波形共用实际音源的 PCM 解码，律动低通滤除细碎波峰并保留较大起伏；受音源 CORS 和 24MB 文件上限限制，不支持时会提示。暂停时耳机与声波静止。本地歌单与历史保存在当前浏览器，备份仅包含歌曲元数据，不包含音频、账号凭据或登录状态。

## 本地运行

使用 Node.js 24（至少 22）：

```sh
npm ci --ignore-scripts
npm run build
npm start
```

打开 http://localhost:3001 。开发时先运行 `npm start`，再在另一个终端运行 `npm run dev`，访问 http://localhost:5173 。

```sh
npm test
```

十一项单元测试覆盖歌词与时间轴匹配、正式时间轴优先、歌曲资料来源、实际 FFT、备份校验与排序边界。浏览器验证涵盖真实播放与拖动进度、歌曲详情与手机布局；详细记录见 `submission/验证说明.md`。真实账号扫码授权、收藏和会员歌曲未代用户登录验证。

## 腾讯 CloudBase 部署

当前采用 HTTP 云函数，Web 和完整 API 由同一个 Node 服务提供，不依赖本机。准备好的上传目录会被 Git 忽略，账号凭据不写入仓库。

```powershell
npm run build
.\scripts\prepare-cloud-function.ps1 -EnvironmentId <你的环境ID>
tcb fn deploy faze-music-web --install-dependency false
```

`cloudbaserc.json` 配置上海地域、Nodejs24.11、HTTP 公开访问和根路径网关。部署到其他账号时修改环境 ID。Node22 以上的运行时需要本地装好依赖再上传，准备脚本会完成这一步。

也可使用 `Dockerfile` / `docker compose up --build`，服务监听 8080。`scripts/deploy-cloudbase.ps1` 为容器云托管方案，需要先开通对应资源；本次实际使用 HTTP 云函数。

## 来源与团队修改

上游 README 见 `README.upstream.md`；原 MIT 版权见 `LICENSE`；依赖及修改说明见 `THIRD_PARTY_NOTICES.md`。团队改动包括 Vite 迁移、统一 API 部署、沉浸播放与耳机律动、真实波形、逐字歌词、歌词卡片、本地工作台、Faze 品牌、响应式布局与接口兼容修复。上游完整客户端功能不声明为团队原创。

保留的 Electron 与旧构建相关文件属于上游参考，本仓库仅维护上述 Web/Vite/CloudBase 路径；GitHub Actions 运行 Node24 构建与测试，不发布 Electron 安装包。
