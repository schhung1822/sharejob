---
name: new-page
description: Tạo trang mới (ứng viên hoặc admin) đúng design system sharejob.vn - PageHeader, đủ trạng thái, responsive, văn phong tiếng Việt. Dùng khi người dùng yêu cầu thêm màn hình/trang.
---

# Tạo trang mới

Đầu vào: đường dẫn route (VD `admin/ung-vien`), mục đích trang, nút chính, khu vực (candidate | admin).

## Các bước

1. **Route**: tạo `src/app/(candidate)/<path>/page.tsx` hoặc `src/app/admin/<path>/page.tsx`. Slug tiếng Việt không dấu, kebab-case.
2. **Quyền**: ở đầu server component gọi `requireUser()` hoặc `requireAdmin("<permission>")`. Không bao giờ chỉ kiểm tra ở client.
3. **Khung**:
   ```tsx
   <PageHeader
     title="Ứng viên"
     description="Quản lý hồ sơ ứng viên và phân loại để gửi tin."
     primaryAction={{ label: "Thêm ứng viên", href: "...", icon: UserAdd01Icon }}
     moreActions={[{ label: "Xuất CSV", onSelect: ... }]}
   />
   ```
   Đúng 1 nút chính. Hành động phụ vào "Thêm ▾".
4. **Dữ liệu**: fetch trong server component; bọc phần chậm bằng `<Suspense fallback={<XxxSkeleton/>}>`.
5. **Trạng thái**: `loading.tsx` (skeleton) · `error.tsx` (thông báo tiếng Việt + nút "Thử lại") · `EmptyState` với nút hành động · toast (`sonner`) sau mutation · `ConfirmDialog` cho xoá · `ReauthDialog` cho thao tác nhạy cảm.
6. **Bề mặt**: bảng/form → `Card` đặc `rounded-2xl`; KPI → `GlassCard`. Không glass lồng glass.
7. **Responsive**: kiểm tra 1280+, 768-1279, <768 (bottom tab), <640 (Dialog → Drawer qua `ResponsiveDialog`). Bảng trên mobile chuyển thành danh sách thẻ.
8. **Định dạng**: số/tiền/ngày qua `formatNumber`, `formatCurrency`, `formatDate` trong `src/lib/format.ts`.
9. **Điều hướng**: thêm mục vào cấu hình nav (`src/config/nav.ts`) với icon Hugeicons và breadcrumb; thêm mục vào ⌘K.
10. **Admin**: mọi mutation ghi `AuditLog`.
11. Viết e2e Playwright tối thiểu: mở trang, thấy tiêu đề, thao tác chính chạy được.
12. Gọi agent `ui-reviewer` để rà.
