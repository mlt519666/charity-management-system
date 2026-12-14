# LINK公益

## Architecture & Playbook

Vue 与 TypeScript 组织三端任务界面，Three.js 绘制轻量互动场景。Java 模块化单体与 MySQL 保存账号、审核版本、配额和账本，数据库事务、唯一约束及持久任务处理重试与并发正确性。同源 Nginx 与 Compose 提供交付入口。

通用方案、PRD 触发词与取舍记录在独立的 [engineering-playbook](https://github.com/mlt519666/engineering-playbook)。本项目的 [脱敏案例](https://github.com/mlt519666/engineering-playbook/blob/main/cases/three-portal-interaction.md)、[选型 ADR](https://github.com/mlt519666/engineering-playbook/blob/main/adr/0005-three-portal-stack.md)、[前端演进](https://github.com/mlt519666/engineering-playbook/blob/main/templates/frontend/business-scene.md)和[事务模板](https://github.com/mlt519666/engineering-playbook/blob/main/templates/backend-concurrency/transactional-workflow.md)均链接回源码证据。

业务功能基线为 77b67a0，文档基线为 2d4bdec。历史验证包含业务回归、公网协议与手机视口模拟。吞吐、P99、容量与真实手机帧率尚无同条件基准，不能据此承诺性能。新项目按需求参考，完成后按[增量维护协议](https://github.com/mlt519666/engineering-playbook/blob/main/MAINTENANCE.md)回填已验证经验。

LINK公益是一个三端公益流程演示系统。用户在星河场景里查看项目、模拟捐赠和参加演出。组织方管理资质与募集项目，平台后台负责审核、财务、内容和权限。三端共用 Java 服务和 MySQL 数据，所有捐赠与退款均为模拟交易。

## 在线体验

公网 IP 验收入口使用主机 8081 端口映射到 Nginx 的 80 端口，三端和 API 共用该入口。直接打开下方地址即可在线体验，普通用户可以自行注册。组织方和平台人员按资料清单申请开户。

| 8081 验收入口 | 地址 |
| --- | --- |
| 用户端 | [打开用户端](http://8.134.14.88:8081/) |
| 组织方 | [打开组织工作台](http://8.134.14.88:8081/org/) |
| 平台后台 | [打开平台后台](http://8.134.14.88:8081/admin/) |
| 往期配乐 | [免登录试听](http://8.134.14.88:8081/?listen=24897847-b6cc-47c3-8d2d-f9c1084950ff) |

服务器使用持久数据卷和自动重启策略。该 IP 入口使用 HTTP，建议用测试账号验收。需要 HTTPS 时可使用下方入口。

手机触屏设备采用较低的 3D 渲染分辨率上限，以减轻河岸、多人互动和舞台场景的绘制负担。

| 入口 | 需要的身份 | 可以做什么 |
| --- | --- | --- |
| [用户端](https://adipex-geographic-businesses-racks.trycloudflare.com/) | 普通用户，可自行注册 | 探索星河、养小猪、和好友共舞、观演、模拟捐赠 |
| [组织方](https://adipex-geographic-businesses-racks.trycloudflare.com/org/) | 通过开户审核的组织账号 | 更新机构资质、创建项目、查看募集、提交进展与结项 |
| [平台后台](https://adipex-geographic-businesses-racks.trycloudflare.com/admin/) | 按清单登记的平台账号 | 按岗位管理项目、资质、财务、内容、用户规则或舞台音乐 |

三个入口共用登录页，可以选「记住此设备」在 14 天内恢复登录。公网示范站使用临时 HTTPS 地址。[舞台场次与选座说明](docs/cloud-stage-playtest.md) · [长期访问与部署](deploy/STABLE-ACCESS.md)

## 界面与使用说明

### 用户端

![用户端星河、小猪及沿河导航](docs/screenshots/user.png)

用方向键或手机场景按钮移动小猪。沿河导航可进入公益项目、爱心箱、许愿树、河灯及捐赠记录。在「附近小猪」搜索、加好友、发起共舞或查看互动日志。[用户端说明书](docs/user-guide.md)

![星河大舞台的过桥、选座、上台和音乐控件](docs/screenshots/stage.png)

错过演出时，可打开「大舞台 → 往期配乐」试听已结束场次的自定义配乐，也可直接打开免登录播放器。[打开往期配乐](https://adipex-geographic-businesses-racks.trycloudflare.com/?listen=)

### 组织方

![组织工作台及四个竖牌入口](docs/screenshots/organization.png)

按平台资料清单填报机构名称、统一社会信用代码、资质材料编号和有效期，审核通过后登录。可创建项目并送审，在募集看板查看净额与脱敏捐赠记录。[组织方说明书](docs/organization-guide.md)

### 平台后台

![平台工作台及审核、财务、内容、用户与审计入口](docs/screenshots/platform.png)

工作台按岗位开放模块。项目由一人审核、另一人确认上架。系统管理员管理平台开户清单，资质与舞台管理员维护组织注册资料和配乐。[平台后台说明书](docs/platform-guide.md)

## 一条完整业务流程

1. 平台录入组织演示资质，组织方用对应资料申请开户。平台审核通过后，组织账号可登录。
2. 组织方保存募集草稿，从募集看板送审。第一位平台人员审核通过，第二位确认上架。
3. 普通用户查看项目公示，可参加舞台演出或在爱心箱发起模拟捐赠。提交前核对金额、时间、项目和机构。
4. 财务可查模拟账本、退款和演示票据。组织方可提交进展或结项，经审核后在用户端公示。

## 本地运行

需要支持 Linux 容器的 Docker 和 Compose。首次构建会下载依赖。

```sh
docker compose up --build -d --wait
```

| 服务 | 本地地址 |
| --- | --- |
| 用户端 | [127.0.0.1:8088](http://127.0.0.1:8088/) |
| 组织方 | [127.0.0.1:8088/org/](http://127.0.0.1:8088/org/) |
| 平台后台 | [127.0.0.1:8088/admin/](http://127.0.0.1:8088/admin/) |
| 健康检查 | [/api/v1/health](http://127.0.0.1:8088/api/v1/health) |

内网体验可设置主机 IPv4 为 `CHARITY_LAN_IP`，再运行 `docker compose -f compose.yaml -f compose.lan.yaml up --build -d --wait`。其他设备在同一内网访问该 IP 的 8088 端口。

## 源码与构建

项目架构、技术栈、业务流程、数据库 ER 图、56 张业务表字段及故障处理见 [技术设计与运维说明](docs/technical-design.md)。可下载 [Word 文档](docs/LINK公益技术设计与运维说明.docx)。

- `apps/web`、`apps/org`、`apps/admin` 是三个 Vue 3 / TypeScript 前端，`apps/shared` 提供共用组件。
- `services/backend` 使用 Java 21、Spring Boot、MySQL 8.4 和 Flyway，`contracts/openapi/local-v1.json` 记录 API。
- `pnpm typecheck` 检查前端类型，`pnpm contract:check` 检查 API 合约。启动本地环境后可运行 `pnpm smoke` 验收业务。
- 下载最近成功的 **Preview integration** 构建产物，可取得源码与 Compose 压缩包、包含三端的 JAR 和 SHA256 校验文件。[GitHub Actions](https://github.com/mlt519666/charity-management-system/actions)
