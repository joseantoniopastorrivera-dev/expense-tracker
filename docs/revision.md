# Audit board

## Current state

- **Last session (2026-12-23):** pull requests #17 to #24 fixed R-041 to R-048, all minor; R-042 to R-048 concern screen readers. The eight Maestro flows pass on an API 34 emulator in GitHub Actions. Every finding is now fixed. No phone has run the app yet.
- **First APK (2026-12-22):** EAS Build compiled the first APK (version 0.1.0, `versionCode` 1, `preview` profile, commit `a9951de`). It passed the seven flows of that date on the emulator, and the exported `.db` and `.csv` held the right data. It predates the fixes for R-041 to R-048.
- **Phase:** ready for a first run on a phone.
- **Next step:** install the APK on an Android phone and check keyboards, safe areas, sharing and the exported `.db` in Metabase. Then repeat the check on iOS and plan the rename to English.

## Findings

Severity: critical / important / minor. Status: pending / fixed / discarded.

| ID | Severity | File / module | Problem | Status |
| :--- | :--- | :--- | :--- | :--- |
| R-001 | Critical | `app/`, `src/services/` | The app does not compile: `npx tsc --noEmit` reports 38 errors. 36 are TS2305: the phase 3 screens import named functions (`listarCuentas`, `crearMovimiento`, `exportarCSV`…) that the phase 2 services never export, because those services export objects (`cuentasService`, `recurrentesService`…). Each Gemini chat wrote its layer without seeing the others. | fixed |
| R-002 | Critical | `app/_layout.tsx` | Imports `initDatabase` from `src/db/schema`, which only exports `SCHEMA_SQL`. The connection lives in `getDatabase()` in `src/db/database.ts`. | fixed |
| R-003 | Important | `src/db/database.ts`, `src/db/seed.ts` | Two seeding paths: `seedInitialData()` runs inside `getDatabase()`, while `ejecutarSeedInicial()` in `seed.ts` is never called. | fixed |
| R-004 | Important | `src/db/schema.ts` | `importe` and `saldo_inicial` are `REAL`, and no service rounds on input. Three expenses of 1.004 € and one of 0.004 € show as 1.00, 1.00, 1.00 and 0.00, yet the balance drops by 3.02. `obtenerResumenFiltrado()` returns 0.30000000000000004 for 0.1 + 0.2. Store integer cents. *(ran)* | fixed |
| R-005 | Minor | `app/(tabs)/ajustes.tsx:150`, `app/nuevo.tsx:128` | Parameter `c` implicitly has type `any` (TS7006). | fixed |
| R-006 | Minor | `app/(tabs)/explore.tsx`, `components/`, `constants/`, `hooks/` | The Expo template's example files remain. `explore.tsx` may show up as an extra tab because `app/(tabs)/_layout.tsx` never declares it; to verify on a device. | fixed |
| R-007 | Minor | `AGENTS.md` | The Expo template's agent guide says routes live in `src/app/`; this project uses `app/`. | fixed |
| R-008 | Critical | `app/nuevo.tsx:204`, `app/(tabs)/ajustes.tsx:212`, `:242` | `parseFloat(text.replace(',', '.'))` misreads thousands separators: `1.234,56` and `1.234` both become 1.234, so 1,234.56 € is saved as 1.23 €. It also accepts `12abc` as 12. The screen shows no error. *(ran)* | fixed |
| R-009 | Important | `src/services/movimientosService.ts:64`, `src/db/schema.ts` | The service and the schema accept a transfer with no target account, or with the same account on both sides. The source loses 50 € and no account receives it. Only the form in `nuevo.tsx` blocks this. `actualizar({ tipo: 'transferencia' })` has the same gap and keeps the old category. *(ran)* | fixed |
| R-010 | Important | `src/services/`, `src/db/database.ts` | `withTransactionAsync` shares one connection. When two writes overlap, the second `BEGIN` fails and its `ROLLBACK` cancels the first write: two simultaneous `crear()` calls saved neither. `getDatabase()` has the same race on first use, because it caches the connection only after seeding: three parallel first calls all failed. *(ran)* | fixed |
| R-011 | Important | `src/services/recurrentesService.ts:43` | Monthly rules drift. The next date derives from the previous, already shortened one: 31 Jan, 28 Feb, 28 Mar, 28 Apr… A yearly rule on 29 Feb stays on 28 Feb, even in leap years. The rule must remember its original day. *(ran)* | fixed |
| R-012 | Important | `src/services/recurrentesService.ts:173`, `:197` | Reactivating a paused rule creates every transaction of the paused period: a rule due on 10 Jan and resumed on 15 Jun created 6. *(ran)* | fixed |
| R-013 | Important | `src/services/movimientosService.ts:310` | `obtenerSaldosCuentas()` skips inactive accounts by default, and Home adds up its result. Deactivating an account that holds 100 € lowers the total balance by 100 €. *(ran)* | fixed |
| R-014 | Important | `src/services/catalogosService.ts:146`, `src/db/schema.ts` | Deleting a category erases it from all its transactions and rules (`ON DELETE SET NULL`) and turns its subcategories into main categories. The comment in the code claims that SQLite raises an error. *(ran)* | fixed |
| R-015 | Important | `src/db/schema.ts` | The schema has no version (`PRAGMA user_version` is 0). `CREATE TABLE IF NOT EXISTS` never alters an existing table, so a later schema change would not reach a phone that already has data. | fixed |
| R-016 | Important | `src/services/`, `src/db/schema.ts` | No validation below the UI. The services store the dates `2026-02-31` and `hoy`, the time `99:99`, an income in an expense category, and turn -25 into 25. The date check in `nuevo.tsx` only tests the format, so `2026-02-31` passes it too. A rule with the date `10/06/2026` ends with `proxima_fecha = NaN-NaN-NaN` and never runs again. *(ran)* | fixed |
| R-017 | Minor | `src/services/recurrentesService.ts:4` | The service offers `quincenal`, `bimestral`, `trimestral` and `semestral`, but the schema's `CHECK` rejects them, and `src/models` declares a second, shorter `FrecuenciaRecurrente`. *(ran)* | fixed |
| R-018 | Important | `src/db/schema.ts` (`v_movimientos_metabase`) | Three traps for Metabase: `categoria_principal` is `NULL` when the transaction uses a main category, so grouping by it loses those rows; `impacto_neto` counts `pendiente` rows; and transfers count as 0 with no `saldo_inicial`, so the view cannot give the balance per account. *(ran)* | fixed |
| R-019 | Important | `src/services/movimientosService.ts:275`, `app/(tabs)/historial.tsx:173` | Income and expense totals include `pendiente` transactions, while account balances exclude them. The two figures disagree on screen. *(ran)* | fixed |
| R-020 | Important | `src/db/schema.ts` (`recurrentes`) | The table lacks columns that the design needs. The phase 3 screen uses `concepto` and `dia_ejecucion`. The table accepts `transferencia` but has no `cuenta_destino_id`, so each recurring transfer removes money from the source account only. *(ran)* | fixed |
| R-021 | Important | `app/nuevo.tsx`, `src/services/catalogosService.ts:246` | The phase 3 UI has no way to create a tag, and the active seed creates none, so tags are unusable. `obtenerOCrear()` also crashes on the second use of a tag that contains an uppercase accented letter (`ÁREA`), because SQLite's `LOWER()` only handles ASCII. *(ran)* | fixed |
| R-022 | Minor | `src/services/movimientosService.ts:400` | The search box promises note, place and category, but the service searches only the note. It treats `%` and `_` as wildcards, and `cafe` does not find `Café`. *(ran)* | fixed |
| R-023 | Minor | `src/services/exportService.ts` | The CSV repeats the view's query with other column names (`categoria_padre`, `categoria_principal`). With `;` for Spanish Excel, amounts still use a decimal point. "Weekly" means the last 7 days here and since Monday in the screen. | fixed |
| R-024 | Minor | `src/services/exportService.ts:102` | The exported `.db` keeps the WAL flag, so SQLite may need to create side files to read it; `VACUUM INTO` writes one self-contained file. Exports also stay in the app cache after sharing. To verify with Metabase. | fixed |
| R-025 | Minor | `src/services/` | Nine lines use `any` for SQL parameters; `SQLite.SQLiteBindValue` fits. Several types duplicate `src/models` (`MovimientoDetalle`, `FrecuenciaRecurrente`). `actualizar()` and `cambiarEstado()` report success for an id that does not exist. | fixed |
| R-026 | Important | repo | No test covers the services: the only test is the Expo template's. No CI runs `tsc` or tests, and `npm test` runs in watch mode, which never ends in CI. | fixed |
| R-027 | Minor | `app/_layout.tsx` | Recurring rules run only on a cold start. If the app stays in the background past midnight, a due rule waits until the app restarts. | fixed |
| R-028 | Minor | `src/services/movimientosService.ts:204` | `listar()` depends on `this`, so `const { listar } = movimientosService` throws. This matters if the screens keep importing loose functions. *(ran)* | fixed |
| R-029 | Critical | `package.json` | The app does not bundle, so it cannot start: `@expo/metro-config` does not find `expo-asset`, and `expo-router` 4 needs `query-string`, which newer `@react-navigation/core` versions no longer install. *(ran `expo export`)* | fixed |
| R-030 | Minor | `app/(tabs)/ajustes.tsx` | The opening balance uses the `decimal-pad` keyboard, which has no minus sign on iOS, so a credit card cannot start with a debt. | fixed |
| R-031 | Important | `app/(tabs)/historial.tsx:222` | The long-press menu passes four buttons to `Alert.alert`. React Native on Android shows only the first three and makes the dialog non-cancelable by default, so the menu of a `pendiente` transaction drops "Cancelar" and closes only when the user chooses an action. | fixed |
| R-032 | Important | `app/(tabs)/ajustes.tsx:88` | Reloading keeps `recCuentaId` even when its account is inactive or deleted, and `recCategoriaId` even when its category is deleted. A new recurring rule can charge an inactive account, or fail with a generic error. | fixed |
| R-033 | Important | `app/nuevo.tsx:346,381`, `app/(tabs)/ajustes.tsx:365` | These horizontal `ScrollView`s lack `keyboardShouldPersistTaps`. With the keyboard open, the first tap on an account only closes the keyboard, so the transaction can go to the wrong account. | fixed |
| R-034 | Important | `app/(tabs)/ajustes.tsx:165,214` | Nothing blocks a second tap while a category or recurring rule saves, so a double tap creates it twice, and a duplicate rule charges twice every month. | fixed |
| R-035 | Important | `app/nuevo.tsx:212` | Settings creates recurring rules without a category, but the form requires one, so the user cannot edit their transactions without choosing one. | fixed |
| R-036 | Important | `app/(tabs)/index.tsx:66`, `historial.tsx:147`, `ajustes.tsx:90` | A failed load only reaches the console. On the first load, the home screen then shows a balance of 0,00 € and no accounts. | fixed |
| R-037 | Minor | `app/(tabs)/historial.tsx:111` | The pending banner filters the history only once: after the user clears the filter, the route parameter keeps its value and the effect does not run again. | fixed |
| R-038 | Minor | `app/(tabs)/historial.tsx:144` | Every keystroke starts a load and any response overwrites the list, so a slow earlier search can replace the results of the latest one. | fixed |
| R-039 | Minor | `app/(tabs)/historial.tsx:241` | Deleting a transaction has no `try/catch`, so a failure shows no message. | fixed |
| R-040 | Minor | `package.json`, `app.json` | Both files declare version 1.0.0, the Expo template's default, although the app has no release and no run on a phone. Two copies can also drift apart. Keep 0.1.0 in `package.json` only; Expo reads it from there. | fixed |
| R-041 | Minor | `app/(tabs)/ajustes.tsx` | A double tap on "Añadir mensual" saves the rule once, but the second tap finds the form empty and shows "Datos incompletos", as if the rule had failed. *(ran)* | fixed |
| R-042 | Minor | `app/(tabs)/ajustes.tsx:441,532,598` | The three add buttons show only an icon and have no `accessibilityLabel`, so a screen reader cannot name them. | fixed |
| R-043 | Minor | `app/(tabs)/ajustes.tsx:600` | The star that marks a new place as favorite shows its state only by color and shape, so a screen reader can say neither what it is nor whether it is on. | fixed |
| R-044 | Minor | `app/(tabs)/ajustes.tsx:624,638` | In the list of saved places, a screen reader reads the name but not that the row is a favorite switch or whether it is on, and it cannot name the delete button, which shows only an icon. | fixed |
| R-045 | Minor | `app/(tabs)/ajustes.tsx:480,568,820` | The delete buttons of accounts, categories and recurring rules show only an icon and have no label, so a screen reader cannot say what they delete. | fixed |
| R-046 | Minor | `app/(tabs)/ajustes.tsx:812` | The switch that pauses a recurring rule has no label, so a screen reader reads its state but not which rule it belongs to. | fixed |
| R-047 | Minor | `app/(tabs)/historial.tsx:333`, `src/components/LugarSelector.tsx:110,134` | The icons that clear the search, clear the place and close the place selector have no label, so a screen reader cannot name them. | fixed |
| R-048 | Minor | `src/components/LugarSelector.tsx:82,110` | The icon that clears the place sits inside the button that opens the selector. VoiceOver on iOS groups a button with its content, so it cannot reach the icon. The option "Ninguno / No especificar" of the selector does the same. | fixed |

