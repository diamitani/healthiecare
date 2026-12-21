# B · JTBD — Healthie v2 Agent

## Overview
When an uninsured person has a health concern and no doctor, they don't need a directory dump. They need someone to understand the concern, tell them where to go, what it will likely cost, what to bring, and what to say — in their language, without fear.

## Jobs
1. **Understand me** [N] — "I describe my concern in my own words; the agent figures out what kind of care I need, how urgent it is, and what I can pay, asking one question at a time."
2. **Find my clinic** [N] — "Show me real nearby options that fit my budget, language, hours, and transport, ranked with reasons."
3. **Tell me the price truth** [N] — "What will I actually pay at my income? If unknown, say so and tell me how to confirm."
4. **Prepare me** [A] — "Documents to bring, call script in English/Spanish, what to expect at the visit."
5. **Answer my health questions safely** [A] — "Plain-language, cited answers from CDC/NIH/journals; never a diagnosis; red flags route to 911/988 immediately."
6. **Cover my options** [P] — "Am I eligible for Medicaid/ACA/charity care? What changes if I enroll?"
7. **Follow through** [P] — "Remind me (only with consent), help me rebook, let me report a wrong price."
8. **Clinic job** [P] — "Claim my listing, correct prices/services, receive prepared patients."
9. **Partner job** [O] — "Call the same capability via API/MCP for 211, plans, hospitals, other agents."

## Steps (agent workflow)
PAL intake extraction → red-flag screen → clarifying question loop (max 3) → hybrid semantic+structured search → price-at-income computation → RAG/Exa/journal retrieval with citations → care plan assembly → consent-based follow-up → feedback into verification queue.

## Deliverables per session
Top-3 clinic matches with why; likely fee or honest unknown; call script; document checklist; cited explainer; coverage next step; escalation path if symptoms worsen.
