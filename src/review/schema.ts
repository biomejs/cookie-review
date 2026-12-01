import * as v from "valibot";
import { countUnicodeCodePoints, MAX_BRIEF_RESPONSE_LENGTH } from "./brief.ts";

export const severitySchema = v.picklist(["high", "medium", "low", "optional"]);

export const areaSchema = v.picklist([
	"design",
	"correctness",
	"security",
	"privacy",
	"availability",
	"performance",
	"completeness",
	"error-handling",
	"tests",
	"maintainability",
	"documentation",
	"changeset",
	"process",
]);

const lineSchema = v.pipe(v.number(), v.integer(), v.minValue(1));
const pathSchema = v.pipe(
	v.string(),
	v.minLength(1),
	v.check(
		(path) =>
			!path.startsWith("/") &&
			!path.includes("\\") &&
			!path
				.split("/")
				.some((part) => part === "" || part === "." || part === ".."),
		"Path must be a safe repository-relative path",
	),
);

const suggestionReplacementSchema = v.pipe(
	v.string(),
	v.maxLength(5_000),
	v.check(
		(replacement) => !replacement.includes("\r"),
		"Suggestion replacement must use LF line endings",
	),
	v.check(
		(replacement) => !replacement.endsWith("\n"),
		"Suggestion replacement must not end with a newline",
	),
);

export const suggestionSchema = v.object({
	replacement: suggestionReplacementSchema,
	verificationId: v.pipe(v.string(), v.minLength(1), v.maxLength(300)),
});

export const findingSchema = v.pipe(
	v.object({
		area: areaSchema,
		body: v.pipe(v.string(), v.minLength(1), v.maxLength(5_000)),
		endLine: v.nullable(lineSchema),
		line: v.nullable(lineSchema),
		path: pathSchema,
		severity: severitySchema,
		suggestion: v.optional(v.nullable(suggestionSchema), null),
		title: v.pipe(v.string(), v.minLength(1), v.maxLength(200)),
	}),
	v.check(
		(finding) => finding.endLine === null || finding.line !== null,
		"endLine requires line",
	),
	v.check(
		(finding) =>
			finding.endLine === null ||
			finding.line === null ||
			finding.endLine >= finding.line,
		"endLine must not precede line",
	),
	v.check(
		(finding) => finding.suggestion === null || finding.line !== null,
		"suggestion requires line",
	),
);

export const briefResponseSchema = v.pipe(
	v.string(),
	v.check(
		(value) => value.trim().length > 0,
		"Brief response must contain non-whitespace text",
	),
	v.check(
		(value) => countUnicodeCodePoints(value) <= MAX_BRIEF_RESPONSE_LENGTH,
		`Brief response must not exceed ${MAX_BRIEF_RESPONSE_LENGTH} Unicode code points`,
	),
);

export const reviewResultSchema = v.object({
	briefResponse: v.optional(briefResponseSchema),
	findings: v.pipe(v.array(findingSchema), v.maxLength(50)),
	questions: v.pipe(
		v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(2_000))),
		v.maxLength(20),
	),
	status: v.object({
		branchTarget: v.string(),
		brief: v.string(),
		changeset: v.string(),
		fetch: v.string(),
		scope: v.string(),
	}),
	summary: v.pipe(v.string(), v.maxLength(10_000)),
});

export type Finding = v.InferOutput<typeof findingSchema>;
export type ReviewResult = v.InferOutput<typeof reviewResultSchema>;

export function assertBriefResponse(
	review: ReviewResult,
	hasReviewBrief: boolean,
) {
	if (hasReviewBrief && review.briefResponse === undefined) {
		throw new Error("Reviewer did not respond to the review brief");
	}
	if (!hasReviewBrief && review.briefResponse !== undefined) {
		throw new Error(
			"Reviewer responded to a review brief that was not provided",
		);
	}
}
