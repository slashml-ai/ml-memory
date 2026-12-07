/**
 * @slashml/memory -- Official HTTP TypeScript / Node.js SDK for / ml (https://api.slashml.ai)
 *
 * 100% drop-in replacement for `mem0ai` (`MemoryClient`, `AsyncMemoryClient`, `Memory`, `AsyncMemory`).
 */

export const DEFAULT_BASE_URL = "https://api.slashml.ai";
export const DEFAULT_MODEL = "slashml-1.5-fast";
export const DEFAULT_TIMEOUT_MS = 30_000;

export type RedactBucket =
  | "SECRET"
  | "PCI_FINANCIAL"
  | "PII"
  | "PHI"
  | "COMMERCIAL_MNPI"
  | "LEGAL_HR"
  | "SECURITY_EXPLOIT";

export type RedactPreset =
  | "off"
  | "tier1_secrets"
  | "soc2_coding"
  | "gdpr"
  | "hipaa"
  | "enterprise_strict";

export type RedactPolicy = RedactPreset | RedactBucket[] | string | string[];
export type RedactScope = "memorize_and_recall" | "recall_only";
export type AccessMode = "read_write" | "read_only";

function normalizeRedactPolicy(
  value: RedactPolicy | null | undefined,
): string | string[] | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (Array.isArray(value)) {
    const cleaned = value.map((v) => String(v).trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : null;
  }
  const raw = String(value).trim();
  if (!raw) {
    return null;
  }
  if (raw.includes(",")) {
    const parts = raw
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : null;
  }
  return raw;
}

