;(() => {
  "use strict"

  // Shared screens use the same steps and sample images in both manuals. Keep
  // the Mini route and chapter order independent from the Full Suite navigation.
  const chapters = new Map(window.OJManuals.suite.map(ch => [ch.slug, ch]))
  const topics = new Map(window.OJManuals.suite.flatMap(ch => ch.pages.map(p => [p.id, p])))
  function topic(id, changes = {}) {
    const page = topics.get(id)
    if (!page) throw new Error("Missing shared Mini topic " + id)
    const where = page.where.split("·").find(path => path.includes("Mini"))?.trim().replace(/^Desktop or /, "")
    return { ...page, where, ...changes }
  }
  function shared(slug, changes = {}) {
    const chapter = chapters.get(slug)
    return { ...chapter, pages: chapter.pages.map(({id}) => topic(id, changes[id])) }
  }
  const settings = topic("change-shortcuts-and-check-for-updates")
  const day = topic("start-your-day-in-mini")
  const files = topic("locate-a-file-across-folders")
  const mail = topic("search-email-already-filed-on-a-case")
  const draft = topic("build-a-draft-from-time-and-expenses")
  const groups = shared("groups-reviews-chat", {
    "manage-members-across-groups": {
      tip: ["Groups that control case access", "A firm administrator with Manage groups permission must change these rosters. Check the resulting case access before sharing documents."]
    }
  })
  const reports = chapters.get("billing-reports")
  const trust = shared("billing-trust", {
    "apply-trust-funds-to-an-unpaid-invoice": {where: "Mini → Accounting → Trust Accounting → Client ledgers"},
    "reconcile-and-close-a-trust-statement": {where: "Mini → Accounting → Trust Accounting → Reconcile"}
  })

  window.OJManuals.mini = [
    {
      slug: "start",
      title: "Get started in Mini",
      intro: "Install Mini, sign in to the right firm and see what needs your attention on My Day.",
      pages: [
        topic("choose-and-install-your-windows-app", {
          where: "Web → app.opusjuris.com → Download",
          title: "Install Opus Juris Mini",
          lead: "Use your firm’s approved Windows installer. A desktop account can include both Mini and the full desktop app.",
          steps: [
            ["Open your account", "Go to app.opusjuris.com. Enter your firm code and registered email, choose Continue and enter the six-digit code from your email."],
            ["Choose Download", "If Download is available, look for Opus Juris Mini and check the version and release date. Otherwise, ask your firm for the approved installer."],
            ["Check the release", "Alpha is the signed release. Beta is an unsigned build for testing. If Mini is missing, select Refresh and ask your firm administrator to check your access."],
            ["Start Mini", "Choose Download .exe, verify the file and publisher and run the approved setup. Start Opus Juris Mini from the Windows Start menu."]
          ],
          tip: ["Already installed?", "Look for Mini in the Windows system tray. Click its icon to restore the window. Check the installed version under Settings → Mini updates."]
        }),
        topic("sign-in-to-your-firm", {
          where: "Mini → Sign in",
          steps: [
            ["Identify your firm", "Enter the firm code your administrator gave you. Check the code even if you normally use Google or Microsoft."],
            ["Choose how to sign in", "Choose Google or Microsoft and select the work account your firm invited. Follow the browser prompts and return to Mini. To use a password instead, enter your email and password and choose Sign in."],
            ["Finish verification", "If Mini requests a six-digit code, enter it. If you received a temporary password, create and confirm your own when prompted."],
            ["Check your access", "Open Cases and look for a case you know. Check the firm and email in Settings. Viewer accounts have read-only access to Cases and Case Explorer."]
          ]
        }),
        day,
        {
          ...day, id: "use-interactive-help", title: "Find a topic and return to your work",
          shot: "screens/mini-help-overview.png", size: [1340, 850],
          caption: "Help opens the Mini overview. Browse the chapters on the left or search for a task. Choose Back to return to Mini.",
          where: "Mini → Help  ·  Mini → Settings → Help",
          lead: "Open Help from the question mark at the top of Mini or from Settings. The Mini manual opens in a separate frame.",
          steps: [
            ["Start with a task", "Choose a chapter on the left, then a topic. On a small screen, open Chapters first. Try My Day if you want to check what is due today."],
            ["Search the guide", "Press / to focus the search box. Type a phrase such as file search, group tasks or payment. Choose a result or press Enter for the first match."],
            ["Inspect an example", "Select a screenshot to enlarge it. Use + and − to change the size, Fit to see the whole screen and Esc to return to the topic."],
            ["Continue where you left off", "Use Next or Previous for another topic. Choose Back in Mini to return to the app."]
          ],
          tip: ["Share an instruction", "Select Copy link on a topic. If a highlighted address appears, press Ctrl+C to copy it. The link opens the public guide and its sample data."]
        }
      ]
    },
    {
      slug: "shortcuts", title: "Search and commands",
      intro: "Open a file from another Windows app or start a task, time entry or expense using a case reference.",
      pages: [
        topic("find-a-file-from-anywhere-in-windows"),
        topic("start-a-task-time-entry-or-follow-up"),
        topic("use-a-command-to-prefill-a-new-entry"),
        { ...settings, steps: settings.steps.slice(0, 4) }
      ]
    },
    {
      slug: "cases", title: "Cases and access",
      intro: "Check your case access, find a client and update a case record if you are a firm administrator.",
      pages: [
        topic("find-a-case-and-start-work"),
        topic("add-one-case", {
          tip: ["Case numbers", "Keep leading zeros. Use 00000 only for administrative work. To add another client case, first confirm its reference with your firm."]
        }),
        topic("update-tracking-and-case-details"),
        {
          ...topic("open-a-pdf-or-review-a-file"),
          id: "viewer-access", title: "Use a Viewer account",
          where: "Mini → Cases or Case Explorer",
          lead: "A Viewer can look up authorized cases and preview documents. The list of tabs is shorter for this role.",
          steps: [
            ["Check your sign-in", "Open Settings and confirm the firm, email and Viewer label. Return to Cases to search the cases your firm shared with you."],
            ["Read a file", "Open Case Explorer, search for the case and select the document. Mini keeps the preview inside the app. You can also press Ctrl+Shift+J to search by case and filename."],
            ["Request access if needed", "For a missing case or an action such as editing a file, give the case reference and the requested action to your firm administrator."]
          ],
          tip: ["What a missing tab means", "Viewers have Cases and Case Explorer. Other roles can also have limits by case or by feature. The sample screens in this manual show several permission levels."]
        }
      ]
    },
    {
      slug: "files", title: "Case Explorer",
      intro: "Search folders, open files, compare versions and save a working copy.",
      pages: [files, topic("open-a-pdf-or-review-a-file"), topic("save-a-favorite-and-name-a-working-copy"),
        topic("compare-two-document-versions"), topic("capture-a-screen-region-or-reuse-copied-text")]
    },
    {
      slug: "mail", title: "Mail and case emails",
      intro: "Connect a mailbox, check suggested matches and find messages your group has already filed.",
      pages: [topic("connect-a-mailbox-for-automatic-filing"), topic("look-up-an-older-email"),
        topic("resolve-a-message-that-needs-review"), {
          ...mail, lead: "Find a filed email and its attachments from the case without searching your mailbox.",
          steps: [["Load the case", "Choose the client and case in Case Explorer. Check the reference and open Emails."], ...mail.steps.slice(1)]
        }]
    },
    shared("tasks"),
    {
      ...groups, slug: "groups", title: "Groups and document reviews",
      intro: "Find your groups, assign work and route documents to a colleague for review.",
      pages: groups.pages.filter(p => p.where.startsWith("Mini → Group"))
    },
    {
      slug: "chat", title: "Opus Chat",
      intro: "Join a case room, mention a colleague, share files and pin the floating chat window.",
      pages: [topic("choose-a-chat-room-and-mention-someone"), topic("share-a-case-file-and-create-a-task"), topic("open-and-pin-floating-chat")]
    },
    shared("workflows"),
    shared("time-expenses-shipping", {
      "create-a-shipment-and-track-delivery": {
        tip: ["Case visibility", "Only Shipping Admins can create shipments. Members can see shipping and subpoena records for cases they can access. Case restrictions can also limit a Shipping Admin’s list."]
      }
    }),
    shared("shared-calendars", {
      "connect-a-google-or-microsoft-calendar": {where: "Mini → Calendar → Setup → Add calendar"},
      "add-a-caldav-calendar-or-icalendar-feed": {where: "Mini → Calendar → Setup → Add calendar"}
    }),
    shared("mini-pdf-tools"),
    shared("signature-requests"),
    {
      slug: "clients", title: "Clients and retainers",
      intro: "Review a client’s cases, update contact information and retrieve a retainer agreement.",
      pages: [topic("find-or-create-a-client-profile"), topic("review-one-client-across-several-cases"),
        topic("file-and-retrieve-a-retainer-agreement")]
    },
    {
      slug: "invoices", title: "Invoices and payments",
      intro: "Check balances, prepare a bill for review and record a payment or correction.",
      pages: [
        topic("find-an-invoice-or-an-overdue-balance", {where: "Mini → Accounting → Invoices"}),
        {
          ...draft, steps: [["Choose the case", "As a Billing Admin, select Create invoice. Find the case by reference or name."], ...draft.steps.slice(1)]
        },
        topic("add-a-flat-fee-or-a-contingency-fee"), topic("review-finalize-and-save-the-invoice-pdf"),
        topic("record-a-full-or-partial-invoice-payment"),
        {
          id: "reverse-payment", title: "Reverse an invoice payment",
          where: "Mini → Accounting → Invoices → Open → Payment history",
          lead: "Billing Admins can correct an eligible payment on a finalized invoice. A reversal restores the invoice balance and keeps the receipt in history.",
          shot: "screens/mini-reverse-payment.png", size: [1210, 860],
          caption: "The reason field is required. This example shows a returned check and the date of the correction.",
          steps: [
            ["Match the receipt", "Open the invoice. In Payment history, compare the amount, date, method and reference. Select Reverse payment beside the incorrect receipt."],
            ["Describe the correction", "Choose a reversal date from the payment date through today. Enter the reason in 1 to 500 characters. Omit private bank details."],
            ["Verify both entries", "Check the invoice and receipt once more. Choose Confirm reversal. Verify the original payment, offsetting entry, reason and restored balance before recording a replacement."]
          ],
          tip: ["Special cases", "This action does not refund money. For a trust payment, use Trust Accounting. If the payment is posting or has posted to QuickBooks, Mini blocks reversal here. Ask the firm’s accounting contact to review it."]
        }
      ]
    },
    trust,
    {
      ...reports,
      pages: reports.pages.map(p => topic(p.id, {where: p.where.replace(/^Desktop( or Mini)? →/, "Mini →")}))
    },
    {
      slug: "settings", title: "Settings and troubleshooting",
      intro: "Set the PDF viewer preference, restore Mini from the tray or end a session safely.",
      pages: [
        {
          ...topic("place-your-own-signature-image"),
          id: "pdf-default", title: "Choose how PDFs open", where: "Mini → Settings → PDF viewer",
          caption: "The checkbox above Signature image controls the Open PDF button in Case Explorer.",
          lead: "You can choose which viewer opens when you use the Open PDF button in Case Explorer.",
          steps: [
            ["Find the PDF preference", "Select the settings gear. Scroll to PDF viewer and look for Use Mini for the Open PDF button in Case Explorer."],
            ["Set the button behavior", "Check the option for Mini’s PDF viewer. Clear it to use the default PDF application in Windows for that button."],
            ["Check the result", "Return to Case Explorer, select a PDF and use Open PDF. Double-clicking a PDF or choosing it in the floating search always uses Mini."]
          ],
          tip: ["Read-only access", "Viewer accounts use the built-in preview. PDF editing and signature settings require additional access."]
        },
        {
          ...settings, id: "sleep-and-wake", title: "Sleep, wake or sign out of Mini",
          where: "Mini → Settings → System tray",
          lead: "Choose whether to leave Mini available in the background, end your sign-in or quit the app.",
          steps: [
            ["Sleep", "Save open work. Click the window’s close button or select Sleep now in Settings. While signed in, you can still use shortcuts and receive available chat alerts."],
            ["Wake", "Click the Mini icon in the Windows system tray. If it is hidden, expand the tray icons. Opening Mini from the Start menu also brings the window back."],
            ["Sign out", "Before leaving a shared computer, open Settings. Check the account at the bottom, choose Sign out and verify that Mini returns to sign-in."],
            ["Quit", "Choose Quit Mini under System tray to stop the background app and its shortcuts. Launch Mini again when you need it."]
          ],
          tip: ["No response to a shortcut?", "First confirm Mini is running and signed in. Check Keyboard shortcuts for the saved key combination and try another combination if Windows has reserved it."]
        }
      ]
    }
  ]

  trust.pages.splice(trust.pages.findIndex(p => p.id === "reconcile-and-close-a-trust-statement"), 0, {
    id: "closed-trust-payout", title: "Use funds left on a closed or unlinked case",
    where: "Mini → Accounting → Trust Accounting → Client ledgers",
    lead: "A Trust Admin can record an authorized payout when a case is no longer open and its ledger still holds money.",
    shot: "screens/mini-closed-trust-payout.png", size: [1210, 860],
    caption: "The ledger is marked Payout only. The available amount is for this case and bank.",
    steps: [
      ["Find the balance", "Select the bank and search for the client or case. Choose the case marked Closed or unlinked. Compare the case funds with the client-wide balance."],
      ["Choose the action", "Use Pay client for a client payment or Disbursement for another authorized payout. To record a payment toward an eligible final invoice for the same client and case, use Apply to invoice."],
      ["Check the source", "Verify the Payout only ledger, available amount and payee or invoice. Enter the posting date, amount, method where requested, reference and memo."],
      ["Verify the new balance", "Record the transaction. Match its reference to the ledger entry and check the remaining balance. For an invoice, check its payment history too."]
    ],
    tip: ["Payout only", "Deposits are unavailable for closed or unlinked cases. Recording a transaction in Mini does not send money through the bank."]
  })
})()
