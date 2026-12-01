import { describe, expect, it } from "vitest";
import {
	containsTrigger,
	hasReviewPermission,
	isActiveWorkflowStatus,
	isConfiguredReviewRequest,
} from "../src/github/policy.ts";
import {
	countUnicodeCodePoints,
	extractReviewBrief,
	MAX_REVIEW_BRIEF_LENGTH,
} from "../src/review/brief.ts";

describe("GitHub review policy", () => {
	it("matches the configured command with boundaries and flexible whitespace", () => {
		expect(
			containsTrigger("please @biome-cookie review", "@biome-cookie review"),
		).toBe(true);
		expect(
			containsTrigger("@BIOME-COOKIE\treview!", "@biome-cookie review"),
		).toBe(true);
		expect(
			containsTrigger("@biome-cookie reviewer", "@biome-cookie review"),
		).toBe(false);
	});

	it("extracts bounded Markdown after the first trigger", () => {
		expect(
			extractReviewBrief(
				"Please take a look @biome-cookie review: focus on compatibility",
				"@biome-cookie review",
			),
		).toEqual({ body: "focus on compatibility", truncated: false });
		expect(
			extractReviewBrief(
				"@biome-cookie review — check error handling\n- preserve this list",
				"@biome-cookie review",
			),
		).toEqual({
			body: "check error handling\n- preserve this list",
			truncated: false,
		});
		expect(
			extractReviewBrief(
				"@biome-cookie review\n- parser behavior\n- regression tests",
				"@biome-cookie review",
			),
		).toEqual({
			body: "- parser behavior\n- regression tests",
			truncated: false,
		});
		expect(
			extractReviewBrief(
				"@biome-cookie review: first request\n@biome-cookie review second request",
				"@biome-cookie review",
			),
		).toEqual({
			body: "first request\n@biome-cookie review second request",
			truncated: false,
		});
		expect(
			extractReviewBrief("@biome-cookie review", "@biome-cookie review"),
		).toBeUndefined();
	});

	it("truncates review briefs by Unicode code point", () => {
		const brief = extractReviewBrief(
			`@biome-cookie review ${"🍪".repeat(MAX_REVIEW_BRIEF_LENGTH + 1)}`,
			"@biome-cookie review",
		);

		expect(brief?.truncated).toBe(true);
		expect(countUnicodeCodePoints(brief?.body ?? "")).toBe(
			MAX_REVIEW_BRIEF_LENGTH,
		);
	});

	it("keeps existing trigger behavior inside fenced Markdown", () => {
		expect(
			containsTrigger(
				"```md\n@biome-cookie review\n```",
				"@biome-cookie review",
			),
		).toBe(true);
	});

	it("only accepts configured pull requests", () => {
		expect(
			isConfiguredReviewRequest({
				commentBody: "@biome-cookie review",
				isPullRequest: true,
				repository: "biomejs/biome",
			}),
		).toBe(true);
		expect(
			isConfiguredReviewRequest({
				commentBody: "@biome-cookie review",
				isPullRequest: false,
				repository: "biomejs/biome",
			}),
		).toBe(false);
		expect(
			isConfiguredReviewRequest({
				commentBody: "@biome-cookie review",
				isPullRequest: true,
				repository: "biomejs/unknown",
			}),
		).toBe(false);
	});

	it("requires write-level permission", () => {
		expect(hasReviewPermission("admin")).toBe(true);
		expect(hasReviewPermission("write")).toBe(true);
		expect(hasReviewPermission("read")).toBe(false);
		expect(hasReviewPermission("triage")).toBe(false);
	});

	it("keeps all non-terminal Workflow states active", () => {
		for (const status of [
			"paused",
			"queued",
			"running",
			"unknown",
			"waiting",
			"waitingForPause",
		]) {
			expect(isActiveWorkflowStatus(status)).toBe(true);
		}
		for (const status of ["complete", "errored", "terminated"]) {
			expect(isActiveWorkflowStatus(status)).toBe(false);
		}
	});
});
