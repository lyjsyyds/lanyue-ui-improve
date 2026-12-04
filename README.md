# 蓝月ui改进 (Lanyue UI Improve)

在侧栏「工作区 / WorkSpaces」标题上套一圈暗色圆环按钮：点一下收起下方的工作区会话列表与分组，再点展开。

## 功能

- **暗色圆环**：标题变成一枚 24px 高的圆角 chip，1px 描边取自 `--dsw-alias-label-primary`——浅色主题近黑、深色主题自动翻转成浅色环，两套主题都读得清。
- **一键收起 / 展开**：点击隐藏下方整块工作区会话与分组；左侧小三角朝下表示展开、朝右表示已收起。折叠态底色与描边同步加重，和 hover 区分开。
- **状态记忆**：收起状态写在 `localStorage` 的 `lanyue-ui-improve.workspace-folded`，刷新、重开窗口都保持，多标签页之间用 `storage` 事件互相同步。
- **搜索自动让路**：收起后点开放大镜搜索，列表临时恢复显示；搜索收起后自动回到折叠态。判定读的是宿主自己的展开位（搜索框仅在展开时带 `tabIndex=0`），不用焦点——宿主按 Esc 关搜索时不 blur，用焦点判断会永久卡在「露出」状态。
- **键盘可达**：chip 为 `role="button"` + `tabindex="0"`，Enter / Space 切换（忽略长按重复），焦点环照抄宿主的 `--dsw-focus-ring-*` 并内缩 2px，避免被 `.sectionLabel` 的 `overflow:hidden` 裁掉。`aria-expanded`、`aria-controls`、`title` 与真实状态同步。

## 实现要点

侧栏区块头没有给标题预留 slot，因此插件不重渲染任何宿主组件，只装饰宿主已经暴露的两个稳定挂点：

| 挂点 | 用途 |
| --- | --- |
| `[data-sidebar-workspace-header]` | 区块头行，取其**直接子** `span` 作为标题挂 chip；取不到（rail 窄栏）就不装饰，避免误伤别的元素 |
| `[data-sidebar-list-area]` | 其下方的列表容器，折叠时 `display:none` |

- 状态挂在 `data-lanyue-*` 属性上而不是 className：React 重写 `className`（`searchExpanded`、`wide` 切换都会重写）时不会碰这些属性，圆环因此不会因为一次重渲染消失。
- DOM 变更用 `MutationObserver` 合并处理：首次同步走同步路径，抢在侧栏第一次绘制之前落地；之后按帧合并，避免聊天流式输出时每帧全量扫描。
- 装饰前把节点的 `title` / `aria-*` / `role` / `tabindex` 原值记进 `WeakMap`，卸载或节点被替换时**还原**而不是删除。
- 样式只用主题 token（`--dsw-alias-label-primary/secondary`、`--dsw-radius-sm`、`--dsw-alias-interactive-bg-hover`、`--dsw-focus-ring-*`、`--ds-ease-in-out`），不引入任何 Harness Client 包或外部字体/图片资源；基础规则用双属性选择器提高特异性，压住宿主 `.sectionLabel`（`0,1,0`）的 `line-height`/`transition` 不被注入顺序反超。

## 安装

已通过 Plugin Manager 的 `install_bundle` 安装到 `desktop` profile，以 `link:` 方式指向本目录，改文件后刷新页面即生效：

```
target: D:\Agent\插件-dsh\lanyue-ui-improve
```

## 已知边界

- 侧栏处于 rail（窄栏）模式时宿主不渲染这个标题，chip 不出现，折叠也不生效——属于预期，不会出现「折起来却没法展开」的死状态。
- 折叠是瞬时收放（`display:none`），不做高度动画；侧栏原本滚到底时折叠会让滚动位置回弹一次。
- 折叠只影响侧栏列表的显示，会话、分组数据与排序不受影响。
- 插件不接管滚轮/拖拽等侧栏交互，也不改任何其他区块。
