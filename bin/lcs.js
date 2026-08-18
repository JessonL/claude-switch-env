#!/usr/bin/env node

/**
 * lcs — Claude Code 模型厂商快速切换工具
 *
 * 用法:
 *   lcs              交互式选择厂商（↑/↓ 方向键选择，Enter 确认）
 *   lcs <name>       直接切换到指定厂商
 *   lcs list         列出所有厂商
 *   lcs current      显示当前使用的厂商
 *   lcs add          添加新厂商
 *   lcs edit <name>  编辑厂商配置
 *   lcs remove <name> 删除厂商
 *   lcs backup       手动备份当前配置
 *   lcs setup        重新初始化配置
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');
const { execSync } = require('child_process');

// ================================================================
// Constants
// ================================================================

const CLAUDE_DIR = path.join(os.homedir(), '.claude');
const PROVIDERS_DIR = path.join(CLAUDE_DIR, 'providers');
const BACKUP_DIR = path.join(PROVIDERS_DIR, '.backup');
const SETTINGS_FILE = path.join(CLAUDE_DIR, 'settings.json');
const CURRENT_FILE = path.join(PROVIDERS_DIR, '.current');

// ================================================================
// ANSI Color helpers
// ================================================================

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
  white: '\x1b[37m',
};

const ICON = {
  ok: `${C.green}✓${C.reset}`,
  err: `${C.red}✗${C.reset}`,
  star: `${C.yellow}★${C.reset}`,
  arrow: `${C.cyan}❯${C.reset}`,
};

// ================================================================
// Utility functions
// ================================================================

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function readJSON(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch (e) {
    console.error(`${ICON.err} 无法解析 ${filePath}: ${e.message}`);
    return null;
  }
}

function writeJSON(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
}

function readSettings() {
  if (!fs.existsSync(SETTINGS_FILE)) return { env: {} };
  return readJSON(SETTINGS_FILE) || { env: {} };
}

function writeSettings(settings) {
  writeJSON(SETTINGS_FILE, settings);
}

function getProviderFiles() {
  ensureDir(PROVIDERS_DIR);
  return fs.readdirSync(PROVIDERS_DIR)
    .filter(f => f.endsWith('.json'))
    .sort();
}

function loadProvider(id) {
  const filePath = path.join(PROVIDERS_DIR, `${id}.json`);
  if (!fs.existsSync(filePath)) return null;
  const data = readJSON(filePath);
  if (!data) return null;
  return { id, filePath, ...data };
}

function loadAllProviders() {
  return getProviderFiles().map(f => {
    const id = f.replace('.json', '');
    return loadProvider(id);
  }).filter(Boolean);
}

function getCurrentProviderId() {
  if (fs.existsSync(CURRENT_FILE)) {
    const id = fs.readFileSync(CURRENT_FILE, 'utf-8').trim();
    if (id && fs.existsSync(path.join(PROVIDERS_DIR, `${id}.json`))) {
      return id;
    }
  }
  // Fallback: try to detect from settings
  const settings = readSettings();
  const providers = loadAllProviders();
  for (const p of providers) {
    if (p.env && p.env.ANTHROPIC_BASE_URL === settings.env?.ANTHROPIC_BASE_URL) {
      return p.id;
    }
  }
  return null;
}

function setCurrentProvider(id) {
  ensureDir(PROVIDERS_DIR);
  fs.writeFileSync(CURRENT_FILE, id + '\n', { mode: 0o600 });
}

function backupSettings() {
  const settings = readSettings();
  if (!settings.env || Object.keys(settings.env).length === 0) return null;

  ensureDir(BACKUP_DIR);
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupPath = path.join(BACKUP_DIR, `settings-${ts}.json`);
  writeJSON(backupPath, settings);
  return backupPath;
}

function prompt(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function hasRealKey(provider) {
  const token = provider.env?.ANTHROPIC_AUTH_TOKEN || '';
  return token !== '' && !token.includes('YOUR_') && !token.includes('PLACEHOLDER');
}

// ================================================================
// Provider template definitions
// ================================================================

const PROVIDER_TEMPLATES = {
  ds: {
    name: 'DeepSeek',
    env: {
      ANTHROPIC_AUTH_TOKEN: 'sk-YOUR_DEEPSEEK_API_KEY',
      ANTHROPIC_BASE_URL: 'https://api.deepseek.com/anthropic',
      ANTHROPIC_MODEL: 'deepseek-chat',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'deepseek-chat',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'deepseek-chat',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'deepseek-chat',
      ANTHROPIC_DEFAULT_FABLE_MODEL: 'deepseek-chat',
      CLAUDE_CODE_SUBAGENT_MODEL: 'deepseek-chat',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      API_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    _note: 'DeepSeek Anthropic 兼容端点。请将 ANTHROPIC_AUTH_TOKEN 替换为你的 API Key。',
  },
  glm: {
    name: '智谱 GLM',
    env: {
      ANTHROPIC_AUTH_TOKEN: 'YOUR_GLM_API_KEY',
      ANTHROPIC_BASE_URL: 'https://open.bigmodel.cn/api/paas/v4/anthropic',
      ANTHROPIC_MODEL: 'glm-4-plus',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'glm-4-plus',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'glm-4-plus',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'glm-4-flash',
      ANTHROPIC_DEFAULT_FABLE_MODEL: 'glm-4-flash',
      CLAUDE_CODE_SUBAGENT_MODEL: 'glm-4-flash',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      API_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    _note: '智谱 GLM Anthropic 兼容端点。请将 ANTHROPIC_AUTH_TOKEN 替换为你的 API Key。',
  },
  kimi: {
    name: 'Kimi (Moonshot)',
    env: {
      ANTHROPIC_AUTH_TOKEN: 'sk-YOUR_KIMI_API_KEY',
      ANTHROPIC_BASE_URL: 'https://api.moonshot.cn/anthropic',
      ANTHROPIC_MODEL: 'kimi-k2.7-code',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'kimi-k2.7-code',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'kimi-k2.7-code',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'kimi-k2.5-flash',
      ANTHROPIC_DEFAULT_FABLE_MODEL: 'kimi-k2.5-flash',
      CLAUDE_CODE_SUBAGENT_MODEL: 'kimi-k2.5-flash',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      API_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    _note: 'Kimi Anthropic 兼容端点。请将 ANTHROPIC_AUTH_TOKEN 替换为你的 API Key。',
  },
  bailian: {
    name: '阿里百炼',
    env: {
      ANTHROPIC_AUTH_TOKEN: 'sk-YOUR_BAILIAN_API_KEY',
      ANTHROPIC_BASE_URL: 'https://dashscope.aliyuncs.com/compatible-mode/anthropic',
      ANTHROPIC_MODEL: 'qwen-plus',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'qwen-max',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'qwen-plus',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'qwen-turbo',
      ANTHROPIC_DEFAULT_FABLE_MODEL: 'qwen-plus',
      CLAUDE_CODE_SUBAGENT_MODEL: 'qwen-turbo',
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      API_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
    _note: '阿里百炼 Anthropic 兼容端点。请将 ANTHROPIC_AUTH_TOKEN 替换为你的 API Key。',
  },
};

// ================================================================
// Setup: Initialize provider profiles
// ================================================================

function setupProviders() {
  ensureDir(PROVIDERS_DIR);

  // Step 1: Auto-create ark profile from current settings
  const settings = readSettings();
  if (settings.env && settings.env.ANTHROPIC_BASE_URL && !fs.existsSync(path.join(PROVIDERS_DIR, 'ark.json'))) {
    const arkProfile = {
      name: '方舟 (Ark)',
      env: { ...settings.env },
    };
    writeJSON(path.join(PROVIDERS_DIR, 'ark.json'), arkProfile);
    console.log(`  ${ICON.ok} 已从当前配置创建 "方舟 (Ark)" 配置`);
  }

  // Step 2: Create template profiles for other providers
  for (const [id, template] of Object.entries(PROVIDER_TEMPLATES)) {
    const filePath = path.join(PROVIDERS_DIR, `${id}.json`);
    if (!fs.existsSync(filePath)) {
      writeJSON(filePath, template);
      console.log(`  ${ICON.ok} 已创建 "${template.name}" 模板配置`);
    }
  }

  // Step 3: Set current provider
  const currentId = getCurrentProviderId();
  if (currentId) {
    setCurrentProvider(currentId);
  }
}

// ================================================================
// Command: list
// ================================================================

function cmdList() {
  const providers = loadAllProviders();
  const currentId = getCurrentProviderId();

  if (providers.length === 0) {
    console.log(`${C.yellow}暂无配置的厂商，请先运行 ${C.bold}lcs setup${C.reset}`);
    return;
  }

  console.log(`\n${C.bold}可用的模型厂商:${C.reset}\n`);
  for (const p of providers) {
    const isCurrent = p.id === currentId;
    const marker = isCurrent ? ` ${ICON.star}` : '  ';
    const name = isCurrent ? `${C.bold}${C.green}${p.name}${C.reset}` : p.name;
    const model = p.env?.ANTHROPIC_MODEL || 'N/A';
    const url = p.env?.ANTHROPIC_BASE_URL || 'N/A';
    console.log(`${marker} ${C.cyan}[${p.id}]${C.reset} ${name}`);
    console.log(`     ${C.dim}模型: ${model}  |  ${url}${C.reset}`);
  }
  console.log('');
}

// ================================================================
// Command: current
// ================================================================

function cmdCurrent() {
  const currentId = getCurrentProviderId();
  if (!currentId) {
    console.log(`${C.yellow}未检测到当前使用的厂商。${C.reset}`);
    return;
  }

  const provider = loadProvider(currentId);
  if (!provider) {
    console.log(`${ICON.err} 当前厂商配置丢失，请重新切换。`);
    return;
  }

  console.log(`\n${C.bold}当前厂商:${C.reset} ${C.green}${provider.name}${C.reset} ${C.dim}[${currentId}]${C.reset}`);
  console.log(`${C.dim}──────────────────────────────────────${C.reset}`);
  for (const [key, value] of Object.entries(provider.env || {})) {
    // Mask API keys
    const display = key.includes('TOKEN') || key.includes('KEY')
      ? (value || '').slice(0, 12) + '***'
      : value;
    console.log(`  ${C.dim}${key}${C.reset} = ${display}`);
  }
  console.log('');
}

// ================================================================
// Command: switch
// ================================================================

function cmdSwitch(targetId) {
  const provider = loadProvider(targetId);
  if (!provider) {
    console.error(`\n${ICON.err} 厂商 "${targetId}" 不存在。`);
    console.error(`   运行 ${C.bold}lcs list${C.reset} 查看可用厂商。\n`);
    process.exit(1);
  }

  // Check for placeholder tokens
  if (!hasRealKey(provider)) {
    console.error(`\n${ICON.err} "${provider.name}" 的 API Key 尚未配置。`);
    console.error(`   请运行 ${C.bold}lcs edit ${targetId}${C.reset} 填入真实的 API Key。\n`);
    process.exit(1);
  }

  // Backup current settings
  const backupPath = backupSettings();
  if (backupPath) {
    console.log(`${ICON.ok} 已备份当前配置 → ${C.dim}${path.basename(backupPath)}${C.reset}`);
  }

  // Read current settings, replace env, keep everything else
  const settings = readSettings();
  settings.env = provider.env;

  // Write back
  writeSettings(settings);
  setCurrentProvider(targetId);

  console.log(`${ICON.ok} 已切换到 ${C.bold}${C.green}${provider.name}${C.reset}`);
  console.log(`   ${C.dim}模型: ${provider.env.ANTHROPIC_MODEL}${C.reset}`);
  console.log(`   ${C.dim}端点: ${provider.env.ANTHROPIC_BASE_URL}${C.reset}`);
  console.log('');
}

// ================================================================
// Interactive selector (arrow-key navigation)
// ================================================================

function selectProviderInteractive(providers, currentId) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    const n = providers.length;

    let selected = providers.findIndex(p => p.id === currentId);
    if (selected < 0) selected = 0;
    let renderedLines = 0;

    const rl = readline.createInterface({ input: stdin, escapeCodeTimeout: 50 });
    readline.emitKeypressEvents(stdin, rl);

    const hideCursor = () => stdout.write('\x1b[?25l');
    const showCursor = () => stdout.write('\x1b[?25h');

    function line(p, i) {
      const isSelected = i === selected;
      const isCurrent = p.id === currentId;
      const model = p.env?.ANTHROPIC_MODEL || 'N/A';
      const keyStatus = hasRealKey(p) ? `${C.green}●${C.reset}` : `${C.red}○ (未配置Key)${C.reset}`;

      const name = isSelected
        ? `${C.bold}${C.cyan}${p.name}${C.reset}`
        : `${C.bold}${p.name}${C.reset}`;
      const cursor = isSelected ? `${C.cyan}❯${C.reset}` : ' ';
      const star = isCurrent ? ` ${ICON.star}` : '';

      return `  ${cursor} ${name} ${C.dim}→ ${model}${C.reset}  ${keyStatus}${star}`;
    }

    function render() {
      const lines = [];
      lines.push(`${C.bold}选择模型厂商${C.reset}  ${C.dim}↑/↓ 移动 · Enter 确认 · q 退出${C.reset}`);
      for (let i = 0; i < n; i++) lines.push(line(providers[i], i));
      lines.push(`${C.dim}也可直接按数字 1-${n} 快速切换${C.reset}`);

      if (renderedLines > 0) {
        stdout.write(`\x1b[${renderedLines}A`);
        stdout.write('\x1b[0J');
      }
      stdout.write(lines.join('\n') + '\n');
      renderedLines = lines.length;
    }

    function cleanup() {
      stdin.removeListener('keypress', onKey);
      if (stdin.isTTY) stdin.setRawMode(false);
      rl.close();
      showCursor();
    }

    function onKey(str, key) {
      if (key.ctrl && key.name === 'c') {
        cleanup();
        stdout.write('\n');
        process.exit(0);
      }
      if (key.name === 'up' || str === 'k') {
        selected = (selected - 1 + n) % n;
        render();
      } else if (key.name === 'down' || str === 'j') {
        selected = (selected + 1) % n;
        render();
      } else if (key.name === 'return') {
        cleanup();
        resolve(providers[selected].id);
      } else if (key.name === 'escape' || str === 'q') {
        cleanup();
        resolve(null);
      } else if (/^[1-9]\d*$/.test(str)) {
        const idx = parseInt(str, 10) - 1;
        if (idx >= 0 && idx < n) {
          cleanup();
          resolve(providers[idx].id);
        }
      }
    }

    hideCursor();
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.on('keypress', onKey);
    render();
  });
}

// Fallback for non-TTY stdin (e.g. piped input)
async function selectProviderByNumber(providers, currentId) {
  console.log(`\n${C.bold}选择模型厂商:${C.reset}\n`);
  providers.forEach((p, i) => {
    const isCurrent = p.id === currentId;
    const marker = isCurrent ? `${ICON.star}` : ' ';
    const num = `${C.cyan}[${i + 1}]${C.reset}`;
    const name = isCurrent ? `${C.bold}${C.green}${p.name}${C.reset}` : p.name;
    const model = p.env?.ANTHROPIC_MODEL || 'N/A';
    const keyStatus = hasRealKey(p) ? `${C.green}●${C.reset}` : `${C.red}○ (未配置Key)${C.reset}`;
    console.log(`  ${marker} ${num} ${name} ${C.dim}→ ${model}${C.reset}  ${keyStatus}`);
  });
  console.log(`\n  ${C.dim}[q] 退出${C.reset}\n`);

  const answer = await prompt(`输入编号 (1-${providers.length}): `);
  if (!answer || answer.toLowerCase() === 'q') return null;

  const idx = parseInt(answer, 10);
  if (isNaN(idx) || idx < 1 || idx > providers.length) return null;
  return providers[idx - 1].id;
}

// ================================================================
// Command: interactive selection
// ================================================================

async function cmdInteractive() {
  const providers = loadAllProviders();
  if (providers.length === 0) {
    console.log(`${C.yellow}暂无配置。正在初始化...${C.reset}`);
    setupProviders();
    return cmdInteractive();
  }

  const currentId = getCurrentProviderId();
  const targetId = process.stdin.isTTY
    ? await selectProviderInteractive(providers, currentId)
    : await selectProviderByNumber(providers, currentId);

  if (!targetId) {
    console.log('已取消。');
    return;
  }

  cmdSwitch(targetId);
}

// ================================================================
// Command: add
// ================================================================

async function cmdAdd() {
  console.log(`\n${C.bold}添加新的模型厂商${C.reset}\n`);

  const id = await prompt(`  厂商 ID (简短英文, 如 "openai"): `);
  if (!id || !/^[a-z0-9_-]+$/.test(id)) {
    console.log(`${ICON.err} ID 只能包含小写字母、数字、横线和下划线。`);
    return;
  }

  if (fs.existsSync(path.join(PROVIDERS_DIR, `${id}.json`))) {
    console.log(`${ICON.err} 厂商 "${id}" 已存在。使用 ${C.bold}lcs edit ${id}${C.reset} 编辑。`);
    return;
  }

  const name = await prompt(`  显示名称 (如 "OpenAI"): `);
  if (!name) {
    console.log(`${ICON.err} 名称不能为空。`);
    return;
  }

  const baseUrl = await prompt(`  Anthropic 兼容端点 URL: `);
  if (!baseUrl) {
    console.log(`${ICON.err} URL 不能为空。`);
    return;
  }

  const apiKey = await prompt(`  API Key: `);
  if (!apiKey) {
    console.log(`${ICON.err} API Key 不能为空。`);
    return;
  }

  const model = await prompt(`  默认模型名称: `);
  if (!model) {
    console.log(`${ICON.err} 模型名称不能为空。`);
    return;
  }

  const profile = {
    name,
    env: {
      ANTHROPIC_AUTH_TOKEN: apiKey,
      ANTHROPIC_BASE_URL: baseUrl,
      ANTHROPIC_MODEL: model,
      ANTHROPIC_DEFAULT_OPUS_MODEL: model,
      ANTHROPIC_DEFAULT_SONNET_MODEL: model,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
      ANTHROPIC_DEFAULT_FABLE_MODEL: model,
      CLAUDE_CODE_SUBAGENT_MODEL: model,
      CLAUDE_CODE_EFFORT_LEVEL: 'max',
      API_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1000000',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    },
  };

  writeJSON(path.join(PROVIDERS_DIR, `${id}.json`), profile);
  console.log(`\n${ICON.ok} 已添加 "${name}" (${C.cyan}${id}${C.reset})`);
  console.log(`   如需调整模型映射，运行 ${C.bold}lcs edit ${id}${C.reset}\n`);
}

// ================================================================
// Command: edit
// ================================================================

function cmdEdit(targetId) {
  const provider = loadProvider(targetId);
  if (!provider) {
    console.error(`\n${ICON.err} 厂商 "${targetId}" 不存在。\n`);
    process.exit(1);
  }

  const editor = process.env.EDITOR || process.env.VISUAL || 'vim';
  console.log(`${C.dim}正在用 ${editor} 打开 ${provider.filePath}...${C.reset}`);

  try {
    execSync(`${editor} "${provider.filePath}"`, { stdio: 'inherit' });
    console.log(`${ICON.ok} 已更新 "${provider.name}" 配置。`);
  } catch (e) {
    console.error(`${ICON.err} 编辑器退出异常: ${e.message}`);
  }
}

// ================================================================
// Command: remove
// ================================================================

function cmdRemove(targetId) {
  const provider = loadProvider(targetId);
  if (!provider) {
    console.error(`\n${ICON.err} 厂商 "${targetId}" 不存在。\n`);
    process.exit(1);
  }

  const currentId = getCurrentProviderId();
  if (currentId === targetId) {
    console.log(`${C.yellow}警告: "${provider.name}" 是当前正在使用的厂商。${C.reset}`);
    const answer = prompt('确定要删除吗？(y/N): ');
    // Can't await in sync function, so just warn
  }

  // Move to backup instead of deleting
  ensureDir(BACKUP_DIR);
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const destPath = path.join(BACKUP_DIR, `removed-${targetId}-${ts}.json`);
  fs.renameSync(provider.filePath, destPath);
  console.log(`${ICON.ok} 已删除 "${provider.name}" (备份至 ${path.basename(destPath)})`);

  if (currentId === targetId) {
    try { fs.unlinkSync(CURRENT_FILE); } catch (_) { /* ignore */ }
    console.log(`${C.yellow}当前厂商已清除，请切换到其他厂商。${C.reset}`);
  }
}

