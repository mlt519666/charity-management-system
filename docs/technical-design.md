# LINK公益技术设计与运维说明

编写日期为 2026 年 11 月 30 日。实现基线为 GitHub 提交 77b67a0，数据库迁移基线为 V001 至 V023。面向项目维护者、测试人员与需要理解系统设计的读者。本文按源码描述现有行为，并将后续扩展建议单独列出。版本依据为仓库文件，不包含服务器账号、密码、登记码或私有资质清单。

## 1 项目定位与功能边界

LINK公益将公益项目管理和 3D 小猪互动结合，围绕组织开户、项目审核、模拟募捐、财务核对与用户成长形成业务闭环。普通用户通过场景导航查看项目、模拟捐赠、养小猪、添加好友、共舞与观看募捐演出。组织方负责资质、项目草稿、募集记录和进展结项，平台人员按岗位处理审核、财务、内容和账号规则。

当前交易使用 MOCK 渠道，票据属于演示票据，机构材料以编号与资料清单校验。舞台表演是程序驱动的 3D 动作，配乐为上传音频或浏览器合成音乐。系统具备跨用户数据交互，但短信、实名核验、真实支付与法定票据服务需要额外接入。

| 端 | 入口 | 主要业务 |
| --- | --- | --- |
| 用户端 | / | 注册登录、项目与爱心箱、捐赠记录、隐私成长、好友共舞、河灯、舞台与票据工单 |
| 组织方 | /org/ | 资质、草稿、送审、募集看板、超募退回、进展与结项 |
| 平台后台 | /admin/ | 审核上架、模拟账本退款、票据、内容工单、用户规则、开户清单、审计 |
| 公开试听 | /?listen=场次ID | 无需登录读取往期曲目并播放 |

![用户端真实界面](screenshots/user.png)

## 2 技术栈与工程组织

| 层次 | 技术与版本依据 | 用途 |
| --- | --- | --- |
| 页面 | Vue 3.5.26、TypeScript 5.9.3 | 组合式 API、三端界面、类型检查 |
| 3D 与音频 | Three.js 0.183.2、WebGL、Web Audio、HTMLAudioElement | 河岸场景、动作灯光、节奏合成、上传配乐播放 |
| 前端构建 | Vite 7.2.2、vue-tsc 3.1.5、pnpm 11.25.0、Node 24 或更高 | 多包构建、开发服务器与类型检查 |
| Excel | ExcelJS 前端依赖 | 模板、工作簿解析和导出，后端再次校验入库 |
| 后端 | Java 21、Spring Boot 4.0.10、Spring WebMVC | REST API、会话、静态资源服务 |
| 数据访问 | Spring JDBC JdbcClient、HikariCP | 显式 SQL、事务、连接复用 |
| 存储 | MySQL 8.4、Flyway | 关系数据、约束、音频 BLOB、增量迁移 |
| 部署 | Docker Compose、Nginx、Ubuntu 22.04 ECS | 进程隔离、反向代理、持久卷、重启策略 |
| 验证 | OpenAPI、Node smoke、Playwright、GitHub Actions | 接口合约、业务回归、手机视口检查与制品打包 |

仓库以 apps/web、apps/org、apps/admin 组织三个前端，apps/shared 提供会话门禁、通用 API、主题及操作说明。services/backend 承载 identity、project、donation、home、platform 业务包。contracts/openapi/local-v1.json 描述接口，deploy 和 compose 文件描述部署，scripts/smoke.mjs 执行业务回归。项目未配置 Redis、独立消息队列或 WebSocket 服务，多人场景采用 HTTP 轮询。

## 3 系统架构与请求链路

设计采用模块化单体，三个前端共用一个后端和一个数据库。同源路径减少跨域配置，后端负责最终权限与业务状态判断。当前 8081 入口由 Nginx 映射到容器 80，再转发 Java 容器 8080。应用环回 8088 入口用于服务器内部检查。

```mermaid
flowchart TD
  U["浏览器 用户端 组织方 平台后台"] --> N["公网 8.134.14.88:8081"]
  N --> G["Nginx 容器 80"]
  G --> A["Java 应用 8080"]
  A --> F["请求过滤 会话 权限"]
  F --> B["账号 项目 交易 互动 舞台模块"]
  B --> D[("MySQL 8.4 持久卷")]
  B --> W["定时任务处理渠道事件"]
  W --> D
```

请求过滤器检查远端地址、Host 与 Origin。容器预览模式和 CHARITY_PREVIEW_LAN_HOST 共同允许既定公网入口。反向代理需保持这些配置一致，否则可能出现 LOCAL_ONLY 403。错误响应携带 code、message、requestId 和 retryable，排查时应关联请求 ID 与应用日志。

关键后端服务使用 local 且非 prod 的 Spring Profile。现有云站仍运行演示业务配置。直接切换 prod 会使这些服务退出注册，正式生产化应补齐独立认证、渠道与外部服务后再设计配置。

