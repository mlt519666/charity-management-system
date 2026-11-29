# LINK公益 · 星河互动演示版

## 三端操作说明与账号恢复

- 三个角色均从首页的「身份」选择登录。可选择记住此设备，14 天内恢复登录，退出或重置密码会撤销相应的免登录凭据。普通用户注册后可进入河岸。组织方须先匹配启用且有效的机构资质清单，再由平台审核开户。若被驳回，可在注册界面用原账号和信用代码补交。 [资质清单操作说明](docs/organization-registration-workbook.md)
- 已登录的系统管理员可在「用户与规则 → 平台开户清单」填写工号、自定登记码、岗位和有效期。工号使用 2 至 40 位字母、数字、横线或下划线，忽略字母大小写。登记码使用 12 至 128 个字符，区分大小写。把两项私下交给注册人，注册时选择「平台人员」。工号和登记码都匹配且条目可用时才能开户，岗位按清单分配。用过的条目会显示绑定账号，未注册的条目可重设，仍可用的登记码可撤销。登记码只保存加盐哈希。
- 「用户与规则」下的平台开户清单与组织方注册资料各有一套 Excel 模板、逐行预览、确认保存和导出。操作见 [平台开户清单](docs/staff-registration-workbook.md) 和 [组织方注册资料](docs/organization-registration-workbook.md)。
- 组织项目审核通过并公开募捐后安排星河大舞台演出。可用方向键或点击桥面，手动往返两岸。扩建观众席会按入座人数增加后排，入座时小猪缩小，离座后恢复。普通用户也可走侧坡道上台，选择唱歌、跳舞或杂技。节目轮换时从八首原创合成曲中为场次抽选曲目。观演免费，入座观众可在演出结束后领取 1–100 点成长值，每场一次。
- 收到场次分享链接后，用普通用户账号登录或注册即可回到对应节目单。参见 [云端舞台试玩说明](docs/cloud-stage-playtest.md)。
- 系统管理员或资质与舞台管理员可以上传 MP3、WAV 或 Ogg，作为之后发布场次的自定义配乐。观众点击开启音乐后，播放器按演出的时间对齐。 [舞台音乐操作说明](docs/cloud-stage-playtest.md#自定义舞台音乐)
- 如已领取部署管理员签发的一次性初始化登记码，注册时勾选相应选项。该入口用于初始化，签发后 24 小时内可使用一次。Compose 项目可运行 `bash deploy/create-staff-code.sh SYSTEM_ADMIN` 签发初始化码。组织方请选择「组织方」，填报统一社会信用代码和资质信息后等待审核。
- 系统管理员通过「用户与规则」签发一次性密码恢复码，用户在统一入口的「忘记密码」填写账号、恢复码和新密码。新签发的恢复码有效期 24 小时。重置成功后旧登录会话失效，签发操作记入审计。
- 「募集看板」出现超募时可执行「退回超募金额」。系统优先退回时间较晚的捐赠，仅处理超出目标的部分。财务账本可核对退款，用户在「捐赠记录」查看附有金额、项目、机构和时间的感谢信。
- 两个或更多用户开启在线可见和互动，走到同一段河岸。一人点击「发起共舞」，其余人点击「加入共舞」。一场约 32 秒，音响播放原创打歌舞节奏，灯光与动作跟拍。中途加入会从同一段节拍开始。参与者可以边舞边走，松开方向键后也可跟随发起者。
- 登录后可在家园和隐私设置一键复制小猪编号，如 `P20261128-0042`。编号由字母 P、北京时间的注册日期和全站流水号组成，已有账号也会补发，编号长期保持。隐私设置可生成一次性恢复码，忘记密码时从登录页使用恢复码设置新密码。账号密码最少 8 个字符。
- 「附近小猪 → 我的好友」显示离线、在线但不在附近、在线且在附近。在线按对方公开在线并在最近 15 秒内更新河岸位置判断。双方开启互动并走近后即可邀请。发起方能看到等待回应、对方接受、婉拒或超时，且可在等待时撤回。邀请有效期 60 秒，接受后双方可在河岸右上角查看共舞倒计时。
- 「附近小猪」把搜索、好友和互动记录分别展示。搜索输入框独占一行，「搜索」和「查看互动日志」并排。统一入口的登录、注册与找回密码使用居中的单列表单。
- 组织方操作说明介绍募集看板、机构认证、项目草稿、双人上架、进展和结项。
- 平台后台操作说明介绍审核、财务、内容、运营、用户规则和审计。拥有用户管理权限的管理员可查看账号名、用户 ID 和状态。密码以带盐哈希保存。
- 未成年账号可自行选择公开在线和互动，单笔模拟捐赠最高 100 元。捐赠前可核对金额、时间、项目和组织方。用户查看退款结果，平台财务处理退款。
- 在「附近小猪」按完整小猪编号或用户名片段查找选择公开的用户，可将其添加至个人好友名单。双方可查看最近 50 条互动记录，共舞加入会留在参与者和发起者的日志中。公开河灯和评论经基础辱骂词检查后直接发布，平台内容审核可隐藏河灯或评论。

2026-11-28 已实际测试非标准端口 8081：云端网关发布 8081:80，服务器内三端页面和完整业务回归通过；用户确认安全组放行后，本机与 GitHub 独立外网节点连接 8.134.14.88:8081 仍超时，尚不能作为可分享入口。[独立测试记录](https://github.com/mlt519666/charity-management-system/actions/runs/46117814031)。当前继续使用下方已验证的云端 HTTPS 演示入口。端口号不决定备案要求。

固定域名、备案办理、命名隧道模板和公网 80 端口的已验证排障记录见 [长期访问指南](deploy/STABLE-ACCESS.md)。当前临时 HTTPS 链接已经验收，但尚未配置可保证进程重启后地址不变的正式域名。

## 在线浏览

### 阿里云完整功能部署

完整 Java + MySQL 版本已部署到 Ubuntu 22.04、2 核、4 GiB 的 ECS。服务位于 /opt/link-charity，使用独立的 link-charity 容器项目和数据卷。现有服务器应用与数据库分别运行。

完整后端的临时 HTTPS 入口为 [用户端](https://adipex-geographic-businesses-racks.trycloudflare.com/)、[组织方](https://adipex-geographic-businesses-racks.trycloudflare.com/org/) 和 [平台后台](https://adipex-geographic-businesses-racks.trycloudflare.com/admin/)。页面已从外网验证返回 HTTP 200。三个端共用云端 Java 与 MySQL 服务，数据库保存到 ECS 独立数据卷。

2026-11-28 已通过实际 HTTPS 公网入口完成完整自动业务回归，包括三端页面资源、演示身份与权限、送审及双人上架、模拟捐赠与部分和全额退款、票据与对账、进展及结项审核、公示可见性、隐私、内容审核、工单、小猪互动、喂养和衣柜。另从开发电脑经外网验证了用户、组织方和平台的同源登录与数据接口。所有交易为模拟数据。

公网 IP 的 TCP 80 访问仍有云侧链路问题。当前分享入口改为云服务器上的官方 cloudflare/cloudflared 容器主动建立的 HTTPS 隧道。容器名 link-charity-cloudflare，采用 restart unless-stopped。原 localhost.run 通道仅保留为备用。配套 link-charity-public-proxy 容器只监听服务器环回地址，校验同源请求后转发至应用。此入口无需本机电脑开机。Cloudflare Quick Tunnel 地址在容器进程持续运行期间使用；容器重建或进程重启后可能变化，不能视为永久域名。使用 docker logs link-charity-cloudflare 查看当前地址。长期固定域名需另行配置。

代理实现见 [deploy/public-proxy.mjs](deploy/public-proxy.mjs)，systemd 服务见 [deploy/link-charity-tunnel.service](deploy/link-charity-tunnel.service)。查看运行状态可使用 systemctl status link-charity-tunnel 和 docker ps。关闭分享入口可执行 systemctl stop link-charity-tunnel，应用和数据库继续在服务器保存。

MySQL 8.4 内存上限 640 MiB，Java 21 容器上限 896 MiB，网页网关上限 64 MiB。数据库连接由独立随机凭据保护，凭据仅保存在服务器 /opt/link-charity/.env。数据库没有新增公网端口。容器配置为故障和服务器重启后自动启动。

服务器运行模拟交易，用户可注册独立测试账号。新版公开部署通过 `CHARITY_DEMO_ENABLED=false` 关闭免凭证演示身份。组织方和平台人员使用各自已审核或登记的账号登录。公开链接供受邀测试者使用。

资源适配配置见 [compose.ecs.yaml](compose.ecs.yaml)，网页代理配置见 [deploy/nginx.conf](deploy/nginx.conf)。服务器采用预先编译并包含三端页面的 JAR，避免与已有应用争用构建内存。

打开 [LINK公益在线交互演示](https://mlt519666.github.io/link-charity-demo/) 即可体验，无需下载或连接主机内网。顶部可切换用户端、组织方和平台后台。

GitHub Pages 版本展示动态河流、小猪移动和喂养、模拟捐赠与退款、心愿保存及两个后台的星空场景和模块入口。体验数据保存在当前浏览器，后台展示界面交互。完整的跨用户审核、权限管理和财务账本使用下方 Java + MySQL 版本。

公开演示构建产物位于 [link-charity-demo](https://github.com/mlt519666/link-charity-demo)，完整项目源码保存在原私有仓库。更新静态演示时设置 VITE_PAGES_DEMO=true，运行 pnpm --filter @charity/web build --base=/link-charity-demo/，发布 apps/web/dist 到演示仓库 main 分支根目录。

这是面向验收的本地演示工程。用户端、组织工作台和平台工作台通过同一个入口访问，使用 Java 21、Spring Boot 4.0、Vue 3、TypeScript、MySQL 8.4 LTS 和 Flyway。数据库初始化时自动加载演示数据。

## 三端与业务流程

```mermaid
flowchart LR
  U[用户端 · 星河与小猪] --> D[爱心箱模拟捐赠]
  D --> R[部分退款与全额退款]
  R --> F[平台财务 · 账本与对账]
  O[组织方 · 项目草稿] --> A[运营审核]
  A --> B[第二人确认上架]
  B --> U
  O --> P[进展与结项审核]
  P --> G[用户端公示]
```

| 端 | 可体验内容 |
| --- | --- |
| 用户端 | 动态河流、游鱼、项目星星、NPC 与真人小猪、碰鼻子、喂养成长、衣柜、许愿树和河灯 |
| 组织方 | 星空流星、手绘标题、悬挂竖牌、机构认证、项目草稿、募集看板、进展与结项 |
| 平台后台 | 双人上架、财务退款与对账、票据、内容审核、服务工单、用户与成长规则、审计 |

## 局域网共享

在同一 Wi-Fi 或有线内网中，让一台电脑运行服务，其他电脑和手机使用浏览器访问这台主机的 IPv4。Windows 可运行 ipconfig 查看无线或以太网适配器的 IPv4，例如 192.168.1.50。

在项目目录的 PowerShell 中运行以下命令，把示例 IP 换成主机实际 IP。

```powershell
$env:CHARITY_LAN_IP = '192.168.1.50'
docker compose -f compose.yaml -f compose.lan.yaml up --build -d --wait
```

其他设备打开 http://192.168.1.50:8088/，组织方和平台分别位于 /org/ 和 /admin/。主机仍可使用 http://127.0.0.1:8088/。主机需要保持运行，参与者需要能互相访问的内网，访客 Wi-Fi 的设备隔离可能阻止连接。

Windows 防火墙阻止访问时，在管理员 PowerShell 中添加仅允许本地子网的规则。

```powershell
New-NetFirewallRule -DisplayName 'LINK公益内网演示' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8088 -RemoteAddress LocalSubnet -Profile Private
```

共享环境包含可切换演示身份的后台，适合邀请可信测试者使用虚构数据体验。每人注册独立测试账号，可以查看多人小猪互动。此配置增加指定内网地址的绑定，MySQL 通过容器内部网络连接。

恢复仅本机启动时运行以下命令。

```sh
docker compose up -d --wait
```

端口绑定方式可参阅 [Docker 官方文档](https://docs.docker.com/engine/network/port-publishing/)，防火墙参数可参阅 [Microsoft 官方文档](https://learn.microsoft.com/en-us/powershell/module/netsecurity/new-netfirewallrule)。

## 下载完整交付包

在 GitHub 的 Actions 页面打开最新成功的 Preview integration，下载 Artifacts 中的 link-charity 包。包内包含源码与 Compose 压缩包、集成三端静态资源的 Java JAR 和 SHA256SUMS 校验文件。解压源码压缩包后，按下方的 Docker 命令启动即可，首次启动需要联网下载构建依赖。

运行环境采用 Docker Desktop 的 Linux 容器或 Linux Docker Engine。JAR 单独运行需要 JDK 21 及可访问的 MySQL 8.4，连接配置见开发与验证部分。数据库卷保存本机测试记录，新电脑首次运行自动创建演示数据。

## 下载后启动

Windows 或 macOS 使用 Docker Desktop 的 Linux 容器。Linux 使用 Docker Engine 和 Compose 插件。首次构建需要访问容器镜像仓库、npm 与 Maven 仓库。

在包含 `compose.yaml` 的目录运行：

```sh
docker compose up --build -d --wait
```

| 入口 | 地址 |
| --- | --- |
| 用户端 | [http://127.0.0.1:8088/](http://127.0.0.1:8088/) |
| 组织方 | [http://127.0.0.1:8088/org/](http://127.0.0.1:8088/org/) |
| 平台 | [http://127.0.0.1:8088/admin/](http://127.0.0.1:8088/admin/) |
| 健康检查 | [http://127.0.0.1:8088/api/v1/health](http://127.0.0.1:8088/api/v1/health) |

用户端可以点「进入演示用户」，也可以创建本地测试账号。组织方自动进入演示机构。平台端的身份选择器可以切换系统管理员、运营审核、财务与审计只读。演示身份、模拟渠道和种子数据由 `local` 配置启用，Compose 仅在本机环回地址发布应用端口。

用户端的星河是实时 WebGL 2 场景。纵向河道随探索生成河段，选择沿河站点可让小猪走到附近。点房子、岸边明灯、天空的项目星星、爱心箱、许愿树、河灯、小船或河源的两块石头可打开对应内容。点河岸可走动，点小猪可互动，手机上可以长按方向按钮连续走动。暂停场景时仍可打开功能。

河段会生成游鱼和自然装饰，靠近功能地标时会浮现名称。在青玉石开启「公开在线小猪、昵称和成长值」，可与同时在线的公开玩家见面。两人开启互动后，点对方的小猪可碰碰鼻尖或一起跳。

附近缺少在线玩家时，NPC 会在各自的河段巡游。打开「附近小猪」或点场景里的小猪，可查看正面肖像。走到近处后会显示互动选项。「小猪家园」里的衣柜可试穿披风、绒马甲及同色系绒帽。每累计 100 点成长值可兑换一套，兑换额度会扣减，成长值会保留。

组织方和平台后台使用同一套星空、流星流苏和悬挂木牌。点击木牌可展开模块，系统的减少动态效果偏好也会应用到星空和木牌。

许愿和放河灯可选择署名与公开状态。公开内容需通过平台审核，私密内容只保存在提交者的记录中。审核通过的河灯会出现在水面，点击可阅读。提交心愿会放飞萤火虫，提交河灯会播放入水动画。

在「小猪家园」投递免费爱心可领取当天的饲料。喂养成功后，3D 小猪会低头进食，饲料余额、成长值和当前阶段同步更新。「成长规则与喂养记录」可查看已保存的结果。

```sh
docker compose ps
docker compose logs app
docker compose stop
```

停止时会保留 MySQL 数据卷。端口冲突时，在项目根目录创建 `.env` 并设置 `CHARITY_PORT=8098`，然后将上面地址的端口统一改为 8098。MySQL 在 Compose 内部访问，无需占用主机的 3306 端口。

## 验收路径

1. 在用户端进入演示账号。展开「查看项目详情与公示」。勾选同步，模拟捐赠 50 元，待确认后申请票据。
2. 切到平台端的财务身份，在「财务与票据」开具演示票据，并对同一笔捐赠依次处理 20 元部分退款和 30 元剩余退款。回到用户端查看净额及票据作废状态。
3. 在组织端提交资质材料编号供平台审核。新建项目、填写备案和预算并送审。在平台先用运营审核通过，再切换系统管理员确认上架。回到用户端刷新项目列表。组织端可再提交进展及结项，审核通过后可在用户端按发布时间查看历史公示。结项后，新捐赠和结项前未确认的模拟支付都会被拦截。
4. 新建按份募集项目时，募集目标应等于每份金额乘以总份数。支付按整份确认。满额后停收，整份退款会释放余量。
5. 在用户端开启广场互动，提交许愿或河灯。平台发布后回到广场刷新，体验点赞和举报。在平台结单后，从用户端查看处理结果。爱心箱使用独立的模拟项目。
6. 投递免费爱心并喂养，查看成长值及喂养记录。捐赠与退款影响财务净额，成长值按免费喂养规则计算。可切换审计身份查看操作记录和验证写入权限。

## 开发与验证

前端开发需要 Node.js 24 和 pnpm 11.25。后端开发需要 JDK 21 和 Maven 3.9，并连接您为项目单独创建的 `charity` MySQL 库。默认账号 `charity` 和密码 `charity_local` 仅用于本机开发。如需连接其他实例，可设置 `CHARITY_JDBC_URL`、`CHARITY_DB_USER` 和 `CHARITY_DB_PASSWORD`；Windows 原生启动脚本也支持通过 `-DbPort` 设置连接端口。

```sh
pnpm install --frozen-lockfile
pnpm contract:check
pnpm build
mvn -f services/backend/pom.xml package
java -jar services/backend/target/charity-backend-0.1.0-SNAPSHOT-boot.jar --spring.profiles.active=local
```

开发时另开终端运行 `pnpm dev`，三个前端分别使用 5173、5174、5175，转发至本机 8080。Windows PowerShell 也可使用 `pwsh -NoProfile -File scripts/backend.ps1 -Action build` 和 `-Action run`。

Docker 环境启动后，用下列命令核对页面资源、API 权限、模拟支付、退款、双人审核及广场流程。测试会生成演示记录，建议在专用测试库运行。

```sh
CHARITY_API_URL=http://127.0.0.1:8088 CHARITY_CHECK_PAGES=1 node scripts/smoke.mjs
```

PowerShell：

```powershell
$env:CHARITY_API_URL = 'http://127.0.0.1:8088'
$env:CHARITY_CHECK_PAGES = '1'
node scripts/smoke.mjs
```

OpenAPI 文件为 [contracts/openapi/local-v1.json](contracts/openapi/local-v1.json)，GitHub Actions 的 `Preview integration` 流程会从干净环境构建镜像并执行相同测试。

## 演示数据与范围

Flyway 在新 MySQL 库创建业务结构，原 PostgreSQL 数据需要单独迁移。项目原型覆盖 H5 和两个后台。身份认证、资质材料、捐赠回调、退款、票据和对账均为本地演示流程。微信小程序、独立 App、短信与微信登录、真实渠道与渠道账单、正式电子票据服务仍需接入对应平台。证书和票据下载目前生成带演示标识的文本文件。请用虚构数据验收。

2026-11-28 当前 Cloudflare HTTPS 入口已通过完整业务回归，独立 GitHub 外网节点也已验证页面、登录、模拟捐赠和退款：[验收记录](https://github.com/mlt519666/charity-management-system/actions/runs/46107997171)。
