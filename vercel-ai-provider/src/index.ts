/**
 * @slashml/vercel-ai-provider -- Official / ml Memory Provider for the Vercel AI SDK
 *
 * 100% drop-in replacement for `@mem0/vercel-ai-provider` (`createSlashML`, `createMem0`,
 * `slashml`, `mem0`, `retrieveMemories`, `addMemories`, `getMemories`, `searchMemories`,
 * `SlashMLAILanguageModel`, `Mem0AILanguageModel`).
 */

export const DEFAULT_BASE_URL = "https://api.slashml.ai";
export const DEFAULT_SYSTEM_PREFIX =
  "System Memory Context (User Preferences & Past Facts):";

const RETRYABLE_STATUS_CODES = new Set([429, 502, 503, 504]);

export interface VercelMemoryConfig {
  user_id?: string | null;
  userId?: string | null;
  agent_id?: string | null;
  agentId?: string | null;
  caller_agent_id?: string | null;
  callerAgentId?: string | null;
  redact_policy?: string | string[] | null;
  redactPolicy?: string | string[] | null;
  redact_scope?: string | null;
  redactScope?: string | null;
  app_id?: string | null;
  appId?: string | null;
  run_id?: string | null;
  runId?: string | null;
  org_id?: string | null;
  orgId?: string | null;
  project_id?: string | null;
  projectId?: string | null;
  inherit_scopes?: boolean;
  inheritScopes?: boolean;
  slashmlApiKey?: string;
  mem0ApiKey?: string;
  apiKey?: string;
  baseUrl?: string;
  host?: string;
  limit?: number;
  top_k?: number;
  threshold?: number;
  metadata?: Record<string, unknown>;
  filters?: Record<string, unknown>;
  systemPromptPrefix?: string;
  addMemories?: boolean;
  maxRetries?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SlashMLProviderSettings extends VercelMemoryConfig {
  provider?: string;
  llmApiKey?: string;
  llmBaseUrl?: string;
  slashmlConfig?: VercelMemoryConfig;
  mem0Config?: VercelMemoryConfig;
  upstreamModel?: {
    modelId?: string;
    provider?: string;
    specificationVersion?: string;
    doGenerate?: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
    doStream?: (options: Record<string, unknown>) => Promise<Record<string, unknown>>;
  };
}

export interface VercelTextPart {
  type?: string;
  text?: string;
}

export interface VercelMessage {
  role: string;
  content: string | VercelTextPart[];
}

export type PromptInput = string | VercelMessage[];

function getEnv(name: string): string | undefined {
  const g = globalThis as unknown as { process?: { env?: Record<string, string | undefined> } };
  if (typeof g.process !== "undefined" && g.process.env) {
    return g.process.env[name];
  }
  return undefined;
}

function resolveApiKey(config: VercelMemoryConfig = {}): string {
  return (
    config.slashmlApiKey ||
    config.mem0ApiKey ||
    config.apiKey ||
    getEnv("SLASHML_API_KEY") ||
    getEnv("MEM0_API_KEY") ||
    ""
  );
}

function resolveBaseUrl(config: VercelMemoryConfig = {}): string {
  return (
    config.baseUrl ||
    config.host ||
    getEnv("SLASHML_BASE_URL") ||
    getEnv("SLASHML_API_URL") ||
    DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
}

function extractTextFromContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return String(content ?? "");
}

export function normalizePromptToQuery(prompt: PromptInput): string {
  if (typeof prompt === "string") {
    return prompt.trim();
  }
  if (Array.isArray(prompt)) {
    const userMessages = prompt.filter((m) => m && m.role === "user");
    const target = userMessages.length > 0 ? userMessages : prompt;
    return target
      .map((m) => extractTextFromContent(m.content))
      .filter(Boolean)
      .join("\n")
      .trim();
  }
  return String(prompt ?? "").trim();
}

export function normalizeMessages(
  messages: PromptInput,
): Array<{ role: string; content: string }> {
  if (typeof messages === "string") {
    return [{ role: "user", content: messages }];
  }
  if (Array.isArray(messages)) {
    return messages.map((m) => ({
      role: m.role || "user",
      content: extractTextFromContent(m.content),
    }));
  }
  return [];
}

async function callSlashML(
  method: string,
  path: string,
  config: VercelMemoryConfig = {},
  options: { params?: Record<string, unknown>; jsonBody?: Record<string, unknown> } = {},
): Promise<Record<string, unknown>> {
  const apiKey = resolveApiKey(config);
  if (!apiKey) {
    throw new Error(
      "SlashMLAPIError (401): Missing API key. Set SLASHML_API_KEY (or MEM0_API_KEY) or pass slashmlApiKey / mem0ApiKey.",
    );
  }
  const baseUrl = resolveBaseUrl(config);
  let url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  if (options.params) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined && v !== null) {
        sp.set(k, String(v));
      }
    }
    const qs = sp.toString();
    if (qs) url = `${url}?${qs}`;
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "User-Agent": "slashml-vercel-ai-provider/1.0.3",
    Authorization: `Bearer ${apiKey}`,
    "X-API-Key": apiKey,
  };
  const orgId = config.org_id ?? config.orgId ?? getEnv("SLASHML_ORG_ID");
  const projectId = config.project_id ?? config.projectId ?? getEnv("SLASHML_PROJECT_ID");
  const runId = config.run_id ?? config.runId ?? getEnv("SLASHML_RUN_ID");
  const callerAgent =
    config.caller_agent_id ??
    config.callerAgentId ??
    config.agent_id ??
    config.agentId ??
    getEnv("SLASHML_AGENT_ID");
  if (orgId) headers["X-SlashML-Org-Id"] = String(orgId);
  if (projectId) headers["X-SlashML-Project-Id"] = String(projectId);
  if (runId) headers["X-SlashML-Run-Id"] = String(runId);
  if (callerAgent) headers["X-SlashML-Agent-Id"] = String(callerAgent);

  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const maxRetries = config.maxRetries ?? 3;
  const timeoutMs = config.timeoutMs ?? 30_000;
  const rawBody = options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let resp: Response;
    try {
      resp = await fetchFn(url, {
        method: method.toUpperCase(),
        headers,
        body: rawBody,
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, Math.min(2000, 100 * 2 ** attempt)));
        continue;
      }
      throw new Error(
        `SlashMLAPIError (503): Network error contacting SlashML API at ${url}: ${String(err)}`,
      );
    }
    clearTimeout(timer);

    const text = await resp.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = { raw: text };
      }
    }
    if (resp.ok) {
      return data;
    }
    if (RETRYABLE_STATUS_CODES.has(resp.status) && attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, Math.min(2000, 100 * 2 ** attempt)));
      continue;
    }
    const msg =
      (data.error as string) ||
      (data.detail as string) ||
      (data.message as string) ||
      resp.statusText;
    throw new Error(`SlashMLAPIError (${resp.status}): ${msg}`);
  }
  throw new Error("SlashMLAPIError (503): Exhausted retries");
}

