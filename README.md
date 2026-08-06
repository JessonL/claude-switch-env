# claude-switch

Claude Code 模型厂商快速切换工具。在多个模型厂商之间一键切换 `settings.json` 的 `env` 配置，让日常 vibe coding 不再被单一厂商限制。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D16-brightgreen)](https://nodejs.org)

## 为什么需要这个工具？

Claude Code 的模型厂商配置（API Key、Base URL、模型映射）写在 `~/.claude/settings.json` 的 `env` 字段中。当你订阅了多个厂商（方舟、DeepSeek、GLM、Kimi、阿里百炼…），每次切换都要手动改 JSON，容易出错，也容易忘记备份。

`claude-switch` 把每个厂商的配置抽成独立的 profile 文件，一条命令切换，自动备份，安全省心。

## 安装

```bash
git clone https://github.com/JessonL/claude-switch-env.git
cd claude-switch-env
npm link
```

安装后 `claude-switch` 命令全局可用。

> **依赖**：Node.js ≥ 16。零外部依赖，仅使用 Node.js 内置模块。

## 快速开始

```bash
# 首次运行自动初始化：
#   - 从当前 settings.json 创建方舟配置
#   - 生成 DeepSeek / GLM / Kimi / 阿里百炼 模板
claude-switch

# 编辑模板，填入真实 API Key
claude-switch edit ds
claude-switch edit glm
claude-switch edit kimi
claude-switch edit bailian

# 完工！现在可以一键切换
claude-switch ds
```

## 命令参考

| 命令 | 说明 |
|------|------|
| `claude-switch` | 交互式选择厂商 |
| `claude-switch <id>` | 直接切换到指定厂商 |
| `claude-switch list` | 列出所有厂商，高亮当前使用的 |
| `claude-switch current` | 显示当前厂商详情（API Key 自动脱敏） |
| `claude-switch add` | 交互式添加新厂商 |
| `claude-switch edit <id>` | 用 `$EDITOR` 打开厂商配置文件 |
| `claude-switch remove <id>` | 删除厂商（自动备份，可恢复） |
| `claude-switch backup` | 手动备份当前 `settings.json` |
| `claude-switch setup` | 重新扫描/初始化配置 |
| `claude-switch help` | 显示帮助 |

## 内置厂商模板

| ID | 厂商 | Anthropic 兼容端点 |
|----|------|-------------------|
| `ark` | 方舟 (Ark) | `https://ark.cn-beijing.volces.com/api/coding` |
| `ds` | DeepSeek | `https://api.deepseek.com/anthropic` |
| `glm` | 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4/anthropic` |
| `kimi` | Kimi (Moonshot) | `https://api.moonshot.cn/anthropic` |
| `bailian` | 阿里百炼 | `https://dashscope.aliyuncs.com/compatible-mode/anthropic` |

> 端点 URL 和模型名均为常见值，首次使用前请通过 `claude-switch edit <id>` 确认是否正确。

## 目录结构

```
~/.claude/
├── settings.json              # Claude Code 实际读取（由本工具修改）
└── providers/                 # 厂商配置目录（权限 700）
    ├── ark.json               # 方舟配置
    ├── ds.json                # DeepSeek 配置
    ├── glm.json               # 智谱 GLM 配置
    ├── kimi.json              # Kimi 配置
    ├── bailian.json           # 阿里百炼配置
    ├── .current               # 当前厂商标记
    └── .backup/               # 切换前自动备份
```

## 配置文件格式

```json
{
  "name": "方舟 (Ark)",
  "env": {
    "ANTHROPIC_AUTH_TOKEN": "your-api-key",
    "ANTHROPIC_BASE_URL": "https://ark.cn-beijing.volces.com/api/coding",
    "ANTHROPIC_MODEL": "deepseek-v4-pro",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "kimi-k2.7-code",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "deepseek-v4-pro",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "deepseek-v4-flash",
    "ANTHROPIC_DEFAULT_FABLE_MODEL": "kimi-k2.7-code",
    "CLAUDE_CODE_SUBAGENT_MODEL": "deepseek-v4-flash",
    "CLAUDE_CODE_EFFORT_LEVEL": "max",
    "API_TIMEOUT_MS": "600000",
    "CLAUDE_CODE_AUTO_COMPACT_WINDOW": "1000000",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1"
  }
}
```

### 环境变量说明

| 变量 | 说明 |
|------|------|
| `ANTHROPIC_AUTH_TOKEN` | API Key |
| `ANTHROPIC_BASE_URL` | Anthropic 兼容端点 URL |
| `ANTHROPIC_MODEL` | 默认模型 |
| `ANTHROPIC_DEFAULT_OPUS_MODEL` | Opus 级别模型 |
| `ANTHROPIC_DEFAULT_SONNET_MODEL` | Sonnet 级别模型 |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL` | Haiku 级别模型 |
| `ANTHROPIC_DEFAULT_FABLE_MODEL` | Fable 级别模型 |
| `CLAUDE_CODE_SUBAGENT_MODEL` | 子 Agent 模型 |
| `CLAUDE_CODE_EFFORT_LEVEL` | 推理深度（`low` / `medium` / `high` / `xhigh` / `max`） |
| `API_TIMEOUT_MS` | API 超时时间（毫秒） |
| `CLAUDE_CODE_AUTO_COMPACT_WINDOW` | 自动压缩上下文窗口 |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | 设为 `1` 禁用非必要网络请求 |

## 安全特性

- **文件权限 600**：所有配置文件仅文件所有者可读写，目录权限 700
- **自动备份**：每次切换前自动备份当前 `settings.json`，带时间戳存储在 `.backup/` 目录
- **Key 脱敏**：`current` 命令仅展示 API Key 前 12 个字符
- **占位符检测**：切换时检测到未配置的 Key（含 `YOUR_`、`PLACEHOLDER` 等占位符）会拒绝切换并提示
- **非 env 字段保留**：切换时只替换 `env` 块，`theme`、`hooks`、`permissions` 等字段完整保留
- **软删除**：`remove` 命令将配置移至 `.backup/` 目录而非直接删除

## 使用示例

### 交互式切换

```bash
$ claude-switch

选择模型厂商:

   ★ [1] 方舟 (Ark) → deepseek-v4-pro  ●
     [2] DeepSeek → deepseek-chat  ●
     [3] 智谱 GLM → glm-4-plus  ○ (未配置Key)
     [4] Kimi (Moonshot) → kimi-k2.7-code  ○ (未配置Key)
     [5] 阿里百炼 → qwen-plus  ○ (未配置Key)

  [q] 退出

输入编号 (1-5): 2
✓ 已备份当前配置 → settings-2026-08-06T01-00-00.json
✓ 已切换到 DeepSeek
   模型: deepseek-chat
   端点: https://api.deepseek.com/anthropic
```

### 快捷切换

```bash
$ claude-switch ark
✓ 已切换到 方舟 (Ark)
```

### 查看当前状态

```bash
$ claude-switch current

当前厂商: 方舟 (Ark) [ark]
──────────────────────────────────────
  ANTHROPIC_AUTH_TOKEN = ark-35fd53f0***
  ANTHROPIC_BASE_URL = https://ark.cn-beijing.volces.com/api/coding
  ANTHROPIC_MODEL = deepseek-v4-pro
  ...
```

### 添加新厂商

```bash
$ claude-switch add

添加新的模型厂商

  厂商 ID (简短英文, 如 "openai"): openai
  显示名称 (如 "OpenAI"): OpenAI
  Anthropic 兼容端点 URL: https://api.openai.com/v1
  API Key: sk-xxx
  默认模型名称: gpt-4o

✓ 已添加 "OpenAI" (openai)
```

### 回滚配置

```bash
# 查看备份
ls ~/.claude/providers/.backup/

# 恢复指定备份
cp ~/.claude/providers/.backup/settings-2026-08-06T01-00-00.json ~/.claude/settings.json
```

## License

MIT © [JessonL](https://github.com/JessonL)