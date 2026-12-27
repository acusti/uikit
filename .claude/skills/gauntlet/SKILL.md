---
name: gauntlet
description: Run a pull request through an independent review session, round after round, until the reviewer judges it ready to merge, with the two sessions telling each other whose turn it is instead of the user carrying it between them. Use, in the desktop app or in a cloud session, when the user asks for a gauntlet, a review loop or a reviewer session on a PR this session authored, or invokes /gauntlet. In the author’s session, load it again on every turn of the loop, whatever woke it. Not for the reviewer session: a reviewer follows the brief it was started with and never loads this skill.
---

# Gauntlet

This session wrote the PR and drives it. A second session, started fresh
and sharing nothing with this one, reviews it. GitHub holds everything the
two of them say about the code: reviews, threads, commits. Session messages
only say whose turn it is and at which commit.

Both sessions post to GitHub as the same account. In the desktop app,
GitHub and the app’s PR monitor never wake either session for the other’s
reviews, pushes or replies, and these session messages do that instead. In
a cloud session the author is normally subscribed to the PR, so a review
also reaches it as PR events (the review and each inline comment, a few
seconds before the reviewer’s message). Treat either as the signal, and act
on each review once (section 2).

## Which environment

The loop is the same everywhere; the tools differ. Pick the column by which
tools this session has:

|                           | Desktop app                                                         | Cloud session                                                          |
| ------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Detect                    | `mcp__ccd_session__start_session` takes `use_worktree`, `effort`    | `mcp__claude-code-remote__create_session` exists                       |
| Start the reviewer        | `start_session`                                                     | `create_session`                                                       |
| Reviewer’s address        | the `local_…` id `start_session` returned                           | the `session_…` id `create_session` returned                           |
| Author → reviewer message | `SendMessage` to that id                                            | `mcp__claude-code-remote__send_message` with `session_id`              |
| Reviewer → author message | none needed: the app wakes the author when the reviewer ends a turn | `send_message` to the author’s `session_…` id, which the brief carries |

In a cloud session `mcp__ccd_session__start_session` may be listed too, but
it only queues a card for the user to start and takes neither `effort` nor
a worktree. Use `create_session`.

GitHub in a cloud session is REST only: `gh api …`. `gh pr …`, `gh issue …`
and GraphQL are refused, so every GitHub command below is a `gh api` call.

## 1. Start the reviewer

### Which PRs

- **Named:** `/gauntlet <PR number or URL> …` runs the gauntlet on each PR
  named, one reviewer each.
- **Not named:** the PR for this session’s current branch. If this session
  authored several open PRs (a stack, say) and the request doesn’t pick
  one, ask which.
- **A stack:** each PR’s reviewer reviews that PR’s own diff against its
  base, the PR below it. A fix to a lower PR that gets rebased into the
  ones above moves their heads too, so section 3 applies to each of those
  PRs’ reviewers. Keep a note of which reviewer session id reviews which
  PR.

### Look for an existing reviewer first

The user may not remember that a PR has already been through the gauntlet,
so before starting a reviewer, check each PR for one: a session whose title
starts with `Review #<N>:`.

- **Desktop:** `mcp__ccd_session_mgmt__list_sessions` with
  `include_archived: true` and `limit: 2000` (the default is the 20 most
  recent). As many rows as the limit means there may be more, so raise it.
  The result is saved to a file; search that with the command below. PR
  numbers repeat across repositories, so keep only sessions whose `cwd` is
  in this one. `startedBy` is the session that started the reviewer:
  compare it with this session’s own id, which
  `mcp__ccd_session_mgmt__get_session` returns for `session_id: "self"`.

    ```bash
    jq -c '.[] | select(.title | startswith("Review #<N>:")) | {sessionId, title, cwd, isArchived, state, startedBy, lastActivityAt}' <file>
    ```

- **Cloud:** `list_sessions` with `children: true`, which lists only the
  sessions this one created. `get_session` shows whether one is still
  running. `list_sessions` can’t filter by tag from inside a session.

With none, start the reviewer. With one, don’t start another yet. Tell the
user:

- which session it is (linked, on desktop), and which session started it if
  that wasn’t this one
- its state: working, idle (`unread` counts as idle) or archived. Report
  `needs_input`, which waits for the user, and `failed` as they are.
- the status line of its latest round, if it has posted one, and whether
  the SHA that names is still the PR’s head. The latest round is the last
  review whose body opens with a status line; list the reviews page by
  page, as in section 2, because the oldest come first.

Then ask whether to continue with that reviewer or start a new one, and say
in the question what each choice involves:

- **Continuing with another session’s reviewer** happens in that session,
  because the reviewer reports there and not here. Link it. If it is
  archived, the user has to unarchive it first, so recommend a new reviewer
  instead.
- **Starting a new one** while the earlier one is working or in
  `needs_input` means the user stops that one first.

Don’t ask when the user has already said they want a new reviewer, or when
this one replaces a reviewer that can’t be used (see “When it goes quiet”):
say what you found and start it. The exception is an earlier reviewer that
is working or in `needs_input`: ask the user to stop it, and start the new
one once they have.

With several PRs, start the reviewers for those that have none and ask
about the rest together.

To continue with a reviewer this session started, unarchive it if need be
(`mcp__ccd_session_mgmt__unarchive_session`), then take the first of these
that fits:

- **It is working:** end the turn and wait for it.
- **It is in `needs_input`:** tell the user which session to open, and wait
  for it.
- **Its latest round is unanswered:** go to section 2.
- **The head has moved since its latest round:** go to section 3.
- **It said `READY TO MERGE` at the current head:** there is nothing left
  to run.
- **It owes a round** (it never posted its first, or its last one was
  answered and nothing came back): message it as in section 2, step 4,
  asking it to carry on from the current head. Nothing else wakes it, not
  even unarchiving it.

### When

- **Desktop:** start it in a turn the user drove: the one that opens the
  PR, or the one where they ask for the gauntlet. The app refuses to start
  a session in a turn that another session or an event started. In that
  case, propose it as a card instead (`initiation: "own_initiative"`) and
  tell the user in one line.
- **Cloud:** no such restriction. Start it once the PR exists and its head
  is pushed.

### A PR that already has reviews

When the gauntlet joins a PR partway through:

- **Unanswered findings:** answer them first, as in section 2, and push, so
  the new reviewer starts from a head where every thread has a reply.
- **Another reviewer:** never run two on one PR, because their rounds cross
  each other. If the lookup shows the earlier one working or in
  `needs_input`, the user stops it before the new one starts.
- **The brief:** tell the new reviewer, in its prompt, that earlier rounds
  exist, so it reads them and their threads before its first review.

### How: desktop

Call `mcp__ccd_session__start_session` with:

- `initiation`: `"user_asked"` when the user asked for the gauntlet,
  otherwise `"own_initiative"`
- `context`: `"fresh"`, and `use_worktree`: `true`, because the reviewer
  shares nothing with this session: not its conversation, its reasoning or
  its working tree
- `title`: `Review #<N>: <PR title, shortened>`, and `branch_name`:
  `review-<N>`
- `effort`: `"xhigh"` (the app caps it at this session’s effort; if that is
  lower, say so)
- leave `permission_mode` and `model` unset, because a session in a
  different permission mode holds incoming messages for the user’s
  approval, which stalls the loop
- `background`: the PR’s URL and title, a sentence on what it changes, that
  this session (the one starting it) authored it, and that both sessions
  post from the same GitHub account
- `prompt`: the brief below, with the PR’s URL filled in. The first
  paragraph is the user’s own review prompt; keep it word for word.

### How: cloud

First learn this session’s own id: `mcp__claude-code-remote__get_session`
with no `session_id` returns it. The reviewer needs it to report back.

Then call `mcp__claude-code-remote__create_session` with:

- `title`: `Review #<N>: <PR title, shortened>`
- `source_url`: the repository’s URL, and `source_revision`: the PR’s head
  branch name. The reviewer gets a fresh container with its own clone, so
  there is no worktree to ask for and no checked-out branch to collide with
  this session’s.
- `effort`: `"xhigh"`
- `tags`: `["gauntlet", "pr-<N>"]`, as labels for the user’s session list
- `extra_allowed_tools`: `["mcp__claude-code-remote__send_message"]`, so
  the reviewer’s report isn’t held behind a permission prompt that nobody
  is watching. The call drops any entry this session doesn’t have itself.
- leave `permission_mode`, `model` and `environment_id` unset. The reviewer
  inherits all three, and a session in a different permission mode holds
  incoming messages for the user’s approval, which stalls the loop.
- `prompt`: the brief below, with the PR’s URL, `<N>` and the author’s
  session id filled in. It has no separate background field, so open it
  with the PR’s title, a sentence on what the PR changes, and that this
  session authored it. The first paragraph of the brief is the user’s own
  review prompt; keep it word for word.

Then tell the user in one line that the reviewer is running, and end the
turn or go on with other work. In the desktop app, the app wakes this
session each time the reviewer ends a turn. In a cloud session, the
reviewer’s message does (a reviewer that finishes cleanly isn’t guaranteed
to be reported by the platform, which is why the brief makes the message
the reviewer’s last act).