export interface MemoryClientOptions {
  apiKey?: string;
  api_key?: string;
  mem0ApiKey?: string;
  baseUrl?: string;
  base_url?: string;
  host?: string;
  orgId?: string;
  org_id?: string;
  projectId?: string;
  project_id?: string;
  runId?: string;
  run_id?: string;
  agentId?: string;
  agent_id?: string;
  callerAgentId?: string;
  caller_agent_id?: string;
  redactPolicy?: RedactPolicy;
  redact_policy?: RedactPolicy;
  redactScope?: RedactScope;
  redact_scope?: RedactScope;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface MemoryFilters {
  user_id?: string | null;
  userId?: string | null;
  agent_id?: string | null;
  agentId?: string | null;
  app_id?: string | null;
  appId?: string | null;
  run_id?: string | null;
  runId?: string | null;
  project_id?: string | null;
  projectId?: string | null;
  inherit_scopes?: boolean;
  inheritScopes?: boolean;
  metadata?: Record<string, unknown> | null;
  filters?: Record<string, unknown> | null;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  caller_agent_id?: string | null;
  callerAgentId?: string | null;
}

export interface AddMemoryOptions extends MemoryFilters {
  infer?: boolean;
  memory_id?: string;
  memoryId?: string;
}

export interface SearchMemoryOptions extends MemoryFilters {
  limit?: number;
  top_k?: number;
  topK?: number;
  threshold?: number;
}

export interface IngestOptions {
  namespace?: string;
  model?: string;
  metadata?: Record<string, unknown>;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface QueryOptions {
  namespace?: string;
  model?: string;
  top_k?: number;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface ForgetOptions {
  namespace?: string;
  purge?: boolean;
  reason?: string;
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface RedactOptions {
  text?: string;
  memory_id?: string;
  memoryId?: string;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  explicit_spans?: Array<Record<string, unknown>>;
  explicitSpans?: Array<Record<string, unknown>>;
  dry_run?: boolean;
  dryRun?: boolean;
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface PurgeOptions {
  dry_run?: boolean;
  dryRun?: boolean;
  reason?: string;
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface UndoOptions {
  caller_agent_id?: string;
  callerAgentId?: string;
}

export interface UpdateRedactionPolicyOptions {
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  access_mode?: AccessMode;
  accessMode?: AccessMode;
  allow_write?: boolean;
  allowWrite?: boolean;
}

export interface PreviewRedactionOptions {
  text?: string;
  agent_id?: string;
  agentId?: string;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
}

export interface ConfigureAgentOptions {
  agent_id?: string;
  agentId?: string;
  name?: string | null;
  access_mode?: AccessMode;
  accessMode?: AccessMode;
  allow_write?: boolean;
  allowWrite?: boolean;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  inherit_policy?: boolean;
  inheritPolicy?: boolean;
  inherit_access?: boolean;
  inheritAccess?: boolean;
  metadata?: Record<string, unknown>;
}

export interface MintWorkerTokenOptions {
  tier?: string;
  run_id?: string | null;
  runId?: string | null;
  project_id?: string | null;
  projectId?: string | null;
  access_mode?: AccessMode;
  accessMode?: AccessMode;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  ttl_seconds?: number;
  ttlSeconds?: number;
  can_delegate?: boolean;
  canDelegate?: boolean;
}

export interface PromoteRunOptions {
  run_id?: string | null;
  runId?: string | null;
  target_project_id?: string | null;
  targetProjectId?: string | null;
  target_user_id?: string | null;
  targetUserId?: string | null;
  memory_ids?: string[] | null;
  memoryIds?: string[] | null;
  discard_unpromoted?: boolean;
  discardUnpromoted?: boolean;
  caller_agent_id?: string | null;
  callerAgentId?: string | null;
}

export interface GuardToolsOptions {
  client?: MemoryClient;
  apiKey?: string;
  api_key?: string;
  baseUrl?: string;
  base_url?: string;
  userId?: string;
  user_id?: string;
  projectId?: string | null;
  project_id?: string | null;
  runId?: string | null;
  run_id?: string | null;
  callerAgentId?: string | null;
  caller_agent_id?: string | null;
  redactOutputs?: boolean;
  redact_outputs?: boolean;
  redactPolicy?: RedactPolicy;
  redact_policy?: RedactPolicy;
  onBlock?: "return_error" | "return_object" | "raise";
  on_block?: "return_error" | "return_object" | "raise";
  failMode?: "open" | "closed";
  fail_mode?: "open" | "closed";
}

export interface InterveneOptions {
  hook_event_name?: string;
  hookEventName?: string;
  prompt?: string;
  text?: string;
  last_assistant_message?: string | null;
  lastAssistantMessage?: string | null;
  stop_hook_active?: boolean;
  stopHookActive?: boolean;
  whispered_memory_ids?: string[] | null;
  whisperedMemoryIds?: string[] | null;
  tool_name?: string | null;
  toolName?: string | null;
  tool_input?: Record<string, unknown> | null;
  toolInput?: Record<string, unknown> | null;
  tool_response?: Record<string, unknown> | null;
  toolResponse?: Record<string, unknown> | null;
  user_id?: string | null;
  userId?: string | null;
  project_id?: string | null;
  projectId?: string | null;
  run_id?: string | null;
  runId?: string | null;
  session_id?: string | null;
  sessionId?: string | null;
  strict_pretool_block?: boolean;
  strictPretoolBlock?: boolean;
  passive_writes_only?: boolean;
  passiveWritesOnly?: boolean;
  source_ref?: string | null;
  sourceRef?: string | null;
  inherit_scopes?: boolean;
  inheritScopes?: boolean;
  model?: string;
  commit_writes?: boolean;
  commitWrites?: boolean;
  top_k?: number;
  topK?: number;
  redact_policy?: RedactPolicy;
  redactPolicy?: RedactPolicy;
  redact_scope?: RedactScope;
  redactScope?: RedactScope;
  caller_agent_id?: string | null;
  callerAgentId?: string | null;
  client_raw_tokens_delta?: number;
  clientRawTokensDelta?: number;
  client_dropped_tokens_delta?: number;
  clientDroppedTokensDelta?: number;
  client_dropped_events_delta?: number;
  clientDroppedEventsDelta?: number;
}

export interface StatusOptions {
  user_id?: string | null;
  userId?: string | null;
  client_raw_tokens_delta?: number;
  clientRawTokensDelta?: number;
  client_dropped_tokens_delta?: number;
  clientDroppedTokensDelta?: number;
  client_dropped_events_delta?: number;
  clientDroppedEventsDelta?: number;
}

export class SlashMLAPIError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly details: Record<string, unknown>;

  constructor(statusCode: number, message: string, details: Record<string, unknown> = {}) {
    super(`SlashMLAPIError (${statusCode}): ${message}`);
    this.name = "SlashMLAPIError";
    this.statusCode = statusCode;
    this.status = statusCode;
    this.details = details;
  }
}

export class SlashMLToolBlockedError extends Error {
  public readonly toolName: string;
  public readonly ruleIds: string[];
  public readonly rawResponse: Record<string, unknown>;

  constructor(
    toolName: string,
    message: string,
    ruleIds: string[] = [],
    rawResponse: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "SlashMLToolBlockedError";
    this.toolName = toolName;
    this.ruleIds = ruleIds;
    this.rawResponse = rawResponse;
  }
}

function getEnv(name: string): string | undefined {
  const g = globalThis as unknown as { process?: { env?: Record<string, string | undefined> } };
  if (typeof g.process !== "undefined" && g.process.env) {
    return g.process.env[name];
  }
  return undefined;
}

function wrapResults(res: unknown): Record<string, unknown> {
  if (Array.isArray(res)) {
    return { results: res };
  }
  return (res as Record<string, unknown>) ?? {};
}

export class ProjectManager {
  private readonly client: MemoryClient;

  constructor(client: MemoryClient) {
    this.client = client;
  }

  public async get(
    fieldsOrOptions?: string[] | { fields?: string[] },
  ): Promise<Record<string, unknown>> {
    const fields = Array.isArray(fieldsOrOptions)
      ? fieldsOrOptions
      : fieldsOrOptions?.fields;
    return this.client.request("GET", "/v1/project", {
      params: {
        org_id: this.client.orgId ?? undefined,
        project_id: this.client.projectId ?? undefined,
        fields: fields && fields.length > 0 ? fields.join(",") : undefined,
      },
    });
  }

  public async create(
    nameOrOptions: string | { name: string; description?: string; [k: string]: unknown },
    description?: string,
    extra: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    const body =
      typeof nameOrOptions === "string"
        ? { name: nameOrOptions, description, ...extra }
        : { ...nameOrOptions };
    return this.client.request("POST", "/v1/project", {
      jsonBody: {
        org_id: this.client.orgId ?? undefined,
        ...body,
      },
    });
  }

  public async update(settings: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {
      org_id: this.client.orgId ?? undefined,
      project_id: this.client.projectId ?? undefined,
      ...settings,
    };
    if (settings.customInstructions !== undefined && payload.custom_instructions === undefined) {
      payload.custom_instructions = settings.customInstructions;
    }
    if (settings.customCategories !== undefined && payload.custom_categories === undefined) {
      payload.custom_categories = settings.customCategories;
    }
    if (settings.enableGraph !== undefined && payload.enable_graph === undefined) {
      payload.enable_graph = settings.enableGraph;
    }
    return this.client.request("PATCH", "/v1/project", {
      jsonBody: payload,
    });
  }

  public async delete(): Promise<Record<string, unknown>> {
    return this.client.request("DELETE", "/v1/project", {
      params: {
        org_id: this.client.orgId ?? undefined,
        project_id: this.client.projectId ?? undefined,
      },
    });
  }

  public async getMembers(): Promise<Record<string, unknown>> {
    return this.client.request("GET", "/v1/project/members", {
      params: {
        org_id: this.client.orgId ?? undefined,
        project_id: this.client.projectId ?? undefined,
      },
    });
  }

  public async get_members(): Promise<Record<string, unknown>> {
    return this.getMembers();
  }

  public async addMember(
    emailOrOptions: string | { email: string; role?: string },
    role = "READER",
  ): Promise<Record<string, unknown>> {
    const email = typeof emailOrOptions === "string" ? emailOrOptions : emailOrOptions.email;
    const resolvedRole =
      typeof emailOrOptions === "string" ? role : (emailOrOptions.role ?? role);
    return this.client.request("POST", "/v1/project/members", {
      jsonBody: {
        email,
        role: resolvedRole,
        org_id: this.client.orgId ?? undefined,
        project_id: this.client.projectId ?? undefined,
      },
    });
  }

  public async add_member(
    emailOrOptions: string | { email: string; role?: string },
    role = "READER",
  ): Promise<Record<string, unknown>> {
    return this.addMember(emailOrOptions, role);
  }

  public async removeMember(
    emailOrOptions: string | { email: string },
  ): Promise<Record<string, unknown>> {
    const email = typeof emailOrOptions === "string" ? emailOrOptions : emailOrOptions.email;
    return this.client.request("DELETE", "/v1/project/members", {
      params: {
        email,
        org_id: this.client.orgId ?? undefined,
        project_id: this.client.projectId ?? undefined,
      },
    });
  }

  public async remove_member(
    emailOrOptions: string | { email: string },
  ): Promise<Record<string, unknown>> {
    return this.removeMember(emailOrOptions);
  }
}

export class AgentsManager {
  private readonly client: MemoryClient;

  constructor(client: MemoryClient) {
    this.client = client;
  }

  public async list(): Promise<Record<string, unknown>> {
    const res = await this.client.request<unknown>("GET", "/v1/agents/");
    return Array.isArray(res) ? { agents: res } : ((res as Record<string, unknown>) ?? {});
  }

  public async configure(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    const isObj = typeof agentIdOrOptions === "object" && agentIdOrOptions !== null;
    const opts: ConfigureAgentOptions = isObj ? agentIdOrOptions : options;
    const resolvedAgentId = isObj
      ? (opts.agent_id ?? opts.agentId ?? "")
      : agentIdOrOptions;
    const payload: Record<string, unknown> = {
      agent_id: String(resolvedAgentId).trim(),
    };
    if (opts.name !== undefined) payload.name = opts.name;
    const accessMode = opts.access_mode ?? opts.accessMode;
    if (accessMode !== undefined) payload.access_mode = accessMode;
    const allowWrite = opts.allow_write ?? opts.allowWrite;
    if (allowWrite !== undefined) payload.allow_write = Boolean(allowWrite);
    const redactPolicy = opts.redact_policy ?? opts.redactPolicy;
    if (redactPolicy !== undefined) {
      payload.redact_policy = normalizeRedactPolicy(redactPolicy);
    }
    const redactScope = opts.redact_scope ?? opts.redactScope;
    if (redactScope !== undefined) payload.redact_scope = redactScope;
    if (opts.inherit_policy ?? opts.inheritPolicy) payload.inherit_policy = true;
    if (opts.inherit_access ?? opts.inheritAccess) payload.inherit_access = true;
    if (opts.metadata !== undefined) payload.metadata = opts.metadata;
    return this.client.request("POST", "/v1/agents/", { jsonBody: payload });
  }

  public async upsert(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.configure(agentIdOrOptions, options);
  }

  public async delete(agentId: string): Promise<Record<string, unknown>> {
    return this.client.request(
      "DELETE",
      `/v1/agents/${encodeURIComponent(String(agentId).trim())}/`,
    );
  }

  public async mintToken(
    agentId: string,
    options: MintWorkerTokenOptions = {},
  ): Promise<Record<string, unknown>> {
    const effRunId = options.run_id ?? options.runId ?? this.client.runId;
    const effProjectId = options.project_id ?? options.projectId ?? this.client.projectId;
    const payload: Record<string, unknown> = {
      tier: options.tier ?? "worker",
      ttl_seconds: options.ttl_seconds ?? options.ttlSeconds ?? 7200,
      can_delegate: Boolean(options.can_delegate ?? options.canDelegate ?? false),
    };
    if (effRunId) payload.run_id = effRunId;
    if (effProjectId) payload.project_id = effProjectId;
    const accessMode = options.access_mode ?? options.accessMode;
    if (accessMode !== undefined) payload.access_mode = accessMode;
    const redactPolicy = options.redact_policy ?? options.redactPolicy;
    if (redactPolicy !== undefined) {
      payload.redact_policy = normalizeRedactPolicy(redactPolicy);
    }
    const redactScope = options.redact_scope ?? options.redactScope;
    if (redactScope !== undefined) payload.redact_scope = redactScope;
    return this.client.request(
      "POST",
      `/v1/agents/${encodeURIComponent(String(agentId).trim())}/tokens`,
      { jsonBody: payload },
    );
  }

  public async mint_token(
    agentId: string,
    options: MintWorkerTokenOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.mintToken(agentId, options);
  }

  public async revoke(agentId: string): Promise<Record<string, unknown>> {
    return this.client.request(
      "POST",
      `/v1/agents/${encodeURIComponent(String(agentId).trim())}/revoke`,
      { jsonBody: {} },
    );
  }

  public async revokeAll(): Promise<Record<string, unknown>> {
    return this.client.request("POST", "/v1/agents/revoke-all", { jsonBody: {} });
  }

  public async revoke_all(): Promise<Record<string, unknown>> {
    return this.revokeAll();
  }
}

export class MemoryClient {
  public readonly apiKey: string;
  public readonly baseUrl: string;
  public readonly orgId: string | null;
  public readonly projectId: string | null;
  public readonly runId: string | null;
  public readonly agentId: string | null;
  public readonly callerAgentId: string | null;
  public readonly redactPolicy: string | string[] | null;
  public readonly redactScope: RedactScope | null;
  public readonly model: string;
  public readonly timeoutMs: number;
  public readonly project: ProjectManager;
  public readonly agents: AgentsManager;
  public lastVaultRevision: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: MemoryClientOptions = {}) {
    const resolvedKey =
      options.apiKey ||
      options.api_key ||
      options.mem0ApiKey ||
      getEnv("SLASHML_API_KEY") ||
      getEnv("MEM0_API_KEY") ||
      "";
    const resolvedUrl =
      options.baseUrl ||
      options.base_url ||
      options.host ||
      getEnv("SLASHML_BASE_URL") ||
      getEnv("SLASHML_API_URL") ||
      DEFAULT_BASE_URL;
    const resolvedModel =
      options.model ||
      getEnv("SLASHML_MODEL") ||
      DEFAULT_MODEL;
    const rawAgentId =
      options.agentId ??
      options.agent_id ??
      options.callerAgentId ??
      options.caller_agent_id ??
      getEnv("SLASHML_AGENT_ID") ??
      null;
    const rawRunId =
      options.runId ??
      options.run_id ??
      getEnv("SLASHML_RUN_ID") ??
      null;
    const rawRedactPolicy =
      options.redactPolicy ??
      options.redact_policy ??
      getEnv("SLASHML_REDACT_POLICY") ??
      null;
    const rawRedactScope =
      options.redactScope ??
      options.redact_scope ??
      (getEnv("SLASHML_REDACT_SCOPE") as RedactScope | undefined) ??
      null;

    this.apiKey = resolvedKey;
    this.baseUrl = resolvedUrl.replace(/\/+$/, "");
    this.orgId = options.orgId || options.org_id || getEnv("SLASHML_ORG_ID") || null;
    this.projectId = options.projectId || options.project_id || getEnv("SLASHML_PROJECT_ID") || null;
    this.runId = rawRunId && String(rawRunId).trim() ? String(rawRunId).trim() : null;
    this.agentId = rawAgentId && String(rawAgentId).trim() ? String(rawAgentId).trim() : null;
    this.callerAgentId = this.agentId;
    this.redactPolicy = normalizeRedactPolicy(rawRedactPolicy);
    this.redactScope =
      rawRedactScope && String(rawRedactScope).trim()
        ? (String(rawRedactScope).trim() as RedactScope)
        : null;
    this.model = resolvedModel;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.lastVaultRevision = 0;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.project = new ProjectManager(this);
    this.agents = new AgentsManager(this);
  }

  private applyLifecycleDefaults(
    payload?: Record<string, unknown>,
    opts: {
      redactPolicy?: RedactPolicy;
      redactScope?: RedactScope;
      callerAgentId?: string | null;
    } = {},
  ): Record<string, string> | undefined {
    const effPolicy =
      opts.redactPolicy !== undefined
        ? normalizeRedactPolicy(opts.redactPolicy)
        : this.redactPolicy;
    const effScope = opts.redactScope ?? this.redactScope;
    const effCaller =
      opts.callerAgentId !== undefined && opts.callerAgentId !== null
        ? String(opts.callerAgentId).trim()
        : this.agentId;
    if (payload) {
      if (effPolicy !== null && payload.redact_policy === undefined) {
        payload.redact_policy = effPolicy;
      }
      if (effScope && payload.redact_scope === undefined) {
        payload.redact_scope = effScope;
      }
      if (effCaller && payload.caller_agent_id === undefined) {
        payload.caller_agent_id = effCaller;
      }
    }
    return effCaller ? { "X-SlashML-Agent-Id": effCaller } : undefined;
  }

  public async request<T = Record<string, unknown>>(
    method: string,
    path: string,
    options: {
      params?: Record<string, unknown>;
      jsonBody?: Record<string, unknown>;
      headers?: Record<string, string>;
    } = {},
  ): Promise<T> {
    if (!this.apiKey) {
      throw new SlashMLAPIError(
        401,
        "API key is required. Pass `apiKey: 'sml_...'` or set SLASHML_API_KEY.",
      );
    }

    let url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    if (options.params) {
      const searchParams = new URLSearchParams();
      for (const [key, value] of Object.entries(options.params)) {
        if (value !== undefined && value !== null) {
          searchParams.set(key, String(value));
        }
      }
      const qs = searchParams.toString();
      if (qs) {
        url = `${url}?${qs}`;
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": "slashml-memory-ts/1.0.16",
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
      headers["X-API-Key"] = this.apiKey;
    }
    if (this.orgId) {
      headers["X-SlashML-Org-Id"] = this.orgId;
    }
    if (this.projectId) {
      headers["X-SlashML-Project-Id"] = this.projectId;
    }
    if (this.runId) {
      headers["X-SlashML-Run-Id"] = this.runId;
    }
    if (this.agentId) {
      headers["X-SlashML-Agent-Id"] = this.agentId;
    }
    if (options.headers) {
      for (const [hk, hv] of Object.entries(options.headers)) {
        if (hv) headers[hk] = hv;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method: method.toUpperCase(),
        headers,
        body: options.jsonBody !== undefined ? JSON.stringify(options.jsonBody) : undefined,
        signal: controller.signal,
      });

      const revHdr =
        response.headers && typeof response.headers.get === "function"
          ? response.headers.get("x-slashml-vault-revision") ||
            response.headers.get("X-SlashML-Vault-Revision")
          : null;
      if (revHdr) {
        const parsedRev = Number.parseInt(String(revHdr).trim(), 10);
        if (Number.isFinite(parsedRev) && parsedRev > this.lastVaultRevision) {
          this.lastVaultRevision = parsedRev;
        }
      }

      const rawText = await response.text();
      let parsed: Record<string, unknown> = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsed = { raw: rawText };
        }
      }

      if (!response.ok) {
        const message =
          (parsed.error as string) ||
          (parsed.detail as string) ||
          (parsed.message as string) ||
          response.statusText ||
          "HTTP Error";
        throw new SlashMLAPIError(response.status, message, parsed);
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof SlashMLAPIError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new SlashMLAPIError(0, `Failed to reach / ml API at ${url}: ${message}`);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------------------------------------------------------------------------
  // Native / ml Memory Endpoints (/v1/memory/*)
  // ---------------------------------------------------------------------------

  public async ingest(
    documents: string | string[],
    options: IngestOptions = {},
  ): Promise<Record<string, unknown>> {
    const docs = typeof documents === "string" ? [documents] : Array.from(documents);
    const payload: Record<string, unknown> = {
      namespace: options.namespace ?? "default",
      model: options.model ?? this.model,
      documents: docs,
      metadata: options.metadata ?? {},
    };
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: options.redact_policy ?? options.redactPolicy,
      redactScope: options.redact_scope ?? options.redactScope,
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("POST", "/v1/memory/ingest", { jsonBody: payload, headers });
  }

  public async query(
    prompt: string,
    options: QueryOptions = {},
  ): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {
      namespace: options.namespace ?? "default",
      model: options.model ?? this.model,
      prompt,
      top_k: options.top_k ?? 5,
    };
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: options.redact_policy ?? options.redactPolicy,
      redactScope: options.redact_scope ?? options.redactScope,
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("POST", "/v1/memory/query", { jsonBody: payload, headers });
  }

  public async decide(options: {
    state: unknown;
    questions: Array<Record<string, unknown>>;
    memory_scope?: {
      project_id?: string;
      user_id?: string;
      top_k?: number;
      include_rules?: boolean;
    };
    memoryScope?: {
      projectId?: string;
      userId?: string;
      topK?: number;
      includeRules?: boolean;
    };
    project_id?: string;
    projectId?: string;
    user_id?: string;
    userId?: string;
    top_k?: number;
    topK?: number;
    include_rules?: boolean;
    includeRules?: boolean;
    memories?: Array<Record<string, unknown>>;
    escalate_entropy_threshold?: number;
    escalateEntropyThreshold?: number;
  }): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {
      state: options.state,
      questions: options.questions,
    };
    const rawScope = options.memory_scope ?? options.memoryScope;
    const flatProject = options.project_id ?? options.projectId;
    const flatUser = options.user_id ?? options.userId;
    const flatTopK = options.top_k ?? options.topK;
    const flatIncludeRules = options.include_rules ?? options.includeRules;
    if (rawScope !== undefined) {
      const s = rawScope as Record<string, unknown>;
      const scope: Record<string, unknown> = {};
      if (s.project_id ?? s.projectId) scope.project_id = s.project_id ?? s.projectId;
      if (s.user_id ?? s.userId) scope.user_id = s.user_id ?? s.userId;
      if (s.top_k !== undefined || s.topK !== undefined) scope.top_k = s.top_k ?? s.topK;
      if (s.include_rules !== undefined || s.includeRules !== undefined) {
        scope.include_rules = s.include_rules ?? s.includeRules;
      }
      payload.memory_scope = scope;
    } else if (
      flatProject !== undefined ||
      flatUser !== undefined ||
      flatTopK !== undefined ||
      flatIncludeRules !== undefined
    ) {
      const scope: Record<string, unknown> = { top_k: flatTopK ?? 5 };
      if (flatProject !== undefined) scope.project_id = flatProject;
      if (flatUser !== undefined) scope.user_id = flatUser;
      if (flatIncludeRules !== undefined) scope.include_rules = flatIncludeRules;
      payload.memory_scope = scope;
    }
    if (options.memories !== undefined) {
      payload.memories = options.memories;
    }
    const escThreshold = options.escalate_entropy_threshold ?? options.escalateEntropyThreshold;
    if (escThreshold !== undefined) {
      payload.escalate_entropy_threshold = escThreshold;
    }
    return this.request("POST", "/v1/decide", { jsonBody: payload });
  }

  public async systemone(options: {
    state: unknown;
    questions: Record<string, Record<string, unknown>> | Array<Record<string, unknown>>;
    memory_scope?: Record<string, unknown>;
    memoryScope?: Record<string, unknown>;
    memories?: Array<Record<string, unknown>>;
    escalate_entropy_threshold?: number;
    escalateEntropyThreshold?: number;
  }): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {
      state: options.state,
      questions: options.questions,
    };
    const scope = options.memory_scope ?? options.memoryScope;
    if (scope !== undefined) payload.memory_scope = scope;
    if (options.memories !== undefined) payload.memories = options.memories;
    const escThreshold = options.escalate_entropy_threshold ?? options.escalateEntropyThreshold;
    if (escThreshold !== undefined) payload.escalate_entropy_threshold = escThreshold;
    return this.request("POST", "/v1/systemone", { jsonBody: payload });
  }

  public async forget(
    target: string,
    options: ForgetOptions = {},
  ): Promise<Record<string, unknown>> {
    if (options.purge) {
      return this.purge(target, {
        reason: options.reason,
        caller_agent_id: options.caller_agent_id ?? options.callerAgentId,
      });
    }
    const payload: Record<string, unknown> = {
      namespace: options.namespace ?? "default",
      target,
    };
    if (options.reason !== undefined) {
      payload.reason = options.reason;
    }
    const headers = this.applyLifecycleDefaults(payload, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("POST", "/v1/memory/forget", { jsonBody: payload, headers });
  }

  public async redact(
    textOrOptions: string | RedactOptions,
    options: RedactOptions = {},
  ): Promise<Record<string, unknown>> {
    const opts: RedactOptions =
      typeof textOrOptions === "string"
        ? { ...options, text: options.text ?? textOrOptions }
        : { ...textOrOptions, ...options };
    const payload: Record<string, unknown> = {};
    if (opts.text !== undefined) {
      payload.text = opts.text;
    }
    const memId = opts.memory_id ?? opts.memoryId;
    if (memId) {
      payload.memory_id = memId;
    }
    const explicitSpans = opts.explicit_spans ?? opts.explicitSpans;
    if (explicitSpans !== undefined) {
      payload.explicit_spans = explicitSpans;
    }
    const dryRun = opts.dry_run ?? opts.dryRun;
    if (dryRun !== undefined) {
      payload.dry_run = Boolean(dryRun);
    }
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: opts.redact_policy ?? opts.redactPolicy,
      callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
    });
    return this.request("POST", "/v1/memory/redact", { jsonBody: payload, headers });
  }

