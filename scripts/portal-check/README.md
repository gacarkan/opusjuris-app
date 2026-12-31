# Portal check

A set of live checks for the Opus Juris customer portal. They are not software tests. Each one asks the live
system, read only, one question: would this step of a customer's workflow work right now?

Why it exists: on 2026-12-30 we found that no sign-in email had left the system for two weeks, and that the law
library was refusing every member. Nobody knew. These checks are meant to show a fault like that on the day it
happens.

Nothing in this folder is published. The portal site publishes only the entries named in `PUBLISH` in
`.github/workflows/pages.yml`, and `scripts` is in `HOLD`.

## How to run

From the `opusjuris-billing` folder:

| Command | What it runs | Needs |
| --- | --- | --- |
| `node scripts/portal-check/check.js` | The outside checks | Nothing but the internet |
| `node scripts/portal-check/check.js --inside` | The outside checks and the inside checks | This computer's settings file (`C:\dev\agnus-dei\.env`) |
| `node scripts/portal-check/check.js --inside --deep` | All of the above and the weekly connect flow | The same |

Two more switches:

- `--json` prints the result as JSON, for another program to read.
- `--skip-doors` leaves out the two sign-in door probes. Use it when you run the check several times in a row
  (see "The lock" below).

A run takes about 5 seconds outside and 10 to 40 seconds with `--inside`.

## How often

| When | Command |
| --- | --- |
| Every day | `node scripts/portal-check/check.js --inside` |
| Once a week | `node scripts/portal-check/check.js --inside --deep` |
| Once a month, and after any change to sign-up or payment | The hands-on list in `walkthrough.md` |
| After publishing the portal site or reloading the server | `node scripts/portal-check/check.js` |

The command ends with code 1 when any check failed, and 0 otherwise. A scheduled task can use that to raise an
alarm.

## How to read the result

Each check is one row: the workflow, the step, the result, and a few words.

| Result | Meaning |
| --- | --- |
| PASS | The step works. |
| WARN | Nothing is broken now, but read it. Or: the check could not look ("Not checked"). |
| FAIL | A customer would hit this today. |
| SKIPPED | The check was left out, and the row says why. |

After the table come the count and one line that sums up the run. Then, for every WARN and FAIL, two lines:
"What a customer would notice" and "What to do".

Every run also saves the same text in `scripts/portal-check/reports/`, one file a run, named by date and time.
The reports stay on this computer: the `.gitignore` in that folder keeps them out of the repository.

## The outside checks

These need no secret. They ask the public addresses what any visitor's browser would ask.

### Site and server

| Check | What it means |
| --- | --- |
| Security certificate of each of the four addresses | Days left before the browser starts to warn people away. WARN under 21 days, FAIL under 7. |
| Server answers, and its clock is right | The server says it is well, and its clock is within 2 minutes of this computer's. |
| Server accepts the portal's pages (firm, member, Word) | The server lets pages of app.opusjuris.com call it. If not, every button on the page fails. |
| Portal pages point at the right server | The live `config.js` names api.opusjuris.com. |

### Firm administrator, Register, Member account, Connect Claude or ChatGPT

| Check | What it means |
| --- | --- |
| Each page | The page opens, carries the words that prove it is the right page, still loads its own scripts, and every script, style sheet and picture it loads from our own sites answers. |
| Firm sign-in door | A firm code that cannot exist is refused with "Firm code not found". This shows the route, the database behind it and the refusal all work. Nobody is emailed. |
| Member sign-in door | An address that is not a member is refused. Nobody is emailed. |
| Sign-up door (membership, Word) | A bad email address is refused with "Enter a valid email address." Nobody is registered. |
| Server tells a client where to sign in (two rows) | The two documents Claude and ChatGPT read first carry what a client needs. |
| A call with no sign-in is sent to sign in | The server answers 401 and says where to sign in. This is how Claude and ChatGPT find the sign-in page. |

### Word

| Check | What it means |
| --- | --- |
| Word is offered | The server says Word is on. If not, the sign-up page and the member page show nothing about Word. |
| Word terms on the site are the version the server names | If the two differ, the sign-up page stops offering Word. |
| Free trial: what people are told is what the server gives | The sign-up page states no numbers of its own: its script takes the free token and the trial days from the server. The check confirms that, and compares the server's numbers with the numbers written in the Word terms. |
| Buying tokens is open | WARN while buying is closed: people cannot buy tokens. |
| Installer downloads, and is signed | The file downloads, is larger than 300 KB, and is a Windows program. WARN when it carries no digital signature. |
| Manifest reads, and its addresses answer | The file Word reads to load the add-in is sound, and every address in it on our own sites answers. |
| Pane page, and the sign-in windows | The page Word shows in the pane opens, and so do all the files it loads. |

### Website to portal

One row for each of these pages of opusjuris.com: the home page, /word, /word-setup, /word-tutorial, /mcp,
/mcp-setup and /mcp-tutorial. Every link on the page that points to the portal must open.

## The inside checks (`--inside`)

These read the database (one read-only connection, rolled back at the end) and three files of the server (its
settings, `members.py` and its error log). They change nothing.

