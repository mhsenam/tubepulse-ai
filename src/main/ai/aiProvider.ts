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
  AiStreamEvent,
  CapturedScreenshotRecord,
} from '@shared/types';

const execFileAsync = promisify(execFile);

export class AiProviderService {
  private mainWindow: BrowserWindow;
  private cachedModels: AiModelOption[] | null = null;

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
  }

  private emitStream(event: AiStreamEvent): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC.AI_STREAM, event);
    }
  }

  public async detectAgyBinary(): Promise<string | null> {
    const candidates: string[] = [];
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, 'agy', 'bin', 'agy.exe'));
    }
    candidates.push(path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe'));

    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }

    try {
      const { stdout } = await execFileAsync('where.exe', ['agy'], { timeout: 3000 });
      const first = stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (first && fs.existsSync(first)) return first;
    } catch {
      // Not in PATH
    }

    return null;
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

  public async listModels(forceRefresh = false): Promise<AiModelOption[]> {
    if (this.cachedModels && !forceRefresh) {
      return this.cachedModels;
    }

    const base: AiModelOption[] = [{ id: 'auto', label: 'Auto (Recommended Default)' }];
    const agyPath = await this.detectAgyBinary();

    if (agyPath) {
      try {
        const { stdout } = await execFileAsync(agyPath, ['models'], {
          timeout: 12000,
          windowsHide: true,
        });
        const parsed: AiModelOption[] = [];
        for (const line of stdout.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.toLowerCase().startsWith('fetching')) continue;
          const [id, ...rest] = trimmed.split('\t');
          if (id && id.trim()) {
            const label = rest.join(' ').trim() || id.trim();
            parsed.push({ id: id.trim(), label });
          }
        }
        if (parsed.length > 0) {
          this.cachedModels = [...base, ...parsed];
          return this.cachedModels;
        }
      } catch {
        // Fallback below if agy models fails
      }
    }

    const fallback: AiModelOption[] = [
      ...base,
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Fallback)' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Fallback)' },
    ];
    this.cachedModels = fallback;
    return fallback;
  }

  public async getStatus(): Promise<AiEngineStatus> {
    const checkedAt = new Date().toISOString();
    const preferredModel = dbRepo.getSetting('preferredModel', 'auto');

    // 1. Primary: Local Antigravity CLI (`agy`)
    const agyPath = await this.detectAgyBinary();
    if (agyPath) {
      let authenticated = true;
      let details = `Local Antigravity CLI detected at ${agyPath}`;
      try {
        const { stdout } = await execFileAsync(agyPath, ['--version'], { timeout: 4000 });
        if (stdout?.trim()) {
          details = `Antigravity CLI (${stdout.trim()}) ready`;
        }
      } catch {
        // Some builds print version/help on stderr; binary is still present
      }

      return {
        ready: true,
        provider: 'antigravity_cli',
        binaryPath: agyPath,
        model: preferredModel === 'auto' ? 'antigravity-multimodal' : preferredModel,
        authenticated,
        details,
        checkedAt,
      };
    }

    // 2. Fallback: GEMINI_API_KEY in secureStore or env
    const apiKey = secureStore.getSecret('gemini_api_key') || process.env.GEMINI_API_KEY;
    if (apiKey) {
      return {
        ready: true,
        provider: 'gemini_api_key',
        model: preferredModel === 'auto' ? 'gemini-2.5-flash' : preferredModel,
        authenticated: true,
        details: 'Using encrypted Gemini API Key fallback (multimodal base64)',
        checkedAt,
      };
    }

    // 3. Fallback: ~/.gemini/oauth_creds.json
    const oauthPath = this.findGeminiOAuthCreds();
    if (oauthPath) {
      return {
        ready: true,
        provider: 'gemini_oauth',
        binaryPath: oauthPath,
        model: 'gemini-2.5-flash',
        authenticated: true,
        details: `Detected local Gemini OAuth credentials at ${oauthPath}`,
        checkedAt,
      };
    }

    // 4. Fallback: Google Cloud ADC
    const adcPath = this.findAdcCreds();
    if (adcPath) {
      return {
        ready: true,
        provider: 'google_adc',
        binaryPath: adcPath,
        model: 'gemini-2.5-flash',
        authenticated: true,
        details: `Detected Google Cloud ADC at ${adcPath}`,
        checkedAt,
      };
    }

    return {
      ready: false,
      provider: 'none',
      model: 'unconfigured',
      authenticated: false,
      details:
        'Antigravity CLI (agy) not found and no Gemini API key/OAuth credentials configured. Install agy or add a Gemini API key in Diagnostics.',
      checkedAt,
    };
  }

  public async runStructuredAnalysis<T>(options: {
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<{ data: T; modelUsed: string }> {
    const status = await this.getStatus();
    if (!status.ready) {
      throw new Error(status.details);
    }

    this.emitStream({
      taskType: options.taskType,
      status: 'starting',
      message: `Initializing ${status.provider} (${status.model})...`,
    });

    try {
      let rawText: string;
      let modelUsed = status.model;

      if (status.provider === 'antigravity_cli' && status.binaryPath) {
        rawText = await this.invokeAgyCli({
          agyPath: status.binaryPath,
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
        });
        modelUsed = `antigravity-cli (${status.model})`;
      } else {
        rawText = await this.invokeGeminiRestFallback({
          taskType: options.taskType,
          prompt: options.prompt,
          schema: options.schema,
          screenshots: options.screenshots,
          provider: status.provider,
        });
        modelUsed = `${status.provider} (gemini-2.5-flash)`;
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
      message: 'Analyzing captured screenshot...',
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

      return { answer: answer.trim(), modelUsed: status.model };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emitStream({ taskType: 'quick_ask', status: 'error', message: msg });
      throw err;
    }
  }

  private async invokeAgyCli(opts: {
    agyPath: string;
    taskType: AiStreamEvent['taskType'];
    prompt: string;
    schema?: object;
    screenshots: CapturedScreenshotRecord[];
  }): Promise<string> {
    const tmpDir = path.join(getAppDataRoot(), 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    const args: string[] = ['--disable-slash-commands', '--dangerously-skip-permissions'];

    // Add unique screenshot directories so agy can inspect every PNG visually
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

    const preferredModel = dbRepo.getSetting('preferredModel', 'auto');
    if (preferredModel && preferredModel !== 'auto') {
      args.push('--model', preferredModel);
    }

    const fullPrompt =
      opts.screenshots.length > 0
        ? `Read and visually inspect these YouTube Studio PNG screenshots in parallel (use read_file with MediaResolution "medium" for fast multimodal inspection):\n${opts.screenshots
            .map((s) => `- ${s.filePath} (${s.pageType})`)
            .join('\n')}\n\n${opts.prompt}`
        : opts.prompt;

    // Pass prompt directly as the value of --print (trim to stay safely within Windows argv limit)
    args.push('--print', fullPrompt.slice(0, 24000));

    return new Promise<string>((resolve, reject) => {
      const child = spawn(opts.agyPath, args, {
        cwd: workDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env },
      });

      let lineBuffer = '';
      let rawStdout = '';
      let stderr = '';
      let finalResultPayload: string | null = null;
      let lastTextDelta = '';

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
            step_update?: {
              step_type?: string;
              state?: string;
              tool_name?: string;
              tool_info?: { parameters?: { Path?: string } };
              text_delta?: string;
            };
            result?: {
              status?: string;
              response?: string;
              structured_output?: unknown;
              error?: string;
            };
          };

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
                message: `Inspecting ${name} with Vision AI...`,
              });
            } else if (su.step_type === 'agent_response') {
              if (su.text_delta) lastTextDelta = su.text_delta;
              this.emitStream({
                taskType: opts.taskType,
                status: 'running',
                message: 'Synthesizing Persian channel intelligence & structured report...',
              });
            }
          } else if (ev.event === 'result' && ev.result) {
            if (ev.result.structured_output && typeof ev.result.structured_output === 'object') {
              finalResultPayload = JSON.stringify(ev.result.structured_output);
            } else if (typeof ev.result.response === 'string' && ev.result.response.trim()) {
              finalResultPayload = ev.result.response;
            }
          }
        } catch {
          // Ignore non-JSON log lines
        }
      };

      child.stdout.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf-8');
        rawStdout += text;
        lineBuffer += text;
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop() || '';
        for (const line of lines) {
          processNdjsonLine(line);
        }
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
          resolve(finalResultPayload);
          return;
        }
        if (lastTextDelta.trim()) {
          resolve(lastTextDelta);
          return;
        }
        if (code !== 0 && !rawStdout.trim()) {
          reject(new Error(`Antigravity CLI exited with code ${code}: ${stderr.slice(0, 500)}`));
          return;
        }
        resolve(unwrapAgyJsonOutput(rawStdout));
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
          inline_data: {
            mime_type: 'image/png',
            data: b64,
          },
        });
      }
    }
    parts.push({ text: opts.prompt });

    const model = 'gemini-2.5-flash';
    const url = apiKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
      : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts }],
      generationConfig: opts.schema
        ? {
            responseMimeType: 'application/json',
            temperature: 0.35,
          }
        : { temperature: 0.4 },
    };

    this.emitStream({
      taskType: opts.taskType,
      status: 'running',
      message: `Sending ${opts.screenshots.length} screenshots to ${model}...`,
    });

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (bearerToken && !apiKey) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }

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
    if (!text) {
      throw new Error('Gemini API returned an empty response.');
    }
    return text;
  }
}

function unwrapAgyJsonOutput(stdout: string): string {
  const trimmed = stdout.trim();
  try {
    const envelope = JSON.parse(trimmed) as {
      result?: unknown;
      response?: unknown;
      text?: unknown;
      content?: unknown;
    };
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
  // Try direct parse
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Try fenced code block
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim()) as T;
    }
    // Try outermost braces
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error(`AI response was not valid JSON. Preview: ${trimmed.slice(0, 300)}`);
  }
}
