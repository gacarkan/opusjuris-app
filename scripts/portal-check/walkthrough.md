# Portal walkthrough

A hands-on list for one person. About 20 minutes.

Do it once a month, and after any change to sign-up or payment. It covers the steps the script must not do:
receiving an email, adding a card, installing, paying, inviting, cancelling.

## Before you start

You need:

- A Windows computer with Word on which Opus Juris Word has never been signed in. The free token is given once
  for each computer, so a computer used for an earlier walkthrough will not show it again (see step 8).
- Two email addresses you can read, never used at Opus Juris before. Call them A (you) and B (the colleague).
- A card you may use for a test.
- The office mailbox open in another window, to see the alerts.

Run the script first: `node scripts/portal-check/check.js --inside`. If it shows a FAIL, fix that first.

The two test accounts stay in the system afterwards. Fill in the table at the bottom of this page and tell
whoever keeps the accounts, so they are not counted as customers.

## Part 1. Register for Word (about 4 minutes)

- [ ] **1. Open the sign-up page.**
  Do: go to https://app.opusjuris.com/join/
  See: the question "What would you like?" with three choices: MCP membership, Opus Juris Word, Both. The price
  list for Word is on the page: one token is $50, the first purchase is at least $400 (8 tokens), no monthly fee.
  It also says you get 1 free token and 7 days to try it, and that no card is needed.

- [ ] **2. Choose Opus Juris Word and fill in the form.**
  Do: choose Opus Juris Word. Type your name and address A. Open the Opus Juris Word Terms link, then tick the
  box. Click Continue.
  See: the terms open in a new tab. Back on the form: "Check your email", and a place for six digits.

- [ ] **3. Receive the code.**
  Do: open the inbox of address A.
  See: an email with a six-digit code, within one minute. Note how long it took. If nothing comes in three
  minutes, look in the junk folder, then stop: this is the fault the checks exist for.

- [ ] **4. Type the code.**
  Do: type the six digits and click Continue.
  See: "Taking you to your account page", then your account page. It shows Opus Juris Word with no tokens yet,
  and says the free token is added when you sign in from Word. The trial shows as not started.

## Part 2. Install Word and sign in (about 5 minutes)

- [ ] **5. Download the installer.**
  Do: on your account page, click the download button.
  See: a file whose name starts with OpusJurisWord-Setup arrives. Note whether Windows warns that the publisher
  is unknown.

- [ ] **6. Install.**
  Do: close Word. Run the installer.
  See: it finishes without asking for an administrator. Its last page says to open Word and click Draft on the
  Home tab.

- [ ] **7. Sign in from Word.**
  Do: open Word. On the Home tab, in the group Opus Juris, click Draft. In the pane, sign in with address A. A
  new code is emailed: type it.
  See: the pane opens on the right. A small sign-in window asks for your email, then the six digits. After the
  code, the window closes and the pane shows the tools.

- [ ] **8. See the free token.**
  Do: go back to your account page in the browser and reload it.
  See: the balance is 1 token. "Free token left" shows 1 token. The trial shows 7 days left. Under My computers,
  this computer is listed.
  If no free token was added: this computer has had one before. That is the rule working, not a fault. Use
  another computer next time.

- [ ] **9. Use one tool.**
  Do: in Word, type a sentence with a case citation and run the citation validation.
  See: the citation is checked. On your account page, under Usage, one citation validation shows, and the balance
  went down by 0.01 token.

## Part 3. Buy tokens (about 3 minutes)

This part spends real money when buying is open. The first purchase is at least 8 tokens. Do it only when you
mean to test payment, and ask for the refund of the unused tokens afterwards.

- [ ] **10. Click Buy tokens.**
  Do: on your account page, click Buy tokens.
  See, while buying is closed: "Buying tokens is not open yet." Tick this box and go to Part 4.
  See, when buying is open: an amount, shown in dollars and in tokens, that you can raise or lower in steps of
  2 tokens. The least is 8 tokens. Click Continue to payment. The payment service's page opens and shows the same
  amount.

