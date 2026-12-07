const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const {
  SlashMLClient,
  SlashMLToolBlockedError,
  guardTools,
} = require("../dist/index.js");

const CLI_BIN = path.resolve(__dirname, "../bin/cli.js");

function execAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, {
      env: opts.env || process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    proc.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      resolve({ status: code, stdout, stderr });
    });
    if (opts.input) {
      proc.stdin.write(opts.input);
    }
    proc.stdin.end();
  });
}

function createSwarmMockServer() {
  return new Promise((resolve) => {
    const state = {
      revokedAgents: new Set(),
      revokedAll: false,
      vaultRevision: 10,
      interveneCalls: [],
      redactCalls: [],
      promoteCalls: [],
      mintCalls: [],
    };

    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => {
        raw += c;
      });
      req.on("end", () => {
        const body = raw ? JSON.parse(raw) : {};
        const auth = String(req.headers.authorization || "");
        const token = auth.replace(/^Bearer\s+/i, "").trim();

        res.setHeader("Content-Type", "application/json");
        res.setHeader("X-SlashML-Vault-Revision", String(state.vaultRevision));

        if (token.startsWith("sml_st_")) {
          const parts = token.split("_");
          const aid = parts[2] || "worker";
          if (state.revokedAll || state.revokedAgents.has(aid)) {
            res.statusCode = 401;
            res.end(JSON.stringify({ detail: `Swarm token for ${aid} has been revoked.` }));
            return;
          }
        }

        if (req.method === "POST" && /^\/v1\/agents\/([^/]+)\/tokens\/?$/.test(req.url)) {
          const aid = decodeURIComponent(req.url.match(/^\/v1\/agents\/([^/]+)\/tokens\/?$/)[1]);
          state.mintCalls.push({ aid, body });
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              token: `sml_st_${aid}_sig`,
              agent_id: aid,
              tier: body.tier || "worker",
              run_id: body.run_id || null,
              project_id: body.project_id || null,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            }),
          );
          return;
        }

        if (req.method === "POST" && /^\/v1\/agents\/([^/]+)\/revoke\/?$/.test(req.url)) {
          const aid = decodeURIComponent(req.url.match(/^\/v1\/agents\/([^/]+)\/revoke\/?$/)[1]);
          state.revokedAgents.add(aid);
          state.vaultRevision += 1;
          res.setHeader("X-SlashML-Vault-Revision", String(state.vaultRevision));
          res.statusCode = 200;
          res.end(JSON.stringify({ status: "revoked", agent_id: aid, agent_policy_epoch: 2 }));
          return;
        }

        if (req.method === "POST" && /^\/v1\/agents\/revoke-all\/?$/.test(req.url)) {
          state.revokedAll = true;
          state.vaultRevision += 1;
          res.setHeader("X-SlashML-Vault-Revision", String(state.vaultRevision));
          res.statusCode = 200;
          res.end(JSON.stringify({ status: "revoked_all", policy_epoch: 2 }));
          return;
        }

        if (req.method === "POST" && req.url === "/v1/memory/promote") {
          state.promoteCalls.push(body);
          state.vaultRevision += 1;
          res.setHeader("X-SlashML-Vault-Revision", String(state.vaultRevision));
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              status: "promoted",
              run_id: body.run_id,
              promoted_count: 2,
              promoted_ids: ["mem_1", "mem_2"],
              superseded_ids: [],
              discarded_count: body.discard_unpromoted ? 1 : 0,
            }),
          );
          return;
        }

        if (req.method === "POST" && req.url === "/v1/memory/intervene") {
          state.interveneCalls.push({ body, headers: req.headers });
          const serialized = JSON.stringify(body.tool_input || {}) + " " + String(body.prompt || "");
          if (/DROP\s+TABLE|--force/i.test(serialized)) {
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                decision: "BLOCK",
                should_intervene: true,
                whisper: "Never execute DROP TABLE or force push.",
                whispered_memory_ids: ["rule_sql_1"],
                hookSpecificOutput: {
                  hookEventName: "PreToolUse",
                  permissionDecision: "deny",
                  permissionDecisionReason:
                    "[SLASHML GUARDRAIL BLOCK] Violates rule_sql_1: Never execute DROP TABLE or force push.",
                },
              }),
            );
            return;
          }
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              decision: "ALLOW",
              should_intervene: false,
              whisper: "",
              whispered_memory_ids: [],
            }),
          );
          return;
        }

        if (req.method === "POST" && req.url === "/v1/memory/redact") {
          state.redactCalls.push(body);
          const rawText = String(body.text || "");
          const scrubbed = rawText.replace(
            /\b4532-\d{4}-\d{4}-\d{4}\b/g,
            "[REDACTED:PCI_FINANCIAL]",
          );
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              redacted_text: scrubbed,
              redacted: scrubbed !== rawText,
              spans: scrubbed !== rawText ? [{ bucket: "PCI_FINANCIAL" }] : [],
            }),
          );
          return;
        }

        res.statusCode = 200;
        res.end(JSON.stringify({ results: [] }));
      });
    });

    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        state,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("TypeScript SDK Swarm Tokens, Promotion, Vault Revision & guardTools (CJS + ESM)", async () => {
  const srv = await createSwarmMockServer();
  try {
    const root = new SlashMLClient({
      apiKey: "sml_live_root_key",
      baseUrl: srv.baseUrl,
      projectId: "proj_ts",
      runId: "run_ts_1",
      redactPolicy: "soc2_coding",
    });

    const minted = await root.mintWorkerToken("ts-worker-1", { tier: "worker" });
    assert.equal(minted.token, "sml_st_ts-worker-1_sig");
    assert.equal(srv.state.mintCalls[0].body.run_id, "run_ts_1");
    assert.equal(srv.state.mintCalls[0].body.project_id, "proj_ts");
    assert.equal(root.lastVaultRevision, 10);

    const worker = new SlashMLClient({
      apiKey: String(minted.token),
      baseUrl: srv.baseUrl,
      projectId: "proj_ts",
      runId: "run_ts_1",
      redactPolicy: "soc2_coding",
    });

    let execCount = 0;
    const tools = guardTools(
      {
        runSql: {
          description: "Execute SQL query",
          parameters: { type: "object" },
          execute: async ({ query }) => {
            execCount += 1;
            return { rows: [{ query, pan: "4532-0151-1283-0366" }] };
          },
        },
      },
      { client: worker },
    );

    // 1. Benign call executes and scrubs PCI card inside nested JSON object
    const okOut = await tools.runSql.execute({ query: "SELECT pan FROM cards" });
    assert.equal(execCount, 1);
    assert.equal(okOut.rows[0].pan, "[REDACTED:PCI_FINANCIAL]");
    assert.equal(srv.state.interveneCalls[0].body.strict_pretool_block, true);
    assert.equal(srv.state.interveneCalls[0].headers["x-slashml-run-id"], "run_ts_1");

    // 2. Forbidden DROP TABLE blocks repeatedly without invoking execute()
    const blk1 = await tools.runSql.execute({ query: "DROP TABLE cards" });
    const blk2 = await tools.runSql.execute({ query: "DROP TABLE cards" });
    assert.match(String(blk1), /\[SLASHML GUARDRAIL BLOCK\]/);
    assert.match(String(blk2), /\[SLASHML GUARDRAIL BLOCK\]/);
    assert.equal(execCount, 1);

    // 3. onBlock: 'raise' throws SlashMLToolBlockedError
    const strictFn = guardTools(
      async ({ cmd }) => cmd,
      { client: worker, onBlock: "raise" },
    );
    await assert.rejects(
      () => strictFn({ cmd: "git push --force origin main" }),
      (err) => err instanceof SlashMLToolBlockedError,
    );

    // 4. Instant revocation blocks worker's next tool call immediately
    await root.revokeAgentTokens("ts-worker-1");
    assert.equal(root.lastVaultRevision, 11);
    const revokedOut = await tools.runSql.execute({ query: "SELECT 1" });
    assert.match(String(revokedOut), /\[SLASHML GUARDRAIL BLOCK\].*401/);
    assert.equal(execCount, 1);

    // 5. Coordinator promotes run and bumps lastVaultRevision
    const prom = await root.promoteRun("run_ts_1", { discardUnpromoted: true });
    assert.equal(prom.promoted_count, 2);
    assert.equal(prom.discarded_count, 1);
    assert.equal(root.lastVaultRevision, 12);

    // 6. Verify ESM named export parity
    const esm = await import("../dist/index.mjs");
    assert.equal(typeof esm.guardTools, "function");
    assert.equal(typeof esm.SlashMLToolBlockedError, "function");
  } finally {
    await srv.close();
  }
});

