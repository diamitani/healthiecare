# C · KPI & Tracking — Healthie v2 Agent

**North star:** Resolved navigations/month (user confirms clinic contacted/visited or completes care plan steps).
**P&L owner:** Patrick Diamitani (Diamitani Industries). Agent reports; Patrick decides.

| KPI | Baseline (0) | 1-gate target | 100 target | Source | Cadence |
|---|---|---|---|---|---|
| Resolved navigation rate | 0 | ≥40% of completed intakes (pilot) | ≥60% | session outcomes, opt-in follow-up | weekly |
| Time to clinic match | n/a | ≤3 min median | ≤2 min | agent telemetry | daily |
| Citation accuracy | n/a | ≥95% sampled claims supported | ≥98% | eval harness + human sample | weekly |
| Red-flag recall | n/a | 100% on eval set, 0 misses ship-block | 100% maintained | red-flag eval suite | every release |
| Spanish parity | n/a | within 5 pts of English resolution | within 3 pts | segmented KPIs | weekly |
| Verified-price coverage | 106 sites | Chicago top-50 orgs | 25% of searched sites | healthie schema | monthly |
| Cost / resolved session | n/a | ≤$1.00 pilot | ≤$0.50 | Gateway + Exa usage logs | weekly |
| Clinic claim rate | 0 | 10 claimed listings | 500 | claim queue | monthly |
| API/MCP calls | 0 | internal only | partner tier live | api_keys usage table | weekly |

## Tracking system
- `healthie.agent_sessions` (platform_key, language, outcome, cost, model route; no raw PHI by default, hashed/redacted transcripts with consent flag).
- Eval dashboard: red-flag, citation, refusal, Spanish parity suites run in CI; release blocked on regression.
- Monthly One-Must-Act scorecard: 100 progress, 1-gate status, multipliers unlocked/locked.
- Feedback loop: wrong-price reports and unanswered questions feed verified-price queue ranked by search demand.
