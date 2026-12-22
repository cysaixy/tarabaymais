# Turnover tools

Scripts the team uses to check the documents and to build the turnover
package. They stay in this repository; the package leaves them out. They need
Node 24 and no extra packages. The PDFs need Edge or Chrome.

| Script | What it does |
| --- | --- |
| `build-package.cjs` | Builds the turnover package (below) |
| `md-to-pdf.cjs` | Turns a Markdown document into a PDF. The package script uses it. |
| `scan-package.cjs <folder>` | Looks for secrets and real phone numbers in a folder. The package script runs it at the end. |
| `check-links.cjs [folder]` | Checks every link and file path in the documents, here or in a copy |
| `check-api-doc.cjs` | Checks that `docs/API.md` lists every endpoint with the right roles |
| `build-erd.cjs` | Redraws `docs/diagrams/erd.svg` from `schema.prisma` |

## Building the package

```bash
node docs/tools/build-package.cjs --team TeamTarabayMais \
  --demo-dump tarabaymais_demo.sql --form System_Turnover_Form.pdf
```

It copies the files as committed into `../TeamTarabayMais_TarabayMais/`,
outside this folder, and never changes this folder. It refuses an output
folder that already has files in it.

- `--demo-dump` (optional): a plain `pg_dump` of a freshly seeded demo
  database.
- `--form` (optional): the official PGC certification as a PDF, blank or with
  its header typed in. It is copied unchanged; the signatures are added by hand.
- Left out: `.env` files, keys, `node_modules`, builds, logs, uploads,
  `docs/internal/`, this folder and AI-tool files.
- At the end it prints the folder tree and the file count, and scans the copy.
  It stops with an error if it finds a secret.