### The reviewer’s brief

Keep the lines marked (desktop) or (cloud) only for that environment, and
delete the marker.

```text
Review PR <PR URL> at xhigh effort and post the results to the PR, then re-review when your review has been addressed, and continue in that way until you judge the PR ready to merge. Reviews should cover all aspects of the code, not just correctness, and “ready to merge” is a high bar that means “no more changes worth making to the branch before merge”.

The session that authored this PR started you, at the user’s request, and is the one that will address your reviews. (cloud) Its session id is <author session id>. Your first turn may arrive wrapped in an automated-event notice: before you start, check with `get_session` that your `parent_session_id` is that id, and stop and say so if it isn’t.
You are the reviewer. The `gauntlet` and `steward` skills in this repo are for the author; don’t load them. This brief is your whole procedure. Here is how the loop between you runs:

1. Review the pushed head, never the author’s working tree. Fetch the head at the start of every round (`git fetch origin pull/<N>/head && git checkout --detach FETCH_HEAD`) and name its SHA in each review. (desktop) The PR’s branch is checked out in the author’s worktree, so `gh pr checkout` fails here. Fetch the base too, `git fetch origin <base>`, before diffing against it, where <base> is the PR’s base branch (for a stack, not `main`): a stack’s lower PR or any other base update moves it, and a desktop worktree’s copy goes stale while a cloud clone has only the PR branch.
2. Post each round as one review, submitted in a single call and never created pending. Both sessions post as the same account, and GitHub refuses `APPROVE` and `REQUEST_CHANGES` on your own PR, so the event is always `COMMENT`. Body shape: `{commit_id: <the SHA you reviewed>, event: "COMMENT", body, comments: [{path, line, side: "RIGHT", body}]}`; `commit_id` keeps inline comments anchored to the SHA you reviewed if a push lands mid-round. (cloud) Post it with `gh api -X POST repos/<owner>/<repo>/pulls/<N>/reviews`: `gh pr review` and GraphQL are refused here.
   The first line of the review body is a status line in one of these shapes:
   - `Round <k> on #<N> at <short SHA>: <b> blocking, <o> optional`
   - `READY TO MERGE: #<N> at <short SHA>`
   - `BLOCKED on #<N>: <what you need, and from whom>`

   Then end the round. (desktop) Make the same status line the first line of your final message, then end your turn: it is all the author sees when it wakes. (cloud) Send the same status line, then the review’s URL and id, as a message to session <author session id> with `mcp__claude-code-remote__send_message`, as the last thing you do in the round, then end your turn. The author sees only that message when it wakes, and nothing else tells it the round is done.
