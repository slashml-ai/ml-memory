"""Official HTTP Python SDK for / ml (`https://api.slashml.ai`).

Provides 100% Mem0-compatible `Memory` and `MemoryClient` alongside `SlashMLMemory` and `SlashMLClient`.
"""

from slashml.client import (
    DEFAULT_BASE_URL,
    AsyncMemoryClient,
    AsyncSlashMLClient,
    AsyncSlashMLMemory,
    MemoryClient,
    SlashMLAPIError,
    SlashMLClient,
    SlashMLMemory,
)
from slashml.compat import AsyncMemory, Memory
from slashml.integrations import (
    SlashMLAgentHooks,
    SlashMLChatMessageHistory,
    SlashMLCrewAIMemory,
    SlashMLCrewGuard,
    SlashMLGuardedToolNode,
    SlashMLGuardrailOutput,
    SlashMLLangChainRetriever,
    SlashMLLangChainVectorStore,
    SlashMLLangGraphCheckpointer,
    SlashMLLangGraphStore,
    SlashMLLlamaIndexRetriever,
    SlashMLLlamaIndexVectorStore,
    SlashMLPromptHook,
    SlashMLToolBlockedError,
    guard_callable,
    guard_tools,
    slashml_tool_guardrail,
    slashml_tool_output_guardrail,
)
from slashml.mcp_server import (
    SlashMLMCPServer,
    install_ambient_hooks,
    run_ambient_hook_mode,
)
from slashml.repo_indexer import (
    RepositoryIndexer,
    find_bug_candidates,
    remap_memory_file_references,
    search_code_by_behavior,
)

__version__ = "1.2.0"
__all__ = [
    "AsyncMemory",
    "AsyncMemoryClient",
    "AsyncSlashMLClient",
    "AsyncSlashMLMemory",
    "DEFAULT_BASE_URL",
    "Memory",
    "MemoryClient",
    "RepositoryIndexer",
    "SlashMLAPIError",
    "SlashMLAgentHooks",
    "SlashMLChatMessageHistory",
    "SlashMLClient",
    "SlashMLCrewAIMemory",
    "SlashMLCrewGuard",
    "SlashMLGuardedToolNode",
    "SlashMLGuardrailOutput",
    "SlashMLLangChainRetriever",
    "SlashMLLangChainVectorStore",
    "SlashMLLangGraphCheckpointer",
    "SlashMLLangGraphStore",
    "SlashMLLlamaIndexRetriever",
    "SlashMLLlamaIndexVectorStore",
    "SlashMLMCPServer",
    "SlashMLMemory",
    "SlashMLPromptHook",
    "SlashMLToolBlockedError",
    "__version__",
    "find_bug_candidates",
    "guard_callable",
    "guard_tools",
    "install_ambient_hooks",
    "remap_memory_file_references",
    "run_ambient_hook_mode",
    "search_code_by_behavior",
    "slashml_tool_guardrail",
    "slashml_tool_output_guardrail",
]
