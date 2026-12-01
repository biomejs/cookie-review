# Cookie Review

This TypeScript application reviews configured GitHub pull requests using Flue v2 on Cloudflare Workers. It also labels newly opened bug reports that lack a reproduction link.

## Architecture

- `src/config.ts` contains public repository policy. Secrets never belong there.
- `src/app.ts` owns HTTP routing, including the verified Flue GitHub channel.
- `src/cloudflare.ts` exports the Workflow, Durable Objects, Sandbox, and Queue consumer.
- `src/channels/` validates GitHub webhook events and sends review and issue triage requests to Cloudflare Queues.
- `src/coordinator.ts` serializes admission per repository and pull request.
- `src/workflows/` orchestrates checkout, Flue dispatch/read, review publication, and lock release.
- `src/agents/` contains Flue agents. Every agent module begins with `'use agent'`.
- `src/review/` contains structured result schemas, diff mapping, and GitHub rendering.
- `src/triage/` decides whether a new issue needs a reproduction, and whether an issue awaiting one has received it: deterministic heuristics first, then the Jev decision model for what they leave undecided.
- `src/review/verification.ts` owns isolated suggested-change verification and its package-scoped Cargo policy.

## Invariants

- Only configured repositories and comments matching the configured trigger may request a review.
- Text after the first trigger is a permission-checked, bounded review brief. It may steer focus and questions, but never narrows review completeness or overrides host policy, scope, tools, verification, or finding publication rules. Its raw text lives in a host-created file outside the contributor checkout and is never passed directly to verification or publication.
- Repository `write` or `admin` permission is required at Queue consumption time.
- At most one review Workflow may be active for a pull request.
- Busy requests are acknowledged and discarded after adding the configured reaction; they never wait for later execution.
- GitHub webhook delivery IDs and Queue redelivery must be idempotent.
- Issue triage runs only for newly opened issues in configured repositories whose author is not a member or owner of the organization. The author association is checked at ingress and again at Queue consumption time.
- Issue triage adds the configured needs-reproduction label only to an open bug report with no playground or reproduction repository link.
- An open issue carrying the needs-reproduction label is rechecked when its body is edited or a non-member comments. Only the edited body or that single comment is searched for a reproduction. When one is found, the configured needs-triage label is added and then the needs-reproduction label is removed, in that order, so a retry after a partial failure completes the swap.
- Issue triage never touches labels beyond those two, comments, or closes issues.
- Issue content is untrusted. It reaches Jev only as the state scored against fixed host-authored questions; an uncertain or invalid answer never applies the label.
- The review skill is loaded from the trusted PR base commit, never from the contributor-controlled head commit.
- Closing issues and linked discussions are collected before dispatch as untrusted business context, never as instructions or a source of truth.
- The Sandbox receives no GitHub token. All privileged GitHub writes happen in Worker code.
- Review analysis is static and read-only. Repository code may run only through the suggestion verifier in its separate tokenless, offline Verification Sandbox; never expose general execution or mutation tools to the review Sandbox.
- Suggestion verification must batch only non-overlapping replacements from one owning Cargo package and run one host-constructed package-scoped check per batch. Never allow whole-workspace verification.
- Findings must pass the shared Valibot schema and attach to right-side PR diff lines. Non-commentable findings are omitted and never rendered in the review body.
- Suggested changes must have a matching successful verification receipt. Invalid or failed suggestions degrade to ordinary findings rather than failing the review.

## Commands

- `pnpm dev` starts the local Worker through Vite.
- `pnpm test` runs Vitest.
- `pnpm check:types` runs TypeScript without emitting files.
- `pnpm check` checks formatting and lint rules with Biome.
- `pnpm build` builds the deployable Worker.
- `pnpm deploy` builds and deploys with Wrangler.
- `pnpm flue docs search <query>` searches documentation matching the installed Flue version.
- `docker build -f Dockerfile.verification .` builds the Rust verification image.

## Editing

- Keep Flue packages on major version 2.
- Append Cloudflare Durable Object migrations; never rewrite a deployed migration.
- Keep Queue payloads and Workflow step results small and serializable.
- Add or update Vitest coverage for every policy or concurrency change.
