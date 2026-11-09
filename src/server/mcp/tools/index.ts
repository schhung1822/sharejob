import "server-only";
import type { McpToolName } from "../catalog";
import { analyzeJdTool } from "./analyze-jd";
import { getCompanyProfileTool, listIndustriesTool, listRolesTool, searchCompaniesTool } from "./directory";
import { getCvChecklistTool, getCvLayoutTool, getHiringCriteriaTool, listCvTemplatesTool } from "./guidance";
import type { ToolDef } from "./shared";

export type { ToolContext } from "./shared";

/** Cài đặt từng tool MCP (chỉ đọc tri thức đã xuất bản - không có tool đọc dữ liệu ứng viên). */
export const TOOL_DEFS: Record<McpToolName, ToolDef> = {
  list_industries: listIndustriesTool,
  list_roles: listRolesTool,
  search_companies: searchCompaniesTool,
  get_company_profile: getCompanyProfileTool,
  get_hiring_criteria: getHiringCriteriaTool,
  get_cv_layout: getCvLayoutTool,
  list_cv_templates: listCvTemplatesTool,
  analyze_jd: analyzeJdTool,
  get_cv_checklist: getCvChecklistTool,
};
