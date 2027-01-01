# Opus Juris Accounts portal

Where a firm's administrator signs in to see the firm's usage, tokens and
seats, and to manage billing (a card or bank account, invoices). One static
page, no build, published to GitHub Pages from `main` at app.opusjuris.com.
The Sign in link on www.opusjuris.com points here.

## Developer → API tokens

Sign in with the firm administrator account and **Manage API keys** permission.
Choose **New API token**, give the integration a name and check its permissions.
The Intranet preset selects **Never expires** and read access to cases,
timesheets and expenses. Clear **Never expires** for a limited lifetime of
1–365 days (90 by default). Existing tokens keep their original expiry.
Copy the secret once and save it in the intranet’s
**Settings → Opus Juris** alongside the API base URL shown here. The list shows
the token hint, permissions, expiry and last use. Use **Edit permissions** on an
active API token to change read or write access, then **Save permissions**.
The same token uses its new permissions on the next request. Its name and
expiry stay the same. Revoke the token to remove all access.

The Suite backend provides `/api/dev/api-tokens`, `/api/dev/api-token-create`,
`/api/dev/api-token-update` and `/api/dev/api-token-revoke` and requires the
firm and portal migrations. Permission editing uses the existing scopes column
and is available when the server advertises `supports_scope_edit`.
The existing MCP credentials and tools have their own endpoints.
Run `node --test test/developer/api-tokens.test.js` with Playwright and Chromium
or set `CHROME_PATH` to the installed Chrome executable. These tests run offline.

## Files

- `index.html`, `app.js`: the page. Opus Juris staff (the staff code and an owner's email)
  see the company screen instead: Firms, Invoices and Health (one page of
  lights, green, red or grey, from the back end's `POST /api/admin/health`; a
  red or grey light carries its reason as a tooltip).
- `join/` and `member/` (`member/member.js`, `member/member.css`): MCP-only
  members (one person, no firm, $95 a month after a 7-day trial). `/join/`
  registers (name, email, emailed code); `/member/` is their sign-in and
  account: the membership, cards (at least one active; the default is
  charged), their practice areas (asked on `/join/`: one required, two more
  optional; changed on `/member/`), how to connect Claude or ChatGPT, invoices. Back end:
  `/api/member/...` (see "MCP-only members" in the back end's README).
- `member/forms.js`: the menus (with a search box, over a plain `<select>`), the
  warning under each field and the "are you sure" question, used by `/join/` and
  `/member/` in place of the browser's own. Raise the `?v=` on `member.css`,
  `forms.js` and `member.js` together when any of them changes.
- `member/word.js`: Opus Juris Word, the Word add-in sold on its own (no monthly
  fee; prepaid tokens). It adds to `/join/` the choice of the MCP membership,
  Word or both, and to `/member/` the balance, buying tokens, usage, who shares
  the tokens, the computers, the download and an invitation's link
  (`/member/#invite=...`). The holder may allot each person who shares
  the tokens a number of them (on the person's row, or with the invitation): a
  ceiling on that person's whole use, raised to give more. The holder also sees
  what each person used this month. Nothing of it shows unless the back end answers
  `POST /api/addin/about` with `{ ok: true, on: true }`; any other answer, or
  none, leaves both pages as they were. The prices and rules are stated once,
  at the top of that file. Raise its own `?v=` when it changes.
- `agreement/word-terms.html`: the Opus Juris Word Terms (a DRAFT until the
  owner approves the text). Its `oj-terms-version` must be exactly the back
  end's `WORD_ADDIN_TERMS`, or the pages do not offer Word.
- `installer/`: the Windows installer of Opus Juris Word, for one Windows user
  and without administrator rights. `node installer/build.js` writes
  `installer/dist/OpusJurisWord-Setup-<version>.exe` (not committed) from
  `word/manifest.xml` as it is then, so it is built again when the manifest
  changes; `--sign` signs it and its uninstaller with the desktop app's signing
  hook. It needs the makensis that electron-builder keeps on the computer. What
  an install does is at the top of `installer/opus-juris-word.nsi`; tests:
  `node --test "test/installer/*.test.js"` (a real install by a test build, in a
  folder and a registry key of the test's own).
- `test/account/`: tests of `/join/`, `/member/` and `/connect/` in jsdom, the
  back end stubbed: `node --test "test/account/*.test.js"` (jsdom is read from
  `C:\dev\agnus-dei\node_modules`). `baseline/` holds the pages as they were
  before Word, which the Word-off test compares against. `word-server.js` is the
  stubbed back end; `word-stub.test.js` compares its answers with the back end's
  own code when `opusjuris-backend` is beside this project, so the stub cannot
  drift from it. `publish.test.js` checks what the site publishes (below).
- `agreement/`: the MCP Membership Agreement members accept on `/join/` (a
  checkbox; the back end refuses a registration without it). Its version is
  `TERMS_VERSION` in `member/member.js` and in the back end's `members.py`.
- `connect/`: the MCP sign-in page; "MCP member" signs a member in with an
  emailed code instead of a client code and password. A sign-in asked for by
  Opus Juris Word (the back end says `product: "word"`) goes straight to that
  emailed code, with the product's own words.
- What is published (`.github/workflows/pages.yml`): only the site itself, copied
  into `_site`: `CNAME`, `index.html`, `app.js`, `config.js`, `assets/`,
  `agreement/`, `connect/`, `join/`, `member/`, `open/`, `word/`. Not served:
  `README.md`, `scripts/`, `test/`, `installer/` and every entry whose name starts
  with a dot. A new entry at the top of the repository is added to the workflow's
  `PUBLISH` or `HOLD` list; one that is in neither stops the publish.
- `config.js`: the vendor project's public URL
  and anon key (public by design) and `apiBase`, the back end's address.
- Sign in: Account Ref No + admin email, then a one-time code emailed to that
  address. The code is checked by Supabase Auth; the back end then checks that
  the signed-in email is the admin email of that account.
- The back end is Python on PythonAnywhere: the `opusjuris-backend` repo
  (Flask, `/api/...`). The database stays Supabase: the vendor project holds
  the accounts (`portal_accounts`, migration 206 in the app repo); each firm's
  own project answers for its usage, tokens and seats.
- Card and bank numbers are entered on a Stripe Checkout page and never reach
  this site, the back end or the database. Only Stripe's customer id is stored.

## Go live, in order

1. **Back end.** Follow the README in `opusjuris-backend` (PythonAnywhere web
   app, `.env`, reload). Put its address in `config.js` as `apiBase`.
2. **Vendor Supabase project.** Run migration 206 (the accounts table) and
   create the first account by hand (the INSERT in the migration's header).
   Auth must email a code, not a link: Authentication, Email Templates, Magic
   Link, `{{ .Token }}` in the body.
3. **This page.** Push `main`. In the repo's Settings, Pages: source `main`,
   custom domain `app.opusjuris.com` (the CNAME file sets it), enforce HTTPS
   once the certificate is issued.
4. **DNS at GoDaddy.** A CNAME record: host `app`, value `gacarkan.github.io`.
5. **Stripe.** Test mode first (`sk_test_` in the back end's `.env`), then the
   live key.
