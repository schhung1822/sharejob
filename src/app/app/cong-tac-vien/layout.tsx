import { requireRole } from "@/server/auth/session";

export default async function CollaboratorAreaLayout({ children }: { children: React.ReactNode }) {
  await requireRole("COLLABORATOR");
  return children;
}