/**
 * Fetch raw memory objects as an array for a given user/agent/run scope (or query).
 */
export async function getMemories(
  promptOrConfig?: PromptInput | VercelMemoryConfig,
  maybeConfig?: VercelMemoryConfig,
): Promise<Array<Record<string, unknown>>> {
  let query: string | null = null;
  let config: VercelMemoryConfig = {};

  if (typeof promptOrConfig === "string" || Array.isArray(promptOrConfig)) {
    query = normalizePromptToQuery(promptOrConfig);
    config = maybeConfig ?? {};
  } else if (promptOrConfig && typeof promptOrConfig === "object") {
    config = promptOrConfig;
  }

  const userId = config.user_id ?? config.userId ?? undefined;
  const agentId = config.agent_id ?? config.agentId ?? undefined;
  const callerAgentId =
    config.caller_agent_id ?? config.callerAgentId ?? agentId ?? getEnv("SLASHML_AGENT_ID") ?? undefined;
  const redactPolicy =
    config.redact_policy ?? config.redactPolicy ?? getEnv("SLASHML_REDACT_POLICY") ?? undefined;
  const redactScope =
    config.redact_scope ?? config.redactScope ?? getEnv("SLASHML_REDACT_SCOPE") ?? undefined;
  const appId = config.app_id ?? config.appId ?? undefined;
  const runId = config.run_id ?? config.runId ?? getEnv("SLASHML_RUN_ID") ?? undefined;
  const projectId = config.project_id ?? config.projectId ?? getEnv("SLASHML_PROJECT_ID") ?? undefined;
  const inheritScopes = config.inherit_scopes ?? config.inheritScopes;
  const limit = config.top_k ?? config.limit ?? 5;

  if (query && query.length > 0) {
    const res = await callSlashML("POST", "/v1/memories/search", config, {
      jsonBody: {
        query,
        user_id: userId ?? null,
        agent_id: agentId ?? null,
        app_id: appId ?? null,
        run_id: runId ?? null,
        ...(projectId ? { project_id: projectId } : {}),
        ...(inheritScopes !== undefined ? { inherit_scopes: Boolean(inheritScopes) } : {}),
        limit,
        top_k: limit,
        filters: config.filters ?? config.metadata ?? null,
        threshold: config.threshold ?? null,
        ...(callerAgentId ? { caller_agent_id: callerAgentId } : {}),
        ...(redactPolicy !== undefined ? { redact_policy: redactPolicy } : {}),
        ...(redactScope !== undefined ? { redact_scope: redactScope } : {}),
      },
    });
    if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
    if (Array.isArray(res.results)) return res.results as Array<Record<string, unknown>>;
    if (Array.isArray(res.memories)) return res.memories as Array<Record<string, unknown>>;
    return [];
  }

  const res = await callSlashML("GET", "/v1/memories", config, {
    params: {
      user_id: userId,
      agent_id: agentId,
      app_id: appId,
      run_id: runId,
      ...(projectId ? { project_id: projectId } : {}),
      ...(inheritScopes !== undefined ? { inherit_scopes: Boolean(inheritScopes) } : {}),
      limit: config.limit ?? 100,
      ...(redactPolicy !== undefined
        ? {
            redact_policy: Array.isArray(redactPolicy)
              ? redactPolicy.join(",")
              : redactPolicy,
          }
        : {}),
      ...(redactScope !== undefined ? { redact_scope: redactScope } : {}),
    },
  });
  if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
  if (Array.isArray(res.results)) return res.results as Array<Record<string, unknown>>;
  if (Array.isArray(res.memories)) return res.memories as Array<Record<string, unknown>>;
  return [];
}

