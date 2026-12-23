import { ClearResume } from "@/components/clear-resume";
import { loadWalletPage } from "@/server/collaborator/payout-data";
import { requireCollaborator } from "../_components/parts";
import { WalletView } from "./wallet-view";

export const metadata = { title: "Ví hoa hồng" };
export const dynamic = "force-dynamic";

/** Trang chỉ nạp dữ liệu của chính người đang đăng nhập; phần hiển thị nằm ở `WalletView`. */
export default async function WalletPage() {
  const { viewer } = await requireCollaborator();
  const data = await loadWalletPage(viewer.id);
  return (
    <>
      <ClearResume />
      <WalletView data={data} />
    </>
  );
}
