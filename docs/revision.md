# Audit board

## Current state

- **Last session (2026-12-21):** created the repository and integrated Gemini's code. Each layer comes from the chat that owned it: DB and models from phase 1, services from phase 2, UI from phase 3. The other versions are in `docs/gemini/variants/`.
- **Phase:** static audit. No code has been changed yet.
- **Next step:** review `src/db/` (schema, transactions, number precision) and `src/services/` (balances, recurring rules), then plan how to reconcile the UI with the services.

## Findings

Severity: critical / important / minor. Status: pending / fixed / discarded.

| ID | Severity | File / module | Problem | Status |
| :--- | :--- | :--- | :--- | :--- |
| R-001 | Critical | `app/`, `src/services/` | The app does not compile: `npx tsc --noEmit` reports 38 errors. 36 are TS2305: the phase 3 screens import named functions (`listarCuentas`, `crearMovimiento`, `exportarCSV`…) that the phase 2 services never export, because those services export objects (`cuentasService`, `recurrentesService`…). Each Gemini chat wrote its layer without seeing the others. | pending |
| R-002 | Critical | `app/_layout.tsx` | Imports `initDatabase` from `src/db/schema`, which only exports `SCHEMA_SQL`. The connection lives in `getDatabase()` in `src/db/database.ts`. | pending |
| R-003 | Important | `src/db/database.ts`, `src/db/seed.ts` | Two seeding paths: `seedInitialData()` runs inside `getDatabase()`, while `ejecutarSeedInicial()` in `seed.ts` is never called. | pending |
| R-004 | Important | `src/db/schema.ts` | `importe` and `saldo_inicial` are `REAL`, so amounts are stored as floating point. Check how services round and add amounts. | pending |
| R-005 | Minor | `app/(tabs)/ajustes.tsx:150`, `app/nuevo.tsx:128` | Parameter `c` implicitly has type `any` (TS7006). | pending |
| R-006 | Minor | `app/(tabs)/explore.tsx`, `components/`, `constants/`, `hooks/` | The Expo template's example files remain. `explore.tsx` may show up as an extra tab because `app/(tabs)/_layout.tsx` never declares it; to verify on a device. | pending |
| R-007 | Minor | `AGENTS.md` | The Expo template's agent guide says routes live in `src/app/`; this project uses `app/`. | pending |

R-001 hides deeper type errors: once an import fails, its uses go unchecked. Run `tsc` again after fixing it.