## 4 统一身份与开户设计

普通用户注册创建 app_user、local_account、隐私与小猪相关数据。UUID 负责内部唯一性，pig_number 提供方便分享的 P 加日期与全站流水编号。两类编号用途不同，页面搜索支持完整小猪编号和用户名片段。

密码使用带盐的 PBKDF2WithHmacSHA256，迭代次数为 600000。普通登录使用服务器会话，配置超时 30 分钟。选择记住设备后发放随机令牌，数据库只存 SHA256 摘要，14 天有效，并绑定 session_version。退出或密码重置使相应凭据失效。

记住设备 Cookie 设置 Secure、HttpOnly 和 SameSite=Lax。公网 HTTP 8081 无法完整使用 Secure 持久 Cookie，应通过 HTTPS 入口验证持久登录。HTTP 普通会话登录仍可用于演示验收。

```mermaid
flowchart TD
  R["统一注册入口"] --> I{"选择身份"}
  I --> U["普通用户 创建账号后进入"]
  I --> O["组织方 匹配启用且未过期的资质清单"]
  O --> Q["提交资质申请 待审时不能登录"]
  Q --> V{"平台审批"}
  V -->|通过| L["机构 VERIFIED 成员 ACTIVE 可登录"]
  V -->|驳回| C["机构 CORRECTION 补正后重新提交"]
  I --> S["平台人员 校验工号 登记码 岗位 有效期"]
  S --> P["锁定清单条目并绑定员工身份"]
```

组织匹配字段包括机构名称、18 位信用代码、材料编号和有效期。清单条目必须启用且未过期，匹配成功后仍需审核。信用代码与材料编号应由资料管理员维护，系统本身没有自动生成真实机构证照的能力。

平台开户清单存储工号、登记码盐与摘要、岗位、有效期、撤销时间和绑定人员。使用时锁行，防止一次性码并发开户。Excel 导出不会恢复登记码明文，使用者需自行保存发放清单。Excel 预览与确认保存均进行校验，预览通过之后仍可能因并发注册而在确认时返回冲突。

| 岗位 | 关键权限 |
| --- | --- |
| SYSTEM_ADMIN | 项目、财务、内容、账号规则、权限、审计、导出与资质音乐 |
| REVIEWER | 工作台、机构项目审核、内容处理 |
| FINANCE | 工作台、财务查询、退款、导出 |
| AUDITOR | 工作台、项目和财务只读、审计 |
| ORG_REGISTRAR | 组织资质清单与舞台音乐 |

## 5 项目生命周期与双人审核

project 保存项目归属、募集与执行状态。project_version 保存版本化标题、目标、时间和方案，published_revision 指向公开版本。这样可以在编辑草稿时维持公开信息的稳定，审查始终针对指定版本。

```mermaid
flowchart LR
  D["DRAFT 草稿"] --> R["REVIEW 待审"]
  R -->|驳回| D
  R -->|通过| W["WAIT_CHANNEL 待上架"]
  W -->|另一位工作人员确认| O["OPEN 公开募集"]
  O --> P["PAUSED 暂停"]
  P --> O
  O --> C["结项审核"]
  C -->|通过| E["CLOSED 结项"]
```

上架方法检查当前状态、审核记录、审核者与确认者不同、机构已认证，以及募集截止时间仍有效。同一事务写入公示、MOCK 渠道配置、公开版本及演出安排。目标字段和时间均在后端验证。界面中的 SOLD_OUT 属于查询层计算出的展示状态，应结合具体 API 判断，不能直接当作 project 表允许写入的枚举。

募集状态与 execution_status 分开。结项申请可进入 CLOSE_REVIEW，驳回后恢复执行，通过后关闭项目并处理其他待审公示。进展与结项记录存 project_update，经审核后才对普通用户展示。

## 6 捐赠与财务一致性

金额以分为单位用 bigint 存储，API 关键金额用字符串传输。前端用 BigInt 处理，避免 JavaScript 安全整数上限导致误差。模拟渠道交接 handoff 记录用户、同意记录、渠道项目、过期时间与幂等键。

```mermaid
sequenceDiagram
  participant U as 用户
  participant A as API
  participant C as MOCK渠道
  participant W as ChannelWorker
  participant D as MySQL
  U->>A: 同意同步并创建 handoff
  A->>D: 记录同意与幂等交接
  U->>C: 核对金额 项目 组织 时间后提交
  C->>A: 模拟渠道事件
  A->>D: 事件入箱并生成 outbox_job
  W->>D: 锁定任务 处理支付或退款
  W->>D: 同事务写 donation 和 finance_entry
  U->>A: 查询交易状态
  A-->>U: 确认结果与记录
```

channel_event 以渠道和 event_ref 去重，body_hash 检查同一事件是否被换了内容。冲突保存在 channel_event_conflict。outbox_job 是数据库任务队列，Worker 每轮延迟 350 毫秒取一个任务，以 FOR UPDATE SKIP LOCKED 避免重复领取。依赖未到达可等待并重试，源码采用固定 2 秒重试等待，达到次数上限后标为 DEAD 或 FAILED。