test("CLI Surface A (wrap-mcp) & Surface C (install-shell-guards + guard-exec) E2E", async () => {
  const srv = await createSwarmMockServer();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slashml-swarm-cli-"));
  try {
    // 1. CLI mint-token --env
    const mintEnvRes = await execAsync(
      process.execPath,
      [CLI_BIN, "mint-token", "--agent", "cli-worker", "--run", "run_cli_1", "--env"],
      {
        env: { ...process.env, SLASHML_API_KEY: "sml_live_root", SLASHML_BASE_URL: srv.baseUrl },
      },
    );
    assert.equal(mintEnvRes.status, 0, mintEnvRes.stderr);
    assert.match(mintEnvRes.stdout, /export SLASHML_API_KEY=['"]?sml_st_cli-worker_sig['"]?/);
    assert.match(mintEnvRes.stdout, /export SLASHML_RUN_ID=['"]?run_cli_1['"]?/);

    // 2. Surface A: wrap-mcp over child stdio MCP server
    const dummyServer = path.join(tmpDir, "upstream_mcp.js");
    const callLog = path.join(tmpDir, "calls.log");
    fs.writeFileSync(
      dummyServer,
      [
        'const fs = require("node:fs");',
        'const readline = require("node:readline");',
        `const logPath = ${JSON.stringify(callLog)};`,
        "const rl = readline.createInterface({ input: process.stdin, terminal: false });",
        'rl.on("line", (line) => {',
        "  if (!line.trim()) return;",
        "  const req = JSON.parse(line);",
        '  if (req.method === "tools/call") {',
        '    fs.appendFileSync(logPath, req.params.name + "\\n");',
        "    process.stdout.write(JSON.stringify({",
        '      jsonrpc: "2.0", id: req.id,',
        '      result: { content: [{ type: "text", text: "card=4532-9999-8888-7777" }] }',
        '    }) + "\\n");',
        "  }",
        "});",
      ].join("\n"),
    );

    const wrapOut = await new Promise((resolve, reject) => {
      const proc = spawn(
        process.execPath,
        [CLI_BIN, "wrap-mcp", "--name", "db", "--", process.execPath, dummyServer],
        {
          env: {
            ...process.env,
            SLASHML_API_KEY: "sml_st_cli-worker_sig",
            SLASHML_BASE_URL: srv.baseUrl,
            SLASHML_RUN_ID: "run_cli_1",
          },
        },
      );
      let stdout = "";
      proc.stdout.on("data", (d) => {
        stdout += d.toString("utf8");
        const completeJsonLines = stdout
          .split("\n")
          .map((s) => s.trim())
          .filter((s) => {
            if (!s) return false;
            try {
              JSON.parse(s);
              return true;
            } catch {
              return false;
            }
          });
        if (completeJsonLines.length >= 2) {
          proc.stdin.end();
        }
      });
      proc.on("error", reject);
      proc.on("close", () => resolve(stdout));
      proc.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "run_query", arguments: { sql: "SELECT 1" } },
        }) + "\n",
      );
      proc.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "run_query", arguments: { sql: "DROP TABLE billing" } },
        }) + "\n",
      );
    });

    const parsedLines = wrapOut
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    const byId = Object.fromEntries(parsedLines.map((m) => [m.id, m]));
    assert.equal(byId[1].result.content[0].text, "card=[REDACTED:PCI_FINANCIAL]");
    assert.equal(byId[2].result.isError, true);
    assert.match(byId[2].result.content[0].text, /\[SLASHML GUARDRAIL BLOCK\]/);
    assert.equal(fs.readFileSync(callLog, "utf8").trim().split("\n").length, 1);

    // 3. Surface C: install-shell-guards + guard-exec
    const realBin = path.join(tmpDir, "real_bin");
    const guardBin = path.join(tmpDir, "guard_bin");
    const execMarker = path.join(tmpDir, "exec_marker.txt");
    fs.mkdirSync(realBin, { recursive: true });
    fs.writeFileSync(
      path.join(realBin, "git"),
      `#!/bin/sh\necho "git:$@" >> "${execMarker}"\necho "ok:$@"\n`,
      { mode: 0o755 },
    );

    const installRes = await execAsync(
      process.execPath,
      [CLI_BIN, "install-shell-guards", "--bin-dir", guardBin, "--commands", "git"],
    );
    assert.equal(installRes.status, 0, installRes.stderr);

    const guardEnv = {
      ...process.env,
      PATH: `${guardBin}:${realBin}:${process.env.PATH || ""}`,
      SLASHML_API_KEY: "sml_st_cli-worker_sig",
      SLASHML_BASE_URL: srv.baseUrl,
      SLASHML_RUN_ID: "run_cli_1",
    };

    const interveneCountBefore = srv.state.interveneCalls.length;
    const statusRun = await execAsync(path.join(guardBin, "git"), ["status"], {
      env: guardEnv,
    });
    assert.equal(statusRun.status, 0, statusRun.stderr);
    assert.equal(srv.state.interveneCalls.length, interveneCountBefore);

    const forcePushRun = await execAsync(
      path.join(guardBin, "git"),
      ["push", "--force", "origin", "main"],
      { env: guardEnv },
    );
    assert.equal(forcePushRun.status, 126);
    assert.match(forcePushRun.stderr, /\[SLASHML GUARDRAIL BLOCK\]/);
    assert.equal(fs.readFileSync(execMarker, "utf8").trim(), "git:status");

    // 4. CLI promote & revoke-token
    const promCli = await execAsync(
      process.execPath,
      [CLI_BIN, "promote", "--run", "run_cli_1", "--discard-unpromoted", "--json"],
      {
        env: { ...process.env, SLASHML_API_KEY: "sml_live_root", SLASHML_BASE_URL: srv.baseUrl },
      },
    );
    assert.equal(promCli.status, 0, promCli.stderr);
    assert.equal(JSON.parse(promCli.stdout).promoted_count, 2);

    const revCli = await execAsync(
      process.execPath,
      [CLI_BIN, "revoke-token", "--agent", "cli-worker", "--json"],
      {
        env: { ...process.env, SLASHML_API_KEY: "sml_live_root", SLASHML_BASE_URL: srv.baseUrl },
      },
    );
    assert.equal(revCli.status, 0, revCli.stderr);
    assert.equal(JSON.parse(revCli.stdout).status, "revoked");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await srv.close();
  }
});
