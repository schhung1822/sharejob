import { PageHeader, KpiCard, KpiGrid, Panel, EmptyState } from "@/components/page";

export default function AdminHome() {
  return (
    <>
      <PageHeader title="Tổng quan" description="Tình hình hệ thống hôm nay." />
      <KpiGrid>
        <KpiCard label="Tổng ứng viên" value="0" hint="Chưa có dữ liệu" />
        <KpiCard label="CV đã tạo" value="0" />
        <KpiCard label="Đồng ý nhận tin" value="0%" />
        <KpiCard label="Yêu cầu dữ liệu" value="0" tone="warning" hint="Không có yêu cầu chờ" />
      </KpiGrid>
      <Panel title="Hoạt động gần đây">
        <EmptyState title="Chưa có hoạt động" description="Hoạt động sẽ xuất hiện ở đây." />
      </Panel>
    </>
  );
}