支付记录 paid_fen，退款累计 refunded_fen，约束要求退款在零与支付额之间。账本 finance_entry 按事件唯一，支付为正、退款为负。重复渠道回调不能造成多笔入账。对账应同时比较交易净额与账本净额，发现差异先查事件状态和任务，再查金额与渠道关联。

超募退款在事务内锁定项目，计算净募集额超出目标的部分，再按 paid_at 倒序、id 倒序退款。只退溢出部分，一笔不够时继续处理下一笔，生成退款事件、账本及 overflow_receipt 感谢信。相同时间戳以 id 稳定排序。按份数募集还需校验单份金额和剩余份额。未成年账号单笔模拟捐赠上限为 100 元。

## 7 多人互动与 3D 设计

前端 RiverHero 连接 Vue 状态与 riverWorld 场景。riverWorld 负责相机、地标、小猪动作、桥面与碰撞，fundraisingStage3d 负责舞台、坡道、座椅和表演。渲染使用 requestAnimationFrame，业务轮询约每 1.9 秒一次，UI 提示位置按较低频率更新。

在线状态取决于隐私公开选项和最近 15 秒的位置更新。附近判断还结合河岸距离与可互动设置，公开在线不等于一定能邀请。好友关系存 river_friend，river_interaction 记录互动双方、动作与时间，列表按最近记录返回。

```mermaid
flowchart LR
  A["查找公开用户 加好友"] --> B["在线且附近且可互动"]
  B --> I["PENDING 共舞邀请 60 秒"]
  I -->|撤回| W["WITHDRAWN"]
  I -->|拒绝| D["DECLINED"]
  I -->|时间到| E["EXPIRED 展示结果"]
  I -->|接受| C["ACCEPTED 加入 32 秒共舞"]
  C --> L["双端倒计时 动作 音效 互动日志"]
```

邀请过期是依据 expires_at 判断的业务结果。不要假定数据库 state 列一定存有 EXPIRED。接受时重新检查状态、时限、双方在线和位置，并锁定相应记录。多人动作以发起时间推导相位，后加入者按当前进度跟随。

小猪沿桥可手动折返。入座前逐步缩小，离座后先走到通道再恢复原尺寸，减少椅子与身体相交。舞台上台通过侧坡道，不能直接穿越舞台边缘。触屏设备像素比例上限为 1.25，其他设备为 1.65，用较少渲染像素减轻 GPU 压力。该优化不等同于所有真机都达到固定帧率。

## 8 演出与配乐流程

项目公开时按募集时间生成一场演出。开始时间至少为发布后 45 秒，结束时间取募集截止与开演后 3 分钟中的较早值。如果剩余募集时间不覆盖开始时间，可能不创建场次，应检查时间与节目单。

fundraising_show 以 project_id 为主键，一项目对应至多一场记录。show_attendance 用项目和用户作为联合主键，并唯一约束项目与座位。观众区按 16 个座位为一组扩展，座位以 int 存储。show_performer 同时最多 3 个槽位，动作包括 SING、DANCE、ACROBAT。

```mermaid
flowchart TD
  P["项目公开 生成演出和曲目快照"] --> S["用户过桥 选座或报名上台"]
  S --> M["点击开启音乐 按开演时间对齐进度"]
  M --> E["散场"]
  E --> R["入座观众领取 1 至 100 点"]
  R --> K["锁定 attendance 复领返回原结果"]
  E --> A["自定义曲目进入往期配乐"]
  A --> V["免登录播放器 从曲目开头试听"]
```

领取成长值时锁定 attendance，已发放则直接返回原结果，新增成长与 reward 在同一事务保存。当前算法中，本场存在有效模拟捐赠时会额外抽一次并取较大值，属于现有实现。页面已删除相关推广文案，若后续要求完全相同的抽奖概率，需要调整此方法并重测。

音乐管理员上传 MP3、WAV 或 Ogg，后端以文件魔数校验类型，单文件上限 8 MB，请求上限 9 MB。音频存在 stage_track.audio LONGBLOB，stage_music_preference 是下一场使用的偏好，上架时把 track_id 固化到演出。修改偏好不会替换已发布场次的音乐。

直播播放使用 HTMLAudioElement，按开演时间与音频时长求模对齐，偏差超过约 0.5 秒时校正。内置曲目由 Web Audio 合成。浏览器需要用户点击才能启音，后台或隐藏页面会暂停音频。公开试听页从 /api/v1/stage/music-archive 获取最近可公开的已结束场次，支持按 show 优先选中曲目，音频接口支持 Range 与 206 分段。

## 9 数据库 ER 图与约束

以下 ER 图为分域核心关系。实线关系根据迁移中的物理外键绘制，身份对应与资料清单匹配等业务关系在正文说明。附录给出完整建表字段清单，结构以迁移文件和实际数据库 SHOW CREATE TABLE 为准。

