import { isFilled } from "@/lib/setting-filled";
import { supportContacts } from "@/lib/support-links";
import { getSetting } from "@/server/settings";

const LINK = "font-medium text-foreground underline underline-offset-2";

/**
 * Câu nhắc quy tắc "mỗi tài khoản tự đăng ký một vai trò" kèm đầu mối hỗ trợ của sharejob.vn. Email, hotline và Zalo lấy
 * từ Admin › Cài đặt › Website; chỉ hiện kênh đã điền thật.
 */
export async function RoleChangeNote({ className }: { className?: string }) {
  const [site, company] = await Promise.all([getSetting("site"), getSetting("company")]);
  const email = site.supportEmail.trim();
  const { zaloHref, hotline, hotlineHref } = supportContacts(site, company);
  const channels = [
    isFilled(email) ? (
      <a key="email" href={`mailto:${email}`} className={LINK}>
        {email}
      </a>
    ) : null,
    hotlineHref ? (
      <a key="hotline" href={hotlineHref} className={LINK}>
        {hotline}
      </a>
    ) : null,
    zaloHref ? (
      <a key="zalo" href={zaloHref} target="_blank" rel="noopener noreferrer" className={LINK}>
        Zalo
      </a>
    ) : null,
  ].filter(Boolean);
  return (
    <p className={className}>
      Mỗi tài khoản tự đăng ký một vai trò. Muốn mở thêm hoặc đổi vai trò, bạn liên hệ sharejob.vn để được hỗ trợ
      {channels.length ? (
        <>
          {" "}
          qua{" "}
          {channels.map((c, i) => (
            <span key={i}>
              {i > 0 ? " · " : null}
              {c}
            </span>
          ))}
        </>
      ) : null}
      .
    </p>
  );
}
