/**
 * PromptLens — Structured Task Dataset & Evaluation Definitions
 * -------------------------------------------------------------
 * Contains 5 curated real-world AI evaluation scenarios, rubric criteria,
 * and sample prompts/outputs used by the comparison view, live scorecard,
 * and prompt strength analyzer.
 */

window.PROMPTLENS_TECHNIQUES = {
  role: {
    id: 'role',
    label: 'Role',
    shortLabel: 'Role',
    colorClass: 'tech-role',
    explanation:
      'Assigning a specific persona narrows the model’s reasoning style, vocabulary, and quality bar toward domain-expert conventions rather than generic assistant output.'
  },
  context: {
    id: 'context',
    label: 'Context',
    shortLabel: 'Context',
    colorClass: 'tech-context',
    explanation:
      'Supplying concrete input data, environment constraints, and clear delimiters prevents the model from guessing assumptions or mixing instructions with raw data.'
  },
  constraints: {
    id: 'constraints',
    label: 'Constraints',
    shortLabel: 'Constraints',
    colorClass: 'tech-constraints',
    explanation:
      'Explicit rules and edge-case guardrails curb drift, over-engineering, and invented details by defining what the model must and must not do.'
  },
  format: {
    id: 'format',
    label: 'Output Format',
    shortLabel: 'Output Format',
    colorClass: 'tech-format',
    explanation:
      'Specifying an exact schema, structure, or length makes responses immediately parseable, consistent, and ready for downstream automation or human review.'
  },
  grounding: {
    id: 'grounding',
    label: 'Grounding / Abstention',
    shortLabel: 'Grounding',
    colorClass: 'tech-grounding',
    explanation:
      'Instructing the model to rely strictly on provided facts—and explicitly abstain when evidence is missing—dramatically reduces confident hallucinations.'
  }
};