```mermaid
erDiagram
  app_user ||--o| local_account : "账号"
  app_user ||--o| user_privacy : "隐私"
  app_user ||--o| pig : "小猪"
  local_account ||--o{ remembered_device : "持久登录"
  app_user ||--o| local_staff_login : "员工登录映射"
  staff_identity ||--o{ local_staff_login : "员工身份"
  staff_identity ||--o| platform_role_assignment : "岗位"
  organization ||--o{ org_member : "成员"
  staff_identity ||--o{ org_member : "参与机构"
  organization ||--o{ org_qualification : "资质版本"
  organization ||--o{ project : "项目"
  project ||--o{ project_version : "版本"
  project_version ||--o{ review_request : "审核版本"
```

```mermaid
erDiagram
  project ||--o{ channel_project : "渠道映射"
  channel_project ||--o{ channel_handoff : "交接"
  app_user ||--o{ channel_handoff : "发起"
  consent_record ||--o{ channel_handoff : "授权"
  channel_project ||--o{ donation : "捐赠"
  channel_handoff ||--o| donation : "确认"
  app_user ||--o{ donation : "捐赠者"
  donation ||--o{ donation_refund : "退款"
  donation ||--o{ finance_entry : "记账"
  channel_event ||--o| finance_entry : "唯一入账事件"
  donation ||--o{ overflow_receipt : "超募感谢信"
```

```mermaid
erDiagram
  project ||--o| fundraising_show : "安排演出"
  stage_track ||--o{ fundraising_show : "曲目快照"
  stage_track ||--o| stage_music_preference : "当前偏好"
  fundraising_show ||--o{ show_attendance : "入座"
  fundraising_show ||--o{ show_performer : "表演"
  app_user ||--o{ show_attendance : "观众"
  app_user ||--o{ show_performer : "玩家"
  app_user ||--o{ river_dance : "发起"
  river_dance ||--o{ river_dance_member : "参与"
  app_user ||--o{ river_dance_member : "成员"
  app_user ||--o{ river_interaction : "互动"
  plaza_post ||--o{ lantern_comment : "评论"
```

财务关系中的外键可能是复合键，例如 donation 同时校验 channel_project 的 id 与 channel_code。项目公开版本也使用联合引用。图中省略了字段级复合键展示，应结合附录阅读。organization_registration_profile 是注册白名单，信用代码匹配不是连接 organization 的物理外键。staff_registration_roster.claimed_by 指向领取后的员工身份。

## 10 部署与交付流程

本地执行 docker compose up --build -d --wait，在 127.0.0.1:8088 打开三个端。数据库使用 Docker 卷保存。前端构建产物可装入 Java JAR，云端只运行 JRE，减少 2 核 4 GiB ECS 上的现场构建压力。

| 云端资源 | 当前配置或路径 |
| --- | --- |
| 公网入口 | http://8.134.14.88:8081/ |
| 端口映射 | Nginx 主机 8081 到容器 80，应用容器 8080 |
| 程序目录 | /opt/link-charity |
| 内存限制 | MySQL 640 MiB、Java 896 MiB、网关 64 MiB |
| Java 参数 | Xms128m、Xmx512m、MaxMetaspaceSize192m |
| 数据库连接池 | 最大 8 个，READ_COMMITTED |
| 自动恢复 | 容器 restart unless-stopped，MySQL 持久卷 |

```mermaid
flowchart LR
  S["源码提交 GitHub"] --> C["Actions 构建三端和后端"]
  C --> T["MySQL 业务回归 端口与回放测试"]
  T --> A["JAR 源码包 SHA256"]
  A --> V["下载并校验摘要"]
  V --> B["备份现有包 更新容器"]
  B --> H["健康检查 公网验收"]
```

发布需核对具体提交号与成功的 Actions，不应下载任意最新制品。替换前备份 JAR 和运行配置，迁移前另备份数据库。现有安装脚本能在应用健康失败时尝试回滚程序，但数据库迁移不会自动撤销，回滚兼容性应独立评估。

8081 使用 HTTP，测试账号可用于功能验收。长期公网服务应配置域名、HTTPS、备案或对应接入要求，并实施权限与备份管理。Quick Tunnel 地址受隧道进程影响，适合临时分享。数据库端口与其他服务器业务是否暴露应在运维清单单独审查。

## 11 常见故障与处理

