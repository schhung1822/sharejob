import "server-only";

/** Tạm thời - agent nhập liệu AI sẽ thay bằng bản đầy đủ (xem docs/mcp.md §7). */
export async function extractKnowledgeJob(sourceId: string): Promise<void> {
  throw new Error(`knowledge.extract chưa được triển khai (${sourceId})`);
}
