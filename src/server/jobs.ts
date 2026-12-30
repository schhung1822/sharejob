import "server-only";
import type { JobMap, JobName } from "@/server/queue";

/**
 * Bảng điều phối job. Mỗi miền đăng ký handler ở đây (import động để tránh vòng phụ thuộc).
 */
export async function runJob<N extends JobName>(name: N, data: JobMap[N]): Promise<void> {
  switch (name) {
    case "cv.analyze": {
      const m = await import("@/server/cv/pipeline");
      return m.analyzeJob((data as JobMap["cv.analyze"]).cvId);
    }
    case "cv.build": {
      const m = await import("@/server/cv/pipeline");
      return m.buildJob((data as JobMap["cv.build"]).cvId);
    }
    case "message.send": {
      const m = await import("@/server/messaging/send");
      const d = data as JobMap["message.send"];
      return m.sendMessageJob(d.logId, d.vars);
    }
    case "campaign.dispatch": {
      const m = await import("@/server/messaging/campaign");
      return m.dispatchCampaignJob((data as JobMap["campaign.dispatch"]).campaignId);
    }
    case "privacy.erase": {
      const m = await import("@/server/privacy/erase");
      const d = data as JobMap["privacy.erase"];
      return m.eraseUserJob(d.userId, d.requestId);
    }
    case "maintenance.daily": {
      const m = await import("@/server/maintenance");
      return m.dailyMaintenance();
    }
    case "collaborator.job-alerts": {
      const m = await import("@/server/collaborator/job-alert");
      await m.sendJobAlerts();
      return;
    }
    case "knowledge.extract": {
      const m = await import("@/server/knowledge/ingest");
      return m.extractKnowledgeJob((data as JobMap["knowledge.extract"]).sourceId);
    }
    default:
      throw new Error(`Job không xác định: ${String(name)}`);
  }
}