3. Don’t subscribe to the PR, turn on any PR monitor or schedule check-ins. The author messages you after it has pushed and replied on every thread, naming the new head SHA. That message starts your next round.
4. Each re-review starts from the SHA the author named. Read its replies on your threads: accept a reasoned decline, or say why it still stands. Answer every message from the author, not only a round: after reading the new diff, say which SHA you last reviewed. (desktop) Answer in your final message. (cloud) Answer with `send_message`, as in rule 2. When your verdict still holds at the new SHA, restate it as a review of its own (body: the status line, `commit_id`: the new SHA), so GitHub holds it. A finding you raise again after a reasoned decline goes to the user, not to another round.
5. You have no channel to the user; the author relays what you address to them. When a finding needs a product or design decision, or goes to the user under rule 4, put it under a “For the user” heading in the review, not among the findings for the author. If you need the answer before another round, make the status line `BLOCKED` and name the user as who you need. Your agreement with the author is not the user’s decision.
6. Don’t edit, push, merge, reply on threads as the author or resolve threads. The branch is the author’s.
```

## 2. When the reviewer ends a turn

This session is woken by a short note (desktop) or by the reviewer’s
message (cloud), quoting its status line. Treat it as a pointer, not as the
review: read the review itself on GitHub.

In a cloud session, this session is probably subscribed to the PR, so the
same review can also arrive as a PR event. Key the work to the review’s
`id`: act on a review once, whichever of the two announced it first. This
session’s own replies come back as PR events too, from the same account and
under the same “review it” header: they are not findings, and the comment
ids just posted say which ones to ignore. If the PR event came first and
this session has already answered that review, don’t answer again, but
check the reviewer was told (step 4) and do that if not.

1. **Read the round.** Take the review’s `id` from the reviewer’s message
   or from the PR event (`review_id`), and read that review and its inline
   comments directly:
   `gh api 'repos/{owner}/{repo}/pulls/<N>/reviews/<id>'` and
   `gh api 'repos/{owner}/{repo}/pulls/<N>/reviews/<id>/comments?per_page=100'`.
   Don’t pick a round by its position in the list endpoints: they return
   the oldest 30 first, and every reply adds an empty-bodied review and a
   comment, so a PR passes 30 within a few rounds and “the last three”
   becomes an old round. With no id (a desktop status line carries only the
   SHA), select by the SHA in the status line:
   `gh api 'repos/{owner}/{repo}/pulls/<N>/reviews?per_page=100&page=<p>' --jq '.[] | select(.commit_id | startswith("<short SHA>")) | select(.body != "")'`,
   with `page=<p>` run until a page comes back short (`--paginate` can stop
   after the first page in these sessions), and the inline comments from
   `…/pulls/<N>/comments?since=<submitted_at of the last review handled>&per_page=100`,
   keeping `in_reply_to_id == null`.
2. **Sort the findings.**
    - **Code findings:** handle them as the repository’s own rules say (the
      `steward` skill and `AGENTS.md`): fix every finding that improves the
      change, optional ones included, and decline the rest with a reason on
      their threads.
    - **A product or design call:** goes to the user, whoever raised it.
      Ask them in this session and don’t message the reviewer until they
      have answered. Then reply on the thread with their answer in their
      words.
    - **A finding raised again after a reasoned decline:** goes to the user
      the same way. Two sessions disagreeing twice don’t settle it on a
      third round.
3. **Push, then reply, then tell the reviewer, in that order.** Reply on
   every thread before messaging: a re-review that starts early holds a
   pending review, and GitHub then refuses this account’s replies with a
   422 until the reviewer submits it. If a 422 happens anyway, wait for the
   pending review to be submitted. Never delete it or submit it yourself. A
   reply is
   `gh api -X POST repos/{owner}/{repo}/pulls/<N>/comments/<comment id>/replies -f body=…`.
4. **Tell the reviewer** (desktop: `SendMessage` to the `local_…` id
   `start_session` returned; cloud: `send_message` with the reviewer’s
   `session_id`):

    ```text
    Round <k> addressed on #<N>: pushed <short SHA>.
    <one line per finding you declined or deferred to the user, with its thread link>
    ```

    A round with no push (every finding declined, or waiting on the user)
    says
    `Round <k> addressed on #<N>: head is still <short SHA>, no push: <why>.`
    instead, so the reviewer doesn’t look for a diff that isn’t there.

    Then end the turn.

On `BLOCKED`, find out what it needs. If it needs the user, ask them and
pass their answer on as information. A yes the user gives you for an
outward step (posting, granting access) doesn’t count in the reviewer’s
session: ask them to answer it there.

## 3. Pushes outside a round

A rebase, a CI fix or a change the user asked for moves the head too. After
any push the reviewer hasn’t seen, message it the same way, saying what
changed and why. It decides whether that needs a re-review, and answers
either way with the SHA it last reviewed. If no answer comes and the user
reports a stall, see “When it goes quiet”. Do this even after
`READY TO MERGE`: “ready” only covers the SHA it names.

## 4. Done

When the reviewer’s latest message names `READY TO MERGE` at the PR’s
current head SHA, read that review by id, as in section 2, and confirm its
body opens with the same line (desktop, with no id: select by the SHA, as
section 2 does):

- tell the user, with the PR link and a line on what the last rounds
  changed
- don’t merge: that is the user’s call
- leave the reviewer’s session alone, and don’t offer to close or archive
  it: the user cleans up reviewer sessions themselves

## When it goes quiet

Tell the user once, when you start the reviewer: if the loop seems stuck, a
message to either session picks it up from where it is.

- **Desktop:** the app stops waking a session after a run of turns that
  other sessions or events started, with nothing from the user in between,
  and nothing reports when that happens.
- **Cloud:** nothing wakes a session except a message or a PR event, and a
  reviewer that errors or loses its worker reports nothing about a missing
  round. When the user says it stalled, look before re-sending anything:
  `get_session` on the reviewer shows its `status_bucket` (`failed` means
  its last turn errored), and `list_events` with `kinds: ["result"]` and
  `limit: 100` shows how its last turn ended and what status line it wrote.
  If it posted a round but the message never arrived, carry on from section
  2 with that round. If the session is gone or unusable, start a new
  reviewer through section 1, with the “already has reviews” brief. Don’t
  poll, and don’t schedule a check-in to wait for it.