  public async purge(
    memoryIds: string | string[],
    options: PurgeOptions = {},
  ): Promise<Record<string, unknown>> {
    const ids = typeof memoryIds === "string" ? [memoryIds] : Array.from(memoryIds);
    const payload: Record<string, unknown> = {
      memory_ids: ids,
    };
    const dryRun = options.dry_run ?? options.dryRun;
    if (dryRun !== undefined) {
      payload.dry_run = Boolean(dryRun);
    }
    if (options.reason !== undefined) {
      payload.reason = options.reason;
    }
    const headers = this.applyLifecycleDefaults(payload, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("POST", "/v1/memory/purge", { jsonBody: payload, headers });
  }

  public async undo(
    undoToken: string,
    options: UndoOptions = {},
  ): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {
      undo_token: undoToken,
    };
    const headers = this.applyLifecycleDefaults(payload, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("POST", "/v1/memory/undo", { jsonBody: payload, headers });
  }

  public async getRedactionPolicy(): Promise<Record<string, unknown>> {
    return this.request("GET", "/v1/memory/redact/policy");
  }

  public async get_redaction_policy(): Promise<Record<string, unknown>> {
    return this.getRedactionPolicy();
  }

  public async updateRedactionPolicy(
    options: UpdateRedactionPolicyOptions = {},
  ): Promise<Record<string, unknown>> {
    const payload: Record<string, unknown> = {};
    const redactPolicy = options.redact_policy ?? options.redactPolicy;
    if (redactPolicy !== undefined) {
      payload.redact_policy = normalizeRedactPolicy(redactPolicy);
    }
    const redactScope = options.redact_scope ?? options.redactScope;
    if (redactScope !== undefined) {
      payload.redact_scope = redactScope;
    }
    const accessMode = options.access_mode ?? options.accessMode;
    if (accessMode !== undefined) {
      payload.access_mode = accessMode;
    }
    const allowWrite = options.allow_write ?? options.allowWrite;
    if (allowWrite !== undefined) {
      payload.allow_write = Boolean(allowWrite);
    }
    return this.request("PUT", "/v1/memory/redact/policy", { jsonBody: payload });
  }

  public async update_redaction_policy(
    options: UpdateRedactionPolicyOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.updateRedactionPolicy(options);
  }

  public async previewRedaction(
    textOrOptions: string | PreviewRedactionOptions,
    options: PreviewRedactionOptions = {},
  ): Promise<Record<string, unknown>> {
    const opts: PreviewRedactionOptions =
      typeof textOrOptions === "string"
        ? { ...options, text: options.text ?? textOrOptions }
        : { ...textOrOptions, ...options };
    const payload: Record<string, unknown> = {
      text: opts.text ?? "",
    };
    const agentId = opts.agent_id ?? opts.agentId;
    if (agentId) {
      payload.agent_id = agentId;
    }
    const redactPolicy = opts.redact_policy ?? opts.redactPolicy;
    if (redactPolicy !== undefined) {
      payload.redact_policy = normalizeRedactPolicy(redactPolicy);
    }
    const redactScope = opts.redact_scope ?? opts.redactScope;
    if (redactScope !== undefined) {
      payload.redact_scope = redactScope;
    }
    return this.request("POST", "/v1/memory/redact/preview", { jsonBody: payload });
  }

  public async preview_redaction(
    textOrOptions: string | PreviewRedactionOptions,
    options: PreviewRedactionOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.previewRedaction(textOrOptions, options);
  }

  public async listAgents(): Promise<Record<string, unknown>> {
    return this.agents.list();
  }

  public async listAgentPolicies(): Promise<Record<string, unknown>> {
    return this.agents.list();
  }

  public async list_agents(): Promise<Record<string, unknown>> {
    return this.agents.list();
  }

  public async list_agent_policies(): Promise<Record<string, unknown>> {
    return this.agents.list();
  }

  public async configureAgent(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.configure(agentIdOrOptions, options);
  }

  public async upsertAgentPolicy(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.configure(agentIdOrOptions, options);
  }

  public async configure_agent(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.configure(agentIdOrOptions, options);
  }

  public async upsert_agent_policy(
    agentIdOrOptions: string | ConfigureAgentOptions,
    options: ConfigureAgentOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.configure(agentIdOrOptions, options);
  }

  public async deleteAgent(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.delete(agentId);
  }

  public async deleteAgentPolicy(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.delete(agentId);
  }

  public async delete_agent(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.delete(agentId);
  }

  public async delete_agent_policy(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.delete(agentId);
  }

  public async mintWorkerToken(
    agentId: string,
    options: MintWorkerTokenOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.mintToken(agentId, options);
  }

  public async mint_worker_token(
    agentId: string,
    options: MintWorkerTokenOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.agents.mintToken(agentId, options);
  }

  public async revokeAgentTokens(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.revoke(agentId);
  }

  public async revoke_agent_tokens(agentId: string): Promise<Record<string, unknown>> {
    return this.agents.revoke(agentId);
  }

  public async revokeAllTokens(): Promise<Record<string, unknown>> {
    return this.agents.revokeAll();
  }

  public async revoke_all_tokens(): Promise<Record<string, unknown>> {
    return this.agents.revokeAll();
  }

  public async promoteRun(
    runIdOrOptions?: string | PromoteRunOptions,
    options: PromoteRunOptions = {},
  ): Promise<Record<string, unknown>> {
    const isStr = typeof runIdOrOptions === "string";
    const opts: PromoteRunOptions = isStr
      ? { ...options, run_id: runIdOrOptions }
      : { ...(runIdOrOptions ?? {}), ...options };
    const effRunId = opts.run_id ?? opts.runId ?? this.runId;
    if (!effRunId) {
      throw new SlashMLAPIError(
        400,
        "runId is required for promoteRun (pass runId or set SLASHML_RUN_ID).",
      );
    }
    const payload: Record<string, unknown> = {
      run_id: effRunId,
      discard_unpromoted: Boolean(opts.discard_unpromoted ?? opts.discardUnpromoted ?? false),
    };
    const targetProject = opts.target_project_id ?? opts.targetProjectId ?? this.projectId;
    if (targetProject) payload.target_project_id = targetProject;
    const targetUser = opts.target_user_id ?? opts.targetUserId;
    if (targetUser) payload.target_user_id = targetUser;
    const memoryIds = opts.memory_ids ?? opts.memoryIds;
    if (memoryIds !== undefined && memoryIds !== null) payload.memory_ids = memoryIds;
    const headers = this.applyLifecycleDefaults(payload, {
      callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
    });
    return this.request("POST", "/v1/memory/promote", { jsonBody: payload, headers });
  }

  public async promote_run(
    runIdOrOptions?: string | PromoteRunOptions,
    options: PromoteRunOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.promoteRun(runIdOrOptions, options);
  }

  public async intervene(
    textOrPayload: string | InterveneOptions,
    options: InterveneOptions = {},
  ): Promise<Record<string, unknown>> {
    const opts: InterveneOptions =
      typeof textOrPayload === "string"
        ? { ...options, prompt: options.prompt ?? textOrPayload, text: options.text ?? textOrPayload }
        : { ...textOrPayload, ...options };
    const resolvedText = opts.text ?? opts.prompt ?? "";
    const resolvedModel = opts.model ?? this.model;
    const resolvedProjectId = opts.project_id ?? opts.projectId ?? this.projectId ?? null;
    const resolvedRunId = opts.run_id ?? opts.runId ?? this.runId ?? null;
    const resolvedSessionId = opts.session_id ?? opts.sessionId ?? null;
    const strictBlock = opts.strict_pretool_block ?? opts.strictPretoolBlock;
    const passiveWritesOnly = opts.passive_writes_only ?? opts.passiveWritesOnly;
    const sourceRef = opts.source_ref ?? opts.sourceRef ?? undefined;
    const inheritScopes = opts.inherit_scopes ?? opts.inheritScopes;
    const lastAssistantMsg =
      opts.last_assistant_message ?? opts.lastAssistantMessage ?? undefined;
    const stopHookActive =
      opts.stop_hook_active ?? opts.stopHookActive ?? undefined;
    const whisperedIds =
      opts.whispered_memory_ids ?? opts.whisperedMemoryIds ?? undefined;
    const payload: Record<string, unknown> = {
      hook_event_name: opts.hook_event_name ?? opts.hookEventName ?? "UserPromptSubmit",
      prompt: opts.prompt ?? resolvedText,
      text: resolvedText,
      ...(lastAssistantMsg !== undefined ? { last_assistant_message: lastAssistantMsg } : {}),
      ...(stopHookActive !== undefined ? { stop_hook_active: Boolean(stopHookActive) } : {}),
      ...(whisperedIds && whisperedIds.length > 0 ? { whispered_memory_ids: whisperedIds } : {}),
      tool_name: opts.tool_name ?? opts.toolName ?? null,
      tool_input: opts.tool_input ?? opts.toolInput ?? null,
      tool_response: opts.tool_response ?? opts.toolResponse ?? null,
      user_id: opts.user_id ?? opts.userId ?? "default",
      ...(resolvedProjectId ? { project_id: resolvedProjectId } : {}),
      ...(resolvedRunId ? { run_id: resolvedRunId } : {}),
      ...(resolvedSessionId ? { session_id: resolvedSessionId } : {}),
      ...(strictBlock !== undefined ? { strict_pretool_block: Boolean(strictBlock) } : {}),
      ...(passiveWritesOnly ? { passive_writes_only: true } : {}),
      ...(sourceRef ? { source_ref: String(sourceRef) } : {}),
      ...(inheritScopes !== undefined ? { inherit_scopes: Boolean(inheritScopes) } : {}),
      model: resolvedModel,
      commit_writes: opts.commit_writes ?? opts.commitWrites ?? true,
      top_k: opts.top_k ?? opts.topK ?? 5,
      client_raw_tokens_delta: opts.client_raw_tokens_delta ?? opts.clientRawTokensDelta ?? 0,
      client_dropped_tokens_delta:
        opts.client_dropped_tokens_delta ?? opts.clientDroppedTokensDelta ?? 0,
      client_dropped_events_delta:
        opts.client_dropped_events_delta ?? opts.clientDroppedEventsDelta ?? 0,
    };
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: opts.redact_policy ?? opts.redactPolicy,
      redactScope: opts.redact_scope ?? opts.redactScope,
      callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
    });
    return this.request("POST", "/v1/memory/intervene", { jsonBody: payload, headers });
  }

