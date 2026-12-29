import "server-only";
import { db } from "@/lib/db";
import { matchesSearch } from "@/lib/search";

/**
 * Tìm theo tên ở Admin. Postgres so chữ có phân biệt dấu nên đọc các cột ngắn rồi so trong mã: gõ "cong ty" vẫn ra
 * "Công ty". Chỉ đọc tên tin và thông tin công khai của doanh nghiệp, không đọc dữ liệu cá nhân. Gọi sau khi trang đã
 * kiểm tra quyền `jobs.view`.
 */

export async function searchPostings(query: string) {
  const rows = await db.jobPosting.findMany({
    select: { id: true, status: true, title: true, employer: { select: { name: true, legalName: true } } },
  });
  return rows
    .filter((r) => matchesSearch(query, r.title, r.employer.name, r.employer.legalName))
    .map((r) => ({ id: r.id, status: r.status }));
}

export async function searchEmployers(query: string) {
  const rows = await db.employer.findMany({
    where: { owner: { status: "ACTIVE" } },
    select: { id: true, verifyStatus: true, name: true, legalName: true, taxCode: true },
  });
  return rows
    .filter((r) => matchesSearch(query, r.name, r.legalName, r.taxCode))
    .map((r) => ({ id: r.id, status: r.verifyStatus }));
}
