import { beforeEach, describe, expect, it, vi } from "vitest";
import { extractEmailWithOpenAI } from "../../src/cloudflare/ai/client.js";

const parse = vi.hoisted(() => vi.fn());
vi.mock("openai", () => ({
  default: class {
    responses = { parse };
  },
}));

const result = { emailClassification: "informational", summary: "Test notice", actions: [] };
const input = {
  apiKey: "unused-test-key",
  model: "gpt-6-luna",
  message: {
    subject: "School notice",
    senderEmail: "teacher@example.com",
    senderName: null,
    receivedAt: "2026-12-01T10:00:00Z",
    bodyText: "An informational school notice.",
  },
  family: {
    timezone: "America/Chicago",
    schoolCalendarId: "test-calendar",
    children: [],
    defaultEventDurationMinutes: 60,
    defaultAllDayReminderMinutes: [],
    defaultTimedEventReminderMinutes: [],
    interpretationGuidelines: [],
  },
};

describe("Cloudflare structured extraction", () => {
  beforeEach(() => {
    parse.mockReset();
    parse.mockResolvedValue({ output_parsed: result });
  });

  it.each(["gpt-6-luna", "gpt-6-luna-2026-10-14"])(
    "requests structured output with compatible sampling settings for %s",
    async (model) => {
      const output = await extractEmailWithOpenAI({ ...input, model });
      expect(parse).toHaveBeenCalledWith(expect.objectContaining({
        model,
        reasoning: { effort: "none" },
        temperature: 0.1,
        text: { format: expect.objectContaining({ type: "json_schema", name: "school_email_extraction" }) },
      }));
      expect(output).toEqual({ result, modelName: model, rawJson: JSON.stringify(result) });
    },
  );

  it("preserves the configured alternate model settings", async () => {
    await extractEmailWithOpenAI({ ...input, model: "custom-model" });
    expect(parse.mock.calls[0][0]).not.toHaveProperty("reasoning");
    expect(parse.mock.calls[0][0].model).toBe("custom-model");
  });
});