export const searchMemories = getMemories;

/**
 * Retrieve relevant memories for a prompt and format them into a ready-to-use system prompt string.
 */
export async function retrieveMemories(
  prompt: PromptInput,
  config: VercelMemoryConfig = {},
): Promise<string> {
  const memories = await getMemories(prompt, config);
  if (!memories || memories.length === 0) {
    return "";
  }
  const prefix = config.systemPromptPrefix ?? DEFAULT_SYSTEM_PREFIX;
  const bulletLines = memories
    .map((m) => String(m.memory ?? m.text ?? m.content ?? "").trim())
    .filter(Boolean)
    .map((line) => `- ${line}`);
  if (bulletLines.length === 0) {
    return "";
  }
  return `${prefix}\n${bulletLines.join("\n")}`;
}

/**
 * Extract and store persistent memories from a Vercel AI SDK message array (`LanguageModelPrompt`).
 */
export async function addMemories(
  messages: PromptInput,
  config: VercelMemoryConfig = {},
): Promise<Record<string, unknown>> {
  const normalized = normalizeMessages(messages);
  const callerAgentId =
    config.caller_agent_id ??
    config.callerAgentId ??
    config.agent_id ??
    config.agentId ??
    getEnv("SLASHML_AGENT_ID") ??
    undefined;
  const redactPolicy =
    config.redact_policy ?? config.redactPolicy ?? getEnv("SLASHML_REDACT_POLICY") ?? undefined;
  const redactScope =
    config.redact_scope ?? config.redactScope ?? getEnv("SLASHML_REDACT_SCOPE") ?? undefined;
  return callSlashML("POST", "/v1/memories", config, {
    jsonBody: {
      messages: normalized,
      user_id: config.user_id ?? config.userId ?? null,
      agent_id: config.agent_id ?? config.agentId ?? null,
      app_id: config.app_id ?? config.appId ?? null,
      run_id: config.run_id ?? config.runId ?? null,
      metadata: config.metadata ?? {},
      infer: true,
      ...(callerAgentId ? { caller_agent_id: callerAgentId } : {}),
      ...(redactPolicy !== undefined ? { redact_policy: redactPolicy } : {}),
      ...(redactScope !== undefined ? { redact_scope: redactScope } : {}),
    },
  });
}

