import { winAnsi } from '../_shared/invoices/winansi.ts';
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { homeFormat } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { resolveUiText } from '../_shared/locale/ui-text.ts';
import { customerLanguage, loadUiText } from '../_shared/locale/load-ui-text.ts';
import { invoicePdfLabels } from '../_shared/invoices/pdf-labels.ts';
import { pdfPage } from '../_shared/documents/page.ts';
import { requireServiceOrModule, unauthorized } from '../_shared/edge-auth.ts';
import { PDFDocument, StandardFonts, rgb } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Two access paths, mirroring the rest of the invoice surface:
    //  • public_token → the unguessable per-invoice token (invoices.public_token,
    //    same gate as get_invoice_by_token / create-invoice-payment). Anon OK.
    //  • invoice_id   → admin/service only. WITHOUT this gate the function fetched
    //    ANY invoice by id with the service client (RLS off) for any caller with
    //    the publishable key — an open financial-document leak. (2026-07-23 fix.)
    const { invoice_id, public_token } = await req.json();
    if (!invoice_id && !public_token) {
      return new Response(JSON.stringify({ error: "invoice_id or public_token required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = getServiceClient();
    // Helvetica here is WinAnsi, which has no U+202F (French/Swiss grouping) —
    // swap it for the no-break space it does have.
    const homeRow = await loadHome(supabase);
    const ansi = (t: string) => t.replace(/\u202f/g, '\u00a0');
    const NUMERIC_DATE = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;

    // Resolve + authorize the invoice.
    let invoice: any = null;
    let invErr: { message: string } | null = null;
    if (public_token) {
      const { data, error } = await supabase
        .from("invoices")
        .select("*, leads(id, name, email, company_id, companies(name))")
        .eq("public_token", public_token)
        .maybeSingle();
      invoice = data; invErr = error;
    } else {
      // invoice_id path — the service role, or staff who may see invoices
      // (a PDF is a read: a 'view' grant on Invoicing is enough).
      const auth = await requireServiceOrModule(req, supabase, "invoicing", "view");
      if (!auth.authorized) return unauthorized(corsHeaders);
      const { data, error } = await supabase
        .from("invoices")
        .select("*, leads(id, name, email, company_id, companies(name))")
        .eq("id", invoice_id)
        .single();
      invoice = data; invErr = error;
    }

    if (invErr || !invoice) {
      return new Response(
        JSON.stringify({ error: invErr?.message || "Invoice not found" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // The words are the customer's: the visitor texts (invoice.*, the keys the
    // invoice page reads) in the language they ordered in, else their party's,
    // else the site's — the receipt mail's ladder. Amounts and dates are the
    // business's own, written the way that language writes them (sv-SE:
    // 1 234,50 kr), on its clock. A paid invoice is the order's receipt.
    let orderRow: { lang?: string | null; partner_id?: string | null } | null = null;
    if (invoice.order_id) {
      const { data, error: orderErr } = await supabase.from("orders").select("lang, partner_id").eq("id", invoice.order_id).maybeSingle();
      if (orderErr) console.warn("[generate-invoice-pdf] could not read the order's language, using the site's:", orderErr.message);
      orderRow = data;
    }
    const texts = await loadUiText(supabase);
    const lang = (await customerLanguage(supabase, {
      orderLang: orderRow?.lang,
      partnerId: orderRow?.partner_id || invoice.partner_id,
    })) || texts.siteLang;
    const L = invoicePdfLabels(resolveUiText(texts.map, lang, texts.siteLang), String(invoice.status));
    const home = homeFormat(homeRow, lang);

    // Fetch company settings
    const { data: companyNameRow } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "company_name")
      .single();
    const { data: companyProfileRow } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "company_profile")
      .single();
    const { data: brandingRow } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "branding")
      .single();
    // The page every printed document is on (Settings → Documents): paper and margins.
    const { data: pageRow, error: pageErr } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "document_page")
      .maybeSingle();
    // A failed read prints on the default page (A4, 25 mm), never no invoice.
    if (pageErr) console.warn("[generate-invoice-pdf] could not read the page setup:", pageErr.message);
    const sheet = pdfPage(pageRow?.value);

    const settingName =
      typeof companyNameRow?.value === "string"
        ? companyNameRow.value
        : (companyNameRow?.value as any)?.company_name || "";
    const profile = (companyProfileRow?.value as any) || {};
    const branding = (brandingRow?.value as any) || {};
    const primaryColor = hexToRgb(branding.primary_color || "#2563eb");
    // Who is asking and where the money goes: Business Identity and the
    // e-invoice settings, the two rows the Peppol invoice prints from. Until
    // 2026-11-17 the PDF carried neither an organisation or VAT number nor
    // anywhere to pay. A failed read prints the invoice without them.
    const { data: factsRow, error: factsErr } = await supabase.rpc("invoice_seller_facts");
    if (factsErr) console.warn("[generate-invoice-pdf] could not read the seller and payment details:", factsErr.message);
    const facts = (factsRow ?? {}) as { seller?: Record<string, string | undefined>; payment?: Record<string, string | undefined> };
    const seller = facts.seller ?? {};
    const bank = facts.payment ?? {};
    // The name on an invoice is the legal one where the business has stated
    // it, else the name it trades under — never the literal "Company" the PDF
    // printed on every instance without a `company_name` setting.
    const companyName = seller.legal_name || seller.name || settingName || profile.company_name || "";

    // Build PDF
    const pdfDoc = await PDFDocument.create();
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const page = pdfDoc.addPage(sheet.size);
    // Every text on the page goes through the font's own character set: one
    // arrow in a line description used to fail the whole PDF (winansi.ts).
    for (const font of [helvetica, helveticaBold]) {
      const width = font.widthOfTextAtSize.bind(font);
      font.widthOfTextAtSize = (text: string, size: number) => width(winAnsi(text), size);
    }
    const drawRaw = page.drawText.bind(page);
    page.drawText = (text: string, options?: Parameters<typeof drawRaw>[1]) => drawRaw(winAnsi(text), options);
    const { width, height } = page.getSize();
    const margin = sheet.margin;
    let y = height - margin;

    const black = rgb(0, 0, 0);
    const gray = rgb(0.4, 0.4, 0.4);
    const lightGray = rgb(0.85, 0.85, 0.85);
    const primary = rgb(
      primaryColor.r / 255,
      primaryColor.g / 255,
      primaryColor.b / 255
    );

    // --- Header: Company name + INVOICE / RECEIPT label ---
    page.drawText(companyName, {
      x: margin,
      y,
      size: 20,
      font: helveticaBold,
      color: primary,
    });

    page.drawText(L.heading, {
      x: width - margin - helveticaBold.widthOfTextAtSize(L.heading, 28),
      y,
      size: 28,
      font: helveticaBold,
      color: black,
    });

    y -= 16;

    // Company address
    if (profile.address) {
      page.drawText(profile.address, {
        x: margin,
        y,
        size: 9,
        font: helvetica,
        color: gray,
      });
      y -= 12;
    }
    const sellerLines = [
      [seller.postal_code, seller.city].filter(Boolean).join(" "),
      seller.org_number ? `${L.orgNumber} ${seller.org_number}` : "",
      seller.vat_number ? `${L.vatNumber} ${seller.vat_number}` : "",
    ].filter(Boolean);
    for (const line of sellerLines) {
      page.drawText(line, { x: margin, y, size: 9, font: helvetica, color: gray });
      y -= 12;
    }
    if (profile.contact_email) {
      page.drawText(profile.contact_email, {
        x: margin,
        y,
        size: 9,
        font: helvetica,
        color: gray,
      });
      y -= 12;
    }
    if (profile.contact_phone) {
      page.drawText(profile.contact_phone, {
        x: margin,
        y,
        size: 9,
        font: helvetica,
        color: gray,
      });
      y -= 12;
    }

    y -= 20;

    // Divider line
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 1,
      color: lightGray,
    });
    y -= 25;

    // --- Invoice meta ---
    const metaLeft = margin;
    const metaRight = width / 2 + 30;

    // Left: Bill To
    page.drawText(L.billTo, {
      x: metaLeft,
      y,
      size: 8,
      font: helveticaBold,
      color: gray,
    });
    y -= 14;

    const customerName =
      invoice.leads?.name || invoice.customer_name || "—";
    const customerEmail =
      invoice.leads?.email || invoice.customer_email || "";
    const customerCompany = invoice.leads?.companies?.name || "";

    const metaTop = y;
    page.drawText(customerName, {
      x: metaLeft,
      y,
      size: 11,
      font: helveticaBold,
      color: black,
    });
    y -= 14;
    if (customerCompany) {
      page.drawText(customerCompany, {
        x: metaLeft,
        y,
        size: 10,
        font: helvetica,
        color: gray,
      });
      y -= 13;
    }
    if (customerEmail) {
      page.drawText(customerEmail, {
        x: metaLeft,
        y,
        size: 10,
        font: helvetica,
        color: gray,
      });
      y -= 13;
    }

    // Right: Invoice details
    // The details start on the customer's name line and take the room they
    // need: with no e-mail on the invoice the fourth line (the due date) used to
    // be drawn under the table's header.
    let metaY = metaTop;
    const detailLines = [
      [L.number, invoice.invoice_number],
      [L.status, L.statusValue],
      [
        L.date,
        // The invoice date is the date it was issued, where one is stated.
        ansi(invoice.issue_date ? home.date(invoice.issue_date, NUMERIC_DATE) : home.dateTime(invoice.created_at, NUMERIC_DATE)),
      ],
      ...(invoice.due_date && L.showDue
        ? [
            [
              L.due,
              ansi(home.date(invoice.due_date, NUMERIC_DATE)),
            ],
          ]
        : []),
    ];

    for (const [label, value] of detailLines) {
      page.drawText(label, {
        x: metaRight,
        y: metaY,
        size: 9,
        font: helvetica,
        color: gray,
      });
      page.drawText(value, {
        x: metaRight + 80,
        y: metaY,
        size: 10,
        font: helveticaBold,
        color: black,
      });
      metaY -= 16;
    }

    y = Math.min(y, metaY + 3);
    y -= 30;

    // --- Line items table ---
    const colX = {
      desc: margin,
      qty: 340,
      price: 400,
      total: width - margin - 70,
    };

    // Header row
    page.drawRectangle({
      x: margin,
      y: y - 4,
      width: width - margin * 2,
      height: 20,
      color: rgb(
        primaryColor.r / 255,
        primaryColor.g / 255,
        primaryColor.b / 255
      ),
    });

    const headerY = y;
    page.drawText(L.description, {
      x: colX.desc + 8,
      y: headerY,
      size: 9,
      font: helveticaBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(L.qty, {
      x: colX.qty,
      y: headerY,
      size: 9,
      font: helveticaBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(L.unitPrice, {
      x: colX.price,
      y: headerY,
      size: 9,
      font: helveticaBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(L.amount, {
      x: colX.total,
      y: headerY,
      size: 9,
      font: helveticaBold,
      color: rgb(1, 1, 1),
    });

    y -= 22;

    const fmt = (cents: number) => ansi(home.money(cents, invoice.currency));

    const lineItems = (invoice.line_items as any[]) || [];
    for (let i = 0; i < lineItems.length; i++) {
      const item = lineItems[i];
      // A line is written `qty` by the invoice skill and `quantity` by the
      // contract and subscription billing — the page and the mail read both.
      const qty = Number(item.qty ?? item.quantity ?? 1);
      const lineTotal = qty * Number(item.unit_price_cents ?? 0);

      // Alternating row bg
      if (i % 2 === 0) {
        page.drawRectangle({
          x: margin,
          y: y - 4,
          width: width - margin * 2,
          height: 18,
          color: rgb(0.97, 0.97, 0.97),
        });
      }

      page.drawText(item.description || "", {
        x: colX.desc + 8,
        y,
        size: 9,
        font: helvetica,
        color: black,
      });
      page.drawText(String(qty), {
        x: colX.qty,
        y,
        size: 9,
        font: helvetica,
        color: black,
      });
      page.drawText(fmt(item.unit_price_cents), {
        x: colX.price,
        y,
        size: 9,
        font: helvetica,
        color: black,
      });
      page.drawText(fmt(lineTotal), {
        x: colX.total,
        y,
        size: 9,
        font: helvetica,
        color: black,
      });

      y -= 20;
    }

    y -= 10;

    // Divider
    page.drawLine({
      start: { x: colX.price - 10, y },
      end: { x: width - margin, y },
      thickness: 0.5,
      color: lightGray,
    });
    y -= 18;

    // Totals
    const totalsX = colX.price - 10;
    const totalsValX = colX.total;

    page.drawText(L.subtotal, {
      x: totalsX,
      y,
      size: 10,
      font: helvetica,
      color: gray,
    });
    page.drawText(fmt(invoice.subtotal_cents), {
      x: totalsValX,
      y,
      size: 10,
      font: helvetica,
      color: black,
    });
    y -= 16;

    page.drawText(`${L.tax} (${Math.round(invoice.tax_rate * 100)}%)`, {
      x: totalsX,
      y,
      size: 10,
      font: helvetica,
      color: gray,
    });
    page.drawText(fmt(invoice.tax_cents), {
      x: totalsValX,
      y,
      size: 10,
      font: helvetica,
      color: black,
    });
    y -= 18;

    // An invoice in another currency states the VAT in the business's own
    // (Skatteverket: the VAT amount in SEK, at the invoice date's rate) — the
    // rate the ledger booked it at, stamped on the invoice when it was issued.
    const fxRate = Number(invoice.exchange_rate ?? 0);
    const foreign = String(invoice.currency || homeRow.currency).toUpperCase() !== homeRow.currency;
    if (foreign && fxRate > 0 && fxRate !== 1 && Number(invoice.tax_cents) !== 0) {
      page.drawText(L.vatInHome(homeRow.currency, fxRate.toFixed(4)), {
        x: totalsX, y, size: 9, font: helvetica, color: gray,
      });
      page.drawText(ansi(home.money(Math.round(Number(invoice.tax_cents) * fxRate), homeRow.currency)), {
        x: totalsValX, y, size: 9, font: helvetica, color: gray,
      });
      y -= 16;
    }

    // Total line
    page.drawLine({
      start: { x: totalsX, y: y + 4 },
      end: { x: width - margin, y: y + 4 },
      thickness: 1,
      color: primary,
    });

    page.drawText(L.total, {
      x: totalsX,
      y: y - 10,
      size: 12,
      font: helveticaBold,
      color: black,
    });
    page.drawText(fmt(invoice.total_cents), {
      x: totalsValX,
      y: y - 10,
      size: 12,
      font: helveticaBold,
      color: primary,
    });

    y -= 40;

    // How to pay — only on an invoice that is still owed.
    const payLines: Array<[string, string]> = L.showDue && invoice.status !== "cancelled" && (bank.bankgiro || bank.iban)
      ? [
          ...(bank.bankgiro ? [[L.bankgiro, bank.bankgiro] as [string, string]] : []),
          ...(bank.iban ? [[L.iban, bank.iban] as [string, string]] : []),
          ...(bank.iban && bank.bic ? [[L.bic, bank.bic] as [string, string]] : []),
          [L.reference, String(invoice.invoice_number)],
        ]
      : [];
    if (payLines.length > 0) {
      page.drawText(L.howToPay, { x: margin, y, size: 9, font: helveticaBold, color: gray });
      y -= 14;
      for (const [label, value] of payLines) {
        page.drawText(label, { x: margin, y, size: 9, font: helvetica, color: gray });
        page.drawText(value, { x: margin + 90, y, size: 9, font: helveticaBold, color: black });
        y -= 12;
      }
      y -= 12;
    }

    // Notes
    if (invoice.notes) {
      page.drawText(L.notes, {
        x: margin,
        y,
        size: 9,
        font: helveticaBold,
        color: gray,
      });
      y -= 14;
      // Simple text wrapping
      const words = invoice.notes.split(" ");
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (helvetica.widthOfTextAtSize(test, 9) > width - margin * 2) {
          page.drawText(line, {
            x: margin,
            y,
            size: 9,
            font: helvetica,
            color: gray,
          });
          y -= 12;
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        page.drawText(line, {
          x: margin,
          y,
          size: 9,
          font: helvetica,
          color: gray,
        });
      }
    }

    // Footer
    page.drawText(
      `${companyName} — ${L.generated} ${ansi(home.dateTime(new Date(), NUMERIC_DATE))}`,
      {
        x: margin,
        y: 30,
        size: 7,
        font: helvetica,
        color: lightGray,
      }
    );

    const pdfBytes = await pdfDoc.save();

    return new Response(pdfBytes, {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${invoice.invoice_number}.pdf"`,
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.substring(0, 2), 16),
    g: parseInt(h.substring(2, 4), 16),
    b: parseInt(h.substring(4, 6), 16),
  };
}
