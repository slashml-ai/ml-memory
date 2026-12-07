"""LangGraph Store, Checkpointer & Runtime Guardrail Integration for `/ ml` (`https://api.slashml.ai`)."""

from __future__ import annotations

import asyncio
import inspect
import json
from typing import Any

from slashml.client import AsyncMemoryClient, MemoryClient
from slashml.integrations.guard import _resolve_sync_client, guard_tools


class SlashMLLangGraphStore:
    """LangGraph-compatible cross-thread BaseStore backed by `/ ml` Cloud."""

    def __init__(
        self,
        *,
        client: MemoryClient | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        project_id: str | None = None,
        run_id: str | None = None,
        agent_id: str | None = None,
        redact_policy: str | list[str] | None = None,
        redact_scope: str | None = None,
    ) -> None:
        self.client = client or MemoryClient(
            api_key=api_key,
            base_url=base_url,
            project_id=project_id,
            run_id=run_id,
            agent_id=agent_id,
            redact_policy=redact_policy,
            redact_scope=redact_scope,
        )
        self.project_id = project_id if project_id is not None else self.client.project_id
        self.run_id = run_id if run_id is not None else self.client.run_id

    def put(self, namespace: tuple[str, ...], key: str, value: dict[str, Any]) -> dict[str, Any]:
        ns_str = "/".join(namespace)
        doc_id = f"{ns_str}::{key}"
        text = value.get("text") or json.dumps(value, sort_keys=True)
        return self.client.add(
            str(text),
            user_id=ns_str,
            run_id=self.run_id,
            memory_id=doc_id,
            metadata={"namespace": ns_str, "key": key, "value": value},
        )

    def get(self, namespace: tuple[str, ...], key: str) -> dict[str, Any] | None:
        ns_str = "/".join(namespace)
        doc_id = f"{ns_str}::{key}"
        return self.client.get(doc_id)

    def delete(self, namespace: tuple[str, ...], key: str) -> dict[str, Any]:
        ns_str = "/".join(namespace)
        doc_id = f"{ns_str}::{key}"
        return self.client.delete(doc_id)

    def search(
        self,
        namespace_prefix: tuple[str, ...],
        *,
        query: str = "",
        limit: int = 5,
        inherit_scopes: bool | None = None,
    ) -> list[dict[str, Any]]:
        ns_str = "/".join(namespace_prefix)
        if query:
            res = self.client.search(
                query,
                user_id=ns_str,
                run_id=self.run_id,
                project_id=self.project_id,
                inherit_scopes=inherit_scopes,
                limit=limit,
            )
        else:
            res = self.client.get_all(
                user_id=ns_str,
                run_id=self.run_id,
                project_id=self.project_id,
                inherit_scopes=inherit_scopes,
                limit=limit,
            )
        return list(res.get("results") or [])


class SlashMLLangGraphCheckpointer:
    """LangGraph-compatible state checkpointer backed by `/ ml` Cloud."""

    def __init__(
        self,
        *,
        client: MemoryClient | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        project_id: str | None = None,
        run_id: str | None = None,
        agent_id: str | None = None,
        redact_policy: str | list[str] | None = None,
        redact_scope: str | None = None,
    ) -> None:
        self.client = client or MemoryClient(
            api_key=api_key,
            base_url=base_url,
            project_id=project_id,
            run_id=run_id,
            agent_id=agent_id,
            redact_policy=redact_policy,
            redact_scope=redact_scope,
        )
        self.project_id = project_id if project_id is not None else self.client.project_id
        self.run_id = run_id if run_id is not None else self.client.run_id

    def put(self, thread_id: str, checkpoint_id: str, state: dict[str, Any]) -> dict[str, Any]:
        doc_id = f"ckpt::{thread_id}::{checkpoint_id}"
        return self.client.add(
            json.dumps(state, sort_keys=True),
            user_id=f"thread::{thread_id}",
            run_id=self.run_id,
            memory_id=doc_id,
            metadata={"thread_id": thread_id, "checkpoint_id": checkpoint_id},
        )

    def get(self, thread_id: str, checkpoint_id: str) -> dict[str, Any] | None:
        doc_id = f"ckpt::{thread_id}::{checkpoint_id}"
        return self.client.get(doc_id)


def _extract_tool_calls_from_message(msg: Any) -> list[dict[str, Any]]:
    if isinstance(msg, dict):
        raw_calls = msg.get("tool_calls") or []
    else:
        raw_calls = getattr(msg, "tool_calls", None) or []
    normalized: list[dict[str, Any]] = []
    for idx, tc in enumerate(raw_calls):
        if isinstance(tc, dict):
            fn = tc.get("function") if isinstance(tc.get("function"), dict) else {}
            name = tc.get("name") or fn.get("name") or ""
            raw_args = tc.get("args") if "args" in tc else fn.get("arguments", {})
            call_id = tc.get("id") or f"call_{idx}"
        else:
            name = getattr(tc, "name", "")
            raw_args = getattr(tc, "args", {})
            call_id = getattr(tc, "id", f"call_{idx}")
        if isinstance(raw_args, str):
            try:
                args = json.loads(raw_args)
            except Exception:
                args = {"input": raw_args}
        elif isinstance(raw_args, dict):
            args = dict(raw_args)
        else:
            args = {"input": raw_args}
        normalized.append({"id": str(call_id), "name": str(name), "args": args})
    return normalized


