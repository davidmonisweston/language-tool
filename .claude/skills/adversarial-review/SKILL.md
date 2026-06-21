---
name: adversarial-review
description: Runs a rigorous two-stage adversarial review of a change, commit, or code area. A ruthless reviewer subagent hunts for real flaws (correctness, security, races, edge cases, incomplete fixes); a second "critic" subagent audits that review for overstated, wrong, or misframed findings; then the load-bearing claims are independently verified and synthesised into prioritised fixes. Use whenever the user asks for an adversarial review, red-team, deep/critical/harsh review, a "review of the review", a second opinion before committing risky work, or high-confidence sign-off. Also use proactively before committing security-, billing-, auth-, data-isolation-, or migration-sensitive changes.
---

# Adversarial review

A two-stage review that catches what a single pass misses. Pattern (validated by the "Adversarial Review" / devil's-advocate literature): a **reviewer** attacks the work, a **critic** attacks the review, the orchestrator (you) **independently verifies the serious claims**, then synthesises and acts. Structured disagreement surfaces real risks while the critic strips out false positives.

You are the orchestrator. Subagents gather evidence; **you** decide and edit. Never relay a finding you haven't sanity-checked when it drives a change.

## When to use
- The user asks for an adversarial/red-team/harsh/deep review, a "review of the review", or a second opinion.
- Before committing changes to: auth, billing/cost-caps, multi-tenant/RLS isolation, migrations, deletion/privacy, money, or anything hard to reverse.
- After a non-trivial fix, to confirm the fix is complete and didn't open new holes.

**Not** for: trivial/mechanical edits, or when the user wants a quick answer. Don't burn two subagents on a one-line change.

## Workflow

```
- [ ] 1. Scope: name exactly what is under review (commit range / files / behaviour).
- [ ] 2. Reviewer subagent (run in background) — ruthless, find real flaws, cite file:line, rank by severity.
- [ ] 3. Critic subagent — audit the reviewer's findings: VALID / OVERSTATED / WRONG + must-fix vs follow-up.
- [ ] 4. Verify: independently confirm every Critical/High the critic upheld. Don't trust, check.
- [ ] 5. Synthesise → prioritised action list (fix-now / follow-up / dismissed) and act or report.
- [ ] 6. If you changed code: run the project's check suite + add a regression test for each real bug, then commit.
```

### Step 1 — Scope
State the target precisely: a commit (`git show <sha> --stat`), a range, a feature area, or a behaviour. Give the subagents the *why* (what the change claims to do) so they can judge whether it delivers.

### Step 2 — Reviewer subagent
Spawn with the Agent tool (`subagent_type: general-purpose`, `model: "opus"`, `run_in_background: true` so you can prep while it runs). Always run reviewer and critic subagents on opus — adversarial review is high-stakes reasoning where model capability matters most. Scale the depth to the risk. Fill the template:

```
You are a ruthless, adversarial senior reviewer. Find REAL flaws — correctness
bugs, races, edge cases, security/isolation holes, incomplete fixes, and quality
problems — in: <SCOPE>. Be skeptical and concrete. Do NOT praise; hunt for what's
broken or fragile. Every finding cites file:line and a concrete failure scenario.
Prioritise by severity (Critical/High/Medium/Low). Avoid nitpicks unless real.

Repo: <path>. Use git/Read/Grep/Glob. Do NOT modify files.

Background / what the change claims: <intent, so you can judge completeness>

Attack specifically:
<3–8 sharp, targeted questions aimed at the likely failure modes of THIS change —
e.g. "does the cap actually block, or just record?", "what paid path is missed?",
"is the enforcement a string-grep a dev can fool?", "does this break a normal flow?">

Output:
- Verdict (one line: is it sound? blockers?)
- Findings: numbered, Severity, file:line, concrete failure, suggested fix. Worst first.
- Coverage gaps: what isn't tested that should be.
If something is genuinely fine after investigating, say so briefly — don't invent issues.
```

The **"Attack specifically" list is the highest-leverage part** — generic prompts get generic findings. Aim each question at where this particular change most plausibly fails.

### Step 3 — Critic subagent ("review of the review")
After the reviewer returns, spawn a second agent (Agent tool, `model: "opus"`) to pick holes in the *review*. This removes single-judge bias and false positives.

```
You are a sharp, fair critic of a code review. Verify each finding against the
real code; flag any that are wrong, overstated, based on a misreading, already
handled, or mis-prioritised. Bucket each as (A) must-fix-now, (B) legitimate
follow-up, or (C) overstated/nitpick. Be concise; cite file:line; check the real
code — don't take the reviewer on faith. Do NOT modify files.

CONTEXT the reviewer may have ignored: <scope of the change; what was deliberately
out of scope; anything already known-and-deferred — so it judges against the real
goal, not an imagined one>.

The reviewer's findings: <paste them, or point to them>

For EACH: VALID / PARTIALLY VALID / INVALID / OVERSTATED / RESOLVED + one line of
evidence (file:line) + (A)/(B)/(C). Then a 4–6 line bottom line: the must-fix-now
set, and a clear recommendation on any genuine judgment call.
```

If a finding turns on a design decision the user owns (e.g. "should playback be cost-capped at all?"), have the critic give a recommendation, then **surface it to the user** rather than deciding silently.

### Step 4 — Verify, don't trust
For every Critical/High the critic upheld, **independently confirm it yourself** with Read/Grep before acting — reviewers (and critics) are sometimes wrong, and a false Critical wastes a fix. A 30-second grep that reproduces the claim is worth more than either agent's confidence. (In practice this step has caught both real bugs the reviewer found *and* claims that didn't hold up.)

### Step 5 — Synthesise and act
Produce a short, honest scorecard:
- **Fix now** (verified must-fixes) — with the concrete fix.
- **Follow-up** (real but out of scope) — captured, not silently dropped.
- **Dismissed** (overstated/wrong) — with one line on why.

Then either make the fixes or report, per the user's ask. Be honest when the review found a real miss in *your own* prior work — that's the point of the exercise, not a failure.

### Step 6 — Close the loop (if you edited)
For each real bug, add a regression test/check that fails before the fix (the project's testing discipline). Run the full check suite. Commit only when green.

## Tips
- **Scale to risk.** Routine change → one reviewer, light critic. "Audit this thoroughly" / money/auth/isolation → sharper attack list, and consider a *panel* of reviewers with different lenses (correctness / security / abuse) before the critic.
- **Run subagents on opus.** Pass `model: "opus"` to every reviewer and critic Agent call; the quality of an adversarial review is bounded by the reasoning of the agents doing it.
- **Run the reviewer in the background** and do prep (reading the touched code, lining up the critic) while it works.
- **Don't overlap.** While a subagent reads files X/Y, work elsewhere or wait.
- **Keep agents read-only.** They gather; you edit. This keeps the diff yours and reviewable.
- **Forward slashes** in any paths; this skill is content-only (no scripts).
