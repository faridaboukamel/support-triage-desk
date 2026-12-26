# Support triage desk

A support queue that sorts incoming tickets, drafts replies from a help centre, and hands a ticket to a person when no article supports an answer.

![A ticket with a drafted reply next to the help article it is based on, with the supporting sentence highlighted](docs/queue.png)

This is a personal demo project. Shiftwren is a fictional staff scheduling app, and all tickets, names and articles are made up.

## The problem

Support teams answer the same questions again and again, while the urgent tickets wait in the same inbox. Automatic replies save time, but a confident wrong answer costs more than a slow one. This project drafts an answer only when it can point to the sentence that supports it. An agent approves every reply.

## Features

- Gives each ticket a category and a priority, which an agent can correct
- Drafts a reply from one help article and highlights the supporting sentence
- Escalates a ticket when no article answers it, when it involves security, legal threats or a payment dispute, or when the text tries to give the system instructions
- Keeps a history of every step for each ticket
- Shows tickets by category and priority, the escalation rate, and the questions the help centre could not answer, all calculated with SQL
- Runs without any account in demo mode, or with Claude when you add an API key

| An injection attempt is escalated | Dashboard |
|---|---|
| ![A ticket that tries to give the system instructions, with no drafted reply](docs/escalated.png) | ![Dashboard with the escalation rate and ticket counts](docs/dashboard.png) |

| Dark mode | Phone |
|---|---|
| ![The queue in dark mode](docs/queue-dark.png) | <img src="docs/phone.png" alt="A ticket on a phone" width="260"> |

## How it works

```mermaid
flowchart LR
  T[New ticket] --> G{Guards}
  T --> S[Search 20 help articles]
  G -- instructions in the text --> E[Escalate to a person]
  G -- everything else --> M{Mode}
  S --> M
  M -- demo --> R[Rules and reply template]
  M -- API key set --> C[Claude, fixed JSON schema]
  C --> V{Is the quote really in the article?}
  C -- error or invalid output --> R
  V -- no --> E
  R -- no clear match --> E
  V -- yes --> D[Draft with cited article]
  R -- clear match --> D
  D --> A[Agent edits and approves]
  E --> A
  A --> H[(SQLite: tickets and history)]
```

Tickets about security, legal threats or payment disputes also go to a person in both modes, whatever the model says.

| File | What it does |
|---|---|
| `src/server/search.ts` | BM25 search over the help articles |
| `src/server/guards.ts` | Checks that run before any engine |
| `src/server/rules.ts` | Demo mode: categories, priorities, reply template |
| `src/server/claude.ts` | The Claude API call and its output schema |
| `src/server/triage.ts` | Combines the above and verifies the model's answer |
| `src/server/tickets.ts` | All ticket SQL, including the dashboard numbers |
| `src/web/` | React interface |

## Setup

You need Node.js 22.13 or later. SQLite is built into Node, so there is nothing else to install.

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000. The first start loads 60 sample tickets. Run `npm run seed` to reset them.

For development, `npm run dev` starts the API and the web app with reloading, on http://localhost:5173.

### Using Claude

Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. New tickets and "Run triage again" then use the model in `ANTHROPIC_MODEL`, which defaults to `claude-haiku-5-5`. Sample tickets are always loaded with the rules, so seeding never costs money.

## Accuracy

Measured with `npm run evaluate` in **rules mode with no model**. The rules were tuned on the 60 sample tickets. The other 40 were labelled before the rules were written and were not used for tuning.

| | Held-out set (40) | Sample tickets (60, used for tuning) |
|---|---|---|
| Category correct | 32/40 (80.0%) | 58/60 (96.7%) |
| Priority correct | 37/40 (92.5%) | 60/60 (100.0%) |
| Unsupported question escalated | 15/16 (93.8%) | 20/20 (100.0%) |
| Answerable question matched to the right article | 10/24 (41.7%) | 40/40 (100.0%) |
| Wrong article cited | 1/40 (2.5%) | 0/60 (0.0%) |

The gap between the columns matters. Word matching misses questions that are phrased in an unexpected way, so on new tickets the rules escalate more than half of the questions an article could have answered. They rarely give a wrong answer: one in 40. I kept the held-out result as it was instead of tuning the rules to those tickets.

Claude mode has not been measured, because I have not run it with a paid key. `npm run evaluate -- --claude` runs the same test set against the model. Add `--errors` to list each mistake.

Both sets are small, and the same author wrote the tickets, the labels and the articles. Treat the numbers as a check on this demo, not as a prediction for real customers.

## Tests

```bash
npm test            # unit and API tests
npm run test:e2e    # browser tests, after: npx playwright install chromium
npm run typecheck
```

The tests cover invalid model output, invented quotes and links, API failures, prompt injection, and the rule that unsupported questions are never answered. The Claude client is tested against a local stand-in for the API. GitHub Actions runs everything on each push.

## Limitations

- There is no sign-in, so the server only accepts connections from the same machine.
- Approved replies are saved to the ticket history. No email is sent.
- Demo mode only understands English. Tickets in other languages are escalated.
- The prompt injection check looks for known phrases and will miss new ones. The stronger protection is that triage has no tools: it can only suggest text, which an agent reads before anything happens.
- Checking the quote proves that the model used a real sentence. It does not prove that the rest of the reply is correct.
- `node:sqlite` is still marked experimental in Node 22.

## Next steps

- Measure Claude mode on the held-out set
- Use embeddings next to BM25 to catch questions phrased in unexpected ways
- Add sign-in and assign tickets to agents
- Learn from corrections by adding them to the test set

## Licence

[MIT](LICENSE)