class SlashMLGuardedToolNode:
    """Drop-in LangGraph `ToolNode` replacement enforcing `/ ml` `PreToolUse` guardrails + redaction."""

    def __init__(
        self,
        tools: list[Any] | dict[str, Any],
        *,
        client: MemoryClient | AsyncMemoryClient | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        user_id: str = "default",
        project_id: str | None = None,
        run_id: str | None = None,
        caller_agent_id: str | None = None,
        redact_outputs: bool = True,
        redact_policy: str | list[str] | None = None,
        on_block: str = "return_error",
        fail_mode: str = "open",
    ) -> None:
        self.client = _resolve_sync_client(
            client,
            api_key=api_key,
            base_url=base_url,
            project_id=project_id,
            run_id=run_id,
            agent_id=caller_agent_id,
            redact_policy=redact_policy,
        )
        wrapped = guard_tools(
            tools,
            client=self.client,
            on_block=on_block,
            fail_mode=fail_mode,
            redact_outputs=redact_outputs,
            redact_policy=redact_policy,
            user_id=user_id,
            project_id=project_id,
            run_id=run_id,
            caller_agent_id=caller_agent_id,
        )
        if isinstance(wrapped, dict):
            self.tools_by_name: dict[str, Any] = dict(wrapped)
            self.tools: list[Any] = list(wrapped.values())
        else:
            self.tools = list(wrapped)
            self.tools_by_name = {
                str(getattr(t, "name", None) or getattr(t, "__name__", f"tool_{i}")): t
                for i, t in enumerate(self.tools)
            }

    def _execute_one_sync(self, call: dict[str, Any]) -> dict[str, Any]:
        name = call["name"]
        args = call["args"]
        call_id = call["id"]
        tool = self.tools_by_name.get(name)
        if tool is None:
            content = f"Error: unknown tool '{name}'"
        elif hasattr(tool, "invoke"):
            content = tool.invoke(args)
        else:
            content = tool(**args) if isinstance(args, dict) else tool(args)
        if not isinstance(content, str):
            content = json.dumps(content, default=str)
        return {
            "role": "tool",
            "name": name,
            "tool_call_id": call_id,
            "content": content,
        }

    async def _execute_one_async(self, call: dict[str, Any]) -> dict[str, Any]:
        name = call["name"]
        args = call["args"]
        call_id = call["id"]
        tool = self.tools_by_name.get(name)
        if tool is None:
            content: Any = f"Error: unknown tool '{name}'"
        elif hasattr(tool, "ainvoke"):
            content = await tool.ainvoke(args)
        elif inspect.iscoroutinefunction(tool):
            content = await (tool(**args) if isinstance(args, dict) else tool(args))
        else:
            content = await asyncio.to_thread(
                lambda: tool(**args) if isinstance(args, dict) else tool(args)
            )
        if not isinstance(content, str):
            content = json.dumps(content, default=str)
        return {
            "role": "tool",
            "name": name,
            "tool_call_id": call_id,
            "content": content,
        }

    def invoke(self, state: dict[str, Any], config: dict[str, Any] | None = None) -> dict[str, Any]:
        del config
        messages = list(state.get("messages") or [])
        if not messages:
            return {"messages": []}
        calls = _extract_tool_calls_from_message(messages[-1])
        out_messages = [self._execute_one_sync(tc) for tc in calls]
        return {"messages": out_messages}

    async def ainvoke(
        self,
        state: dict[str, Any],
        config: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        del config
        messages = list(state.get("messages") or [])
        if not messages:
            return {"messages": []}
        calls = _extract_tool_calls_from_message(messages[-1])
        out_messages = [await self._execute_one_async(tc) for tc in calls]
        return {"messages": out_messages}

    def __call__(self, state: dict[str, Any], config: dict[str, Any] | None = None) -> dict[str, Any]:
        return self.invoke(state, config=config)


class SlashMLPromptHook:
    """LangGraph `pre_model_hook` / prompt hydrator injecting hierarchical `/ ml` rules & run context."""

    def __init__(
        self,
        *,
        client: MemoryClient | AsyncMemoryClient | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        user_id: str = "default",
        project_id: str | None = None,
        run_id: str | None = None,
        caller_agent_id: str | None = None,
        top_k: int = 5,
    ) -> None:
        self.client = _resolve_sync_client(
            client,
            api_key=api_key,
            base_url=base_url,
            project_id=project_id,
            run_id=run_id,
            agent_id=caller_agent_id,
        )
        self.user_id = user_id
        self.project_id = project_id if project_id is not None else self.client.project_id
        self.run_id = run_id if run_id is not None else self.client.run_id
        self.caller_agent_id = caller_agent_id
        self.top_k = top_k

    def __call__(self, state: dict[str, Any]) -> dict[str, Any]:
        messages = list(state.get("messages") or [])
        latest_prompt = ""
        for msg in reversed(messages):
            role = msg.get("role") if isinstance(msg, dict) else getattr(msg, "role", "")
            content = msg.get("content") if isinstance(msg, dict) else getattr(msg, "content", "")
            if str(role) in ("user", "human", "") and content:
                latest_prompt = str(content)
                break
        res = self.client.intervene(
            latest_prompt or "active session rules",
            hook_event_name="UserPromptSubmit",
            user_id=self.user_id,
            project_id=self.project_id,
            run_id=self.run_id,
            inherit_scopes=True,
            commit_writes=False,
            top_k=self.top_k,
            caller_agent_id=self.caller_agent_id,
        )
        whisper = str(res.get("intervention_message") or res.get("whisper") or "").strip()
        if not whisper:
            hook_env = res.get("hook_output") if isinstance(res.get("hook_output"), dict) else res
            hook_out = hook_env.get("hookSpecificOutput") if isinstance(hook_env, dict) else None
            if isinstance(hook_out, dict):
                whisper = str(hook_out.get("additionalContext") or "").strip()
        if not whisper:
            return {"messages": messages}
        injected = [{"role": "system", "content": whisper}, *messages]
        return {"messages": injected, "llm_input_messages": injected}
