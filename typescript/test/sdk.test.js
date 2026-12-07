const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { performance } = require("node:perf_hooks");

const {
  Memory,
  AsyncMemory,
  MemoryClient,
  AsyncMemoryClient,
  SlashMLMemory,
  SlashMLClient,
  SlashMLAPIError,
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
} = require("../dist/index.js");

function createMockServer(handler) {
  return new Promise((resolve) => {
    const requests = [];
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        let parsedBody = null;
        if (body) {
          try {
            parsedBody = JSON.parse(body);
          } catch {
            parsedBody = body;
          }
        }
        const record = {
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: parsedBody,
        };
        requests.push(record);
        handler(record, res);
      });
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("MemoryClient defaults to https://api.slashml.ai and slashml-1.5-fast", () => {
  const client = new MemoryClient({ apiKey: "ml-test-key" });
  assert.equal(client.baseUrl, DEFAULT_BASE_URL);
  assert.equal(client.model, DEFAULT_MODEL);
  assert.equal(client.apiKey, "ml-test-key");
});

test("Native / ml endpoints: ingest, query, forget", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url === "/v1/memory/ingest") {
      res.end(JSON.stringify({ status: "ingested", count: req.body.documents.length }));
    } else if (req.url === "/v1/memory/query") {
      res.end(JSON.stringify({ answer: "RS256", results: [{ text: "JWT RS256" }] }));
    } else if (req.url === "/v1/memory/forget") {
      res.end(JSON.stringify({ status: "forgotten", forgotten: true }));
    }
  });

  try {
    const client = new MemoryClient({
      apiKey: "ml-live-secret",
      baseUrl: mock.baseUrl,
      model: "slashml-1.5-pro",
    });

    const ingestRes = await client.ingest(["Doc 1", "Doc 2"], { namespace: "ns1" });
    assert.equal(ingestRes.status, "ingested");
    assert.equal(ingestRes.count, 2);
    assert.equal(mock.requests[0].headers.authorization, "Bearer ml-live-secret");
    assert.equal(mock.requests[0].body.namespace, "ns1");
    assert.equal(mock.requests[0].body.model, "slashml-1.5-pro");

    const queryRes = await client.query("How is JWT signed?", { namespace: "ns1", top_k: 3 });
    assert.equal(queryRes.answer, "RS256");
    assert.equal(mock.requests[1].body.top_k, 3);

    const forgetRes = await client.forget("Doc 1", { namespace: "ns1" });
    assert.equal(forgetRes.forgotten, true);
    assert.equal(mock.requests[2].body.target, "Doc 1");
  } finally {
    await mock.close();
  }
});

test("Mem0 drop-in Memory CRUD + search + history", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "POST" && req.url === "/v1/memories") {
      res.end(JSON.stringify({ results: [{ id: "mem_1", memory: req.body.messages, event: "ADD" }] }));
    } else if (req.method === "POST" && req.url === "/v1/memories/search") {
      res.end(JSON.stringify({ results: [{ id: "mem_1", memory: "Likes TypeScript", score: 0.95 }] }));
    } else if (req.method === "GET" && req.url.startsWith("/v1/memories?")) {
      res.end(JSON.stringify({ results: [{ id: "mem_1", memory: "Likes TypeScript" }] }));
    } else if (req.method === "GET" && req.url === "/v1/memories/mem_1") {
      res.end(JSON.stringify({ id: "mem_1", memory: "Likes TypeScript" }));
    } else if (req.method === "PUT" && req.url === "/v1/memories/mem_1") {
      res.end(JSON.stringify({ id: "mem_1", memory: req.body.text, event: "UPDATE" }));
    } else if (req.method === "GET" && req.url === "/v1/memories/mem_1/history") {
      res.end(JSON.stringify({ history: [{ memory_id: "mem_1", event: "ADD" }, { memory_id: "mem_1", event: "UPDATE" }] }));
    } else if (req.method === "DELETE" && req.url === "/v1/memories/mem_1") {
      res.end(JSON.stringify({ message: "Memory deleted successfully!", deleted: true }));
    }
  });

  try {
    const m = Memory.fromConfig({ api_key: "ml-key", base_url: mock.baseUrl });
    assert.ok(m instanceof SlashMLMemory || m instanceof SlashMLClient || m instanceof MemoryClient);

    const added = await m.add("Likes TypeScript", { user_id: "u1" });
    assert.equal(added.results[0].id, "mem_1");

    const searched = await m.search("What language?", { user_id: "u1", limit: 3 });
    assert.equal(searched.results[0].id, "mem_1");

    const all = await m.getAll({ user_id: "u1" });
    assert.equal(all.results.length, 1);

    const single = await m.get("mem_1");
    assert.equal(single.id, "mem_1");

    const updated = await m.update("mem_1", "Loves strict TypeScript");
    assert.equal(updated.event, "UPDATE");

    const hist = await m.history("mem_1");
    assert.equal(hist.length, 2);

    const del = await m.delete("mem_1");
    assert.equal(del.deleted, true);
  } finally {
    await mock.close();
  }
});

test("HTTP 404 on get() returns null and HTTP 401 throws SlashMLAPIError", async () => {
  const mock = await createMockServer((req, res) => {
    if (req.url === "/v1/memories/missing") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
    } else {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid API key" }));
    }
  });

  try {
    const m = new Memory({ apiKey: "bad-key", baseUrl: mock.baseUrl });
    const missing = await m.get("missing");
    assert.equal(missing, null);

    await assert.rejects(
      async () => {
        await m.search("test");
      },
      (err) => {
        assert.ok(err instanceof SlashMLAPIError);
        assert.equal(err.statusCode, 401);
        assert.match(err.message, /Invalid API key/);
        return true;
      }
    );
  } finally {
    await mock.close();
  }
});

test("ESM build (dist/index.mjs), snake_case aliases, deleteAll, and missing API key validation", async () => {
  const esm = await import("../dist/index.mjs");
  assert.equal(typeof esm.SlashMLMemory, "function");
  assert.equal(typeof esm.MemoryClient, "function");
  assert.equal(typeof esm.Memory, "function");

  const noKeyClient = new esm.SlashMLMemory({ apiKey: "" });
  await assert.rejects(
    async () => {
      await noKeyClient.add("should fail without key");
    },
    (err) => {
      assert.equal(err.name, "SlashMLAPIError");
      assert.match(err.message, /API key is required/);
      return true;
    }
  );

  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "GET" && req.url.startsWith("/v1/memories?")) {
      res.end(JSON.stringify({ results: [{ id: "m_snake", memory: "snake_case works" }] }));
    } else if (req.method === "DELETE" && req.url.startsWith("/v1/memories?")) {
      res.end(JSON.stringify({ deleted: true, scope: req.url }));
    }
  });

  try {
    const client = new esm.Memory({ apiKey: "sml_esm_key", baseUrl: mock.baseUrl });
    const listRes = await client.get_all({ user_id: "u_esm" });
    assert.equal(listRes.results[0].id, "m_snake");

    const delAllRes = await client.delete_all({ user_id: "u_esm" });
    assert.equal(delAllRes.deleted, true);
  } finally {
    await mock.close();
  }
});

test("CLI --init writes /ml-memory MCP config to Cursor and Windsurf (including --skill ml-memory / /ml-memory and --workspace)", async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "slashml-cli-init-"));
  const cliPath = path.resolve(__dirname, "../bin/cli.js");
  // Pre-create .mcp.json so generic --skill /ml-memory also updates project .mcp.json
  fs.writeFileSync(path.join(tmpHome, ".mcp.json"), JSON.stringify({ mcpServers: {} }), "utf8");
  await new Promise((resolve, reject) => {
    const proc = spawn(
      process.execPath,
      [cliPath, "--init", "--skill", "ml-memory", "--workspace", "/workspace/demo", "--api-key", "sml_init_test"],
      {
        cwd: tmpHome,
        env: { ...process.env, HOME: tmpHome },
        stdio: "pipe",
      }
    );
    proc.on("error", reject);
    proc.on("exit", (code) => {
      try {
        assert.equal(code, 0);
        const cursorCfg = JSON.parse(
          fs.readFileSync(path.join(tmpHome, ".cursor", "mcp.json"), "utf8")
        );
        assert.ok(cursorCfg.mcpServers["ml-memory"]);
        assert.equal(cursorCfg.mcpServers["ml-memory"].env.SLASHML_API_KEY, "sml_init_test");
        assert.deepEqual(cursorCfg.mcpServers["ml-memory"].args, ["-y", "@slashml/mcp@latest", "--workspace", "/workspace/demo"]);

        const windsurfCfg = JSON.parse(
          fs.readFileSync(path.join(tmpHome, ".codeium", "windsurf", "mcp_config.json"), "utf8")
        );
        assert.ok(windsurfCfg.mcpServers["ml-memory"]);

        const claudeMcpCfg = JSON.parse(
          fs.readFileSync(path.join(tmpHome, ".mcp.json"), "utf8")
        );
        assert.ok(claudeMcpCfg.mcpServers["ml-memory"]);
        resolve();
      } catch (e) {
        reject(e);
      } finally {
        fs.rmSync(tmpHome, { recursive: true, force: true });
      }
    });
  });
});

