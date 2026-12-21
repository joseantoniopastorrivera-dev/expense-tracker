# Architecture

This document describes the design agreed in the Gemini chats (`docs/gemini/`). The code may not follow it yet: `docs/revision.md` tracks every gap.

## Stack

- React Native + Expo SDK 52, TypeScript strict.
- Navigation: Expo Router, with three tabs in `app/(tabs)/` and the `app/nuevo.tsx` modal.
- Storage: SQLite through `expo-sqlite`, offline only, one database per phone.
- Export: `expo-file-system` and `expo-sharing` write the full `.db` file or a filtered `.csv`.
- Analysis: Metabase on a PC reads the exported `.db`.

## Folder layout

```text
app/
  _layout.tsx            Opens the database, runs due recurring rules, root stack
  nuevo.tsx              Quick-entry modal for new and edited transactions (?id=)
  (tabs)/
    _layout.tsx          Bottom bar: Inicio, Historial, Ajustes and a central "+" button
    index.tsx            Home: total balance, balance per account, month summary, latest entries
    historial.tsx        Chronological list with search and combined filters
    ajustes.tsx          Accounts, categories, places, recurring rules and export
    nuevo-placeholder.tsx  Empty route behind the central "+" tab
src/
  db/                    Connection, schema, seed data and the Metabase view
  models/                Domain types
  services/              Business logic: catalogues, transactions, recurring rules, export
  hooks/                 Reload of the screens when recurring rules create transactions
  utils/                 Pure functions: amounts, dates and text
  components/            Reusable UI: place selector, date and time input, transaction row
  theme/                 Colours, radii and spacing
docs/
  architecture.md        This file
  revision.md            Audit board
  gemini/                Original Gemini chats and discarded file versions
```

The Expo template's example files (`app/(tabs)/explore.tsx`, `app/+not-found.tsx`, `components/`, `constants/`, `hooks/`) are still in the repo.

## SQLite schema

Defined in `src/db/schema.ts`. Tables store amounts as integer euro cents; the `*_metabase` views convert them to euros. `PRAGMA user_version` holds the schema version, and the app refuses a database whose version it does not know.

| Table | Columns |
| :--- | :--- |
| `cuentas` | `id`, `nombre`, `tipo`, `saldo_inicial`, `activa` |
| `categorias` | `id`, `nombre`, `padre_id`, `tipo` (`gasto` or `ingreso`), `icono`, `color` |
| `lugares` | `id`, `nombre`, `categoria_id`, `es_favorito`, `notas` |
| `movimientos` | `id`, `tipo` (`gasto`, `ingreso` or `transferencia`), `importe`, `fecha` (YYYY-MM-DD), `hora` (HH:MM, nullable), `estado` (`pagado` or `pendiente`), `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `lugar_id` (nullable), `nota`, `recurrente_id` |
| `recurrentes` | `id`, `concepto`, `tipo`, `importe`, `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `frecuencia` (`diaria`, `semanal`, `mensual` or `anual`), `dia_ejecucion` (1 to 31), `proxima_fecha`, `activa` |
| `etiquetas` | `id`, `nombre` |
| `movimiento_etiquetas` | `movimiento_id`, `etiqueta_id` |

`categorias.padre_id` points to the parent category, so categories form a two-level tree. The view `v_movimientos_metabase` joins each transaction with its source and target accounts, its category and parent category, its place and its tags, so Metabase needs no manual joins. Its `impacto_neto` counts paid income and expenses only. `v_saldos_metabase` gives the current and projected balance of each account.

`CHECK` constraints reject dates and times that do not exist, amounts that are not whole cents, and transfers without a different target account. SQLite refuses to delete an account or a category in use.

## Business rules

- **Balance per account:** `saldo_inicial` + paid income − paid expenses + paid incoming transfers − paid outgoing transfers. A `pendiente` transaction leaves the real balance unchanged until it is marked `pagado`.
- **Total balance:** adds every active account, plus the deactivated ones that still hold money.
- **Income and expense totals:** count paid transactions only and give the pending ones apart.
- **Writes:** `enCola()` in `src/db/database.ts` runs them one at a time, because `expo-sqlite` shares one connection between overlapping transactions.
- **Deletions:** the services refuse to delete an account or a category in use.
- **Recurring rules:** on app start and on return to the foreground, every active rule with `proxima_fecha` on or before today creates its transactions, and `proxima_fecha` moves to the next date. After a short month, monthly and yearly rules return to `dia_ejecucion`. A resumed rule skips the dates it missed while paused.
- **Trusted places:** the place selector lists favourites (`es_favorito = 1`) first and can create a new place on the spot.
- **Export:** the `.db` export uses `VACUUM INTO`, which writes one self-contained file. The `.csv` export covers the current week (from Monday), the current month, the full history or a custom range.