| 现象 | 常见原因 | 检查与解决 |
| --- | --- | --- |
| 公网 8081 超时 | 安全组、系统防火墙、监听或云链路问题 | 先在服务器 curl 127.0.0.1:8081，再从外网 curl 公网地址，检查 docker ps 端口映射和 ss -lntp，逐层定位 |
| 页面打开但 API 403 LOCAL_ONLY | Host、Origin 或容器预览配置不匹配 | 检查 CHARITY_PREVIEW_CONTAINER、CHARITY_PREVIEW_LAN_HOST 及代理请求头 |
| 刷新后进入登录或重启浏览器未记住 | 会话到期、服务重启、HTTP 无法发送 Secure Cookie | HTTP 普通登录与 HTTPS 持久会话分开验收，使用 HTTPS 验证记住设备 |
| 组织方注册失败 | 清单暂停、过期或四项资料不一致 | 由资质管理员核对条目，匹配后提交审核，待审核期间账号仍不能进入工作台 |
| 工号不存在或不可用 | 工号与登记码不匹配、码已用、过期、撤销 | 检查平台开户清单状态及大小写规则，重设或签发新条目 |
| 同一人无法确认上架 | 第二人复核约束 | 使用另一位具备 PROJECT_WRITE 的工作人员账号 |
| 项目公开却没有演出 | 募集截止早于允许开演时间 | 检查起止时间，发布时至少预留 45 秒，并确保截止覆盖演出 |
| 配乐上传 413 | Nginx 与应用大小限制不一致 | 网关 client_max_body_size 应覆盖 9 MB 请求，应用单音频为 8 MB，nginx -t 后重载 |
| 配乐上传格式错误 | 扩展名正确但文件魔数不符 | 用实际 MP3、WAV、Ogg 文件，禁止单纯改名 |
| 配乐不响或两端进度不同 | 未用户点击、页面隐藏、网络或时钟差异 | 点击开启音乐，检查 audio.paused、readyState、currentTime、206 响应和设备时钟 |
| 散场后看不到曲目 | 内置音乐无文件、项目暂停或未结束 | 查看往期配乐列表、场次曲目快照和公开状态，上传音乐后发布的场次才包含录音 |
| HTTP 无法读取剪贴板 | Clipboard API 要求安全上下文 | 使用页面已有复制备用方式或手动复制，HTTPS 验证原生剪贴板 |
| 好友在线却不能邀请 | 不在附近或互动设置关闭 | 检查双方隐私、位置与最近在线时间，靠近后再邀请 |
| 手动过桥或离座穿模 | 路径、桥栏碰撞、座椅缩放时机不一致 | 核对桥上反向、后排通道、不同体型与离座恢复，确保走至通道再变大 |
| 成长值或退款重复 | 幂等、事务或唯一约束被破坏 | 检查同一事件、attendance.reward 与唯一索引，在测试环境做并发或复领回归 |
| Flyway 校验失败 | 修改了已经执行的迁移 | 恢复原迁移，新增后续版本修正，先备份并确认实际表结构 |
| 容器 OOM 或动作卡顿 | 内存压力、多个后台标签、过高 DPR | 查 docker stats 和退出原因，避免服务器现场构建，使用触屏分辨率上限并测真实设备 |
| 自动化按钮不响应 | 操作说明弹窗遮挡或按钮正在加载 | 先关闭弹窗并等待可用再操作，不能靠强制点击代替产品验证 |
| GitHub 产物下载中断 | 网络或下载链路异常 | 有界重试同一成功提交，按 SHA256 校验完整文件，保留旧版本直到新包健康 |

排障先记录时间、入口、账号身份、HTTP 状态、业务错误码与请求 ID。只在测试环境重现写入失败，避免反复提交支付、退款和开户。500 应结合应用日志分析，409 常表示当前状态与操作冲突，422 多为业务字段校验，401 或 403 应先查身份与岗位。

## 12 测试策略与已验证范围

代码检查使用 pnpm typecheck 与 node scripts/check-contract.mjs，目前合约检查覆盖 113 个控制器路由。scripts/smoke.mjs 验证账号、资质、双人上架、模拟支付退款、账本、内容、工单、隐私、衣柜、超募及共舞等流程。Actions 同时构建制品并验证环回与内网映射，往期回放测试将场次回拨到 48 小时前确认媒体可读取。

历史公网验收使用两个独立账号，验证了 E1 后排、真人台上动作变化、双端曲目、手动桥上折返与离座缩放。月桥微光原场观众 A1 和 A2 的播放偏移差约 0.28 秒，散场分别获得 15 点和 5 点，重复领取未增加成长值。这些是特定测试结果，奖励值每场随机，实际音频误差受终端时钟与网络影响。

手机测试采用 Chrome 手机尺寸与触屏模拟，覆盖双后台布局、好友三种状态、邀请接受婉拒撤回超时、倒计时与互动日志。真实手机的 WebGL 驱动、音频策略和网络表现仍需设备验收。建议覆盖 Android Chrome、iOS Safari、低内存手机和 WiFi 与移动网络切换。

## 13 维护优先级与扩展建议

短期维护优先固定 HTTPS 域名、自动备份并做恢复演练、收敛公开演示账户权限、记录错误率与请求耗时。已有 HTTP 分享链接使用测试数据，避免把默认 Compose 密码用于正式服务。

当在线人数增加时，优先测轮询产生的数据库读写和连接池等待。只有出现规模证据后，再考虑增量状态接口、位置批量更新、WebSocket 或 Redis。当前音频随数据库存储会扩大备份体积，后续可把媒体迁至对象存储并保留稳定的授权播放地址。

