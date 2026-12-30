---
title: "The configurator: from a business's own documents to configuration"
description: A business that moves onto FlowWink brings its paper: an order form, general terms, a support guide, product sheets. 
category: architecture
---

# The configurator: from a business's own documents to configuration

*2026-12-30. Concept plus the first tool (`get_contract_template_mapping`).*

## The problem

A business that moves onto FlowWink brings its paper: an order form, general
terms, a support guide, product sheets. Each is full of values a person fills
in, such as `[Security contact]`, `[Delivery date]`, `[x.x]` and `[4 hours]`. Turning
that paper into a process that runs by itself means deciding, value by value,
**where the value lives**:

| Home | What it is | Example | Written with |
|---|---|---|---|
| token | the sale or the platform already knows it | the customer's name, the term, a price | the template text: `{{counterparty.name}}` |
| delivery field | differs per delivered service | site, route, delivery date, service level | `manage_product` → `delivery_fields`, then `{{service.<key>}}` |
| customer field | about the customer, the same in every agreement with them | invoice address, technical contact | `site_settings.customer_fields`, then `{{counterparty.<key>}}` |
| template text | the same for every customer | a response time, a version, a notice period | the template, with the value the terms owner gives |
| bracket | decided by the seller per agreement, known nowhere else | a negotiated deviation | stays `[…]`; the send waits for it |

The Optic Tunnels order was mapped this way by hand, in a chat, one bracket at a
time (December 2026). It worked, and it showed that the mapping *is* the
configuration work: once every value has a home, the agreement drafts itself
from the deal, and nobody types the same fact twice.

## How others do it

Every serious platform keeps a structured model behind the document. They differ
in who does the mapping.

- **ServiceNow.** Service Catalog items carry *variables* (and variable sets
  shared across items). Sales and Order Management follows the TM Forum model:
  a *product offering* points at a *product specification* with
  *characteristics*, which decomposes into service and resource
  specifications. Document templates (HR, Contract Management) fill
  `${field}` placeholders from those records. Now Assist generates a catalog
  item's variables from a written description, and extracts contract metadata
  from an uploaded document. An admin still reviews it in Catalog Builder
  before publishing.
- **Salesforce (CPQ / Revenue Cloud, CLM).** Products have *attributes* and
  *configuration rules*. Quote and contract documents are templates with merge
  fields and a clause library, and conditional sections follow the products.
  Einstein extracts terms from legacy contracts into fields.
- **SAP Variant Configuration.** *Characteristics* grouped in *classes*, with
  *dependencies* (rules) between them, form a knowledge base per configurable
  product. It is the most formal model, and the one most often built by
  specialists.
- **Ironclad, DocuSign CLM.** You upload the Word file, tag each blank as a
  property (text, date, a choice) and set conditions on clauses. "Smart import"
  proposes the tags with AI, and a legal ops person approves them.

They share three things:
1. **A typed model behind the paper.** Properties have keys, types and owners,
   such as the product, the customer or the deal.
2. **The template only refers to that model.** It never holds the data.
3. **AI proposes the mapping and a person approves it.** None of them lets the
   model publish configuration alone.

FlowWink already has the first two:
- Delivery fields are TM Forum's product characteristics.
- Customer fields are party characteristics.
- `{{#product}}` sections are conditional clauses.
- Tokens are merge fields.

The third is what this document is about.

## FlowWink's take: a role, not a module

The configurator is **an agent's role**, not a new module and not a new AI
pipeline (Law 3). It is an agent, whether FlowPilot, an external MCP operator or a
person, that has:

1. **Read tools that state the vocabulary and the inventory**, so it never
   guesses what a token, field or product is called.
   - `get_contract_template_mapping` is the first of these. Given a template or
     a document's raw text, it lists every open bracket. For each bracket it
     gives where it stands, whether it sits in a row written once per line, and
     which products' part it is in. It also lists the existing fields its words
     name. It then gives every token, customer field and delivery field, and the
     five homes together with the skill that writes each.
2. **A playbook in the skill's instructions**, which runs:
   1. read;
   2. decide the home of each value;
   3. propose one table;
   4. a person approves;
   5. write the fields first, then the template;
   6. map again until only real brackets are left;
   7. prove it with a test draft that is never sent.
3. **Writes that already exist and are already gated:** `manage_product`
   (delivery fields), `manage_site_settings` (customer fields, whose catalogue
   refuses unknown keys) and `manage_contract_template` (it answers
   `unrendered_tokens` and `unknown_products`).

The judgment stays with the model, because it reads the clause. Two things stay
with the platform: the facts, meaning what exists, and the rules, meaning what
may be sent. A send is refused while a bracket is left, wherever the send comes
from, and the contract editor now shows that list before the button is pressed.

### Why this matters beyond contracts

Product configuration is what lets the rest of the platform run by itself.
- A delivery field marked `known_at: order` is asked for on the deal and printed
  in the agreement.
- A required field holds the service in `provisioning` until it is filled in.
- A customer field is printed in every agreement with that customer.

Each value the configurator gives a home is one less thing a person types,
checks or forgets, through quote, agreement, delivery and invoice.

## Next steps

1. **The specification's version as a token.** A product specification is a
   template linked to its product, and every saved template has a version
   number (`contract_template_versions`). `{{service.specification}}` could
   print "Dedicated Fiber, version 4" and remove `[produkt och version]`.
2. **Mapping a product sheet.** The same inventory over a product's
   specification text would propose its delivery fields (key, label, type,
   `known_at`, required), where today someone reads the sheet and types them.
3. **A proposal a person approves in one place.** Today the agent proposes in a
   chat and writes after a "yes". A staged configuration change, with fields and
   template together and approved under /admin/approvals, would let an
   unattended configurator work too, and would keep the record of who decided
   what.
4. **More surfaces with the same shape:** an inventory, the vocabulary and the
   homes for automations (which event, which skill) and for the mail templates
   (which placeholder).