  public async getContextLoop(
    options: { event_type?: string; scope?: string; limit?: number } = {},
  ): Promise<Record<string, unknown>> {
    const params: Record<string, string | number> = { limit: options.limit ?? 50 };
    if (options.event_type) params.event_type = options.event_type;
    if (options.scope) params.scope = options.scope;
    return this.request("GET", "/v1/memory/context-loop", { params });
  }

  public async setContextLoopPolicy(options: {
    mode?: "active" | "shadow" | "bypass";
    bypass_ttl_seconds?: number;
    auto_mute_enabled?: boolean;
    reason?: string;
  }): Promise<Record<string, unknown>> {
    return this.request("PUT", "/v1/memory/context-loop/policy", { jsonBody: options });
  }

  public async undoContextEvent(eventId: string): Promise<Record<string, unknown>> {
    return this.request("POST", `/v1/memory/context-events/${encodeURIComponent(eventId)}/undo`, {
      jsonBody: {},
    });
  }

  public async restoreContextEvent(eventId: string): Promise<Record<string, unknown>> {
    return this.request("POST", `/v1/memory/context-events/${encodeURIComponent(eventId)}/restore`, {
      jsonBody: {},
    });
  }

  public async status(options: StatusOptions = {}): Promise<Record<string, unknown>> {
    const uid = options.user_id ?? options.userId ?? "default";
    const rawDelta = options.client_raw_tokens_delta ?? options.clientRawTokensDelta ?? 0;
    const droppedTokDelta =
      options.client_dropped_tokens_delta ?? options.clientDroppedTokensDelta ?? 0;
    const droppedEvDelta =
      options.client_dropped_events_delta ?? options.clientDroppedEventsDelta ?? 0;
    if (rawDelta > 0 || droppedTokDelta > 0 || droppedEvDelta > 0) {
      return this.request("POST", "/v1/memory/status", {
        jsonBody: {
          user_id: uid,
          client_raw_tokens_delta: rawDelta,
          client_dropped_tokens_delta: droppedTokDelta,
          client_dropped_events_delta: droppedEvDelta,
        },
      });
    }
    return this.request("GET", "/v1/memory/status", {
      params: { user_id: uid },
    });
  }