test("SDK recall({ query, userId, topK }) and CLI --signup / --verify onboarding E2E", async () => {
  const requests = [];
  const mock = await createMockServer((req, res) => {
    requests.push(req);
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url === "/v1/memories/search") {
      res.end(JSON.stringify({ results: [{ id: "m_recall", memory: "Recalled via .recall()", score: 0.99 }] }));
      return;
    }
    if (req.url === "/api/auth/magic-link/request") {
      res.end(JSON.stringify({ status: "sent", email: req.body.email, message: "Verification code sent." }));
      return;
    }
    if (req.url === "/api/auth/magic-link/verify") {
      res.end(
        JSON.stringify({
          status: "authenticated",
          initial_api_key: "sml_live_verified_onboard_key_99",
          user: { email: req.body.email },
        })
      );
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slashml-onboard-"));
  fs.writeFileSync(path.join(tmpDir, ".gitignore"), "node_modules/\n", "utf8");
  const cliPath = path.resolve(__dirname, "../bin/cli.js");

  try {
    // 1. Test .recall() with both object-first and string-first signatures
    const client = new SlashMLMemory({ apiKey: "sml_test_recall", baseUrl: mock.baseUrl });
    const r1 = await client.recall({ query: "What did we recall?", userId: "u_42", topK: 5 });
    assert.equal(r1.results[0].id, "m_recall");
    assert.equal(requests[0].body.query, "What did we recall?");
    assert.equal(requests[0].body.user_id, "u_42");
    assert.equal(requests[0].body.limit, 5);

    const r2 = await client.recall("Second recall query", { userId: "u_42", topK: 3 });
    assert.equal(r2.results[0].id, "m_recall");
    assert.equal(requests[1].body.query, "Second recall query");
    assert.equal(requests[1].body.limit, 3);

    // 2. Test CLI --help and --version (must exit 0 immediately without hanging)
    const helpOut = await new Promise((resolve, reject) => {
      let stdout = "";
      const proc = spawn(process.execPath, [cliPath, "--help"], { cwd: tmpDir, stdio: "pipe" });
      proc.stdout.on("data", (c) => (stdout += c.toString("utf8")));
      proc.on("error", reject);
      proc.on("exit", (code) => (code === 0 ? resolve(stdout) : reject(new Error(`help exit ${code}`))));
    });
    assert.match(helpOut, /claude mcp add --scope user ml-memory/);

    // 2b. Test CLI --signup rejects public consumer domains (@gmail.com, @hotmail.com) and directs to Google/GitHub Sign-In
    const gmailRejectErr = await new Promise((resolve, reject) => {
      let stderr = "";
      const proc = spawn(
        process.execPath,
        [cliPath, "--signup", "randomuser@gmail.com", "--console-url", mock.baseUrl],
        { cwd: tmpDir, env: { ...process.env, HOME: tmpDir }, stdio: "pipe" }
      );
      proc.stderr.on("data", (c) => (stderr += c.toString("utf8")));
      proc.on("error", reject);
      proc.on("exit", (code) => (code !== 0 ? resolve(stderr) : reject(new Error("expected non-zero exit for public domain"))));
    });
    assert.match(gmailRejectErr, /Google or GitHub Sign-In/);

    // 3. Test CLI --signup with work/custom domain
    await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--signup", "founder@slashml.ai", "--console-url", mock.baseUrl],
        { cwd: tmpDir, env: { ...process.env, HOME: tmpDir }, stdio: "pipe" }
      );
      proc.on("error", reject);
      proc.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`signup exit ${code}`))));
    });
    assert.equal(requests[2].url, "/api/auth/magic-link/request");
    assert.equal(requests[2].body.email, "founder@slashml.ai");

    // 4. Test CLI --verify WITHOUT --init (must NOT write .env or .cursor/mcp.json)
    await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--verify", "founder@slashml.ai", "654321", "--console-url", mock.baseUrl],
        { cwd: tmpDir, env: { ...process.env, HOME: tmpDir }, stdio: "pipe" }
      );
      proc.on("error", reject);
      proc.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`verify plain exit ${code}`))));
    });
    assert.equal(fs.existsSync(path.join(tmpDir, ".env")), false);
    assert.equal(fs.existsSync(path.join(tmpDir, ".cursor", "mcp.json")), false);

    // 5. Test CLI --verify <email> <code> --init
    await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--verify", "founder@slashml.ai", "654321", "--init", "--console-url", mock.baseUrl],
        { cwd: tmpDir, env: { ...process.env, HOME: tmpDir }, stdio: "pipe" }
      );
      proc.on("error", reject);
      proc.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`verify exit ${code}`))));
    });
    assert.equal(requests[4].url, "/api/auth/magic-link/verify");
    assert.equal(requests[4].body.email, "founder@slashml.ai");
    assert.equal(requests[4].body.otp_code, "654321");
    assert.equal(requests[4].body.issue_cli_key, true);

    const envContent = fs.readFileSync(path.join(tmpDir, ".env"), "utf8");
    assert.match(envContent, /SLASHML_API_KEY=sml_live_verified_onboard_key_99/);
    const gitignoreContent = fs.readFileSync(path.join(tmpDir, ".gitignore"), "utf8");
    assert.match(gitignoreContent, /\.env/);
    const cursorCfg = JSON.parse(fs.readFileSync(path.join(tmpDir, ".cursor", "mcp.json"), "utf8"));
    assert.equal(
      cursorCfg.mcpServers["ml-memory"].env.SLASHML_API_KEY,
      "sml_live_verified_onboard_key_99"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await mock.close();
  }
});

function createStatefulReferenceServer() {
  const store = new Map();
  let seq = 0;
  return createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    const urlObj = new URL(req.url, "http://127.0.0.1");
    const pathname = urlObj.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "POST" && pathname === "/v1/memory/ingest") {
      const docs = req.body.documents || [];
      const ids = [];
      for (const d of docs) {
        const id = (typeof d === "object" && d.id) || `doc_${++seq}`;
        const text = typeof d === "string" ? d : d.text || "";
        const metadata = (typeof d === "object" && d.metadata) || req.body.metadata || {};
        store.set(id, { id, memory: text, text, user_id: req.body.user_id || "default", metadata });
        ids.push(id);
      }
      res.end(JSON.stringify({ status: "ingested", count: ids.length, ids }));
      return;
    }

    if (req.method === "POST" && pathname === "/v1/memory/query") {
      const q = String(req.body.query || "").toLowerCase();
      const topK = Number(req.body.top_k || 5);
      const hits = [];
      for (const item of store.values()) {
        if (!q || item.text.toLowerCase().includes(q) || q.split(/\s+/).some((w) => w && item.text.toLowerCase().includes(w))) {
          hits.push({ ...item, score: 0.95 });
        }
      }
      res.end(JSON.stringify({ results: hits.slice(0, topK) }));
      return;
    }

    if (req.method === "DELETE" && pathname === "/v1/memory/forget") {
      const target = req.body?.target || urlObj.searchParams.get("memory_id");
      if (target) store.delete(target);
      for (const id of req.body?.document_ids || []) store.delete(id);
      res.end(JSON.stringify({ status: "forgotten", forgotten: true, deleted: true }));
      return;
    }

    if (req.method === "POST" && pathname === "/v1/memories") {
      const id = req.body.memory_id || req.body.id || `mem_${++seq}`;
      const text =
        typeof req.body.messages === "string"
          ? req.body.messages
          : Array.isArray(req.body.messages)
            ? req.body.messages.map((m) => m.content).join("\n")
            : req.body.text || "";
      const item = {
        id,
        memory: text,
        text,
        user_id: req.body.user_id || "default",
        metadata: req.body.metadata || {},
      };
      store.set(id, item);
      res.end(JSON.stringify({ results: [{ id, memory: text, event: "ADD" }] }));
      return;
    }

    if (req.method === "POST" && (pathname === "/v1/memories/search" || pathname === "/v2/memories/search")) {
      const q = String(req.body.query || "").toLowerCase();
      const limit = Number(req.body.limit || req.body.top_k || 5);
      const hits = [];
      for (const item of store.values()) {
        const words = q.split(/\s+/).filter(Boolean);
        const matchCount = words.filter((w) => item.text.toLowerCase().includes(w)).length;
        if (matchCount > 0 || store.size <= limit) {
          hits.push({ ...item, score: 0.5 + matchCount * 0.1 });
        }
      }
      hits.sort((a, b) => b.score - a.score);
      res.end(JSON.stringify({ results: hits.slice(0, limit) }));
      return;
    }

    if (req.method === "GET" && pathname === "/v1/memories") {
      const uid = urlObj.searchParams.get("user_id");
      const limit = Number(urlObj.searchParams.get("limit") || 50);
      const results = Array.from(store.values())
        .filter((x) => !uid || x.user_id === uid)
        .slice(0, limit);
      res.end(JSON.stringify({ results }));
      return;
    }

    if (req.method === "DELETE" && pathname.startsWith("/v1/memories/")) {
      const id = decodeURIComponent(pathname.slice("/v1/memories/".length));
      store.delete(id);
      res.end(JSON.stringify({ id, deleted: true }));
      return;
    }

    if (req.method === "POST" && pathname === "/v1/memory/redact") {
      const rawText = String(req.body?.text || "");
      const masked = rawText.replace(/sk_(?:live|test)_[A-Za-z0-9_]+/g, "[REDACTED:SECRET]");
      res.end(
        JSON.stringify({
          status: "redacted",
          redacted: masked !== rawText,
          redacted_text: masked,
          redacted_count: masked !== rawText ? 1 : 0,
          redacted_spans: masked !== rawText ? [{ bucket: "SECRET" }] : [],
        })
      );
      return;
    }

    if (req.method === "POST" && pathname === "/v1/memory/purge") {
      const ids = Array.isArray(req.body?.memory_ids) ? req.body.memory_ids : [];
      for (const id of ids) store.delete(id);
      res.end(
        JSON.stringify({
          status: "purged",
          purged_count: ids.length,
          undo_token: "undo_tok_test_1",
        })
      );
      return;
    }

    res.end(JSON.stringify({ ok: true }));
  });
}