正式业务接入还包括机构证照核验、真实支付验签、回调来源管理、账单导入、电子票据、隐私授权版本与运营审核机制。PBKDF2 每次登录有明确计算成本，应增加登录限流与异常告警。有限岗位、幂等和数据库约束应继续作为扩展基础。

## 14 源码与验证依据

| 内容 | 仓库位置 |
| --- | --- |
| 身份与权限 | services/backend/src/main/java/cn/charity/identity/LocalAccounts.java 和 LocalSessions.java |
| Excel 清单 | services/backend/src/main/java/cn/charity/identity/RosterWorkbooks.java |
| 项目审核 | services/backend/src/main/java/cn/charity/project/ProjectWorkflow.java |
| 渠道与账本 | services/backend/src/main/java/cn/charity/donation 下的四个服务 |
| 互动与内容 | services/backend/src/main/java/cn/charity/platform/LocalOperations.java |
| 演出与录音 | FundraisingShows.java、StageMusic.java、apps/web/src/StageMusicArchive.vue |
| 场景与碰撞 | apps/web/src/riverWorld.ts、fundraisingStage3d.ts |
| 配置与迁移 | services/backend/src/main/resources/application.yaml 和 db/migration |
| 接口与回归 | contracts/openapi/local-v1.json、scripts/smoke.mjs、.github/workflows/preview.yml |

源码仓库为 https://github.com/mlt519666/charity-management-system 。在线用户入口为 http://8.134.14.88:8081/ 。本文不把历史 PRD 中尚未实现的功能算作现有功能。


## 附录 数据库字段清单

从 V001 至 V023 自动提取 56 张业务表，合并 ADD COLUMN 与 MODIFY。字段类型以迁移累积结果为依据。此清单省略默认值、检查表达式和普通索引，详细约束查阅原 SQL。pig_public_identity 为视图，Flyway 的 flyway_schema_history 为框架迁移记录表，均单独于业务表统计。

### app_user

字段包括 id char(36)、nickname varchar(40)、age_band varchar(16)、status varchar(24)、created_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### user_privacy

字段包括 user_id char(36)、donation_anonymous boolean、plaza_visible boolean、interaction_allowed boolean、revision bigint。

物理外键包括 user_id 引用 app_user 的 id。

### organization

字段包括 id char(36)、credit_code varchar(18)、name varchar(150)、status varchar(24)。

建表与后续 ALTER 未声明物理外键。

### staff_identity

字段包括 id char(36)、issuer varchar(200)、subject varchar(128)、status varchar(16)、authz_epoch bigint。

建表与后续 ALTER 未声明物理外键。

### org_member

字段包括 org_id char(36)、staff_id char(36)、status varchar(16)。

物理外键包括 org_id 引用 organization 的 id。staff_id 引用 staff_identity 的 id。

### consent_record

字段包括 id char(36)、user_id char(36)、purpose varchar(40)、doc_version varchar(32)、action varchar(8)、occurred_at datetime(6)。

物理外键包括 user_id 引用 app_user 的 id。

### audit_log

字段包括 id char(36)、actor_ref varchar(128)、action_code varchar(48)、target_ref varchar(128)、after_safe json、recorded_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### outbox_job

字段包括 id char(36)、job_type varchar(40)、dedupe_key char(36)、status varchar(16)、attempt integer、next_run_at datetime(6)、last_error varchar(120)。

建表与后续 ALTER 未声明物理外键。

### api_idempotency

字段包括 scope_key varchar(200)、idem_key char(36)、request_hash binary(32)、resource_id char(36)、expires_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### org_qualification

字段包括 id char(36)、org_id char(36)、qual_type varchar(32)、revision integer、status varchar(16)、valid_to date、evidence_ref text、review_note varchar(500)。

物理外键包括 org_id 引用 organization 的 id。

### project

字段包括 id char(36)、org_id char(36)、fundraise_status varchar(24)、execution_status varchar(24)、published_revision integer、updated_at datetime(6)。

物理外键包括 org_id 引用 organization 的 id。id, published_revision 引用 project_version 的 project_id, revision。

### project_version

字段包括 project_id char(36)、revision integer、title varchar(120)、summary text、target_fen bigint、starts_at datetime(6)、ends_at datetime(6)、filing_no varchar(80)、scheme json、funding_mode varchar(16)、unit_fen bigint、total_units integer。

物理外键包括 project_id 引用 project 的 id。

### project_grant

字段包括 org_id char(36)、project_id char(36)、staff_id char(36)、capability varchar(40)。

物理外键包括 org_id, project_id 引用 project 的 org_id, id。org_id, staff_id 引用 org_member 的 org_id, staff_id。

### review_request

字段包括 id char(36)、project_id char(36)、subject_revision integer、requested_by char(36)、state varchar(16)、review_note varchar(500)、reviewed_by char(36)。