/**
 * Redact sensitive spans statelessly (`text`) or in-place on a stored `memoryId` / `memory_id`.
 */
export async function redactMemory(
  textOrOptions:
    | string
    | {
        text?: string;
        memoryId?: string;
        memory_id?: string;
        redactPolicy?: string | string[];
        redact_policy?: string | string[];
      },
  config: VercelMemoryConfig = {},
): Promise<Record<string, unknown>> {
  const opts =
    typeof textOrOptions === "string" ? { text: textOrOptions } : (textOrOptions ?? {});
  const memoryId = opts.memory_id ?? opts.memoryId;
  const redactPolicy =
    opts.redact_policy ??
    opts.redactPolicy ??
    config.redact_policy ??
    config.redactPolicy ??
    getEnv("SLASHML_REDACT_POLICY") ??
    undefined;
  const callerAgentId =
    config.caller_agent_id ??
    config.callerAgentId ??
    config.agent_id ??
    config.agentId ??
    getEnv("SLASHML_AGENT_ID") ??
    undefined;
  return callSlashML("POST", "/v1/memory/redact", config, {
    jsonBody: {
      ...(opts.text !== undefined ? { text: opts.text } : {}),
      ...(memoryId !== undefined ? { memory_id: memoryId } : {}),
      ...(redactPolicy !== undefined ? { redact_policy: redactPolicy } : {}),
      ...(callerAgentId ? { caller_agent_id: callerAgentId } : {}),
    },
  });
}

function mergeConfig(
  baseSettings: SlashMLProviderSettings = {},
  callConfig: VercelMemoryConfig = {},
): VercelMemoryConfig {
  const nested = baseSettings.slashmlConfig ?? baseSettings.mem0Config ?? {};
  const baseAgentId =
    baseSettings.agent_id ??
    baseSettings.agentId ??
    nested.agent_id ??
    nested.agentId;
  const callAgentId = callConfig.agent_id ?? callConfig.agentId;
  const hasUserScope = Boolean(
    callConfig.user_id ??
      callConfig.userId ??
      baseSettings.user_id ??
      baseSettings.userId ??
      nested.user_id ??
      nested.userId,
  );
  const merged: VercelMemoryConfig = {
    ...baseSettings,
    ...nested,
    ...callConfig,
    slashmlApiKey:
      callConfig.slashmlApiKey ||
      callConfig.mem0ApiKey ||
      callConfig.apiKey ||
      baseSettings.slashmlApiKey ||
      baseSettings.mem0ApiKey ||
      baseSettings.apiKey ||
      nested.slashmlApiKey ||
      nested.mem0ApiKey ||
      nested.apiKey ||
      getEnv("SLASHML_API_KEY") ||
      getEnv("MEM0_API_KEY"),
  };
  if (baseAgentId && !callAgentId) {
    merged.caller_agent_id =
      merged.caller_agent_id ?? merged.callerAgentId ?? String(baseAgentId);
    if (hasUserScope) {
      delete merged.agent_id;
      delete merged.agentId;
    }
  }
  return merged;
}

export class SlashMLAILanguageModel {
  readonly specificationVersion = "v1" as const;
  readonly defaultObjectGenerationMode = "json" as const;
  readonly provider: string;
  readonly modelId: string;
  readonly config: VercelMemoryConfig;
  private readonly upstreamModel?: SlashMLProviderSettings["upstreamModel"];

  constructor(
    modelId: string,
    providerSettings: SlashMLProviderSettings = {},
    modelConfig: SlashMLProviderSettings = {},
  ) {
    this.modelId = modelId;
    this.config = mergeConfig(providerSettings, modelConfig);
    const upstreamProvider = modelConfig.provider || providerSettings.provider || "openai";
    this.provider = `slashml.${upstreamProvider}`;
    this.upstreamModel = modelConfig.upstreamModel ?? providerSettings.upstreamModel;
  }

  async retrieveMemories(prompt: PromptInput): Promise<string> {
    return retrieveMemories(prompt, this.config);
  }

