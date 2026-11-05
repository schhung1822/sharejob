"use server";

import { runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { realtime } from "./stats";

/** Số liệu thời gian thực (30 phút qua) cho dashboard - làm mới định kỳ. */
export async function getRealtimeStats() {
  return runAction(async () => {
    await assertAdmin("dashboard.view");
    return realtime();
  });
}