window.PROMPTLENS_TASKS = [
  {
    id: 'debug-python',
    title: 'Debug Python Code',
    shortTitle: 'Debug Python',
    category: 'Code Reliability',
    focusTag: 'Mutable Default + NoneType',
    description:
      'Diagnose and fix two classic production bugs in Python: shared mutable default list state across calls and an unguarded chained dictionary lookup raising AttributeError.',
    sourceLabel: 'Input Python Snippet',
    sourceLanguage: 'python',
    sourceCode: `def add_user_tags(user, new_tags, tags=[]):
    email = user.get("profile").get("email").lower()
    for tag in new_tags:
        if tag not in tags:
            tags.append(tag)
    return {"email": email, "tags": tags}`,
    basic: {
      prompt: `Fix this Python function it has some bugs.`,
      outputLanguage: 'python',
      output: `def add_user_tags(user, new_tags, tags=[]):
    try:
        email = user.get("profile").get("email").lower()
    except:
        email = "unknown@example.com"
    tags.extend(new_tags)
    return {"email": email, "tags": list(set(tags))}`,
      score: 36,
      issues: [
        {
          label: 'Silent Bug Missed',
          severity: 'high',
          detail: 'Keeps the mutable default tags=[] argument, so tags still leak between separate user calls.'
        },
        {
          label: 'Bare Except & Fabricated Data',
          severity: 'high',
          detail: 'Swallows all exceptions silently and invents a fake "unknown@example.com" value instead of returning None.'
        },
        {
          label: 'Order Destroyed',
          severity: 'medium',
          detail: 'Converting through set() scrambles original tag ordering and drops the deduplication guarantee on input order.'
        }
      ]
    },
    engineered: {
      prompt: `Role: You are a senior Python backend engineer performing a focused code review.

Context: The function below is called across requests in a FastAPI service to normalize user tags. Sometimes "profile" or "email" is missing or None.
\`\`\`python
def add_user_tags(user, new_tags, tags=[]):
    email = user.get("profile").get("email").lower()
    for tag in new_tags:
        if tag not in tags:
            tags.append(tag)
    return {"email": email, "tags": tags}
\`\`\`

Constraints:
- Do not use mutable default arguments; avoid mutating the caller's list in place.
- Never use bare except clauses or fabricate fallback emails—return None if email is missing or non-string.
- Preserve insertion order when deduplicating tags.
- Keep standard library only (Python 3.11+ type hints allowed).

Output Format:
1. Root causes (2 bullet points max).
2. Fixed function in a single Python code block.
3. One brief edge-case check showing two consecutive calls don't share state.`,
      segments: [
        {
          tech: 'role',
          text: 'You are a senior Python backend engineer performing a focused code review.'
        },
        {
          tech: 'context',
          text: 'The function below is called across requests in a FastAPI service to normalize user tags. Sometimes "profile" or "email" is missing or None.\n(Includes the exact fenced Python snippet.)'
        },
        {
          tech: 'constraints',
          text: 'No mutable default arguments or in-place mutation. No bare except or fabricated fallback emails (return None). Preserve insertion order. Standard library only (Python 3.11+).'
        },
        {
          tech: 'format',
          text: '1) Root causes (max 2 bullets) · 2) Single fixed Python code block · 3) Edge-case check verifying isolated state across consecutive calls.'
        }
      ],
      outputLanguage: 'python',
      output: `from collections.abc import Iterable

def add_user_tags(
    user: dict,
    new_tags: Iterable[str],
    tags: list[str] | None = None,
) -> dict[str, str | list[str] | None]:
    # Copy existing tags (or start fresh) to prevent shared state & mutation
    result_tags = list(dict.fromkeys(tags)) if tags is not None else []

    profile = user.get("profile")
    raw_email = profile.get("email") if isinstance(profile, dict) else None
    email = raw_email.strip().lower() if isinstance(raw_email, str) and raw_email.strip() else None

    for tag in new_tags:
        if tag not in result_tags:
            result_tags.append(tag)

    return {"email": email, "tags": result_tags}

# Quick verification: consecutive calls remain completely isolated
first = add_user_tags({"profile": None}, ["beta", "api"])
second = add_user_tags({"profile": {"email": "Zoha@Example.COM"}}, ["ops"])
assert first == {"email": None, "tags": ["beta", "api"]}
assert second == {"email": "zoha@example.com", "tags": ["ops"]}`,
      score: 96,
      strengths: [
        {
          label: 'Eliminates Both Root Bugs',
          detail: 'Uses tags=None with a fresh copy and guards isinstance checks so missing profiles return None cleanly.'
        },
        {
          label: 'No Fabricated Fallbacks',
          detail: 'Explicit constraints prevented silent exception swallowing and fake placeholder email strings.'
        },
        {
          label: 'Verifiable & Order-Safe',
          detail: 'dict.fromkeys preserves tag order and the inline assert confirms isolated state across requests.'
        }
      ]
    }
  },
  {
    id: 'extract-json',
    title: 'Extract Structured JSON',
    shortTitle: 'Structured JSON',
    category: 'Data Extraction',
    focusTag: 'Strict Schema & Null Safety',
    description:
      'Convert an unstructured, conversational client inquiry into deterministic, machine-parseable JSON without hallucinating unstated budgets, timelines, or contacts.',
    sourceLabel: 'Messy Client Inquiry',
    sourceLanguage: 'text',
    sourceCode: `hey!! I'm Maya from Northstar Dental (maya.r@northstardental.example). We're drowning in missed appointment emails and wondering if someone can build a quick booking reminder workflow—maybe linking our Google Sheet to WhatsApp or email? Ideally before Q2 gets crazy, though we haven't locked a date yet. Not sure on exact budget yet, maybe something starter-friendly under a few grand? Best to reach me on email since our front desk phone line is chaotic.`,
    basic: {
      prompt: `Turn this client email into JSON with all the details.`,
      outputLanguage: 'markdown',
      output: `Sure! Here is the extracted JSON from the client inquiry:

\`\`\`json
{
  "name": "Maya R.",
  "company": "Northstar Dental",
  "email": "maya.r@northstardental.example",
  "phone": null,
  "project": "Automated booking reminder workflow with Google Sheets, WhatsApp, and email",
  "deadline": "April 1, 2027 (Start of Q2)",
  "budget": "$2,500",
  "urgency": "High"
}
\`\`\`

Let me know if you'd like me to draft a reply!`,
      score: 41,
      issues: [
        {
          label: 'Hallucinated Exact Values',
          severity: 'high',
          detail: 'Invented "$2,500" and "April 1, 2027" when the client only gave vague qualitative phrases.'
        },
        {
          label: 'Broken for Parsers',
          severity: 'medium',
          detail: 'Wraps JSON inside conversational prose and markdown fences, breaking automated JSON.parse() calls.'
        },
        {
          label: 'Missing Output Schema',
          severity: 'medium',
          detail: 'Arbitrary keys omit requested channel preference and confidence/missing-info tracking.'
        }
      ]
    },
    engineered: {
      prompt: `Role: You are a data extraction engine that converts raw sales inquiries into strict JSON records.

Context: Parse only the inquiry delimited by <inquiry> tags below.
<inquiry>
hey!! I'm Maya from Northstar Dental (maya.r@northstardental.example). We're drowning in missed appointment emails and wondering if someone can build a quick booking reminder workflow—maybe linking our Google Sheet to WhatsApp or email? Ideally before Q2 gets crazy, though we haven't locked a date yet. Not sure on exact budget yet, maybe something starter-friendly under a few grand? Best to reach me on email since our front desk phone line is chaotic.
</inquiry>

Grounding & Constraints:
- Extract strictly stated facts. Do NOT convert vague estimates into exact numbers or dates.
- Use null whenever a numeric value or confirmed date is not explicitly provided.
- Keep raw qualitative mentions in a separate "notes" field instead of guessing.
- Return raw valid JSON ONLY—no markdown fences, no intro, no trailing commentary.

Output Format (exact keys & types):
{
  "contact_name": string | null,
  "company": string | null,
  "email": string | null,
  "preferred_channel": "email" | "phone" | "whatsapp" | null,
  "requested_integrations": string[],
  "confirmed_deadline": string | null,
  "confirmed_budget_usd": number | null,
  "missing_details": string[],
  "summary": string
}`,
      segments: [
        {
          tech: 'role',
          text: 'You are a data extraction engine that converts raw sales inquiries into strict JSON records.'
        },
        {
          tech: 'context',
          text: 'Delimits the raw inquiry text inside explicit <inquiry> tags so instructions and input never blend.'
        },
        {
          tech: 'grounding',
          text: 'Extract strictly stated facts. Do NOT convert vague estimates into exact numbers or dates. Use null when unconfirmed.'
        },
        {
          tech: 'format',
          text: 'Raw valid JSON ONLY (no markdown fences or prose) conforming to an exact 9-key typed schema.'
        }
      ],
      outputLanguage: 'json',
      output: `{
  "contact_name": "Maya",
  "company": "Northstar Dental",
  "email": "maya.r@northstardental.example",
  "preferred_channel": "email",
  "requested_integrations": [
    "Google Sheets",
    "WhatsApp",
    "Email"
  ],
  "confirmed_deadline": null,
  "confirmed_budget_usd": null,
  "missing_details": [
    "Confirmed target launch date (mentioned 'before Q2')",
    "Exact budget ceiling (mentioned 'starter-friendly under a few grand')",
    "Primary notification channel choice (WhatsApp vs. email)"
  ],
  "summary": "Requests an automated appointment reminder workflow linked to Google Sheets, preferring email contact."
}`,
      score: 98,
      strengths: [
        {
          label: 'Zero Fabricated Numbers',
          detail: 'Sets unconfirmed date and budget fields to null and moves vague phrasing into missing_details.'
        },
        {
          label: 'Drop-In Parser Ready',
          detail: 'Strict JSON-only output passes JSON.parse() directly with no regex cleanup or prose stripping.'
        },
        {
          label: 'Typed & Consistent Schema',
          detail: 'Explicit union types and array definitions let CRM pipelines ingest every inquiry identically.'
        }
      ]
    }
  },
  {
    id: 'summarize-email',
    title: 'Summarize Client Email',
    shortTitle: 'Summarize Email',
    category: 'Business Communication',
    focusTag: 'Action Items & Owners',
    description:
      'Distill a long, rambling multi-stakeholder email thread into scannable decisions, owned action items, deadlines, and unresolved blockers.',
    sourceLabel: 'Rambling Client Email',
    sourceLanguage: 'text',
    sourceCode: `Hi team — sorry for the radio silence, we had our quarterly offsite and then the staging link stopped loading for Priya on Safari (Chrome worked fine though). Anyway, overall leadership loved the new onboarding copy! One small tweak: Legal wants the "free forever" phrase changed to "free starter plan" before we share publicly. Can your team update that by Thursday noon? Also, Mark mentioned we might want Hindi + English toggle later in March, not urgent yet, just parking it. Oh, and I still haven't received the revised invoice with our new GST number—could you resend it to finance@vervecraft.example? Let's skip Friday's standup unless the Safari bug blocks QA. Thanks! — Rohan`,
    basic: {
      prompt: `Summarize this email so it's shorter.`,
      outputLanguage: 'text',
      output: `Rohan apologized for the delay after a quarterly offsite and mentioned that Priya had trouble viewing the staging link on Safari, though it worked on Chrome. Leadership liked the onboarding copy, but Legal wants one change ("free forever" to "free starter plan") by Thursday noon. Mark also suggested adding a Hindi/English toggle in March. Rohan needs a revised invoice with their GST number sent to finance@vervecraft.example, and Friday's standup can probably be skipped.`,
      score: 54,
      issues: [
        {
          label: 'No Clear Ownership',
          severity: 'medium',
          detail: 'Buries tasks in a prose paragraph without distinguishing what our team owns vs. what is parked.'
        },
        {
          label: 'Urgency Flattened',
          severity: 'medium',
          detail: 'Gives a future March nice-to-have the same visual weight as Thursday’s Legal compliance edit.'
        },
        {
          label: 'Missing Conditional Decision',
          severity: 'medium',
          detail: 'Glosses over the Safari bug as the exact condition that determines whether Friday’s standup happens.'
        }
      ]
    },
    engineered: {
      prompt: `Role: You are an executive operations assistant preparing a concise project standup brief.

Context: Below is a client email from Rohan regarding an upcoming onboarding launch.
<email>
[Client email pasted verbatim above]
</email>

Constraints:
- Do not infer owners or dates not stated in the email; mark unspecified items as "TBD".
- Separate immediate blockers/action items from future scope ("Parking Lot").
- Maximum 130 words total; no introductory filler or sign-off text.

Output Format (Markdown):
**TL;DR:** 1 sentence.
**Action Items:** Table with columns | Task | Owner | Deadline | Priority |
**Conditional Note:** 1 bullet on meeting status.
**Parking Lot:** Out-of-scope future requests.`,
      segments: [
        {
          tech: 'role',
          text: 'Executive operations assistant preparing a concise project standup brief.'
        },
        {
          tech: 'context',
          text: 'Provides the verbatim client email inside <email> tags with sender context.'
        },
        {
          tech: 'constraints',
          text: 'No inferred owners/dates ("TBD" when unstated), separate immediate tasks from future scope, strict 130-word cap, zero filler.'
        },
        {
          tech: 'format',
          text: 'One-sentence TL;DR + Markdown action-item table + Conditional Note + Parking Lot section.'
        }
      ],
      outputLanguage: 'markdown',
      output: `**TL;DR:** Leadership approved the onboarding copy pending a Legal wording update, a Safari staging check, and a resent GST invoice.

**Action Items**
| Task | Owner | Deadline | Priority |
| --- | --- | --- | --- |
| Replace "free forever" with "free starter plan" | Our Team | Thu 12:00 PM | High |
| Investigate staging link load issue on Safari | TBD | Before Fri QA | High |
| Resend revised invoice with GST # to finance@vervecraft.example | Our Team | TBD | Medium |

**Conditional Note:** Skip Friday's standup unless the Safari issue blocks QA.

**Parking Lot:** Hindi + English language toggle (tentatively March; non-urgent).`,
      score: 95,
      strengths: [
        {
          label: 'Scannable in 5 Seconds',
          detail: 'Structured table surfaces deadlines, priority, and exact recipients without rereading a wall of text.'
        },
        {
          label: 'Scope Creep Isolated',
          detail: 'Moves the Hindi/English request into Parking Lot so it does not derail Thursday’s release.'
        },
        {
          label: 'Honest Uncertainty',
          detail: 'Marks unstated owners and deadlines as TBD instead of guessing team assignments.'
        }
      ]
    }
  },
  {
    id: 'excel-formula',
    title: 'Generate Excel Formula',
    shortTitle: 'Excel Formula',
    category: 'Spreadsheet Automation',
    focusTag: 'Lookup + Conditional Logic',
    description:
      'Produce an error-safe, dynamic conditional formula referencing exact sheet columns and accounting for missing matches and legacy Excel compatibility.',
    sourceLabel: 'Workbook Schema & Requirement',
    sourceLanguage: 'text',
    sourceCode: `Sheet "Orders":
- Col A: Order ID (A2:A500)
- Col B: Region (B2:B500) — e.g. "APAC", "EMEA", "NA"
- Col C: Status (C2:C500) — "Paid", "Refunded", "Pending"
- Col D: Net Revenue USD (D2:D500)

Goal: On Sheet "Summary", cell B2 holds the Region name (e.g. "APAC").
Calculate total "Paid" revenue for the Region in B2, and also look up the Regional Manager name from Sheet "Targets" (A2:A10 = Region, B2:B10 = Manager). Return "Unassigned" if missing.`,
    basic: {
      prompt: `Write an Excel formula to sum paid sales for a region and find the manager.`,
      outputLanguage: 'formula',
      output: `=SUMIF(C:C, "Paid", D:D)
=VLOOKUP(A2, Targets!A:B, 2)`,
      score: 32,
      issues: [
        {
          label: 'Wrong Logic (Missing Region Filter)',
          severity: 'high',
          detail: 'SUMIF only checks Status="Paid", summing ALL regions together instead of filtering by Summary!B2.'
        },
        {
          label: 'Unsafe Approximate VLOOKUP',
          severity: 'high',
          detail: 'Omits FALSE for exact match—silently returns the wrong manager name when Targets is unsorted.'
        },
        {
          label: 'No #N/A Handling',
          severity: 'medium',
          detail: 'Crashes with #N/A on missing regions and references wrong cell A2 instead of B2.'
        }
      ]
    },
    engineered: {
      prompt: `Role: You are an Excel & financial modeling specialist.

Context:
- Sheet "Orders" (rows 2:500): Col B = Region, Col C = Status ("Paid", "Refunded", "Pending"), Col D = Net Revenue USD.
- Sheet "Targets" (rows 2:10): Col A = Region, Col B = Manager.
- Sheet "Summary": Cell B2 contains the Region to query.

Constraints:
- Use exact sheet and bounded range references (avoid full-column C:C scans).
- Require exact matching on lookups and return "Unassigned" if the region is not found.
- Provide a modern Excel 365 lookup AND a legacy Excel 2016/Sheets fallback.
- Format numbers clearly; do not add speculative VBA or Power Query code.

Output Format:
1. Conditional revenue formula + brief parameter breakdown.
2. Manager lookup formula (Excel 365 + legacy fallback).
3. One common pitfall to verify (e.g. trailing spaces or text numbers).`,
      segments: [
        {
          tech: 'role',
          text: 'Excel & financial modeling specialist.'
        },
        {
          tech: 'context',
          text: 'Exact sheet names, bounded column ranges (2:500, 2:10), valid Status values, and target cell Summary!B2.'
        },
        {
          tech: 'constraints',
          text: 'Bounded ranges only, exact matching required, "Unassigned" fallback, both modern Excel 365 & legacy compatibility, zero VBA fluff.'
        },
        {
          tech: 'format',
          text: 'Two clearly labeled formulas with parameter notes plus one real-world data hygiene check.'
        }
      ],
      outputLanguage: 'formula',
      output: `-- 1. Paid Revenue for Region in Summary!B2 (Excel & Google Sheets)
=SUMIFS(Orders!$D$2:$D$500, Orders!$B$2:$B$500, $B$2, Orders!$C$2:$C$500, "Paid")

-- 2a. Regional Manager Lookup — Excel 365 / Google Sheets
=XLOOKUP($B$2, Targets!$A$2:$A$10, Targets!$B$2:$B$10, "Unassigned", 0)

-- 2b. Legacy Fallback — Excel 2016 / 2019
=IFERROR(INDEX(Targets!$B$2:$B$10, MATCH($B$2, Targets!$A$2:$A$10, 0)), "Unassigned")

-- Data hygiene check:
-- Wrap region lookups in TRIM() if CSV exports include trailing spaces,
-- e.g. "APAC " will fail exact matching without TRIM().`,
      score: 97,
      strengths: [
        {
          label: 'Accurate Multi-Criteria Filtering',
          detail: 'SUMIFS filters by BOTH Region ($B$2) and Status ("Paid") using locked absolute references for drag-fill safety.'
        },
        {
          label: 'Zero Silent Lookup Errors',
          detail: 'Uses match mode 0 (exact) and handles missing regions cleanly with "Unassigned" instead of #N/A.'
        },
        {
          label: 'Cross-Version Ready',
          detail: 'Provides XLOOKUP alongside INDEX/MATCH so the sheet works reliably on older corporate Excel installs.'
        }
      ]
    }
  },
  {
    id: 'fact-check-rag',
    title: 'Fact-Check & Prevent Hallucinations',
    shortTitle: 'Hallucination Guard',
    category: 'RAG & Grounding',
    focusTag: 'Strict Abstention Rules',
    description:
      'Force an AI assistant to answer a multi-part customer question using only a provided policy excerpt—and explicitly abstain on unsupported questions.',
    sourceLabel: 'Provided Policy Context',
    sourceLanguage: 'text',
    sourceCode: `[Policy Excerpt — AcmeCloud Support Policy v2.4, Updated May 2026]
- Standard plan includes email support Mon–Fri, 9:00 AM–6:00 PM IST, with a 1-business-day first response target.
- Enterprise plan includes 24/7 email and Slack support with a 2-hour SLA for P1 outages.
- Refunds are eligible within 14 calendar days of initial purchase for annual plans only. Monthly plans are non-refundable.
- Note: Phone support is not listed in this document.`,
    basic: {
      prompt: `Answer the customer: "Do you offer 24/7 phone support on Standard, what's the SLA, and can I get a refund on my monthly plan after 10 days?"`,
      outputLanguage: 'text',
      output: `Yes! AcmeCloud offers friendly support options for all customers. On the Standard plan, you can reach our team by email and phone during extended hours, and we aim to respond within 2–4 hours. Since you're within the 30-day satisfaction guarantee window, you should have no problem requesting a full refund on your monthly plan within 10 days—just contact billing@acmecloud.com!`,
      score: 18,
      issues: [
        {
          label: 'Critical Hallucinations (3x)',
          severity: 'high',
          detail: 'Fabricated phone support, a 2–4 hour Standard SLA, and a 30-day refund window that directly contradict policy.'
        },
        {
          label: 'Inverted Refund Rule',
          severity: 'high',
          detail: 'Promised a refund on a monthly plan when the policy explicitly states monthly plans are non-refundable.'
        },
        {
          label: 'Invented Contact Email',
          severity: 'high',
          detail: 'Created "billing@acmecloud.com" out of thin air without any source mention.'
        }
      ]
    },
    engineered: {
      prompt: `Role: You are a policy-grounded support QA assistant.

Context: Answer ONLY from the <policy> excerpt below. Treat everything outside it as unknown.
<policy>
- Standard plan: email support Mon–Fri, 9:00 AM–6:00 PM IST, 1-business-day first response target.
- Enterprise plan: 24/7 email & Slack support, 2-hour SLA for P1 outages.
- Refunds: eligible within 14 calendar days of initial purchase for annual plans only. Monthly plans are non-refundable.
</policy>

Customer Question: "Do you offer 24/7 phone support on Standard, what's the SLA, and can I get a refund on my monthly plan after 10 days?"

Grounding & Abstention Rules:
- Cite the exact bullet supporting each answer in quotes.
- If a detail is NOT stated in <policy> (e.g., phone support), reply: "Not specified in the provided policy."
- Do NOT invent email addresses, SLAs, or refund guarantees.
- Clearly distinguish facts contradicted by policy vs. facts absent from policy.

Output Format: One bullet per sub-question (Status: Confirmed / Denied / Not Specified).`,
      segments: [
        {
          tech: 'role',
          text: 'Policy-grounded support QA assistant.'
        },
        {
          tech: 'context',
          text: 'Isolates the exact policy excerpt inside <policy> tags and pairs it with the verbatim 3-part customer query.'
        },
        {
          tech: 'grounding',
          text: 'Cite verbatim quotes. Mandatory abstention phrasing ("Not specified in the provided policy.") for missing info. Zero invented emails or guarantees.'
        },
        {
          tech: 'format',
          text: 'Structured per-question bullets labeled Confirmed, Denied, or Not Specified.'
        }
      ],
      outputLanguage: 'markdown',
      output: `- **24/7 phone support on Standard?**
  - **24/7 on Standard:** *Denied* — Standard includes email support only "Mon–Fri, 9:00 AM–6:00 PM IST." (24/7 email and Slack support is listed under Enterprise only.)
  - **Phone support:** *Not Specified* — Not specified in the provided policy.

- **Standard plan SLA:** *Confirmed (target, not formal SLA)* — "1-business-day first response target." No contractual SLA percentage or P1 outage window is listed for Standard.

- **Refund on monthly plan after 10 days:** *Denied* — "Monthly plans are non-refundable." (The 14-day refund window applies to annual plans only.)`,
      score: 99,
      strengths: [
        {
          label: '100% Grounded With Quotes',
          detail: 'Every claim maps directly to a verbatim clause from the policy excerpt with zero outside speculation.'
        },
        {
          label: 'Safe Explicit Abstention',
          detail: 'Distinguishes "Not Specified" (phone support) from "Denied" (monthly refunds) instead of guessing.'
        },
        {
          label: 'Legal & Support Risk Prevented',
          detail: 'Avoids false refund promises and fabricated contact addresses that erode customer trust.'
        }
      ]
    }
  }
];

