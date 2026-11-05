import { requireAdmin } from "@/server/auth/session";
import { TEMPLATE_VARIABLES } from "@/server/messaging/render";
import { loadZnsOptions } from "../zns-options";
import { TemplateEditor } from "../[id]/template-editor";

export const metadata = { title: "Tạo mẫu tin" };
export const dynamic = "force-dynamic";

export default async function NewTemplatePage() {
  await requireAdmin("messaging.config");
  const zns = await loadZnsOptions();
  return (
    <TemplateEditor
      initial={null}
      znsTemplates={zns}
      variables={TEMPLATE_VARIABLES.map(({ key, label }) => ({ key, label }))}
    />
  );
}