- [ ] **11. Pay and come back.**
  Do: pay with the test card.
  See: you are returned to your account page. It says "Payment received" and the balance is higher by the tokens
  you bought.

## Part 4. The membership: card, invoice, cancel (about 4 minutes)

- [ ] **12. Add the MCP membership.**
  Do: on your account page, click Add the MCP membership. The sign-up page opens with MCP membership chosen and
  address A filled in. Type your name, choose a practice area, tick the MCP Membership Agreement, and click
  Continue. Type the new code that is emailed.
  See: the page says the trial is 7 days, then $95 a month. After the code: your account page, with the
  membership marked "No card yet" and the words "Add a card to start your 7-day free trial. Nothing is charged
  until it ends."

- [ ] **13. Add a card.**
  Do: click Add a card. Type the card on the payment service's form.
  See: "Your card was saved. Your 7-day free trial has started." The membership is marked "Free trial" and shows
  the date the trial ends. The card is listed. Nothing is charged today. In the office mailbox: an alert that a
  membership started.

- [ ] **14. Open an invoice.**
  Do: scroll to Invoices and click the first one.
  See: at least one invoice, for $0.00 (the trial). It opens on the payment service's page. If the list is still
  empty one minute after the card was saved, note it.

- [ ] **15. Cancel.**
  Do: click Cancel membership, then confirm.
  See: the question "Cancel your membership?", and the words that you keep access until the end of the period and
  will not be charged again. After you confirm: "Your membership is cancelled. You keep access until" and a date.
  A Keep my membership button appears. Leave it cancelled, so the test card is never charged.

## Part 5. Share tokens with a colleague (about 3 minutes)

- [ ] **16. Invite.**
  Do: on your account page, under Who shares my tokens, click Add a person by email. Type address B. Click Send
  invitation.
  See: "Invitation sent." Address B is listed under Invitations waiting.
  If it says the invitation was made but the email was not sent, and shows a link to copy: either invitation
  emails are switched off on the server (the script's Mail rows say which), or the mail failed. Note it. You can
  go on by opening the copied link yourself in step 18.

- [ ] **17. The colleague receives it.**
  Do: open the inbox of address B.
  See: an invitation email, within one minute, with a link to app.opusjuris.com/member/.

- [ ] **18. The colleague accepts.**
  Do: open the link in a private browser window. The page says "You are invited". Type a name and address B, tick
  the Opus Juris Word Terms, and continue. Type the code emailed to B. Then click Accept the invitation.
  See: after the code, a card that says "You are invited to use Opus Juris Word". After accepting: B's page shows
  the balance B draws on and names you as its holder.

- [ ] **19. The holder sees the colleague.**
  Do: back in your own window, reload your account page.
  See: B is listed under Who shares my tokens. Invitations waiting is empty.

- [ ] **20. Remove the colleague.**
  Do: click Remove beside B, and confirm.
  See: the warning that they stop using your tokens at once. After you confirm, B is no longer listed.

## Part 6. The firm administrator's page (about 1 minute)

- [ ] **21. Sign in as the firm.**
  Do: go to https://app.opusjuris.com/ and type the firm code and the administrator's email of our own firm. Type
  the code that is emailed.
  See: the firm's usage, seats and billing. The figures are filled in, not blank.

## When you finish

- [ ] Sign out of both account pages.
- [ ] Remove Opus Juris Word from the test computer if it is not yours to keep (Windows Settings, Apps).
- [ ] If you bought tokens in step 11: write to info@opusjuris.com from address A and ask for the refund of the
  unused tokens.
- [ ] Tell whoever keeps the accounts which two addresses were test accounts.

| Date | Done by | Address A | Address B | Minutes for the code to arrive | Anything that did not match |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |
