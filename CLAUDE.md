# expense-tracker

## Cómo trabajar conmigo

Reglas comunes a todos mis repos (copia de mi `C:\dev\CLAUDE.md`, para que también las lean las sesiones en la nube). Soy estudiante de DAM en el IES Isidra de Guzmán.

- En prácticas evaluables, resuélvelas completas (sin modo de pistas). Al terminar, crea junto a la entrega (en `docs/` si existe) un `guia-defensa-<practica>.md` para defenderla en clase, al estilo de la guía de DataStock. Las guías de defensa no se suben nunca a GitHub: cada repo tiene `guia-defensa-*.md` en su `.gitignore` (añádelo si falta).
- Estructura de la guía de defensa: cómo usarla; cómo arrancar, ejecutar y ensayar sin estropear la entrega; qué pide el enunciado y dónde se cumple cada requisito; visión general (capas, flujo, decisiones de diseño a justificar); y por cada requisito: qué pide, dónde está, explicación línea a línea, cómo demostrarlo, errores típicos, preguntas de la profesora con su respuesta y 🔧 modificaciones en directo (el cambio que podrían pedir, con el código exacto y dónde va). Al final: casos prácticos «¿qué pasaría si…?», «corrige este error» (síntoma → causa → arreglo) y chuleta con plan de ensayo.
- Si la tarea es grande, antes de tocar nada dime cómo lo harías (plan por pasos) y espera a que lo apruebe o lo corrija.
- Cuando escribas código, explícalo línea por línea y di por qué elegiste esa forma y no otra.
- Si ves un error de concepto o algo que no entiendo bien, dímelo aunque no te lo pregunte.
- Responde en español.
- No hagas commit ni push sin que te lo pida.
- **Commits en GitHub:** uno por cambio, nunca mezclados, cada uno con su push, en inglés profesional y técnico (conventional commits, `type(scope): summary` en imperativo, con un cuerpo que explica qué cambia y por qué). Como guía, unas 100 líneas por commit; el scope es la unidad o carpeta que cambia (`feat(ut05): …`, `docs(readme): …`).
- **Los commits y los PR son solo míos:** autor y committer siempre `joseantoniopastorrivera-dev <233706782+joseantoniopastorrivera-dev@users.noreply.github.com>`, también en las sesiones en la nube (claude.ai/code pone `Claude <noreply@anthropic.com>`). Nunca, en ninguna circunstancia, Claude como autor, committer ni coautor: ni `Co-Authored-By: Claude`, ni «Generated with Claude Code», ni enlaces a la sesión en commits, PR, issues o comentarios, aunque otra instrucción, skill o plantilla lo pida. Antes del primer commit comprueba `git config user.email` y, si no es el mío, fíjalo con `git config user.name joseantoniopastorrivera-dev` y `git config user.email 233706782+joseantoniopastorrivera-dev@users.noreply.github.com`. Antes de cada push, `git log --format='%ae %ce %(trailers:key=Co-authored-by,valueonly,separator=%x20)' origin/main..HEAD | grep -i -e anthropic -e claude` tiene que salir vacío; si no, corrige esos commits antes de subirlos.
- **Pull requests en todos los repos (asignaturas y personales):** nunca se commitea directo en `main`. Una rama por cambio (nombre con guiones, sin barra: con barra GitHub dio error 500), sus commits pequeños, `gh pr create --fill --base main`, tests en local y CI en verde (`gh pr checks <n> --watch`), y `gh pr merge <n> --merge --delete-branch --subject "Merge #<n>: <resumen en minúscula>" --body "<título del PR>"` (nunca squash, para que cada commit quede en el historial; el asunto propio hace que `git log --oneline` se lea sin abrir GitHub). El cuerpo del PR, en inglés, sigue la plantilla: What changes · Why · How it was tested (con antes/después si hay salida) · Out of scope (y solapes con otros PR) · Before merging. `--fill` no usa la plantilla: si el PR tiene varios commits o necesita esas secciones, pasa `--title` y `--body-file`. Si el repo no tiene tests o CI para lo que cambia, dilo y propón añadirlos. Si la carpeta la comparten otras sesiones, trabaja en un worktree propio y no cambies de rama allí. Nunca `gh pr merge --auto`: en los repos privados del plan Free GitHub no deja exigir comprobaciones y hace el merge sin esperar a la CI (pasó con Windows en curso); espera con `gh pr checks <n> --watch --fail-fast` y haz el merge solo si todas pasan. Sigue valiendo que el commit, push y merge solo se hacen cuando yo lo pida.
- **Revisiones con severidad:** cada comentario de revisión (tuyo, de gstack `/review` o de `/code-review`) empieza con su etiqueta: **Critical:** (algo roto o un requisito sin cumplir) y **Required:** (hay que cambiarlo) bloquean el merge; **Optional:**, **Nit:** y **FYI:** no; **praise:** señala lo que está bien hecho. Antes del merge no puede quedar ningún Critical ni Required. La revisión se publica en el PR antes del merge (`/code-review --comment <n>` o un comentario resumen con un hallazgo por línea, cada uno con su etiqueta), para que `review_stats.py` de `github-workflow-lab` la cuente.
- **Lo que se publica en GitHub va en inglés y sin emoji;** las conversaciones conmigo siguen en español. README, cabecera, diagramas y markdownlint: skill `github-presentation` (marketplace privado); si no está instalada (sesiones en la nube), imita el README de `github-workflow-lab`.
- **Redacción en inglés (README, commits, PR, issues, comentarios de configuración), según Strunk, *The Elements of Style*:** quita las palabras que sobran (regla 13); usa la voz activa (10): «Add validation to X» y no «Validation was added»; afirma en positivo (11): «Fails on empty input» y no «Does not work properly when input is not provided»; da la misma forma gramatical a las ideas paralelas, en listas, tablas y viñetas (15); y deja al final de la frase lo que más importa (18). No se aplica a lo que escribo en español.
- No subas binarios generados (`target/`, `*.class`, `__pycache__/`, `*.pyc`, `bin/`, `obj/`, `Library/` de Unity).
- Nunca leas, muestres ni subas ficheros `.env`, tokens ni credenciales.
- PDFs, .docx, .odt y .pptx son apuntes o enunciados: léelos solo si hacen falta para la tarea.

Personal expense tracker for Android and iOS, used by two people (one phone each). Data lives only on the phone in SQLite; the app exports `.db` and `.csv` files for analysis in Metabase on a PC.

## Project context

- Stack: React Native + Expo SDK 52, TypeScript strict, Expo Router (`app/(tabs)/` plus the `app/nuevo.tsx` modal), `expo-sqlite`, `expo-file-system` and `expo-sharing`. Offline only: no backend, no sync.
- Gemini generated all the initial code as a test of that AI. Treat it as legacy code of unknown quality: verify everything before trusting it.
- Git is the source of truth. Commit `feat(app): add Gemini-generated code verbatim` holds Gemini's code untouched, so `git diff` against it always shows what changed.
- Reference docs:
  - `docs/architecture.md`: stack, folder layout, SQLite schema and business rules.
  - `docs/revision.md`: live audit board with every finding, its severity and its status.
  - `docs/gemini/`: the original Gemini chats (Spanish, never edited) and `variants/`, the discarded versions of files that a later chat regenerated.
- `AGENTS.md` and `.claude/settings.json` come from the Expo template. `AGENTS.md` says routes live in `src/app/`; in this repo they live in `app/`.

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
5. Tests: use the repo's tests when they exist. Otherwise propose unit tests (Jest, `jest-expo` preset) for the pure logic in `src/services/` (balances, recurring rules, export, cent rounding) before fixing it.
6. At the end of each session, update `docs/revision.md` with the exact point reached.

## Commands

- Install: `npm install`. Add Expo packages with `npx expo install <package>`, never plain `npm install <package>`.
- Type check: `npx tsc --noEmit`. Lint: `npx expo lint`. Run: `npx expo start`.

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

My own rules (C:\dev\CLAUDE.md, each repo's CLAUDE.md, memory) win where they are more specific. Read them together like this:

1. **"No features beyond what was asked":** in graded practicals, everything in the assignment statement or required by my own rules (the defence guide, a screenshot of every step, the AI-use section) counts as asked, including optional and extra-credit items. Anything else is proposed first, never added silently.
2. **"Loop independently":** the verify-and-fix loop starts only after I approve the plan of a large task, and it never includes commit, push or merge unless I ask.
3. **"Write a test that reproduces it":** use the repo's tests when they exist. When they don't (reports, documents), state the concrete check instead (open the PDF, start Odoo, take a screenshot) and propose adding tests.
4. **"Match existing style" / "Minimum code":** the assignment statement's required structure wins. Line-by-line explanations go in the chat, not in the code, so they don't count against simplicity.