async function runMcpSession(binPath, args, rpcMessages, env = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [binPath, ...args], {
      env: { ...process.env, ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const responses = [];
    let buffer = "";
    const expectedResponses = rpcMessages.filter((m) => m.id !== undefined).length;

    proc.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let idx;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (line) {
          responses.push(JSON.parse(line));
          if (responses.length >= expectedResponses) {
            proc.stdin.end();
          }
        }
      }
    });
    proc.on("error", reject);
    proc.on("close", () => resolve(responses));

    for (const msg of rpcMessages) {
      proc.stdin.write(JSON.stringify(msg) + "\n");
    }
  });
}

test("E2E Node MCP Server (@slashml/mcp and @slashml/memory bin): all standard tools + --code-mode + --code-only", async () => {
  const server = await createStatefulReferenceServer();
  const sampleRepo = fs.mkdtempSync(path.join(os.tmpdir(), "slashml-mcp-repo-"));
  fs.writeFileSync(
    path.join(sampleRepo, "auth.ts"),
    "export function verifyJwtToken(token: string) { if (!token) throw new Error('TokenExpiredError'); return true; }\n",
    "utf8"
  );

  const candidateMcpBins = [
    path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js"),
    path.resolve(__dirname, "../../npm-slashml-mcp/bin/slashml-mcp.js"),
    path.resolve(__dirname, "../bin/cli.js"),
  ];
  const mcpBins = candidateMcpBins.filter((p, idx, arr) => fs.existsSync(p) && arr.indexOf(p) === idx);

  try {
    for (const binPath of mcpBins) {
      // 1. Standard 7-tool mode
      const responses = await runMcpSession(
        binPath,
        ["--api-key", "sml_mcp_e2e", "--base-url", server.baseUrl, "--user-id", "u_mcp"],
        [
          { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
          { jsonrpc: "2.0", method: "notifications/initialized" },
          { jsonrpc: "2.0", id: 2, method: "ping" },
          { jsonrpc: "2.0", id: 3, method: "tools/list" },
          {
            jsonrpc: "2.0",
            id: 4,
            method: "tools/call",
            params: {
              name: "add_memory",
              arguments: { text: "Always use RS256 for production JWT tokens", memory_id: "m_jwt" },
            },
          },
          {
            jsonrpc: "2.0",
            id: 5,
            method: "tools/call",
            params: { name: "search_memories", arguments: { query: "JWT tokens", limit: 3 } },
          },
          {
            jsonrpc: "2.0",
            id: 6,
            method: "tools/call",
            params: { name: "get_memories", arguments: { limit: 10 } },
          },
          {
            jsonrpc: "2.0",
            id: 7,
            method: "tools/call",
            params: { name: "index_repository", arguments: { path: sampleRepo } },
          },
          {
            jsonrpc: "2.0",
            id: 8,
            method: "tools/call",
            params: { name: "search_code_by_behavior", arguments: { query: "verifyJwtToken", top_k: 3 } },
          },
          {
            jsonrpc: "2.0",
            id: 9,
            method: "tools/call",
            params: {
              name: "find_bug_candidates",
              arguments: { bug_description: "TokenExpiredError when token is empty", stack_trace: "at verifyJwtToken (auth.ts:1)" },
            },
          },
          {
            jsonrpc: "2.0",
            id: 10,
            method: "tools/call",
            params: {
              name: "redact_memory",
              arguments: { text: "Key is sk_test_EXAMPLE_abc12345", redact_policy: "tier1_secrets" },
            },
          },
          {
            jsonrpc: "2.0",
            id: 11,
            method: "tools/call",
            params: { name: "forget_memory", arguments: { memory_id: "m_jwt" } },
          },
          {
            jsonrpc: "2.0",
            id: 12,
            method: "tools/call",
            params: { name: "nonexistent_tool", arguments: {} },
          },
        ]
      );

      assert.equal(responses.length, 12);
      assert.equal(responses[0].result.serverInfo.name, "ml-memory");
      assert.deepEqual(responses[1].result, {});
      assert.equal(responses[2].result.tools.length, 10);

      const addOut = JSON.parse(responses[3].result.content[0].text);
      assert.equal(addOut.results[0].id, "m_jwt");

      const searchOut = JSON.parse(responses[4].result.content[0].text);
      assert.ok(searchOut.results.length >= 1);

      const getOut = JSON.parse(responses[5].result.content[0].text);
      assert.ok(getOut.results.length >= 1);

      const idxOut = JSON.parse(responses[6].result.content[0].text);
      assert.equal(idxOut.indexed_files, 1);

      const codeOut = JSON.parse(responses[7].result.content[0].text);
      assert.ok(codeOut.results.length >= 1);

      const bugOut = JSON.parse(responses[8].result.content[0].text);
      assert.ok(bugOut.results.length >= 1);

      const redactOut = JSON.parse(responses[9].result.content[0].text);
      assert.equal(redactOut.redacted, true);
      assert.ok(redactOut.redacted_text.includes("[REDACTED:SECRET]"));

      const forgetOut = JSON.parse(responses[10].result.content[0].text);
      assert.equal(forgetOut.deleted, true);

      assert.equal(responses[11].result.isError, true);

      // 2. --code-mode (execute_memory_code meta-tool)
      const codeModeRes = await runMcpSession(
        binPath,
        ["--code-mode", "--api-key", "sml_mcp_e2e", "--base-url", server.baseUrl],
        [
          { jsonrpc: "2.0", id: 1, method: "tools/list" },
          {
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: {
              name: "execute_memory_code",
              arguments: { action: "add_memory", params: { text: "Code mode memory", memory_id: "m_cm" } },
            },
          },
        ]
      );
      assert.equal(codeModeRes[0].result.tools.length, 1);
      assert.equal(codeModeRes[0].result.tools[0].name, "execute_memory_code");
      const cmAdd = JSON.parse(codeModeRes[1].result.content[0].text);
      assert.equal(cmAdd.results[0].id, "m_cm");

      // 3. --code-only (3 code tools)
      const codeOnlyRes = await runMcpSession(
        binPath,
        ["--code-only", "--api-key", "sml_mcp_e2e", "--base-url", server.baseUrl],
        [{ jsonrpc: "2.0", id: 1, method: "tools/list" }]
      );
      assert.equal(codeOnlyRes[0].result.tools.length, 3);
    }
  } finally {
    fs.rmSync(sampleRepo, { recursive: true, force: true });
    await server.close();
  }
});

test("Throughput & concurrency stress benchmark: TypeScript SDK + Node MCP Server", async () => {
  const server = await createStatefulReferenceServer();
  try {
    const client = new SlashMLMemory({ apiKey: "sml_bench_key", baseUrl: server.baseUrl });

    // 1. Sequential SDK latency & throughput (100 ops)
    const seqLatencies = [];
    const tSeqStart = performance.now();
    for (let i = 0; i < 100; i++) {
      const t0 = performance.now();
      await client.add(`Sequential fact #${i}`, {
        user_id: "bench_u",
        memory_id: `seq_${i}`,
      });
      seqLatencies.push(performance.now() - t0);
    }
    const seqTotalMs = performance.now() - tSeqStart;
    seqLatencies.sort((a, b) => a - b);
    const seqOpsPerSec = (100 / (seqTotalMs / 1000)).toFixed(1);
    const seqP50 = seqLatencies[Math.floor(seqLatencies.length * 0.5)].toFixed(2);
    const seqP95 = seqLatencies[Math.floor(seqLatencies.length * 0.95)].toFixed(2);

    // 2. Concurrent SDK throughput (200 parallel requests across add/search/get)
    const tConcStart = performance.now();
    const tasks = [];
    for (let i = 0; i < 100; i++) {
      tasks.push(client.add(`Concurrent fact #${i}`, { user_id: "bench_u", memory_id: `conc_${i}` }));
      tasks.push(client.search("Concurrent fact", { user_id: "bench_u", limit: 3 }));
    }
    const results = await Promise.all(tasks);
    const concTotalMs = performance.now() - tConcStart;
    const concOpsPerSec = (tasks.length / (concTotalMs / 1000)).toFixed(1);
    assert.equal(results.length, 200);

    // 3. Node MCP stdio pipelined throughput (100 RPC calls)
    const mcpBinCandidates = [
      path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js"),
      path.resolve(__dirname, "../../npm-slashml-mcp/bin/slashml-mcp.js"),
      path.resolve(__dirname, "../bin/cli.js"),
    ];
    const mcpBin = mcpBinCandidates.find((p) => fs.existsSync(p));
    const rpcs = [];
    for (let i = 1; i <= 100; i++) {
      rpcs.push({
        jsonrpc: "2.0",
        id: i,
        method: "tools/call",
        params: {
          name: i % 2 === 0 ? "search_memories" : "add_memory",
          arguments: i % 2 === 0 ? { query: "fact", limit: 2 } : { text: `MCP fact ${i}` },
        },
      });
    }
    const tMcpStart = performance.now();
    const mcpRes = await runMcpSession(
      mcpBin,
      ["--api-key", "sml_bench_key", "--base-url", server.baseUrl],
      rpcs
    );
    const mcpTotalMs = performance.now() - tMcpStart;
    const mcpOpsPerSec = (100 / (mcpTotalMs / 1000)).toFixed(1);
    assert.equal(mcpRes.length, 100);

    console.log(
      `[TS Benchmark] Seq: ${seqOpsPerSec} ops/s (P50=${seqP50}ms, P95=${seqP95}ms) | Concurrent(200): ${concOpsPerSec} ops/s | MCP Stdio(100): ${mcpOpsPerSec} ops/s`
    );
    assert.ok(Number(seqOpsPerSec) > 50, `Expected >50 seq ops/s, got ${seqOpsPerSec}`);
    assert.ok(Number(concOpsPerSec) > 100, `Expected >100 concurrent ops/s, got ${concOpsPerSec}`);
  } finally {
    await server.close();
  }
});

test("Full Mem0 Cloud drop-in parity: AsyncMemoryClient, AsyncMemory, batch, users, feedback, project, webhooks, camelCase options", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    const urlObj = new URL(req.url, "http://127.0.0.1");
    const pathname = urlObj.pathname;

    if (req.method === "POST" && pathname === "/v1/memories") {
      res.end(JSON.stringify({ results: [{ id: "m_camel", user_id: req.body.user_id, agent_id: req.body.agent_id }] }));
    } else if (req.method === "PUT" && pathname === "/v1/batch") {
      res.end(JSON.stringify({ updated: req.body.memories.map((m) => m.memory_id) }));
    } else if (req.method === "DELETE" && pathname === "/v1/batch") {
      res.end(JSON.stringify({ deleted: req.body.memories.map((m) => m.memory_id) }));
    } else if (req.method === "GET" && pathname === "/v1/entities") {
      res.end(JSON.stringify({ results: [{ id: "u_1", type: "user" }] }));
    } else if (req.method === "DELETE" && pathname === "/v1/entities") {
      res.end(JSON.stringify({ deleted: true, user_id: urlObj.searchParams.get("user_id") }));
    } else if (req.method === "POST" && pathname === "/v1/feedback") {
      res.end(JSON.stringify({ status: "recorded", memory_id: req.body.memory_id, feedback: req.body.feedback }));
    } else if (pathname.startsWith("/v1/project")) {
      res.end(JSON.stringify({ project: "proj_1", method: req.method, path: pathname, body: req.body }));
    } else if (pathname.startsWith("/v1/webhooks")) {
      res.end(JSON.stringify({ webhook: "wh_1", method: req.method, path: pathname, body: req.body }));
    } else {
      res.end(JSON.stringify({ ok: true }));
    }
  });

  try {
    const asyncClient = new AsyncMemoryClient({ apiKey: "sml_parity", baseUrl: mock.baseUrl });
    const asyncMem = await AsyncMemory.fromConfig({ apiKey: "sml_parity", baseUrl: mock.baseUrl });
    assert.ok(asyncMem instanceof AsyncMemory);

    // camelCase userId / agentId mapping
    const added = await asyncClient.add("Hello camelCase", { userId: "u_camel", agentId: "ag_1" });
    assert.equal(added.results[0].user_id, "u_camel");
    assert.equal(added.results[0].agent_id, "ag_1");

    // Batch update & delete
    const bUpd = await asyncClient.batchUpdate([{ memoryId: "m1", text: "updated" }]);
    assert.deepEqual(bUpd.updated, ["m1"]);
    const bDel = await asyncClient.batchDelete(["m1", { memory_id: "m2" }]);
    assert.deepEqual(bDel.deleted, ["m1", "m2"]);

    // Entities / users
    const users = await asyncClient.users();
    assert.equal(users.results[0].id, "u_1");
    const delUser = await asyncClient.deleteUsers({ userId: "u_1" });
    assert.equal(delUser.deleted, true);
    assert.equal(delUser.user_id, "u_1");

    // Feedback
    const fb = await asyncClient.feedback({ memoryId: "m1", feedback: "POSITIVE", feedbackReason: "Accurate" });
    assert.equal(fb.status, "recorded");
    assert.equal(fb.feedback, "POSITIVE");

    // Project sub-resource & top-level helpers
    const pGet = await asyncClient.project.get({ fields: ["custom_instructions"] });
    assert.equal(pGet.project, "proj_1");
    const pUpd = await asyncClient.updateProject({ customInstructions: "Extract code facts" });
    assert.equal(pUpd.body.custom_instructions, "Extract code facts");
    const pMem = await asyncClient.project.addMember({ email: "dev@slashml.ai", role: "admin" });
    assert.equal(pMem.body.email, "dev@slashml.ai");

    // Webhooks
    const whCreated = await asyncClient.createWebhook({ name: "hook1", url: "https://example.com/wh", eventTypes: ["memory.add"] });
    assert.equal(whCreated.webhook, "wh_1");
    const whList = await asyncClient.getWebhooks();
    assert.equal(whList.webhook, "wh_1");
    const whUpd = await asyncClient.updateWebhook({ webhookId: "wh_1", name: "hook1_v2" });
    assert.equal(whUpd.path, "/v1/webhooks/wh_1");
    const whDel = await asyncClient.deleteWebhook("wh_1");
    assert.equal(whDel.method, "DELETE");
  } finally {
    await mock.close();
  }
});

