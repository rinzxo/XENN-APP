import { afterEach, expect, it, vi } from "vitest";
import { isExpoPushToken, sendExpoBatch } from "./push.server";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("validates Expo push tokens and ignores raw FCM tokens", () => {
  expect(isExpoPushToken("ExponentPushToken[abc123XYZ]")).toBe(true);
  expect(isExpoPushToken("ExpoPushToken[xyz_987]")).toBe(true);
  expect(isExpoPushToken("fcm-raw-token-without-wrapper")).toBe(false);
});

it("sends valid Expo tokens and returns DeviceNotRegistered tokens for pruning", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    Response.json({
      data: [
        { status: "ok", id: "t1" },
        { status: "error", details: { error: "DeviceNotRegistered" } },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetcher);

  const stale = await sendExpoBatch(
    ["ExponentPushToken[good1]", "raw-non-expo", "ExponentPushToken[dead2]"],
    "Admin Restock",
    "Netflix sudah restock!",
  );

  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://exp.host/--/api/v2/push/send");
  const payload = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
  expect(payload).toHaveLength(2);
  expect(stale).toEqual(["ExponentPushToken[dead2]"]);
});