R-001 hides deeper type errors: once an import fails, its uses go unchecked. Run `tsc` again after fixing it.

### Checked and correct

- The balance formula: paid income, expenses and transfers in both directions, with `pendiente` kept apart in `saldo_proyectado`.
- `PRAGMA foreign_keys = ON` takes effect, and SQLite refuses to delete an account that has transactions.
- Creating, updating and deleting a transaction with its tags is atomic when no other write overlaps (see R-010).
- Every query binds its values; none concatenates user input.
- CSV cells with separators, quotes or line breaks are escaped, and the export path matches the `expo-sqlite` default directory on Android and iOS.

## Proposal: reconcile screens and services

The phase 2 screens (`docs/gemini/variants/phase-2/`) type-check with today's services: replacing the UI with them and dropping the two unused phase 3 selectors leaves `tsc` with 0 errors. Phase 3 broke the match by inventing its own function names.

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **A. Adapt the phase 3 screens to the phase 2 services (recommended)** | Keeps the latest design and one service API | Touches five files in `app/` |
| B. Add the functions that phase 3 expects on top of the services | Leaves the screens untouched | Two names for each operation, and hidden mismatches |
| C. Go back to the phase 2 screens | Compiles today; can create tags and deactivate accounts | Discards the latest design; every finding in the services remains |