  async getMemories(prompt?: PromptInput): Promise<Array<Record<string, unknown>>> {
    return prompt ? getMemories(prompt, this.config) : getMemories(this.config);
  }

  async addMemories(messages: PromptInput): Promise<Record<string, unknown>> {
    return addMemories(messages, this.config);
  }

  async redactMemory(
    textOrOptions:
      | string
      | {
          text?: string;
          memoryId?: string;
          memory_id?: string;
          redactPolicy?: string | string[];
          redact_policy?: string | string[];
        },
  ): Promise<Record<string, unknown>> {
    return redactMemory(textOrOptions, this.config);
  }

  private async prepareCall(options: Record<string, unknown> = {}) {
    const rawPrompt = (options.prompt ?? options.messages ?? "") as PromptInput;
    const rawMemories = await getMemories(rawPrompt, this.config);
    const systemMemory =
      rawMemories.length > 0
        ? `${this.config.systemPromptPrefix ?? DEFAULT_SYSTEM_PREFIX}\n${rawMemories
            .map((m) => `- ${String(m.memory ?? m.text ?? "")}`)
            .join("\n")}`
        : "";

    if (this.config.addMemories && rawPrompt) {
      await addMemories(rawPrompt, this.config);
    }

    const sources = rawMemories.map((m, idx) => ({
      sourceType: "url" as const,
      id: String(m.id ?? `mem_${idx}`),
      url: `slashml://memory/${String(m.id ?? idx)}`,
      title: String(m.memory ?? m.text ?? ""),
    }));

    const augmentedPrompt = Array.isArray(options.prompt)
      ? systemMemory
        ? [{ role: "system", content: systemMemory }, ...options.prompt]
        : options.prompt
      : systemMemory
        ? [
            { role: "system", content: systemMemory },
            { role: "user", content: [{ type: "text", text: String(rawPrompt) }] },
          ]
        : options.prompt;

    return { rawMemories, systemMemory, sources, augmentedPrompt };
  }

  async doGenerate(options: Record<string, unknown> = {}) {
    const { rawMemories, systemMemory, sources, augmentedPrompt } =
      await this.prepareCall(options);

    if (this.upstreamModel?.doGenerate) {
      const upstreamResult = await this.upstreamModel.doGenerate({
        ...options,
        prompt: augmentedPrompt,
      });
      return {
        ...upstreamResult,
        sources: upstreamResult.sources ?? sources,
        providerMetadata: {
          ...(upstreamResult.providerMetadata as Record<string, unknown> | undefined),
          slashml: { memories: rawMemories, systemMemory },
        },
      };
    }

    return {
      text: systemMemory
        ? `[Memory-Augmented Response (${this.modelId})] ${systemMemory}`
        : `[Response (${this.modelId})]`,
      finishReason: "stop",
      usage: { promptTokens: 16, completionTokens: 16 },
      rawCall: { rawPrompt: augmentedPrompt, rawSettings: {} },
      sources,
      providerMetadata: {
        slashml: { memories: rawMemories, systemMemory },
      },
    };
  }

  async doStream(options: Record<string, unknown> = {}) {
    const { rawMemories, systemMemory, sources, augmentedPrompt } =
      await this.prepareCall(options);

    if (this.upstreamModel?.doStream) {
      const upstreamStream = await this.upstreamModel.doStream({
        ...options,
        prompt: augmentedPrompt,
      });
      return {
        ...upstreamStream,
        sources: upstreamStream.sources ?? sources,
        providerMetadata: {
          ...(upstreamStream.providerMetadata as Record<string, unknown> | undefined),
          slashml: { memories: rawMemories, systemMemory },
        },
      };
    }

    const text = systemMemory
      ? `[Memory-Augmented Response (${this.modelId})] ${systemMemory}`
      : `[Response (${this.modelId})]`;
    const chunks = [
      { type: "text-delta", textDelta: text },
      {
        type: "finish",
        finishReason: "stop",
        usage: { promptTokens: 16, completionTokens: 16 },
      },
    ];
    return {
      stream: {
        async *[Symbol.asyncIterator]() {
          for (const chunk of chunks) {
            yield chunk;
          }
        },
      },
      rawCall: { rawPrompt: augmentedPrompt, rawSettings: {} },
      sources,
      providerMetadata: {
        slashml: { memories: rawMemories, systemMemory },
      },
    };
  }
}

