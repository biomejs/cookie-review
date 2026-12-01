import * as v from "valibot";

export const MAX_REVIEW_BRIEF_LENGTH = 8_000;
export const MAX_BRIEF_RESPONSE_LENGTH = 4_000;
export const REVIEW_BRIEF_TRUNCATION_NOTICE = `The review brief was truncated to ${MAX_REVIEW_BRIEF_LENGTH} Unicode code points.`;

const reviewBriefBodySchema = v.pipe(
	v.string(),
	v.check(
		(value) => value.length > 0 && value === value.trim(),
		"Review brief must be non-empty without surrounding whitespace",
	),
	v.check(
		(value) => countUnicodeCodePoints(value) <= MAX_REVIEW_BRIEF_LENGTH,
		`Review brief must not exceed ${MAX_REVIEW_BRIEF_LENGTH} Unicode code points`,
	),
);

export const reviewBriefSchema = v.object({
	body: reviewBriefBodySchema,
	truncated: v.boolean(),
});

export type ReviewBrief = v.InferOutput<typeof reviewBriefSchema>;

export function containsReviewTrigger(body: string, trigger: string) {
	return findReviewTrigger(body, trigger) !== null;
}

export function extractReviewBrief(
	body: string,
	trigger: string,
): ReviewBrief | undefined {
	const match = findReviewTrigger(body, trigger);
	if (!match) return undefined;

	const suffix = body.slice(match.index + match[0].length);
	const normalized = stripSameLineSeparator(suffix).trim();
	if (!normalized) return undefined;

	const codePoints = Array.from(normalized);
	return {
		body: codePoints.slice(0, MAX_REVIEW_BRIEF_LENGTH).join(""),
		truncated: codePoints.length > MAX_REVIEW_BRIEF_LENGTH,
	};
}

export function countUnicodeCodePoints(value: string) {
	return Array.from(value).length;
}

function findReviewTrigger(body: string, trigger: string) {
	const normalized = trigger.trim();
	if (!normalized) return null;
	const escaped = normalized.split(/\s+/).map(escapeRegExp).join("\\s+");
	const pattern = new RegExp(`(^|\\s)${escaped}(?=$|\\s|[.,!?;:])`, "i");
	return pattern.exec(body);
}

function stripSameLineSeparator(value: string) {
	const separator = value.match(/^[\t ]*(?:[.,!?;:]|[-–—])[\t ]*/u);
	return separator ? value.slice(separator[0].length) : value;
}

function escapeRegExp(value: string) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
