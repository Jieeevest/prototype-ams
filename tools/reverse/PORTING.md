# Porting a page from the bundle

prototype-ams rebuilds AMS ICoFR (`/`) and AMS IT (`/it/`) from their minified production bundles. The snapshot to port from is `docs/reference/bundles/2026-12-07/`. The original used React 19, react-router, react-aria-components (RAC) and StyleX; the clone keeps the first three and replaces StyleX with Tailwind 4 (no preflight). Run every command from the project root. `AMS_APP` picks the bundle: `icofr` (default) or `it`.

## Make a draft

1. List the bundle declarations that only your route uses (the root included):
   `AMS_APP=icofr python3 -I -B tools/reverse/page.py local <Root>`
   `page.py routes` maps routes to roots. `page.py refs X` shows what `X` references, and `page.py users X` shows the routes that reach `X`.
2. Dump them and convert:
   `AMS_APP=icofr python3 -I -B tools/reverse/page.py dump <names…> > $SCRATCH/page.json`
   `bun tools/reverse/tojsx.ts $SCRATCH/page.json '' <target file> > $SCRATCH/draft.tsx`
3. The draft:
   - turns `jsx()` calls into JSX, `!0`/`!1`/`void 0` into `true`/`false`/`undefined`;
   - decodes StyleX classes to Tailwind and resolves StyleX merges into `cx()` with exclusive ternaries. These class strings are exact: keep every token;
   - maps known bundle identifiers to project names (`tools/reverse/names-<app>.json`, plus RAC components and duplicate copies of mapped helpers) and writes the import lines, relative to `<target file>`;
   - renames destructured props and a few idioms (`d = useData()`, `n = names(d)`, `navigate`, `role`, `me`). Other locals keep their minified names;
   - lists `// unmapped: …` identifiers: declarations you have not dumped yet, helpers to port into your own file, or (rarely) a shared helper that should be mapped. Lowercase components show up as `<X_name>` tags.

## Write the final file

- Parity first. Keep the element structure, classes, text, aria attributes, conditions, toasts, store mutations and navigation as the draft has them. Do not reword copy or restyle.
- Give minified locals real names, add TypeScript types (record types in `src/apps/<app>/data/types.ts`, `Data` from `../data`), and drop dead code.
- Reuse what exists: components in `src/components/**`, helpers in `src/lib/**` and `src/apps/<app>/*.ts(x)`. The bundle repeats some helpers per module (`nowStamp`, `pushHistory`, `collection` …): use the shared one.
- Style: like `src/apps/icofr/pages/AuditUniverse.tsx` and `Pat.tsx`. Two spaces, single quotes, no semicolons, lines up to ~130 columns. No comments unless the reason is not obvious, no TODOs, no `any` where a real type fits.
- Tailwind gotchas: never add `border-solid` (width utilities already set the style; with no preflight it would draw 3px borders). A StyleX longhand beats a shorthand from a later style, so `pt-3` can survive a later `p-0`; the converter already resolves this.
- Fields the app sets at runtime but the seed lacks: add them to `RUNTIME` in `tools/reverse/gen.py` (read the file right before editing, other people edit it too), then run `python3 -I -B tools/reverse/gen.py <app>`.

## Check it

- `bun run typecheck`: no errors in your files.
- Visual parity: the clone runs at http://localhost:5173 and the original snapshot at http://localhost:5174 (both already running; do not start or stop them). Use playwright-cli with session names of your own, for example `-s=kke-a` and `-s=kke-o`:
  `playwright-cli -s=kke-a open http://localhost:5173/login`, then `localstorage-set ams-signed-in 1`, `resize 1440 900`, `goto <route>`, `screenshot --filename=…`. Do the same in the other session on port 5174.
  Compare with `python3 -I -B tools/reverse/shotdiff.py a.png b.png diff.png` (prints the diff box and the count of differing pixels) and crop with `python3 -I -B tools/reverse/sbs.py a.png b.png diff.png out.png x0,y0,x1,y1`.
  Walk every step, tab and dialog you ported. Switch roles with the top-bar button named "Acting role" and pick the role code. Data lives in localStorage (`ams-icofr-proto-v5`, `ams-it-proto-v4`); after a mutation, use "Reset data" in the sidebar of both apps before comparing again.
- Close your playwright sessions when done.
