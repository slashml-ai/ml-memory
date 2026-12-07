"use strict";
/**
 * @slashml/memory -- Official HTTP TypeScript / Node.js SDK for / ml (https://api.slashml.ai)
 *
 * 100% drop-in replacement for `mem0ai` (`MemoryClient`, `AsyncMemoryClient`, `Memory`, `AsyncMemory`).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.AsyncSlashMLClient = exports.AsyncSlashMLMemory = exports.SlashMLClient = exports.SlashMLMemory = exports.AsyncMemory = exports.AsyncMemoryClient = exports.Memory = exports.MemoryClient = exports.AgentsManager = exports.ProjectManager = exports.SlashMLToolBlockedError = exports.SlashMLAPIError = exports.DEFAULT_TIMEOUT_MS = exports.DEFAULT_MODEL = exports.DEFAULT_BASE_URL = void 0;
exports.guardCallable = guardCallable;
exports.guardTools = guardTools;
exports.DEFAULT_BASE_URL = "https://api.slashml.ai";
exports.DEFAULT_MODEL = "slashml-1.5-fast";
exports.DEFAULT_TIMEOUT_MS = 30_000;
function normalizeRedactPolicy(value) {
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
class SlashMLAPIError extends Error {
    statusCode;
    status;
    details;
    constructor(statusCode, message, details = {}) {
        super(`SlashMLAPIError (${statusCode}): ${message}`);
        this.name = "SlashMLAPIError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.details = details;
    }
}
exports.SlashMLAPIError = SlashMLAPIError;
class SlashMLToolBlockedError extends Error {
    toolName;
    ruleIds;
    rawResponse;
    constructor(toolName, message, ruleIds = [], rawResponse = {}) {
        super(message);
        this.name = "SlashMLToolBlockedError";
        this.toolName = toolName;
        this.ruleIds = ruleIds;
        this.rawResponse = rawResponse;
    }
}
exports.SlashMLToolBlockedError = SlashMLToolBlockedError;
function getEnv(name) {
    const g = globalThis;
    if (typeof g.process !== "undefined" && g.process.env) {
        return g.process.env[name];
    }
    return undefined;
}
function wrapResults(res) {
    if (Array.isArray(res)) {
        return { results: res };
    }
    return res ?? {};
}
class ProjectManager {
    client;
    constructor(client) {
        this.client = client;
    }
    async get(fieldsOrOptions) {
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
    async create(nameOrOptions, description, extra = {}) {
        const body = typeof nameOrOptions === "string"
            ? { name: nameOrOptions, description, ...extra }
            : { ...nameOrOptions };
        return this.client.request("POST", "/v1/project", {
            jsonBody: {
                org_id: this.client.orgId ?? undefined,
                ...body,
            },
        });
    }
    async update(settings = {}) {
        const payload = {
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
    async delete() {
        return this.client.request("DELETE", "/v1/project", {
            params: {
                org_id: this.client.orgId ?? undefined,
                project_id: this.client.projectId ?? undefined,
            },
        });
    }
    async getMembers() {
        return this.client.request("GET", "/v1/project/members", {
            params: {
                org_id: this.client.orgId ?? undefined,
                project_id: this.client.projectId ?? undefined,
            },
        });
    }
    async get_members() {
        return this.getMembers();
    }
    async addMember(emailOrOptions, role = "READER") {
        const email = typeof emailOrOptions === "string" ? emailOrOptions : emailOrOptions.email;
        const resolvedRole = typeof emailOrOptions === "string" ? role : (emailOrOptions.role ?? role);
        return this.client.request("POST", "/v1/project/members", {
            jsonBody: {
                email,
                role: resolvedRole,
                org_id: this.client.orgId ?? undefined,
                project_id: this.client.projectId ?? undefined,
            },
        });
    }
    async add_member(emailOrOptions, role = "READER") {
        return this.addMember(emailOrOptions, role);
    }
    async removeMember(emailOrOptions) {
        const email = typeof emailOrOptions === "string" ? emailOrOptions : emailOrOptions.email;
        return this.client.request("DELETE", "/v1/project/members", {
            params: {
                email,
                org_id: this.client.orgId ?? undefined,
                project_id: this.client.projectId ?? undefined,
            },
        });
    }
    async remove_member(emailOrOptions) {
        return this.removeMember(emailOrOptions);
    }
}
exports.ProjectManager = ProjectManager;
class AgentsManager {
    client;
    constructor(client) {
        this.client = client;
    }
    async list() {
        const res = await this.client.request("GET", "/v1/agents/");
        return Array.isArray(res) ? { agents: res } : (res ?? {});
    }
    async configure(agentIdOrOptions, options = {}) {
        const isObj = typeof agentIdOrOptions === "object" && agentIdOrOptions !== null;
        const opts = isObj ? agentIdOrOptions : options;
        const resolvedAgentId = isObj
            ? (opts.agent_id ?? opts.agentId ?? "")
            : agentIdOrOptions;
        const payload = {
            agent_id: String(resolvedAgentId).trim(),
        };
        if (opts.name !== undefined)
            payload.name = opts.name;
        const accessMode = opts.access_mode ?? opts.accessMode;
        if (accessMode !== undefined)
            payload.access_mode = accessMode;
        const allowWrite = opts.allow_write ?? opts.allowWrite;
        if (allowWrite !== undefined)
            payload.allow_write = Boolean(allowWrite);
        const redactPolicy = opts.redact_policy ?? opts.redactPolicy;
        if (redactPolicy !== undefined) {
            payload.redact_policy = normalizeRedactPolicy(redactPolicy);
        }
        const redactScope = opts.redact_scope ?? opts.redactScope;
        if (redactScope !== undefined)
            payload.redact_scope = redactScope;
        if (opts.inherit_policy ?? opts.inheritPolicy)
            payload.inherit_policy = true;
        if (opts.inherit_access ?? opts.inheritAccess)
            payload.inherit_access = true;
        if (opts.metadata !== undefined)
            payload.metadata = opts.metadata;
        return this.client.request("POST", "/v1/agents/", { jsonBody: payload });
    }
    async upsert(agentIdOrOptions, options = {}) {
        return this.configure(agentIdOrOptions, options);
    }
    async delete(agentId) {
        return this.client.request("DELETE", `/v1/agents/${encodeURIComponent(String(agentId).trim())}/`);
    }
    async mintToken(agentId, options = {}) {
        const effRunId = options.run_id ?? options.runId ?? this.client.runId;
        const effProjectId = options.project_id ?? options.projectId ?? this.client.projectId;
        const payload = {
            tier: options.tier ?? "worker",
            ttl_seconds: options.ttl_seconds ?? options.ttlSeconds ?? 7200,
            can_delegate: Boolean(options.can_delegate ?? options.canDelegate ?? false),
        };
        if (effRunId)
            payload.run_id = effRunId;
        if (effProjectId)
            payload.project_id = effProjectId;
        const accessMode = options.access_mode ?? options.accessMode;
        if (accessMode !== undefined)
            payload.access_mode = accessMode;
        const redactPolicy = options.redact_policy ?? options.redactPolicy;
        if (redactPolicy !== undefined) {
            payload.redact_policy = normalizeRedactPolicy(redactPolicy);
        }
        const redactScope = options.redact_scope ?? options.redactScope;
        if (redactScope !== undefined)
            payload.redact_scope = redactScope;
        return this.client.request("POST", `/v1/agents/${encodeURIComponent(String(agentId).trim())}/tokens`, { jsonBody: payload });
    }
    async mint_token(agentId, options = {}) {
        return this.mintToken(agentId, options);
    }
    async revoke(agentId) {
        return this.client.request("POST", `/v1/agents/${encodeURIComponent(String(agentId).trim())}/revoke`, { jsonBody: {} });
    }
    async revokeAll() {
        return this.client.request("POST", "/v1/agents/revoke-all", { jsonBody: {} });
    }
    async revoke_all() {
        return this.revokeAll();
    }
}
exports.AgentsManager = AgentsManager;
class MemoryClient {
    apiKey;
    baseUrl;
    orgId;
    projectId;
    runId;
    agentId;
    callerAgentId;
    redactPolicy;
    redactScope;
    model;
    timeoutMs;
    project;
    agents;
    lastVaultRevision;
    fetchImpl;
    constructor(options = {}) {
        const resolvedKey = options.apiKey ||
            options.api_key ||
            options.mem0ApiKey ||
            getEnv("SLASHML_API_KEY") ||
            getEnv("MEM0_API_KEY") ||
            "";
        const resolvedUrl = options.baseUrl ||
            options.base_url ||
            options.host ||
            getEnv("SLASHML_BASE_URL") ||
            getEnv("SLASHML_API_URL") ||
            exports.DEFAULT_BASE_URL;
        const resolvedModel = options.model ||
            getEnv("SLASHML_MODEL") ||
            exports.DEFAULT_MODEL;
        const rawAgentId = options.agentId ??
            options.agent_id ??
            options.callerAgentId ??
            options.caller_agent_id ??
            getEnv("SLASHML_AGENT_ID") ??
            null;
        const rawRunId = options.runId ??
            options.run_id ??
            getEnv("SLASHML_RUN_ID") ??
            null;
        const rawRedactPolicy = options.redactPolicy ??
            options.redact_policy ??
            getEnv("SLASHML_REDACT_POLICY") ??
            null;
        const rawRedactScope = options.redactScope ??
            options.redact_scope ??
            getEnv("SLASHML_REDACT_SCOPE") ??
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
                ? String(rawRedactScope).trim()
                : null;
        this.model = resolvedModel;
        this.timeoutMs = options.timeoutMs ?? exports.DEFAULT_TIMEOUT_MS;
        this.lastVaultRevision = 0;
        this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
        this.project = new ProjectManager(this);
        this.agents = new AgentsManager(this);
    }
    applyLifecycleDefaults(payload, opts = {}) {
        const effPolicy = opts.redactPolicy !== undefined
            ? normalizeRedactPolicy(opts.redactPolicy)
            : this.redactPolicy;
        const effScope = opts.redactScope ?? this.redactScope;
        const effCaller = opts.callerAgentId !== undefined && opts.callerAgentId !== null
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
    async request(method, path, options = {}) {
        if (!this.apiKey) {
            throw new SlashMLAPIError(401, "API key is required. Pass `apiKey: 'sml_...'` or set SLASHML_API_KEY.");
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
        const headers = {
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
                if (hv)
                    headers[hk] = hv;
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
            const revHdr = response.headers && typeof response.headers.get === "function"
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
            let parsed = {};
            if (rawText) {
                try {
                    parsed = JSON.parse(rawText);
                }
                catch {
                    parsed = { raw: rawText };
                }
            }
            if (!response.ok) {
                const message = parsed.error ||
                    parsed.detail ||
                    parsed.message ||
                    response.statusText ||
                    "HTTP Error";
                throw new SlashMLAPIError(response.status, message, parsed);
            }
            return parsed;
        }
        catch (err) {
            if (err instanceof SlashMLAPIError) {
                throw err;
            }
            const message = err instanceof Error ? err.message : String(err);
            throw new SlashMLAPIError(0, `Failed to reach / ml API at ${url}: ${message}`);
        }
        finally {
            clearTimeout(timer);
        }
    }
    // ---------------------------------------------------------------------------
    // Native / ml Memory Endpoints (/v1/memory/*)
    // ---------------------------------------------------------------------------
    async ingest(documents, options = {}) {
        const docs = typeof documents === "string" ? [documents] : Array.from(documents);
        const payload = {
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
    async query(prompt, options = {}) {
        const payload = {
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
    async decide(options) {
        const payload = {
            state: options.state,
            questions: options.questions,
        };
        const rawScope = options.memory_scope ?? options.memoryScope;
        const flatProject = options.project_id ?? options.projectId;
        const flatUser = options.user_id ?? options.userId;
        const flatTopK = options.top_k ?? options.topK;
        const flatIncludeRules = options.include_rules ?? options.includeRules;
        if (rawScope !== undefined) {
            const s = rawScope;
            const scope = {};
            if (s.project_id ?? s.projectId)
                scope.project_id = s.project_id ?? s.projectId;
            if (s.user_id ?? s.userId)
                scope.user_id = s.user_id ?? s.userId;
            if (s.top_k !== undefined || s.topK !== undefined)
                scope.top_k = s.top_k ?? s.topK;
            if (s.include_rules !== undefined || s.includeRules !== undefined) {
                scope.include_rules = s.include_rules ?? s.includeRules;
            }
            payload.memory_scope = scope;
        }
        else if (flatProject !== undefined ||
            flatUser !== undefined ||
            flatTopK !== undefined ||
            flatIncludeRules !== undefined) {
            const scope = { top_k: flatTopK ?? 5 };
            if (flatProject !== undefined)
                scope.project_id = flatProject;
            if (flatUser !== undefined)
                scope.user_id = flatUser;
            if (flatIncludeRules !== undefined)
                scope.include_rules = flatIncludeRules;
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
    async systemone(options) {
        const payload = {
            state: options.state,
            questions: options.questions,
        };
        const scope = options.memory_scope ?? options.memoryScope;
        if (scope !== undefined)
            payload.memory_scope = scope;
        if (options.memories !== undefined)
            payload.memories = options.memories;
        const escThreshold = options.escalate_entropy_threshold ?? options.escalateEntropyThreshold;
        if (escThreshold !== undefined)
            payload.escalate_entropy_threshold = escThreshold;
        return this.request("POST", "/v1/systemone", { jsonBody: payload });
    }
    async forget(target, options = {}) {
        if (options.purge) {
            return this.purge(target, {
                reason: options.reason,
                caller_agent_id: options.caller_agent_id ?? options.callerAgentId,
            });
        }
        const payload = {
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
    async redact(textOrOptions, options = {}) {
        const opts = typeof textOrOptions === "string"
            ? { ...options, text: options.text ?? textOrOptions }
            : { ...textOrOptions, ...options };
        const payload = {};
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
    async purge(memoryIds, options = {}) {
        const ids = typeof memoryIds === "string" ? [memoryIds] : Array.from(memoryIds);
        const payload = {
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
    async undo(undoToken, options = {}) {
        const payload = {
            undo_token: undoToken,
        };
        const headers = this.applyLifecycleDefaults(payload, {
            callerAgentId: options.caller_agent_id ?? options.callerAgentId,
        });
        return this.request("POST", "/v1/memory/undo", { jsonBody: payload, headers });
    }
    async getRedactionPolicy() {
        return this.request("GET", "/v1/memory/redact/policy");
    }
    async get_redaction_policy() {
        return this.getRedactionPolicy();
    }
    async updateRedactionPolicy(options = {}) {
        const payload = {};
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
    async update_redaction_policy(options = {}) {
        return this.updateRedactionPolicy(options);
    }
    async previewRedaction(textOrOptions, options = {}) {
        const opts = typeof textOrOptions === "string"
            ? { ...options, text: options.text ?? textOrOptions }
            : { ...textOrOptions, ...options };
        const payload = {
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
    async preview_redaction(textOrOptions, options = {}) {
        return this.previewRedaction(textOrOptions, options);
    }
    async listAgents() {
        return this.agents.list();
    }
    async listAgentPolicies() {
        return this.agents.list();
    }
    async list_agents() {
        return this.agents.list();
    }
    async list_agent_policies() {
        return this.agents.list();
    }
    async configureAgent(agentIdOrOptions, options = {}) {
        return this.agents.configure(agentIdOrOptions, options);
    }
    async upsertAgentPolicy(agentIdOrOptions, options = {}) {
        return this.agents.configure(agentIdOrOptions, options);
    }
    async configure_agent(agentIdOrOptions, options = {}) {
        return this.agents.configure(agentIdOrOptions, options);
    }
    async upsert_agent_policy(agentIdOrOptions, options = {}) {
        return this.agents.configure(agentIdOrOptions, options);
    }
    async deleteAgent(agentId) {
        return this.agents.delete(agentId);
    }
    async deleteAgentPolicy(agentId) {
        return this.agents.delete(agentId);
    }
    async delete_agent(agentId) {
        return this.agents.delete(agentId);
    }
    async delete_agent_policy(agentId) {
        return this.agents.delete(agentId);
    }
    async mintWorkerToken(agentId, options = {}) {
        return this.agents.mintToken(agentId, options);
    }
    async mint_worker_token(agentId, options = {}) {
        return this.agents.mintToken(agentId, options);
    }
    async revokeAgentTokens(agentId) {
        return this.agents.revoke(agentId);
    }
    async revoke_agent_tokens(agentId) {
        return this.agents.revoke(agentId);
    }
    async revokeAllTokens() {
        return this.agents.revokeAll();
    }
    async revoke_all_tokens() {
        return this.agents.revokeAll();
    }
    async promoteRun(runIdOrOptions, options = {}) {
        const isStr = typeof runIdOrOptions === "string";
        const opts = isStr
            ? { ...options, run_id: runIdOrOptions }
            : { ...(runIdOrOptions ?? {}), ...options };
        const effRunId = opts.run_id ?? opts.runId ?? this.runId;
        if (!effRunId) {
            throw new SlashMLAPIError(400, "runId is required for promoteRun (pass runId or set SLASHML_RUN_ID).");
        }
        const payload = {
            run_id: effRunId,
            discard_unpromoted: Boolean(opts.discard_unpromoted ?? opts.discardUnpromoted ?? false),
        };
        const targetProject = opts.target_project_id ?? opts.targetProjectId ?? this.projectId;
        if (targetProject)
            payload.target_project_id = targetProject;
        const targetUser = opts.target_user_id ?? opts.targetUserId;
        if (targetUser)
            payload.target_user_id = targetUser;
        const memoryIds = opts.memory_ids ?? opts.memoryIds;
        if (memoryIds !== undefined && memoryIds !== null)
            payload.memory_ids = memoryIds;
        const headers = this.applyLifecycleDefaults(payload, {
            callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
        });
        return this.request("POST", "/v1/memory/promote", { jsonBody: payload, headers });
    }
    async promote_run(runIdOrOptions, options = {}) {
        return this.promoteRun(runIdOrOptions, options);
    }
    async intervene(textOrPayload, options = {}) {
        const opts = typeof textOrPayload === "string"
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
        const lastAssistantMsg = opts.last_assistant_message ?? opts.lastAssistantMessage ?? undefined;
        const stopHookActive = opts.stop_hook_active ?? opts.stopHookActive ?? undefined;
        const whisperedIds = opts.whispered_memory_ids ?? opts.whisperedMemoryIds ?? undefined;
        const payload = {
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
            client_dropped_tokens_delta: opts.client_dropped_tokens_delta ?? opts.clientDroppedTokensDelta ?? 0,
            client_dropped_events_delta: opts.client_dropped_events_delta ?? opts.clientDroppedEventsDelta ?? 0,
        };
        const headers = this.applyLifecycleDefaults(payload, {
            redactPolicy: opts.redact_policy ?? opts.redactPolicy,
            redactScope: opts.redact_scope ?? opts.redactScope,
            callerAgentId: opts.caller_agent_id ?? opts.callerAgentId,
        });
        return this.request("POST", "/v1/memory/intervene", { jsonBody: payload, headers });
    }
    async getContextLoop(options = {}) {
        const params = { limit: options.limit ?? 50 };
        if (options.event_type)
            params.event_type = options.event_type;
        if (options.scope)
            params.scope = options.scope;
        return this.request("GET", "/v1/memory/context-loop", { params });
    }
    async setContextLoopPolicy(options) {
        return this.request("PUT", "/v1/memory/context-loop/policy", { jsonBody: options });
    }
    async undoContextEvent(eventId) {
        return this.request("POST", `/v1/memory/context-events/${encodeURIComponent(eventId)}/undo`, {
            jsonBody: {},
        });
    }
    async restoreContextEvent(eventId) {
        return this.request("POST", `/v1/memory/context-events/${encodeURIComponent(eventId)}/restore`, {
            jsonBody: {},
        });
    }
    async status(options = {}) {
        const uid = options.user_id ?? options.userId ?? "default";
        const rawDelta = options.client_raw_tokens_delta ?? options.clientRawTokensDelta ?? 0;
        const droppedTokDelta = options.client_dropped_tokens_delta ?? options.clientDroppedTokensDelta ?? 0;
        const droppedEvDelta = options.client_dropped_events_delta ?? options.clientDroppedEventsDelta ?? 0;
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
    async add(messages, options = {}) {
        const memId = options.memory_id ?? options.memoryId;
        const normalizedMessages = typeof messages === "string"
            ? [{ role: "user", content: messages, ...(memId ? { id: memId } : {}) }]
            : Array.isArray(messages)
                ? messages
                : [messages];
        const payload = {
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
        return wrapResults(await this.request("POST", "/v1/memories", { jsonBody: payload, headers }));
    }
    async search(queryOrOptions, options = {}) {
        const isObj = typeof queryOrOptions === "object" && queryOrOptions !== null;
        const query = isObj ? queryOrOptions.query : queryOrOptions;
        const opts = isObj ? queryOrOptions : options;
        const effectiveLimit = opts.top_k ?? opts.topK ?? opts.limit ?? 5;
        const inheritScopes = opts.inherit_scopes ?? opts.inheritScopes;
        const effProj = opts.project_id ?? opts.projectId ?? this.projectId;
        const payload = {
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
        return wrapResults(await this.request("POST", "/v1/memories/search", { jsonBody: payload, headers }));
    }
    async recall(queryOrOptions, options = {}) {
        return this.search(queryOrOptions, options);
    }
    async getAll(options = {}) {
        const effPolicy = normalizeRedactPolicy(options.redact_policy ?? options.redactPolicy ?? this.redactPolicy);
        const effScope = options.redact_scope ?? options.redactScope ?? this.redactScope;
        const inheritScopes = options.inherit_scopes ?? options.inheritScopes;
        const headers = this.applyLifecycleDefaults(undefined, {
            callerAgentId: options.caller_agent_id ?? options.callerAgentId,
        });
        return wrapResults(await this.request("GET", "/v1/memories", {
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
        }));
    }
    async get_all(options = {}) {
        return this.getAll(options);
    }
    async get(memoryId, options = {}) {
        const effPolicy = normalizeRedactPolicy(options.redact_policy ?? options.redactPolicy ?? this.redactPolicy);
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
        }
        catch (err) {
            if (err instanceof SlashMLAPIError && err.statusCode === 404) {
                return null;
            }
            throw err;
        }
    }
    async update(memoryId, data, options = {}) {
        const isStr = typeof data === "string";
        const body = isStr
            ? { text: data }
            : { text: data.text ?? "", metadata: data.metadata };
        const headers = this.applyLifecycleDefaults(body, {
            redactPolicy: options.redact_policy ??
                options.redactPolicy ??
                (!isStr ? (data.redact_policy ?? data.redactPolicy) : undefined),
            redactScope: options.redact_scope ??
                options.redactScope ??
                (!isStr ? (data.redact_scope ?? data.redactScope) : undefined),
            callerAgentId: options.caller_agent_id ??
                options.callerAgentId ??
                (!isStr ? (data.caller_agent_id ?? data.callerAgentId) : undefined),
        });
        return this.request("PUT", `/v1/memories/${encodeURIComponent(memoryId)}`, {
            jsonBody: body,
            headers,
        });
    }
    async delete(memoryId, options = {}) {
        const headers = this.applyLifecycleDefaults(undefined, {
            callerAgentId: options.caller_agent_id ?? options.callerAgentId,
        });
        return this.request("DELETE", `/v1/memories/${encodeURIComponent(memoryId)}`, { headers });
    }
    async deleteAll(options = {}) {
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
    async delete_all(options = {}) {
        return this.deleteAll(options);
    }
    async reset() {
        return this.request("POST", "/v1/memories/reset", { jsonBody: {} });
    }
    async history(memoryId) {
        const resp = await this.request("GET", `/v1/memories/${encodeURIComponent(memoryId)}/history`);
        if (Array.isArray(resp)) {
            return resp;
        }
        if (Array.isArray(resp.history)) {
            return resp.history;
        }
        if (Array.isArray(resp.results)) {
            return resp.results;
        }
        return [];
    }
    async batchUpdate(memories, options = {}) {
        const normalized = memories.map((m) => ({
            ...m,
            memory_id: m.memory_id ?? m.memoryId ?? m.id,
        }));
        const payload = { memories: normalized };
        const headers = this.applyLifecycleDefaults(payload, {
            redactPolicy: options.redact_policy ?? options.redactPolicy,
            redactScope: options.redact_scope ?? options.redactScope,
            callerAgentId: options.caller_agent_id ?? options.callerAgentId,
        });
        return this.request("PUT", "/v1/batch", { jsonBody: payload, headers });
    }
    async batch_update(memories, options = {}) {
        return this.batchUpdate(memories, options);
    }
    async batchDelete(memories, options = {}) {
        const normalized = memories.map((m) => typeof m === "string"
            ? { memory_id: m, id: m }
            : { ...m, memory_id: m.memory_id ?? m.memoryId ?? m.id });
        const payload = { memories: normalized };
        const headers = this.applyLifecycleDefaults(payload, {
            callerAgentId: options.caller_agent_id ?? options.callerAgentId,
        });
        return this.request("DELETE", "/v1/batch", { jsonBody: payload, headers });
    }
    async batch_delete(memories, options = {}) {
        return this.batchDelete(memories, options);
    }
    async users() {
        return wrapResults(await this.request("GET", "/v1/entities", {
            params: {
                org_id: this.orgId ?? undefined,
                project_id: this.projectId ?? undefined,
            },
        }));
    }
    async deleteUsers(options = {}) {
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
    async delete_users(options = {}) {
        return this.deleteUsers(options);
    }
    async feedback(memoryIdOrPayload, feedback, feedbackReason) {
        const payload = typeof memoryIdOrPayload === "string"
            ? {
                memory_id: memoryIdOrPayload,
                feedback: feedback ?? null,
                feedback_reason: feedbackReason ?? null,
            }
            : {
                memory_id: memoryIdOrPayload.memory_id ?? memoryIdOrPayload.memoryId,
                feedback: memoryIdOrPayload.feedback ?? null,
                feedback_reason: memoryIdOrPayload.feedback_reason ?? memoryIdOrPayload.feedbackReason ?? null,
            };
        return this.request("POST", "/v1/feedback", { jsonBody: payload });
    }
    async getProject(fields) {
        return this.project.get(fields);
    }
    async get_project(fields) {
        return this.project.get(fields);
    }
    async updateProject(settings = {}) {
        return this.project.update(settings);
    }
    async update_project(settings = {}) {
        return this.project.update(settings);
    }
    async getWebhooks(projectId) {
        return wrapResults(await this.request("GET", "/v1/webhooks", {
            params: { project_id: projectId ?? this.projectId ?? undefined },
        }));
    }
    async get_webhooks(projectId) {
        return this.getWebhooks(projectId);
    }
    async createWebhook(options) {
        return this.request("POST", "/v1/webhooks", {
            jsonBody: {
                url: options.url,
                name: options.name,
                event_types: options.event_types ?? options.eventTypes ?? [],
                project_id: options.project_id ?? options.projectId ?? this.projectId ?? undefined,
            },
        });
    }
    async create_webhook(options) {
        return this.createWebhook(options);
    }
    async updateWebhook(webhookIdOrOptions, options = {}) {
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
    async update_webhook(webhookIdOrOptions, options = {}) {
        return this.updateWebhook(webhookIdOrOptions, options);
    }
    async deleteWebhook(webhookIdOrOptions) {
        const wid = typeof webhookIdOrOptions === "object" && webhookIdOrOptions !== null
            ? (webhookIdOrOptions.webhook_id ?? webhookIdOrOptions.webhookId)
            : webhookIdOrOptions;
        return this.request("DELETE", `/v1/webhooks/${encodeURIComponent(String(wid))}`);
    }
    async delete_webhook(webhookIdOrOptions) {
        return this.deleteWebhook(webhookIdOrOptions);
    }
}
exports.MemoryClient = MemoryClient;
/**
 * Drop-in Mem0-compatible `Memory` class backed by the / ml Cloud API.
 */
class Memory extends MemoryClient {
    static fromConfig(configDict = {}) {
        return new this({
            apiKey: configDict.api_key ||
                configDict.apiKey ||
                configDict.mem0ApiKey,
            baseUrl: configDict.base_url ||
                configDict.baseUrl ||
                configDict.host,
            orgId: configDict.org_id || configDict.orgId,
            projectId: configDict.project_id || configDict.projectId,
            runId: configDict.run_id || configDict.runId,
            agentId: configDict.agent_id ||
                configDict.agentId ||
                configDict.caller_agent_id ||
                configDict.callerAgentId,
            redactPolicy: configDict.redact_policy || configDict.redactPolicy,
            redactScope: configDict.redact_scope || configDict.redactScope,
            model: configDict.model,
            timeoutMs: configDict.timeoutMs,
        });
    }
    static from_config(configDict = {}) {
        return this.fromConfig(configDict);
    }
}
exports.Memory = Memory;
class AsyncMemoryClient extends MemoryClient {
}
exports.AsyncMemoryClient = AsyncMemoryClient;
class AsyncMemory extends Memory {
}
exports.AsyncMemory = AsyncMemory;
class SlashMLMemory extends MemoryClient {
}
exports.SlashMLMemory = SlashMLMemory;
class SlashMLClient extends MemoryClient {
}
exports.SlashMLClient = SlashMLClient;
class AsyncSlashMLMemory extends MemoryClient {
}
exports.AsyncSlashMLMemory = AsyncSlashMLMemory;
class AsyncSlashMLClient extends MemoryClient {
}
exports.AsyncSlashMLClient = AsyncSlashMLClient;
function resolveGuardClient(options = {}) {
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
function normalizeGuardInput(args) {
    if (args.length === 0)
        return {};
    const first = args[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
        return { ...first };
    }
    if (args.length === 1) {
        return { input: first };
    }
    return { args };
}
async function evaluateTsPretoolGuard(client, toolName, toolInput, options) {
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
        const decision = String(res.action ?? res.intervention_severity ?? res.decision ?? "").toUpperCase();
        const sev = String(res.intervention_severity ?? "").toUpperCase();
        const hookEnv = res.hook_output && typeof res.hook_output === "object"
            ? res.hook_output
            : res;
        const hookOut = hookEnv.hookSpecificOutput && typeof hookEnv.hookSpecificOutput === "object"
            ? hookEnv.hookSpecificOutput
            : res.hookSpecificOutput && typeof res.hookSpecificOutput === "object"
                ? res.hookSpecificOutput
                : {};
        const perm = String(hookOut.permissionDecision ?? "").toLowerCase();
        const blocked = decision === "BLOCK" || sev === "BLOCK" || perm === "deny";
        if (!blocked) {
            return { blocked: false, message: "", ruleIds: [], raw: res };
        }
        let msg = String(hookOut.permissionDecisionReason ?? "").trim() ||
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
    }
    catch (err) {
        if (err instanceof SlashMLAPIError && (err.statusCode === 401 || err.statusCode === 403)) {
            const msg = `[SLASHML GUARDRAIL BLOCK] Authorization rejected (${err.statusCode}) before executing '${toolName}': ${err.message}`;
            return { blocked: true, message: msg, ruleIds: [], raw: err.details };
        }
        if (failMode === "closed") {
            const msg = `[SLASHML GUARDRAIL BLOCK] Guardrail error in fail-closed mode for '${toolName}': ${err instanceof Error ? err.message : String(err)}`;
            return { blocked: true, message: msg, ruleIds: [], raw: {} };
        }
        return { blocked: false, message: "", ruleIds: [], raw: {} };
    }
}
async function scrubTsToolOutput(client, output, options) {
    const redactOutputs = options.redactOutputs ?? options.redact_outputs ?? true;
    if (!redactOutputs || output === null || output === undefined) {
        return output;
    }
    if (typeof output === "boolean" || typeof output === "number") {
        return output;
    }
    const effPolicy = normalizeRedactPolicy(options.redactPolicy ?? options.redact_policy ?? client.redactPolicy);
    if (effPolicy === "off") {
        return output;
    }
    const isStructured = typeof output === "object";
    let rawText = "";
    if (typeof output === "string") {
        rawText = output;
    }
    else if (isStructured) {
        try {
            rawText = JSON.stringify(output);
        }
        catch {
            rawText = String(output);
        }
    }
    else {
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
            }
            catch {
                return redactedText;
            }
        }
        return redactedText;
    }
    catch {
        const failMode = String(options.failMode ?? options.fail_mode ?? "open").toLowerCase();
        if (failMode === "closed") {
            return "[SLASHML REDACTION ERROR: OUTPUT WITHHELD]";
        }
        return output;
    }
}
function guardCallable(fn, toolName = "tool", options = {}) {
    const client = resolveGuardClient(options);
    const onBlock = options.onBlock ?? options.on_block ?? "return_error";
    const resolvedName = toolName || fn.name || "tool";
    return async (...args) => {
        const toolInput = normalizeGuardInput(args);
        const verdict = await evaluateTsPretoolGuard(client, resolvedName, toolInput, options);
        if (verdict.blocked) {
            if (onBlock === "raise") {
                throw new SlashMLToolBlockedError(resolvedName, verdict.message, verdict.ruleIds, verdict.raw);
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
function guardTools(tools, options = {}) {
    const client = resolveGuardClient(options);
    const mergedOpts = { ...options, client };
    const wrapItem = (item, explicitName) => {
        if (typeof item === "function") {
            return guardCallable(item, explicitName || item.name || "tool", mergedOpts);
        }
        if (item && typeof item === "object") {
            const name = String(explicitName || item.name || "tool");
            const wrappedObj = { ...item };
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
        return wrapItem(tools);
    }
    if (Array.isArray(tools)) {
        return tools.map((t) => wrapItem(t));
    }
    if (tools && typeof tools === "object") {
        const out = {};
        for (const [key, val] of Object.entries(tools)) {
            out[key] = wrapItem(val, key);
        }
        return out;
    }
    return tools;
}
exports.default = Memory;
