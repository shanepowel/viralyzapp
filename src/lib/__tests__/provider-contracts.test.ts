import { afterEach, describe, expect, it, vi } from "vitest";
import { writeCopy } from "@/lib/copy";
import { FalProvider } from "@/lib/providers/fal";

const input = {
  brand: { name: "Synthetic", voice: null },
  product: { title: "Canvas bag", price: null, currency: null },
  reference: null,
  angle: "offer" as const,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Studio provider contracts", () => {
  it("requests short structured copy and reads the text block only", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture-key");
    const draft = { headline: "Canvas bag", primaryText: "A simple bag.", cta: "Shop", imagePrompt: "Plain canvas background" };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      stop_reason: "end_turn",
      content: [{ type: "thinking" }, { type: "text", text: JSON.stringify(draft) }],
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(writeCopy(input)).resolves.toEqual(draft);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body).toMatchObject({
      thinking: { type: "between_tools" },
      output_config: { effort: "low", format: { type: "json_schema" } },
    });
    expect(body.output_config.format.schema.required).toEqual(Object.keys(draft));
  });

  it.each([
    ["max_tokens", "Anthropic copy exceeded output limit"],
    ["refusal", "Anthropic copy refused"],
  ])("rejects an incomplete Claude response (%s)", async (stop_reason, message) => {
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture-key");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json({ stop_reason, content: [] })));
    await expect(writeCopy(input)).rejects.toThrow(message);
  });

  it("sends the text-to-image contract to fal without the product URL", async () => {
    vi.stubEnv("FAL_KEY", "fixture-key");
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ images: [{ url: "https://example.test/synthetic.png" }] }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new FalProvider().generate({
      prompt: "Plain canvas background",
      aspect: "1:1",
      productImageUrl: "https://example.test/product.png",
    })).resolves.toEqual(Buffer.from([1, 2, 3]));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      prompt: "Plain canvas background",
      image_size: { width: 1080, height: 1080 },
    });
  });
});
