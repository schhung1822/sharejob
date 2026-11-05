import "server-only";

// TODO(messaging)
export async function sendMessageJob(_logId: string): Promise<void> {}

export async function queueTransactional(
  _userId: string,
  _key: string,
  _vars: Record<string, string>,
  _opts: { toEmail?: string },
): Promise<void> {}