Renaming the imports still leaves these differences to resolve, and TypeScript misses some of them:

- **Tags:** the form sends `etiquetas_ids`, the service reads `etiquetaIds`. Editing a transaction would lose its tag changes with no error.
- **Filters:** History sends `mes`, `cuenta_id` and `texto`; the service expects `fechaDesde`/`fechaHasta`, `cuentaId` and `busquedaNota`.
- **Balances:** Home reads `id` and `saldo`; the service returns `cuenta_id` and `saldo_actual`.
- **New place:** the screen expects the created object; the service returns its id.
- **Missing in the services:** get one transaction by id, monthly summary with the pending count, and account deletion.
- **Missing in phase 3:** create tags and deactivate accounts. Port both from phase 2.

### Steps

When this proposal was written, the app had never compiled, so no phone held data and changing the schema needed no migration.

1. **Tests and CI:** Jest tests for balances, dates, amounts and export that reproduce the findings, plus a workflow that runs `tsc` and the tests (R-026).
2. **Database:** integer cents, `CHECK` constraints for transfers, new `recurrentes` columns, schema version, one seed, corrected view (R-003, R-004, R-009, R-015, R-018, R-020).
3. **Services:** amount parser, validation, write queue, recurring dates, category deletion (R-008 to R-014, R-016, R-017, R-019, R-021 to R-025, R-028).
4. **Screens:** option A, until `tsc` reports 0 errors (R-001, R-002, R-005, R-027).
5. **Phone check:** run on Android and iOS, export, and open the file in Metabase. Then remove the template files (R-006, R-007).

### Decisions for the owner

| Question | Suggested answer |
| :--- | :--- |
| Do monthly totals count `pendiente` transactions? | No; show them apart |
| Does resuming a paused rule create the missed transactions? | No; continue from the next date |
| What happens on deleting a category in use? | Block it and ask to move its transactions first |
| Does the total balance include deactivated accounts? | Yes, while they hold money |
