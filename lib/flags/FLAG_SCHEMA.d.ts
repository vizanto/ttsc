import type { FlagSpec } from "./FlagSpec";
/**
 * Shared routing schema for flags ttsc / ttsx consumes, classifies or shadows.
 * Unknown compiler options can still be forwarded without a schema row. Runtime
 * parsing reads this table; generation emits native allow-lists and
 * documentation, while pinned native declarations supply compiler grammar.
 *
 * One declaration per flag, consumed by every layer that needs to know about
 * it:
 *
 * - `packages/ttsc/src/flags/parseFlags.ts`: the runtime parsing engine behind
 *   `runTtsc` and `runTtsx`.
 * - `packages/ttsc/scripts/gen-flags.mts`: the generator that emits the Go
 *   allow-lists and the docs table below.
 * - `packages/ttsc/cmd/ttsc/flags_gen.go` and
 *   `packages/ttsc/utility/flags_gen.go`: the generated host allow-list.
 * - `packages/lint/linthost/flags_gen.go`: the generated lint allow-list.
 * - `website/src/content/docs/ttsc/flags.mdx`: the generated reference table.
 *
 * The generator runs from `pnpm format`, and its committed output is the spec
 * the Go side reads. Editing a generated file by hand is rejected by the
 * `check:flags` drift check.
 *
 * Constraints enforced by the parser and the generator:
 *
 * 1. Every flag is uniquely identified by `name`; aliases must not collide with
 *    other flags' `name` or `aliases`.
 * 2. A flag listed in `consumedBy: ["launcher"]` without a `forwardTo`
 *    consumes-not-forwards. The generator flags this in the docs and the Go
 *    allow-list so the boundary is explicit.
 * 3. The project-args and build lanes use the same parsing engine, but each
 *    command accepts only rows whose `subcommands` include its identity and
 *    whose `consumedBy` includes the launcher.
 */
export declare const FLAG_SCHEMA: readonly FlagSpec[];
