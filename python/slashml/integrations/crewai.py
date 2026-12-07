"""CrewAI Memory Storage & Tool Guard Hook Integration for `/ ml` (`https://api.slashml.ai`)."""

from __future__ import annotations

from typing import Any

from slashml.client import AsyncMemoryClient, MemoryClient
from slashml.integrations.guard import (
    _resolve_sync_client,
    evaluate_pretool_guard,
    guard_tools,
    scrub_tool_output,
)


class SlashMLCrewAIMemory:
    """CrewAI-compatible Storage backend powered by `/ ml` Cloud."""

    def __init__(
        self,
        *,
        client: MemoryClient | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
        crew_id: str = "default_crew",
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
        self.crew_id = crew_id
        self.project_id = project_id if project_id is not None else self.client.project_id
        self.run_id = run_id if run_id is not None else self.client.run_id

    def save(self, value: str, metadata: dict[str, Any] | None = None) -> dict[str, Any]:
        return self.client.add(
            value,
            user_id=self.crew_id,
            run_id=self.run_id,
            metadata=metadata,
        )

    def search(
        self,
        query: str,
        limit: int = 5,
        *,
        inherit_scopes: bool | None = None,
    ) -> list[dict[str, Any]]:
        res = self.client.search(
            query,
            user_id=self.crew_id,
            run_id=self.run_id,
            project_id=self.project_id,
            inherit_scopes=inherit_scopes,
            limit=limit,
        )
        return list(res.get("results") or [])

    def reset(self) -> dict[str, Any]:
        return self.client.delete_all(user_id=self.crew_id, run_id=self.run_id)


class SlashMLCrewGuard:
    """CrewAI `before_tool_call` / `after_tool_call` runtime guardrail & output redaction adapter."""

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
        redact_outputs: bool = True,
        redact_policy: str | list[str] | None = None,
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
        self.user_id = user_id
        self.project_id = project_id if project_id is not None else self.client.project_id
        self.run_id = run_id if run_id is not None else self.client.run_id
        self.caller_agent_id = caller_agent_id
        self.redact_outputs = redact_outputs
        self.redact_policy = redact_policy
        self.fail_mode = fail_mode
        self.last_block_message: str | None = None
        self.last_block_rule_ids: list[str] = []

    def wrap_tools(self, tools: Any, *, on_block: str = "return_error") -> Any:
        return guard_tools(
            tools,
            client=self.client,
            on_block=on_block,
            fail_mode=self.fail_mode,
            redact_outputs=self.redact_outputs,
            redact_policy=self.redact_policy,
            user_id=self.user_id,
            project_id=self.project_id,
            run_id=self.run_id,
            caller_agent_id=self.caller_agent_id,
        )

    def before_tool_call(self, context: Any) -> bool | None:
        """CrewAI `before_tool_call` hook: returns `False` to block forbidden executions."""
        if isinstance(context, dict):
            tool_name = str(context.get("tool_name") or "tool")
            raw_input = context.get("tool_input") or {}
        else:
            tool_name = str(getattr(context, "tool_name", None) or "tool")
            raw_input = getattr(context, "tool_input", None) or {}
        tool_input = dict(raw_input) if isinstance(raw_input, dict) else {"input": raw_input}
        blocked, msg, rule_ids, _ = evaluate_pretool_guard(
            self.client,
            tool_name=tool_name,
            tool_input=tool_input,
            user_id=self.user_id,
            project_id=self.project_id,
            run_id=self.run_id,
            caller_agent_id=self.caller_agent_id,
            redact_policy=self.redact_policy,
            fail_mode=self.fail_mode,
        )
        if blocked:
            self.last_block_message = msg
            self.last_block_rule_ids = rule_ids
            if isinstance(context, dict):
                context["tool_result"] = msg
            elif hasattr(context, "tool_result"):
                try:
                    setattr(context, "tool_result", msg)
                except Exception:
                    pass
            return False
        self.last_block_message = None
        self.last_block_rule_ids = []
        return None

    def after_tool_call(self, context: Any) -> Any:
        """CrewAI `after_tool_call` hook: scrubs sensitive spans from `context.tool_result`."""
        if isinstance(context, dict):
            raw_result = context.get("tool_result")
        else:
            raw_result = getattr(context, "tool_result", None)
        scrubbed = scrub_tool_output(
            self.client,
            raw_result,
            redact_outputs=self.redact_outputs,
            redact_policy=self.redact_policy,
            caller_agent_id=self.caller_agent_id,
            fail_mode=self.fail_mode,
        )
        if isinstance(context, dict):
            context["tool_result"] = scrubbed
        elif hasattr(context, "tool_result"):
            try:
                setattr(context, "tool_result", scrubbed)
            except Exception:
                pass
        return scrubbed

    def register(self) -> "SlashMLCrewGuard":
        """Register hooks globally with `crewai.hooks` if CrewAI is installed."""
        try:
            from crewai.hooks import (  # type: ignore[import-not-found]
                register_after_tool_call_hook,
                register_before_tool_call_hook,
            )

            register_before_tool_call_hook(self.before_tool_call)
            register_after_tool_call_hook(self.after_tool_call)
        except Exception:
            pass
        return self
