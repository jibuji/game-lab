---
name: spire-contest
description: "只读审查：规划角度、并行审查、汇总结论（不含写调用，不租 worktree）（运行此 workflow）"
---

<!-- generated-by: workflow-skill -->

`spire-contest` 是本项目的 workflow（本文件由 workflow-skill 生成；首行的生成标记是「可覆盖」的唯一依据，手改的内容会被 sync 覆盖）。

## 运行

1. 用户要运行 `spire-contest`（或任务描述与 description 匹配）时，调用用户级 `workflow` skill 执行 `run.js run spire-contest`（`run.js` 在该 skill 安装目录的 `scripts/` 下）。
2. 预计较长的任务放到后台执行，轮询 `run.js status <runId>` 看进度与结果，不要在前台干等。
3. `status` 显示 `waiting_approval`（`run` 以退出码 2 结束）＝脚本到了人工确认点：向用户转述确认信息，按答复执行 `run.js approve <runId> --yes` 或 `--no`，然后 `run.js resume <runId>` 继续。

## 入参

调用前先按下面的入参表向用户收齐必填参数——不要先跑一次、等报缺 key 再回来问。
传参：`run.js run spire-contest --arg <key>=<值>`（可多次；JSON 形态 `--arg-json '<json>'`）。

| key | type | required | description |
|---|---|---|---|
| target | string | 否 | 审查对象，默认整个仓库 |

## 编辑

修改 `.agents/workflows/spire-contest/workflow.js` 后跑 `run.js validate spire-contest` 校验；改了 `description` / `args` 后跑 `run.js sync spire-contest` 刷新本入口。执行 `delete` / `rename` 前必须先向用户确认。

## 用户级 skill 未安装时

本入口只是「怎么调执行器」的指引；执行器在用户级 `workflow` skill 里。克隆来的项目可能没装它（此时 `run.js` 找不到）：先提示用户安装 `workflow` skill，装好后跑 `run.js sync spire-contest` 恢复本入口。