物理外键包括 project_id,subject_revision 引用 project_version 的 project_id,revision。requested_by 引用 staff_identity 的 id。reviewed_by 引用 staff_identity 的 id。

### project_publication

字段包括 project_id char(36)、revision integer、public_body json、published_at datetime(6)。

物理外键包括 project_id,revision 引用 project_version 的 project_id,revision。

### channel_project

字段包括 id char(36)、project_id char(36)、channel_code varchar(24)、external_project_ref varchar(128)、state varchar(16)、sync_mode varchar(16)。

物理外键包括 project_id 引用 project 的 id。

### channel_handoff

字段包括 id char(36)、channel_project_id char(36)、user_id char(36)、consent_id char(36)、idem_key char(36)、expires_at datetime(6)、created_at datetime(6)。

物理外键包括 channel_project_id 引用 channel_project 的 id。user_id 引用 app_user 的 id。consent_id 引用 consent_record 的 id。

### channel_event

字段包括 id char(36)、channel_code varchar(24)、event_ref varchar(128)、body_hash binary(32)、payload json、status varchar(16)、received_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### channel_event_conflict

字段包括 original_event_id char(36)、body_hash binary(32)、payload json、received_at datetime(6)。

物理外键包括 original_event_id 引用 channel_event 的 id。

### donation

字段包括 id char(36)、channel_project_id char(36)、channel_code varchar(24)、provider_txn varchar(128)、source_handoff_id char(36)、user_id char(36)、paid_fen bigint、refunded_fen bigint、paid_at datetime(6)。

物理外键包括 channel_project_id,channel_code 引用 channel_project 的 id,channel_code。source_handoff_id 引用 channel_handoff 的 id。user_id 引用 app_user 的 id。

### donation_refund

字段包括 id char(36)、donation_id char(36)、channel_code varchar(24)、provider_ref varchar(128)、refund_fen bigint、confirmed_at datetime(6)。

物理外键包括 donation_id,channel_code 引用 donation 的 id,channel_code。

### finance_entry

字段包括 id char(36)、donation_id char(36)、event_id char(36)、kind varchar(8)、delta_fen bigint、effective_at datetime(6)。

物理外键包括 donation_id 引用 donation 的 id。event_id 引用 channel_event 的 id。

### recon_batch

字段包括 id char(36)、channel_code varchar(24)、bill_date date、file_sha256 binary(32)、status varchar(24)、created_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### recon_line

字段包括 batch_id char(36)、line_no integer、provider_key varchar(128)、record_kind varchar(8)、amount_fen bigint、result varchar(24)。

物理外键包括 batch_id 引用 recon_batch 的 id。

### pig

字段包括 id char(36)、user_id char(36)、appearance varchar(32)、growth_points integer、feed_balance integer、worn_outfit varchar(25)。

物理外键包括 user_id 引用 app_user 的 id。

### growth_rule

字段包括 version integer、points_per_feed integer、effective_at datetime(6)。

建表与后续 ALTER 未声明物理外键。

### feed_grant

字段包括 pig_id char(36)、business_date date、rule_version integer。

物理外键包括 pig_id 引用 pig 的 id。rule_version 引用 growth_rule 的 version。

### feeding_event

字段包括 id char(36)、pig_id char(36)、event_key char(36)、point_delta integer、rule_version integer、balance_after integer、points_after integer、occurred_at datetime(6)。

物理外键包括 pig_id 引用 pig 的 id。rule_version 引用 growth_rule 的 version。

### support_ticket

字段包括 id char(36)、requester_id char(36)、project_id char(36)、case_kind varchar(24)、state varchar(16)、created_at datetime(6)、body varchar(1000)、resolution varchar(1000)、post_id char(36)。

物理外键包括 requester_id 引用 app_user 的 id。project_id 引用 project 的 id。post_id 引用 plaza_post 的 id。

### donation_memory

字段包括 donation_id char(36)、user_id char(36)、occurred_at datetime(6)、animation_seen_at datetime(6)。

物理外键包括 donation_id 引用 donation 的 id。user_id 引用 app_user 的 id。

### project_update

字段包括 id char(36)、project_id char(36)、kind varchar(16)、body varchar(1200)、state varchar(16)、review_note varchar(500)、created_at datetime(6)、published_at datetime(6)。

物理外键包括 project_id 引用 project 的 id。

### plaza_presence

字段包括 user_id char(36)、last_seen datetime(6)、gesture varchar(8)、gesture_target char(36)、gesture_at datetime(6)。

物理外键包括 user_id 引用 app_user 的 id。

### plaza_post

字段包括 id char(36)、user_id char(36)、kind varchar(16)、body varchar(300)、state varchar(16)、created_at datetime(6)、published_at datetime(6)、signature varchar(36)、is_public boolean。

物理外键包括 user_id 引用 app_user 的 id。

### plaza_reaction

字段包括 post_id char(36)、user_id char(36)。

