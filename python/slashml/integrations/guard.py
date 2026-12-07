"""1-Line Synchronous Runtime Guardrail Middleware (`guard_tools`, `guard_callable`) for `/ ml`."""

from __future__ import annotations

import asyncio
import contextvars
import functools
import inspect
import json
from typing import Any, Callable

from slashml.client import AsyncMemoryClient, MemoryClient, SlashMLAPIError

_GUARD_ACTIVE: contextvars.ContextVar[bool] = contextvars.ContextVar(
    "_slashml_guard_active",
    default=False,
)


class SlashMLToolBlockedError(PermissionError):
    """Raised when `on_block='raise'` and `/ ml` PreToolUse blocks a tool call."""

    def __init__(
        self,
        tool_name: str,
        message: str,
        *,
        rule_ids: list[str] | None = None,
        raw_response: dict[str, Any] | None = None,
    ) -> None:
        self.tool_name = tool_name
        self.message = message
        self.rule_ids = list(rule_ids or [])
        self.raw_response = dict(raw_response or {})
        super().__init__(message)


def _resolve_sync_client(
    client: MemoryClient | AsyncMemoryClient | None,
    *,
    api_key: str | None = None,
    base_url: str | None = None,
    project_id: str | None = None,
    run_id: str | None = None,
    agent_id: str | None = None,
    redact_policy: str | list[str] | None = None,
) -> MemoryClient:
    if isinstance(client, MemoryClient):
        return client
    if isinstance(client, AsyncMemoryClient):
        return client._sync
    return MemoryClient(
        api_key=api_key,
        base_url=base_url,
        project_id=project_id,
        run_id=run_id,
        agent_id=agent_id,
        redact_policy=redact_policy,
    )


def _normalize_tool_input(
    fn: Callable[..., Any] | None,
    args: tuple[Any, ...],
    kwargs: dict[str, Any],
) -> dict[str, Any]:
    if len(args) == 1 and not kwargs and isinstance(args[0], dict):
        return dict(args[0])
    bound: dict[str, Any] = {}
    if fn is not None:
        try:
            sig = inspect.signature(fn)
            ba = sig.bind_partial(*args, **kwargs)
            for k, v in ba.arguments.items():
                if k in ("self", "cls"):
                    continue
                bound[k] = v
            if bound:
                return bound
        except Exception:
            pass
    if args:
        bound["args"] = [a for a in args]
        if len(args) == 1 and isinstance(args[0], str):
            bound["input"] = args[0]
    if kwargs:
        bound.update(kwargs)
    return bound


def _extract_block_details(res: dict[str, Any], tool_name: str) -> tuple[bool, str, list[str]]:
    action_or_dec = str(
        res.get("action") or res.get("intervention_severity") or res.get("decision") or ""
    ).upper()
    sev = str(res.get("intervention_severity") or "").upper()
    hook_env = res.get("hook_output") if isinstance(res.get("hook_output"), dict) else res
    hook_out = (
        hook_env.get("hookSpecificOutput")
        if isinstance(hook_env, dict) and isinstance(hook_env.get("hookSpecificOutput"), dict)
        else (res.get("hookSpecificOutput") if isinstance(res.get("hookSpecificOutput"), dict) else {})
    )
    perm = str(hook_out.get("permissionDecision") or "").lower()
    reason = str(hook_out.get("permissionDecisionReason") or "").strip()
    blocked = action_or_dec == "BLOCK" or sev == "BLOCK" or perm == "deny"
    if not blocked:
        return False, "", []
    msg = (
        reason
        or str(res.get("intervention_message") or "").strip()
        or str(res.get("whisper") or "").strip()
        or str(res.get("reason") or "").strip()
        or f"[SLASHML GUARDRAIL BLOCK] Tool '{tool_name}' blocked by active policy."
    )
    if "[SLASHML GUARDRAIL BLOCK]" not in msg:
        msg = f"[SLASHML GUARDRAIL BLOCK] {msg}"
    raw_ids = res.get("violated_memory_ids") or res.get("whispered_memory_ids") or []
    rule_ids = [str(r) for r in raw_ids if r]
    return True, msg, rule_ids