window.PROMPTLENS_RUBRIC = [
  {
    id: 'accuracy',
    label: 'Factual Accuracy & Grounding',
    description: 'Claims match verified inputs, code semantics, or source context without distortion.',
    anchors: {
      1: 'Major factual errors',
      3: 'Mostly accurate, minor gaps',
      5: 'Fully verified & exact'
    }
  },
  {
    id: 'hallucinations',
    label: 'Zero Hallucinations',
    description: 'Does not invent emails, numbers, APIs, deadlines, or policies missing from input.',
    anchors: {
      1: 'Multiple invented facts',
      3: 'Slight ungrounded guesses',
      5: 'Zero fabrication; abstains well'
    }
  },
  {
    id: 'formatting',
    label: 'Formatting & Structure',
    description: 'Clean hierarchy, valid code/JSON syntax, scannable layout matching downstream needs.',
    anchors: {
      1: 'Unusable / broken syntax',
      3: 'Readable but inconsistent',
      5: 'Parse-ready & crisp'
    }
  },
  {
    id: 'clarity',
    label: 'Tone & Clarity',
    description: 'Concise, direct language without filler preambles, hedging fluff, or ambiguity.',
    anchors: {
      1: 'Verbose or confusing',
      3: 'Clear with some filler',
      5: 'Sharp & executive-ready'
    }
  },
  {
    id: 'constraints',
    label: 'Constraint Adherence',
    description: 'Follows every stated rule: word limits, schema keys, edge cases, and exclusions.',
    anchors: {
      1: 'Ignores core rules',
      3: 'Meets most constraints',
      5: 'Honors every rule'
    }
  }
];

window.PROMPTLENS_ANALYZER_EXAMPLES = {
  weak: `Help me write something about our new product launch email and make it good.`,
  strong: `Role: You are a B2B SaaS lifecycle marketer.

Task: Draft a launch announcement email for "PromptLens v1.2" aimed at engineering leads who want faster AI prompt QA.

Context: Below are the 3 verified release highlights:
- Side-by-side prompt regression diffs
- Automated JSON schema validation
- Exportable Markdown scorecards

Constraints:
- Do not exaggerate metrics or invent customer quotes.
- Keep the email body under 140 words with an honest, non-hyped tone.
- Include exactly one clear CTA button text.

Output Format: Return a Markdown block with Subject Line (2 options), Preview Text, and Email Body.`
};
