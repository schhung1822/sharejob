/**
 * Form / editor Kho tri thức dùng lại được (Admin CRUD + màn duyệt bản nháp nhập liệu AI).
 *
 * Tất cả là component controlled: `value` + `onChange` + `errors` (khoá lỗi dạng "items.0.label"
 * như `ActionResult.fieldErrors`). Không có nút lưu - nơi dùng tự đặt nút.
 *
 *   const [v, setV] = useState(() => criteriaFormFromData(draft.data));   // dữ liệu lỏng → giá trị form
 *   <CriteriaEditor value={v} onChange={setV} options={options} errors={errors} />
 *   await saveSomething({ ...toCriteriaData(v) });                        // giá trị form → dữ liệu cho write.ts
 *
 * `options` nạp ở server bằng `loadKnowledgeOptions()` (`../_lib/queries.ts`).
 */
export { RoleForm } from "./role-form";
export { CompanyForm, CompanyTextHint } from "./company-form";
export { CriteriaEditor, CriteriaSummary, DiscriminationAlert, KIND_TONES } from "./criteria-editor";
export { GuidelineEditor, SampleLineHint } from "./guideline-editor";
export { StarRating, IMPORTANCE_LABELS } from "./star-rating";
export {
  TagsInput,
  LinesEditor,
  MoveButtons,
  SegmentedControl,
  SenioritySelect,
  SeniorityMulti,
  focusSoon,
  moveItem,
  useAnnouncer,
} from "./inputs";
export { CompanyPublishGate } from "./publish-gate";
export { ProvincePicker, ProvinceMultiPicker, type LeadingOption } from "./province-picker";
export { UnsavedLinkGuard } from "@/components/unsaved-link-guard";
export { useUnsaved } from "./use-unsaved";
export { EditorSkeleton } from "./editor-skeleton";
export * from "./values";