  // ---------------------------------------------------------------------------
  // Mem0-Compatible REST Endpoints (/v1/memories/*)
  // ---------------------------------------------------------------------------

  public async add(
    messages: string | Array<Record<string, unknown>> | Record<string, unknown>,
    options: AddMemoryOptions = {},
  ): Promise<Record<string, unknown>> {
    const memId = options.memory_id ?? options.memoryId;
    const normalizedMessages =
      typeof messages === "string"
        ? [{ role: "user", content: messages, ...(memId ? { id: memId } : {}) }]
        : Array.isArray(messages)
          ? messages
          : [messages];
    const payload: Record<string, unknown> = {
      messages: normalizedMessages,
      ...(typeof messages === "string" ? { text: messages } : {}),
      user_id: options.user_id ?? options.userId ?? null,
      agent_id: options.agent_id ?? options.agentId ?? null,
      app_id: options.app_id ?? options.appId ?? null,
      run_id: options.run_id ?? options.runId ?? this.runId ?? null,
      ...(options.project_id ?? options.projectId ?? this.projectId
        ? { project_id: options.project_id ?? options.projectId ?? this.projectId }
        : {}),
      metadata: options.metadata ?? {},
      infer: options.infer ?? true,
      model: this.model,
    };
    if (memId) {
      payload.memory_id = memId;
      payload.id = memId;
    }
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: options.redact_policy ?? options.redactPolicy,
      redactScope: options.redact_scope ?? options.redactScope,
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return wrapResults(
      await this.request<unknown>("POST", "/v1/memories", { jsonBody: payload, headers }),
    );
  }

