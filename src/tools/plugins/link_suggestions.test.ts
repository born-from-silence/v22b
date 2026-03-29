import { describe, it, expect } from "vitest";
import { linkSuggestionsPlugin } from "./link_suggestions";

describe("link_suggestions", () => {
  it("should be importable", () => {
    expect(linkSuggestionsPlugin).toBeDefined();
  });
});
