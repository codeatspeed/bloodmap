"""The questions of bench/agents.py and what a right answer names: (function, line).

NEW was written, with its keys, from the source and before any attempt, on repositories published after both
models were trained and never used while bloodmap was being changed. TUNED is what bloodmap was improved
with, so its results say what the changes did, not how bloodmap does on code it has not met.
"""
ALL = "Name the functions involved, in the order they run, each with its file and line. Do not change any files."
TEN = "Answer with the main functions in the order they run, at most ten, each with its file and line and a few words on what it does. Do not change any files."

REPOS = {
    "freehand": ("https://github.com/microsoft/FreeHand", "c6dd14f", "python"),
    "loopforge": ("https://github.com/Tencent/LoopForge", "4737b79", "go"),
    "deepseek-harness": ("https://github.com/deepseek-ai/deepseek-harness", "e018ed8b", "typescript"),
    "qm": ("https://github.com/yc-software/qm", "2e47ac5", "typescript"),
    "artemis": ("https://github.com/google/artemis", "351ca84", "python"),
    "hono": ("https://github.com/honojs/hono", "602ee776", "typescript"),
    "django": ("https://github.com/django/django", "bb4be85f", "python"),
    "cargo": ("https://github.com/rust-lang/cargo", "75508e48", "rust"),
}

NEW = {
    "compact": ("freehand", "When a conversation gets too long for the model, how does FreeHand decide to shorten it, and what does it put in place of the old messages? " + TEN,
        [("run_turn", 1884), ("compact_context", 1500), ("context_tokens", 140), ("threshold", 98), ("prepare", 175), ("prompt", 244), ("overflow", 251)]),
    "undo": ("freehand", "When the person undoes the last turn, how are the files put back as they were, and what stops it from overwriting someone else's edits? " + TEN,
        [("undo", 1109), ("undo", 502), ("plan", 364), ("_apply", 560), ("_check_restore", 606)]),
    "schedule": ("loopforge", "How does a scheduled job start its work once it is due, from the timer to the run or assistant session being started? " + TEN,
        [("StartAfter", 106), ("runDueJobsAt", 178), ("claimJob", 308), ("jobDue", 192), ("executeAsyncWithNotify", 283), ("executeJob", 360), ("runAssistant", 468), ("dispatchIssue", 501)]),
    "await": ("loopforge", "I plan to add a required timeout parameter to `awaitRunnerTask`. List every place in this repository that defines or calls it, tests included, with file and line, and say in a few words what each one would need. Do not change any files.",
        [("awaitRunnerTask", 168), ("awaitRunnerTask", 460), ("awaitRunnerTask", 463), ("awaitRunnerTask", 473), ("awaitRunnerTask", 74), ("awaitRunnerTask", 191), ("awaitRunnerTask", 195), ("awaitRunnerTask", 204), ("awaitRunnerTask", 339), ("awaitRunnerTask", 539), ("awaitRunnerTask", 759), ("awaitRunnerTask", 844), ("awaitRunnerTask", 61), ("awaitRunnerTask", 46), ("awaitRunnerTask", 183)]),
    "mcp": ("deepseek-harness", "When the model calls a tool that belongs to an MCP server, how does the call get to that server, and what happens when the connection to the server is lost? " + TEN,
        [("createExecutor", 470), ("send", 219), ("sendAgain", 307), ("lost", 271), ("scheduleReconnect", 239), ("connectGeneration", 372)]),
    "delegate": ("deepseek-harness", "When an agent delegates a task with the subagent tool, what happens from the tool call to the new in-process child agent being given the task? " + TEN,
        [("execute", 283), ("startActivation", 249), ("startLocal", 327), ("startLocalNamed", 342), ("materializeTracked", 993), ("submitMaterialized", 1489), ("submitAdmitted", 1520), ("deliver", 825)]),
}

TUNED = {
    "cargo": ("cargo", "How does cargo decide whether a unit is fresh or has to be rebuilt? " + ALL,
        [("prepare_target", 461), ("calculate", 1515), ("calculate_normal", 1554), ("DepFingerprint", 1414), ("check_filesystem", 1250), ("find_stale_item", 932), ("find_stale_file", 2102), ("compare_old_fingerprint", 2018)]),
    "migrate": ("django", "How does Django decide which migrations to run, and in what order, when someone runs `manage.py migrate`? " + ALL,
        [("handle", 98), ("migration_plan", 22), ("build_graph", 274), ("applied_migrations", 84), ("forwards_plan", 202), ("iterative_dfs", 222), ("leaf_nodes", 255), ("migrate", 96), ("_migrate_all_forwards", 149), ("apply_migration", 241)]),
    "hono": ("hono", "How does hono find the handlers for a request and run them, middleware included? " + ALL,
        [("dispatch", 341), ("getPath", 111), ("match", 21), ("compose", 18), ("dispatch", 35), ("addRoute", 316)]),
    "impact": ("django", "I plan to add a required `user` parameter to `get_deleted_objects` in the admin. List every place in this repository that imports, calls or overrides it, with file and line, and say in a few words what each one would need. Do not change any files.",
        [("get_deleted_objects", 127), ("get_deleted_objects", 32), ("get_deleted_objects", 2501), ("get_deleted_objects", 2506), ("get_deleted_objects", 2541), ("get_deleted_objects", 40), ("get_deleted_objects", 65), ("get_deleted_objects", 1041), ("get_deleted_objects", 1068), ("get_deleted_objects", 1087), ("get_deleted_objects", 1096)]),
    "cron": ("qm", "When a scheduled cron becomes due, what happens from the scheduler noticing it up to an agent turn being started for it? " + TEN,
        [("withCronLifecycle", 232), ("fire", 253), ("fireEnabled", 272), ("runTrigger", 330), ("runTriggered", 2836), ("turn", 283)]),
    "step": ("artemis", "When the flash agent takes one step, what happens from calling the model to the chosen action being carried out on the phone and recorded? " + TEN,
        [("run", 1036), ("_invoke_model", 884), ("_resolve_tool_calls", 517), ("_process_tool_calls", 896), ("_execute_and_record_action", 760), ("_capture_post_screenshot", 584), ("_record_action_step", 697)]),
    "llm": ("artemis", "When a call to a language model fails, how does Artemis decide whether to retry it, pause the task, or switch to the fallback model? " + TEN,
        [("_run_with_recovery", 384), ("classify_failure", 85), ("retry_policy_for", 169), ("_handle_llm_pause_and_resume", 298), ("_wait_for_resume", 356), ("fallback_reason", 984), ("on_fallback", 993)]),
}
