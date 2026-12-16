import { getSetting } from "@/server/settings";

/** Câu nhắc quy tắc "mỗi tài khoản một vai trò" kèm đầu mối liên hệ (email hỗ trợ lấy từ Admin › Cài đặt). */
export async function RoleChangeNote({ className }: { className?: string }) {
  const email = (await getSetting("site")).supportEmail.trim();
  return (
    <p className={className}>
      Mỗi tài khoản chỉ có một vai trò. Muốn đổi vai trò, bạn liên hệ quản trị viên
      {email ? (
        <>
          {" "}
          qua{" "}
          <a href={`mailto:${email}`} className="font-medium text-foreground underline underline-offset-2">
            {email}
          </a>
        </>
      ) : null}
      .
    </p>
  );
}
