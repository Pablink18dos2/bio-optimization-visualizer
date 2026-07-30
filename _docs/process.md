# Process

- Tasks live in `_docs/tasks.md`, in order. One task per session.
- Read the acceptance criteria before starting and before marking anything done
- Commit regularly
- Leave the repo green: `npm test` and `npm run typecheck` pass at the end of every session

## Roles

- **PM** - grooms a task before anyone implements it, follows `_docs/team/pm.md`
- **Engineer** - implements one groomed task, follows `_docs/team/software-engineer.md`
- **QA** - checks the result against the acceptance criteria, follows `_docs/team/qa-engineer.md`

Each role runs in its own session. The agent that wrote the code does not judge the code.

> **How much of this to actually use.** The full three-role loop costs considerably more time
> and tokens than one engineer working through the list. This project is twelve tasks with no
> backend and no users — a single engineer session per task, with the human reading the diff,
> is the sensible default. Reach for the roles when a task turns out to be ambiguous (grooming
> earns its keep) or when something has to be right rather than merely finished (QA earns its
> keep). Do not run the whole graph by reflex.

## Orchestrator

When the roles are used, the main session is the orchestrator. It launches the PM, the engineer
and QA as subagents. It does not groom, implement or test itself.

### Lifecycle

1. Pick the next unfinished task from `_docs/tasks.md`
2. PM grooms it into the four sections of `_docs/task-template.md`
3. Engineer implements it
4. QA verifies it against the acceptance criteria
5. On FAIL, back to step 3 with the QA report as input
6. On PASS, mark the task done
7. Repeat until the backlog is empty

### Rules

- Do not skip step 2 when the task is ambiguous
- The engineer does not mark the task done
- QA does not fix the code, only outputs PASS or FAIL
- The orchestrator marks a task done only after QA outputs PASS
