<p align="center">
  <img src="docs/gemini/imagen-prototipo-app.png" alt="Target design of the app: the home screen with balances on an iPhone and the new transaction form on an Android phone" width="100%">
</p>

<p align="center"><b>Expense Tracker: an offline expense app for Android and iOS that keeps every record on the phone and exports it for analysis in Metabase.</b></p>

<p align="center">Target design, generated with Gemini. The current build has the same screens in a light theme.</p>

---

## About the project

Two people use the app, one phone each. It needs no account, server or connection: SQLite stores the data on the phone, and a `.db` or `.csv` export takes it to a PC.

The project is also an experiment. Gemini wrote all the initial code across separate chats, and that code went into the repository untouched. An audit then logged the problems, and small pull requests fixed them with tests (see [The review](#the-review)).

**Status:** in development. CI type-checks, tests and bundles the app on every pull request, and the app passes its flows on an Android emulator. No phone has run it yet.

---

## Features

- **Transactions:** record expenses, income and transfers, with optional time, place, tags and note.
- **Balances:** see the real balance of each account, with pending transactions kept apart.
- **History:** search by note, place or category, and combine filters.
- **Recurring rules:** create daily, weekly, monthly or yearly transactions when they fall due.
- **Trusted places:** list favourite places first, and add new ones from the form.
- **Export:** share the full database, or a CSV for the week, the month or the whole history.

The interface is in Spanish.

---

## Stack

| Area | Technology |
| --- | --- |
| App | React Native 0.76, Expo SDK 52, TypeScript in strict mode |
| Navigation | Expo Router |
| Storage | SQLite through `expo-sqlite` |
| Export | `expo-file-system`, `expo-sharing` |
| Tests | Jest, running the real SQL on Node's built-in SQLite |
| CI | GitHub Actions |
| Analysis | Metabase, reading the exported `.db` |

---

## How it works

```mermaid
flowchart LR
  UI["Screens<br>app/"] --> S["Services<br>src/services/"]
  S --> DB[("SQLite<br>src/db/")]
  DB --> E["Export<br>.db or .csv"]
  E --> M["Metabase<br>on a PC"]
```

- **Money in integer cents:** sums avoid floating-point drift.
- **Two layers of validation:** the services explain the error to the user, and `CHECK` constraints protect the database.
- **One write at a time:** a queue stops overlapping transactions from cancelling each other.
- **Views for analysis:** Metabase reads transactions already joined with their accounts, categories, places and tags.

[Architecture](docs/architecture.md) covers the schema and the business rules.

---

## Getting started

You need Node 22.13 or later. Android builds also need Android Studio; iOS builds need a Mac with Xcode.

```bash
git clone https://github.com/joseantoniopastorrivera-dev/expense-tracker.git
cd expense-tracker
npm install
npx expo run:android   # or: npx expo run:ios
```

Run the same checks as CI:

```bash
npx tsc --noEmit
npm test
npx expo export --platform android --platform ios
```

---

## The review

Each Gemini chat wrote one layer without seeing the others, so the first version neither compiled nor started. Some of the problems the audit found, all fixed since:

| Problem | Before | After |
| --- | --- | --- |
| Type check | 38 errors | 0 errors |
| Typing `1.234,56` | Saves 1.23 € | Saves 1,234.56 € |
| Two simultaneous transactions | Saves neither | Saves both |
| Transfer without a target account | Money disappears | Rejected |
| Monthly rule due on the 31st | 31 Jan, 28 Feb, 28 Mar | 31 Jan, 28 Feb, 31 Mar |

- [Audit board](docs/revision.md): every finding, with its severity and status.
- [Original chats](docs/gemini/): the Gemini conversations, in Spanish.
- [Changes since the original code](https://github.com/joseantoniopastorrivera-dev/expense-tracker/compare/39c4315...main): the full diff.

---

## Repository layout

<details>
<summary><b>Files and folders</b></summary>

| Path | Purpose |
| --- | --- |
| `app/` | Screens and navigation |
| `src/services/` | Business logic: transactions, catalogues, recurring rules and export |
| `src/db/` | Connection, schema, seed data and Metabase views |
| `src/components/` | Reusable interface parts |
| `src/utils/` | Pure functions for amounts, dates and text |
| `docs/` | Architecture, audit board and original chats |
| `.maestro/` | Maestro flows for the Android emulator |
| `.github/workflows/ci.yml` | Type check, tests and bundle |
| `.github/workflows/android.yml` | Emulator run, started by hand |

</details>

The domain keeps its Spanish names (`cuentas`, `movimientos`, `lugares`) until a planned rename to English.

---

## Maintainer

| | Name | GitHub | Role |
| --- | --- | --- | --- |
| <img src="https://github.com/joseantoniopastorrivera-dev.png?size=120" width="60" height="60" alt="José Antonio Pastor Rivera"> | **José Antonio Pastor Rivera** | [@joseantoniopastorrivera-dev](https://github.com/joseantoniopastorrivera-dev) | Creator |

---

## License

MIT. See [LICENSE](LICENSE).
