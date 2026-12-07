"""OpenAI Agents SDK Lifecycle Hooks & Tool Guardrails for `/ ml` (`https://api.slashml.ai`)."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
import json
from typing import Any, Callable

from slashml.client import AsyncMemoryClient, MemoryClient
from slashml.integrations.guard import (
    _resolve_sync_client,
    evaluate_pretool_guard,
    scrub_tool_output,
)


@dataclass
class SlashMLGuardrailOutput:
    """Compatible output envelope for OpenAI Agents SDK tool guardrails and standalone checks."""

    tripwire_triggered: bool = False
    behavior: dict[str, Any] = field(default_factory=lambda: {"type": "allow"})
    message: str = ""
    rule_ids: list[str] = field(default_factory=list)
    output_info: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def allow(cls, info: dict[str, Any] | None = None) -> "SlashMLGuardrailOutput":
        return cls(
            tripwire_triggered=False,
            behavior={"type": "allow"},
            message="",
            output_info=dict(info or {}),
        )

    @classmethod
    def reject_content(
        cls,
        message: str,
        *,
        rule_ids: list[str] | None = None,
        info: dict[str, Any] | None = None,
    ) -> "SlashMLGuardrailOutput":
        return cls(
            tripwire_triggered=True,
            behavior={"type": "rejectContent", "message": message},
            message=message,
            rule_ids=list(rule_ids or []),
            output_info=dict(info or {}),
        )


def _to_native_openai_tool_guardrail_output(out: SlashMLGuardrailOutput) -> Any:
    try:
        from agents import ToolGuardrailFunctionOutput  # type: ignore[import-not-found]

        if out.tripwire_triggered:
            return ToolGuardrailFunctionOutput.reject_content(
                out.message,
                output_info=out.output_info,
            )
        return ToolGuardrailFunctionOutput.allow(output_info=out.output_info)
    except Exception:
        return out


class SlashMLAgentHooks:
    """OpenAI Agents SDK `AgentHooks` / `RunHooks` adapter hydrating `/ ml` rules & run memory."""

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
        assimilate_on_end: bool = True,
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
        self.assimilate_on_end = assimilate_on_end
        self.top_k = top_k
        self.last_whisper: str = ""

    async def on_start(self, context: Any, agent: Any) -> str:
        prompt = ""
        if isinstance(context, dict):
            prompt = str(context.get("prompt") or context.get("input") or "")
        elif hasattr(context, "context") and isinstance(getattr(context, "context"), dict):
            prompt = str(context.context.get("prompt") or "")
        res = await asyncio.to_thread(
            self.client.intervene,
            prompt or "active session rules",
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
        self.last_whisper = whisper
        if whisper and hasattr(agent, "instructions") and isinstance(getattr(agent, "instructions"), str):
            marker = "[SLASHML ACTIVE RULES]"
            if marker not in agent.instructions:
                agent.instructions = f"{agent.instructions}\n\n{marker}\n{whisper}".strip()
        return whisper

    async def on_end(self, context: Any, agent: Any, output: Any) -> dict[str, Any]:
        del context, agent
        if not self.assimilate_on_end or output is None:
            return {"status": "skipped"}
        output_str = output if isinstance(output, str) else json.dumps(output, default=str)
        if not output_str.strip():
            return {"status": "skipped"}
        return await asyncio.to_thread(
            self.client.intervene,
            output_str,
            hook_event_name="Stop",
            last_assistant_message=output_str,
            user_id=self.user_id,
            project_id=self.project_id,
            run_id=self.run_id,
            commit_writes=True,
            caller_agent_id=self.caller_agent_id,
        )


def slashml_tool_guardrail(
    *,
    client: MemoryClient | AsyncMemoryClient | None = None,
    api_key: str | None = None,
    base_url: str | None = None,
    user_id: str = "default",
    project_id: str | None = None,
    run_id: str | None = None,
    caller_agent_id: str | None = None,
    redact_policy: str | list[str] | None = None,
    fail_mode: str = "open",
) -> Callable[[Any], Any]:
    """Create an OpenAI Agents SDK `tool_input_guardrail` backed by `/ ml` `PreToolUse`."""
    sync_client = _resolve_sync_client(
        client,
        api_key=api_key,
        base_url=base_url,
        project_id=project_id,
        run_id=run_id,
        agent_id=caller_agent_id,
        redact_policy=redact_policy,
    )

    async def _input_guardrail(data: Any) -> Any:
        if isinstance(data, dict):
            ctx = data.get("context") or data
            tool_name = str(
                data.get("tool_name")
                or (ctx.get("tool_name") if isinstance(ctx, dict) else "")
                or "tool"
            )
            raw_args = (
                data.get("tool_arguments")
                if "tool_arguments" in data
                else data.get("tool_input", ctx.get("tool_arguments") if isinstance(ctx, dict) else {})
            )
        else:
            ctx = getattr(data, "context", data)
            tool_name = str(
                getattr(ctx, "tool_name", None)
                or getattr(data, "tool_name", None)
                or "tool"
            )
            raw_args = getattr(ctx, "tool_arguments", None)
            if raw_args is None:
                raw_args = getattr(data, "tool_input", {})

        if isinstance(raw_args, str):
            try:
                parsed = json.loads(raw_args)
                tool_input = parsed if isinstance(parsed, dict) else {"input": parsed}
            except Exception:
                tool_input = {"input": raw_args}
        elif isinstance(raw_args, dict):
            tool_input = dict(raw_args)
        else:
            tool_input = {"input": raw_args}

        blocked, msg, rule_ids, raw = await asyncio.to_thread(
            evaluate_pretool_guard,
            sync_client,
            tool_name=tool_name,
            tool_input=tool_input,
            user_id=user_id,
            project_id=project_id,
            run_id=run_id,
            caller_agent_id=caller_agent_id,
            redact_policy=redact_policy,
            fail_mode=fail_mode,
        )
        if blocked:
            out = SlashMLGuardrailOutput.reject_content(
                msg,
                rule_ids=rule_ids,
                info={"tool_name": tool_name, "rule_ids": rule_ids, "response": raw},
            )
        else:
            out = SlashMLGuardrailOutput.allow(info={"tool_name": tool_name})
        return _to_native_openai_tool_guardrail_output(out)

    return _input_guardrail


def slashml_tool_output_guardrail(
    *,
    client: MemoryClient | AsyncMemoryClient | None = None,
    api_key: str | None = None,
    base_url: str | None = None,
    caller_agent_id: str | None = None,
    redact_policy: str | list[str] | None = None,
    fail_mode: str = "open",
) -> Callable[[Any], Any]:
    """Create an OpenAI Agents SDK `tool_output_guardrail` scrubbing sensitive outputs via `/ ml`."""
    sync_client = _resolve_sync_client(
        client,
        api_key=api_key,
        base_url=base_url,
        agent_id=caller_agent_id,
        redact_policy=redact_policy,
    )

    async def _output_guardrail(data: Any) -> Any:
        raw_out = data.get("output") if isinstance(data, dict) else getattr(data, "output", None)
        scrubbed = await asyncio.to_thread(
            scrub_tool_output,
            sync_client,
            raw_out,
            redact_outputs=True,
            redact_policy=redact_policy,
            caller_agent_id=caller_agent_id,
            fail_mode=fail_mode,
        )
        if scrubbed != raw_out and isinstance(scrubbed, str):
            out = SlashMLGuardrailOutput.reject_content(
                scrubbed,
                info={"redacted": True, "redacted_output": scrubbed},
            )
        else:
            out = SlashMLGuardrailOutput.allow(
                info={"redacted": scrubbed != raw_out, "redacted_output": scrubbed}
            )
        return _to_native_openai_tool_guardrail_output(out)

    return _output_guardrail
