import { assertEquals } from "jsr:@std/assert@1.0.14";
import { isWithinContentLimit, isMonthlyQuotaReached, shouldPendPublicContent } from "./site_policy.ts";

Deno.test("content policy counts Unicode code points, not UTF-16 code units", () => {
  assertEquals(isWithinContentLimit("Кіно 🎬", 6), true);
  assertEquals(isWithinContentLimit("Кіно 🎬!", 6), false);
});

Deno.test("monthly quota blocks the next create at the configured cap", () => {
  assertEquals(isMonthlyQuotaReached(0, 1), false);
  assertEquals(isMonthlyQuotaReached(1, 1), true);
  assertEquals(isMonthlyQuotaReached(999, 999), true);
});

Deno.test("manual publication queues public submissions but keeps private lists immediate", () => {
  assertEquals(shouldPendPublicContent("manual", true), true);
  assertEquals(shouldPendPublicContent("manual", false), false);
  assertEquals(shouldPendPublicContent("automatic", true), false);
});
