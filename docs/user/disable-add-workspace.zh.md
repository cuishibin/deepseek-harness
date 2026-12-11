---
description: "使用 disable-add-workspace 覆盖层移除 Web 界面中的新增工作区入口。"
---

# 禁止在 Web 界面新增工作区

[English](disable-add-workspace.md) | 中文

## 摘要

当操作者只能采用既有工作区时，对 Web profile 应用 `disable-add-workspace` 覆盖层。该覆盖层移除全部新增工作区入口：侧栏添加按钮、"Add workspace…" 菜单项和 `workspace.add` 快捷键。既有工作区照常打开，`workspace/create` RPC 对直接调用它的客户端仍然可用。

## 目录

- [启用限制](#enable-the-restriction)
- [范围与限制](#scope-and-limits)
- [开发说明](#dev-note)

-----

<a id="enable-the-restriction"></a>
## 启用限制

将以下 patch 追加到 Web profile 的 `$DSH_HOME/profiles/<profile>/cordis.patch.yml`，保留既有条目。若 `DSH_HOME` 未设置，使用 `~/.dsh`：

```yaml
- id: directory-picker
  disabled: true
- insert:
    - id: directory-picker-browse
      name: '@deepseek-ai/dsh-host-directory-picker-browse'
```

修改 patch 后重启该 profile。该 patch 定位 Web 组合包的 `directory-picker` 行，并在原位插入 browse 后端。`headless`、`sdk`、`sdk-minimal` 和 `acp` profile 没有这一行，Loader 会警告条目不存在并跳过该 patch。

在源码 checkout 中，同一 patch 位于 [disable-add-workspace.overlay.yml](../../apps/cli/config/examples/disable-add-workspace.overlay.yml)。无需启动 Web 服务器即可检查其效果：

```sh
pnpm dsh --profile web --patch apps/cli/config/examples/disable-add-workspace.overlay.yml --dump-config
```

组合后的 `directory-picker` 行带有 `disabled: true`，其后跟随一个 `directory-picker-browse` 行。启动该 profile 时保留该覆盖层，或将 patch 保存在上面的 profile 文件中。[profile 参考](../../apps/cli/README.zh.md#profiles)说明了 patch 优先级与配置检查。

<a id="scope-and-limits"></a>
## 范围与限制

该限制隐藏的是选择器，不是能力：客户端通过 JSON-RPC 以主机路径调用 `workspace/create` 仍会创建工作区。将此覆盖层视为面向人工使用的界面选择，而不是访问控制边界。

全新 profile 的首次运行仍会通过控制器自身的初始化路径创建默认工作区；该覆盖层只移除用户驱动的选取流程。

<a id="dev-note"></a>
## 开发说明

ui-workspace 以目录流槽位中的 occupant 作为每个新增入口的开关。自适应目录选择器的浏览器端仅在 Host 发布后端通告时注册这些 occupant；禁用 `directory-picker` 行即移除通告，而插入的 browse 后端保留了 `workspace-controller` 注入的 `ctx.directoryPicker` 服务。