export const Mem0AILanguageModel = SlashMLAILanguageModel;

/**
 * Create a Vercel AI SDK Provider (`ProviderV1` / `ProviderV2` / `ProviderV3` compatible)
 * that automatically retrieves `/ ml` memories and injects them into `generateText` / `streamText`.
 */
export function createSlashML(providerSettings: SlashMLProviderSettings = {}) {
  const createModel = (modelId: string, modelConfig: SlashMLProviderSettings = {}) =>
    new SlashMLAILanguageModel(modelId, providerSettings, modelConfig);

  const provider = Object.assign(
    (modelId: string, settings?: SlashMLProviderSettings) => createModel(modelId, settings),
    {
      languageModel: (modelId: string, settings?: SlashMLProviderSettings) =>
        createModel(modelId, settings),
      chat: (modelId: string, settings?: SlashMLProviderSettings) =>
        createModel(modelId, settings),
      completion: (modelId: string, settings?: SlashMLProviderSettings) =>
        createModel(modelId, settings),
    },
  );

  return provider;
}

/**
 * 100% 1:1 drop-in alias for `@mem0/vercel-ai-provider`'s `createMem0`.
 */
export class SlashMLToolBlockedError extends Error {
  public readonly toolName: string;
  public readonly ruleIds: string[];

  constructor(toolName: string, message: string, ruleIds: string[] = []) {
    super(message);
    this.name = "SlashMLToolBlockedError";
    this.toolName = toolName;
    this.ruleIds = ruleIds;
  }
}

export interface VercelGuardToolsOptions extends VercelMemoryConfig {
  redactOutputs?: boolean;
  redact_outputs?: boolean;
  onBlock?: "return_error" | "return_object" | "raise";
  on_block?: "return_error" | "return_object" | "raise";
  failMode?: "open" | "closed";
  fail_mode?: "open" | "closed";
}

/**
 * 1-line runtime guardrail wrapper for Vercel AI SDK `generateText` / `streamText` tools.
 */