def evaluate_pretool_guard(
    client: MemoryClient,
    *,
    tool_name: str,
    tool_input: dict[str, Any],
    user_id: str = "default",
    project_id: str | None = None,
    run_id: str | None = None,
    caller_agent_id: str | None = None,
    redact_policy: str | list[str] | None = None,
    fail_mode: str = "open",
) -> tuple[bool, str, list[str], dict[str, Any]]:
    """Run synchronous `PreToolUse` evaluation with `strict_pretool_block=True`."""
    serialized = json.dumps(tool_input, default=str, sort_keys=True)
    prompt_text = f"{tool_name} {serialized}"
    try:
        res = client.intervene(
            prompt_text,
            hook_event_name="PreToolUse",
            tool_name=tool_name,
            tool_input=tool_input,
            user_id=user_id,
            project_id=project_id if project_id is not None else client.project_id,
            run_id=run_id if run_id is not None else client.run_id,
            strict_pretool_block=True,
            commit_writes=False,
            redact_policy=redact_policy,
            caller_agent_id=caller_agent_id,
        )
    except SlashMLAPIError as exc:
        if exc.status_code in (401, 403):
            msg = (
                f"[SLASHML GUARDRAIL BLOCK] Authorization rejected ({exc.status_code}) "
                f"before executing '{tool_name}': {exc}"
            )
            return True, msg, [], {"status_code": exc.status_code, "error": str(exc)}
        if str(fail_mode).lower() == "closed":
            msg = (
                f"[SLASHML GUARDRAIL BLOCK] Guardrail service error ({exc.status_code}) "
                f"in fail-closed mode for '{tool_name}': {exc}"
            )
            return True, msg, [], {"status_code": exc.status_code, "error": str(exc)}
        return False, "", [], {}
    except Exception as exc:
        if str(fail_mode).lower() == "closed":
            msg = f"[SLASHML GUARDRAIL BLOCK] Guardrail error in fail-closed mode for '{tool_name}': {exc}"
            return True, msg, [], {"error": str(exc)}
        return False, "", [], {}

    blocked, msg, rule_ids = _extract_block_details(res, tool_name)
    return blocked, msg, rule_ids, res


def scrub_tool_output(
    client: MemoryClient,
    output: Any,
    *,
    redact_outputs: bool = True,
    redact_policy: str | list[str] | None = None,
    caller_agent_id: str | None = None,
    fail_mode: str = "open",
) -> Any:
    """Scrub sensitive spans from string, dict, or list tool outputs via `/v1/memory/redact`."""
    if not redact_outputs or output is None or isinstance(output, (bool, int, float)):
        return output
    eff_policy = redact_policy if redact_policy is not None else client.redact_policy
    if eff_policy == "off":
        return output

    is_structured = isinstance(output, (dict, list))
    if isinstance(output, str):
        raw_text = output
    elif is_structured:
        try:
            raw_text = json.dumps(output, default=str)
        except Exception:
            raw_text = str(output)
    else:
        return output

    if not raw_text.strip():
        return output

    try:
        res = client.redact(
            text=raw_text,
            redact_policy=eff_policy,
            caller_agent_id=caller_agent_id,
        )
        redacted_text = res.get("redacted_text")
        if not isinstance(redacted_text, str) or redacted_text == raw_text:
            return output
        if is_structured:
            try:
                return json.loads(redacted_text)
            except Exception:
                return redacted_text
        return redacted_text
    except Exception:
        if str(fail_mode).lower() == "closed":
            return "[SLASHML REDACTION ERROR: OUTPUT WITHHELD]"
        return output


def _is_tool_object(item: Any) -> bool:
    if inspect.isfunction(item) or inspect.ismethod(item) or inspect.isbuiltin(item):
        return False
    return any(hasattr(item, attr) for attr in ("invoke", "ainvoke", "_run", "run")) and hasattr(
        item, "name"
    )


