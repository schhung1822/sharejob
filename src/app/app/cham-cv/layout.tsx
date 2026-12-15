import { requireRole } from "@/server/auth/session";

export default async function CandidateAreaLayout({ children }: { children: React.ReactNode }) {
  await requireRole("CANDIDATE");
  return children;
}