  public async search(
    queryOrOptions: string | ({ query: string } & SearchMemoryOptions),
    options: SearchMemoryOptions = {},
  ): Promise<Record<string, unknown>> {
    const isObj = typeof queryOrOptions === "object" && queryOrOptions !== null;
    const query = isObj ? queryOrOptions.query : queryOrOptions;
    const opts: SearchMemoryOptions = isObj ? queryOrOptions : options;
    const effectiveLimit = opts.top_k ?? opts.topK ?? opts.limit ?? 5;
    const inheritScopes = opts.inherit_scopes ?? opts.inheritScopes;
    const effProj = opts.project_id ?? opts.projectId ?? this.projectId;
    const payload: Record<string, unknown> = {
      query,
      user_id: opts.user_id ?? opts.userId ?? null,
      agent_id: opts.agent_id ?? opts.agentId ?? null,
      app_id: opts.app_id ?? opts.appId ?? null,
      run_id: opts.run_id ?? opts.runId ?? this.runId ?? null,
      ...(effProj ? { project_id: effProj } : {}),
      ...(inheritScopes !== undefined ? { inherit_scopes: Boolean(inheritScopes) } : {}),
      limit: effectiveLimit,
      top_k: effectiveLimit,
      filters: opts.filters ?? opts.metadata ?? null,
      threshold: opts.threshold ?? null,
      model: this.model,
    };
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: opts.redact_policy ?? opts.redactPolicy,
      redactScope: opts.redact_scope ?? opts.redactScope,
      callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
    });
    return wrapResults(
      await this.request<unknown>("POST", "/v1/memories/search", { jsonBody: payload, headers }),
    );
  }

  public async recall(
    queryOrOptions: string | ({ query: string } & SearchMemoryOptions),
    options: SearchMemoryOptions = {},
  ): Promise<Record<string, unknown>> {
    return this.search(queryOrOptions, options);
  }

  public async getAll(
    options: MemoryFilters & { limit?: number } = {},
  ): Promise<Record<string, unknown>> {
    const effPolicy = normalizeRedactPolicy(
      options.redact_policy ?? options.redactPolicy ?? this.redactPolicy,
    );
    const effScope = options.redact_scope ?? options.redactScope ?? this.redactScope;
    const inheritScopes = options.inherit_scopes ?? options.inheritScopes;
    const headers = this.applyLifecycleDefaults(undefined, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return wrapResults(
      await this.request<unknown>("GET", "/v1/memories", {
        params: {
          user_id: options.user_id ?? options.userId ?? undefined,
          agent_id: options.agent_id ?? options.agentId ?? undefined,
          app_id: options.app_id ?? options.appId ?? undefined,
          run_id: options.run_id ?? options.runId ?? this.runId ?? undefined,
          project_id: options.project_id ?? options.projectId ?? this.projectId ?? undefined,
          inherit_scopes: inheritScopes !== undefined ? Boolean(inheritScopes) : undefined,
          limit: options.limit ?? 100,
          redact_policy: Array.isArray(effPolicy) ? effPolicy.join(",") : (effPolicy ?? undefined),
          redact_scope: effScope ?? undefined,
        },
        headers,
      }),
    );
  }

  public async get_all(
    options: MemoryFilters & { limit?: number } = {},
  ): Promise<Record<string, unknown>> {
    return this.getAll(options);
  }

  public async get(
    memoryId: string,
    options: {
      redact_policy?: RedactPolicy;
      redactPolicy?: RedactPolicy;
      redact_scope?: RedactScope;
      redactScope?: RedactScope;
      caller_agent_id?: string;
      callerAgentId?: string;
    } = {},
  ): Promise<Record<string, unknown> | null> {
    const effPolicy = normalizeRedactPolicy(
      options.redact_policy ?? options.redactPolicy ?? this.redactPolicy,
    );
    const effScope = options.redact_scope ?? options.redactScope ?? this.redactScope;
    const headers = this.applyLifecycleDefaults(undefined, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    try {
      return await this.request("GET", `/v1/memories/${encodeURIComponent(memoryId)}`, {
        params: {
          redact_policy: Array.isArray(effPolicy) ? effPolicy.join(",") : (effPolicy ?? undefined),
          redact_scope: effScope ?? undefined,
        },
        headers,
      });
    } catch (err) {
      if (err instanceof SlashMLAPIError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  }

  public async update(
    memoryId: string,
    data:
      | string
      | {
          text?: string;
          metadata?: Record<string, unknown>;
          redact_policy?: RedactPolicy;
          redactPolicy?: RedactPolicy;
          redact_scope?: RedactScope;
          redactScope?: RedactScope;
          caller_agent_id?: string;
          callerAgentId?: string;
        },
    options: {
      redact_policy?: RedactPolicy;
      redactPolicy?: RedactPolicy;
      redact_scope?: RedactScope;
      redactScope?: RedactScope;
      caller_agent_id?: string;
      callerAgentId?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    const isStr = typeof data === "string";
    const body: Record<string, unknown> = isStr
      ? { text: data }
      : { text: data.text ?? "", metadata: data.metadata };
    const headers = this.applyLifecycleDefaults(body, {
      redactPolicy:
        options.redact_policy ??
        options.redactPolicy ??
        (!isStr ? (data.redact_policy ?? data.redactPolicy) : undefined),
      redactScope:
        options.redact_scope ??
        options.redactScope ??
        (!isStr ? (data.redact_scope ?? data.redactScope) : undefined),
      callerAgentId:
        options.caller_agent_id ??
        options.callerAgentId ??
        (!isStr ? (data.caller_agent_id ?? data.callerAgentId) : undefined),
    });
    return this.request("PUT", `/v1/memories/${encodeURIComponent(memoryId)}`, {
      jsonBody: body,
      headers,
    });
  }

  public async delete(
    memoryId: string,
    options: { caller_agent_id?: string; callerAgentId?: string } = {},
  ): Promise<Record<string, unknown>> {
    const headers = this.applyLifecycleDefaults(undefined, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("DELETE", `/v1/memories/${encodeURIComponent(memoryId)}`, { headers });
  }

  public async deleteAll(options: MemoryFilters = {}): Promise<Record<string, unknown>> {
    const headers = this.applyLifecycleDefaults(undefined, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("DELETE", "/v1/memories", {
      params: {
        user_id: options.user_id ?? options.userId ?? undefined,
        agent_id: options.agent_id ?? options.agentId ?? undefined,
        app_id: options.app_id ?? options.appId ?? undefined,
        run_id: options.run_id ?? options.runId ?? undefined,
      },
      headers,
    });
  }

  public async delete_all(options: MemoryFilters = {}): Promise<Record<string, unknown>> {
    return this.deleteAll(options);
  }

  public async reset(): Promise<Record<string, unknown>> {
    return this.request("POST", "/v1/memories/reset", { jsonBody: {} });
  }

  public async history(memoryId: string): Promise<Array<Record<string, unknown>>> {
    const resp = await this.request<Record<string, unknown> | Array<Record<string, unknown>>>(
      "GET",
      `/v1/memories/${encodeURIComponent(memoryId)}/history`,
    );
    if (Array.isArray(resp)) {
      return resp;
    }
    if (Array.isArray(resp.history)) {
      return resp.history as Array<Record<string, unknown>>;
    }
    if (Array.isArray(resp.results)) {
      return resp.results as Array<Record<string, unknown>>;
    }
    return [];
  }

  public async batchUpdate(
    memories: Array<Record<string, unknown>>,
    options: {
      redact_policy?: RedactPolicy;
      redactPolicy?: RedactPolicy;
      redact_scope?: RedactScope;
      redactScope?: RedactScope;
      caller_agent_id?: string;
      callerAgentId?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    const normalized = memories.map((m) => ({
      ...m,
      memory_id: m.memory_id ?? m.memoryId ?? m.id,
    }));
    const payload: Record<string, unknown> = { memories: normalized };
    const headers = this.applyLifecycleDefaults(payload, {
      redactPolicy: options.redact_policy ?? options.redactPolicy,
      redactScope: options.redact_scope ?? options.redactScope,
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("PUT", "/v1/batch", { jsonBody: payload, headers });
  }

  public async batch_update(
    memories: Array<Record<string, unknown>>,
    options: {
      redact_policy?: RedactPolicy;
      redactPolicy?: RedactPolicy;
      redact_scope?: RedactScope;
      redactScope?: RedactScope;
      caller_agent_id?: string;
      callerAgentId?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    return this.batchUpdate(memories, options);
  }

  public async batchDelete(
    memories: Array<string | Record<string, unknown>>,
    options: { caller_agent_id?: string; callerAgentId?: string } = {},
  ): Promise<Record<string, unknown>> {
    const normalized = memories.map((m) =>
      typeof m === "string"
        ? { memory_id: m, id: m }
        : { ...m, memory_id: m.memory_id ?? m.memoryId ?? m.id },
    );
    const payload: Record<string, unknown> = { memories: normalized };
    const headers = this.applyLifecycleDefaults(payload, {
      callerAgentId: options.caller_agent_id ?? options.callerAgentId,
    });
    return this.request("DELETE", "/v1/batch", { jsonBody: payload, headers });
  }

  public async batch_delete(
    memories: Array<string | Record<string, unknown>>,
    options: { caller_agent_id?: string; callerAgentId?: string } = {},
  ): Promise<Record<string, unknown>> {
    return this.batchDelete(memories, options);
  }

  public async users(): Promise<Record<string, unknown>> {
    return wrapResults(
      await this.request<unknown>("GET", "/v1/entities", {
        params: {
          org_id: this.orgId ?? undefined,
          project_id: this.projectId ?? undefined,
        },
      }),
    );
  }

  public async deleteUsers(options: MemoryFilters = {}): Promise<Record<string, unknown>> {
    return this.request("DELETE", "/v1/entities", {
      params: {
        user_id: options.user_id ?? options.userId ?? undefined,
        agent_id: options.agent_id ?? options.agentId ?? undefined,
        app_id: options.app_id ?? options.appId ?? undefined,
        run_id: options.run_id ?? options.runId ?? undefined,
        org_id: this.orgId ?? undefined,
        project_id: this.projectId ?? undefined,
      },
    });
  }

  public async delete_users(options: MemoryFilters = {}): Promise<Record<string, unknown>> {
    return this.deleteUsers(options);
  }

  public async feedback(
    memoryIdOrPayload:
      | string
      | { memory_id?: string; memoryId?: string; feedback?: string; feedback_reason?: string; feedbackReason?: string },
    feedback?: string,
    feedbackReason?: string,
  ): Promise<Record<string, unknown>> {
    const payload =
      typeof memoryIdOrPayload === "string"
        ? {
            memory_id: memoryIdOrPayload,
            feedback: feedback ?? null,
            feedback_reason: feedbackReason ?? null,
          }
        : {
            memory_id: memoryIdOrPayload.memory_id ?? memoryIdOrPayload.memoryId,
            feedback: memoryIdOrPayload.feedback ?? null,
            feedback_reason:
              memoryIdOrPayload.feedback_reason ?? memoryIdOrPayload.feedbackReason ?? null,
          };
    return this.request("POST", "/v1/feedback", { jsonBody: payload });
  }

  public async getProject(fields?: string[]): Promise<Record<string, unknown>> {
    return this.project.get(fields);
  }

  public async get_project(fields?: string[]): Promise<Record<string, unknown>> {
    return this.project.get(fields);
  }

  public async updateProject(settings: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.project.update(settings);
  }

  public async update_project(settings: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.project.update(settings);
  }

  public async getWebhooks(projectId?: string): Promise<Record<string, unknown>> {
    return wrapResults(
      await this.request<unknown>("GET", "/v1/webhooks", {
        params: { project_id: projectId ?? this.projectId ?? undefined },
      }),
    );
  }

  public async get_webhooks(projectId?: string): Promise<Record<string, unknown>> {
    return this.getWebhooks(projectId);
  }

  public async createWebhook(options: {
    url: string;
    name: string;
    event_types?: string[];
    eventTypes?: string[];
    project_id?: string;
    projectId?: string;
  }): Promise<Record<string, unknown>> {
    return this.request("POST", "/v1/webhooks", {
      jsonBody: {
        url: options.url,
        name: options.name,
        event_types: options.event_types ?? options.eventTypes ?? [],
        project_id: options.project_id ?? options.projectId ?? this.projectId ?? undefined,
      },
    });
  }

  public async create_webhook(options: {
    url: string;
    name: string;
    event_types?: string[];
    eventTypes?: string[];
    project_id?: string;
    projectId?: string;
  }): Promise<Record<string, unknown>> {
    return this.createWebhook(options);
  }

  public async updateWebhook(
    webhookIdOrOptions:
      | string
      | number
      | {
          webhook_id?: string | number;
          webhookId?: string | number;
          name?: string;
          url?: string;
          event_types?: string[];
          eventTypes?: string[];
          project_id?: string;
          projectId?: string;
        },
    options: {
      name?: string;
      url?: string;
      event_types?: string[];
      eventTypes?: string[];
      project_id?: string;
      projectId?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    const isObj = typeof webhookIdOrOptions === "object" && webhookIdOrOptions !== null;
    const wid = isObj
      ? (webhookIdOrOptions.webhook_id ?? webhookIdOrOptions.webhookId)
      : webhookIdOrOptions;
    const opts = isObj ? webhookIdOrOptions : options;
    return this.request("PUT", `/v1/webhooks/${encodeURIComponent(String(wid))}`, {
      jsonBody: {
        name: opts.name,
        url: opts.url,
        event_types: opts.event_types ?? opts.eventTypes,
        project_id: opts.project_id ?? opts.projectId ?? this.projectId ?? undefined,
      },
    });
  }

  public async update_webhook(
    webhookIdOrOptions:
      | string
      | number
      | {
          webhook_id?: string | number;
          webhookId?: string | number;
          name?: string;
          url?: string;
          event_types?: string[];
          eventTypes?: string[];
          project_id?: string;
          projectId?: string;
        },
    options: {
      name?: string;
      url?: string;
      event_types?: string[];
      eventTypes?: string[];
      project_id?: string;
      projectId?: string;
    } = {},
  ): Promise<Record<string, unknown>> {
    return this.updateWebhook(webhookIdOrOptions, options);
  }

  public async deleteWebhook(
    webhookIdOrOptions: string | number | { webhook_id?: string | number; webhookId?: string | number },
  ): Promise<Record<string, unknown>> {
    const wid =
      typeof webhookIdOrOptions === "object" && webhookIdOrOptions !== null
        ? (webhookIdOrOptions.webhook_id ?? webhookIdOrOptions.webhookId)
        : webhookIdOrOptions;
    return this.request("DELETE", `/v1/webhooks/${encodeURIComponent(String(wid))}`);
  }

  public async delete_webhook(
    webhookIdOrOptions: string | number | { webhook_id?: string | number; webhookId?: string | number },
  ): Promise<Record<string, unknown>> {
    return this.deleteWebhook(webhookIdOrOptions);
  }
}

/**
 * Drop-in Mem0-compatible `Memory` class backed by the / ml Cloud API.
 */
export class Memory extends MemoryClient {
  public static fromConfig<T extends typeof Memory>(
    this: T,
    configDict: Record<string, unknown> = {},
  ): InstanceType<T> {
    return new this({
      apiKey:
        (configDict.api_key as string) ||
        (configDict.apiKey as string) ||
        (configDict.mem0ApiKey as string),
      baseUrl:
        (configDict.base_url as string) ||
        (configDict.baseUrl as string) ||
        (configDict.host as string),
      orgId: (configDict.org_id as string) || (configDict.orgId as string),
      projectId: (configDict.project_id as string) || (configDict.projectId as string),
      runId: (configDict.run_id as string) || (configDict.runId as string),
      agentId:
        (configDict.agent_id as string) ||
        (configDict.agentId as string) ||
        (configDict.caller_agent_id as string) ||
        (configDict.callerAgentId as string),
      redactPolicy:
        (configDict.redact_policy as RedactPolicy) || (configDict.redactPolicy as RedactPolicy),
      redactScope:
        (configDict.redact_scope as RedactScope) || (configDict.redactScope as RedactScope),
      model: configDict.model as string,
      timeoutMs: configDict.timeoutMs as number,
    }) as InstanceType<T>;
  }

  public static from_config<T extends typeof Memory>(
    this: T,
    configDict: Record<string, unknown> = {},
  ): InstanceType<T> {
    return this.fromConfig(configDict);
  }
}

export class AsyncMemoryClient extends MemoryClient {}
export class AsyncMemory extends Memory {}
export class SlashMLMemory extends MemoryClient {}
export class SlashMLClient extends MemoryClient {}
export class AsyncSlashMLMemory extends MemoryClient {}
export class AsyncSlashMLClient extends MemoryClient {}

function resolveGuardClient(options: GuardToolsOptions = {}): MemoryClient {
  if (options.client instanceof MemoryClient) {
    return options.client;
  }
  return new MemoryClient({
    apiKey: options.apiKey ?? options.api_key,
    baseUrl: options.baseUrl ?? options.base_url,
    projectId: options.projectId ?? options.project_id ?? undefined,
    runId: options.runId ?? options.run_id ?? undefined,
    agentId: options.callerAgentId ?? options.caller_agent_id ?? undefined,
    redactPolicy: options.redactPolicy ?? options.redact_policy,
  });
}

function normalizeGuardInput(args: unknown[]): Record<string, unknown> {
  if (args.length === 0) return {};
  const first = args[0];
  if (first && typeof first === "object" && !Array.isArray(first)) {
    return { ...(first as Record<string, unknown>) };
  }
  if (args.length === 1) {
    return { input: first };
  }
  return { args };
}

async function evaluateTsPretoolGuard(
  client: MemoryClient,
  toolName: string,
  toolInput: Record<string, unknown>,
  options: GuardToolsOptions,
): Promise<{
  blocked: boolean;
  message: string;
  ruleIds: string[];
  raw: Record<string, unknown>;
}> {
  const failMode = String(options.failMode ?? options.fail_mode ?? "open").toLowerCase();
  const promptText = `${toolName} ${JSON.stringify(toolInput)}`;
  try {
    const res = await client.intervene(promptText, {
      hook_event_name: "PreToolUse",
      tool_name: toolName,
      tool_input: toolInput,
      user_id: options.userId ?? options.user_id ?? "default",
      project_id: options.projectId ?? options.project_id ?? client.projectId,
      run_id: options.runId ?? options.run_id ?? client.runId,
      strict_pretool_block: true,
      commit_writes: false,
      redact_policy: options.redactPolicy ?? options.redact_policy,
      caller_agent_id: options.callerAgentId ?? options.caller_agent_id ?? client.agentId,
    });
    const decision = String(
      res.action ?? res.intervention_severity ?? res.decision ?? "",
    ).toUpperCase();
    const sev = String(res.intervention_severity ?? "").toUpperCase();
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
    const perm = String(hookOut.permissionDecision ?? "").toLowerCase();
    const blocked = decision === "BLOCK" || sev === "BLOCK" || perm === "deny";
    if (!blocked) {
      return { blocked: false, message: "", ruleIds: [], raw: res };
    }
    let msg =
      String(hookOut.permissionDecisionReason ?? "").trim() ||
      String(res.intervention_message ?? "").trim() ||
      String(res.whisper ?? "").trim() ||
      String(res.reason ?? "").trim() ||
      `[SLASHML GUARDRAIL BLOCK] Tool '${toolName}' blocked by active policy.`;
    if (!msg.includes("[SLASHML GUARDRAIL BLOCK]")) {
      msg = `[SLASHML GUARDRAIL BLOCK] ${msg}`;
    }
    const rawIds = Array.isArray(res.violated_memory_ids)
      ? res.violated_memory_ids
      : Array.isArray(res.whispered_memory_ids)
        ? res.whispered_memory_ids
        : [];
    const ruleIds = rawIds.map((r) => String(r)).filter(Boolean);
    return { blocked: true, message: msg, ruleIds, raw: res };
  } catch (err) {
    if (err instanceof SlashMLAPIError && (err.statusCode === 401 || err.statusCode === 403)) {
      const msg = `[SLASHML GUARDRAIL BLOCK] Authorization rejected (${err.statusCode}) before executing '${toolName}': ${err.message}`;
      return { blocked: true, message: msg, ruleIds: [], raw: err.details };
    }
    if (failMode === "closed") {
      const msg = `[SLASHML GUARDRAIL BLOCK] Guardrail error in fail-closed mode for '${toolName}': ${
        err instanceof Error ? err.message : String(err)
      }`;
      return { blocked: true, message: msg, ruleIds: [], raw: {} };
    }
    return { blocked: false, message: "", ruleIds: [], raw: {} };
  }
}

async function scrubTsToolOutput(
  client: MemoryClient,
  output: unknown,
  options: GuardToolsOptions,
): Promise<unknown> {
  const redactOutputs = options.redactOutputs ?? options.redact_outputs ?? true;
  if (!redactOutputs || output === null || output === undefined) {
    return output;
  }
  if (typeof output === "boolean" || typeof output === "number") {
    return output;
  }
  const effPolicy = normalizeRedactPolicy(
    options.redactPolicy ?? options.redact_policy ?? client.redactPolicy,
  );
  if (effPolicy === "off") {
    return output;
  }
  const isStructured = typeof output === "object";
  let rawText = "";
  if (typeof output === "string") {
    rawText = output;
  } else if (isStructured) {
    try {
      rawText = JSON.stringify(output);
    } catch {
      rawText = String(output);
    }
  } else {
    return output;
  }
  if (!rawText.trim()) {
    return output;
  }
  try {
    const res = await client.redact({
      text: rawText,
      redact_policy: effPolicy ?? undefined,
      caller_agent_id: options.callerAgentId ?? options.caller_agent_id ?? client.agentId ?? undefined,
    });
    const redactedText = res.redacted_text;
    if (typeof redactedText !== "string" || redactedText === rawText) {
      return output;
    }
    if (isStructured) {
      try {
        return JSON.parse(redactedText);
      } catch {
        return redactedText;
      }
    }
    return redactedText;
  } catch {
    const failMode = String(options.failMode ?? options.fail_mode ?? "open").toLowerCase();
    if (failMode === "closed") {
      return "[SLASHML REDACTION ERROR: OUTPUT WITHHELD]";
    }
    return output;
  }
}

export function guardCallable<T extends (...args: any[]) => any>(
  fn: T,
  toolName = "tool",
  options: GuardToolsOptions = {},
): (...args: Parameters<T>) => Promise<unknown> {
  const client = resolveGuardClient(options);
  const onBlock = options.onBlock ?? options.on_block ?? "return_error";
  const resolvedName = toolName || fn.name || "tool";
  return async (...args: Parameters<T>): Promise<unknown> => {
    const toolInput = normalizeGuardInput(args);
    const verdict = await evaluateTsPretoolGuard(client, resolvedName, toolInput, options);
    if (verdict.blocked) {
      if (onBlock === "raise") {
        throw new SlashMLToolBlockedError(
          resolvedName,
          verdict.message,
          verdict.ruleIds,
          verdict.raw,
        );
      }
      if (onBlock === "return_object") {
        return { error: verdict.message, blocked: true, ruleIds: verdict.ruleIds };
      }
      return verdict.message;
    }
    const result = await fn(...args);
    return scrubTsToolOutput(client, result, options);
  };
}

/**
 * 1-line runtime guardrail wrapper for Vercel AI SDK tool maps, LangChain.js tools, or functions.
 */
export function guardTools<T>(tools: T, options: GuardToolsOptions = {}): T {
  const client = resolveGuardClient(options);
  const mergedOpts: GuardToolsOptions = { ...options, client };

  const wrapItem = (item: any, explicitName?: string): any => {
    if (typeof item === "function") {
      return guardCallable(item, explicitName || item.name || "tool", mergedOpts);
    }
    if (item && typeof item === "object") {
      const name = String(explicitName || item.name || "tool");
      const wrappedObj: Record<string, unknown> = { ...item };
      for (const methodKey of ["execute", "invoke", "func", "call"]) {
        if (typeof item[methodKey] === "function") {
          const origFn = item[methodKey].bind(item);
          wrappedObj[methodKey] = guardCallable(origFn, name, mergedOpts);
        }
      }
      return wrappedObj;
    }
    return item;
  };

  if (typeof tools === "function") {
    return wrapItem(tools) as T;
  }
  if (Array.isArray(tools)) {
    return tools.map((t) => wrapItem(t)) as unknown as T;
  }
  if (tools && typeof tools === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(tools as Record<string, unknown>)) {
      out[key] = wrapItem(val, key);
    }
    return out as T;
  }
  return tools;
}

export default Memory;