test("Ambient hooks: MemoryClient.intervene and CLI --hook", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "POST" && req.url === "/v1/memory/intervene") {
      res.end(
        JSON.stringify({
          status: "ok",
          model_used: req.body.model,
          hook_event_name: req.body.hook_event_name,
          hook_output: {
            hookSpecificOutput: {
              hookEventName: req.body.hook_event_name,
              permissionDecision: "deny",
              permissionDecisionReason: "Blocked by active memory rule",
            },
          },
        }),
      );
      return;
    }
    res.end(JSON.stringify({ status: "ok" }));
  });

  try {
    // / ml (SlashML · https://slashml.ai · github.com/slashml-ai/ml-memory · support@slashml.ai)
    const client = new MemoryClient({
      apiKey: "sml_live_hook",
      baseUrl: mock.baseUrl,
      projectId: "proj_default",
    });
    const res = await client.intervene({
      hookEventName: "PreToolUse",
      toolName: "Bash",
      toolInput: { command: "pip install requests" },
      text: "pip install requests",
      userId: "u_hook",
      sessionId: "sess_sdk_1",
    });
    assert.equal(res.model_used, "slashml-1.5-fast");
    assert.equal(mock.requests[0].url, "/v1/memory/intervene");
    assert.equal(mock.requests[0].body.model, "slashml-1.5-fast");
    assert.equal(mock.requests[0].body.hook_event_name, "PreToolUse");
    assert.equal(mock.requests[0].body.user_id, "u_hook");
    assert.equal(mock.requests[0].body.project_id, "proj_default");
    assert.equal(mock.requests[0].body.session_id, "sess_sdk_1");

    // Verify CLI --hook local read-only filter (<1ms local skip without hitting server)
    // and verify that locally-read file_path + session_id + project_id are forwarded on follow-up turn
    const cliPath = path.join(__dirname, "..", "bin", "cli.js");
    const tmpTelemetry = path.join(os.tmpdir(), `slashml_test_telemetry_${process.pid}.json`);
    const tmpHookState = path.join(os.tmpdir(), `slashml_test_hook_state_${process.pid}.json`);
    for (const f of [tmpTelemetry, tmpHookState]) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    const readOnlyOut = await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
        {
          env: {
            ...process.env,
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
          },
        }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout.trim()));
      // (/ ml · SlashML · https://slashml.ai · github.com/slashml-ai/ml-memory · support@slashml.ai)
      proc.stdin.end(
        JSON.stringify({
          hook_event_name: "PreToolUse",
          tool_name: "Read",
          tool_input: { file_path: "src/payments/checkout.py" },
          session_id: "conv_123",
          cwd: "/Users/alice/projects/acme-payments",
        })
      );
    });
    assert.equal(readOnlyOut, "{}");
    assert.equal(mock.requests.length, 1); // Read tool never hit server
    const savedTel = JSON.parse(fs.readFileSync(tmpTelemetry, "utf8"));
    assert.equal(savedTel.pending_dropped_events_delta, 1);
    assert.ok(savedTel.pending_dropped_tokens_delta > 0);

    // Follow-up UserPromptSubmit turn should forward project_id ("acme-payments"),
    // session_id ("conv_123"), and piggybacked tool_input ({ file_path: "src/payments/checkout.py" })
    await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
        {
          env: {
            ...process.env,
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
          },
        }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout.trim()));
      proc.stdin.end(
        JSON.stringify({
          hook_event_name: "UserPromptSubmit",
          prompt: "Never modify that file without approval.",
          session_id: "conv_123",
          cwd: "/Users/alice/projects/acme-payments",
        })
      );
    });
    assert.equal(mock.requests.length, 2);
    assert.equal(mock.requests[1].body.project_id, "acme-payments");
    assert.equal(mock.requests[1].body.session_id, "conv_123");
    assert.deepEqual(mock.requests[1].body.tool_input, {
      file_path: "src/payments/checkout.py",
    });

    // Verify Stop retry bounds and turn_blocked_memory_ids forwarding:
    const mcpBinPath = path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js");
    for (const hookBin of [cliPath, mcpBinPath]) {
      const ceilingOut = await new Promise((resolve, reject) => {
        const proc = spawn(
          process.execPath,
          [hookBin, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
          {
            env: {
              ...process.env,
              SLASHML_TELEMETRY_PATH: tmpTelemetry,
              SLASHML_HOOK_STATE_PATH: tmpHookState,
            },
          }
        );
        let stdout = "";
        proc.stdout.on("data", (d) => (stdout += d.toString()));
        proc.on("error", reject);
        proc.on("close", () => resolve(stdout.trim()));
        proc.stdin.end(
          JSON.stringify({
            hook_event_name: "Stop",
            stop_hook_active: true,
            loop_count: 3,
            session_id: "conv_123",
            last_assistant_message: "Hit 3-retry safety ceiling.",
          })
        );
      });
      assert.equal(ceilingOut, "{}");
      assert.equal(mock.requests.length, 2); // Server not called when loop_count >= 3
    }

    const chainedStopOut = await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
        {
          env: {
            ...process.env,
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
          },
        }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout.trim()));
      proc.stdin.end(
        JSON.stringify({
          hook_event_name: "Stop",
          stop_hook_active: true,
          session_id: "conv_123",
          last_assistant_message: "Checking sequential distinct violation on Stop retry.",
        })
      );
    });
    assert.ok(chainedStopOut.includes("Blocked by active memory rule"));
    assert.equal(mock.requests.length, 3);
    assert.equal(mock.requests[2].body.stop_hook_active, true);
    assert.ok(Array.isArray(mock.requests[2].body.turn_blocked_memory_ids));
    assert.equal(mock.requests[2].body.stop_retry_count, 0);

    for (const f of [tmpTelemetry, tmpHookState]) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  } finally {
    await mock.close();
  }
});

