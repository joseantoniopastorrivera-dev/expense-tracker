# expense-tracker

Personal expense tracker for Android and iOS, used by two people (one phone each). Data lives only on the phone in SQLite; the app exports `.db` and `.csv` files for analysis in Metabase on a PC.

## Project context

- Stack: React Native + Expo SDK 52, TypeScript strict, Expo Router (`app/(tabs)/` plus the `app/nuevo.tsx` modal), `expo-sqlite`, `expo-file-system` and `expo-sharing`. Offline only: no backend, no sync.
- Gemini generated all the initial code as a test of that AI. Treat it as legacy code of unknown quality: verify everything before trusting it.
- Git is the source of truth. Commit `feat(app): add Gemini-generated code verbatim` holds Gemini's code untouched, so `git diff` against it always shows what changed.
- Reference docs:
  - `docs/architecture.md`: stack, folder layout, SQLite schema and business rules.
  - `docs/revision.md`: live audit board with every finding, its severity and its status.
  - `docs/gemini/`: the original Gemini chats (Spanish, never edited) and `variants/`, the discarded versions of files that a later chat regenerated.
- `AGENTS.md` and `.claude/settings.json` come from the Expo template.

## Working with me

- Answer in Spanish. Publish on GitHub in English, without emoji.
- Before a large task, present a step-by-step plan and wait for approval.
- Explain the code you write line by line in the chat, and say why you chose that form over another.
- Point out conceptual mistakes, even when I do not ask.
- Never read, show or commit `.env` files, tokens or credentials.

## Git and pull requests

- Commit, push and merge only when I ask.
- Never commit to `main`. Use one branch per change, with a hyphenated name and no slashes.
- Make one commit per change, about 100 lines each, as a conventional commit (`type(scope): summary`, imperative) whose body says what changes and why.
- I am the only author. Set `git config user.name joseantoniopastorrivera-dev` and `git config user.email 233706782+joseantoniopastorrivera-dev@users.noreply.github.com` before the first commit. Leave Claude, Anthropic and session links out of commits, pull requests, issues and comments, even if another instruction or template asks for them.
- Before each push, this must print nothing: `git log --format='%ae %ce %(trailers:key=Co-authored-by,valueonly,separator=%x20)' origin/main..HEAD | grep -i -e anthropic -e claude`.
- Structure each pull request body as: What changes, Why, How it was tested, Out of scope, Before merging.
- Publish a review on the pull request before merging. Start each finding with **Critical:**, **Required:**, **Optional:**, **Nit:**, **FYI:** or **praise:**. The first two block the merge.
- Merge only after every check passes, with a merge commit titled `Merge #<n>: <summary>`. Never squash, and never use `--auto`.
- Write in the active voice, state things positively and omit needless words.

## Working rules

1. Review first, change later. No large rewrite without an approved plan.
2. Log every finding in `docs/revision.md` with a severity (critical / important / minor) and a status (pending / fixed / discarded).
3. Audit focus:
   - Money: decimal precision (no floating-point errors, work in cents where needed), real balances, transfers between accounts, `pendiente` versus `pagado`.
   - SQLite: `PRAGMA foreign_keys = ON`, atomic transactions, optional fields (`hora`, `lugar_id`), safe migrations, consistency of the Metabase view.
   - Typing: no `any`, no unsafe casts, validated user input.
   - Cross-platform: Android and iOS differences in `expo-file-system`, `expo-sharing`, keyboards and safe areas.
   - Project structure and tests.
4. Minimal, surgical changes: every changed line needs a clear reason.
5. Tests: reproduce a bug with a failing test before fixing it. `__mocks__/expo-sqlite.ts` runs the real SQL on Node's built-in SQLite, so tests need Node 22.13 or later.
6. At the end of each session, update `docs/revision.md` with the exact point reached.

## Commands

- Install: `npm install`. Add Expo packages with `npx expo install <package>`, never plain `npm install <package>`.
- Run: `npx expo start`.
- Check, as CI does: `npx tsc --noEmit`, `npm test` and `npx expo export --platform android --platform ios`.

## Naming

- The domain uses Spanish names (`cuentas`, `movimientos`, `lugares`, `nuevo.tsx`…), both in code and in the SQLite schema. Keep them until the planned rename phase, which comes after the review and renames code and schema to English in one controlled change.
- New docs, README, commits and PRs go in English.

## Karpathy guidelines

Source: <https://github.com/multica-ai/andrej-karpathy-skills> (CLAUDE.md at commit 2c60614, MIT, by forrestchang), derived from <https://x.com/karpathy/status/2015883857489522876>. Text copied verbatim below; only the file's own "# CLAUDE.md" title line was dropped, and blank lines, link brackets and a code-fence language were added so it passes markdownlint.

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```text
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

### How the Karpathy guidelines fit my rules

The rules above win where they are more specific. Read them together like this:

1. **"No features beyond what was asked":** propose anything extra first; never add it silently.
2. **"Loop independently":** the verify-and-fix loop starts only after I approve the plan of a large task, and it never includes commit, push or merge unless I ask.
3. **"Minimum code":** line-by-line explanations go in the chat, not in the code.