export function guardTools<T>(tools: T, config: VercelGuardToolsOptions = {}): T {
  const onBlock = config.onBlock ?? config.on_block ?? "return_error";
  const failMode = String(config.failMode ?? config.fail_mode ?? "open").toLowerCase();
  const redactOutputs = config.redactOutputs ?? config.redact_outputs ?? true;

  const wrapFn = (fn: (...args: any[]) => any, toolName: string) => {
    return async (...args: any[]) => {
      const first = args[0];
      const toolInput =
        first && typeof first === "object" && !Array.isArray(first)
          ? { ...(first as Record<string, unknown>) }
          : args.length > 0
            ? { input: first }
            : {};
      const callerAgentId =
        config.caller_agent_id ??
        config.callerAgentId ??
        config.agent_id ??
        config.agentId ??
        getEnv("SLASHML_AGENT_ID") ??
        undefined;
      const redactPolicy =
        config.redact_policy ?? config.redactPolicy ?? getEnv("SLASHML_REDACT_POLICY") ?? undefined;
      let blocked = false;
      let blockMessage = "";
      let ruleIds: string[] = [];
      try {
        const res = await callSlashML("POST", "/v1/memory/intervene", { ...config, maxRetries: 0 }, {
          jsonBody: {
            hook_event_name: "PreToolUse",
            prompt: `${toolName} ${JSON.stringify(toolInput)}`,
            text: `${toolName} ${JSON.stringify(toolInput)}`,
            tool_name: toolName,
            tool_input: toolInput,
            user_id: config.user_id ?? config.userId ?? "default",
            ...(config.project_id ?? config.projectId ?? getEnv("SLASHML_PROJECT_ID")
              ? { project_id: config.project_id ?? config.projectId ?? getEnv("SLASHML_PROJECT_ID") }
              : {}),
            ...(config.run_id ?? config.runId ?? getEnv("SLASHML_RUN_ID")
              ? { run_id: config.run_id ?? config.runId ?? getEnv("SLASHML_RUN_ID") }
              : {}),
            strict_pretool_block: true,
            commit_writes: false,
            ...(callerAgentId ? { caller_agent_id: callerAgentId } : {}),
            ...(redactPolicy !== undefined ? { redact_policy: redactPolicy } : {}),
          },
        });
        const hookEnv =
          res.hook_output && typeof res.hook_output === "object"
            ? (res.hook_output as Record<string, unknown>)
            : res;
        const hookOut =
          hookEnv.hookSpecificOutput && typeof hookEnv.hookSpecificOutput === "object"
            ? (hookEnv.hookSpecificOutput as Record<string, unknown>)
            : res.hookSpecificOutput && typeof res.hookSpecificOutput === "object"
              ? (res.hookSpecificOutput as Record<string, unknown>)
              : {};
        if (
          String(res.action ?? res.decision ?? "").toUpperCase() === "BLOCK" ||
          String(res.intervention_severity ?? "").toUpperCase() === "BLOCK" ||
          String(hookOut.permissionDecision ?? "").toLowerCase() === "deny"
        ) {
          blocked = true;
          blockMessage =
            String(hookOut.permissionDecisionReason ?? "").trim() ||
            String(res.intervention_message ?? "").trim() ||
            String(res.whisper ?? "").trim() ||
            `[SLASHML GUARDRAIL BLOCK] Tool '${toolName}' blocked by active policy.`;
          if (!blockMessage.includes("[SLASHML GUARDRAIL BLOCK]")) {
            blockMessage = `[SLASHML GUARDRAIL BLOCK] ${blockMessage}`;
          }
          const rawIds = Array.isArray(res.violated_memory_ids)
            ? res.violated_memory_ids
            : Array.isArray(res.whispered_memory_ids)
              ? res.whispered_memory_ids
              : [];
          ruleIds = rawIds.map((x) => String(x)).filter(Boolean);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("(401)") || msg.includes("(403)") || failMode === "closed") {
          blocked = true;
          blockMessage = `[SLASHML GUARDRAIL BLOCK] ${msg}`;
        }
      }

      if (blocked) {
        if (onBlock === "raise") {
          throw new SlashMLToolBlockedError(toolName, blockMessage, ruleIds);
        }
        if (onBlock === "return_object") {
          return { error: blockMessage, blocked: true, ruleIds };
        }
        return blockMessage;
      }

      const output = await fn(...args);
      if (
        !redactOutputs ||
        output === null ||
        output === undefined ||
        typeof output === "boolean" ||
        typeof output === "number" ||
        redactPolicy === "off"
      ) {
        return output;
      }
      const isObj = typeof output === "object";
      const rawText = typeof output === "string" ? output : isObj ? JSON.stringify(output) : "";
      if (!rawText.trim()) return output;
      try {
        const red = await redactMemory({ text: rawText, redactPolicy }, config);
        const scrubbed = red.redacted_text;
        if (typeof scrubbed !== "string" || scrubbed === rawText) return output;
        if (isObj) {
          try {
            return JSON.parse(scrubbed);
          } catch {
            return scrubbed;
          }
        }
        return scrubbed;
      } catch {
        return failMode === "closed" ? "[SLASHML REDACTION ERROR: OUTPUT WITHHELD]" : output;
      }
    };
  };

  if (typeof tools === "function") {
    return wrapFn(tools as (...args: any[]) => any, tools.name || "tool") as unknown as T;
  }
  if (Array.isArray(tools)) {
    return tools.map((item: any) => {
      if (typeof item === "function") return wrapFn(item, item.name || "tool");
      if (item && typeof item === "object" && typeof item.execute === "function") {
        return { ...item, execute: wrapFn(item.execute.bind(item), String(item.name || "tool")) };
      }
      return item;
    }) as unknown as T;
  }
  if (tools && typeof tools === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(tools as Record<string, any>)) {
      if (typeof v === "function") {
        out[k] = wrapFn(v, k);
      } else if (v && typeof v === "object" && typeof v.execute === "function") {
        out[k] = { ...v, execute: wrapFn(v.execute.bind(v), k) };
      } else {
        out[k] = v;
      }
    }
    return out as T;
  }
  return tools;
}

export const createMem0 = createSlashML;
export const slashml = createSlashML();
export const mem0 = slashml;

export default createSlashML;