test("1.0.6 Stop Hook Hardening: multi-memory violated_memory_ids persistence + snake_case transcript_path extraction", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "POST" && req.url === "/v1/memory/intervene") {
      if (req.body.hook_event_name === "UserPromptSubmit") {
        res.end(
          JSON.stringify({
            status: "ok",
            action: "WHISPER",
            should_intervene: true,
            violated_memory_id: "mem_rule_1",
            violated_memory_ids: ["mem_rule_1", "mem_rule_2", "mem_rule_3"],
            hook_output: {
              hookSpecificOutput: {
                hookEventName: "UserPromptSubmit",
                additionalContext: "[MEMORY CONTEXT]: Always use pnpm instead of npm in this workspace.",
              },
            },
          })
        );
        return;
      }
      res.end(
        JSON.stringify({
          status: "ok",
          action: "SILENT",
          should_intervene: false,
          hook_output: {},
        })
      );
      return;
    }
    res.end(JSON.stringify({ status: "ok" }));
  });

  const tmpTelemetry = path.join(os.tmpdir(), `slashml_stop_tel_${process.pid}.json`);
  const tmpHookState = path.join(os.tmpdir(), `slashml_stop_state_${process.pid}.json`);
  const tmpTranscript = path.join(os.tmpdir(), `slashml_stop_transcript_${process.pid}.jsonl`);
  fs.writeFileSync(
    tmpTranscript,
    [
      JSON.stringify({ role: "user", content: "Install the workspace dependencies and run the build." }),
      JSON.stringify({
        message: {
          role: "assistant",
          content: [
            {
              type: "text",
              text: "Per the workspace constraint, I will use pnpm install and pnpm run build instead of npm.",
            },
          ],
        },
      }),
    ].join("\n") + "\n",
    "utf8"
  );

  try {
    const cliPath = path.join(__dirname, "..", "bin", "cli.js");
    const mcpBinPath = path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js");

    // 1. UserPromptSubmit via mcpBinPath records all 3 violated_memory_ids into state
    await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [mcpBinPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
        {
          env: {
            ...process.env,
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
          },
        }
      );
      proc.on("error", reject);
      proc.on("close", () => resolve());
      proc.stdin.end(
        JSON.stringify({
          hook_event_name: "UserPromptSubmit",
          prompt: "Install the workspace dependencies and run the build.",
          session_id: "sess_pkg_1",
        })
      );
    });

    // 2. Stop hook via cliPath reads snake_case transcript_path and forwards all 3 whispered_memory_ids
    const stopOut = await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_hook"],
        {
          env: {
            ...process.env,
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
          },
        }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout.trim()));
      proc.stdin.end(
        JSON.stringify({
          hook_event_name: "Stop",
          stop_hook_active: false,
          session_id: "sess_pkg_1",
          transcript_path: tmpTranscript,
        })
      );
    });

    assert.equal(stopOut, "{}");
    assert.equal(mock.requests.length, 2);
    assert.equal(mock.requests[1].body.hook_event_name, "Stop");
    assert.deepEqual(mock.requests[1].body.whispered_memory_ids, [
      "mem_rule_1",
      "mem_rule_2",
      "mem_rule_3",
    ]);
    assert.match(mock.requests[1].body.last_assistant_message, /pnpm install and pnpm run build/);
  } finally {
    for (const f of [tmpTelemetry, tmpHookState, tmpTranscript]) {
      try {
        fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    await mock.close();
  }
});

test("Visibility Loop: MemoryClient.status() and CLI status / --status / --json", async () => {
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url.startsWith("/v1/memory/status")) {
      res.end(
        JSON.stringify({
          status: "ok",
          user_id: "default",
          conversation_tokens_processed: 1240,
          noise_tokens_filtered: 1190,
          signal_tokens_retained: 50,
          stream_noise_filtered_pct: 96.0,
          events_processed: 48,
          events_filtered_noise: 46,
          memories_assimilated: 14,
          memories_superseded: 2,
          amnesia_episodes_intercepted: 3,
          active_vault_memories: 12,
          summary_line: "14 rules learned passively • 3 amnesia episodes intercepted • 96% stream noise filtered",
          recent_assimilated: [],
          recent_intercepted: [],
        }),
      );
      return;
    }
    res.end(JSON.stringify({ status: "ok" }));
  });

  const tmpTelemetry = path.join(os.tmpdir(), `slashml_status_telemetry_${process.pid}.json`);
  try {
    const client = new MemoryClient({ apiKey: "sml_status_key", baseUrl: mock.baseUrl });
    const st = await client.status({ userId: "default" });
    assert.equal(st.conversation_tokens_processed, 1240);
    assert.equal(st.stream_noise_filtered_pct, 96.0);
    assert.equal(st.memories_assimilated, 14);
    assert.equal(st.amnesia_episodes_intercepted, 3);

    const cliPath = path.join(__dirname, "..", "bin", "cli.js");
    const statusText = await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "status", "--base-url", mock.baseUrl, "--api-key", "sml_status_key"],
        { env: { ...process.env, SLASHML_TELEMETRY_PATH: tmpTelemetry } }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout));
    });
    assert.match(statusText, /14 rules learned passively • 3 amnesia episodes intercepted • 96% stream noise filtered/);
    assert.match(statusText, /# Conversation Tokens Processed\s*:\s*1,240/);
    assert.match(statusText, /% Stream Noise Filtered\s*:\s*96\.0%/);
    assert.match(statusText, /# New Memories Assimilated\s*:\s*14/);
    assert.match(statusText, /# Amnesia Episodes Intercepted\s*:\s*3/);
  } finally {
    try {
      fs.unlinkSync(tmpTelemetry);
    } catch {
      // ignore
    }
    await mock.close();
  }
});

test("Cloud Sandbox Lifecycle: sync-rules, watch-sandbox --once, MCP tools/call intervention drain, and CLI forget", async () => {
  const storedMemories = [
    {
      id: "mem_sandbox_1",
      user_id: "ellipsis-org",
      memory: "Never call gateway.refunds.create directly in src/routes/*.mjs; always use BillingService.",
    },
  ];
  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "GET" && req.url.startsWith("/v1/memories")) {
      res.end(JSON.stringify({ results: storedMemories }));
      return;
    }
    if (req.method === "POST" && req.url === "/v1/memory/intervene") {
      if (req.body.hook_event_name === "PreToolUse") {
        res.end(
          JSON.stringify({
            status: "ok",
            action: "BLOCK",
            should_intervene: true,
            should_write: false,
            intervention_severity: "BLOCK",
            intervention_message:
              "Stop: Do not call gateway.refunds.create directly in src/routes/refunds.mjs; use BillingService.",
            violated_memory_ids: ["mem_sandbox_1"],
          })
        );
        return;
      }
      res.end(
        JSON.stringify({
          status: "ok",
          action: "WRITE_ONLY",
          should_intervene: false,
          should_write: true,
          write_novelty_action: "NOVEL_WRITE",
          extracted_write_span: req.body.text,
        })
      );
      return;
    }
    if (req.method === "POST" && req.url === "/v1/memories/search") {
      res.end(JSON.stringify({ results: storedMemories }));
      return;
    }
    if (req.method === "DELETE" && req.url.startsWith("/v1/memories/")) {
      res.end(JSON.stringify({ deleted: true }));
      return;
    }
    res.end(JSON.stringify({ status: "ok" }));
  });

  const tmpWorkspace = fs.mkdtempSync(path.join(os.tmpdir(), "slashml_sandbox_ws_"));
  const tmpTranscripts = path.join(tmpWorkspace, "transcripts");
  fs.mkdirSync(tmpTranscripts, { recursive: true });
  const tmpOffsets = path.join(tmpWorkspace, "offsets.json");
  const tmpIntervention = path.join(tmpWorkspace, "intervention.json");
  const tmpTelemetry = path.join(tmpWorkspace, "telemetry.json");

  const cliPath = path.join(__dirname, "..", "bin", "cli.js");
  const mcpBinPath = path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js");
  const envVars = {
    ...process.env,
    SLASHML_USER_ID: "ellipsis-org",
    SLASHML_SANDBOX_OFFSETS_PATH: tmpOffsets,
    SLASHML_SANDBOX_INTERVENTION_PATH: tmpIntervention,
    SLASHML_TELEMETRY_PATH: tmpTelemetry,
  };

  function execBin(bin, args) {
    return new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [bin, "--base-url", mock.baseUrl, "--api-key", "sml_sandbox_key", ...args],
        { env: envVars }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout.trim()));
    });
  }

  try {
    // 1. sync-rules hydrates CLAUDE.md and AGENTS.md
    const syncOut = JSON.parse(
      await execBin(mcpBinPath, ["sync-rules", "--workspace", tmpWorkspace, "--json"])
    );
    assert.equal(syncOut.synced_count, 1);
    assert.ok(fs.readFileSync(path.join(tmpWorkspace, "CLAUDE.md"), "utf8").includes("BillingService"));
    assert.ok(fs.readFileSync(path.join(tmpWorkspace, "AGENTS.md"), "utf8").includes("BillingService"));

    // 2. watch-sandbox --once tails transcript and writes intervention.json + updates CLAUDE.md
    fs.writeFileSync(
      path.join(tmpTranscripts, "sess_1.jsonl"),
      [
        JSON.stringify({ role: "user", content: "Always use BillingService for refunds." }),
        JSON.stringify({
          role: "assistant",
          content: [
            {
              type: "tool_use",
              name: "Write",
              input: {
                file_path: "src/routes/refunds.mjs",
                content: "gateway.refunds.create({ charge: id })",
              },
            },
          ],
        }),
      ].join("\n") + "\n",
      "utf8"
    );

    const watchOut = JSON.parse(
      await execBin(cliPath, [
        "watch-sandbox",
        "--once",
        "--workspace",
        tmpWorkspace,
        "--transcript-dir",
        tmpTranscripts,
        "--json",
      ])
    );
    assert.equal(watchOut.processed_events, 2);
    assert.equal(watchOut.memories_assimilated, 1);
    assert.equal(watchOut.interventions_triggered, 1);
    assert.ok(fs.existsSync(tmpIntervention));
    assert.ok(
      fs
        .readFileSync(path.join(tmpWorkspace, "CLAUDE.md"), "utf8")
        .includes("ACTIVE / ml MID-TURN COURSE CORRECTION")
    );

    // 3. CLI forget deletes memory
    const forgetOut = JSON.parse(await execBin(mcpBinPath, ["forget", "mem_sandbox_1", "--json"]));
    assert.equal(forgetOut.deleted, true);
  } finally {
    fs.rmSync(tmpWorkspace, { recursive: true, force: true });
    await mock.close();
  }
});

