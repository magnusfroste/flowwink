# Changelog

All notable changes to FlowWink will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Release process: [docs/operators/release-process.md](docs/operators/release-process.md).

## [Unreleased]

### Changed
- **A dialog's title is a sentence.** 121 admin dialogs had a title like "Delete contact?" and 48 had one like "New Journal Entry" or "Delete Newsletter?". The 48 are now "New journal entry" and "Delete newsletter?", and a guard keeps Title Case out of admin dialog titles. Button labels are not changed.
- **A failed read says so.** The accounting dashboard's cards (result, tax, VAT, periods, events to book, needs attention, agent activity) and the archive card drew "No data yet." both when there was nothing and when the read FAILED. A "Needs attention" card that could not be read looked like nothing needed attention. A failed read now says "Could not be read just now. Reload the page to try again.", and an empty card says what will appear there ("Nothing is booked this year yet.", "The books have not been checked yet."). The consolidation and cash-flow tabs put their error through `errorInWords`.
- **Nobody is "Unknown".** When a name was missing, these places now show what we know, or say what happened, instead of "Unknown":
  - **Orders list:** an order without a name used to say "Unknown" above the customer's own e-mail. It now shows the e-mail.
  - **Users list:** a user without a name now shows their e-mail.
  - **Order and return pages:** "No name given".
  - **Services and dunning:** "No customer given".
  - **Stock:** a deleted product is "A removed product".
  - **Timesheets:** a deleted project is "A removed project", and a user who is gone is "A former user".
  - **Wiki:** the line under the title says "Someone" when the author is gone.
- **An error says what failed, in words.** A toast like "Delete failed: new row violates row-level security policy…" used to lose its first half when it was translated. It now reads "Delete failed: You don't have permission to do this…", and a machine prefix such as "TypeError:" is dropped. Errors drawn on the page are translated the same way:
  - Payslips, Project changes, the agent's day, e-invoicing, the invoice-basis export and Knowledge gaps.
  - The public order lookup shows its own sentence instead of the database's.
- **A yes is a yes.** Some places printed a stored value as the machine writes it:
  - **What an agent asks to do, in the approval queues:** a field read "true" or "false".
  - **A Flowtable card:** a ticked box read "true" and a multi-choice field showed its options run together with no spaces.
  - **A booking's answers:** an answer given as an option showed "[object Object]".

  `valueInWords` now words each of these: "Yes" / "No", "a, b", the option's label.
- **A count is right for one.** About a hundred admin places printed a count beside a plural noun, so a list with a single row read "1 deals", "1 employees", "1 pages", "1 categories". `countOf(n, 'deal')` now words both: "1 deal", "3 deals". Covered: the pipeline tiles, payroll, imports and exports, the bulk dialogs and the toasts. A guard keeps the raw shape out of the admin.
- **A stored code reads as words.** Some admin screens printed the database's own code where a person reads a word. They now print plain words:
  - the journal's source column ("order_paid" → "Order paid", "invoice_issued" → "Invoice issued")
  - what an approval is about ("purchase_order")
  - a contact's source ("chat_widget")
  - a salary row's origin ("revision")
  - an e-mail suppression ("hard_bounce")
  - a POS payment method, a bank transaction's source, an SLA's record type, a service order line's kind, a KB revision's action, and an exchange rate's source

  A ratchet keeps new raw codes out of the admin. The machine room (HTTP methods, workflow triggers) keeps its codes.
- **Things are named, not shown as the start of their id.**
  - A restaurant table read "sale 3fa8b2c1". It now says "Sale open".
  - The manufacturing feed showed who did a step as "9c1e0d42…", in the list and in the user filter. It now shows the person's name.
  - Shipping and Returns printed the order as eight bare characters. They now show the order number the order pages use (`#…`).
  - The depreciation table's "JE" column showed half an id. It now says "Booked" or "Not booked".
  - An advance without an employee name now reads "A former employee".

  The shared name lookup knows people (`person` → profiles), and a ratchet keeps new id fragments out of the admin.
