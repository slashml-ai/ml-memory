# `@slashml/memory` -- TypeScript / Node.js SDK

Official TypeScript & Node.js client and MCP launcher for the **/ ml** Memory Cloud API (`https://api.slashml.ai`).

## Installation

```bash
npm install @slashml/memory
```

Configure your API key in the environment:

```bash
export SLASHML_API_KEY="sml_live_..."
```

## Quickstart (Mem0 Drop-in Replacement)

```typescript
import { Memory } from "@slashml/memory";

const m = new Memory({ apiKey: process.env.SLASHML_API_KEY });

// Add a memory
await m.add("User prefers TypeScript with strict mode enabled", {
  user_id: "alice",
  metadata: { topic: "preferences" },
});

// Search memories
const results = await m.search("What language settings does Alice prefer?", {
  user_id: "alice",
  limit: 5,
});
console.log(results);
```

## Native `/ ml` Memory API (`ingest` / `query` / `forget`)

```typescript
import { MemoryClient } from "@slashml/memory";

const client = new MemoryClient({
  apiKey: process.env.SLASHML_API_KEY,
  model: "slashml-1.5-pro", // or "slashml-1.5-fast"
});

// 1. Ingest documents into a namespace
await client.ingest(
  [
    "Project Atlas uses JWT RS256 tokens signed by the auth-gateway service.",
    "Refresh tokens expire after 7 days and are rotated on every use.",
  ],
  { namespace: "repo:atlas" }
);

// 2. Query the memory store
const answer = await client.query("How are JWT tokens signed and rotated?", {
  namespace: "repo:atlas",
});
console.log(answer);

// 3. Delete a memory
await client.forget("Refresh tokens expire after 7 days", {
  namespace: "repo:atlas",
});
```

## One-Command MCP & Ambient Hook Setup for Coding Agents

Install the `/ ml` MCP server into Cursor, Claude Code, or Windsurf:

```bash
npx -y @slashml/memory@latest --init --skill cursor --api-key "$SLASHML_API_KEY"
```

Install ambient lifecycle hooks (`UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop`) into `~/.claude/settings.json`:

```bash
npx -y @slashml/memory@latest --install-hooks --api-key "$SLASHML_API_KEY"
```

Or evaluate an agent action / prompt programmatically via `client.intervene()`:

```typescript
const decision = await client.intervene("aws ec2 run-instances --placement AvailabilityZone=us-east-1b", {
  hookEventName: "PreToolUse",
  toolName: "Bash",
  userId: "team_infra",
});
```

## Inline Redaction & Per-Agent Read/Write Access Control

```typescript
import { Memory } from "@slashml/memory";

const admin = new Memory({ apiKey: process.env.SLASHML_API_KEY });

// Set workspace redaction defaults & configure a read-only agent policy
await admin.setRedactionPolicy({
  redactPolicy: "tier1_secrets",
  redactScope: "recall_only",
  accessMode: "read_write",
});
await admin.agents.set("support_triage_bot", {
  accessMode: "read_only",
  redactPolicy: "gdpr",
  redactScope: "recall_only",
});

// Scoped agent client attaches X-SlashML-Agent-Id automatically
const triage = new Memory({
  apiKey: process.env.SLASHML_API_KEY,
  agentId: "support_triage_bot",
});
const masked = await triage.redact({ text: "Contact alice@acme.io for billing" });
const hits = await triage.search("Who handles billing?", { userId: "alice" });
```

## Swarm Memory, Delegated Tokens & Runtime Guardrails

Mint scoped coordinator/worker tokens, promote validated run findings into durable project memory, and guard TypeScript tools, MCP servers, or container shells with synchronous policy enforcement and per-agent redaction:

```ts
import { MemoryClient, guardTools } from "@slashml/memory";

const coord = new MemoryClient({ apiKey: process.env.SLASHML_API_KEY, projectId: "proj_payments" });
const { token: workerToken } = await coord.mintWorkerToken("worker-1", {
  tier: "worker",
  runId: "run_42",
  projectId: "proj_payments",
  redactPolicy: "soc2_coding",
});

const worker = new MemoryClient({ apiKey: workerToken, projectId: "proj_payments", runId: "run_42" });
const tools = guardTools(
  {
    runSql: async ({ sql }: { sql: string }) => executeQuery(sql),
  },
  { client: worker, redactPolicy: "soc2_coding" },
);

// Promote validated run findings to durable project memory and revoke worker access
await coord.promoteRun({ runId: "run_42", targetProjectId: "proj_payments", discardUnpromoted: true });
await coord.revokeAgentTokens("worker-1");
```

CLI guardrails for MCP servers and agent containers:

```bash
# Mint / promote / revoke from CI or orchestrator scripts
npx -y @slashml/memory mint-token --agent worker-1 --tier worker --run run_42 --project proj_payments --print-env
npx -y @slashml/memory promote --run run_42 --project proj_payments --discard-unpromoted
npx -y @slashml/memory revoke-token --agent worker-1

# Wrap any stdio or HTTP MCP server with synchronous PreToolUse blocking + output redaction
npx -y @slashml/memory wrap-mcp -- npx -y @modelcontextprotocol/server-postgres "$DATABASE_URL"
npx -y @slashml/memory wrap-mcp --url https://mcp.example.com/mcp

# Install PATH shims in agent containers for mutating CLIs (psql, git, kubectl, terraform, etc.)
npx -y @slashml/memory install-shell-guards --bin-dir /usr/local/slashml-guards/bin
```

## Stateful Typed Decisions (`POST /v1/decide` & `POST /v1/systemone`)

Evaluate typed `choice`, `noul`, and `score` questions over any text or JSON state, optionally grounded in top-`k` active memories retrieved from your workspace vault:

```ts
import { MemoryClient } from "@slashml/memory";

const client = new MemoryClient({ apiKey: process.env.SLASHML_API_KEY });

const res = await client.decide({
  state: { service: "payments-api", action: "deploy_prod", day: "Friday" },
  questions: [
    {
      id: "action",
      kind: "choice",
      prompt: "How should this deployment be handled?",
      options: ["approve", "block", "escalate"],
    },
    {
      id: "violates_rule",
      kind: "noul",
      prompt: "Does this violate an active workspace rule?",
    },
  ],
  memoryScope: { projectId: "payments-api", topK: 5 },
});
console.log(res.decisions, res.active_memory_ids);
```

## License

Apache-2.0