| Check | What it means |
| --- | --- |
| Download address the member page hands out | The address the server gives a person who clicks Download answers with an installer. |
| Mail server takes the server's own sign-in | The check signs in to the mail server with the server's own mail settings, then leaves. It sends nothing. FAIL when the sign-in is refused: then no email leaves at all. |
| Invitation emails are switched on | WARN when the server is set not to email invitations to share tokens: the person who invites is then handed a link to pass on by hand. |
| Codes reach people | From the log of sign-in codes: how many were sent and how many failed, in 24 hours and in 7 days. FAIL when the latest one failed. WARN when any failed in 7 days. |
| Last time someone signed in | How long ago the last sign-in was. For reading beside the row above: codes sent and nobody signing in after is a bad sign. |
| Members' licence is active and in date | The law library looks for one row for the members' account. Without it, or with it expired, the law library refuses every member and every Word user. WARN when it expires within 14 days. |
| Library answers a citation for the members' account | The law library is asked to check one well-known citation, as the server asks it. One more try after 25 seconds. |
| Membership agreement: one version | The site's script, the agreement page and the server's file name the same version. If not, nobody can register. |
| Membership offer | The trial days and the monthly price on the sign-up page are what the server gives. |
| People whose trial ends can pay | Counts only: trials running, trials ending in the next 3 days, trials ended with nothing bought. FAIL when buying is closed and anyone is at the end of a trial: they cannot go on and cannot pay. |
| No balance is below zero | Counts only. A small amount below zero can happen by design, when a tool was already running as the balance ran out. |
| Everyone who has Word on their own has a balance | Counts only. A person with Word, not invited by anyone, and no balance of their own cannot be given the free token. |
| The free token was given once only | Counts only. The rule is once for each person and once for each computer. |
| Crashes in the last 24 hours | How many crashes the server's error log holds, and the class names of the errors. Never the messages. |
| Warnings the server wrote in the last 24 hours | The server writes most faults as one plain line, with no crash. This row counts those lines by kind: accounts, sign-in codes, Claude and ChatGPT, Word, members, other. Never the words of a line. |

A row that says "Not checked" means the check could not look (the settings file is missing, the database or the
server's files did not answer). It is a WARN, not a fault of the portal.

Before it opens the database, the check compares this computer's database address with the live server's. If they
name different databases, the database rows say so and count nothing. Other work on this computer can point the
settings file somewhere else, and counts from the wrong database would mislead.

## The weekly check (`--deep`)

It walks the first half of a sign-in from Word, and from Claude or ChatGPT, as a client would: it registers a
client named "Opus Juris portal check", asks to sign in, expects to be sent to the portal's sign-in page, and
asks the server what that page would show. It stops there, before anyone types an email address.

What it leaves behind: nothing. The server keeps no record of a client's registration. The client's id is itself
the registration, signed by the server (see `oauth_server.py` in the back end). If the server is ever changed to
store registrations, each run of this check will leave one record named "Opus Juris portal check", and this note
must be changed.

## The lock

The server counts wrong tries by address: 10 in ten minutes, and the address waits ten minutes. A full run makes
two such tries (the firm door and the member door). So:

- Do not run the full check more than three times in ten minutes. Use `--skip-doors` when trying things out.
- If a door row says our address is locked out, wait ten minutes. It is this computer that is locked, not the
  customers.

## What the check never does

- It creates no account and registers nobody. The two sign-up probes always send a bad email address. Do not
  change that value to a well-formed address: the server would register it as a real member.
- It sends no email and causes none. The door probes use an address that cannot receive mail.
- It never calls the payment service, not even to load its script.
- It writes nothing to the database and changes no file or setting on the server.
- It never prints or saves a password, a key, a token, a database address, a database error's words, anyone's
  email address or name, or the words of a log line. Counts, yes or no, times and class names only.

## What is not covered, and why

| Not covered | Why | Where it is covered |
| --- | --- | --- |
| An email arriving in a person's inbox | The check must not send email. | The mail and codes rows show the two ends. The walkthrough covers the middle. |
| The sign-in service's own sending of codes | It can only be tried by sending a real code. | "Codes reach people" shows each failure after it happens. The walkthrough. |
| Adding a card, buying tokens, invoices, cancelling | They go through the payment service, which the check never calls. | The walkthrough. |
| Anything behind a sign-in (the account pages' figures, usage, seats, the Word balance on screen) | Signing in takes an emailed code. | The walkthrough. |
| The tools inside Word, and the AI tools | They need a sign-in and a computer with Word, and some cost tokens. | The walkthrough (install, sign in, the free token). |
| The installer running on a computer | A script cannot judge an install. | The walkthrough, and the installer's own tests. |
| Continue with Microsoft, Continue with Google | They run on outside sites. | By hand, when changed. |
| Files loaded from outside sites (fonts, the sign-in service's script, the payment service's script, Office's script) | The check visits only Opus Juris addresses. The page rows count them as "outside file sources not checked". | A browser shows it at once: the walkthrough. |
| Each firm's own figures (usage, tokens, seats) | They live in the firm's own project and need the firm's sign-in. | By hand, with the firm. |
| The words on the website about Word's trial | The website is another project. Only its links to the portal are followed. | Read the page when the offer changes. |

## Keeping it right

- Each page row looks for a few words from the page's title (the `PAGES` list near the top of `check.js`). When a
  page's title changes on purpose, change the words there too, or the row will fail.
- The Word prices and rules are not repeated here. The check reads them from the server.
- No packages are installed for this. With `--inside` the database driver and the settings reader are read from
  `C:\dev\agnus-dei\node_modules`.
