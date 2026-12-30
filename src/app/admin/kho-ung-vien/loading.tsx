import { PageSkeleton } from "@/components/page";

export default function Loading() {
  return <PageSkeleton rows={5} stats={false} />;
}