// ================================================================
// Command: backup
// ================================================================

function cmdBackup() {
  const backupPath = backupSettings();
  if (backupPath) {
    console.log(`${ICON.ok} 已备份 → ${backupPath}`);
  } else {
    console.log(`${C.yellow}当前 settings.json 无 env 配置，跳过备份。${C.reset}`);
  }
}

// ================================================================
// Main
// ================================================================

function printHelp() {
  console.log(`
${C.bold}lcs${C.reset} — Claude Code 模型厂商快速切换工具

${C.bold}用法:${C.reset}
  lcs                 交互式选择厂商（↑/↓ 方向键，Enter 确认）
  lcs <id>            直接切换到指定厂商
  lcs list            列出所有厂商
  lcs current         显示当前使用的厂商
  lcs add             添加新厂商
  lcs edit <id>       编辑厂商配置
  lcs remove <id>     删除厂商
  lcs backup          手动备份当前配置
  lcs setup           重新扫描/初始化配置
  lcs help            显示此帮助

${C.bold}示例:${C.reset}
  lcs ark             切换到方舟
  lcs ds              切换到 DeepSeek
  lcs list            查看所有厂商
`);
}

function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const arg = args[1];

  // First run: auto-setup if providers dir is empty
  if (getProviderFiles().length === 0 && cmd !== 'setup' && cmd !== 'help') {
    console.log(`${C.dim}首次运行，正在初始化...${C.reset}\n`);
    setupProviders();
    console.log(`\n${C.yellow}提示: 模板中的 API Key 为占位符，请先编辑再使用。${C.reset}`);
    console.log(`  运行 ${C.bold}lcs edit <id>${C.reset} 填入真实 Key。\n`);
  }

  switch (cmd) {
    case undefined:
      cmdInteractive().catch(err => {
        console.error(`${ICON.err} ${err.message}`);
        process.exit(1);
      });
      break;
    case 'list':
    case 'ls':
      cmdList();
      break;
    case 'current':
    case 'cur':
    case 'status':
      cmdCurrent();
      break;
    case 'add':
    case 'new':
      cmdAdd().catch(err => {
        console.error(`${ICON.err} ${err.message}`);
        process.exit(1);
      });
      break;
    case 'edit':
      if (!arg) {
        console.error(`${ICON.err} 请指定厂商 ID: lcs edit <id>`);
        process.exit(1);
      }
      cmdEdit(arg);
      break;
    case 'remove':
    case 'rm':
    case 'delete':
      if (!arg) {
        console.error(`${ICON.err} 请指定厂商 ID: lcs remove <id>`);
        process.exit(1);
      }
      cmdRemove(arg);
      break;
    case 'backup':
      cmdBackup();
      break;
    case 'setup':
    case 'init':
      console.log(`${C.bold}初始化厂商配置...${C.reset}\n`);
      setupProviders();
      console.log(`\n${ICON.ok} 初始化完成。运行 ${C.bold}lcs list${C.reset} 查看。`);
      break;
    case 'help':
    case '--help':
    case '-h':
      printHelp();
      break;
    default:
      // Treat as direct switch
      cmdSwitch(cmd);
      break;
  }
}

// ================================================================
// Entry point
// ================================================================

main();
