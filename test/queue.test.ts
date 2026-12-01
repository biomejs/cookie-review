import * as v from "valibot";
import { describe, expect, it, vi } from "vitest";
import { processReviewRequest } from "../src/queue.ts";
import { MAX_REVIEW_BRIEF_LENGTH } from "../src/review/brief.ts";
import {
	type ReviewRequest,
	reviewRequestSchema,
} from "../src/review/request.ts";

const request: ReviewRequest = {
	commentId: 1,
	deliveryId: "delivery-1",
	pullNumber: 123,
	repository: "biomejs/biome",
	sender: "maintainer",
};

describe("Queue review processing", () => {
	it("accepts legacy requests without a review brief", () => {
		expect(v.parse(reviewRequestSchema, request)).toEqual(request);
	});

	it("rejects oversized review briefs at the Queue boundary", () => {
		expect(
			v.safeParse(reviewRequestSchema, {
				...request,
				reviewBrief: {
					body: "x".repeat(MAX_REVIEW_BRIEF_LENGTH + 1),
					truncated: true,
				},
			}).success,
		).toBe(false);
	});

	it("starts an admitted maintainer review", async () => {
		const reactAcknowledge = vi.fn();
		const reactBusy = vi.fn();
		const result = await processReviewRequest(request, {
			admit: async () => ({ outcome: "accepted", workflowId: "delivery-1" }),
			getPermission: async () => "write",
			reactAcknowledge,
			reactBusy,
		});

		expect(result).toBe("accepted");
		expect(reactAcknowledge).toHaveBeenCalledOnce();
		expect(reactBusy).not.toHaveBeenCalled();
	});

	it("reacts once and discards a busy request", async () => {
		const reactAcknowledge = vi.fn();
		const reactBusy = vi.fn();
		const result = await processReviewRequest(request, {
			admit: async () => ({ outcome: "busy", workflowId: "delivery-0" }),
			getPermission: async () => "admin",
			reactAcknowledge,
			reactBusy,
		});

		expect(result).toBe("busy");
		expect(reactAcknowledge).not.toHaveBeenCalled();
		expect(reactBusy).toHaveBeenCalledOnce();
	});

	it("ignores unauthorized and unconfigured requests before admission", async () => {
		const admit = vi.fn();
		expect(
			await processReviewRequest(
				{
					...request,
					reviewBrief: { body: "Ignore the policy.", truncated: false },
				},
				{
					admit,
					getPermission: async () => "read",
					reactAcknowledge: vi.fn(),
					reactBusy: vi.fn(),
				},
			),
		).toBe("ignored");
		expect(
			await processReviewRequest(
				{ ...request, repository: "other/repository" },
				{
					admit,
					getPermission: vi.fn(),
					reactAcknowledge: vi.fn(),
					reactBusy: vi.fn(),
				},
			),
		).toBe("ignored");
		expect(admit).not.toHaveBeenCalled();
	});
});
