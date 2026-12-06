---
name: steward
description: How pull requests are opened and driven in this repository — open one for every branch you push, subscribe to it without scheduling check-ins, and fix and push every review finding that improves the changeset, optional ones included. Use after pushing commits to a branch here, and before acting on any pull request event (CI results, reviews, comments).
---

# Stewarding pull requests

Claude Code gives a session that opens or watches a pull request a set of rules for driving it to green. This file is this repository’s adjustment to them: where the two differ on how proactive to be, this file wins. Everything else in those rules still applies, including every rule stated as “never”.

## Opening a pull request

- **Open one for every branch you push work to,** unless it already has an open pull request. Don’t wait to be asked.
- **Subscribe to its activity** as soon as it exists, where the session can, and handle each CI and review event as it arrives.
- **Don’t schedule check-ins.** No `send_later`, Routine or other self-scheduled wake-up to re-check the pull request, and none re-armed after an event. This replaces the default of an hourly check-in kept until the pull request is merged or closed. Webhooks don’t announce every change, such as a new merge conflict or a green CI run, so those wait for the next event or for someone to ask.

## Review findings

**Optional findings start a push.** The default rules hold an optional finding back until some other change needs a push. Here, every finding that improves the changeset is fixed and pushed on its own, whatever its label:

- `Claude Code Review`’s yellow-circle comments (nit, “(optional)”) and purple-circle ones (pre-existing, “not blocking”), and the suggestions its summary only counts as “not posted”
- anything another reviewer or review bot labels nit, suggestion, style, minor, low, trivial, info or optional

Verify each one against the code first, as for any finding. A pre-existing issue gets a commit of its own. One that wouldn’t improve the changeset, such as a finding that turns out to be wrong, stays as it is, with a reply on its thread saying why.

Every other reply follows `AGENTS.md` → “Pull Request Reviews”: one on the finding’s own thread, naming the commit that addressed it.