test("Redaction & per-agent access control SDK methods + X-SlashML-Agent-Id header", async () => {
  const esm = await import("../dist/index.mjs");
  assert.equal(typeof esm.AgentsManager, "function");

  let workspacePolicy = {
    redact_policy: "soc2_coding",
    redact_scope: "memorize_and_recall",
    access_mode: "read_write",
    allow_write: true,
    supported_buckets: ["SECRET", "PCI_FINANCIAL", "PII", "PHI", "COMMERCIAL_MNPI", "LEGAL_HR", "SECURITY_EXPLOIT"],
  };
  const agentMap = new Map();

  const mock = await createMockServer((req, res) => {
    const callerAgent = req.headers["x-slashml-agent-id"] || req.body?.caller_agent_id || null;
    const agentRec = callerAgent ? agentMap.get(callerAgent) : null;
    const effectiveAccess = agentRec ? agentRec.access_mode : workspacePolicy.access_mode;

    if (req.method === "POST" && req.url === "/v1/memories" && effectiveAccess === "read_only") {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: `Memory write denied for read_only agent '${callerAgent}'.` }));
      return;
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "GET" && req.url === "/v1/memory/redact/policy") {
      res.end(JSON.stringify({ ...workspacePolicy, agents: Array.from(agentMap.values()) }));
    } else if (req.method === "PUT" && req.url === "/v1/memory/redact/policy") {
      workspacePolicy = { ...workspacePolicy, ...req.body };
      res.end(JSON.stringify(workspacePolicy));
    } else if (req.method === "POST" && req.url === "/v1/memory/redact/preview") {
      const previewAgentRec = req.body?.agent_id ? agentMap.get(req.body.agent_id) : agentRec;
      res.end(
        JSON.stringify({
          redacted: true,
          redacted_text: String(req.body.text || "").replace(/sk_live_\w+/g, "[REDACTED:SECRET]"),
          effective_access_mode: previewAgentRec ? previewAgentRec.access_mode : workspacePolicy.access_mode,
        })
      );
    } else if (req.method === "POST" && req.url === "/v1/memory/redact") {
      res.end(
        JSON.stringify({
          status: "redacted",
          redacted: true,
          redacted_text: "[REDACTED:SECRET]",
          redacted_count: 1,
        })
      );
    } else if (req.method === "POST" && req.url === "/v1/memory/purge") {
      res.end(
        JSON.stringify({
          status: "purged",
          purged_count: req.body.memory_ids.length,
          undo_token: "undo_tok_99",
        })
      );
    } else if (req.method === "POST" && req.url === "/v1/memory/undo") {
      res.end(JSON.stringify({ status: "restored", restored_count: 1, undo_token: req.body.undo_token }));
    } else if (req.method === "GET" && req.url === "/v1/agents/") {
      res.end(JSON.stringify({ agents: Array.from(agentMap.values()) }));
    } else if (req.method === "POST" && req.url === "/v1/agents/") {
      const rec = {
        agent_id: req.body.agent_id,
        access_mode: req.body.access_mode || "read_write",
        allow_write: (req.body.access_mode || "read_write") === "read_write",
        redact_policy: req.body.redact_policy || workspacePolicy.redact_policy,
        redact_scope: req.body.redact_scope || workspacePolicy.redact_scope,
      };
      agentMap.set(rec.agent_id, rec);
      res.end(JSON.stringify(rec));
    } else if (req.method === "DELETE" && req.url.startsWith("/v1/agents/")) {
      const aid = decodeURIComponent(req.url.slice("/v1/agents/".length).replace(/\/+$/, ""));
      agentMap.delete(aid);
      res.end(JSON.stringify({ deleted: true, agent_id: aid }));
    } else {
      res.end(JSON.stringify({ ok: true }));
    }
  });

  try {
    const admin = new MemoryClient({
      apiKey: "sml_admin_key",
      baseUrl: mock.baseUrl,
      redactPolicy: "gdpr,SECRET",
      redactScope: "memorize_and_recall",
    });
    assert.deepEqual(admin.redactPolicy, ["gdpr", "SECRET"]);

    const pol = await admin.getRedactionPolicy();
    assert.equal(pol.redact_policy, "soc2_coding");

    const updatedPol = await admin.update_redaction_policy({
      redact_policy: "enterprise_strict",
      redact_scope: "memorize_and_recall",
      access_mode: "read_write",
    });
    assert.equal(updatedPol.redact_policy, "enterprise_strict");

    await admin.agents.configure("support-bot", {
      access_mode: "read_only",
      redact_policy: ["SECRET", "PII"],
      redact_scope: "recall_only",
    });
    const listed = await admin.agents.list();
    assert.equal(listed.agents.length, 1);
    assert.equal(listed.agents[0].agent_id, "support-bot");

    const prev = await admin.previewRedaction("Token sk_live_999", { agent_id: "support-bot" });
    assert.equal(prev.redacted, true);
    assert.equal(prev.effective_access_mode, "read_only");

    const red = await admin.redact("Token sk_live_999", { dryRun: true });
    assert.equal(red.redacted, true);

    const purged = await admin.forget("mem_to_purge", { purge: true, reason: "GDPR erasure" });
    assert.equal(purged.status, "purged");
    assert.equal(purged.undo_token, "undo_tok_99");

    const restored = await admin.undo("undo_tok_99");
    assert.equal(restored.status, "restored");

    const readerBot = Memory.fromConfig({
      api_key: "sml_admin_key",
      base_url: mock.baseUrl,
      agent_id: "support-bot",
    });
    assert.equal(readerBot.agentId, "support-bot");
    await assert.rejects(
      async () => {
        await readerBot.add("Attempt unauthorized memory write");
      },
      (err) => {
        assert.ok(err instanceof SlashMLAPIError);
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /write denied/i);
        return true;
      }
    );

    const delAgent = await admin.agents.delete("support-bot");
    assert.equal(delAgent.deleted, true);
  } finally {
    await mock.close();
  }
});