- **A date reads as a date.** Fifteen places in the admin printed a stored date as the database keeps it, beside screens that write "31 dec. 2026". Examples: "Issued 2026-12-01 · Due 2026-12-31" on an agreement's invoices, "starts 2027-01-15" on an employment contract, a task's due day, a time entry, a received delivery, an expiring lot, a credit note, a fixed asset, an exchange rate. They now read in the site's own format. A timesheet invoice's lines date each entry the same way. The books keep their ISO dates on purpose (a verification is printed the way it is filed). A guard keeps raw dates out of the admin.
- **A deal's figures read alike.** The deal page, the board and the pipeline card showed a deal's value as "48 000 kr". The deals page's tiles and a contact's Deals card showed the same figure as "48 000,00 kr · ~38 400,00 kr weighted". They now all drop the trailing ",00". The site's decimals setting (whole kronor) still decides where it says so.
- **A visitor is asked in the site's own dialog, in their language.** The last two questions in the browser's grey box were on pages a visitor or a customer opens: deleting your newsletter data and ending a meeting for everyone. They now open the site's dialog. Its buttons say what will happen, in the visitor's language: "Radera alla mina uppgifter" / "Avbryt", "Avsluta för alla" / "Avbryt". Nothing on the site uses the browser's box any more, and a guard keeps it that way.
- **The browser tab says where you are.** Every admin page was a tab called "Website", so ten open tabs were ten tabs of the same name. A tab now reads the page's heading and the business: "Erik Lund · Nordbrygg", "Invoices · Nordbrygg", "INV-2026-00042 · Nordbrygg". It follows the heading as a record loads, and a new page gets it without doing anything.
- **The admin asks in its own dialog before something is gone.** About 45 questions ("Delete this invoice?", "Revoke this agent?", "Discard unsaved changes?") came up in the browser's grey system box, headed "localhost says" and with OK / Cancel whatever the question. They now open the site's own dialog, whose button says what will happen ("Delete", "Revoke", "Send" …) and is red when it takes something away. Twenty buttons that deleted a saved record at once — a document, a time slot, a team, an appendix, a rate, a custom theme — now ask first. Removing a row from a form you have not saved yet still happens at once. A guard keeps the browser's box out of the admin.
- **An icon button says what it does.** About 220 buttons in the admin were an icon alone — a bin, a pencil, an X, an arrow — with nothing to say what they do. Hovering one now shows its name ("Delete", "Edit", "Reject", "Clear", "Next" …), and a screen reader reads it. The name follows the icon and what the button does (an X that rejects a leave request says "Reject", one that empties a search says "Clear"). A guard keeps unnamed icon buttons from coming back.
- **The admin fits a phone.** On a phone the buttons at the top of a page ran off the right edge — often the primary one ("New invoice", "New deal", "New product") — and a row of tabs was cut off mid-word. The page header's buttons now wrap onto a second line, a row of tabs scrolls sideways, and the toolbars of Bookings, Pages, Orders, Calendar, Docs and Role permissions wrap too. Measured in a browser on about sixty admin pages at phone and tablet width; the computer layout is unchanged.
- **A template install is quiet until it has something to say.** The install switches notifications off while it works and gives one summary at the end — but that switch only held for a few places; most of the admin's notifications still popped up one after another during an install. It now holds for every notification.
- **What went wrong reads in words.** An error message used to show the database's own sentence ("new row violates row-level security policy for table …", "duplicate key value violates unique constraint …", "Failed to fetch"). Every error toast now says it plainly — no permission (and where an admin grants it), already exists, still in use, a required field is empty (which), the session expired, the server could not be reached, the site needs an update. A message a page wrote itself is shown as written. The translation is in one place (`src/lib/error-in-words.ts`), called by both toast layers, so the hundreds of call sites did not change.
- **A status reads as a word.** Some sixty places in the admin — purchasing, HR, maintenance, field service, newsletters, surveys, payroll, recruitment and more — printed the stored code of a status, stage, priority or kind ("in_progress", "pending_approval"). They now read "In progress", "Pending approval" (`codeInWords`, `src/lib/code-in-words.ts`), and a guard keeps a bare code from coming back.
- **A link says what it points at.** A document linked to a record, an SLA breach and a blog comment showed the record's kind and the first characters of its id ("Linked to: invoice · 3f2a9c1e", "post 8b1c…"). They now name it — "INV-2026-00042 · Acme", the post's title, the case's number and subject — and link to it. One reader (`useEntityNames`) says what a reference is called, for every kind the platform links; the message log uses it too, and an invoice there now opens the invoice instead of the list.
- **The machine's names stay out of the way.** An order, project, return or product no longer shows its internal id or Stripe's reference numbers in the side panel; an admin finds them under **Technical details**, folded at the foot. When the platform pauses something the agents do because it kept failing, the FlowPilot page tells the admin in words ("Something the agents do was paused" — the name, **Turn back on**) instead of a red "Self-Healing Alert" with a code name, and colleagues who cannot turn it back on are not shown it. The role permissions table names each module and its area instead of its internal key. On the dashboard, **Needs attention** lists only what the reader can act on — a salesperson is no longer told about pages waiting for review.
- **A person can steer an agent's task updates.** An agent on the MCP gateway was held to one comment per task per day, the rule that stops the heartbeat from repeating itself, even when a person was writing through it. Developer → MCP Keys now has a switch on each key, "A person steers this agent". When it is on, that key's task comments are not limited to one a day. Nothing else changes: an unanswered question still stands, and high-stakes writes still wait for approval. Only a signed-in person can turn it on; an agent cannot mark its own key.
- **An approval says what you say yes to.** A request on the Approvals page was titled by its type and record id ("purchase_order" and a long code), and the approver had to look the record up elsewhere. It now reads like the business: "Purchase order PO-0042 · Acme Bygg AB", linked to the record, with the amount, who has to approve it ("someone in Accounting", "an admin") and who asked. An agent's action is named in words ("Send invoice for order"), and what the agent proposes, under Requests and under Staged, is a list of fields instead of a block of code. Everything the action will run with is still shown. The rules list shows types and roles the same way.
- **The menu shows the places people work, not their settings.** Nine settings pages left the sidebar and open from the page they belong to: pipeline stages (Deals → Stages), quote templates (Quotes → Templates), contract templates (Contracts → Templates), units of measure (Products → Units), the POS audit (Point of Sale → Audit), currencies (Accounting → Currencies, when multi-currency is on), dunning (Subscriptions → Dunning, when it is on), meeting polls (a tab under Bookings) and social posts (Growth → Social posts). Each is still found by search (⌘K) and its address still works. **Automations** is shown to admins only — only an admin could change one before as well; a colleague opened a page where nothing could be done.
- **The dashboard and the header say what a person can act on; the machine room waits under System.** Several things an owner met every morning were the platform talking about itself. A red box about "site_settings", "edge functions" and "Sync skills from code" no longer pops up on every page while a part is missing: the setup checklist and System → Observability say it. The admin's starting dashboard no longer carries "Automation Health" (run counts, error rate, raw errors) or the "FlowPilot" card (heartbeat, error rate). Automation Health can still be added under Customize, and now appears only when an automation has stopped or keeps failing, naming it in one line. "Agent work" names what an agent did in words ("Manage quote · send") instead of wire names, and only admins see what agents were refused or failed at. The setup card on the dashboard lists only the decisions a person makes (AI provider, site address, modules) and never comes back because one check could not be read; the technical layers are named only by count, with a link to System. Business Pulse draws no health ring without a score and no longer counts FlowPilot actions as a business figure. There is one bell instead of two: FlowPilot's unread messages are a row in it; approvals and actions an agent proposed are one row, "Waiting for your approval"; what an agent did on its own is listed but no longer counted on the badge; an integration change opens Integrations.
- **A project is a page, built like a contact.** Opening a project now opens its own page, with an address you can copy and share; before, a project was shown beside the list and a link to it only worked once. The middle is the project: its name, one line (active or completed, client, deadline, private), the summary figures and the board, areas, timeline, milestones and capacity. **Activity** (closed until opened, so the board keeps its width) holds what changed, the reports written about the project and what agents did in it; the **side panel** holds client, description, deadline, budget and visibility, with Ask in its head. Edit and Delete are in the menu on the project's name. The project list stays on the left and can be put away; Projects still opens on the list, the tasks across projects and what changed. Old links (`?project=`) lead to the new page.
- **The reminder plan comes before the aging report.** Under Invoices → Aging Report the Payment reminders card sat below the list of customers, so a business with many of them scrolled past every one to find how they are reminded. It is the first thing on the tab now.
- **An agreement drafted from the deal's next step keeps the quote's term.** "Draft the agreement" on a deal opens the quote with the agreement dialog on it. The dialog opened as soon as the quote's row had arrived, before its lines and term were in the form: it showed one month's total as the agreement's value and no dates, so the agreement had no start or end and the services it started carried no commitment. It opens when the form is seeded now, with the term's dates and the whole term as the value.
- **An invoice with no agreement is reminded too.** Payment reminders went out for an agreement's invoices only. An invoice made by hand, from a quote or from timesheets was never reminded by itself: the run that would do it was not scheduled, and could not be, because it wrote a reminder for every overdue invoice every day it ran. Now an automation runs every morning and e-mails a reminder for each such invoice that was mailed to the customer, is unpaid and has reached a day of the business's plan: 7 and 14 days after the due date until you say otherwise. The plan is under **Invoices → Aging Report** (a switch and the days, read back in words); an agreement's invoices keep the plan on the agreement. The same three limits apply: one reminder per invoice and day in the plan, none for a day that passed more than three days ago, none twice within two days. An invoice the customer was never e-mailed is held back and the answer says so. An agent cannot change the plan; a person does. The old daily reminder ladder (`invoice_dunning_actions`) is no longer written.
- **The sales chain speaks the seller's words.** Read as a seller on the staff path's screenshots, from deal to invoice. A quote line and an invoice line name every field (Quantity, Price per month excl. VAT, Discount %, Billing, Variant) where a filled line was boxes with nothing over them. The head of a quote says its price as the deal does (per month, the term, excl. VAT) where it gave one month with tax; its box says Per month, Per year and Order value where it said MRR, ARR and Total contract value, and "Contract term" where it said "Binding term". A quote and an agreement lead back to their deal ("Open the deal"), and the agreement's page shows its number and the quote it came from. The deal's card offers a quote once (it said "Create Quote" in its head and again in the step under it) and not beside an agreement. The agreement's billing takes the tax rate as a percentage (it asked for "0.25 = 25%"), says "Periods per invoice" for "Every N intervals" and "Run the morning's invoicing now" for "Run billing sweep". The services list and the agreement's text lost their machine-room lines ("Stripe subs sync via webhook…", "Markdown is the source of truth. ClawWink (via MCP)…"). A guard scans the chain's admin files for such words; the count may only shrink.
- **The aging report counts on today.** Invoices → Aging Report read 0,00 kr in every age bucket, on the cards and on each customer's row, and "As of —", beside a right total outstanding. The admin asked for the report with a null date; a parameter's `DEFAULT CURRENT_DATE` answers an argument that is left out, not a null, so every invoice was counted against no day. `ar_aging_report` now reads a date that is not given as today on the business's clock (the day the reminders count on), and the admin leaves the date out. An agent that sent `p_as_of: null` got the same empty report. A scanner for the shape (a browser call that sends `value || null` for a parameter whose function gives it another default and never asks if it is null) found one more: every goods receipt made under Inventory → Receiving was stored without a received date. The guard holds the count at zero.
- **A quote line shows its amount without tax, whoever wrote the quote.** A quote an agent wrote showed each line as "1 × 16 500 kr / month" with 20 625 kr to the right: the line's amount with tax, beside a unit price without it. The same quote written by hand in the admin showed 16 500 kr. The customer's quote page and the quote mail now show the line before tax for every quote; subtotal, tax and total under the lines are unchanged. Signatures taken from now on are stamped `sha256-quote-v4`; earlier signatures are untouched.
- **The pipeline says how much of it customers have in hand.** The pipeline value on the deals page was one sum of what customers had been offered and what sellers hoped for. It now says both: "1 200 000 sent to customers · 800 000 estimated". A deal counts as sent when a quote of it is out or accepted, or when an agreement drafted straight from it is out for signature; such a deal now reads **Quoted** instead of Estimate, and its lines are the agreement's and cannot be changed on the deal while the customer is reading them. Declined or withdrawn, the deal is an estimate again. An agent reads the same split in `lead_pipeline_review` (`forecast.open_by_source`).
- **An agreement straight from the deal, without a quote first.** A business whose customer signs an order had to send a quote, have it accepted and only then draft the agreement, because the prices, the monthly fee and the services reached an agreement only through a quote. A deal that says what is sold now offers "Draft agreement" beside "Create quote". The agreement takes the deal's lines as they are: its price table, what it bills per month or year, one service per recurring line when it is signed, and the one-off fees on the first invoice. What the customer signs is that copy; changing the deal afterwards does not change the agreement. Sending it for signature moves the deal to Negotiation, the signature wins it. An agent drafts one with `manage_contract create` and `deal_id`. An agreement drafted from a quote works as before.
- **A return is a page, built like a contact.** Opening a return in the returns list now opens its own page, with an address you can copy and share, instead of a drawer with four tabs. The middle is the return: its RMA number, one line (status, reason, customer, order, opened), what the customer said, the items — now with the product's name — and the refund (items, restocking fee, refunded, left to refund). The next step is the page's primary action: Approve, Receive, Inspect or Refund. **Activity** (open by default) holds the return's history, pickups, what goes back to the supplier, notes and tasks, and what agents did with it; the **side panel** holds the customer, the order, the return label and the confirmation mail, and internal notes, with Ask in its head.
- **The delivery phase: who is told what.** When a customer signs, the business's mail now names the services to deliver and links to the deal, instead of "Agreement signed" with a link to the list of agreements. A waiting service is marked as delivered on the deal itself, where the seller reads that delivery is next. And the customer is told: marking a service delivered e-mails them that it is delivered and from which day, in the agreement's language — once per service, not for a delivery day entered more than three days back. The mail is an automation ("Delivery notice to the customer") on the new event `subscription.delivered`; switch it off if you tell customers yourself. An agent asks `send_service_delivered` to send it again.
- **Payment reminders on agreement invoices go out.** An agreement has a switch, "Send payment reminders", on by default. Nothing sent them: the loop that did was in a function no schedule called, with an English mail of its own. Now an automation runs every morning and e-mails a reminder for each agreement invoice that was mailed, is unpaid and has reached a day of the agreement's plan — in the customer's language, with the PDF and the link. One reminder per day in the plan; never for a day that passed more than three days ago, so nobody is mailed about old invoices when this starts; never twice within two days. A new agreement reminds 7 and 14 days after the due date (the old default also reminded three days before it, every month; an agreement still holding that untouched default takes the new one). The billing panel says the plan in words; an agent sets it with `manage_contract` and asks `send_contract_invoice_reminders` (`dry_run`) who is due.
- **The order follows its products.** One order serves every product, and what only some of them need is in the agreement only when the deal has them: a part of a template between `{{#product Dedicated Fiber, Managed Dedicated Fiber}}` and `{{/product}}` is kept when an agreed line is one of those products, and its row tokens are those lines; `{{^product …}}` is the opposite. A document can come with products (a product specification): an agreement is drafted with the documents of the products it was agreed on, in its own language where there is one. The template editor has the field, explains the parts, and names a product a part asks for that the shop does not have. An unknown action on `manage_contract_template` is the caller's mistake (`INVALID_INPUT`), not a broken skill.
- **The order takes what the sale already knows.** An agreement drafted from an accepted quote had the parties filled in and the rest to type again: the service, the fees, the term, how often it is invoiced, who to call. An agreement template can now have tables of its own with a row per agreed line: a row with `{{line.*}}` is written once per line, one with `{{service.*}}` once per recurring service, beside the template's own columns. New tokens: `{{term}}`, `{{billing_interval}}`, `{{counterparty.phone}}`, `{{supplier.contact}}` and `{{supplier.contact_email}}` (the seller who holds the deal). The template editor lists every token. An agreement drafted from a quote with no end date said runs the quote's term. What nobody knows stays a [bracket], and the agreement is not sent while one is left. Fixed on the way: the appendices of an English order carried the platform's words in Swedish since the agreement could be drafted straight from a deal.
- **The deal is the hub.** The deal page listed its quotes and nothing after them: the agreement, the services and the invoices were on three other pages, and what to do next was the seller's to remember. The deal now shows its whole chain — quotes, agreement, services, invoices — and says what is next with one button ("The customer accepted QUO-0001. Next: the agreement."; "Waiting for the customer's signature…"; "2 services are waiting to be marked as delivered"). A service quote is shown by the month and its term instead of one period's total with VAT. Create Quote on a deal makes the draft and opens it (the dialog asked for one optional date), and a quote is born with a last day: 30 days, `site_settings.quotes.valid_days`. An agent reads the same chain and `next_step` with `manage_deal get`.
- **An agreement asks for what is missing.** A drafted agreement read "[KUNDENS ORGNR]" and "[KUNDENS ADRESS]" where the customer's organisation number and address belong, and nothing had asked for them. Now the dialog asks for the ones the agreement's text prints and the customer's company does not have, writes them into the text and saves them on the company, so they are asked for once. The dialog no longer shows Type, Status, Renewal, Notice days and Notes for a new agreement (the template decides them; they are edited on an agreement that exists), picks the template when there is only one to pick, and opens the draft when it is made. Agents pass `org_number` and `counterparty_address` in `manage_contract`, and are told which values the text still leaves open.
- **A deal moves itself.** A quote went out, the customer accepted it and signed the agreement, and the deal sat where somebody had dragged it last. Now sending a quote of a deal moves it to Proposal; the customer's acceptance moves it to Negotiation where an agreement follows and to Won where the accepted quote is the order; the signed agreement moves it to Won and marks its figures **Signed**, and the contact becomes a customer as with any won deal. This happens whoever did the step (a person, an agent, the customer at midnight), only forward and only once, so a deal you move by hand afterwards stays where you put it. The deal page says why a deal stands where it does, and the change history keeps the reason. The stage select on the deal page offers every column of your board (it offered four), and a deal made by hand starts in the first column instead of Proposal. Existing deals are not moved.
- **A deal says what is being sold, and its value is the sum of it.** A deal had one product and a field called "Value": for a service at 24,000 a month the seller typed 24,000, the board showed twelve times that, and the months were first asked for on the quote. A deal now has lines (product or free text, quantity, price, paid once, per month or per year) and a contract term, and the dialog shows the sum while you type: "24,000 per month × 36 months = 864,000", with what it is per year. The deal page lists the lines and the calculation, and the board and the contact show the amount with what it is. A deal can still be only an estimated value. One dialog makes and changes a deal, from a contact and from the Deals page, where you can now enter a new customer in place. A quote made from the deal starts with all its lines and its term; when the quote is sent the deal is marked **Quoted** and follows the quote, and it is an **Estimate** again if the quote is declined or expires. Agents pass `line_items` and `term_months` to `manage_deal`. **Existing deals:** a deal with a monthly product now counts the whole term (the product's usual term, twelve months without one) where it showed one month's price; one-off deals and deals without a product are unchanged.
- **A quote says what the price is: per month, per year or once, and for how long.** A service at 24,000 a month for 36 months was shown to the customer as "Total 24,000", and a one-time fee beside it was added to the same sum. Each line now says "/ month" or "/ year", the page has one total per month, per year and one-time, each with its VAT, and the contract term is stated, with the total over the whole term excluding and including VAT. The quote mail, the receipt after acceptance, the notice to the business, the customer portal and the certificate say the same. The customer's signature now covers the period, the discount and the term; certificates of earlier signatures still say what those covered, and show the period and term as the quote's current data. The quote page speaks the site's language throughout. A quote written in the admin is now mailed with its lines; before, only quotes made by agents were. Agents set the term with `default_term_months` on `manage_quote` and read the split as `price_split`.
- **An agreement keeps its price list when you edit it.** The text editor on a contract had no tables: the quote's lines were drawn as one run-on line, and correcting a single word in a draft saved them like that, which is the text the customer signs. Tables are now shown and kept, and so are pictures, struck-through text and small headings. A click in the text no longer counts as an edit. Agreements already saved that way are not repaired: make a new one from the template.
- **A delivered service is invoiced, and the invoice is e-mailed.** "Mark as delivered" under Subscriptions asks for the day and starts the agreement's invoicing from it; before, somebody had to switch billing on and write a date on the agreement. The invoice has one line per delivered service, and a service still on its way is not charged. A service delivered later is on the next invoice from its delivery day. The quote's one-off fees, such as an installation, are on the first invoice; they were never charged. The invoice carries the customer's company, so the invoice basis has its organisation number, and it takes the quote's VAT rate. The customer is mailed every invoice an agreement makes, once (automation "Agreement invoice to the customer"); before, it was marked sent and reached nobody. The agreement's page shows the next invoice and warns when no bank details are set. New agent skills: `mark_service_delivered` and `send_contract_invoice`. Agreements that already invoice go on as they were, **and their invoices are now mailed too**: switch the automation off where invoices are sent from another system.
- **A signed order starts one service per line, not one for all of it.** Each recurring line of the quote becomes a service of its own, with the line's name, product, variant and price, so a customer with internet and colocation can open a case about one of them and each is delivered on its own. The agreement still invoices the sum. An agreement without a quote, or whose amount was changed so that several lines no longer add up to it, starts one service as before. Existing services are unchanged.
- **A quote line says which variant is sold.** The product list in a quote offers each variant by name and price, a line whose product has variants has a variant choice, and agents pass `variant_id` in `manage_quote`. The variant follows into the order and the service.
- **A price typed in a quote or an invoice stays.** On a line with a product, Save put the product's own price back, which is 0 for a service priced in the quote. Now only a price list replaces a price, and never one a person typed.
- **A quote made from a deal keeps the deal's service.** Only the product's name came along, so a monthly service was quoted as a one-off. Now the product, its billing interval and its binding term do. An agreement made from it opens in the quote's currency.
- **The dialog for a new agreement keeps what you choose.** It emptied itself, the chosen template included, whenever the page behind it redrew. It also offered "Blank contract", which the database always refused: an agreement needs a text. The dialog now asks for a template.
- **Subscriptions says who bills a service.** A service that came from an agreement was labelled "Stripe"; it now says "billed by its contract".
- **A business that invoices is not asked for Stripe.** **Sell on the website** is a switch under Products → Settings. Off, products are a catalogue for quotes and agreements, the Products page no longer warns that Stripe is missing, and the checkout refuses an order on the server too; before, only the pages hid the cart.
- **The service a signed order starts costs what the quote said, whoever made the order.** An agreement that follows a quote takes the quote's recurring fee and its interval; before, only the admin's dialog carried it over, and an order made by an agent started a service at 0. Billing terms an agent states when it drafts from a template are now kept, and the agreement is in the quote's currency. Existing agreements are unchanged.
- **The mails about an agreement speak its language.** The signing link, the reminder, the receipt and the portal invitation after a signature follow the language of the template the agreement came from, as the signing page does; before, an English order on a Swedish site was mailed in Swedish. A template that does not say its language is born in the site's, not always Swedish.
- **The terms page shows the terms, not a line about an order.** Terms that are also an order's appendix begin "Annex to Order no. […]". The platform fills in the number in an agreement; on the terms page there is no order, so the line is left out there.
- **The signing page speaks the agreement's language.** An English agreement on a Swedish site had Swedish buttons, and the sentence about the appendices was Swedish for everyone. The page and the signature certificate now follow the language of the template the agreement came from; the last English-only texts on the signing page have their Swedish line.
- **An order carries the quote's prices, in the order's language.** Where a contract template says `{{quote.lines}}`, the agreement gets the quote's lines with headings in the template's language (an English order had Swedish ones). Each line says when its price is per month or per year, shows its discount, and is excl. VAT like the sum under it. One-off and recurring fees get a sum each instead of one that means neither, and the text says "accepted quote" only when it is. New token `{{counterparty.contact}}`: the customer's contact person.
- **An order brings its terms.** A contract template has **Always attached**: the documents that are part of every agreement from it, such as the general terms and the support guide. An agreement drafted from the template, by a person or an agent, is born with them, under their own names, and cannot be sent while one is missing. Agents set the list with `attached_templates` on `manage_contract_template`. A document that another template attaches cannot be archived or deleted until that template is changed. An appendix added by hand takes the next free number, also when the agreement has a "Bilaga 1" in its own text. Templates exported from here carry the list, so the file needs an instance with this version.
- **A booking is a page, built like a contact.** Opening a booking in the booking calendar now opens its own page, with an address you can copy and share, instead of a dialog. The middle is the booking: who comes, one line (service, status, staff, when it was booked), the day and the time, the meeting link, the answers given before booking and what the customer wrote. **Activity** (open by default) holds the booking's history (booked, confirmation, reminder, cancelled), notes and tasks, and what agents did with it; the **side panel** holds the status, the staff member, the customer's e-mail and phone (with Customer 360°) and the internal notes, with Ask in its head. The customer's name in the breadcrumb is its menu: Copy link, Confirm, Mark completed, Mark no-show, Cancel, Customer 360°, History and, last, Delete — which says that cancelling keeps a record.
- **An order is a page, built like a contact.** Opening an order in the order list now opens its own page, with an address you can copy and share, instead of a dialog. The middle is the order: who bought it, one line (total, payment, fulfillment, placed, its invoice), the products with shipping and the total, where it goes, and fulfillment with its steps and actions. **Activity** (open by default) holds notes and tasks, the order's history and what agents changed on it; the **side panel** holds the payment status, the customer (with Customer 360°), the invoice — or Create invoice — tags, followers and the payment references, with Ask in its head. The order number in the breadcrumb is its menu: Copy link, Send order confirmation, Create or open the invoice, Customer 360°, Order history, Pick & Pack. Old links (`?order=`) land on the page.
- **A support case is a page, built like a contact.** Opening a ticket on the board or the list now opens its own page (with an address of its own you can copy and share) instead of a narrow drawer. The middle is the case: the subject, one line (status, priority, who asked, when, and "Nobody owns it" when nobody does), what the customer wrote, the conversation and the answer box — larger, with Reply to customer or Internal note chosen first, as before. **Activity** (open by default) holds the timeline, time spent and what agents changed on the case; the **side panel** holds status, priority, owner, team, SLA, the requester (linked to the contact and company), tags, suggested articles and Ask. The case number in the breadcrumb is its menu: Copy link, Assign to me, Log time, Suggested articles, Mark resolved or Reopen, Close case. Old links (`?ticket=`) still work and land on the page.
- **Contract terms are published with a switch.** A contract template has **Show on the terms page**; agents set the same thing with `is_public` on `manage_contract_template`. The admin warns when the text still has undecided [brackets], and an agent is refused. The terms page now lists every published document, the visitor's language first and the others under *In other languages* — it showed one document per contract type, so general terms beside three product specifications came out as one. A template's description is an internal note and is no longer shown to visitors.
- **No box in a box in the panels.** Parts that only live in a side panel no longer draw their own card or repeat the section's title: the contact's Predictive score (now a quiet sub-heading under the activity points) and Consent, and an uploaded document's Versions, Signatures and Share links (the section names them; only the action button stays). A guard keeps every such part card-free.
- **A report has two panels and its name is its menu — like a wiki page.** The ··· menu is gone: click the report's name in the breadcrumb for Copy link, Copy as Markdown, Edit details, Version history, text size, and Archive last. Its versions are the **Activity** panel; what it is (category, who published and who asked, tags) the **Details** panel, with Ask in its head. Both are closed until you open them — a report is read first — and below 1800 px (the report list is beside it) only one is open at a time. An admin with no overview dashboard yet still gets the button to create it.
- **A company has two panels, and its menu is its name — like a contact.** The middle is still the people, the notes and the research. **Activity** (open by default) tells what happens with the company: people added, research and fit analyses, and what it holds moving — quotes, invoices and agreements sent, accepted, signed, paid — each linked to its page, plus what agents changed on the company. The **side panel** (closed by default) holds the facts, the registered identity, portal access and Ask. The portal list now fits the panel instead of squeezing a six-column table into it. The ··· menu is gone: click the company's name in the breadcrumb for Copy link, Edit, Add contact, Enrich, Portal access, and Delete last.
- **The editors are built like a contact too — KB article, blog post, uploaded document.** The ··· menu is gone: click the name in the breadcrumb ("Knowledge base / How do I pay? ▾") for Copy link, the settings, version history, text size — and, on a document, Delete last, behind a confirmation. A KB article's earlier versions and a document's versions and signatures are now an **Activity** panel (the Activity button top right); settings, SEO and share links are the **Details** panel, where Ask sits in the head. Both are closed until you open them — you came to write or read — and below 1600 px only one is open at a time. A blog post keeps no history, so it has the details panel only. Nothing was removed.
- **An agreement has two panels, and its menu is its name — like a quote and an invoice.** The middle is still the agreement, its appendices, obligations and billing. **Activity** (open by default) tells what happened: a timeline — created, sent for signature, opened by the counterparty, declined or signed (by whom, with what they wrote), terminated — the versions and what agents changed on the agreement. The **side panel** (closed by default) holds linked documents and Ask. Below 1600 px one panel is open at a time. The ··· menu is gone: click the agreement's name in the breadcrumb for Copy link, Signing activity, Version history and, on a draft, Delete draft.
- **An invoice has two panels, and its menu is its number — like a quote.** The middle is still the invoice the customer gets. **Activity** (open by default) tells what happened: a timeline — created, sent, opened by the customer, each reminder, each payment recorded (amount and how), credit notes, paid, cancelled — the credit notes against it, and what agents changed on the invoice. The **side panel** (closed by default) holds the e-invoice and Ask. Below 1600 px one panel is open at a time. The ··· menu is gone: click the invoice number in the breadcrumb ("Invoices / INV-2026-00042 ▾") for Copy link, Issue credit note, Mark as paid, Cancel, and Delete draft last.
- **A wiki page is built like a contact.** Two buttons top right, after Edit and Share: **Activity** holds the page's versions (who changed it, when, open or restore one) and the **side panel** holds what we know about the page — the outline, info (tags, created, updated, parent, length, address) and links, one under the other instead of tabs — with Ask in its head. Both are closed until opened, as before; below 1800 px one is open at a time. The ··· menu is gone: click the page's name in the breadcrumb for New page, Search, Copy link, Copy as Markdown, Version history, Text size and Delete page. "Version history" under the text opens Activity, "Linked from" opens the links.
- **A quote has two panels, and its menu is its number.** The middle is still what the customer reads. **Activity** (open by default) tells what happened: a timeline — created, sent, opened by the customer, reminder sent, accepted or declined (by whom, with what they wrote), invoiced, paid — the revisions and what agents changed on the quote. The **side panel** (closed by default) holds prepayment and internal notes, files and Ask. The ··· menu is gone: click the quote's number in the breadcrumb ("Quotes / QUO-0034 ▾") for Request approval, Accept or Reject, Copy link and Delete quote. Revisions and files no longer draw a card inside the panel.
- **A deal has two panels, and its menu is its name — like a contact.** The middle is the deal: title, one line (contact, value, expected close, created), stage, notes and quotes. **Activity** (open by default) holds what happens with it: Tasks, the Log of calls and meetings, Notes, what agents changed on the deal and the Change history. The **side panel** (closed by default) holds what we know: value and team, the contact, tags, followers, reports and Ask. Below 1600 px one panel is open at a time. The ··· menu is gone: click the deal's name in the breadcrumb for Open contact, Change history, Copy link and Delete deal (admins).
- **FlowChat, Flowwork and FlowPilot: the name is the menu.** A chat's header reads "FlowChat / <session> ▾" — click the session's name for New chat, Rename, Copy link (Flowwork), All sessions and Delete chat, as Claude's session name works. On FlowPilot, click "FlowPilot ▾" in the status bar for when it works and what it may do, what needs you, FlowChat, Copy link and Modules. A new Activity button at the end of the status bar opens a panel with what FlowPilot changed lately (not what it only looked up), beside whichever tab is open.
- **A contact has two panels, and its menu is its name.** Two buttons top right, as in Claude: **Activity** (what happens with the contact — tasks, the log, what the agents changed, emails, visits; open by default) and the **side panel** (what we know — contact details, source, score, consent, and Ask; closed by default). Below 1600 px one is open at a time; on a wider screen both sit beside the contact. The new Agents section lists what FlowPilot and connected agents changed on the contact (not what they only looked up). The ··· menu at the far right is gone: click the contact's name in the breadcrumb ("Contacts / Erik Lund ▾") for Score activity, Where in the process, Copy link and Delete. The middle is the contact itself: where we stand, deals and the process.
- **A link in River shows its card.** Paste a link in a River post and the page's picture, title, description and site name (its Open Graph tags, as Slack and LinkedIn read them) appear under the post a moment later. The platform fetches the page once when the post is written — through the same outbound rule as every other fetch of a typed URL — and keeps the card on the post, so every reader sees it without a fetch of their own. A post written by an agent gets its card too; a page with no title, a PDF or a page that does not answer gives no card. New skill `preview_river_link`.
- **A contact's side panel is its activity; the record is the middle.** The panel holds what happens with the contact over time: Tasks, the Log (Note, Call, Email, Meeting and the timeline under them), Emails and Visits — open by default on a wide screen. The deals, the process and the details are back in the middle under "Where we stand", so the page reads as the record and the panel as what is going on with it. "Where in the process" in ··· scrolls to it.
- **The side panel is wider and can be resized.** It starts at 384 px (was 320) and its left edge can be dragged between 320 and 560 px — or moved with the arrow keys, double click to reset — remembered per panel and device. It slides in beside the page without dimming it. The Modules and Integrations drawers stay drawers: they are for setting up one chosen item, the panel is for working beside the page.
- **FlowChat and Flowwork use the same side panel as a contact.** The chats' right panel could not be closed and disappeared on a phone, so a document Flowwork wrote could not be seen on one. It is now the platform panel: a button in the chat's head shows and hides it, folded sections are remembered, it is open by default on a wide screen and a sheet on a phone or a narrow window. What a chat makes (a document, a blog post, a newsletter) still opens in it by itself, wider, with Overview to go back; on a phone it opens from the card in the conversation. Flowwork's separate Sources sheet and button are gone: sources are a section of the panel.
- **A contact's side panel shows its parts together.** The panel is no longer five tabs of which you see one: it is sections under each other (Tasks, Deals, Process, Details, Emails, Visits), each with its name and count, folded away with a click and remembered. Tasks and deals moved from the middle into it, so the middle is the story: where we stand and the conversation. Each deal is one line linked to the deal, and tasks take no boxes. On a wide screen the panel starts open; on a phone it waits behind its button. Ask is the button in the panel's head. The sections are a platform form of the side panel (`sections`), meant for every record page over time.
- **A contact's process reads top to bottom.** In the side panel the steps (contact, deal, quote, contract, invoice) were a row of chips that wrapped onto three lines, with arrows pointing at nothing and "Full cycle complete" cut off. They are now a vertical list, one step per line with its count and value on the right, and the next step says what it is and carries its button under it.
- **Text size on knowledge base articles, blog posts and documents.** The ··· menu of each now has the wiki's "Text size A− A A+" row, and the running text follows it (one choice for every content page, kept per browser). The editors and the document text dropped their own small prose size for the reading size. `manage_kb_article` says, like the wiki and the blog, that the title is drawn above the body, so an answer does not open with it again.
- **FlowTable is the table.** The base, its tables and ··· are one row (it was three bars, with the base's badge shown twice); the toolbar is small quiet controls, with import and export in one menu and no filled button competing with the sheet; a column marks its type with a small icon instead of "TEXT" in capitals; a status column no longer draws an arrow on every row; deleting a table moved from a red link in the footer into ···, beside sharing and deleting the base. The table runs edge to edge, and on a phone the list of bases is put away behind a switcher so the table gets the screen.
- **A document is a page.** A row under Documents opens `/admin/documents/<id>` instead of a sheet over the list, so a document has an address to send a colleague. What the document holds is in the middle under its title and one line (file, size, version, signed, added); its versions (open, restore, upload a new one), share links (create, copy, revoke) and signature requests (request, copy, cancel) are tabs of the side panel. Top right: Open file · Share (copy link, create a share link, request a signature) · panel · ··· (delete is last, behind a confirmation).
- **Agents stop repeating the wiki page title as its first heading.** `manage_wiki_page` now says, in the `content_md` parameter and its instructions, that the title is drawn above the body and the body begins with content (sections `##`). On optic 30 of 91 pages opened with the title again and showed it twice.
- **The knowledge-base and blog editors are the text.** The title is the page's heading, with one line under it (KB: category, audience, published; blog: status, featured, author, address), then the question and answer or the excerpt, picture and post. Category, audience, published and featured, the address and version history (KB), and the address, author, reviewer, categories, tags, featured flag and SEO (blog — they were a sheet behind "Settings") are tabs of the side panel. Top right: Save (and Publish / Submit for review on a post) · Share (copy link, the public link and the page on the site once published) · panel · ···. A KB article saved without a category opens the panel on the field that is missing. The contract, KB and blog titles are one shared field (`TitleField`) in the face and size of a record's heading, which wraps a long title instead of cutting it off.
- **A quote is a page.** Opening a quote goes to `/admin/quotes/<id>` instead of a sheet over the list (the old `?id=` links still land there). The middle is what the customer reads: the title as the heading, one line under it (number, customer, where it stands, valid until, total), the introduction, the lines, totals, the recurring value, valid until and the terms, with Save changes under them. Prepayment and internal notes, files, revisions and Ask are tabs of the side panel. Top right is the next step — Send to Customer on a draft, Send Reminder once it is out, Draft contract or Create Invoice once accepted — then Share (the customer's link, their page, the signature certificate), the panel and ··· (approval, the status steps; delete last). The discount and cadence fields are wide enough to read.
- **An invoice is a page.** Opening an invoice goes to `/admin/invoices/<id>` instead of a sheet over the list (the old `?invoice=` links still land there). The invoice is in the middle with one line under its number (customer, where it stands, due date, total), then the lines, totals, what is paid, due date, buyer reference and notes, with Save changes under them. Credit notes and the e-invoice are tabs of the side panel. Top right is the next step — Send on a draft, Record payment once it is out — then Share (copy link, the customer's link, PDF, send again), the panel and ··· (credit note, the status steps; delete last, drafts only). On a phone a line's description takes its own row.
- **The deal page reads like a record.** The deal is in the middle with one line under its title (contact, value, expected close, when created), the stage, notes, the lost reason, quotes, tasks and the conversation. Product, team, contact and company, tags, followers, change history and reports are tabs of the side panel, closed until opened. Top right: Open contact · Share · panel · ··· (delete is last in that menu, for admins, no longer a red button in the header).
- **The contract page is the agreement.** The text is in the middle under its title and one line (with whom, where it stands, which version), followed by appendices, obligations and billing — it used to be one tab of seven. Signing activity, versions and linked documents are tabs of the side panel. Top right: Send for signature (or Resend link) · Share (copy link, signing link, open the signing page, the certificate once signed) · panel · ···.
- **Choose your own text size on content pages.** The ··· menu of the wiki and the reports has a row **Text size  A−  A  A+**: 14 · 15 · 16 (default, the admin's own size) · 17 · 19 px. Headings in the text follow; the page title and the frame do not. The column keeps its width, so smaller text shows more per line and more on the screen. The choice is kept per person and device, like the list width, and every content page that draws a reading column takes it. The wiki's text was 17 px and the reports' 14 px; both start at 16 now.
- **Text pages read a little wider.** The document column (wiki, KB, blog, reports) is 720 px instead of 680 px — about Notion's width, for pages that are skimmed and carry tables and lists.
- **Wiki headings fit on one line more often.** The page title is 30 px (was 36 px, now the same as the contact and company pages) and the headings in the text use a quieter scale (h2 1.3em, was 1.5em). Swedish compounds wrapped nearly every heading. A heading that still wraps breaks evenly (`text-balance`).
- **Every content page sits in the same reading column.** The wiki, contact, company and reports pages draw their column with one platform component, `ReadingColumn`: centred beside the list, `document` (680 px) for running text and `record` (768 px) for a record with sections. How every content page sits is now one file, and a guard holds every side-panel surface to it.
- **Editing a wiki page is the same page as reading it.** The source no longer sits in a box 60 % of the screen high with its own scroll bar: it grows with its text, so the page scrolls as it does when reading, in the reading column's width and type (17 px, not 14 px monospace). Double-click a paragraph and the cursor lands in that paragraph at the same height on the screen; save or cancel and you are back at the same place in the formatted text. The page list stays beside the text while you write, and leaving with unsaved text asks first. A refetch while you write (window focus, an agent's save) no longer throws you out of the editor.
- Reports read like the wiki. The report sits in the middle with one line of who and when; its details, versions and Ask (which opens FlowChat) are in the side panel, closed until opened; the list on the left shows each report once with search first and can be put away. Edit details, Share, the panel and ··· keep their place top right, archive last. The side panel is a sheet below 1024 px on every surface: beside the admin menu it left a 768 px window a 136 px column.
- **The company page reads like the contact page.** The company is in the middle, with one line under the name (domain, industry, size, when added, and "No org number" when the contract would print a gap), its notes, its contacts as a quiet list, and the reports and research about it. Website, phone, address, registered identity, what we read on their site and the dates are the Info tab of a side panel that stays closed until you open it; portal access is its Portal tab; Ask hands the question to FlowChat. Top right: Edit · Share · panel · ··· (Add contact, Enrich, Portal access, then Delete last). Editing takes the middle and the panel steps aside.
- **The contact page reads like the wiki.** The contact is in the middle, with one line under the name (company, email, phone, when added), the lifecycle, where we stand, deals, tasks and the conversation. Contact details, source, the activity score, predictive score, consent, the process chain, the email view and visits are tabs of a side panel that stays closed until you open it. Top right: Email · Share · panel · ··· (delete is last in that menu, no longer a red button beside Email). The Ask tab hands the question to FlowChat; it is now one shared component (`AskTab`) that the wiki uses too.
- The wiki reads like a document. The page is a column of reading width with its title, one line of who, when and how long, and the text — no frame, no tag pills, address badge or row of buttons above the first word. Tags, authors, the address, the outline, version history, links and Ask live in a side panel on the right, closed until the person opens it from the top bar (or from "Linked from 3 pages" / "Version history" under the text); open or closed and the chosen tab are remembered per device. The top bar keeps Edit, Share (copy link, copy as Markdown), the panel and a menu for new page and delete. The page list on the left shows every page once — grouped by tag, a page with three tags stood there three times (optic: 90 pages, ~190 rows) — with Pinned, Recent and All pages, the tags as a filter, and can be put away. Search (⌘K) is a palette: words search titles and text, `tag:name` narrows. Ask hands the question to FlowChat, pre-filled with the page and never sent by itself. The panel is a platform component (`src/components/admin/side-panel/SidePanel.tsx`) for the next surfaces.
- The admin menu is narrower (224 px, was 256) and its width is the person's: drag its right edge between 208 and 320 px, double-click the edge to go back, or use the arrow keys on it. The width is remembered in the browser. Every menu label still fits at the narrowest.
- FlowChat and FlowWork leave the admin menu open. Opening a chat folded the menu to icons, and moving between a chat and a page made it jump; it now stays as the person left it, and folding it is one click.
- Every view inside Accounting (23) and HR (15) is a ⌘K destination. Type "moms", "huvudbok", "bokslut" or "semester" and the search opens that view; before, only "New journal entry" was findable and the rest sat behind tabs and More. The pages draw their tabs from the same lists (`src/lib/page-views.ts`, with the Swedish words an owner types), filtered by module and role like every page; a guard holds that a view a page shows is a view the search finds.
- The second menu panel is gone. Accounting, HR, Sales and Support each opened a panel of their own beside the FlowWink sidebar (a "workspace", and the sidebar folded). After three weeks it read as one menu too many: the role matrix already narrows the sidebar at sign-in, and a person pins what they use in the top bar. Accounting and HR show their views as tabs again (Accounting: the main views plus More); every view keeps its address. A chat session (FlowChat, FlowWork) keeps its session list beside the conversation. docs/operators/workspaces.md says why.

### Fixed
- **An agreement drafted from a quote names the company.** *Draft contract* filled in the contact person as the counterparty, beside the company's org number and address. It is the company now, and the person only for a private customer. Quotes without a contact fill in their own customer, which was left empty.
- **An agreement with undecided values could be sent for signature.** The check stopped a [bracket] only when it began with a capital letter, so "version [x.x]" and "[36] months" reached the customer. Every bracket in the agreement or an appendix stops the send now; links, checkboxes and footnotes do not.
- An opened blog post could show an empty editor — and be saved empty. Switching the editor between read and write (it happens when the post and the reader's role arrive together) made Tiptap report an edit, and the page took the editor's still-empty document as the post's new text; Save was then live. Switching is no longer an edit, in the blog editor and in the text, info-box and two-column block editors (a guard reads every `setEditable` call). Found by opening the editor in a browser.
- The heartbeat's site context read half a table. It carried the whole block reference (~30 KB), and the prompt cut it at 2 000 characters: every run saw the start of the table and "[truncated]", never the rule that rich text is Tiptap JSON. It is now the site in a few lines (modules, integrations, counts), the Tiptap rule, and a pointer to describe_blocks for the vocabulary.
- The heartbeat no longer calls an idle sweep due. It listed every enabled automation on every step (28–62 rows, 2–6 k characters, resent each step) and marked each whose next run had passed "⏰ DUE" under the protocol line "execute DUE automations" — but a sweep with a work probe keeps its due time on purpose while it waits for work, so www and LiteIT showed 4–7 sleeping jobs as due every morning. The prompt now names only the automations that need the operator — overdue by the shared rule (`scheduleState`) or carrying a last error — and one line for the rest (`_shared/automations/heartbeat-automations.ts`); `automation_list` shows them all.
- `get_agent_trace` with `agent: "heartbeat"` lists the heartbeat's runs instead of failing. Its own schema offered `heartbeat`, and the filter went to the `agent_type` enum, which has no such value (`invalid input value for enum agent_type`, LiteIT 2026-12). A heartbeat is FlowPilot's run under an `hb_` trace id, so that is what the filter reads now (`traceAgentFilter`, `_shared/trace/read-model.ts`); an unknown name is refused with the names that exist, never sent to the database.
- Only an admin measures which edge functions are deployed. #1135 mounted the probe on /admin for every staff member through the readiness checklist; the door answers admins only, so a project manager's /admin made a 401 call, the nightly view sweep counted it, and the fleet sync stopped on a red proof on 12-10 and 12-11. Staff read the stored report, as before.

### Added
- **An agent can export the books as a SIE file.** `export_sie_file(p_year, type 4E|4I)` returns the year as a SIE 4 file (base64, IBM CP437), its sha256, and a summary of accounts, verifications and whether #IB, #UB and #RES balance; the file is read back with the SIE reader before it is returned. Until now SIE was built only in the browser, so a year-end operator working over MCP could not get one. The Export tab builds its file with the same writer, which fixes three faults there: the file said CP437 and was UTF-8, so å ä ö broke in the system that imported it; it carried no #UB or #RES, and no #IB; and it stopped at the first 1 000 verifications.
- Which edge functions are deployed is measured, not read from the deploy tool's report. `instance-health` with `check: 'functions'` (admin) sends one OPTIONS per slug to the project's own gateway; a function is missing only when the gateway itself answers NOT_FOUND. On optic the Modules page asked for `flowwink.sh /update-funcs` for einvoice and webmeet-ice, which both answered: the report it read was written on 2026-08-05, and every deploy since came through Supabase's GitHub integration, which writes none. The "deploy needed" alarm now fires only on a measurement, the readiness row can be green, and a clean measurement refreshes the stored report.
- A subscription that was never invoiced can be deleted. Subscriptions → a row's menu → Delete (never invoiced), for an admin, behind a confirmation. On optic three test subscriptions from August counted as active in MRR, renewals and the portal, and nothing could remove them — the two born from agreements could not even be cancelled. `delete_subscription` refuses a subscription an invoice points at (it is part of the books: cancel it) and one still live at Stripe, takes its events, usage and dunning with it, and writes what it deleted to the audit log.
- An admin can change a user's sign-in address. Users → the @ button on a row: the sign-in address and the profile's address move together, the new one counts as confirmed and nothing is mailed (the admin vouches for it — the case is a colleague created before their mailbox exists), and the old address is kept in the audit log. An address another account holds is refused in words; for a customer the admin is told that the portal finds their records by address. Before, only the Supabase dashboard could do it, and it left the profile on the old address. It is `invite-colleague` `action: change_email` — a person's action only, never the platform's skill path.

### Fixed
- A slow model ends its own heartbeat instead of losing it. LiteIT runs a local model that answers in 5–54 s; on 2026-12-10 and 12-11 the heartbeat ran into its hard 120 s stop in the middle of a step, and the run — its summary, its trace, the posts it had read — was thrown away as a timeout. The heartbeat now hands the ReAct loop a deadline 10 s inside the hard stop, and the loop does not start a step when the slowest step so far would not fit in the time left (`_shared/pilot/deadline.ts`); the run ends as a normal, partial cycle that the next one continues. `agent-operate`'s deadline gets the same foresight.
- A knowledge-base write says what it means for the site chat. On optic a colleague's agent unpublished 35 public articles, and every answer was `{ article_id, status: 'unpublished' }` — nothing said the visitor chat had just lost them. `manage_kb_article` create, update, publish and unpublish now answer `site_chat`: whether the article reaches the chat, why not (the Chat module off, the chat not reading the knowledge base, a draft, internal, opted out) and how many articles the chat reads now. The skill's description no longer says "and the site chat" on an instance where there is none.
- A skill lint stays a summary even when asked for everything. Nordbrygg's heartbeat runs `lint_skill` with `full: true` over all 688 skills twice a day — 146 reported, 188 blocking errors, 80 800 characters — and stops at its token budget. Over more than 25 skills the answer now lists the first 25 skills with blocking errors (`blocking_total` says how many there are) and counts every finding by rule; one `skill_name` is still answered whole.
- A phrase search reads the name an agent sends for the phrase. `find_in_content` declares `p_text`; on optic Peter's Hermes sent `phrase` and `query` (the name every other search reads) and was refused `MISSING_REQUIRED_PARAMETER` three times on 12-02 and 12-03. `query`, `phrase`, `search` and `q` are now read as `p_text`, never over a `p_text` the caller also sent. The `rpc:` aliases are one table (`_shared/execute/rpc-param-aliases.ts`), which `mcp_global_search`'s `query`/`limit` moved into.
- `lint_skill` with `skill_name: "all"` lints every skill. Nordbrygg's heartbeat asked for skill "all" twice on 12-03 and was told it did not exist; "all", "*", "every" and "any" now mean what an omitted name means.
- A weekly objective is never finished. On www the heartbeat of 12-02 published the week's post and then completed both weekly blog objectives; with no active objective left, every later heartbeat took the idle short-circuit and the blog stopped. `objective_complete` (and `manage_objectives complete`) now refuses an objective with a cadence as it refused a standing one (`STANDING_OBJECTIVE`, `isRecurringObjective`), and the operator's rules say a recurring objective has a next period. A person still pauses or finishes one from its own surface.
- A lint over every skill names what blocks and counts the rest. `lint_skill` answered every enabled skill's whole report, warnings and notes included: 58 860 characters on liteit's heartbeat, twice in one run (the second asked `summary_only: true`, which nothing read), and the last three steps then carried it at 27 000 tokens each. Over all skills it now lists the blocking errors whole and counts warnings and notes by rule with up to five skills named; `summary_only` is the counts alone, and one `skill_name`, `include_passing` or `full: true` is every report.
- The admin's blog list is a list, and it reads the limit an agent sends. `manage_blog_posts list` answered every post with its excerpt and image address, and read `limit` only: liteit's Hermes sent `p_limit: 6` and got 20 posts, 17 500 characters; 25 posts were 19 000. `p_limit` is now the limit, the list is capped at 100, and over 10 posts it is ids, slugs, titles, status and dates — `full: true` keeps the excerpt and image, `get` answers one post whole.
- The feedback board's listings name an instance, they do not list its modules. `manage_feedback list` and `instances` carried every instance's whole module list — about 67 names per post and per instance — and an agent on www read 11 000–20 000 characters a call, eight calls in a row, for titles and versions. A listing now keeps the instance, its versions and `module_count`; `full: true` carries the lists and `get` answers one post whole. The admin board showed only the count already.
- An agent's scheduled-job report is the platform's verdict, not pg_cron's raw rows. `cron_health_report` answered every job, the healthy ones too, without the judgement every other surface applies — a job of a module that is off is never red, a monthly job is not "never ran" before the history covers a month — so an external agent on liteit read 12 000 characters seven times a week and could report what the instance itself would not. It now answers the enriched report the heartbeat and instance-health read (`red`, `reasons`, `module_off`, the pulse), lists the jobs with something to say and counts the healthy ones; `full: true` lists every job.
- A colleague's agent can search the knowledge it may open. `search_knowledge` was admin-only for an agent whose owner is not an admin: on optic Svante's Claude (owner: sales + marketing) wrote nine KB articles and was refused the search over them. It is reachable by every staff agent now, and each source (pages, KB, wiki, handbook, documents) is searched only when the owner may open its module; what is left out is named in `left_out`. Before, opening the skill would have handed every document to every colleague's agent: it runs on the platform's key.
- A blog audit lists what needs fixing. `audit_blog` answered every post with its measures (words, language, image, claims), and on liteit that was 12 400 characters to say there was nothing to fix, resent on every later heartbeat step. It now lists the posts that have a finding and counts the clean ones (`clean_posts`); `full: true` lists them all.
- A knowledge search's best hits are a chunk's worth, not a whole page. The three best hits were returned whole, and a page hit carries the page's whole text: on www this morning three page hits of 4–6 000 characters made one `search_knowledge` answer 17 000 characters, three searches 41 000, resent on every later heartbeat step. The best hits now keep their first 2 500 characters (the size of a knowledge chunk) and say when they were cut; `full: true` is unchanged.
- A heartbeat step carries what the run needs. Measured this morning per step: a memory search answered its ten hits whole, and on liteit one stored blog draft made that answer 24 800 characters (www 11 400), resent on every later step; and the wide company profile (6–8k characters of proof points, testimonials and angles) went to every run, also the ones that write nothing a reader sees. A memory search now cuts a value over 600 characters to its beginning (`cut: true`) and an exact key is answered whole; the wide profile goes to a run that has an objective it may still deliver this period and that writes for the public (it declares `requires_business_identity`, or its cadence counts a publishing skill), every other run gets the core. Any doubt reads wide.
- A rejected expense report can be corrected and sent again. Rejecting was a bare update in the admin: it overwrote the report's notes with "Rejected: …", left every receipt on it locked as submitted, and the report could never be submitted again ("Only draft reports can be submitted"), though the admin drew a Submit button for it; an agent could not reject at all. `reject_expense_report` (admin and agents, from submitted or approved) adds the reason to the notes, returns the receipts to draft, and `submit_expense_report` takes a rejected report as it takes a draft. The procure-to-pay battery rejects and resubmits a report.
- The fleet list says which instances run old code. Feedback → Instances showed each instance's schema head as a bare number; synclairvision ran 11-10's code two weeks later and kept filing a "never ran" report the platform had fixed that day, and nothing pointed at it. An instance whose schema is more than two days older than the newest one seen this week is marked "N days behind", and the header counts them.
- An objective's rules are a form, not JSON. The objective sheet asked for constraints and success criteria as raw JSON, and its examples (`max_posts_per_day`, `token_budget`, `excluded_skills`) were keys nothing reads — a budget written there limited nothing. The sheet now edits what the platform enforces: a rhythm (at most N per day or week, every N periods, counted by a skill), "needs the business profile", priority and deadline, and the success criteria as one row per target. Keys a template or an agent set are kept as they were.
- The admin menu's Admin and System groups are open. They were folded at the bottom of the sidebar, and every visit to Site Settings, Users, Modules or Integrations started with opening them.
- A heartbeat sees the notes it wrote itself. Its memory list was the 20 rows touched last, and the platform writes several every run (an outcome per scored action, the run's flush, the daily reflection): on nordbrygg 17 of the 20 were that journal, and on liteit the agent's own notes ("blog post staged, ready", "the cadence window is not Monday") dropped off within two days. Its own notes come first now (up to 14), and the journal keeps four places for the latest runs.
- A heartbeat's look back is about what it judges. `evaluate_outcomes` opened the run with about 12 600 characters: the scorecard of every skill scored lately (23–32 on the fleet) and ten learnings with the model's own notes inside, resent on every step until folded. It hands over at most five actions; the scorecard and learnings now cover those skills and any flagged as underperforming, a learning is its lesson, and the busiest pages are five, not ten.
- A heartbeat's company profile is shorter, and nothing a writer needs is gone. The business identity is resent on every step of every run; on www its editorial plan alone was 6 000 characters, most of it angles already written, each with its audience and proof again. A written angle is now its thesis (90 characters) and the post that covers it; an open angle keeps everything. A service's or differentiator's description is cut at a sentence near 240 characters.
- A comment reaches its task when the id is a character off. FlowPilot on nordbrygg read a task id from the portfolio brief and sent it back one digit wrong (`…-4682-…` → `…-4687-…`) at almost every heartbeat since September; `comment_on_task` answered "did you mean …", the model never re-sent, and the comment never reached the card. A copy that differs from the single task under the same 13-character prefix by one or two characters now goes to that task, and the answer says so (`matched_by: near_id`, `id_corrected`). Further off, or several candidates, is still a question. The 32 memory rows on nordbrygg that carried the wrong id were removed by hand.
- A reflection judges faults, not misses. `reflect` counted every failed call as the skill failing, a NOT_FOUND or a refusal too, and wrote "<skill> fails frequently" into memory. On nordbrygg one miscopied task id kept `comment_on_task` "failing" for two months: the lesson stood in memory every day and the next heartbeat re-sent the id from it. Codes the platform rules out as skill faults (`NOT_A_SKILL_FAULT`, the self-healing rule) no longer count.
- A signed-in customer cannot act with the platform's key. `dispatch_automation_event` posts any event and payload to send-webhook and signal-dispatcher with the service key, and every session could call it — since customers sign in to the portal, a customer could put a forged `order.paid` or `subscription.created` on the bus and run the automations that answer it. It, `request_entity_approval` (which went round the staff-only approval insert), `run_gmail_reconcile` and `booking_staff_conflict` lose EXECUTE for every session; their real callers are triggers, definer functions, the executor and pg_cron. The nightly open-access check now fails on any definer function a session may call that reads the service key and asks nobody who is calling.
- A heartbeat's reflection is a summary, not the skill registry. `reflect` answered every registered skill (~650 rows), every automation and every objective whole — about 80 000 characters, 20 000 tokens, measured with the new per-step sizes on www and nordbrygg — on the step that writes the run's summary, where nothing folds it; it was why the last step was twice the others and a third of the run's budget. It answers counts, the skills it judged and the first 15 automations and objectives in one line each now; `full: true` gives every list. The heartbeat's journal row also records what its instructions are made of (`output.prompt_parts`), so the next cut is measured, not guessed.
- A webhook event goes out whoever did the step. Of the 31 events Developer → Webhooks offers, 24 went out only when a person clicked through the admin; a page an agent published, a deal moved over the gateway, a company an import made or a subscriber who confirmed by mail reached no subscriber. The rows raise them now on the event bus (signed delivery through send-webhook, never twice): page / blog post / knowledge-base article published, deal created / stage changed / lost, company created, product created, newsletter subscribed / unsubscribed, form submitted. The update and delete events stay the admin's for now (a save would fire each time); a guard holds that list to shrink only.
- A survey mail speaks the site's language. The words around the question — "Give feedback", the two ends of the 0–10 scale, "Tap a number to submit. Or open the survey" and the fallback question — were English on every Swedish site; they are visitor texts now (`survey.mail.*`, the scale's ends shared with the survey page) with their Swedish lines in the platform pack. The campaign's own subject, intro and question are unchanged.
- A skill FlowPilot writes reaches no further than the platform does. `skill_create` and `skill_update` took any handler, and the executor runs skills as the service role — so a conversation could make a skill over any table (`db:user_roles`), any edge function or any database function, put it in the visitor chat, or rewrite the handler of a platform skill. The model reads text strangers wrote, so one sentence could ask for it. A skill FlowPilot writes may now use a prompt (`ai-task:`) or the exact handler of an existing platform skill; only a prompt may reach the visitor chat or the gateway; a platform skill's handler is never rewritten from a conversation (`HANDLER_NOT_ALLOWED`, a refusal). No instance carried an agent-made skill. The `webhook:` handler is retired: it posted a skill's arguments, unsigned, to whichever active webhook came first (`HANDLER_RETIRED`); webhooks go out for events on the bus.
- A FlowPilot run records what each step sent. The fleet's heartbeats stop at their token budget, and the record held only a token count per step — on nordbrygg the last step was twice the others on every run, with nothing to say why. Each step now measures its prompt by part (instructions, the trigger, the model's own turns, the tool schemas, the tool answers by tool) and the run writes one `prompt_sizes` event to its trace (FlowPilot → Trace, "Size").
- A file a stranger uploads has a size limit. The public form's upload area (`form-uploads`, open to anyone so a visitor can attach a CV) had no size limit on any live instance — the 10 MB cap was written on a fresh install only — so a few direct calls could fill a Free project's 1 GB storage. Live instances get the same caps a fresh install has (forms 10 MB, documents 50 MB; River's staff pictures 25 MB); a cap an operator set smaller is kept.
- A visitor's vote on a knowledge-base article counts once. `bump_kb_article_feedback` counted every call — any number of articles per call, any number of calls — and three negatives flag an article that the knowledge base's workflow tells an agent to rewrite, so a stranger could flag every article and steer what the agent rewrote. A vote now counts once per chat session and article (`chat_feedback.kb_counted_slugs`), only when the session's own feedback row cites the article, and for at most five articles per call; the agent reads the visitors' questions behind a flag before it changes the text. A visitor no longer reads whether an entity's approval chain is satisfied (`chain_approval_satisfied`).
- Every edge function asks who is calling. All of them are deployed without the gateway's JWT check, and six asked nobody: `system-integrity-check` disabled skills and automations and unlocked objectives for whoever found the URL (now an admin, the platform or the scheduler); `media-optimize` read and wrote any storage bucket — the private documents too — as the service role (now staff or the platform, and the public images bucket only); `score-visitor-intent` scored every lead for anyone (now the scheduler, the platform or staff); `chat-stt` sent up to 25 MB of audio to the speech provider per call with no ceiling (now the same per-visitor and hourly limit as the other public AI doors — 30 per five minutes by default); `track-auth-event` wrote "signed in" for any account into the security log (the account is now the session's, and without a session only a failed sign-in, a reset or a sign-up is recorded, tied to no account); and `setup-database` asked for the service key and never compared it, so the first caller on a new instance could make the first admin. A guard finds every function that shows no caller check and fails unless it is named as open on purpose, with why.
- The customer page opens for a contact again. `get_customer_360` asked orders and bookings for `lead_id`, which neither table has; the strict read turned that error into a failure of the whole page for every contact with a lead id. Orders and bookings are read by e-mail and party. Found by the view sweep of the fresh install, which held back the hand-started fleet sync.
- A customer is not staff. Customers sign in to the portal now, and four policies let any signed-in user in. An approval request could be written by anyone signed in, with the role that decides it and its status chosen by the writer, and the requester could approve his own — `sync_vendor_invoice_on_approval` then approved the vendor invoice. Now only staff ask, the row takes its deciding role from the rule (`admin` without one) and is born `pending`, a browser can only withdraw its own request, and nobody but an admin approves a request he asked for (on `resolve_approval` and the chain step alike). An open meeting room no longer hands out its password (to anon either); every skill's instructions and the business's sales profile are staff reads (the visitor chat still reads the visitor skills).
- A customer who holds a service gets a way into the portal. Only a signed agreement invited its customer; a service set up by hand — how a service provider without a signing step works — invited nobody, so on optic three services sat in the portal with no customer able to sign in and see them. `invite_customer_to_portal` (a subscription, a contact or an address) makes the account and mails the invitation, once per address; the automation "Portal invitation for a new service" runs it on `subscription.created`, and Subscriptions has an "Invite to the portal" action per service. A service raised `subscription.created` twice (the row's trigger and `create_manual_subscription` itself), so every automation and webhook on it ran twice; the row is now the one source and carries what the function's event had. The invitation also found no existing account past the first 200 users, and two invitations for one address at once failed instead of answering `existing`. The portal follows the shop, not the e-commerce module (which is the product catalogue too): with the storefront off (`store.storefront: false`) a customer is no longer offered addresses, a wishlist or "Browse products"; Orders shows when the site sells or the customer has bought something.
- An e-mail address is no longer a credential, and four database functions are closed to visitors. The newsletter's "manage my data" page answered its request with the secret itself (a development leftover, `_dev_token`) and mailed nothing, so anyone who knew a subscriber's address could read and delete that subscriber's data — and for a confirmed subscriber the page did not work at all, since the stored token is cleared on confirmation. The unsubscribe link in every newsletter carried the address and nothing else. Both now use a key derived from the address (`_shared/email/address-token.ts`, the HMAC `List-Unsubscribe` already used): the link is mailed, in the visitor's language, and nothing is returned; unsubscribing without the key is refused (an older mail's link mails a fresh one instead). `request_callback` (its `list` action answered the hundred latest callback requests with name, phone and notes), `unsubscribe_newsletter_by_email`, `stitch_visitor_to_lead` and `get_team_member_ids` lose EXECUTE for a visitor; the first three for a signed-in session too — only the platform calls them. No instance had rows behind any of them.
- FlowPilot's own skill search answers what it needs: 10 hits, the best 3 with their full contract and the rest named with one line (`contract`: search the exact name to get it). After folding and lean reads, www's heartbeat still stopped at its token budget — each search answered 20 full contracts (~28 000 tokens) and the run searched three times in a row. Measured on the platform's real skills: 61–69 % smaller per search. The outward MCP gateway keeps full contracts for every hit.
- One event bus: a webhook goes out for what happens, whoever did it. A webhook went out only when the browser called `send-webhook` — an order paid through Stripe, a booking an agent made or an invoice an automation sent reached no webhook — and that call also ran the event's automations itself, with untemplated arguments (`{{event.payload.id}}` as a literal), so an event both raised and called could run its automations twice. Now `event-dispatcher` hands every processed event a webhook subscribes to to `send-webhook` (`via: 'bus'`), which signs and delivers it; a direct call puts an event on the bus instead (an event the platform raises itself is left to the bus); `send-webhook` runs no automations. Stripe and the checkout no longer post their own unsigned order webhooks. The list of events the platform raises (`_shared/events/platform-raised.ts`) is held to the code by a guard, and the webhook events nothing can ever send went from 22 to 17 and may only shrink. NB for a receiver: an order event's `data` is now the event's payload (`id`, `order_id`, `data` — the order row).
- A survey goes out when it happens. A campaign could be set to go out when an order is delivered, a case is closed, a booking is completed, a contract renews or a deal is won — and nothing sent it: five of the six triggers were events the platform never raised, nothing listened for the sixth, and the CSAT sweep asked for a trigger the table refuses. The events are raised where the state changes (`booking.completed`, `order.delivered` / `order.cancelled` / `order.refunded`, `ticket.closed`, `invoice.sent`, `contract.renewed`); an automation per trigger runs `queue_event_surveys`, which queues one send per active campaign for the customer behind the record, due after the campaign's delay and never twice for the same record; `send_due_surveys` mails what is due every fifteen minutes (work probe `due_surveys`), claiming each send first. A resolved case is a trigger too. The answer link is built from the site's address (it read a field nothing writes). A guard finds every raised event and fails a survey trigger or an event automation that waits for one that is not.
- An agent can set up the configuration a person sets in the admin: nine skills reach the tables no skill did — quote templates, product categories, unit families, deal templates, expense rates, tags, the business's bank accounts, outgoing webhooks and which roles see which modules (`manage_quote_template` … `manage_role_access`), each through the generic table engine. A bank account and a webhook are high-risk writes (an agent with nobody at the keyboard waits for a person), the role matrix always waits for a person, a webhook's signing secret is never read back (`has_secret`), and a category's or tag's address is made from its name.
- An agent finds every setting the platform has: `manage_site_settings` gains `describe`, which hands out a catalogue of all 67 settings — what each decides, its fields and allowed values, its module, where a person changes it and which skill to prefer (`_shared/settings/catalog.ts`). The skill's instructions named four keys that do not exist (`site_name`, `theme`, `ai_config`, `chat_config`); an unknown key is now refused with `did_you_mean`, the platform's bookkeeping is read-only, the security dials (staff MFA, injected scripts, the mail guard, log retention, demo/sandbox flags) wait for a person, and a credential is never read out (`[hidden]`) or written through a setting. A guard finds every key the code uses and fails CI when one is not described.
- The agent pages say each thing once: Evolution keeps only Self-Created Skills (soul, learnings, instruction rewrites and the evolution feed were duplicates or read journal rows nothing writes); FlowPilot → Today loses its Pending approvals card (the status bar's "Needs you" is the one number), its Live activity feed, the Jump to card and the dead `next_priorities` list; Agents loses its own MCP activity log (one feed, System → Observability → MCP activity) and its findings, which are Developer → QA findings now; the status bar's "% ok" no longer counts a refusal or a pending approval as a failure and skips skills of modules that are off; Observability drops the Event Bus and Automation Health cards (the Automations page's), the skill count tiles and the two Instance Sync rows that were always the same; the Skills page drops its five count tiles — the amber "Missing instructions" read a valid choice as a fault (Law 2) — and its filters say "Shared with agents" and "AI task"; two texts still promised Browser Control, retired 2026-11-09.
- The process documentation matches the platform again: fourteen of the seventeen process docs named events that are never raised, gaps that have since shipped (the customer moving their own booking, GDPR consent, the contract-to-service repair skill, the plan-change dialog, per-person workload, impairment, tax figures, PO approval chains) and the order confirmation under the wrong module; they now name what the code emits and runs today, and the README counts seventeen.
- The sign-in page and the pricing page speak the site's language: 49 English texts — the sign-in and sign-up forms, their error messages and the demo notice; the pricing page's plans, what they include, the cart buttons and the questions and answers — are visitor texts with their Swedish lines. The ten texts the ratchet still counts are on pages no visitor reads: the two set-up pages shown before there is a database, FlowWink's own documentation and the editor's preview.
- Two reads answer what the question needs: `browse_blog` lists more than ten posts by slug, title and date (excerpt and image with a limit of ten or less, or `full: true`), and `search_knowledge` returns its three best hits whole and the rest as 400-character previews (`cut: true`; `full: true` for all). www's morning heartbeat asked both in its first step — 21 000 + 26 000 characters, 27 000 tokens carried on every later step; replayed on a week of real answers they come to 41 % of the size.
- `translate_site` survives being stopped: the first run with a real model on sandbox translated and published all content in 34 s, then the platform stopped the call at 76 s (WORKER_RESOURCE_LIMIT) in the middle of the interface texts — 360 translated strings were lost (`translate_ui_text` saved once, at the end) and the language was not recorded as in progress, so nothing would have continued. `translate_ui_text` now works in waves of three batches, saves after each, keeps a time budget (`budget_seconds`, default 60) and answers `remaining`; `translate_site` records the language as running before it starts, hands the interface pass the time that is left, and defaults to 60 s.
- `find_in_content` reaches a colleague's agent: it is authorized by `blog`, not admin-only. On optic it was built for Svante's Claude (owner: sales + marketing), which could not see it.
- A miss names what was probably meant: `manage_blog_posts` with a slug that names no post answers `did_you_mean` (the nearest posts by shared words — FlowPilot on www sent one wrong slug fifteen times in a week), `search_partners` reads supplier/vendor/client/customer as its lenses, and `list_communications` takes `direction` and reads status "received" as inbound.
- Visitor texts in the page blocks and customer pages follow the site's language: 90 hardcoded English texts — the newsletter, map, webinar, booking, knowledge-base, AI assistant, carousel, handbook and countdown blocks, the whole signature certificate page, the customer sign-in and signing pages — are visitor texts with Swedish lines. The scanner also counts a destructured default (`title = "Subscribe…",`), the shape that hid 18 of them. 22 remain, on pages a visitor does not reach (staff sign-in, setup, the platform's own pricing page).
- A reset keeps the platform's own configuration: sandbox, rebuilt every night, had no stock locations, trash sources, outreach country policy, HR rule templates, year-end statement sections, cron cadence profiles or partner titles — the wipe emptied them and only a migration seeds them. The admin's "Reset site data" also emptied the automations (which the skill sync never re-adds), journals, tax boxes, pipeline stages, business hours and units. Both wipes keep those tables now; the seven are refilled where they are empty.
- The wiki search answers a long query: when no page bore every word it answered nothing, because the ranking of partial matches was given the rows of the all-words query — always none. It now asks for pages bearing any of the words, most first, says `match: "some_terms"`, and the excerpt is the text around the hit instead of the page's first 240 characters.
- `browse_blog` reads `query` as `search` (it was read by nobody, so a search answered every post there is) and matches the excerpt as well as the title.
- Looking for something that is not there no longer counts against the skill: an agent asking the wiki whether a page exists before creating it was answered `HANDLER_ERROR`, and three such answers in a row would have switched `manage_wiki_page` off for every agent. A handler that answers `found: false`, or a message of the shape "No <thing> with / matching / named …", is `NOT_FOUND` — the caller's miss, never a streak toward self-healing.
- Mail to people outside the business speaks the site's language: the signature request ("Signature requested — …") and the purchase order to a vendor were English on every site. The signature request also wrote the document title and the sender's message into its HTML unescaped, and fell back to another site's address when the site had none — it now escapes both and sends nothing (422) without the site's own address.
- The business's own notices speak the site's language: a new, moved or customer-cancelled booking, an accepted or declined quote and a signed or declined agreement were mailed to the admins in English, the booking ones with a raw UTC timestamp and a relative link. One renderer (`_shared/notices/admin-notice.ts`, texts `admin.mail.*` with Swedish lines) writes them on the business's clock with an absolute link; `email_admins` takes `notice` + `booking_id`, and quote-sign / contract-sign send through it to every admin (they mailed the first five profiles). Live automation rows move to the new arguments only while they carry the seeded text.

- **The site's menu no longer runs past the right edge on tablets.** The header
  switched to the menu button at one fixed width (768 px); a site with seven
  menu items and a cart drew its last item and its theme, account and cart
  buttons past the edge at 800 px, where the site clips them away. The menu now
  measures whether it fits beside the logo and folds into the menu button when
  it does not, at any width. Found by "Check widths" on its first run.

### Added
- **A phrase can be found everywhere it stands, and changed where it stands.** `find_in_content` is one read across website pages, blog posts, KB articles, wiki pages and the translation overlays: the exact phrase, every occurrence counted, with the text around each hit and the skill that edits that kind of content — what a renamed product or a withdrawn claim needs. And `manage_wiki_page` update takes `replace: [{ find, with, all? }]`: the stored page is read, only the named text is changed, and it is written once — a long page is no longer sent again to change a sentence. An edit whose text is not in the page, or stands several times, is refused and nothing is written.
- `translate_site(locale)`: the whole site into a language in one call — declares the language, translates and publishes every page, post, product, category and variant label that is missing or stale in it, then the interface texts (not for Swedish, which the platform speaks). Time-boxed runs; the probed automation "Finish site translations" carries on every ten minutes, and a language that cannot move (no AI provider) is marked stuck instead of retried. Adding a language under Site settings starts it, and the language shows its progress; "Translate the site" replaces the browser loop over pages.
- The customer portal shows the customer's bookings (`/account/bookings`, and the coming ones on the overview): `my_account()` carries `bookings` — the customer's own (by `portal_email()`), the last 90 days and ahead — with the same change-or-cancel link the confirmation mail carries, only on a coming booking. The customer path checks it, and that another customer sees none.

- **Another system's MCP server can be connected as a source of skills.** A
  business that keeps its books (or stock, or anything else) in another
  product connects that product's MCP bridge under Integrations → Connected
  MCP servers: address, key, and which of its tools the agent may use. Each
  chosen tool becomes a skill — a read runs by itself, a write waits for a
  person on every call and exists only on a source opened for writing. The key
  is kept in the vault, read by the platform alone. No system-specific code:
  the platform does not know which system it is talking to (#862).

- **A page can be checked at the widths people read it in.** The page editor
  has a "Check widths" button: the page — with unsaved changes too — is drawn
  at phone, tablet and desktop width in your browser and measured. What sticks
  out past the screen, text that is cut off and text squeezed into a box too
  narrow to read are listed with the block they sit in. The measurement is
  kept with the page, and an agent reads it through `inspect_rendered_page`
  (`width_check`) — with a note when the page has been saved since (#940).

## [4.1.0] - 2026-11-20

### Added

- **A block can be set per screen width.** Every block takes `responsive`
  on its envelope: hide it on phones, tablets or desktops, align its text, and
  — on the eleven grid blocks (features, team, testimonials, pricing, gallery,
  products …) — choose the number of columns at each width. In the page
  editor it is the "Per screen width" button on a block; an agent sets it with
  `manage_page` or `manage_page_blocks` (`describe_blocks` returns the rule).
  A single-block add or update can now also set the section surface and the
  anchor, which only a whole-page write could before.

- **An employee's own pages follow the site's language.** Leave, the time
  clock, expenses, payslips, skills, goals and reviews, the employment
  contract and a manager's team were English built into the code, and showed
  stored values as they are ("employee_review", "on_leave", "sent"). They are
  visitor texts with the platform's Swedish, and a stored value is a word
  (`src/lib/staff-words.ts`). The payslip itself, the time clock's durations
  ("8 h 30 min") and the dates of an employment contract follow too.

- **More of what a visitor meets follows the site's language.** Order
  tracking, the page where a subscriber views, exports or deletes their
  newsletter data, the newsletter confirmation, signing a document from a
  link, the cart sidebar and the stock status ("In stock", "Notify me") were
  English built into the code. They are visitor texts with the platform's
  Swedish.

- **The customer's own pages follow the site's language.** Signing in,
  activating an invited account, orders, addresses, the wishlist, the profile,
  support requests, services and the assistant's introduction were English
  built into the code. They are visitor texts now, with the platform's
  Swedish. A ticket's status, priority and category, a service's state and a
  price's "/ month" are words in the customer's language instead of the stored
  value (`src/lib/customer-words.ts`).

- **A Swedish site is Swedish from the first day.** What a visitor reads on
  the platform's own pages (the shop, the checkout, the customer portal, the
  booking, quote, agreement and invoice pages, the invoice PDF, the ticket and
  booking mails) was English until someone had the instance translated — and
  whatever was added later stayed English. The platform now ships its own
  Swedish for all 611 visitor texts, used wherever the reader's language is
  Swedish and the instance has no wording of its own. An instance's own
  wording still wins.
  The customer portal's menu, title and sign-out, and three mails that were
  English for everyone — the receipt of an accepted quote, the receipt of a
  signed agreement and the invitation to the portal — are visitor texts in
  the site's language now.

- **A quote or an invoice for a customer who is not a contact yet.** New Quote
  and New Invoice offered a list of existing contacts and nothing else: to
  invoice someone new, a person had to leave, create the contact and start
  over. Both dialogs take a new customer's name and e-mail in place; the
  contact is created with the draft, and an address that already has a contact
  uses that contact.

- **The core customer mails exist in Swedish.** On an instance whose site
  language is Swedish, the invoice, the quote, the agreement, their reminders,
  the booking confirmation and the order confirmation existed in English only,
  so a Swedish customer was mailed "Please find your invoice attached". Swedish
  versions are seeded where an instance has none of its own.

- **The cart, the checkout and the page after a purchase speak the site's
  language.** Their texts were English built into the code; they are visitor
  texts now (50 keys under `checkout.*` and `cart.*`), translated per instance
  like the rest of the storefront.
- **The business hears when a customer cancels a booking.** A customer who
  moved their booking from the link told the admins; one who cancelled told
  nobody. The admins are now mailed who, when and what the customer wrote.

- **A purchase with Stripe off is a whole purchase.** Found by buying in the
  shop in a browser as a visitor. The page after the purchase said "Awaiting
  payment…" for a paid order, for every buyer without an account (also after a
  Stripe payment): it read the orders table, which a visitor may not. It reads
  the buyer's own order by its key now. And a test-mode order (Stripe switched
  off) was born paid, which raised no "order paid": no receipt, no order
  confirmation, no stock taken. It is created pending and then paid, like a
  Stripe order, and the buyer gets both mails. The nightly customer path buys
  in the shop.

- **The customer changes their own booking.** The confirmation mail said
  "contact us" and that was all: no link, no page, and no way to move a booking
  at all. The mail now carries a link to the booking's own page
  (`/my-booking/<key>`), where the customer picks another free time or cancels —
  no account. A move meets every rule a new booking does (opening hours, blocked
  days, capacity, the person's calendar), sends a new confirmation and tells the
  admins; a cancellation frees the time and offers the waiting list, as before.
  The nightly customer path does it in a browser.

- **The logs are thinned every night, and the database says how full it is.**
  Nothing thinned the agent log: on one instance 92 % of its rows were scheduled
  sweeps answering "nothing to do", kept since August. A change an agent or a
  person made is kept whole; a lookup's answer is shortened after 30 days and
  the row removed after 90, as are refused and failed calls and scheduled
  ticks. Rows an objective counts, rows tied to an approval and rows of unknown
  kind are never touched. Observability → **Database size** shows the size
  against the quota, the largest tables and what the last night removed, and
  carries the dial (days, quota, on/off) per instance.

- **Invoices out to another bookkeeping system.** When the books are kept in
  Fortnox, Visma or elsewhere, the issued invoices can now be handed over:
  Invoices → *Export basis* downloads a period as a CSV file (one row per
  invoice line, with the buyer's organisation number) and marks the invoices as
  handed over, so the next export offers only what is new. An agent or a bridge
  does the same over the gateway (`list_invoice_basis`,
  `mark_invoice_basis_exported`) and writes the other system's invoice number
  back with `confirm_invoice_export` — the same invoice is never imported twice.
- **Agent work on the dashboard.** A panel for an owner, not a developer: how
  much the agents did today and which ones, what is waiting for a person
  (operations an agent staged, questions an agent asked on a task that nobody
  has answered), and the calls that were refused or failed in the last seven
  days with the reason in words. Scheduled jobs and a person's own clicks are
  not counted, and a module that is off stays out of it.
- **Agent work, by business area.** The dashboard panel now lists the week's
  agent work per area (Sales, Invoicing, Bookings …) with a link to that
  area's page: how many calls changed something, how many only looked, which
  agents did it and the skills they used most. A connected agent is shown by
  its own name (Hermes, Claude …) when Federation is on.
- **Agent work shows what the checks flag.** The dashboard panel lists the
  findings an agent starts its day from — operations (sales, receivables,
  contracts, support, field service, automations, chat) and, when Accounting
  is on, the books — highest severity first, each with a link to its area and
  the skill that fixes it. A finding with no fix is marked as yours to decide.
  Findings of the same kind (one overdue filing per month) fold into one row.
- **Agent work for every role.** The panel is no longer the admin's alone: a
  salesperson sees what the agents did in the sales chain, a support lead what
  was done to the tickets. Every agent call is now stamped with the module
  that owns its skill, and staff read the calls of the modules their role is
  granted under Users → Role Permissions; flagged findings are scoped the same
  way. Calls made before this update stay visible to admins only.
- **Agent work opens the record.** A new "Latest changes" list in the panel
  shows the last calls that changed something — skill, action, which agent —
  and links straight to the lead, deal, company, contract, ticket, quote,
  invoice, order, project, page, article or candidate it touched.
- **The books can be kept somewhere else.** Accounting → Settings → Ledger:
  with "Kept in another system" (Fortnox, Visma …) FlowWink no longer books
  invoices, paid orders or vendor invoices by itself, and the books check stays
  quiet instead of listing every invoice as unbooked. Vouchers already booked
  are left alone; switching back lets the catch-up book what was skipped.
- **A paid order gets its receipt by itself.** The receipt is the order's paid
  invoice, sent by the new automation `Receipt on paid order` in the language the
  customer ordered in (`order_receipt` template, en + sv). It can be switched off
  per instance, and it needs the Invoicing module. The public invoice page is
  translatable and calls a paid invoice a receipt. The PDF is still in English.

- **`npm run qa:quiet`** — a fresh stack must be quiet: the heartbeat
  answers `skipped`, the briefing answers `quiet` and writes its row without
  a report version, a chat message or a mail. The nightly fresh install runs
  it before anything is seeded, the one place a virgin instance exists. Its
  first run found two things that alarmed a newborn: every daily job was
  "unhealthy" because its hour had not come (`enrichCronHealth` now gives
  "never ran" a day's grace by pg_cron's own history, the pulse profile), and
  the language proof of `20261026080000` left a "Proof" lead in every
  instance's CRM — the migration cleans it now, and
  `20261107120001_bevisordern-lamnar-ingen-lead` removes the one already there.

**Reports — what an agent worked out, as a page**
- Scheduled reports: the daily briefing, the weekly digest and the month
  close are published as versioned pages (`daily-briefing`, `weekly-digest`,
  `month-close-<y>-<m>`); the briefing's chat message and mail link to them.
- "Mine" on Reports — the shared ownership lens over the first requester;
  `list_reports mine: true` over MCP. Reports stay shared within the role
  matrix; the module is the wall, the lens a filter.
- The Reports module: `publish_report` turns an agent's result into a versioned
  page under `/admin/reports/<slug>` — markdown with KPI tiles, bar / stacked /
  line / pie charts, notes, details, or a sandboxed HTML page. Every publish is
  a version, identical content adds none, `expected_version` refuses a stale
  write. The platform stamps who published (FlowPilot, Flowwork, the MCP key's
  agent) and who asked; archive, restore and rename are a person's.
- Live blocks: figures fetched when the report is opened, as the reader, reads
  only — a report of live blocks is a dashboard. "The state of things" /
  "Läget just nu" is the standard one, published by FlowPilot in the site's
  language and kept present by a daily automation.
- A report about a company, a deal or a project is shown on that page; the
  accounting workspace lists the reports written for the books.

**Workspaces**
- Accounting, HR, Sales and Support get their own left menu; the FlowWink
  sidebar folds to a rail and the person's gesture is remembered — no setting.
  Employees reach their own pages (expenses, timesheets, leave, payslips) under
  My account.

**Users and the platform**
- The agent's day: **Activity** per connected agent on the Agents page (calls,
  outcomes, skills, reports, steps — an admin's or the owner's read) and
  `agent_day_report` over MCP. The activity log carries the agent's key id as
  a column now, set on every logged call and backfilled.
- The MCP door is judged on its body: the admin's address probe, the
  Connect-agent wizard's **Test the connection** and the nightly MCP regression
  (`MCP_PROBE_SITES`, every site's `/mcp`) all make a real `initialize` and
  read the decoded answer — a header probe had passed a `/mcp` that answered
  plain JSON labelled gzip for a week.
- Last sign-in and last activity on the Users table, and in `users_list`.
- Module automations follow the edge deploy: the first admin visit inserts the
  ones a module is missing, by name, once — a retuned schedule or a deleted
  automation is left alone.

### Changed
- The reasoning loop folds a tool answer the model has already read: the answers of the last two tool turns stay whole, an older answer over 1 500 characters is replaced by its beginning and a note that the tool can be called again (a skill's instructions are never folded). Every step resends the whole conversation, so one large answer early was paid for on every later step. Replayed on four days of heartbeats: 20–25 % fewer prompt tokens on www, Nordbrygg and LiteIT, where two mornings out of four stopped at the token budget. `foldToolResults: false` keeps every answer whole.

- **A sweep asks whether there is work before anything wakes.** Four
  automations fired every fifteen minutes on every instance (qualify new leads,
  score visitor intent, webinar reminders, the social post scheduler) and mostly
  found nothing — about 380 function invocations a day per instance. Each now
  declares a probe the database answers; with no work, neither the dispatcher
  nor the skill is woken, and the automation still reads as alive. The moment a
  lead, a scheduled post or a registration appears, the next minute's pulse runs
  it. An automation whose module is off is skipped by the dispatcher too.
- **Two more sweeps ask first.** The SLA sweep (every 15 minutes) runs only when
  an SLA policy is enabled, and the hourly consultant reindex only when a
  profile is waiting to be embedded.
- **agent-execute's pipeline is importable.** The 20 500-line executor moved
  from `agent-execute/index.ts` to `_shared/execute/core.ts` as
  `handleAgentExecute(req)`, byte-identical but for the import prefixes and the
  wrapper; `index.ts` is the HTTP door, `serve(handleAgentExecute)`. Nothing
  behaves differently. It is the first step toward running a skill in-process
  from the ReAct loop, the gateway and the dispatchers instead of over an HTTP
  hop inside the same project (one invocation per tool call, not two; one auth
  gate, not two). The 169 guards, scripts and docs that read the pipeline's
  source read the new path; the edge type-check baseline carries the file under
  its new name.
- **The executor runs in-process for FlowPilot and the gateway.** The step
  after the move: the core answers `executeSkillRequest(body, auth)` →
  `{ status, body }` instead of `handleAgentExecute(req)` → `Response`, and
  the HTTP door keeps only what the wire needs (the auth header, CORS, the
  `async: true` handoff). The request contract is `_shared/execute/types.ts`
  (no imports). The MCP
  gateway's `executeSkill` calls it directly, and the ReAct loop runs it
  through `ReasonConfig.runSkill`, which the heartbeat, workspace-chat and
  agent-operate pass, instead of `fetch(.../functions/v1/agent-execute)`:
  one fewer edge invocation per tool call (a heartbeat with ten tool calls
  was eleven invocations on a 500K/month budget), no second auth gate, the
  JSON once. Measured on a local stack (`browse_blog`, n=40): through the
  gateway p50 68 ms before, 59 ms after — the hop's ~10 ms gone; direct
  unchanged at ~20 ms; what remains above direct is the gateway's own
  per-call work (key lookup, catalog). Behaviour is a move,
  not a change — the request still takes one JSON round trip at the door, so
  a handler never mutates the caller's own arguments. The dispatchers that
  rely on `async: true` and the other HTTP callers are unchanged. The 165
  guards that read the executor as text read the core.

- **`internal:` handlers are a registry, not a chain.** The executor's 77
  `else if (handler === 'internal:…')` arms (`_shared/execute/core.ts`) are one typed `INTERNAL_HANDLERS`
  map (`InternalCtx` names what a handler may read of the request) and one
  dispatch line; the four long arms (`read_sie_file`, `comment_on_task`,
  `set_performance_mode`, `set_skill_trust`) are named functions. A guard
  now discovers every `internal:` handler in the seeds and requires a registry
  entry (or a response adapter, or the reconciliation prefix) — the 19 guards
  that each pinned one arm by name read the registry key instead.
- **Developer has three doors, Skills one page.** `/admin/developer` is
  MCP Keys · Content API · Webhooks, each introduced by who it is for; the
  Content API explorer runs as the signed-in person (so "requires auth"
  endpoints answer) and its docs link exists. Skill control (enable, MCP
  exposure, definition) moved from Developer to `/admin/skills` → **Manage**
  beside **Browse**, with a sidebar entry under System beside Modules; `?tab=mcp-skills`
  redirects. Removed: the mock "Dev Tools" tab, the n8n template brochure,
  the explorer's third copy of the MCP client config (the wizard has it).

### Fixed

- **The cart block said "Totalt" on every site.** One Swedish word was built
  into the cart block, so an English site showed Swedish there. It is a
  visitor text now, like the rest — as are the booking block's default texts
  ("Request appointment", "Thank you! We will contact you…") and the survey
  page a customer answers from a link.

- **A broken signing link no longer shows the database's error.** The page
  for signing a document printed the raw error to the visitor ("invalid input
  syntax for type uuid"). It says the link is no longer valid; the error goes
  to the log.

- **The lines the code adds to a booking confirmation follow the mail's
  language.** A Swedish confirmation for a video meeting carried "Join the
  meeting:" in English, and the note the customer wrote was put into the mail
  unescaped in an older template shape. Both are visitor texts now.

- **A reset no longer takes the mail templates with it.** The nightly rebuild
  of the sandbox emptied the mail templates and nothing put them back, so every
  mail it sent was the built-in English fallback; "reset site data" on a real
  instance had the same hole. A rebuilt sandbox gets the platform's templates
  back, a site reset keeps the business's own, and an instance that already
  lost them has them restored.
- **Every invoice series runs in order.** Invoices made from an agreement, a
  subscription period, a subscription change and a service order were numbered
  with five random digits (`CTR-20261119-48213`): no running series, and two
  the same day could draw the same number and fail the billing run. Each has
  its own series now, `CTR-2026-00001`, `SUB-…`, `SUB-ADJ-…`, `SO-…`, one
  counter per year. Invoices already numbered keep their number.

- **An invoice no longer tells the customer where it was generated from.** The
  customer's invoice page and PDF read "Notes — Generated from contract
  <internal id>" on invoices made from an agreement, a subscription period, a
  till receipt or timesheets. That line now goes to an internal field shown
  only in the admin; what a customer can use (a PO number, the period billed)
  stays. Drafts are cleaned; an invoice already sent is left as it was sent.
  The timesheet invoice also takes its number from the one invoice series.

- **The Daily Briefing writes when the morning has news.** A small site was
  mailed every morning: "Traffic down 60% vs last week — consider new content"
  was an action item on 19 page views against 47, and cost ten health points;
  and without it the mail went anyway, because one page view in 24 hours or a
  blog post from earlier in the week counted as something to tell. Traffic now
  has a floor — no trend is stated against a week under 100 page views, in the
  mail, the chat message, the dashboard and the health score — and a figure is
  a reason to write only when it is news: an action item, a finding, a lead, a
  post published since the last briefing. Sites with real traffic are told
  their day as before. The briefing's row records why it was sent
  (`metrics.reasons`).

- **The customer portal starts with what the customer has.** It opened on the
  order list, so a customer with a service agreement and no shop purchases saw
  "No orders yet — browse products" and a menu of Orders, Addresses and
  Wishlist. The portal now opens on an overview — what is waiting for them (an
  invoice to pay, a quote to answer, an agreement to sign) and what they have
  — and the menu puts services, invoices and agreements before the shop.
- **Customers can see their invoices and agreements in the portal.** Neither
  had a page: invoices could not be read by a customer at all, and "Contracts"
  showed an employee's own employment contract. Both open the same page the
  e-mail linked to. An order placed as a guest now shows up once the same
  person registers and confirms their e-mail address.

- **One set of figures for the platform.** The agent's own instructions said
  "500+ skills", the template blog posts and knowledge base "30+", one page of
  the FlowWink template "60+ Modules" beside "68 modules", and the docs "70".
  Everything now says 600+ skills and 68 modules, and the check that keeps the
  advertised figures true reads the whole codebase instead of three folders.

- **The heartbeat delivers again instead of scoring housekeeping.** On liteit
  the weekly blog post stopped: every morning the heartbeat opened with
  `evaluate_outcomes`, scored seven old rows and ran out of its token budget
  (125–131k) before it wrote anything. The rows were instance-health and
  integrity checks written under the `flowpilot` name — 105 of them unscored —
  not decisions of the loop. `evaluate_outcomes` now hands the model only
  actions that carry a run's trace, scores reads `neutral` itself (a read
  changes nothing to judge), and returns five at a time instead of fifteen.

- **A customer is told about their support case.** A case opened for a customer
  sent them nothing, and the staff's reply was only visible in the customer
  portal — where someone who wrote in through a form, or was entered by hand,
  has no account. The customer is now e-mailed a receipt with the case number
  when a case is opened, and each reply staff write. Internal notes are never
  mailed; a case that came in by e-mail gets no automatic receipt. Switch it
  off with the Tickets setting `customerEmailEnabled: false`.
- **The case reply box says who will read it.** The box in the admin was
  labelled "Add a comment…" and saved everything as a reply the customer could
  see. It now has two modes, "Reply to customer" and "Internal note", and a
  line that says where the text goes.

- **A contact you create is the page you land on.** The pipeline is ordered by
  score, so a contact created by hand (score 0) became the last card of its
  column and could not be found on a long list. Creating a contact now opens
  it, and "already exists" offers a link to the existing one.

- **An invoice created by hand has a due date and the customer's name.** An
  invoice made with New Invoice in the admin was born with no due date — so it
  was never overdue and no reminder was ever sent — and without the customer's
  name and e-mail on the invoice itself, so the customer's invoice page and PDF
  did not name them. Every invoice now gets its due date from the payment terms
  (30 days when none are stated) and its customer from the lead, whoever
  creates it. A draft that already lacks a due date gets one when it is sent.
- **Every "no" the gateway says is answered with a code and written down.** An
  agent that ran a skill by a name that does not exist got one sentence back
  and the call left no trace; so did a tool the connection does not carry, a
  call outside the key's scope or the owner's reach, and a write on a read-only
  key. Each is now one row in the agent log with a stable code, and the answer
  carries `code`, `retryable` and `hint`. A name that is nearly right is
  answered with the right one (`did_you_mean`); a skill whose module is
  switched off says so; a skill called as a tool on a dispatch connection is
  pointed at `execute_skill`. An unknown name no longer reads as a failing
  skill: the three a day it took put "Skill failing: read_skill" on the fleet's
  board. A connected agent's searches now show under its Activity (the row
  lacked the key), and the gateway's lookups are thinned with the other logs.
  The REST answer to an unknown tool no longer lists every tool name.

- **A generic list is sized for the agent that reads it.** On a customer
  instance an agent paged every project task 31 times to find one: a page of 50
  was 58–71 KB of briefs and checklists, and a page of documents carried every
  file's extracted text. Every `db:` skill's `list` (91 skills) now cuts a long
  text to a preview and leaves a long structure out, naming both per row in
  `_cut` (`get` returns a row whole, `full: true` lists rows whole, `fields`
  picks the columns), and answers `total`, `offset`, `limit` and `next_offset`.
  `updated_since` / `created_since` list what changed. A cut preview written
  back as an update is refused, so a brief is never shortened by accident. An
  offset past the last row is an empty page.
- **The start of an id finds the row it belongs to.** A list filter on a uuid
  column takes the first 8+ characters (`project_id: "f3b6fce9"` used to answer
  Postgres' "invalid input syntax for type uuid") and names the whole id under
  `id_prefix`. `get` by the start of an id, or by one padded with zeros, reads
  the one row that starts so; `update` and `delete` never act on a guess and
  answer with the id to re-send — the task rule, for every generic table.
- **A search is found under the name the caller reaches for.** Four skill
  schemas declared `search_query` while the engine read `search` alone: the
  term was dropped as "not a column" and the whole list came back. `query`,
  `search_query`, `q`, `search_term` and `keyword` are now the search. A
  document is found by title, file name, description and extracted text (it was
  file name only); a task by title and brief; a table that declares nothing by
  what its rows are called. `manage_project_task` advertises `get`.
- **A person can write a whole quote in the admin.** The quote editor had no
  field for the title, the introduction or the terms the customer's page
  shows — only an agent could set them — and the line description was squeezed
  to a box too narrow to read. The editor is wider, the description has its own
  row, and title, introduction and terms can be written; "Notes" is labelled
  as internal, since the customer never sees it.

- **A quote or invoice made by hand continues the same number series as one an
  agent made.** The admin and the skills each kept their own count: a quote
  created in the admin could get a number already in use (a second QUO-0001),
  and an invoice was numbered INV-0007 from the admin but INV-2026-00007 from
  an agent. There is one counter now, and it never answers a number that is
  already taken. Invoices created in the admin follow the yearly series
  (INV-2026-00045); numbers already issued are unchanged.

- **An invoice an agent sends reaches the customer.** `manage_invoice send`
  set the status to sent and e-mailed nobody; only the button in the admin
  mailed the invoice. The skill now mails it (PDF attached, link to the
  invoice page) and answers `email_sent` or `email_error`.
- **The invoice says who it is from and how to pay.** The invoice page and the
  PDF carried no seller name, organisation number or VAT number, and one way
  to pay: a card button that failed on every instance without Stripe. They now
  print the seller from Business Identity and the bankgiro / IBAN from
  Invoices → E-invoice, with the invoice number as reference; the card button
  shows only where a card can be taken.
- **An invoice PDF no longer fails on one character.** A line or a note with a
  character outside the PDF font (an arrow, an emoji) failed the whole PDF and
  the invoice mail went out without its attachment. The PDF also printed
  "Company" as the seller, an empty quantity on contract and subscription
  invoices, and the due date under the table header.

- **The customer sees what a quote is, whose it is and on what terms.** The
  page behind the link in the quote mail showed a number, the lines and a
  total — not the sender, the recipient, the title, the introduction or the
  terms the seller had written. It shows them now.
- **The signing page names both parties.** It read "Between you and" followed
  by the reader's own name; it now reads the seller and the counterparty.

- **A booking is confirmed to the customer whoever made it.** The confirmation
  mail was sent by the page that booked; a booking an agent made over the
  gateway gave the customer nothing, and no lead. An automation now confirms
  every new booking, once (a booking the page already confirmed is not mailed
  again; a cancelled or past one is not confirmed), and
  `send_booking_confirmation` sends or re-sends it on request.
- **Sending a contract for signature e-mails the counterparty.** The skill
  issued the signing link and returned it; only the admin's button mailed it.
  It now mails the counterparty and says whether it did (`email_sent`,
  `email_error`).

- **The log-thinning migration applies on an instance with history.** Its own
  proof assumed a nearly empty log: on instances with ten to twenty thousand
  old rows the proof's rows were not reached in one bounded batch, the proof
  failed, and the migration — and every one after it — stayed unapplied for a
  sync. The proof now runs only where there is no history (the fresh install),
  and no longer does a night's deletes on a live instance to roll them back.

- **The invoice PDF is in the customer's language.** Its labels were English
  ("INVOICE", "BILL TO") whatever the customer ordered in. They are now the
  `invoice.*` visitor texts the invoice page reads, in the order's language,
  else the party's, else the site's, and a paid invoice, the order's receipt,
  is headed RECEIPT with no due date. Ten keys are new (`invoice.billTo`,
  `invoice.unitPrice` …): a site that wants them in its language adds them under
  Visitor texts; until then they are English.
- **Self-healing no longer takes a fixed skill away again.** An instance lost
  `manage_blog_posts` for four days: calls failed one night, the fix was
  deployed (which lifted the quarantine), and the next heartbeat quarantined
  the fixed skill on the same old failures. Only fresh evidence counts now: a
  failure from before the skill last changed (a deploy, or a person's
  re-enable) ends the streak, and a streak whose newest failure is over a day
  old is history. "… required for update" is read as the caller's missing
  argument, not a broken skill.
- **`check_operations` answers again.** The "idle, not overdue" rule was
  declared for a text trigger type and called with the table's enum, so every
  call raised "function … does not exist". The night's proof went red on it and
  no instance was synced, so it reached nobody. The rule now answers for the
  enum too, and the skill smoke treats a function SQL cannot find as a bug —
  it had filed this one as a review item and stayed green.

- **A sweep with no work is idle, not overdue.** `check_operations` told www,
  optic and liteit every hour that 2–5 scheduled automations were overdue
  (high). Each was a sweep with a work probe that found nothing to do: it keeps
  its due time on purpose so it runs the minute work appears, and the
  dispatcher notes it idle on every tick. `manage_automations list` now answers
  `idle` for it, the admin's automation health no longer calls it stale, and
  `check_operations` stops counting it — one rule in all three. When the
  dispatcher stops, the note stops and the sweep is overdue again.

- **A rule the database keeps no longer reads as a broken skill.** A taken
  booking slot, a full or closed webinar and a vendor bill that is not yet
  approved were answered by the database on purpose, but classified
  `HANDLER_ERROR` — so three visitors in a row on a taken slot were a
  self-healing streak that would switch the public booking off, and the process
  battery's deliberate refusals were filed on the fleet's board as "Skill
  failing" (51 posts). An `rpc:` skill's RAISE EXCEPTION (SQLSTATE P0001) or its
  own `{ success: false, error }` is now `RULE_REFUSED` where no more specific
  code fits; self-healing and the machine room skip it.

- **The fleet list forgets test stacks.** The endpoint's list of instances read
  35 where 8 were real: the rest were test installs that pinged once. An
  instance that pinged once and has not been seen for a week is now forgotten,
  nightly; an instance that pings daily stays, wherever it runs.

- **The feedback board no longer fills with the same report.** The public
  board on the fleet's endpoint read 62 open bugs; 60 were three titles filed
  four times a day by CI test stacks — every run is a new instance, fails
  skills on purpose and reported it. A report from an instance now joins the
  open post that already says it (the post shows "Reported N times"; a
  person's post is never merged), existing duplicates are merged where nobody
  voted or commented, an instance under a day old files no defect, and test
  stacks send nothing.

- **The Agent work panel counts the whole week.** It read the week's agent calls
  as rows and counted them in the browser, and the API answers at most a
  thousand rows: on an instance where the agents made more calls than that in
  seven days, "This week, by area" and the refused and failed tiles were too
  low, silently. The week is now counted in the database
  (`agent_work_counts`, invoker rights — the reader's own sight decides what is
  counted) and arrives as a few hundred groups whatever the volume.

- **The Agent work panel downloads far less.** It used to fetch every call's
  whole answer to show four numbers; it now reads only the fields it draws
  (less than half the data on a test site, more where agents list a lot).
- **A plan step runs only when it carries what its skill needs.** A plan
  writes each step's arguments before anything has been read, so a step whose
  arguments come from a read was stored half-empty. On optic, FlowPilot's plan
  for watching Peter's projects ran `comment_on_task` as `{kind: 'question'}`
  twice a day and failed with "body is required", while the same heartbeat
  asked the right question in its own turn. `advance_plan` now checks the
  step's arguments against the skill's declared `required` list. A step that
  leaves one empty is handed to the reasoning loop (`needs_reasoning`, step
  `handed_off`). It is not run, not counted as a failure, and still finishes
  the plan. A skill it cannot read runs as before.
- **A blog post id that names nothing is "not found".** `manage_blog_posts`
  update, publish, unpublish and delete with a `post_id` no post on the site
  carries answered "Update post failed: Cannot coerce the result to a single
  JSON object". Hermes got that nine times on www while setting covers on
  another site's posts. It is now `NOT_FOUND`, never retried, and the hint
  says to check which site the agent is connected to. Nothing is written. The
  slug case was already handled (#998).
- **Three morning reviews are reads.** `support_list_conversations`,
  `deal_stale_check` and `lead_pipeline_review` only select, but no read rule
  knew them. Each run by a connected agent was logged as "an agent acted on its
  own", and a read-only key or FlowWork refused them. They now join the read
  list. Their writing neighbours (`support_assign_conversation`, `add_lead`,
  `manage_deal`) stay staged.
- **Fewer wasted agent calls.** From what agents actually failed on across
  four live sites: the blog skill now accepts the `id` it hands back itself
  and says plainly when an address matches no post (it used to answer "post_id
  or slug required" to both); a request that is still waiting for approval is
  recorded as a refusal, not a failure, so it no longer counts toward
  switching the skill off; and an unknown approvals action names the real ones.
- **A monthly job is not "never ran" before its month has come.** Every
  instance reported `purge-stale-prospects` (the 1st, 03:15) upstream as "never
  ran" each night: its 1 November run was purged on the 4th, before the
  history began keeping each job's last run (20261106080000), and it would have
  stayed red until 1 December. The cron health judge now gives "never ran" a
  verdict only once the complete run history covers the job's longest gap, an
  upper bound read from the schedule (a month, a week, a day). It can only
  withhold that verdict, and a failed run or a foreign host is red as before.
- **A change is proved before it reaches the fleet.** The nightly fork sync
  now installs main from zero and runs every process first, and syncs only
  when that is green. Until now the sync ran hours before the proof, so a
  faulty change could be live on every site before anything had tested it.
- **A database or server change is proved before it is merged.** A pull
  request that touches migrations, edge functions, skills or templates now
  runs the whole process battery against a site installed from zero. Such
  changes used to run for the first time the night after the merge.
- **You are told when the sites were not updated.** The nightly sync waits
  for the proof, so a failed proof deploys nothing — and used to say nothing.
  An issue now opens when a sync did not go through or none has succeeded for
  a day and a half, says which step to look at, and closes itself when a sync
  succeeds.
- **The receiving instance counts its own ping.** The feedback endpoint (www)
  records its own daily ping without crossing content-api, and did so with a
  hand-written upsert that never touched `ping_count`, so the fleet view read 1
  for it however many days it had pinged. It now goes through
  `feedback_record_ping`, the function every other instance's ping reaches.
- **An invoice dated in a closed month is refused again.** Yesterday's change
  for books kept elsewhere let a sent invoice through whenever its booking
  failed, so one dated in a closed month was issued and left unbooked. Only
  the missing accounting grant is let through now; a closed month refuses the
  send and the invoice stays a draft. Found by the night's fresh install.
- **Sending an invoice no longer needs the accounting grant.** A salesperson
  without it was refused ("Requires the accounting module") because the booking
  behind the send could not run. The invoice is sent, the booking is caught up.
- **An order is revenue when it is paid.** Marking an order delivered wrote
  `completed` over its payment status — losing `paid`, and turning an unpaid
  delivered order into revenue — and the weekly briefing counted revenue on
  `completed` alone, so a paid order not yet delivered was missing. Delivery no
  longer touches the payment status, and the briefing counts what the Orders
  page counts.
- **The daily briefing's schedule is the platform's, not FlowPilot's.** The cron
  health filed the briefing job under FlowPilot, so with FlowPilot off a stopped
  briefing was never flagged and never required — while the briefing itself runs
  without FlowPilot. It is judged on every instance now.
- **A receipt is not unbooked work.** A paid order is booked when it is paid,
  and its receipt is an invoice born paid. The booking functions already skipped
  it, but `check_books` reported it as "a customer invoice without a voucher"
  (high), `month_close_checklist` would have failed the month on it and
  `book_unbooked_invoices` listed it every run, booking nothing. One rule,
  `invoice_booked_with_its_order`, now answers for all three.
- **Consultant profiles are re-embedded every hour again.** The consultants
  module schedules its reindex at `7 * * * *` (minute 7 of every hour), a shape
  the dispatcher's cron parser had no branch for, so it switched the automation
  off on its first tick — on every instance with Consultants on, since
  2026-09-04. The parser runs `M * * * *` now, a guard checks every cron
  expression a module seeds, and a migration switches back on what the old
  parser switched off (only where the skill it runs is still enabled).
- **Three inbound endpoints verify their caller; River's media is not
  listable by anyone; what stays open is written down.** `signal-ingest`
  accepted the publishable key (it ships in the site's JavaScript), so anyone
  could create blog drafts, memories and AI work — now the service key, a
  member of staff or the instance's own `signal_ingest_token`. `voice-recording`
  played a voicemail for anyone holding the call id — staff only, the panel
  fetches it with the session. `voice-ingest` takes the provider's URL secret
  on call webhooks, and an opt-in `VOICE_STREAM_SECRET` on the AI stream.
  `river-media` let anon LIST every file the team posted — images still open
  by URL, listing is staff's. `npm run qa:open-access` (nightly) lists every
  table policy, storage policy and public bucket open to an anonymous visitor
  from the database and requires a written reason for each. Known-ungated 12 → 9.
- **Every process is proven to the screen a person looks at.** The battery
  proved the data; nobody opened /admin/invoices to see the receipt was there,
  and on an instance nobody runs the processes by hand. Scenarios now name
  where their outcome shows (`s.shows`), and `npm run qa:process-views`
  (nightly, after the battery) opens each view as an admin in a real browser
  and requires the run's text — 17 views across 16 processes. Its first run
  found three real gaps, fixed here: the quote list showed "—" for every quote
  made without a lead (it read only the lead, never the quote's own
  `customer_name`); the returns list never named the customer; Webinars and
  Recruitment could not be linked to a tab (now `useTabParam`).
- **Gmail can be connected only by an admin of the site.** The OAuth `state`
  was the constant `gmail_connect`: anyone could consent with their own Google
  account and the instance stored it as its inbox; `status`, `disconnect` and
  `update_settings` answered anyone too. The POST actions need an admin (or the
  platform), and the consent screen opens only with a one-time state an admin
  is handed (`begin`), accepted once within ten minutes.
- **migrate-page verifies its caller** (`requireServiceOrStaff`): it fetches any
  public URL and spends AI tokens on it. The wizard (staff) and
  `edge:migrate-page` (service key) are its callers.
- The public-functions guard knows a resolver RPC handed the caller's token
  (`resolve_document_share({ _token })`) as token possession; `document-share`
  was token-gated all along. Known-ungated ceiling 16 → 12.
- **UB becomes IB for agents too.** The agent report read stored opening balances
  per year, so a later year opened at zero and an agent booked the previous closing
  balance as a voucher. Every reader now derives it, and only the bridge of the
  first fiscal year can be stored (`IB_IS_DERIVED`).
- **An order is invoiced at what the customer paid.** Gross lines were read as net
  and VAT added again, and a paid order's invoice asked to be paid. It is now split
  per rate and born paid. A cancelled invoice is no longer reused for its order, so
  the order can be invoiced again.
- **An issued invoice cannot be deleted in the admin view.** Only a draft can: the
  link in the customer's mail stopped answering when the invoice went.
- **Internal order markers no longer reach the customer** in a new invoice's notes.

- **An alarm means something is wrong now.** The bell was amber every day on every
  instance, because any agent run on notify trust painted it; it is amber now for
  a person being needed or something still broken, and a healed integration stops
  warning. A read is no longer "an agent acted on its own". An automation is
  `stale` against its own schedule, not after 48 hours (a monthly job was dead 29
  days of 30), and warns while its own newest run failed, not for a week after.
- **The feedback board and the daily ping write again.** #922 took anon's write
  policies and its EXECUTE on `feedback_record_ping` on the belief that content-api
  writes as the service role; it wrote with the anon client under the name `admin`,
  so every instance's ping answered 500 from 2026-11-08. It now is the service
  client, and a guard scans every edge function for an anon client calling an RPC
  anon has lost.
- **Panels of a module that is off leave the pages they are mounted on.**
  FlowBox shows no chat, ticket, form or call item and no Calls tab for a
  module that is off; Flowwork's document panel saves to the wiki only with
  Wiki on; deal and company pages carry reports only with Reports on; the
  Receiving tab in Inventory needs Purchasing; a lead's process flow shows
  only the steps (deal, quote, contract, invoice) whose module is on, and its
  open quotes need Quotes. `foreign-module-panels-ask` now reads the legacy
  dependency edges and ignores shared reference tables (people, currencies,
  the activity timeline): 24 findings → 8.
- **A module that is off is quiet on Observability, the bell, the dashboard
  and analytics.** Automations, failed skill runs, MCP failures, staged writes,
  notify runs and pg_cron jobs of a module the operator switched off kept
  raising warnings and counts. They are now judged by the module that owns
  them (`src/lib/module-visibility.ts`, the server's `skillModuleOn`); cron
  jobs carry their module (`CRON_JOB_MODULE`) and are never red, never
  required and never "drifted" while it is off. Analytics no longer offers
  "Enable <module>" prompts, Pipeline/Marketing tabs or goal kinds for modules
  that are off. New guards: `off-modules-stay-quiet`, `foreign-module-panels-ask`.
- **Meeting polls says when it is off, and has a place in the sidebar.** The
  Meeting polls tab under Bookings rendered its full desk with the module off
  (the default) — `/poll/<token>` answered 404 and every poll skill was
  refused, so the feature looked present and failed, or was never found. The
  tab now says it is switched off, with a door to Modules for an admin; the
  sidebar carries **Meeting polls** (`/admin/bookings/polls`) under its own
  module, so it appears when the module is on and the route gate agrees with
  it. A role that may use Bookings may use its meeting polls
  (`20261108200000`, insert-if-absent).
- **One service client per isolate.** `getServiceClient()` in
  `_shared/supabase-clients.ts` memoises the service-role client instead of
  running `createClient` on each of its 118 call sites (some inside per-row
  loops; PR #926 counted 648 constructions in one gateway owner filter). Safe
  because no edge code mutates a service client's auth state; `getUserClient`
  stays per-request since it carries the caller's JWT. Measured: 1000
  constructions ≈ 26 ms (bun, supabase-js 2.119) — small per call, paid on
  every hot path.
- **A recurring price says its own period — on the site and at checkout
  (#941).** `products.billing_interval` (month | year) was set in admin and
  read by quotes, but every visitor surface printed "/mo" or "/month" for every
  recurring product, and Stripe checkout created every recurring price with
  interval `month`. A service contract at 14 900 kr per year read
  "14 900 kr/mo" on the site and, bought online, was charged 14 900 kr every
  month. Now one rule (`src/lib/price-period.ts`, `usePricePeriodText`) serves
  the shop page, the products block, the featured product, the product page and
  its related products, the pricing page and two admin previews, with `/year` and `/yr`
  visitor texts beside `/month` and `/mo`; checkout bills on the product's
  period (`stripeInterval`) and replaces a stored Stripe price whose interval
  does not match instead of reusing it (subscriptions already on the old price
  keep it). Guard `price-period-from-the-product` scans every file for the
  shape `type === 'recurring'` beside a hard-coded month.

- **The gateway pays for its own work once.** `/rest/execute` measured 220 ms
  where native `tools/call` measured 32 ms for the same skill on a local stack,
  and the database explained ten of those milliseconds: every REST call and
  every dispatch tool (`search_skills`, `read_skill`, `execute_skill`) re-read
  the whole exposed register (650 rows with schemas) to find one name, and the
  owner filter built a Supabase client per skill — 648 `createClient` calls —
  before asking whether the owner is an admin. The exposed list is remembered a
  minute per (groups, peer ceiling) — the same minute the native handler cache
  gives, and the run is still judged by agent-execute's own gate on every call;
  one service client per isolate; the admin verdict first and once per filter;
  a non-admin owner's module verdicts remembered a minute (`gateway-pays-once`
  guard).
- **The executor pays for its own statements once.** Measured on a local
  stack with pg_stat_statements: of a skill call's 5–8 SQL statements, 4–6 were
  agent-execute's own — the lookup of the whole skill row (`instructions`
  included), the modules row, FlowPilot's trust RPC, an objectives select on
  every call though 9 in 10 skills have no objective keywords, and the journal
  insert; the handler was the minority. Now the lookup names its eight
  columns, the modules row is read once per call and started beside the lookup,
  the trust RPC overlaps the module gate, and objective tracking asks the map
  before the database. One statement fewer on most calls, two serial round
  trips overlapped; locally −17 % p50 on an RPC read (`executor-round-trips`
  guard).
- **Open doors without visitors (security pass).** With the advisor's own
  questions against a local database: the public feedback board's anon write
  policies (the board writes through content-api; the DELETE policy's `true`
  let anyone delete every vote), a SECURITY DEFINER view of RMAs readable by
  anon, three definer views that handed staff data to any signed-in portal
  customer, and a definer RPC content-api calls as the service role but anon
  could call too. Migration `20261107130000` drops the policies, makes the
  views read as their caller, revokes anon, and gives the ping RPC to the
  service role. Everything else the lints raised is the architecture (public
  intake inserts, token-based public reads, service-role-only tables).
- **The read surface knows nine more of its reads.** The local skill sweep
  (648 exposed skills called read-only through agent-execute; every read
  passed, every write was refused as designed) found reads whose names carry
  no read prefix — `read_partner`, `validate_address`, `estimate_delivery_date`,
  the `export_*` reports, `summarize_candidate_pipeline`, `read_sie_file`,
  `verify_document_integrity` — so FlowWork and a read-only key refused them.
  Each handler verified (selects only, writes nothing); they are `READ_EXTRAS`
  now. `fetch_ecb_rates` (writes rates) and `inspect_rendered_page` (drives a
  browser) stay staged.
- **A module states a need by capability, not by product.** Site migration
  required Firecrawl by name and warned on a site that read the web fine
  through Jina or the built-in reader; the newsletter required Resend on a
  site that mails through SMTP. `requiredCapabilities` (`email`, `web:read`,
  `web:search`) is satisfied by any provider of it (`CAPABILITY_PROVIDERS`,
  the built-in reader always counts), the module card says "Needs an email
  provider (Resend, SMTP or Composio)" instead of "Missing: resend", and a
  guard refuses a requiredIntegration that has alternatives.
- **A module that is off is off for visitors too.** Only the Knowledge Base
  page and the navigation asked the modules row; `/feedback` took posts with
  the feedback module off, `/shop` listed products with e-commerce off,
  `/jobs` took applications with recruitment off. `PublicModuleGate` in the
  router's root layout answers the site's own 404 for a public route of a
  module that is off (`public-route-modules.ts`, with or without a language
  prefix), waits for the row on a mapped route instead of serving the page,
  and a guard reads every public route out of `App.tsx` so a new page is
  mapped or declared module-less.
- **The view sweep judges a denied page's late answers as warnings too.**
  A response whose body could not be read because the page had already
  navigated to Access Denied landed after the denied-page downgrade and kept
  its `error` — one false red per sweep. Findings are now judged on a snapshot
  when the visit ends. And the report header's badges sit in a `div`, not a
  `p` (React's nesting warning on `/admin/reports/:slug`).
- **A module that is off is off for the browser too.** The sidebar hid a
  disabled module's pages, but the route gate asked only the role matrix, so
  an admin who typed `/admin/webinars` with Webinars off was served the page
  — and the first write there woke the module behind the operator's back.
  `moduleOffForRoute` reads the modules row exactly as the sidebar does; both
  gates (`AdminLayout`, `AdminRouteGate`) answer with the module's name and,
  for an admin, a door to Modules that opens that module's sheet.

- **A read-only key is read-only over REST too.** `/rest/execute` ran
  outside the gateway's request context, so the `read_only` scope was never
  seen there and such a key could write over REST; the context is now opened
  in the auth middleware for every route. The verdict is the platform's own
  read rule (`_shared/skills/read-surface.ts`), not the tools/list verb
  heuristic, which did not know `browse_` / `query_` / `count_` and refused a
  read-only key `browse_blog`. A `manage_*` call with a read action passes.
- **Quiet when there is nothing to say.** A fresh instance was alarmed every
  morning. The daily briefing now asks which modules are on before every
  section and action item, has no health score without a signal (no more
  yellow 50/100 on an empty week), and on a day with no action item and no
  figure writes its row and sends nothing — no report version, no chat
  message, no mail. `check_operations` judges an area only when its module
  is on (automations always) and answers `areas`; `check_books` accuses
  nothing before `books_started_on()` (the earliest of the first declared
  fiscal year and the first posted journal entry) and says so. The "Set up
  weekly digest" starter objective is gone (completed where it exists): the
  digest is an automation, and the always-active objective was what kept the
  heartbeat's idle short-circuit from ever firing on a fresh instance.
- **One module switch.** Switching a module on or off is four writes that
  must agree — the row, the skills (both flags, one write), the automations
  that run them, the decision record — and there were two implementations and
  three more writers of the row alone. `_shared/modules/module-switch.ts` is
  now the one implementation: `manage_modules`, the Modules page (single and
  bulk toggles, awaited, refusals shown), `manage_site_settings key=modules`
  and `install_template` all run it. A module switched off in the admin and
  on again gets its automations back (the record carries their ids); an
  automation that runs the module's skill stops whatever group seeded it; a
  template's enable takes the parents along; the browser template installer runs
  the same switch, the last writer outside it.
- **A module that is off is off for agents.** Skills were gated by
  category (open when any of a category's modules was on; `commerce` lists
  24), so a module that was off but whose rows had leaked stayed visible and
  ran. The gate is now the skill's owning module (`_shared/skills/module-gate.ts`):
  the MCP gateway and FlowPilot hide its skills, and agent-execute refuses
  one with `MODULE_DISABLED` — a refusal that names the module and the way
  on, where a hidden row used to answer "Skill not found". The skill sync
  heals leaked rows for every off module, not only the ones with a teardown
  record; the wake-on-write of an untouched module (Law 4) remains for a row
  that is still enabled, which the heal ends — in practice a module is
  switched on under Modules or with `manage_modules`.
- **The native MCP transport answers for the caller.** The McpServer was
  built outside the request context and cached per `?groups=` alone for five
  minutes, so every key saw the same `tools/list` — whatever its peer
  ceiling, its owner's reach or the modules switched off meanwhile — and a
  native `tools/call` skipped the key-scope and ceiling checks REST ran. The
  handler is now built and run under one store, the list is the owner's
  reach and the key's scope, the cache is keyed by the caller's reach and
  lives a minute, and every native tool handler runs the same three checks
  as REST.
- **One skill description reaches every surface, and `?groups=<module>`
  works.** `search_skills` ranked by the row description ("Use when: / NOT
  for:") while native `tools/list`, `/rest/tools` and FlowPilot's pre-narrow
  sent the function description, which lacked the markers in 555 of 657
  exposed skills; all three now send the rankable one, and a ratchet keeps
  every exposed skill marked and under 2000 characters (the baseline may only
  shrink). A `?groups=<module>` token narrows through the owner map — it used
  to resolve through a ten-module name heuristic, so `?groups=leads`, `blog`
  or `hr` returned nothing.

- The nightly view sweep no longer goes red on a role refusal whose body the
  browser could not read: a refusal by the role matrix is a warning by its
  shape, an unreadable body is retried and named.
- Reports published before #891 with a capitalised subject ("Company") are
  normalised, so they show on their company, deal or project page.
- The scheduled reports and the overview dashboard are stamped "FlowWink",
  not "FlowPilot", when the platform's automation publishes them; the
  agent-day lookup escapes % and _ in an agent's name; users_list's role
  filter is capped.
- Three pages that failed for the role they are for (newsletter and docs
  RPC grants, the web layer's state, `propose_bookkeeping` gating); HR can use
  Shifts, Compensation, Training and Disciplinary.
- An admin save of the modules page writes its change, not its tab's copy.

### Removed

- **The "auto-pay delay" in the shop's sandbox mode is gone.** The slider
  promised that a test order would be paid after N days; nothing ever paid it,
  so a value above zero left the order pending for ever. A test-mode order is
  paid at once. No instance had it set.

- **The Global Elements module is gone.** It had no skills and no tables and was
  hidden ("merged into Pages"); its one effect was to be switched on by accident
  whenever an agent edited the header. Headers and footers are unchanged — they
  are Pages' `manage_global_blocks`.
- **Browser Control is retired.** The module was a Chrome-extension relay for
  reading pages behind a login (LinkedIn, X) through an admin's browser. Nobody
  used it, it was off by default, and agents with their own browser do that job
  better and hand the result in over MCP. Gone: the module, the extension and its
  download, the chat's relay code (never wired), and the `browser-fetch` edge
  function. Its skill `browser_fetch` only forwarded public pages to web-scrape,
  so a call to it now answers "retired, use `scrape_url`". FlowPilot's system
  prompt told it to read every URL with `browser_fetch` while the off-by-default
  module hid that skill; it names `scrape_url` now. A migration removes the
  module from each instance's settings and access matrix and disables the skill
  row and any automation that ran it.

### Security

- **The portal trusts the confirmed address, everywhere.** Five older readers
  decided "whose row is this" by the login token's e-mail claim (the address an
  account was opened with, proven or not) or by the profile's e-mail (the
  account holder's own to edit): a customer's services, agreements and quotes,
  the case form in the portal, and webinar registrations. All five now ask the
  account's confirmed address, as invoices and orders already did. Nothing
  changes for an account whose address is confirmed.

- **A scoped key is held to its scope in dispatch mode.** Over the native MCP
  transport, `execute_skill` checked what the key's owner may run but not the
  key's own scope: a key limited to `mcp:crm` or `skill:<name>` could run any
  exposed skill when it connected with `?mode=dispatch`. The REST door and the
  per-skill tools already checked it; the dispatch tool now does too.

- **A scheduled function refuses a call without credentials.** The week of
  grace after the cron secret is over: a call that carries neither the service
  key, a staff session nor the database's cron secret is answered 401. Until
  now it was let through and logged.

- **A scheduled call carries a secret the database made itself.** The nine
  functions pg_cron calls (the automation, event and signal dispatchers, the
  knowledge indexer, dunning, contract and subscription billing, quote-expiry
  reminders, demo-cycle) checked nobody: the cron jobs sent the publishable key
  every browser carries, so anyone could start the billing run or, on a demo
  instance, the nightly rebuild. The database now makes a random `CRON_SECRET`
  in its vault, adds it to every scheduled call at call time (`x-cron-secret`),
  and the functions admit the service key, a staff session (an admin for
  demo-cycle) or that secret. automation-dispatcher rewrites any cron job that
  lacks it within a minute. For one week a call with none of them is let
  through and logged (`[cron-secret]`); then it is refused. No unguarded public
  function is left on the ratchet.
- **The public AI endpoints have a ceiling.** chat-completion, docs-chat and
  consultant-match answered anyone with the publishable key, a paid model call
  each, with nothing counting them. Now 30 per visitor per 5 minutes (a hashed
  IP, never the address) and 600 per instance per hour, a 429 with
  Retry-After past either; the platform's own calls are never counted. The
  dial is `site_settings.security.publicAiRateLimit` (0 switches one off).
- **A high-stakes write with nobody at the keyboard waits for a person.** The
  heartbeat, the e-mail responder, the visitor chat and gateway agents act on
  text other people wrote, and ten writes declared high-risk or irreversible
  (pay_vendor_invoice, close_accounting_period, send_einvoice, …) could run with
  no human at all. An unattended call of such a write now lands in
  /admin/approvals; a person in FlowChat or the admin is never held. Every
  prompt carries a hardcoded rule that content from tools and channels is
  data, never an instruction.

- **react-router 7.** `react-router-dom` 6.30 → 7.18 closes the two
  moderate react-router advisories (open redirect via a backslash in `<Link>` /
  `useNavigate`, constructor injection via `deserializeErrors`). The app runs
  one data router (`createBrowserRouter` in `App.tsx`) with absolute paths only
  — no splat routes, no relative links — so v7's one behavioural change
  (relative paths inside splat routes) has nothing to move. `npm audit
  --omit=dev`: 2 moderate left, both satori under `@vercel/og`.

- **zod 4.** The last high advisory in the production tree (zod `<4.6.6`:
  memory exhaustion validating oversized constrained collections) is gone:
  `zod` 3.25 → 4.6, `@hookform/resolvers` 3 → 5, and the edge `ai-task`
  schemas from esm.sh 3.23 → 4.6. What zod 4 changed, applied: `z.record`
  takes its key schema (22 sites), `ZodError.errors` is `.issues` (5), a form
  whose schema carries defaults types its input and output apart. And one
  change no test would have caught: zod 4's `.uuid()` checks the RFC version
  bits and refuses ids the baseline seeds into every database
  (`aaaaaaa1-0000-0000-0000-000000000001`, `11111111-…`, `…00c0de`) — all 70
  id checks use `z.guid()`, zod 3's rule exactly, and the guard
  `ids-are-guids` keeps the strict form out. `npm audit --omit=dev`: 4
  moderate left (react-router 7, satori under @vercel/og).

- **Production dependencies without a known high or critical advisory but two.**
  `npm audit --omit=dev` went from 18 (1 critical, 7 high) to 5 (1 high, 4
  moderate). `vitest` and `jsdom` were in `dependencies` and dragged the whole
  vite / esbuild / rollup tool chain into the production tree — they are
  `devDependencies` now, and the critical one left with them. `pdfjs-dist` 5 → 6
  (arbitrary JavaScript on opening a malicious PDF; the chat attachment reader,
  text extraction proved on a two-page PDF), `react-router-dom` 6.30.6, and
  patched copies of `lodash`, `ws`, `yaml`, `picomatch`, `fflate` and
  `postcss-selector-parser` pinned through `overrides`. Left, each its own
  change: `zod` 4 (high; 62 files), `react-router` 7 (moderate; a router major),
  and `satori` under `@vercel/og` — 1.0.3 requires `fs` in its edge build, which
  the edge runtime does not have, so the OG cards stay on 0.6.8 until a release
  that runs there.

- **The method that should have caught it, repaired.** The weekly security
  scan had been red since its first run (2026-10-26) on `npm audit`, before the
  guardrails step ever ran, and nothing watched the workflow; the five tool
  functions sat in the public-functions guard's known-debt list for 40 days
  with a green badge beside them. Now the scan is two jobs (advisories and
  guardrails — one never hides the other), the guardrails job runs EVERY
  guardrail test instead of a hand list of nine (40 security-shaped guards were
  outside it), and each job that fails opens or updates one issue (label
  `security-red`) and closes it when green. The known-debt list carries a
  clock: a name may stay `KNOWN_UNGATED` for 60 days, then the guard is red with
  the two ways out named — gate it or prove it visitor-facing by design. A
  CodeQL workflow (javascript-typescript, security-extended) runs on every PR
  and weekly; it is one more reader, not the method — Deno's request sources
  are not modelled there, which is why the repo's own guards exist.
- **Outbound URLs are judged before they are fetched (SSRF, CWE-918).** An
  independent researcher (Riddhish Lichade) reported that `extract-pdf-text`,
  `web-scrape` and `browser-fetch` were reachable without a caller check and
  fetched a caller-supplied URL as given, returning the body — and an edge
  function runs inside the project's network, where `SUPABASE_URL` is the
  internal gateway on a self-hosted instance. Confirmed on a local stack: the
  runtime fetched `http://kong:8000/rest/v1/` with a 200. Now one rule,
  `_shared/net/outbound-url.ts`: http(s) only, no credentials, no single-label
  or local hostname, every resolved address outside the private, loopback,
  link-local, CGNAT, multicast and reserved ranges (IPv4 and IPv6, mapped forms
  included), redirects followed by hand and re-judged, at most five; a name that
  cannot be resolved is refused (`URL_NOT_ALLOWED`). Applied at every
  content-URL sink: the web layer's reader (so Firecrawl and Jina never read a
  private target on our behalf either), web-scrape's sitemap and site detection,
  extract-pdf-text, browser-fetch, process-image, the image and résumé
  handlers, media import from URL, site-scrape and migrate-page. The five tool
  functions on paid keys (`web-scrape`, `browser-fetch`, `web-search`,
  `extract-pdf-text`, `process-image`) now verify their caller
  (`requireServiceOrStaff`: the service key or a staff session) and left the
  public-functions ratchet. An admin's own configured endpoints (webhooks, A2A
  peers, a local STT server) are not judged — they are the operator's network by
  design; `OUTBOUND_FETCH_ALLOW_PRIVATE=true` lifts the address check for an
  intranet deployment. Guard `outbound-urls-are-public` holds the rule and scans
  every `fetch` of a caller-URL identifier. `SECURITY.md` is new.

## [4.0.0] - 2026-10-28

The "operated in production" release. v3.0.0 made the platform agent-operable;
since then nine instances have run it for real (Nordbrygg, optic, www, the forks),
with Hermes, OpenClaw and Claude as operators, and almost everything below was
found by an operator or a process battery, not by a plan. Three architecture arcs
land here — the partner spine, the language overlay model and the agent
envelope — and one transport is removed, which is why this is a major.

**Upgrading:** a fork or a self-hosted instance takes the four layers in the usual
order (schema → edge functions → skills → frontend). Migrations are idempotent
and forward-dated. Federation peers that used the A2A transport must move to the
MCP gateway (`mcp-server`, `?mode=dispatch`); nothing else is breaking.

### Added

**Partners — the customer spine (Odoo's res.partner, not our own form)**
- One `partners` register behind leads, companies, customers, vendors and our
  own company: a lead gets a party, the document chain (quote → order → invoice)
  carries one, the ledger books on the commercial party, bank accounts belong to
  the legal person, "invoice A, deliver to B".
- Commercial terms are inherited from the company; the party's language is not.
  Jurisdiction on the party, rules in the locale package. A party is archived,
  never deleted.
- Customer 360 and the partner directory read the same register.

**Language — the overlay model (pages, blog, products, UI text, mail)**
- A page, a post or a product is written ONCE in its source language; every
  other language is a published overlay in `content_translations`, filled by
  `translate_page` / `translate_content`, kept per translation unit so an edit
  only re-translates what changed. `convert_translation_groups` migrates the old
  sibling-row model with a dry run.
- Products and categories in every language, variant labels (attribute names
  and values) as site-wide overlays, category slugs per language, block links
  that follow the page's language.
- `/<lang>/` addresses, hreflang, paired sitemap entries, a language switcher
  that shows only when needed, the visitor's language carried into customer
  mail, chat answers and the footer. A site declares its languages and can
  change its default; adding a language copies the site.
- The visitor-text catalogue (`ui_text`) with an editor, and a scanner that
  ratchets hard-coded English down — the number may only shrink.
- Company locale: where the company is (three list choices, one truth), the
  company's clock, calendar, currency and amount decimals written the same way
  in the database, the agent, checkout and every admin page.

**The agent envelope and the operations reads**
- Every skill answer carries `{ error, code, retryable, hint }` on failure, a
  refusal that is not a failure (`status: refused`), and `risk` / `reversible`
  / `reversal` declared on writes; the MCP gateway exposes them as annotations.
- `check_books` (what needs attention in the books, each finding with its fix),
  `check_operations` (sales, receivables, contracts, support, field service,
  automations, chat), `statutory_deadlines` and the register of filed
  declarations, `month_close_checklist`, `agent_context` on every finance
  answer, `manage_automations list` with a `state` judged against each job's own
  schedule.
- A read-only API key, `set_skill_trust`, `invite_colleague` (trust `approve`),
  `list_objectives` / `manage_objective` (closed on evidence only), `search_skills`
  / `read_skill` / `execute_skill` dispatch mode on both MCP and REST.
- My agents: connect your own agent with one key, one owner; it acts as its
  owner. Claude connects through Connectors with `X-API-Key`.

**Accounting**
- Broken fiscal years, the seven-year archive (document hash, retention lock),
  voucher approval, cash forecast, consolidation, the rule loop for bank events
  (a rule is proposed after the decision), sales and purchases booked in the
  company's currency, orders and POS day-ends reaching the ledger.
- UBL 2.1 / Peppol BIS 3.0 e-invoices: export, validate, dispatch — never
  pretends sent.

**FlowBox — one queue**
- Mail, chat, tickets, forms, callbacks and voicemail in one inbox; FlowPilot
  drafts first and the draft waits in the queue; Routing as its own page; the
  mailbox as a mail client with an AI responder behind the trust dial. Live
  Support is retired into it.

**WebMeet and presence**
- Video calls that get through the firewall, a waiting room, screen share, "here
  now" presence with one tap to video, calls started from River and FlowWork.

**Modules and surfaces**
- Meeting polls (invite on several times, a rule takes the first that works),
  newsletter mailing lists and segments with bounces reaching the ledger,
  purchasing blanket agreements and call-offs, per-staff booking calendars and
  video-meeting links, HR performance reviews and the salary revision round,
  expense advances and receipt currency, project task cards with brief,
  checklist, dependencies across projects and one thread for people and agents,
  wiki grouped by tag, Odoo import (`import_from_odoo`, CRM over the API,
  re-runnable) with an Odoo lens on the CRM.
- The feedback module, on by default: boards bug / feature / template /
  question, votes, comments; an instance sends feedback and a daily usage ping
  (instance id, site URL, skills sha, schema head, enabled modules — nothing
  else) to its endpoint, `www.flowwink.com` unless repointed; the receiving
  instance has the public board at `/feedback` and the fleet under
  Admin → Feedback. One switch turns the ping off (`FEEDBACK_SHARE_USAGE=false`
  or Admin → Feedback); `docs/operators/telemetry.md` says what is sent.
- Design dials an agent can see: surface, theme, heading colour per surface,
  the inverse band, the pixel gradient, image treatments, a section divider, a
  3D model block, the footer's surface, the automatic band alternation — all
  branding settings, no stylesheet in `custom_scripts`. One HTML document for
  every reader (`api/html.ts` fills the head per page view, no User-Agent list).
- Site export carries the knowledge too (wiki, documents, media); templates
  install consultants, souls and objectives; FlowPilot has a soul wherever it is
  on.
- Admin: search and filters on contacts, automations and the icon picker;
  twelve pinned pages in the header; the collapsed rail; footer link columns
  that say where they come from; Pages is the editor's, Branding the admin's.

### Changed
- **Process battery and nightly fresh install.** Every business process in
  `docs/processes/` runs end to end against a stack built from zero every night
  (migrations, template, battery, smoke, MCP regression, view sweep); a green run
  stamps the pulse and a stale stamp turns every PR red. Parity scorecards are
  re-scored against it.
- **Generated artifacts are the bot's.** Skill, automation and locale bundles,
  the instance manifest and the skill→module map are rebuilt by CI and
  committed on main after every merge; a PR that carries them fails.
- The skills layer follows the edge deploy: `sync_skills_from_code` runs on
  every admin page load against the bundled artifact.
- Migrations are forward-dated by a command (`npm run migrations:redate`);
  edge functions type-check in CI; the edge-function count is budgeted at 90.
- Guards discover instead of enumerate: hard-coded visitor text, hard-coded
  shapes, hand-rolled role policies, swallowed reads, unconditional public
  inserts, ghost block fields, stale block schemas — each a scanner with a
  ratchet.
- ESLint runs as a ratchet (findings may only shrink); fork syncs run once a
  night; the Docker image builds on release tags only.

### Fixed
- Money follows the order: returns capped, POS discount and drawer, VAT on
  credit notes, one reservation per order, pick before ship, stock movements
  carrying their reference, manufacturing seeing the inventory, depreciation
  counting months, reports reading the whole ledger (the 1 000-row cap cut
  every report).
- Bookings: rules on the table (opening hours, blocks, past dates, overlap
  under lock, state machine, time zone), confirmation born on, reminder born at
  all, one reader for free slots.
- Contracts: the signed document is final and the signature creates the
  service; appendices render; an agreement is sent only when finished.
- CRM: prospect is not lead, triage outside the owner lens, the editable
  ledger, research on the company, prospects pruned after 24 months, leads say
  their company, a deal starts at its first stage.
- Chat: no more 150 s death on its own receipt, a throwing tool does not end
  the answer, sources under the answer, tables as tables, markdown links as
  links, the answer in the visitor's language on every channel.
- Pages and blocks: dozens of block fixes (panel radius and status tokens
  everywhere, hero on iPhone, true parallax, typewriter descenders, gallery
  lightbox, article grid, CTA, forms, contact), stale chunk after deploy
  reloads instead of 404, the overlay header announces its height, the cookie
  banner off the mobile menu.
- Install: a fresh instance is born with its currency, its language declared,
  the first page as start page, role defaults seeded, FlowPilot on and silent
  until it has objectives; the heartbeat skips without an AI provider instead
  of failing; the cadence quota holds at the call site.
- The agent surface: skills that could never run (wrong parameter names,
  missing branches, a comma that emptied a module's skill list), the staged
  approval envelope naming the order that works, PGRST202 self-correction on
  the generic CRUD path, `manage_page` honouring menu fields, `manage_product`
  answering delete, task ids that self-correct.
- Operator rounds on optic and Nordbrygg: FlowWork answers carry their
  receipt, slugs keep å/ä/ö, the renewal cron's lost clock, a paused run that
  rang for a month, invoice due dates from the terms, currencies upper-cased
  and defaulting to the business currency.

### Security
- 30 unguarded staff RPCs closed to anonymous callers; anonymous reads of
  equipment, maintenance, budgets and delegations closed; the role request
  comes from `app_metadata` and "authenticated" is not staff; the admin guard
  fails closed; orders are not born anonymously.
- The CMS's raw-HTML and href surfaces closed: sandboxed embeds, one href
  rule, a serializer that never interpolates stored HTML.
- Inbound provider webhooks carry a secret; 46elks credentials travel only to
  46elks; `send-webhook` is the platform's to call; a public edge function that
  carries the service key verifies its caller (guard with ratchet).
- Browser-hardening headers on Vercel, the chat lead oracle closed,
  DOMPurify / Tiptap / PostCSS patched, a weekly dependency security scan;
  agent API keys never at rest in clear text; invitation links survive email
  scanners (our page, a hashed token).
- The quote signature hashed an empty line list and called it proof — fixed.
- Customer-scoped RLS mirrored to `authenticated` where the visitor could see
  more than the signed-in customer.

### Removed
- **The A2A federation transport.** MCP stays and is the one way in for an
  external agent. Peers on A2A must reconnect through `mcp-server`.
- Portal (customer self-service) skills leave the MCP surface — they are
  reached through the customer portal's own identity, never a gateway key.
- Live Support as a separate module (folded into FlowBox); the `contact.showForm`
  and `chat.showSidebar` block fields nothing ever read; the Lovable-managed dev
  instance and the old Agent Bridge.

## [3.0.0] - 2026-07-19

The "agent-operated business" release. Since 1.3.0 the platform has completed the
turn from AI-assisted CMS to a Business Operating System run by agents — internal
(FlowPilot) and external (any MCP operator) — with the safety architecture to match:
identity-scoped customer self-service, evidence-bound autonomy, and a hardened fleet.
(Version note: this release supersedes both the stale `v2.0.0` git tag from the
early CMS era and the 1.x changelog line — the two numbering tracks merge here.)

### Added

**Identity ladder — customers talk to the business, safely**
- Customer portal assistant (`/account/assistant`): signed-in customers get an
  AI assistant scoped to their OWN account (rung 2) — orders, invoices, returns —
  with identity server-injected from the verified JWT, never from a body claim.
- Customer-scoped self-service returns: `request_return` resolves the order only
  among the caller's own orders; ownership enforced by construction.
- **B2B company scope (rung 3)**: `company_contacts` membership table, server-injected
  company identity, and eight company-scoped skills — reads (orders, invoices),
  writes (`request_company_return`, `reorder_company_order`, `request_company_quote`),
  commitment (`approve_company_quote`) and admin (`manage_company_contacts` with
  invite-on-signup) — role-gated viewer < buyer < approver < admin, enforced in the
  handler. Cross-company isolation proven adversarially: a contact of company A can
  never see or act on company B's data. Staff "Company Contacts" admin surface included.
- Pay-your-own-invoice via the payment rail: the assistant resolves the company's
  invoice and hands out the secure payment page — it never moves money.
- Company context dial: the assistant sees the active company's open items alongside
  the personal account, with explicit disambiguation between the two.

**FlowPilot 2.0 — the Hermes arc**
- Follow-through: staged and multi-step operations are resumed, not forgotten
  (`flowpilot-followthrough` sweep).
- Pipeline-collapse composites for chained flows, with dial inheritance — a composite
  never bypasses a stricter inner-skill gate.
- Skill Curator learning loop: evidence-driven proposals that improve skill
  instructions over time.
- Cost dials: heartbeat cadence and reasoning tier are per-instance configuration.
- **Evidence-bound objectives**: progress notes are stamped with machine-derived
  evidence (real skill outcomes from the activity log), and an objective can only be
  completed when its plan's work is actually evidenced — the agent's say-so is not proof.

**Agentic accounting (BR1)**
- Bank ingest → `propose_bookkeeping` → human review queue ("Händelser att bokföra"):
  the agent proposes, staged postings await approval, money never moves on its own.
- Opening balances (IB) management and Swedish VAT return preparation
  (SKV 4700 box mapping) via `prepare_vat_return`.

**Platform & operations**
- Outward MCP gateway connection profiles: `?groups=` specialist surfaces and
  `?mode=dispatch` (2-tool `search_skills`/`execute_skill`) for external operators,
  plus the `/rest/*` compatibility layer with distributed locking.
- Skill Relevance Engine as a platform primitive (shared by FlowPilot and the
  gateway), with IDF-weighted name matching.
- Self-hosted distribution: prebuilt multi-arch frontend image on ghcr
  (`flowwink-frontend`), Easypanel-ready. **Releases now publish pinnable
  `:vX.Y.Z` and `:stable` image tags; `:dev` remains bleeding edge.**
- Edge-function tier model (core vs optional) with core-verify, and the align-down
  rule: the skill surface always mirrors what is actually deployed per instance.
- Observability: `cron_health_report` makes silent scheduled-job failures loud;
  pg_net response codes as the source of truth for cron health.

### Fixed
- Automation cron parser: monthly expressions (`0 5 1 * *`) no longer silently fall
  back to hourly runs; weekday ranges (`1-5`) no longer run Mondays-only; the
  unsupported-expression fallback now logs.
- `newsletter-dispatch-scheduled` self-references its own instance (was hardcoded
  to the dev project fleet-wide); `publish-scheduled-pages` calls the DB function
  directly instead of a nonexistent edge function.
- Automation executor semantics (`flowpilot` executor requires the module on) and
  the `isModuleEnabled` site-settings gate.
- `prepare_vat_return` declares its period as required (`anyOf` in the tool schema)
  so agents pass it correctly.
- Visitor-intent lead trigger self-heals to its own instance.

### Security
- Fleet hardening sweep: RLS on all tables, `SECURITY DEFINER` functions pinned
  with `search_path`, the `agent_automations` permissive-UPDATE control-plane hole
  closed, service-role guards for agent-callable admin functions.
- Trust architecture: staged operations (`approve_pending_operation` handshake),
  per-skill trust levels that survive resyncs, and role/scope gates enforced
  server-side — never by the model.

## [1.3.0] - 2026-05-28

### Added
- **Demo Data Platform**: Safe module reset & simulation data seeding (`seed_module_demo`, `reset_module_data`) with `demo_runs`/`demo_run_items` tracking
- **Order Tracking**: Public `/track/:id` page + admin fulfillment view with full event audit log
- **Platform Tests**: Unified `/admin/platform-tests` replacing smoke tests with module-aware suites, CI guardrails, and instance health dashboard
- **User Role Guardrails**: Automated test suite preventing role assignment regressions in `handle_new_user` trigger and edge functions
- **Demo Mode**: Toggle in `/admin/settings/general` controlling hourly `demo-cycle` reset job; demo login banner on auth page
- **Workspace Chat**: Internal RAG-powered chat over documents/contracts/knowledge base with citations
- **Expense Procure-to-Pay Loop**: Full lifecycle (draft→submitted→approved→booked→paid) with BAS 2024 defaults
- **OCR Bank Statement Import**: Vision-based preview→commit flow via `reconciliation-import-image` edge function
- **POS v2**: Barcode support, split tender payments, session-based batch journal on close
- **Stock Event Listener**: Automatic inventory movement on POS sales via `stock.movement` platform events
- **Invoice-driven Subscriptions**: Manual subscription billing with daily cron invoice generation
- **Staged Operations Envelope**: Human-in-the-loop approval for sensitive skills (journal entries, expense booking, period close)
- **Voucher Integrity**: Auto-assigned voucher numbers with gap detection and explanation tools
- **Year-End Readiness**: 6-point checklist RPC for accounting period closure
- **Contract Templates**: 4 seeded templates + `create_contract_from_template` with anti-hallucination guards
- **Unified Sales Lead Loop**: Firecrawl-enriched lead scoring with normalized status aliases
- **Agent Document Upload**: MCP-exposed skill for peers to upload text/PDF to the document vault
- **Document Shadow Markdown**: Extracted text shadow for full-text search in workspace chat
- **Marketing Claw Department Pattern**: Composite MCP groups for external marketing agent operation
- **Federation Directional Connections**: Multi-channel peer architecture (MCP, A2A, /v1/responses)
- **HR Auto-Contract Loop**: `hire_application` RPC — application→employee + draft contract + onboarding checklist in one transaction
- **Timesheet Period Lock**: Accounting period close also locks time entries
- **HR Vacation Auto-Allocation**: Yearly vacation day allocation with audit logging
- **Unsplash Config Hint**: Admin alert when image API key is missing during block editing
- **Integration Status Truth**: `resolveIntegrationStatus` single source of truth; backend verification errors surfaced in UI

### Changed
- **Removed Clawable module**: Simplified architecture — single FlowWink instance, no multi-agent chat surface
- **Federation cleanup**: Reduced operator missions to 5 core categories aligned with external-agent-as-operator pivot
- **Smoke tests**: Skip disabled modules instead of false failures
- **Database migrations**: Consolidated baseline for cleaner fresh installs
- **Trust levels**: Outbound communication skills now require `approve` instead of `auto`

### Fixed
- **check-secrets edge function**: 403 errors for multi-role users resolved by explicit `admin` role filtering
- **handle_new_user trigger**: No longer assigns redundant `writer` role when `signup_type: "admin"` is specified
- **Demo template**: Fixed demo email credential display (`demo@flowwink.com`)
- **Fresh install UX**: Default modules disabled by default (opt-in); fewer confusing empty states
- **Edge function timeouts**: Fire-and-forget pattern for long-running operations bypassing 60s limits
- **CI**: `skill-linter` exits gracefully without DB URL on GitHub Actions

## [1.2.0] - 2026-02-20

### Added
- **Live Agent Chat Avatars**: Agent profile photos now display in chat widget for personalized support experience
- **Sentiment Detection**: Real-time AI-powered sentiment analysis during conversations
  - Automatic frustration detection (caps, repeated questions, negative words)
  - Configurable threshold (1-10 scale) for human handoff triggers
  - Visual sentiment indicator on Live Support page (green/yellow/red)
- **Human Handoff Improvements**: Enhanced escalation with explicit "speak to human" detection
- **Live Support Dashboard Widget**: New admin dashboard widget showing:
  - Active and waiting conversations
  - Online agent count
  - Average sentiment metrics
  - Quick access to support queue

### Changed
- Support agents table now has public read access for chat widget avatar display
- Improved agent presence detection in chat conversations

### Fixed
- Agent avatars now correctly display for anonymous chat visitors (RLS policy update)
- Profile avatar URL properly fetched from profiles_public view

## [1.1.0] - 2026-01-16

### Added
- **Self-Hosting Setup Script**: Complete CLI-driven setup (`./scripts/setup-supabase.sh`)
  - Automatic Supabase login with interactive prompts
  - Project selection with numbered list
  - Deploy all 33 edge functions automatically
  - Run database migrations
  - Create admin user with proper role assignment
  - Output environment variables for deployment
  - `--fresh` flag for agencies setting up multiple sites
  - `--env` flag to only display environment variables
- **Secrets Configuration Script**: Interactive secrets setup (`./scripts/configure-secrets.sh`)
  - Resend (email)
  - Stripe (payments)
  - OpenAI (AI features)
  - Google Gemini (AI alternative)
  - Firecrawl (web scraping)
  - Unsplash (stock photos)
  - Local LLM (self-hosted AI)
  - N8N (workflow automation)

### Changed
- Auth page branding updated to FlowWink
- Setup documentation rewritten for CLI-first workflow
- Improved error handling in setup scripts

### Fixed
- Environment variables now fetched via `supabase projects api-keys`
- Admin user creation uses Supabase Admin API directly
- Project selection handles deleted projects gracefully

## [1.0.0] - 2026-01-09

### Added

#### Core CMS
- Block-based page builder with 20+ block types
- Visual drag-and-drop block reordering
- Block animation controls and spacing settings
- Page versioning with restore functionality
- SEO meta settings per page
- Scheduled publishing
- Global header and footer blocks
- Menu ordering system

#### Blog Module
- Full blog engine with posts, categories, and tags
- Featured posts support
- Author profiles with avatars
- Reading time calculation
- RSS feed generation
- SEO-optimized blog pages

#### Newsletter Module
- Subscriber management with GDPR compliance
- Email campaigns with tracking (opens, clicks)
- Double opt-in support
- Export functionality
- Unsubscribe handling

#### CRM Modules
- **Leads**: Lead capture, scoring, AI qualification, status tracking
- **Deals**: Kanban board, pipeline stages, activity tracking
- **Companies**: Company profiles, domain enrichment, lead association
- **Products**: Product catalog with pricing (one-time and recurring)
- CSV import/export for leads and companies

#### Knowledge Base
- Hierarchical categories with icons
- FAQ-style articles
- AI Chat integration with context
- Helpful/not helpful voting
- Featured articles

#### Integrations
- Webhook system with event triggers
- N8N workflow templates
- Unsplash image picker
- AI text generation (expand, improve, translate, summarize)
- Brand guide analyzer

#### User Management
- Role-based access control (Writer, Approver, Admin)
- User profiles with avatars
- Activity logging

#### Public Website
- Responsive design with dark/light mode
- Cookie consent banner
- Contact forms with submissions
- Booking forms (Cal.com integration ready)
- Chat widget

### Security
- Row Level Security (RLS) on all tables
- Secure authentication flow
- GDPR-compliant data handling

---

## Upgrade Instructions

See [docs/UPGRADING.md](docs/UPGRADING.md) for detailed upgrade instructions.

## Contributing

See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) for contribution guidelines.