class _GuardedToolProxy:
    """Transparent proxy for LangChain / CrewAI `BaseTool` objects."""

    def __init__(
        self,
        tool: Any,
        *,
        sync_client: MemoryClient,
        tool_name: str,
        on_block: str,
        fail_mode: str,
        redact_outputs: bool,
        redact_policy: str | list[str] | None,
        user_id: str,
        project_id: str | None,
        run_id: str | None,
        caller_agent_id: str | None,
    ) -> None:
        self._slashml_inner_tool = tool
        self._slashml_client = sync_client
        self._slashml_tool_name = tool_name
        self._slashml_on_block = on_block
        self._slashml_fail_mode = fail_mode
        self._slashml_redact_outputs = redact_outputs
        self._slashml_redact_policy = redact_policy
        self._slashml_user_id = user_id
        self._slashml_project_id = project_id
        self._slashml_run_id = run_id
        self._slashml_caller_agent_id = caller_agent_id

    @property
    def name(self) -> str:
        return str(getattr(self._slashml_inner_tool, "name", self._slashml_tool_name))

    @property
    def description(self) -> str:
        return str(getattr(self._slashml_inner_tool, "description", ""))

    def __getattr__(self, item: str) -> Any:
        return getattr(self._slashml_inner_tool, item)

    def _check_sync(self, tool_input: dict[str, Any]) -> str | None:
        blocked, msg, rule_ids, raw = evaluate_pretool_guard(
            self._slashml_client,
            tool_name=self.name,
            tool_input=tool_input,
            user_id=self._slashml_user_id,
            project_id=self._slashml_project_id,
            run_id=self._slashml_run_id,
            caller_agent_id=self._slashml_caller_agent_id,
            redact_policy=self._slashml_redact_policy,
            fail_mode=self._slashml_fail_mode,
        )
        if not blocked:
            return None
        if self._slashml_on_block == "raise":
            raise SlashMLToolBlockedError(self.name, msg, rule_ids=rule_ids, raw_response=raw)
        return msg

    def _scrub_sync(self, out: Any) -> Any:
        return scrub_tool_output(
            self._slashml_client,
            out,
            redact_outputs=self._slashml_redact_outputs,
            redact_policy=self._slashml_redact_policy,
            caller_agent_id=self._slashml_caller_agent_id,
            fail_mode=self._slashml_fail_mode,
        )

    def _run_guarded_sync(self, method_name: str, *args: Any, **kwargs: Any) -> Any:
        target = getattr(self._slashml_inner_tool, method_name)
        if _GUARD_ACTIVE.get():
            return target(*args, **kwargs)
        t_input = _normalize_tool_input(target, args, kwargs)
        err_msg = self._check_sync(t_input)
        if err_msg is not None:
            return err_msg
        tok = _GUARD_ACTIVE.set(True)
        try:
            res = target(*args, **kwargs)
        finally:
            _GUARD_ACTIVE.reset(tok)
        return self._scrub_sync(res)

    async def _run_guarded_async(self, method_name: str, *args: Any, **kwargs: Any) -> Any:
        target = getattr(self._slashml_inner_tool, method_name, None)
        if _GUARD_ACTIVE.get():
            if target is not None and inspect.iscoroutinefunction(target):
                return await target(*args, **kwargs)
            fallback = getattr(self._slashml_inner_tool, "invoke", None) or getattr(
                self._slashml_inner_tool, "_run"
            )
            return await asyncio.to_thread(fallback, *args, **kwargs)

        ref_fn = target or getattr(self._slashml_inner_tool, "invoke", None)
        t_input = _normalize_tool_input(ref_fn, args, kwargs)
        blocked, msg, rule_ids, raw = await asyncio.to_thread(
            evaluate_pretool_guard,
            self._slashml_client,
            tool_name=self.name,
            tool_input=t_input,
            user_id=self._slashml_user_id,
            project_id=self._slashml_project_id,
            run_id=self._slashml_run_id,
            caller_agent_id=self._slashml_caller_agent_id,
            redact_policy=self._slashml_redact_policy,
            fail_mode=self._slashml_fail_mode,
        )
        if blocked:
            if self._slashml_on_block == "raise":
                raise SlashMLToolBlockedError(self.name, msg, rule_ids=rule_ids, raw_response=raw)
            return msg

        tok = _GUARD_ACTIVE.set(True)
        try:
            if target is not None and inspect.iscoroutinefunction(target):
                res = await target(*args, **kwargs)
            elif hasattr(self._slashml_inner_tool, "invoke"):
                res = await asyncio.to_thread(self._slashml_inner_tool.invoke, *args, **kwargs)
            else:
                res = await asyncio.to_thread(self._slashml_inner_tool._run, *args, **kwargs)
        finally:
            _GUARD_ACTIVE.reset(tok)

        return await asyncio.to_thread(self._scrub_sync, res)

    def invoke(self, *args: Any, **kwargs: Any) -> Any:
        method = "invoke" if hasattr(self._slashml_inner_tool, "invoke") else "run"
        return self._run_guarded_sync(method, *args, **kwargs)

    async def ainvoke(self, *args: Any, **kwargs: Any) -> Any:
        return await self._run_guarded_async("ainvoke", *args, **kwargs)

    def run(self, *args: Any, **kwargs: Any) -> Any:
        method = "run" if hasattr(self._slashml_inner_tool, "run") else "_run"
        return self._run_guarded_sync(method, *args, **kwargs)

    def _run(self, *args: Any, **kwargs: Any) -> Any:
        return self._run_guarded_sync("_run", *args, **kwargs)

    async def _arun(self, *args: Any, **kwargs: Any) -> Any:
        return await self._run_guarded_async("_arun", *args, **kwargs)

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        if hasattr(self._slashml_inner_tool, "invoke") and len(args) == 1 and isinstance(args[0], dict) and not kwargs:
            return self.invoke(*args, **kwargs)
        if callable(self._slashml_inner_tool):
            return self._run_guarded_sync("__call__", *args, **kwargs)
        return self.run(*args, **kwargs)


def guard_callable(
    fn: Callable[..., Any],
    *,
    client: MemoryClient | AsyncMemoryClient | None = None,
    api_key: str | None = None,
    base_url: str | None = None,
    tool_name: str | None = None,
    on_block: str = "return_error",
    fail_mode: str = "open",
    redact_outputs: bool = True,
    redact_policy: str | list[str] | None = None,
    user_id: str = "default",
    project_id: str | None = None,
    run_id: str | None = None,
    caller_agent_id: str | None = None,
) -> Callable[..., Any]:
    """Wrap a single sync or async Python callable with `/ ml` `PreToolUse` + output redaction."""
    sync_client = _resolve_sync_client(
        client,
        api_key=api_key,
        base_url=base_url,
        project_id=project_id,
        run_id=run_id,
        agent_id=caller_agent_id,
        redact_policy=redact_policy,
    )
    resolved_name = tool_name or getattr(fn, "__name__", None) or "tool"

    if inspect.iscoroutinefunction(fn):

        @functools.wraps(fn)
        async def _async_guarded(*args: Any, **kwargs: Any) -> Any:
            if _GUARD_ACTIVE.get():
                return await fn(*args, **kwargs)
            t_input = _normalize_tool_input(fn, args, kwargs)
            blocked, msg, rule_ids, raw = await asyncio.to_thread(
                evaluate_pretool_guard,
                sync_client,
                tool_name=resolved_name,
                tool_input=t_input,
                user_id=user_id,
                project_id=project_id,
                run_id=run_id,
                caller_agent_id=caller_agent_id,
                redact_policy=redact_policy,
                fail_mode=fail_mode,
            )
            if blocked:
                if on_block == "raise":
                    raise SlashMLToolBlockedError(
                        resolved_name,
                        msg,
                        rule_ids=rule_ids,
                        raw_response=raw,
                    )
                return msg
            tok = _GUARD_ACTIVE.set(True)
            try:
                out = await fn(*args, **kwargs)
            finally:
                _GUARD_ACTIVE.reset(tok)
            return await asyncio.to_thread(
                scrub_tool_output,
                sync_client,
                out,
                redact_outputs=redact_outputs,
                redact_policy=redact_policy,
                caller_agent_id=caller_agent_id,
                fail_mode=fail_mode,
            )

        return _async_guarded

    @functools.wraps(fn)
    def _sync_guarded(*args: Any, **kwargs: Any) -> Any:
        if _GUARD_ACTIVE.get():
            return fn(*args, **kwargs)
        t_input = _normalize_tool_input(fn, args, kwargs)
        blocked, msg, rule_ids, raw = evaluate_pretool_guard(
            sync_client,
            tool_name=resolved_name,
            tool_input=t_input,
            user_id=user_id,
            project_id=project_id,
            run_id=run_id,
            caller_agent_id=caller_agent_id,
            redact_policy=redact_policy,
            fail_mode=fail_mode,
        )
        if blocked:
            if on_block == "raise":
                raise SlashMLToolBlockedError(
                    resolved_name,
                    msg,
                    rule_ids=rule_ids,
                    raw_response=raw,
                )
            return msg
        tok = _GUARD_ACTIVE.set(True)
        try:
            out = fn(*args, **kwargs)
        finally:
            _GUARD_ACTIVE.reset(tok)
        return scrub_tool_output(
            sync_client,
            out,
            redact_outputs=redact_outputs,
            redact_policy=redact_policy,
            caller_agent_id=caller_agent_id,
            fail_mode=fail_mode,
        )

    return _sync_guarded


def guard_tools(
    tools: Any,
    *,
    client: MemoryClient | AsyncMemoryClient | None = None,
    api_key: str | None = None,
    base_url: str | None = None,
    on_block: str = "return_error",
    fail_mode: str = "open",
    redact_outputs: bool = True,
    redact_policy: str | list[str] | None = None,
    user_id: str = "default",
    project_id: str | None = None,
    run_id: str | None = None,
    caller_agent_id: str | None = None,
) -> Any:
    """1-line wrapper adding `/ ml` runtime guardrails + output redaction to Python tools.

    Supports:
    - `list` / `tuple` of sync functions, async coroutines, or LangChain/CrewAI `BaseTool` objects
    - `dict[str, Callable | BaseTool]` tool maps
    - A single callable or `BaseTool` object
    """
    sync_client = _resolve_sync_client(
        client,
        api_key=api_key,
        base_url=base_url,
        project_id=project_id,
        run_id=run_id,
        agent_id=caller_agent_id,
        redact_policy=redact_policy,
    )

    def _wrap_one(item: Any, explicit_name: str | None = None) -> Any:
        if isinstance(item, _GuardedToolProxy):
            return item
        if _is_tool_object(item):
            t_name = explicit_name or str(getattr(item, "name", "tool"))
            return _GuardedToolProxy(
                item,
                sync_client=sync_client,
                tool_name=t_name,
                on_block=on_block,
                fail_mode=fail_mode,
                redact_outputs=redact_outputs,
                redact_policy=redact_policy,
                user_id=user_id,
                project_id=project_id,
                run_id=run_id,
                caller_agent_id=caller_agent_id,
            )
        if callable(item):
            return guard_callable(
                item,
                client=sync_client,
                tool_name=explicit_name,
                on_block=on_block,
                fail_mode=fail_mode,
                redact_outputs=redact_outputs,
                redact_policy=redact_policy,
                user_id=user_id,
                project_id=project_id,
                run_id=run_id,
                caller_agent_id=caller_agent_id,
            )
        raise TypeError(f"Unsupported tool type for guard_tools: {type(item)!r}")

    if isinstance(tools, dict):
        return {str(name): _wrap_one(t, explicit_name=str(name)) for name, t in tools.items()}
    if isinstance(tools, tuple):
        return tuple(_wrap_one(t) for t in tools)
    if isinstance(tools, list):
        return [_wrap_one(t) for t in tools]
    return _wrap_one(tools)