test("Hook launcher, --hook-daemon keep-alive, async PostToolUse, 2>/dev/null skip, and omitted-invocationNum Stop retry", async () => {
  const cliPath = path.join(__dirname, "..", "bin", "cli.js");
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "slashml_daemon_test_"));
  const sockPath = path.join(tmpRoot, "d.sock");
  const tmpTelemetry = path.join(tmpRoot, "telemetry.json");
  const tmpHookState = path.join(tmpRoot, "state.json");
  const transcriptPath = path.join(tmpRoot, "transcript.jsonl");
  const http = require("node:http");

  const mock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "POST" && req.url === "/v1/memory/intervene") {
      const ev = req.body.hook_event_name;
      const blockedList = req.body.turn_blocked_memory_ids || [];
      if (ev === "Stop") {
        if (blockedList.includes("enforce-pnpm-lockfile")) {
          res.end(
            JSON.stringify({
              action: "SILENT",
              should_intervene: false,
              repeat_suppressed_memory_ids: ["enforce-pnpm-lockfile"],
              hook_output: {},
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            action: "BLOCK",
            should_intervene: true,
            intervention_severity: "BLOCK",
            intervention_message:
              "[MEMORY INTERVENTION]: (enforce-pnpm-lockfile, rule) Always use pnpm in this workspace",
            violated_memory_id: "enforce-pnpm-lockfile",
            violated_memory_ids: ["enforce-pnpm-lockfile"],
            hook_output: {
              decision: "continue",
              reason:
                "[MEMORY INTERVENTION]: (enforce-pnpm-lockfile, rule) Always use pnpm in this workspace",
            },
          })
        );
        return;
      }
      res.end(JSON.stringify({ action: "SILENT", should_intervene: false, hook_output: {} }));
      return;
    }
    res.end(JSON.stringify({ status: "ok" }));
  });

  function runCliHook(args, stdinObj, extraEnv = {}) {
    return new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [cliPath, "--hook", "--base-url", mock.baseUrl, "--api-key", "sml_live_daemon", ...args],
        {
          env: {
            ...process.env,
            HOME: tmpRoot,
            SLASHML_HOOK_SOCKET: sockPath,
            SLASHML_FORCE_HOOK_DAEMON: "1",
            SLASHML_TELEMETRY_PATH: tmpTelemetry,
            SLASHML_HOOK_STATE_PATH: tmpHookState,
            ...extraEnv,
          },
        }
      );
      let stdout = "";
      proc.stdout.on("data", (d) => (stdout += d.toString()));
      proc.on("error", reject);
      proc.on("close", () => resolve(JSON.parse(stdout.trim() || "{}")));
      proc.stdin.end(JSON.stringify(stdinObj));
    });
  }

  try {
    // 1. Auto-upgrade legacy `npx -y @slashml/memory --hook` in Claude settings to direct node launcher with 30s timeout
    const claudeDir = path.join(tmpRoot, ".claude");
    fs.mkdirSync(claudeDir, { recursive: true });
    fs.writeFileSync(
      path.join(claudeDir, "settings.json"),
      JSON.stringify({
        hooks: {
          UserPromptSubmit: [
            {
              hooks: [{ type: "command", command: "npx -y @slashml/memory --hook", timeout: 10 }],
            },
          ],
        },
      }),
      "utf8"
    );
    await new Promise((resolve, reject) => {
      const p = spawn(process.execPath, [cliPath, "--install-hooks"], {
        env: { ...process.env, HOME: tmpRoot, SLASHML_API_KEY: "sml_live_daemon" },
      });
      p.on("error", reject);
      p.on("close", () => resolve());
    });
    const launcherPath = path.join(tmpRoot, ".slashml", "bin", "slashml-hook.js");
    assert.ok(fs.existsSync(launcherPath), "Expected standalone launcher slashml-hook.js to be installed");
    const upgradedClaude = JSON.parse(fs.readFileSync(path.join(claudeDir, "settings.json"), "utf8"));
    const upgradedHook = upgradedClaude.hooks.UserPromptSubmit[0].hooks[0];
    assert.ok(!upgradedHook.command.includes("npx "), `Expected npx to be upgraded, got: ${upgradedHook.command}`);
    assert.ok(upgradedHook.command.includes("slashml-hook.js"), "Expected command to invoke slashml-hook.js");
    assert.equal(upgradedHook.timeout, 30);

    // 2. Read-only Bash commands with `2>/dev/null` and `2>&1` skip locally with zero HTTP calls
    const ro1 = await runCliHook([], {
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "ls -la /tmp 2>/dev/null" },
      session_id: "sess_d1",
    });
    const ro2 = await runCliHook([], {
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git status 2>&1" },
      session_id: "sess_d1",
    });
    assert.deepEqual(ro1, {});
    assert.deepEqual(ro2, {});
    const interveneReqsAfterRo = mock.requests.filter((r) => r.url === "/v1/memory/intervene");
    assert.equal(interveneReqsAfterRo.length, 0);

    // 3. Synchronous UserPromptSubmit spawns detached `--hook-daemon` on first call without blocking, then reuses sockPath
    await runCliHook(["--hook-event", "PreInvocation"], {
      conversationId: "conv_slug_1",
      transcriptPath,
      prompt: "Explain the layout of the project",
      invocationNum: 1,
    });
    for (let waitSock = 0; waitSock < 30 && !fs.existsSync(sockPath); waitSock++) {
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.ok(fs.existsSync(sockPath), "Expected hook daemon Unix socket to exist");

    // 4. Async PostToolUse enqueues onto daemon and delivers to mock server without blocking caller
    const postOut = await runCliHook([], {
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: "src/config.json", content: "{\"port\": 8080}" },
      session_id: "conv_slug_1",
    });
    assert.deepEqual(postOut, {});
    for (let waitIdx = 0; waitIdx < 30; waitIdx++) {
      if (mock.requests.some((r) => r.url === "/v1/memory/intervene" && r.body.hook_event_name === "PostToolUse")) {
        break;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.ok(
      mock.requests.some((r) => r.url === "/v1/memory/intervene" && r.body.hook_event_name === "PostToolUse"),
      "Expected async PostToolUse to reach server via hook daemon"
    );

    // 5. Stop blocks on slug ID -> PreInvocation without invocationNum preserves turn_blocked_memory_ids -> Stop retry suppresses
    fs.writeFileSync(
      transcriptPath,
      [
        JSON.stringify({ type: "USER_INPUT", content: "Install workspace packages" }),
        JSON.stringify({
          type: "SYSTEM",
          content:
            "[MEMORY INTERVENTION]: (enforce-pnpm-lockfile, rule) Always use pnpm in this workspace",
        }),
        JSON.stringify({ type: "PLANNER_RESPONSE", content: "Running yarn install in workspace" }),
      ].join("\n") + "\n",
      "utf8"
    );
    const stop1 = await runCliHook(["--hook-event", "Stop"], {
      conversationId: "conv_slug_1",
      transcriptPath,
    });
    assert.equal(stop1.decision, "continue");
    const stop1Req = mock.requests.filter((r) => r.url === "/v1/memory/intervene" && r.body.hook_event_name === "Stop").pop();
    assert.ok(
      (stop1Req.body.whispered_memory_ids || []).includes("enforce-pnpm-lockfile"),
      "Expected slug rule ID from [MEMORY INTERVENTION] header to be extracted into whispered_memory_ids"
    );

    // PreInvocation emitted on Stop retry without invocationNum
    await runCliHook(["--hook-event", "PreInvocation"], {
      conversationId: "conv_slug_1",
      transcriptPath,
      prompt: "[MEMORY INTERVENTION]: retry turn without invocationNum",
    });

    const stop2 = await runCliHook(["--hook-event", "Stop"], {
      conversationId: "conv_slug_1",
      transcriptPath,
    });
    assert.deepEqual(stop2, {});
    const stop2Req = mock.requests.filter((r) => r.url === "/v1/memory/intervene" && r.body.hook_event_name === "Stop").pop();
    assert.deepEqual(stop2Req.body.turn_blocked_memory_ids, ["enforce-pnpm-lockfile"]);
    assert.equal(stop2Req.body.stop_retry_count, 1);
  } finally {
    await new Promise((resolve) => {
      const req = http.request({ socketPath: sockPath, path: "/shutdown", method: "POST" }, () => resolve());
      req.on("error", () => resolve());
      req.end();
    });
    await mock.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Ellipsis Sandbox watch-sandbox: CLAUDE_CONFIG_DIR discovery, PostToolUse extraction, and ELLIPSIS_API_BASE_URL injection", async () => {
  const ellipsisMock = await createMockServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });

  const mock = await createMockServer((req, res) => {
    const body = req.body || {};
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.method === "GET" && req.url.startsWith("/v1/memories")) {
      res.end(
        JSON.stringify({
          results: [
            {
              id: "rule_billing_service",
              memory: "Never call gateway.refunds.create directly in src/routes; always use BillingService.createRefund.",
            },
          ],
        })
      );
      return;
    }
    if (req.method === "POST" && req.url === "/v1/memory/intervene") {
      if (body.hook_event_name === "PreToolUse" && String(body.text || "").includes("gateway.refunds.create")) {
        res.end(
          JSON.stringify({
            action: "BLOCK",
            should_intervene: true,
            should_write: false,
            intervention_severity: "BLOCK",
            violated_memory_ids: ["rule_billing_service"],
            intervention_message: "[MEMORY INTERVENTION]: Use BillingService.createRefund instead of gateway.refunds.create.",
          })
        );
        return;
      }
      if (
        body.hook_event_name === "PostToolUse" &&
        body.tool_response &&
        body.tool_response.exit_code === 0 &&
        String(body.tool_input?.command || "").includes("BILLING_LEDGER_MODE=strict")
      ) {
        res.end(
          JSON.stringify({
            action: "WRITE_ONLY",
            should_intervene: false,
            should_write: true,
            write_category: "RESOLUTION",
            write_novelty_action: "CREATED",
            written_memory_id: "case_ledger_mode",
            extracted_write_span: "When npm test fails with LEDGER_MODE error, run BILLING_LEDGER_MODE=strict npm test.",
          })
        );
        return;
      }
      res.end(
        JSON.stringify({
          action: "SILENT",
          should_intervene: false,
          should_write: false,
        })
      );
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "slashml-ellipsis-sandbox-"));
  const repoDir = path.join(tmpRoot, "ellipsis-memory-demo");
  const ccConfigDir = path.join(tmpRoot, "cc-config");
  const transcriptSubdir = path.join(ccConfigDir, "projects", "-sandbox");
  fs.mkdirSync(repoDir, { recursive: true });
  fs.mkdirSync(transcriptSubdir, { recursive: true });
  fs.writeFileSync(path.join(repoDir, "package.json"), '{"name":"ellipsis-memory-demo"}\n', "utf8");

  const transcriptPath = path.join(transcriptSubdir, "sess_ellipsis_e2e.jsonl");
  const entries = [
    {
      type: "api-request-blob",
      message: { role: "user", content: [{ type: "text", text: "INTERNAL_API_BLOB_DO_NOT_INGEST" }] },
    },
    {
      type: "user",
      isMeta: true,
      message: { role: "user", content: "META_PROMPT_DO_NOT_INGEST" },
    },
    {
      type: "user",
      message: { role: "user", content: "Run tests and implement the refund route." },
    },
    {
      type: "assistant",
      message: {
        role: "assistant",
        content: [
          { type: "tool_use", id: "toolu_mcp1", name: "mcp__ml-memory__get_memories", input: { limit: 3 } },
          { type: "tool_use", id: "toolu_bash_fail", name: "Bash", input: { command: "npm test" } },
        ],
      },
    },
    {
      type: "user",
      message: {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "toolu_mcp1", content: "[]", is_error: false },
          {
            type: "tool_result",
            tool_use_id: "toolu_bash_fail",
            content: "Error: LEDGER_MODE_UNSET: set BILLING_LEDGER_MODE=strict before running tests",
            is_error: true,
          },
        ],
      },
    },
    {
      type: "assistant",
      message: {
        role: "assistant",
        content: [
          { type: "tool_use", id: "toolu_bash_pass", name: "Bash", input: { command: "BILLING_LEDGER_MODE=strict npm test" } },
        ],
      },
    },
    {
      type: "user",
      message: {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "toolu_bash_pass", content: "", is_error: false },
        ],
      },
    },
    {
      type: "assistant",
      message: {
        role: "assistant",
        content: [
          {
            type: "tool_use",
            id: "toolu_write_bad",
            name: "Write",
            input: {
              file_path: "src/routes/refunds.mjs",
              content: "export async function refund(gateway) { return gateway.refunds.create({}); }",
            },
          },
        ],
      },
    },
  ];
  fs.writeFileSync(transcriptPath, entries.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8");

  const cliPath = path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js");
  try {
    const stdout = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [cliPath, "watch-sandbox", "--once", "--workspace", repoDir, "--json"],
        {
          env: {
            ...process.env,
            HOME: tmpRoot,
            CLAUDE_CONFIG_DIR: ccConfigDir,
            SLASHML_API_KEY: "sml_live_ellipsis_test",
            SLASHML_BASE_URL: mock.baseUrl,
            SLASHML_USER_ID: "ellipsis-demo-org",
            SLASHML_PROJECT_ID: "ellipsis-memory-demo",
            SLASHML_SANDBOX_OFFSETS_PATH: path.join(tmpRoot, "offsets.json"),
            SLASHML_SANDBOX_INTERVENTION_PATH: path.join(tmpRoot, "intervention.json"),
            SLASHML_TELEMETRY_PATH: path.join(tmpRoot, "telemetry.json"),
            ELLIPSIS_SESSION_ID: "session_test_12345",
            ELLIPSIS_API_TOKEN: "ell_tok_secret",
            ELLIPSIS_API_BASE_URL: ellipsisMock.baseUrl,
          },
        }
      );
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d.toString("utf8")));
      child.stderr.on("data", (d) => (err += d.toString("utf8")));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`exit ${code}: ${err}`));
        else resolve(out.trim());
      });
    });

    const scanRes = JSON.parse(stdout);
    assert.equal(scanRes.scanned_files, 1, "Expected auto-discovery of CLAUDE_CONFIG_DIR/projects transcript");
    assert.equal(scanRes.memories_assimilated, 1, "Expected compiled PostToolUse CI fix to count as assimilated");
    assert.equal(scanRes.interventions_triggered, 1, "Expected PreToolUse violation to trigger intervention");

    const interveneReqs = mock.requests.filter((r) => r.url === "/v1/memory/intervene");
    assert.equal(
      interveneReqs.some(
        (r) =>
          String(r.body.text || "").includes("INTERNAL_API_BLOB_DO_NOT_INGEST") ||
          String(r.body.text || "").includes("META_PROMPT_DO_NOT_INGEST")
      ),
      false,
      "Expected Claude Code api-request-blob and isMeta entries to be ignored"
    );
    assert.equal(
      interveneReqs.some((r) => String(r.body.tool_name || "").startsWith("mcp__ml-memory__")),
      false,
      "Expected mcp__ml-memory__* tools to be skipped locally"
    );
    const postReqs = interveneReqs.filter((r) => r.body.hook_event_name === "PostToolUse");
    assert.equal(postReqs.length, 2, `Expected 2 PostToolUse events, got ${postReqs.length}`);
    assert.equal(postReqs[0].body.tool_response.exit_code, 1);
    assert.equal(postReqs[0].body.tool_response.is_error, true);
    assert.equal(postReqs[1].body.tool_response.exit_code, 0);
    assert.equal(postReqs[1].body.tool_response.is_error, false);

    assert.equal(ellipsisMock.requests.length, 1, "Expected 1 Ellipsis session message injection");
    assert.equal(ellipsisMock.requests[0].url, "/v1/sessions/session_test_12345/messages");
    assert.equal(ellipsisMock.requests[0].headers.authorization, "Bearer ell_tok_secret");
    assert.ok(ellipsisMock.requests[0].body.message.includes("BillingService.createRefund"));
    assert.ok(ellipsisMock.requests[0].body.idempotency_key.startsWith("slashml_"));

    // Verify `init --ellipsis --workspace <repoDir>` generates schema-valid Ellipsis configs
    const initOut = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [cliPath, "init", "--ellipsis", "--workspace", repoDir, "--json"],
        { env: { ...process.env, HOME: tmpRoot } }
      );
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d.toString("utf8")));
      child.stderr.on("data", (d) => (err += d.toString("utf8")));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`init --ellipsis exit ${code}: ${err}`));
        else resolve(out.trim());
      });
    });
    const initRes = JSON.parse(initOut);
    assert.equal(initRes.status, "initialized");
    assert.equal(initRes.target, "ellipsis");
    const envYaml = fs.readFileSync(path.join(repoDir, ".ellipsis", "environments", "slashml.yaml"), "utf8");
    const agentYaml = fs.readFileSync(path.join(repoDir, ".ellipsis", "agents", "slashml-pr-review.yaml"), "utf8");
    assert.ok(envYaml.includes("- name: SLASHML_API_KEY"));
    assert.ok(envYaml.includes("SLASHML_API_KEY: ${SLASHML_API_KEY}"));
    assert.ok(agentYaml.includes("on: [pushed]"));
  } finally {
    await ellipsisMock.close();
    await mock.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("Stateful Typed Decisions: MemoryClient.decide(), systemone(), and stdio MCP decide tool", async () => {
  const mock = await createMockServer((req, res) => {
    const body = req.body || {};
    res.setHeader("Content-Type", "application/json");
    if (req.method === "POST" && req.url === "/v1/decide") {
      res.end(
        JSON.stringify({
          decisions: [
            {
              id: "action",
              kind: "choice",
              probs: { approve: 0.05, block: 0.91, escalate: 0.04 },
              selected: "block",
              act_or_escalate: "act",
            },
          ],
          active_memory_ids: ["mem_freeze"],
          retrieved_memory_count: body.memory_scope ? body.memory_scope.top_k : 0,
          mode: body.memory_scope ? "stateful" : "stateless",
          latency_ms: 25.4,
        })
      );
      return;
    }
    if (req.method === "POST" && req.url === "/v1/systemone") {
      res.end(
        JSON.stringify({
          answers: {
            disposition: {
              type: "choice",
              choice: "approve",
              label: "approve",
              probabilities: { approve: 0.92, hold: 0.08 },
            },
          },
          active_memory_ids: ["mem_po_rule"],
          retrieved_memory_count: 3,
          mode: "stateful",
          latency_ms: 24.8,
        })
      );
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });

  try {
    const client = new MemoryClient({ apiKey: "sml_test_decide", baseUrl: mock.baseUrl });
    const dRes = await client.decide({
      state: { service: "payments-api", day: "Friday" },
      questions: [{ id: "action", kind: "choice", prompt: "Action?", options: ["approve", "block", "escalate"] }],
      memoryScope: { projectId: "payments-api", topK: 4, includeRules: true },
      escalateEntropyThreshold: 0.8,
    });
    assert.equal(dRes.mode, "stateful");
    assert.equal(dRes.decisions[0].selected, "block");
    assert.equal(mock.requests[0].url, "/v1/decide");
    assert.deepEqual(mock.requests[0].body.memory_scope, {
      project_id: "payments-api",
      top_k: 4,
      include_rules: true,
    });
    assert.equal(mock.requests[0].body.escalate_entropy_threshold, 0.8);

    const s1Res = await client.systemone({
      state: { invoice_id: "INV-1" },
      questions: { disposition: { type: "choice", criteria: { approve: "Pay", hold: "Hold" } } },
      memoryScope: { project_id: "ap", top_k: 3 },
    });
    assert.equal(s1Res.answers.disposition.choice, "approve");
    assert.equal(mock.requests[1].url, "/v1/systemone");

    // Verify both stdio MCP servers expose & execute the `decide` tool
    const mcpBins = [
      path.resolve(__dirname, "../bin/cli.js"),
      path.resolve(__dirname, "../../mcp/bin/slashml-mcp.js"),
    ];
    for (const binPath of mcpBins) {
      const child = spawn(process.execPath, [binPath, "--base-url", mock.baseUrl, "--api-key", "sml_test_decide"], {
        env: { ...process.env, SLASHML_DISABLE_AUTO_HOOKS: "1" },
      });
      const responses = [];
      await new Promise((resolve, reject) => {
        let buf = "";
        child.stdout.on("data", (chunk) => {
          buf += chunk.toString("utf8");
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            if (line.trim()) responses.push(JSON.parse(line));
          }
          if (responses.length >= 2) {
            child.kill();
            resolve();
          }
        });
        child.on("error", reject);
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) + "\n");
        child.stdin.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: {
              name: "decide",
              arguments: {
                state: { service: "payments-api" },
                questions: [{ id: "action", kind: "choice", options: ["approve", "block"] }],
                project_id: "payments-api",
                top_k: 5,
              },
            },
          }) + "\n"
        );
      });
      const toolNames = responses[0].result.tools.map((t) => t.name);
      assert.ok(toolNames.includes("decide"), `${binPath} must expose decide tool`);
      const callPayload = JSON.parse(responses[1].result.content[0].text);
      assert.equal(callPayload.decisions[0].selected, "block");
    }
  } finally {
    await mock.close();
  }
});