物理外键包括 post_id 引用 plaza_post 的 id。user_id 引用 app_user 的 id。

### donation_ticket

字段包括 donation_id char(36)、state varchar(16)、requested_at datetime(6)、issued_at datetime(6)。

物理外键包括 donation_id 引用 donation 的 id。

### local_account

字段包括 user_id char(36)、account_name varchar(40)、password_salt binary(16)、password_hash binary(32)、recovery_hash BINARY(32)、recovery_expires_at datetime(6)、session_version bigint。

物理外键包括 user_id 引用 app_user 的 id。

### platform_role_assignment

字段包括 staff_id char(36)、role_code varchar(24)。

物理外键包括 staff_id 引用 staff_identity 的 id。

### pig_outfit

字段包括 pig_id char(36)、outfit varchar(25)、redeemed_at datetime(6)。

物理外键包括 pig_id 引用 pig 的 id。

### river_interaction

字段包括 id BIGINT、actor_id CHAR(36)、target_id CHAR(36)、gesture VARCHAR(16)、occurred_at DATETIME(6)。

物理外键包括 actor_id 引用 app_user 的 id。target_id 引用 app_user 的 id。

### river_friend

字段包括 user_id CHAR(36)、friend_id CHAR(36)。

物理外键包括 user_id 引用 app_user 的 id。friend_id 引用 app_user 的 id。

### lantern_comment

字段包括 id CHAR(36)、post_id CHAR(36)、user_id CHAR(36)、body VARCHAR(300)、hidden BOOLEAN、created_at DATETIME(6)。

物理外键包括 post_id 引用 plaza_post 的 id。user_id 引用 app_user 的 id。

### local_staff_login

字段包括 user_id CHAR(36)、staff_id CHAR(36)。

物理外键包括 user_id 引用 app_user 的 id。staff_id 引用 staff_identity 的 id。

### local_staff_enrollment

字段包括 code_hash BINARY(32)、role_code VARCHAR(24)、expires_at DATETIME(6)、claimed_by CHAR(36)。

物理外键包括 claimed_by 引用 staff_identity 的 id。

### overflow_receipt

字段包括 event_id char(36)、donation_id char(36)、refund_fen bigint、project_title varchar(255)、organization varchar(255)、issued_at datetime(6)。

物理外键包括 event_id 引用 channel_event 的 id。donation_id 引用 donation 的 id。

### river_dance

字段包括 id char(36)、leader_id char(36)、starts_at datetime(6)、ends_at datetime(6)。

物理外键包括 leader_id 引用 app_user 的 id。

### river_dance_member

字段包括 dance_id char(36)、user_id char(36)。

物理外键包括 dance_id 引用 river_dance 的 id。user_id 引用 app_user 的 id。

### pig_number

字段包括 serial BIGINT、user_id CHAR(36)、registered_on DATE。

物理外键包括 user_id 引用 app_user 的 id。

### river_dance_invite

字段包括 sender_id char(36)、recipient_id char(36)、id char(36)、expires_at datetime(6)、state varchar(12)。

物理外键包括 sender_id 引用 app_user 的 id。recipient_id 引用 app_user 的 id。

### staff_registration_roster

字段包括 staff_number VARCHAR(40)、code_salt BINARY(16)、code_hash BINARY(32)、role_code VARCHAR(24)、expires_at DATETIME(6)、revoked_at DATETIME(6)、claimed_by CHAR(36)。

物理外键包括 claimed_by 引用 staff_identity 的 id。

### organization_registration_profile

字段包括 credit_code VARCHAR(18)、organization VARCHAR(150)、evidence_ref VARCHAR(500)、valid_to DATE、enabled BOOLEAN。

建表与后续 ALTER 未声明物理外键。

### fundraising_show

字段包括 project_id char(36)、starts_at datetime(6)、ends_at datetime(6)、track_id CHAR(36)。

物理外键包括 project_id 引用 project 的 id。track_id 引用 stage_track 的 id。

### show_attendance

字段包括 project_id char(36)、user_id char(36)、seat int、seated_at datetime(6)、reward integer。

物理外键包括 project_id 引用 fundraising_show 的 project_id。user_id 引用 app_user 的 id。

### show_performer

字段包括 project_id char(36)、user_id char(36)、slot tinyint、act varchar(12)。

物理外键包括 project_id 引用 fundraising_show 的 project_id。user_id 引用 app_user 的 id。

### remembered_device

字段包括 token_hash BINARY(32)、user_id CHAR(36)、role_code VARCHAR(12)、session_version BIGINT、expires_at DATETIME(6)。

物理外键包括 user_id 引用 local_account 的 user_id。

### stage_track

字段包括 id CHAR(36)、title VARCHAR(90)、mime_type VARCHAR(24)、audio LONGBLOB、created_at DATETIME(6)。

建表与后续 ALTER 未声明物理外键。

### stage_music_preference

字段包括 id TINYINT、track_id CHAR(36)。

物理外键包括 track_id 引用 stage_track 的 id。
