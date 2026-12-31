import { BrowserWindow } from 'electron';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getAppDataRoot } from '../db/index';
import { dbRepo } from '../db/repository';
import { secureStore } from '../security/secureStore';
import { IPC } from '@shared/channels';
import type {
  AiEngineStatus,
  AiModelOption,
  AiProviderKind,
  AiStreamEvent,
  CapturedScreenshotRecord,
  DetectedProviderInfo,
  PreferredProviderSetting,
} from '@shared/types';

const execFileAsync = promisify(execFile);

const CLAUDE_MODELS: Array<{ id: string; label: string }> = [
  { id: 'sonnet', label: 'Claude Sonnet (Latest)' },
  { id: 'opus', label: 'Claude Opus (Latest)' },
  { id: 'haiku', label: 'Claude Haiku (Fast)' },
  { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
  { id: 'claude-opus-4-6', label: 'Claude Opus 4.6' },
];

const CODEX_MODELS: Array<{ id: string; label: string }> = [
  { id: 'gpt-5.4', label: 'GPT-5.4 (Flagship)' },
  { id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini (Fast)' },
  { id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex' },
  { id: 'o3', label: 'OpenAI o3 (Reasoning)' },
  { id: 'o4-mini', label: 'OpenAI o4-mini' },
];

export class AiProviderService {
  private mainWindow: BrowserWindow;
  private cachedModels: AiModelOption[] | null = null;
  private cachedProviders: { data: DetectedProviderInfo[]; ts: number } | null = null;

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
  }

  private emitStream(event: AiStreamEvent): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC.AI_STREAM, event);
    }
  }

  private async findBinary(name: string, extraCandidates: string[] = []): Promise<string | null> {
    for (const c of extraCandidates) {
      if (c && fs.existsSync(c)) return c;
    }

    const isWin = process.platform === 'win32';
    const lookupCmd = isWin ? 'where.exe' : 'which';

    try {
      const { stdout } = await execFileAsync(lookupCmd, [name], {
        timeout: 3000,
        windowsHide: true,
      });
      const lines = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && fs.existsSync(l));

      if (isWin) {
        // Prefer .exe over .cmd over extensionless POSIX wrapper on Windows
        const exe = lines.find((l) => l.toLowerCase().endsWith('.exe'));
        if (exe) return exe;
        const cmd = lines.find((l) => l.toLowerCase().endsWith('.cmd'));
        if (cmd) return cmd;
      }
      if (lines[0]) return lines[0];
    } catch {
      // Not in PATH
    }

    return null;
  }

  public async detectAgyBinary(): Promise<string | null> {
    const candidates: string[] = [];
    if (process.platform === 'win32') {
      if (process.env.LOCALAPPDATA) {
        candidates.push(path.join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'));
      }
      candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe'));
    } else {
      candidates.push(
        path.join(os.homedir(), '.local', 'bin', 'agy'),
        '/usr/local/bin/agy',
        '/opt/homebrew/bin/agy'
      );
    }
    return this.findBinary('agy', candidates);
  }

  public async detectClaudeBinary(): Promise<string | null> {
    const candidates: string[] = [];
    if (process.platform === 'win32') {
      if (process.env.APPDATA) {
        candidates.push(path.join(process.env.APPDATA, 'npm', 'claude.cmd'));
      }
      if (process.env.LOCALAPPDATA) {
        candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'claude', 'claude.exe'));
      }
    } else {
      candidates.push(
        path.join(os.homedir(), '.claude', 'local', 'claude'),
        path.join(os.homedir(), '.local', 'bin', 'claude'),
        '/usr/local/bin/claude',
        '/opt/homebrew/bin/claude'
      );
    }
    return this.findBinary('claude', candidates);
  }

  public async detectCodexBinary(): Promise<string | null> {
    const candidates: string[] = [];
    if (process.platform === 'win32') {
      if (process.env.APPDATA) {
        candidates.push(path.join(process.env.APPDATA, 'npm', 'codex.cmd'));
      }
    } else {
      candidates.push(
        path.join(os.homedir(), '.local', 'bin', 'codex'),
        '/usr/local/bin/codex',
        '/opt/homebrew/bin/codex'
      );
    }
    return this.findBinary('codex', candidates);
  }

  private findGeminiOAuthCreds(): string | null {
    const p = path.join(os.homedir(), '.gemini', 'oauth_creds.json');
    return fs.existsSync(p) ? p : null;
  }

  private findAdcCreds(): string | null {
    const envPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.AGY_ADC_AUTH;
    if (envPath && fs.existsSync(envPath)) return envPath;
    const defaultAdc = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'gcloud',
      'application_default_credentials.json'
    );
    return fs.existsSync(defaultAdc) ? defaultAdc : null;
  }

  private async getCliVersion(binPath: string): Promise<string | undefined> {
    try {
      const isCmd = binPath.toLowerCase().endsWith('.cmd');
      const { stdout } = isCmd
        ? await execFileAsync('cmd.exe', ['/c', binPath, '--version'], {
            timeout: 4000,
            windowsHide: true,
          })
        : await execFileAsync(binPath, ['--version'], { timeout: 4000, windowsHide: true });
      const line = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      return line || undefined;
    } catch {
      return undefined;
    }
  }

  public async detectAllProviders(forceRefresh = false): Promise<DetectedProviderInfo[]> {
    if (!forceRefresh && this.cachedProviders && Date.now() - this.cachedProviders.ts < 60_000) {
      return this.cachedProviders.data;
    }

    const [agyPath, claudePath, codexPath] = await Promise.all([
      this.detectAgyBinary(),
      this.detectClaudeBinary(),
      this.detectCodexBinary(),
    ]);

    const [agyVer, claudeVer, codexVer] = await Promise.all([
      agyPath ? this.getCliVersion(agyPath) : Promise.resolve(undefined),
      claudePath ? this.getCliVersion(claudePath) : Promise.resolve(undefined),
      codexPath ? this.getCliVersion(codexPath) : Promise.resolve(undefined),
    ]);

    const apiKey = secureStore.getSecret('gemini_api_key') || process.env.GEMINI_API_KEY;
    const oauthPath = this.findGeminiOAuthCreds();
    const adcPath = this.findAdcCreds();
    const hasGemini = Boolean(apiKey || oauthPath || adcPath);

    const result: DetectedProviderInfo[] = [
      {
        id: 'antigravity_cli',
        name: 'Antigravity CLI',
        available: Boolean(agyPath),
        binaryPath: agyPath || undefined,
        version: agyVer,
        details: agyPath ? `Detected at ${agyPath}` : 'Not installed (agy.exe not found)',
      },
      {
        id: 'claude_cli',
        name: 'Claude Code CLI',
        available: Boolean(claudePath),
        binaryPath: claudePath || undefined,
        version: claudeVer,
        details: claudePath ? `Detected (${claudeVer || 'ready'})` : 'Not installed (claude not found)',
      },
      {
        id: 'codex_cli',
        name: 'OpenAI Codex CLI',
        available: Boolean(codexPath),
        binaryPath: codexPath || undefined,
        version: codexVer,
        details: codexPath ? `Detected (${codexVer || 'ready'})` : 'Not installed (codex not found)',
      },
      {
        id: 'gemini_fallback',
        name: 'Gemini API / OAuth',
        available: hasGemini,
        binaryPath: oauthPath || adcPath || undefined,
        details: apiKey
          ? 'Encrypted GEMINI_API_KEY configured'
          : oauthPath
          ? 'Local ~/.gemini/oauth_creds.json detected'
          : adcPath
          ? 'Google Cloud ADC detected'
          : 'No fallback key/OAuth configured',
      },
    ];

    this.cachedProviders = { data: result, ts: Date.now() };
    return result;
  }

  public async listModels(forceRefresh = false): Promise<AiModelOption[]> {
    if (this.cachedModels && !forceRefresh) {
      return this.cachedModels;
    }

    const providers = await this.detectAllProviders(forceRefresh);
    const list: AiModelOption[] = [
      { id: 'auto', label: 'Auto (Recommended Default)', provider: 'auto' },
    ];

    // 1. Antigravity models (live from `agy models`)
    const agy = providers.find((p) => p.id === 'antigravity_cli');
    if (agy?.available && agy.binaryPath) {
      try {
        const { stdout } = await execFileAsync(agy.binaryPath, ['models'], {
          timeout: 12000,
          windowsHide: true,
        });
        for (const line of stdout.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.toLowerCase().startsWith('fetching')) continue;
          const [id, ...rest] = trimmed.split('\t');
          if (id && id.trim()) {
            const label = rest.join(' ').trim() || id.trim();
            list.push({
              id: `antigravity_cli:${id.trim()}`,
              label: `[Antigravity] ${label}`,
              provider: 'antigravity_cli',
            });
          }
        }
      } catch {
        list.push({
          id: 'antigravity_cli:auto',
          label: '[Antigravity] Default Multimodal Model',
          provider: 'antigravity_cli',
        });
      }
    }

    // 2. Claude Code CLI models
    const claude = providers.find((p) => p.id === 'claude_cli');
    if (claude?.available) {
      for (const m of CLAUDE_MODELS) {
        list.push({
          id: `claude_cli:${m.id}`,
          label: `[Claude] ${m.label}`,
          provider: 'claude_cli',
        });
      }
    }

    // 3. OpenAI Codex CLI models
    const codex = providers.find((p) => p.id === 'codex_cli');
    if (codex?.available) {
      // Check ~/.codex/config.toml for user's custom default model
      const codexCfgPath = path.join(os.homedir(), '.codex', 'config.toml');
      const seenCodex = new Set<string>();
      if (fs.existsSync(codexCfgPath)) {
        try {
          const cfgText = fs.readFileSync(codexCfgPath, 'utf-8');
          const m = cfgText.match(/^\s*model\s*=\s*"([^"]+)"/m);
          if (m?.[1]) {
            seenCodex.add(m[1]);
            list.push({
              id: `codex_cli:${m[1]}`,
              label: `[Codex] ${m[1]} (Your Default)`,
              provider: 'codex_cli',
            });
          }
        } catch {
          // ignore
        }
      }
      for (const m of CODEX_MODELS) {
        if (seenCodex.has(m.id)) continue;
        list.push({
          id: `codex_cli:${m.id}`,
          label: `[Codex] ${m.label}`,
          provider: 'codex_cli',
        });
      }
    }

    // 4. Gemini API Fallback models
    const gem = providers.find((p) => p.id === 'gemini_fallback');
    if (gem?.available) {
      list.push(
        { id: 'gemini_fallback:gemini-2.5-flash', label: '[Gemini API] Gemini 2.5 Flash', provider: 'gemini_fallback' },
        { id: 'gemini_fallback:gemini-2.5-pro', label: '[Gemini API] Gemini 2.5 Pro', provider: 'gemini_fallback' }
      );
    }

    this.cachedModels = list;
    return list;
  }

  private resolveSelection(detected: DetectedProviderInfo[]): {
    provider: AiProviderKind;
    binaryPath?: string;
    modelName: string;
    details: string;
  } {
    const prefProvider = (dbRepo.getSetting('preferredProvider', 'auto') ||
      'auto') as PreferredProviderSetting;
    const prefModelRaw = dbRepo.getSetting('preferredModel', 'auto') || 'auto';

    // If preferredModel has explicit "<provider>:<model>" prefix, respect its provider when available
    let effectiveProvider: PreferredProviderSetting = prefProvider;
    let cleanModel = prefModelRaw;

    if (prefModelRaw.includes(':')) {
      const [prefix, ...rest] = prefModelRaw.split(':');
      if (
        prefix === 'antigravity_cli' ||
        prefix === 'claude_cli' ||
        prefix === 'codex_cli' ||
        prefix === 'gemini_fallback'
      ) {
        effectiveProvider = prefix;
        cleanModel = rest.join(':') || 'auto';
      }
    }

    const pickById = (id: DetectedProviderInfo['id']) =>
      detected.find((p) => p.id === id && p.available);

    const orderedCandidates: DetectedProviderInfo['id'][] =
      effectiveProvider === 'auto'
        ? ['antigravity_cli', 'claude_cli', 'codex_cli', 'gemini_fallback']
        : [effectiveProvider, 'antigravity_cli', 'claude_cli', 'codex_cli', 'gemini_fallback'];

    for (const cid of orderedCandidates) {
      const found = pickById(cid);
      if (!found) continue;

      if (cid === 'gemini_fallback') {
        const apiKey = secureStore.getSecret('gemini_api_key') || process.env.GEMINI_API_KEY;
        const oauthPath = this.findGeminiOAuthCreds();
        const providerKind: AiProviderKind = apiKey
          ? 'gemini_api_key'
          : oauthPath
          ? 'gemini_oauth'
          : 'google_adc';
        return {
          provider: providerKind,
          binaryPath: found.binaryPath,
          modelName: cleanModel === 'auto' ? 'gemini-2.5-flash' : cleanModel,
          details: found.details,
        };
      }

      return {
        provider: cid,
        binaryPath: found.binaryPath,
        modelName:
          cleanModel === 'auto'
            ? cid === 'antigravity_cli'
              ? 'antigravity-multimodal'
              : cid === 'claude_cli'
              ? 'claude-default'
              : 'codex-default'
            : cleanModel,
        details: `${found.name}${found.version ? ` (${found.version})` : ''} ready`,
      };
    }

    return {
      provider: 'none',
      modelName: 'unconfigured',
      details:
        'No local AI CLI (agy, claude, codex) or Gemini API key detected. Install one or add a Gemini API key in Diagnostics.',
    };
  }

  public async getStatus(): Promise<AiEngineStatus> {
    const checkedAt = new Date().toISOString();
    const detectedProviders = await this.detectAllProviders();
    const resolved = this.resolveSelection(detectedProviders);

    return {
      ready: resolved.provider !== 'none',
      provider: resolved.provider,
      binaryPath: resolved.binaryPath,
      model: resolved.modelName,
      authenticated: resolved.provider !== 'none',
      details: resolved.details,
      detectedProviders,
      checkedAt,
    };
  }

  private getCleanModelOverride(): string | null {
    const raw = dbRepo.getSetting('preferredModel', 'auto') || 'auto';
    if (!raw || raw === 'auto') return null;
    const stripped = raw.includes(':') ? raw.split(':').slice(1).join(':') : raw;
    return stripped && stripped !== 'auto' ? stripped : null;
  }

  public async runStructuredAnalysis<T>(options: {
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<{ data: T; modelUsed: string }> {
    const status = await this.getStatus();
    if (!status.ready) throw new Error(status.details);

    this.emitStream({
      taskType: options.taskType,
      status: 'starting',
      message: `Initializing ${status.provider} (${status.model})...`,
    });

    try {
      let rawText: string;
      let modelUsed = `${status.provider} (${status.model})`;

      if (status.provider === 'antigravity_cli' && status.binaryPath) {
        rawText = await this.invokeAgyCli({
          agyPath: status.binaryPath,
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
        });
      } else if (status.provider === 'claude_cli' && status.binaryPath) {
        rawText = await this.invokeClaudeCli({
          claudePath: status.binaryPath,
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
        });
      } else if (status.provider === 'codex_cli' && status.binaryPath) {
        rawText = await this.invokeCodexCli({
          codexPath: status.binaryPath,
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
        });
      } else {
        rawText = await this.invokeGeminiRestFallback({
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
          provider: status.provider,
        });
      }

      const parsed = extractJsonFromResponse<T>(rawText);

      this.emitStream({
        taskType: options.taskType,
        status: 'completed',
        message: 'Analysis complete and saved to SQLite.',
      });

      return { data: parsed, modelUsed };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitStream({
        taskType: options.taskType,
        status: 'error',
        message: msg,
      });
      throw err;
    }
  }

  public async runFreeformQuestion(options: {
    prompt: string;
    screenshot: CapturedScreenshotRecord;
  }): Promise<{ answer: string; modelUsed: string }> {
    const status = await this.getStatus();
    if (!status.ready) throw new Error(status.details);

    this.emitStream({
      taskType: 'quick_ask',
      status: 'starting',
      message: `Analyzing screenshot with ${status.provider}...`,
    });

    try {
      let answer: string;
      if (status.provider === 'antigravity_cli' && status.binaryPath) {
        answer = await this.invokeAgyCli({
          agyPath: status.binaryPath,
          taskType: 'quick_ask',
          prompt: options.prompt,
          screenshots: [options.screenshot],
        });
      } else if (status.provider === 'claude_cli' && status.binaryPath) {
        answer = await this.invokeClaudeCli({
          claudePath: status.binaryPath,
          taskType: 'quick_ask',
          prompt: options.prompt,
          screenshots: [options.screenshot],
        });
      } else if (status.provider === 'codex_cli' && status.binaryPath) {
        answer = await this.invokeCodexCli({
          codexPath: status.binaryPath,
          taskType: 'quick_ask',
          prompt: options.prompt,
          screenshots: [options.screenshot],
        });
      } else {
        answer = await this.invokeGeminiRestFallback({
          taskType: 'quick_ask',
          prompt: options.prompt,
          screenshots: [options.screenshot],
          provider: status.provider,
        });
      }

      this.emitStream({
        taskType: 'quick_ask',
        status: 'completed',
        message: 'Screenshot analysis finished.',
      });

      return { answer: answer.trim(), modelUsed: `${status.provider} (${status.model})` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitStream({ taskType: 'quick_ask', status: 'error', message: msg });
      throw err;
    }
  }

  public async runMemoryChat(options: {
    prompt: string;
    conversationId?: string;
    effort?: 'low' | 'medium';
  }): Promise<{ answer: string; modelUsed: string; conversationId?: string }> {
    const status = await this.getStatus();
    if (!status.ready) throw new Error(status.details);

    this.emitStream({
      taskType: 'chat',
      status: 'starting',
      message: `Thinking with Neural Memory (${status.provider})...`,
    });

    try {
      let answer: string;
      let conversationId: string | undefined;

      if (status.provider === 'antigravity_cli' && status.binaryPath) {
        const res = await this.invokeAgyCliWithMeta({
          agyPath: status.binaryPath,
          taskType: 'chat',
          prompt: options.prompt,
          screenshots: [],
          conversationId: options.conversationId,
          effort: options.effort || 'low',
        });
        answer = res.text;
        conversationId = res.conversationId;
      } else if (status.provider === 'claude_cli' && status.binaryPath) {
        answer = await this.invokeClaudeCli({
          claudePath: status.binaryPath,
          taskType: 'chat',
          prompt: options.prompt,
          screenshots: [],
        });
      } else if (status.provider === 'codex_cli' && status.binaryPath) {
        answer = await this.invokeCodexCli({
          codexPath: status.binaryPath,
          taskType: 'chat',
          prompt: options.prompt,
          screenshots: [],
        });
      } else {
        answer = await this.invokeGeminiRestFallback({
          taskType: 'chat',
          prompt: options.prompt,
          screenshots: [],
          provider: status.provider,
        });
      }

      this.emitStream({
        taskType: 'chat',
        status: 'completed',
        message: 'Channel AI reply ready.',
      });

      return {
        answer: answer.trim(),
        modelUsed: `${status.provider} (${status.model})`,
        conversationId,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitStream({ taskType: 'chat', status: 'error', message: msg });
      throw err;
    }
  }

  private spawnCrossPlatform(
    binPath: string,
    args: string[],
    cwd: string
  ) {
    const isCmd = binPath.toLowerCase().endsWith('.cmd') || binPath.toLowerCase().endsWith('.bat');
    if (isCmd) {
      return spawn('cmd.exe', ['/d', '/s', '/c', binPath, ...args], {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
      });
    }
    return spawn(binPath, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env },
    });
  }

  private async invokeAgyCli(opts: {
    agyPath: string;
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<string> {
    const res = await this.invokeAgyCliWithMeta(opts);
    return res.text;
  }

  private async invokeAgyCliWithMeta(opts: {
    agyPath: string;
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
    conversationId?: string;
    effort?: 'low' | 'medium';
  }): Promise<{ text: string; conversationId?: string }> {
    const tmpDir = path.join(getAppDataRoot(), 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    const args: string[] = ['--disable-slash-commands', '--dangerously-skip-permissions'];

    if (opts.conversationId) {
      args.push('--conversation', opts.conversationId);
    }
    if (opts.effort) {
      args.push('--effort', opts.effort);
    }

    const dirs = new Set<string>();
    for (const shot of opts.screenshots) {
      if (shot.filePath && fs.existsSync(shot.filePath)) {
        dirs.add(path.dirname(shot.filePath));
      }
    }
    const dirList = Array.from(dirs);
    for (const d of dirList) {
      args.push('--add-dir', d);
    }
    const workDir = dirList[0] || getAppDataRoot();

    let schemaFilePath: string | null = null;
    if (opts.schema) {
      schemaFilePath = path.join(tmpDir, `schema_${Date.now()}.json`);
      fs.writeFileSync(schemaFilePath, JSON.stringify(opts.schema, null, 2), 'utf-8');
      args.push('--output-format', 'stream-json', '--json-schema', schemaFilePath);
    } else {
      args.push('--output-format', 'stream-json');
    }

    const modelOverride = this.getCleanModelOverride();
    if (modelOverride) {
      args.push('--model', modelOverride);
    }

    const fullPrompt =
      opts.screenshots.length > 0
        ? `Read and visually inspect these YouTube Studio PNG screenshots in parallel (use read_file with MediaResolution "medium" for fast multimodal inspection):\n${opts.screenshots
            .map((s) => `- ${s.filePath} (${s.pageType})`)
            .join('\n')}\n\n${opts.prompt}`
        : opts.prompt;

    args.push('--print', fullPrompt.slice(0, 24000));

    return new Promise<{ text: string; conversationId?: string }>((resolve, reject) => {
      const child = this.spawnCrossPlatform(opts.agyPath, args, workDir);

      let lineBuffer = '';
      let rawStdout = '';
      let stderr = '';
      let finalResultPayload: string | null = null;
      let lastTextDelta = '';
      let detectedConvId: string | undefined = opts.conversationId;

      const timeout = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // ignore
        }
        reject(new Error('Antigravity CLI timed out after 180 seconds. Please try again.'));
      }, 180_000);

      const processNdjsonLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const ev = JSON.parse(trimmed) as {
            event?: string;
            conversation_id?: string;
            step_update?: {
              step_type?: string;
              state?: string;
              tool_name?: string;
              tool_info?: { parameters?: { Path?: string } };
              text_delta?: string;
            };
            result?: {
              conversation_id?: string;
              response?: string;
              structured_output?: unknown;
            };
          };

          if (ev.conversation_id) detectedConvId = ev.conversation_id;

          if (ev.event === 'init') {
            this.emitStream({
              taskType: opts.taskType,
              status: 'running',
              message: 'Antigravity session started — loading Studio screenshots...',
            });
          } else if (ev.event === 'step_update' && ev.step_update) {
            const su = ev.step_update;
            if (su.step_type === 'tool' && su.tool_name === 'read_file' && su.state === 'ACTIVE') {
              const filePath = su.tool_info?.parameters?.Path;
              const name = filePath ? path.basename(filePath) : 'screenshot';
              this.emitStream({
                taskType: opts.taskType,
                status: 'running',
                message: `Inspecting ${name} with Antigravity Vision...`,
              });
            } else if (su.step_type === 'agent_response') {
              if (su.text_delta) {
                lastTextDelta = su.text_delta;
                this.emitStream({
                  taskType: opts.taskType,
                  status: 'running',
                  message: 'Synthesizing response...',
                  chunk: su.text_delta,
                });
              }
            }
          } else if (ev.event === 'result' && ev.result) {
            if (ev.result.conversation_id) detectedConvId = ev.result.conversation_id;
            if (ev.result.structured_output && typeof ev.result.structured_output === 'object') {
              finalResultPayload = JSON.stringify(ev.result.structured_output);
            } else if (typeof ev.result.response === 'string' && ev.result.response.trim()) {
              finalResultPayload = ev.result.response;
            }
          }
        } catch {
          // ignore
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8');
        rawStdout += text;
        lineBuffer += text;
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop() || '';
        for (const line of lines) processNdjsonLine(line);
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      child.on('error', (err) => {
        clearTimeout(timeout);
        if (schemaFilePath && fs.existsSync(schemaFilePath)) fs.unlinkSync(schemaFilePath);
        reject(new Error(`Failed to spawn agy CLI: ${err.message}`));
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        if (lineBuffer.trim()) processNdjsonLine(lineBuffer);
        if (schemaFilePath && fs.existsSync(schemaFilePath)) {
          try {
            fs.unlinkSync(schemaFilePath);
          } catch {
            // ignore
          }
        }
        if (finalResultPayload) {
          return resolve({ text: finalResultPayload, conversationId: detectedConvId });
        }
        if (lastTextDelta.trim()) {
          return resolve({ text: lastTextDelta, conversationId: detectedConvId });
        }
        if (code !== 0 && !rawStdout.trim()) {
          return reject(
            new Error(`Antigravity CLI exited with code ${code}: ${stderr.slice(0, 500)}`)
          );
        }
        resolve({ text: unwrapCliJsonOutput(rawStdout), conversationId: detectedConvId });
      });
    });
  }

  private async invokeClaudeCli(opts: {
    claudePath: string;
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<string> {
    const dirs = new Set<string>();
    for (const shot of opts.screenshots) {
      if (shot.filePath && fs.existsSync(shot.filePath)) {
        dirs.add(path.dirname(shot.filePath));
      }
    }
    const dirList = Array.from(dirs);
    const workDir = dirList[0] || getAppDataRoot();

    const args: string[] = ['--dangerously-skip-permissions', '--output-format', 'json'];
    for (const d of dirList) {
      args.push('--add-dir', d);
    }

    const modelOverride = this.getCleanModelOverride();
    if (modelOverride) {
      args.push('--model', modelOverride);
    }

    if (opts.schema) {
      args.push('--json-schema', JSON.stringify(opts.schema));
    }

    const fullPrompt =
      opts.screenshots.length > 0
        ? `Read and visually inspect these YouTube Studio PNG screenshots using your Read tool:\n${opts.screenshots
            .map((s) => `- ${s.filePath} (${s.pageType})`)
            .join('\n')}\n\n${opts.prompt}`
        : opts.prompt;

    args.push('--print', fullPrompt.slice(0, 22000));

    this.emitStream({
      taskType: opts.taskType,
      status: 'running',
      message: 'Claude Code CLI is inspecting Studio screenshots & generating report...',
    });

    return new Promise<string>((resolve, reject) => {
      const child = this.spawnCrossPlatform(opts.claudePath, args, workDir);
      let stdout = '';
      let stderr = '';

      const timeout = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // ignore
        }
        reject(new Error('Claude Code CLI timed out after 180 seconds.'));
      }, 180_000);

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf-8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });
      child.on('error', (err) => {
        clearTimeout(timeout);
        reject(new Error(`Failed to spawn Claude CLI: ${err.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timeout);
        if (code !== 0 && !stdout.trim()) {
          return reject(new Error(`Claude CLI exited with code ${code}: ${stderr.slice(0, 500)}`));
        }
        resolve(unwrapCliJsonOutput(stdout));
      });
    });
  }

  private async invokeCodexCli(opts: {
    codexPath: string;
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<string> {
    const tmpDir = path.join(getAppDataRoot(), 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    const workDir =
      opts.screenshots[0]?.filePath && fs.existsSync(opts.screenshots[0].filePath)
        ? path.dirname(opts.screenshots[0].filePath)
        : getAppDataRoot();

    const args: string[] = ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--json'];

    let schemaFilePath: string | null = null;
    if (opts.schema) {
      schemaFilePath = path.join(tmpDir, `codex_schema_${Date.now()}.json`);
      fs.writeFileSync(schemaFilePath, JSON.stringify(opts.schema, null, 2), 'utf-8');
      args.push('--output-schema', schemaFilePath);
    }

    const modelOverride = this.getCleanModelOverride();
    if (modelOverride) {
      args.push('--model', modelOverride);
    }

    // Attach PNG screenshots natively via Codex `-i/--image`
    for (const shot of opts.screenshots) {
      if (shot.filePath && fs.existsSync(shot.filePath)) {
        args.push('--image', shot.filePath);
      }
    }

    args.push(opts.prompt.slice(0, 22000));

    this.emitStream({
      taskType: opts.taskType,
      status: 'running',
      message: `OpenAI Codex CLI is analyzing ${opts.screenshots.length} attached screenshots...`,
    });

    return new Promise<string>((resolve, reject) => {
      const child = this.spawnCrossPlatform(opts.codexPath, args, workDir);
      let lineBuf = '';
      let rawStdout = '';
      let stderr = '';
      let lastAgentText = '';

      const timeout = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // ignore
        }
        reject(new Error('Codex CLI timed out after 180 seconds.'));
      }, 180_000);

      const handleLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const ev = JSON.parse(trimmed) as {
            type?: string;
            item?: { type?: string; text?: string };
          };
          if (ev.type === 'item.completed' && ev.item?.text) {
            if (ev.item.type === 'agent_message' || ev.item.type === 'message') {
              lastAgentText = ev.item.text;
            }
            this.emitStream({
              taskType: opts.taskType,
              status: 'running',
              message: 'Codex CLI synthesizing structured channel insights...',
            });
          }
        } catch {
          // ignore non-JSON lines
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8');
        rawStdout += text;
        lineBuf += text;
        const lines = lineBuf.split(/\r?\n/);
        lineBuf = lines.pop() || '';
        for (const l of lines) handleLine(l);
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });

      child.on('error', (err) => {
        clearTimeout(timeout);
        if (schemaFilePath && fs.existsSync(schemaFilePath)) fs.unlinkSync(schemaFilePath);
        reject(new Error(`Failed to spawn Codex CLI: ${err.message}`));
      });

      child.on('close', (code) => {
        clearTimeout(timeout);
        if (lineBuf.trim()) handleLine(lineBuf);
        if (schemaFilePath && fs.existsSync(schemaFilePath)) {
          try {
            fs.unlinkSync(schemaFilePath);
          } catch {
            // ignore
          }
        }
        if (lastAgentText.trim()) return resolve(lastAgentText);
        if (code !== 0 && !rawStdout.trim()) {
          return reject(new Error(`Codex CLI exited with code ${code}: ${stderr.slice(0, 500)}`));
        }
        resolve(unwrapCliJsonOutput(rawStdout));
      });
    });
  }

  private async invokeGeminiRestFallback(opts: {
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
    provider: AiEngineStatus['provider'];
  }): Promise<string> {
    const apiKey = secureStore.getSecret('gemini_api_key') || process.env.GEMINI_API_KEY;
    let bearerToken: string | null = null;

    if (!apiKey && opts.provider === 'gemini_oauth') {
      const oauthPath = this.findGeminiOAuthCreds();
      if (oauthPath) {
        try {
          const parsed = JSON.parse(fs.readFileSync(oauthPath, 'utf-8')) as {
            access_token?: string;
          };
          bearerToken = parsed.access_token || null;
        } catch {
          // ignore
        }
      }
    }

    if (!apiKey && !bearerToken) {
      throw new Error(
        'No usable Gemini API key or active OAuth access token found for fallback mode.'
      );
    }

    const parts: Array<Record<string, unknown>> = [];
    for (const shot of opts.screenshots) {
      if (shot.filePath && fs.existsSync(shot.filePath)) {
        const b64 = fs.readFileSync(shot.filePath).toString('base64');
        parts.push({
          inline_data: { mime_type: 'image/png', data: b64 },
        });
      }
    }
    parts.push({ text: opts.prompt });

    const model = this.getCleanModelOverride() || 'gemini-2.5-flash';
    const url = apiKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts }],
      generationConfig: opts.schema
        ? { responseMimeType: 'application/json', temperature: 0.35 }
        : { temperature: 0.4 },
    };

    this.emitStream({
      taskType: opts.taskType,
      status: 'running',
      message: `Sending ${opts.screenshots.length} screenshots to ${model}...`,
    });

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken && !apiKey) headers.Authorization = `Bearer ${bearerToken}`;

    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 400)}`);
    }

    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!text) throw new Error('Gemini API returned an empty response.');
    return text;
  }
}

function unwrapCliJsonOutput(stdout: string): string {
  const trimmed = stdout.trim();
  try {
    const envelope = JSON.parse(trimmed) as {
      structured_output?: unknown;
      result?: unknown;
      response?: unknown;
      text?: unknown;
      content?: unknown;
    };
    if (envelope.structured_output && typeof envelope.structured_output === 'object') {
      return JSON.stringify(envelope.structured_output);
    }
    if (typeof envelope.result === 'string') return envelope.result;
    if (typeof envelope.response === 'string') return envelope.response;
    if (typeof envelope.text === 'string') return envelope.text;
    if (typeof envelope.content === 'string') return envelope.content;
    if (envelope.result && typeof envelope.result === 'object') {
      return JSON.stringify(envelope.result);
    }
  } catch {
    // Raw text or markdown JSON block
  }
  return trimmed;
}

function extractJsonFromResponse<T>(raw: string): T {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as T;
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error(`AI response was not valid JSON. Preview: ${trimmed.slice(0, 300)}`);
  }
}
