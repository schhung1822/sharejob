import { requireAdmin } from "@/server/auth/session";
import { DEFAULT_TEMPLATES } from "@/server/cv/templates";
import { TemplateEditor } from "../template-editor";

export const metadata = { title: "Thêm mẫu CV" };

export default async function NewTemplatePage() {
  await requireAdmin("templates.manage");
  const base = DEFAULT_TEMPLATES[0];
  return (
    <TemplateEditor
      id={null}
      initial={{
        name: "",
        slug: "",
        description: "",
        order: 99,
        isActive: false,
        previewAccent: base.previewAccent,
        manifest: JSON.stringify(base.manifest, null, 2),
        designTokens: JSON.stringify(base.designTokens, null, 2),
        html: base.html,
        css: base.css,
      }}
    />
  );
}
