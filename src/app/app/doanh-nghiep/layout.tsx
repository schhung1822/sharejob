import { requireRole } from "@/server/auth/session";

export default async function EmployerAreaLayout({ children }: { children: React.ReactNode }) {
  await requireRole("EMPLOYER");
  return children;
}
