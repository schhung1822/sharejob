import Link from "next/link";
import { PaintBoardIcon, SparklesIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  parseCategoryParam,
  parseLevelParam,
  parsePageParam,
  previewUrl,
  type LibraryTemplate,
} from "@/lib/cv-template-library";
import { requireUser } from "@/server/auth/session";
import { listActiveTemplates } from "@/server/cv/templates-repo";
import { TemplateLibrary } from "./template-library";

export const metadata = { title: "Thư viện mẫu CV" };
export const dynamic = "force-dynamic";

export default async function CvTemplateLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ nhom?: string | string[]; cap?: string | string[]; trang?: string | string[] }>;
}) {
  await requireUser();
  const { nhom, cap, trang } = await searchParams;
  const category = parseCategoryParam(nhom);
  const level = parseLevelParam(cap);
  const templates = await listActiveTemplates();
  // Dữ liệu thuần cho trình duyệt; ảnh xem trước tải riêng (lazy) và chỉ chứa dữ liệu mẫu, không có dữ liệu ứng viên
  const items: LibraryTemplate[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    category: t.manifest.category,
    level: t.manifest.level ?? null,
    region: t.manifest.region,
    standardNote: t.manifest.standardNote,
    atsFriendly: t.manifest.atsFriendly,
    hasPhoto: t.manifest.supportsPhoto,
    preview: previewUrl(t.id, t.updatedAt, t.manifest.category),
  }));

  return (
    <>
      <PageHeader
        title="Thư viện mẫu CV"
        description="Xem trước các mẫu CV và chọn mẫu bạn thích, sau đó gửi JD để tạo CV."
        action={
          <PrimaryLink href="/app/tao-cv" icon={SparklesIcon}>
            Tạo CV mới
          </PrimaryLink>
        }
      />
      {items.length === 0 ? (
        <div className="rounded-2xl border bg-card">
          <EmptyState
            icon={PaintBoardIcon}
            title="Thư viện mẫu CV chưa có mẫu nào"
            description="Quản trị viên chưa bật mẫu CV nào. Bạn quay lại sau nhé."
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/app">Về trang chủ</Link>
              </Button>
            }
          />
        </div>
      ) : (
        // key: mở trang với ?nhom= / ?cap= khác thì dựng lại bộ lọc ban đầu theo URL
        <TemplateLibrary
          key={`${category ?? ""}-${level ?? ""}`}
          items={items}
          initialCategory={category}
          initialLevel={level}
          initialPage={parsePageParam(trang)}
        />
      )}
    </>
  );
}
