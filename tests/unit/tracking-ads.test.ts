import { describe, expect, it } from "vitest";
import {
  metaHashedIdentifiers,
  normalizeEmailForAds,
  normalizePhoneDigitsVN,
  sha256,
  tiktokHashedIdentifiers,
} from "@/server/tracking/identifiers";
import { buildMetaPayload } from "@/server/tracking/meta-capi";
import { buildTiktokPayload } from "@/server/tracking/tiktok";

describe("chuẩn hoá & băm định danh", () => {
  it("email: trim + lowercase", () => {
    expect(normalizeEmailForAds("  MinhAnh.Work@Gmail.com ")).toBe("minhanh.work@gmail.com");
    expect(normalizeEmailForAds("không-hợp-lệ")).toBeNull();
  });
  it("SĐT Việt Nam → 84xxxxxxxxx", () => {
    expect(normalizePhoneDigitsVN("0912 345 678")).toBe("84912345678");
    expect(normalizePhoneDigitsVN("+84 912-345-678")).toBe("84912345678");
    expect(normalizePhoneDigitsVN("0084912345678")).toBe("84912345678");
    expect(normalizePhoneDigitsVN("123")).toBeNull();
  });
  it("SHA-256 hex chuẩn", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("Meta: em/ph là mảng hash; TikTok: phone theo E.164 (+84)", () => {
    const m = metaHashedIdentifiers({ email: "A@B.vn", phone: "0912345678", externalId: "u1" });
    expect(m.em).toEqual([sha256("a@b.vn")]);
    expect(m.ph).toEqual([sha256("84912345678")]);
    expect(m.external_id).toEqual([sha256("u1")]);
    const t = tiktokHashedIdentifiers({ email: "A@B.vn", phone: "0912345678" });
    expect(t.email).toBe(sha256("a@b.vn"));
    expect(t.phone).toBe(sha256("+84912345678"));
  });
});

const event = {
  eventName: "CompleteRegistration",
  eventId: "evt_1234567890",
  eventTime: 1_790_000_000,
  url: "https://ai-cv.noti.vn/dang-ky/hoan-tat",
  ip: "203.113.1.2",
  userAgent: "Mozilla/5.0",
  fbp: "fb.1.1700000000.123",
  ttp: "ttp-abc",
};

describe("payload CAPI / Events API", () => {
  it("Meta có event_id, action_source, không có định danh khi không bật", () => {
    const p = buildMetaPayload(event, "TEST123") as { data: Array<Record<string, unknown>>; test_event_code?: string };
    expect(p.test_event_code).toBe("TEST123");
    const d = p.data[0];
    expect(d.event_id).toBe("evt_1234567890");
    expect(d.event_name).toBe("CompleteRegistration");
    expect(d.action_source).toBe("website");
    const ud = d.user_data as Record<string, unknown>;
    expect(ud.client_ip_address).toBe("203.113.1.2");
    expect(ud.fbp).toBe("fb.1.1700000000.123");
    expect(ud.em).toBeUndefined();
    expect(ud.ph).toBeUndefined();
  });
  it("Meta gửi em/ph khi có định danh", () => {
    const p = buildMetaPayload({ ...event, identifiers: { email: "x@y.vn" } }) as {
      data: Array<{ user_data: Record<string, unknown> }>;
    };
    expect(p.data[0].user_data.em).toEqual([sha256("x@y.vn")]);
  });
  it("TikTok có event_id, event_source_id và ttp", () => {
    const p = buildTiktokPayload("PIXEL123", { ...event, value: 0 }) as {
      event_source: string;
      event_source_id: string;
      data: Array<Record<string, unknown>>;
    };
    expect(p.event_source).toBe("web");
    expect(p.event_source_id).toBe("PIXEL123");
    expect(p.data[0].event_id).toBe("evt_1234567890");
    expect((p.data[0].user as Record<string, unknown>).ttp).toBe("ttp-abc");
    expect((p.data[0].properties as Record<string, unknown>).currency).toBe("VND");
  });
});
