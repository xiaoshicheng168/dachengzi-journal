# 公开文章候选发布

沿用心想世程·网站公开内容库、P2.2 读取器、Pages 静态发布及 Vercel 受保护预览。正式发布需要独立验收和本人授权。

## 星语与本人

1. 在公开库维护文章，修改前先将审核状态改为待审核。写稿期间网站沿用上次通过版。正文沿用 P2.2 平铺段落、二级标题、引用、无序列表。不读取内嵌页面或外部附件。
2. 选定稳定的英文小写 slug，唯一标识填 `site:<slug>`。既有文章不改 slug，标题和摘要可更新。来源选用现有选项。公开内容不能包含私有台账、成本或内部地址。
3. 本人审核后设置已审核和已发布。需要下架时明确设置已撤下。删除页面、取消共享、查询为空都不能代表撤下。
4. 全库 6 篇（ai-cognitive-delegation、why-a-pharma-person-started-using-ai、what-i-learned-at-cpu、pharma-review-with-ai、learning-to-become-a-learner、a-day-without-my-phone）统一由公开内容库 + `content/publications.json` 管理，不再内置在代码里。新文章需指定已获现有集成访问权限的页面，自动继承文章页、二维码及文章思想卡。

## OpenBot

在独立内容分支使用 Node 22 和原项目依赖。从原有受控运行环境注入 P2.2 的 NOTION_TOKEN、NOTION_DATA_SOURCE_ID、NOTION_PAGE_ID。不要打印、复制或提交凭据。首次接入新文章需明确选中对应页面并设 NOTION_SLUG，默认只处理 ai-cognitive-delegation。以下命令均不推送。

```sh
npm run content -- sync          # 单篇同步（NOTION_SLUG 指定）
npm run content -- sync --all    # 全库分页只读同步（6 篇统一）
git diff -- content/publications.json
```

- held 表示保留上次通过版。unchanged 表示内容指纹相同。两者都跳过构建与提交。已有导出目录可能属于更早的操作，不据此发布。
- staged 表示独立导出并校验通过。检查 out 下的文章、首页目录、模块、RSS、sitemap 和分享。若要重新预览，用 `CONTENT_MODE=off npm run build:preview`。本地按原流程从 out 查看。
- 只提交人工确认可永久公开的 `content/publications.json` 变更到独立候选分支。它只包含公开字段、公开正文与撤下 slug。严禁将原始响应、调试数据、输出目录或内部记录提交到公开仓库。勿使用历史 publish-weekly 脚本。线上预览由现有 codex/notion-publish 分支承载，固定读取同一快照，避免预览和 Pages 构建时再次读取可变内容。
- GitHub Pages 不直接读 Notion。同步成功不等于网站已更新。仍需 AI Brain 独立验收及本人确认后走既有发布流程。失败时停止，检查内容状态，不要上传失败构建的 out。
- 回退某篇更新可在同一工作树使用 `npm run content -- rollback <该次同步返回的before完整摘要> <slug>`。本地副本位于已忽略的 outputs/publication。命令只替换该篇，不倒退其他文章。下次同步前请修正 Notion 源，以免下一轮再次引入错误。已撤下的文章不能直接回退，重新审核、发布后再同步。
- 撤下后应复核正式地址 404、首页列表与关联模块、RSS、sitemap，以及旧预览地址、社交平台缓存和 CDN。旧提交、历史部署、阅读器副本、已保存图片不会随静态重建消失。涉及敏感误发时转交 AI Brain 处理历史副本，不能把撤下等同于清除全网记录。

## 长期内容边界（本人 2026-12-22 补充）

- `content/publications.json` 内容快照只承载内容（标题/摘要/正文/分类/模块/类型/标签/日期/封面/slug/唯一标识/来源），不混入主题、布局、组件或装修配置。
- 稳定保留 slug、module、type 关联键；主题、布局演进与新增模块不要求重新迁移内容，内容与视觉展示解耦。
- 展示层（主题/布局/组件/视觉素材）在 `app/content/modules.ts`、`profile.ts`、`study.ts`、`app/home/*`、`app/share/*` 等，模块用稳定 key 关联。
- P1 不开发可视化装修后台；不新增专项、系统、台账或重复文档。

## 自动同步与回写

- 定时工作流 `.github/workflows/notion-sync.yml` 每 15 分钟读取官方 Notion API 全库，仅在内容变化且校验通过时提交 `content/publications.json` 到 main 并触发 Pages 部署；支持 `workflow_dispatch` 手动触发。
- 并发锁防重入；失败即停、不提交、不覆盖线上，保留上次成功快照与单篇回滚命令。
- 回写字段（`同步状态` 待同步/已上线/失败、`最近同步时间`、必要时 `同步说明`）只写回 Notion 公开内容库，不新增飞书台账；回写字段不进入内容指纹，快照无变化不提交、不构建，避免重复循环。
- 三段成功口径：构建结果 → 部署结果 → 线上实测（目标 URL、标题/摘要/正文、目录、RSS、sitemap）通过后，才回写「已上线 + 时间」；失败回写失败阶段与原因，不覆盖线上快照。
- 密钥只存 GitHub Secrets（NOTION_TOKEN / NOTION_DATA_SOURCE_ID / NOTION_PAGE_ID）与受控环境，不进前端、日志、构建产物或分享内容。

## 运营与成本

以唯一标识关联原飞书台账中的来源记录、作品链接和各平台 URL，不将这些内部字段发送到浏览器。每次命令完成后立即取本地 `outputs/publication/last-run.json` 归入现有台账，下一次运行会覆盖。该记录只描述一次同步，包含时间、结果、实际请求和构建次数、程序耗时及本步骤的模型和媒体成本。未知项保留 null。研发、固定订阅、单篇内容各自核算，订阅额度与 API 现金支出分开。创作模型用量、人工、生成媒体及重试费用以原平台和人工记录为准。
