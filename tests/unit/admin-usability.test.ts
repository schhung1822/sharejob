import { describe, expect, it } from "vitest";
import { ADMIN_NAV } from "@/config/nav";
import { parseCollapsed, toggleCollapsed } from "@/lib/nav-collapse";
import {
  DEFAULT_POSTING_REJECT_REASONS,
  appendReason,
  nextPendingId,
  parsePresetReasons,
  presetLabel,
} from "@/lib/posting-moderation";
import { cleanQuery, matchesSearch, SEARCH_MAX } from "@/lib/search";
import { paginate } from "@/lib/paginate";
import { WORK_QUEUES, queueBadges } from "@/lib/work-queue";
import { ROLE_PERMISSIONS, can } from "@/server/auth/rbac";

describe("tìm kiếm ở Admin", () => {
  it("không phân biệt dấu, hoa thường; mọi từ phải có", () => {
    expect(matchesSearch("cong ty an phat", "Công ty TNHH An Phát")).toBe(true);
    expect(matchesSearch("ĐÀ NẴNG", "Chi nhánh Da Nang")).toBe(true);
    expect(matchesSearch("an phát kế toán", "Kế toán tổng hợp", "Công ty An Phát")).toBe(true);
    expect(matchesSearch("an phát kho", "Kế toán tổng hợp", "Công ty An Phát")).toBe(false);
  });

  it("từ khoá rỗng khớp mọi thứ và bị cắt ở độ dài tối đa", () => {
    expect(matchesSearch("   ", "gì cũng được", null, undefined)).toBe(true);
    expect(cleanQuery("  a   b  ")).toBe("a b");
    expect(cleanQuery("x".repeat(500))).toHaveLength(SEARCH_MAX);
    expect(cleanQuery(undefined)).toBe("");
  });
});

describe("chia trang ở trình duyệt", () => {
  const items = Array.from({ length: 45 }, (_, i) => i + 1);

  it("cắt đúng trang và ghi đúng khoảng đang hiện", () => {
    expect(paginate(items, 0, 20)).toMatchObject({ page: 0, pages: 3, from: 1, to: 20, total: 45 });
    expect(paginate(items, 2, 20)).toMatchObject({ items: [41, 42, 43, 44, 45], from: 41, to: 45 });
  });

  it("trang vượt quá (danh sách vừa ngắn lại) thì về trang cuối; rỗng thì 0", () => {
    expect(paginate(items, 9, 20).page).toBe(2);
    expect(paginate(items, -1, 20).page).toBe(0);
    expect(paginate([], 3, 20)).toMatchObject({ page: 0, pages: 1, from: 0, to: 0, total: 0 });
  });
});

describe("hàng việc cần xử lý", () => {
  const items = ADMIN_NAV.flatMap((g) => g.items);

  it("mỗi hàng chờ dẫn tới một mục menu mang đúng con số của nó", () => {
    for (const queue of WORK_QUEUES) {
      const item = items.find((i) => i.badgeKey === queue.badge);
      expect(item, queue.id).toBeDefined();
      expect(queue.href.split("?")[0], queue.id).toBe(item!.href);
      // Người xử lý được hàng chờ phải mở được mục menu đó
      for (const role of Object.keys(ROLE_PERMISSIONS) as Array<keyof typeof ROLE_PERMISSIONS>)
        if (can(role, queue.permission) && item!.permission)
          expect(can(role, item!.permission), `${role} ${queue.id}`).toBe(true);
    }
  });

  it("vai trò chỉ xem không có hàng chờ nào; kế toán có yêu cầu rút tiền", () => {
    expect(WORK_QUEUES.filter((q) => can("VIEWER", q.permission))).toEqual([]);
    expect(WORK_QUEUES.filter((q) => can("FINANCE", q.permission)).map((q) => q.id)).toContain("withdrawals");
    expect(WORK_QUEUES.filter((q) => can("OWNER", q.permission))).toHaveLength(WORK_QUEUES.length);
  });

  it("con số trên menu cộng các hàng cùng mục", () => {
    expect(
      queueBadges([
        { badge: "pendingReviews", count: 2 },
        { badge: "pendingJobs", count: 5 },
        { badge: "pendingReviews", count: 3 },
      ]),
    ).toEqual({ pendingReviews: 5, pendingJobs: 5 });
  });
});

describe("duyệt tin liên tiếp", () => {
  const list = [
    { id: "a", status: "PENDING" },
    { id: "b", status: "PENDING" },
    { id: "c", status: "PENDING" },
  ];

  it("chọn tin chờ duyệt đứng sau, hết thì quay lại đầu", () => {
    expect(nextPendingId(list, "a")).toBe("b");
    expect(nextPendingId(list, "c")).toBe("a");
    expect(nextPendingId([{ id: "a", status: "PENDING" }], "a")).toBeNull();
    expect(nextPendingId([...list.slice(0, 1), { id: "x", status: "PUBLISHED" }], "a")).toBeNull();
  });

  it("lý do soạn sẵn mặc định hợp lệ và có tên nút khác nhau", () => {
    expect(parsePresetReasons(DEFAULT_POSTING_REJECT_REASONS.join("\n"))).toEqual(DEFAULT_POSTING_REJECT_REASONS);
    const labels = DEFAULT_POSTING_REJECT_REASONS.map(presetLabel);
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels[0]).toBe("Mô tả còn sơ sài");
    expect(presetLabel("x".repeat(80))).toHaveLength(48);
  });

  it("bỏ dòng trống, quá ngắn, quá dài và lặp", () => {
    expect(parsePresetReasons(`\n  Thiếu   mô tả.  \nThiếu mô tả.\nabc\n${"y".repeat(301)}`)).toEqual(["Thiếu mô tả."]);
  });

  it("nối lý do mà không ghi đè hay cắt chữ đã gõ", () => {
    expect(appendReason("", "Tin trùng.")).toBe("Tin trùng.");
    expect(appendReason("Ghi chú riêng. ", "Tin trùng.")).toBe("Ghi chú riêng. Tin trùng.");
    expect(appendReason("Website không mở được", "Tin trùng.")).toBe("Website không mở được. Tin trùng.");
    expect(appendReason("Tin trùng.", "Tin trùng.")).toBeNull();
    expect(appendReason("z".repeat(295), "Tin trùng.")).toBeNull();
  });
});

describe("nhớ nhóm menu đã gập", () => {
  it("đọc được cả khi dữ liệu lưu bị hỏng", () => {
    expect(parseCollapsed('["Nội dung",3]')).toEqual(["Nội dung"]);
    expect(parseCollapsed("{không phải json")).toEqual([]);
    expect(parseCollapsed('{"a":1}')).toEqual([]);
    expect(parseCollapsed(null)).toEqual([]);
  });

  it("bấm lần nữa thì mở lại", () => {
    expect(toggleCollapsed([], "Hệ thống")).toEqual(["Hệ thống"]);
    expect(toggleCollapsed(["Hệ thống", "Nội dung"], "Hệ thống")).toEqual(["Nội dung"]);
  });
});
