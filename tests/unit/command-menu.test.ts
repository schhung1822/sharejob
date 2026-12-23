import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Bảng "Tìm nhanh" (⌘K) dùng cmdk: CommandInput và CommandList chỉ chạy được khi nằm trong
 * <Command>. CommandDialog của shadcn không tự bọc, nên thiếu <Command> thì bấm nút là sập
 * ("Cannot read properties of undefined (reading 'subscribe')") ở cả ba khu và quản trị.
 */
describe("CommandMenu", () => {
  const source = readFileSync(join(process.cwd(), "src/components/shell/app-shell.tsx"), "utf8").replace(/\r\n/g, "\n");
  const menu = source.slice(source.indexOf("function CommandMenu"));

  it("bọc ô gõ và danh sách trong <Command> bên trong CommandDialog", () => {
    const dialogOpen = menu.indexOf("<CommandDialog");
    // Thẻ mở có thể mang className (bo góc, thanh cuộn mảnh) nên dò theo tên thẻ, không dò đúng chuỗi "<Command>"
    const commandOpen = menu.search(/<Command[\s>]/);
    const input = menu.indexOf("<CommandInput");
    const list = menu.search(/<CommandList[\s>]/);
    const commandClose = menu.indexOf("</Command>");
    const dialogClose = menu.indexOf("</CommandDialog>");
    expect(dialogOpen).toBeGreaterThan(-1);
    expect(commandOpen).toBeGreaterThan(dialogOpen);
    expect(input).toBeGreaterThan(commandOpen);
    expect(list).toBeGreaterThan(input);
    expect(commandClose).toBeGreaterThan(list);
    expect(dialogClose).toBeGreaterThan(commandClose);
  });
});
