"use client";

import * as React from "react";
import { toast } from "sonner";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Icon } from "@/components/icon";
import { saveCvContentAction } from "@/server/cv/actions";
import type { CvContent } from "@/server/cv/types";

type Listish = "experience" | "projects" | "education" | "languages" | "certificates" | "activities" | "skillGroups";

const toLines = (a: string[]) => a.join("\n");
const fromLines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

function Row({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Group({ title, children, onAdd }: { title: string; children: React.ReactNode; onAdd?: () => void }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        {onAdd ? (
          <Button type="button" variant="ghost" size="sm" onClick={onAdd}>
            <Icon icon={Add01Icon} /> Thêm
          </Button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Sửa câu chữ của CV đã tạo. Lưu vào bản chỉnh sửa (mã hoá), có thể khôi phục bản gốc. */
export function ContentEditor({
  open,
  onOpenChange,
  cvId,
  content,
  summaryIndex,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  cvId: string;
  content: CvContent;
  summaryIndex: number;
  onSaved: () => void;
}) {
  const [c, setC] = React.useState<CvContent>(content);
  const [pending, setPending] = React.useState(false);
  React.useEffect(() => {
    if (open) setC(content);
  }, [open, content]);

  const setList = <K extends Listish>(k: K, i: number, patch: Partial<CvContent[K][number]>) =>
    setC((p) => ({
      ...p,
      [k]: (p[k] as Array<CvContent[K][number]>).map((it, j) => (j === i ? { ...it, ...patch } : it)),
    }));
  const remove = (k: Listish, i: number) => setC((p) => ({ ...p, [k]: (p[k] as unknown[]).filter((_, j) => j !== i) }));
  const idx = Math.min(summaryIndex, Math.max(0, c.summaries.length - 1));

  async function save() {
    setPending(true);
    const sectionOrder =
      c.sectionOrder.includes("summary") || !c.summaries.some(Boolean)
        ? c.sectionOrder
        : (["summary", ...c.sectionOrder] as CvContent["sectionOrder"]);
    const r = await saveCvContentAction({ cvId, content: { ...c, sectionOrder } });
    setPending(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Đã lưu chỉnh sửa.");
    onOpenChange(false);
    onSaved();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader className="border-b">
          <SheetTitle>Sửa nội dung CV</SheetTitle>
          <SheetDescription>
            Chỉ sửa trên CV này - hồ sơ gốc không đổi. Bạn chịu trách nhiệm về tính trung thực của nội dung.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <Group title="Đầu trang">
            <Row label="Họ và tên" id="e-name">
              <Input
                id="e-name"
                value={c.profile.fullName}
                onChange={(e) => setC({ ...c, profile: { ...c.profile, fullName: e.target.value } })}
              />
            </Row>
            <Row label="Dòng giới thiệu" id="e-headline">
              <Input id="e-headline" value={c.headline} onChange={(e) => setC({ ...c, headline: e.target.value })} />
            </Row>
            <div className="grid gap-3 sm:grid-cols-3">
              <Row label="Email" id="e-mail">
                <Input
                  id="e-mail"
                  value={c.profile.workEmail}
                  onChange={(e) => setC({ ...c, profile: { ...c.profile, workEmail: e.target.value } })}
                />
              </Row>
              <Row label="Điện thoại" id="e-phone">
                <Input
                  id="e-phone"
                  value={c.profile.phone}
                  onChange={(e) => setC({ ...c, profile: { ...c.profile, phone: e.target.value } })}
                />
              </Row>
              <Row label="Thành phố" id="e-city">
                <Input
                  id="e-city"
                  value={c.profile.city}
                  onChange={(e) => setC({ ...c, profile: { ...c.profile, city: e.target.value } })}
                />
              </Row>
            </div>
          </Group>

          <Group title="Tóm tắt (phương án đang chọn)">
            <Textarea
              aria-label="Câu tóm tắt"
              className="min-h-24"
              value={c.summaries[idx] ?? ""}
              onChange={(e) => {
                const summaries = [...c.summaries];
                const tpls = [...c.summaryTpls];
                summaries[idx] = e.target.value;
                tpls[idx] = e.target.value;
                setC({ ...c, summaries, summaryTpls: tpls });
              }}
            />
          </Group>

          {c.experience.length ? (
            <Group title={c.sectionTitles.experience ?? "Kinh nghiệm"}>
              {c.experience.map((x, i) => (
                <div key={i} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Row label="Chức danh" id={`x-t-${i}`}>
                      <Input
                        id={`x-t-${i}`}
                        value={x.title}
                        onChange={(e) => setList("experience", i, { title: e.target.value })}
                      />
                    </Row>
                    <Row label="Công ty" id={`x-c-${i}`}>
                      <Input
                        id={`x-c-${i}`}
                        value={x.company}
                        onChange={(e) => setList("experience", i, { company: e.target.value })}
                      />
                    </Row>
                    <Row label="Thời gian" id={`x-p-${i}`}>
                      <Input
                        id={`x-p-${i}`}
                        value={x.period}
                        onChange={(e) => setList("experience", i, { period: e.target.value })}
                      />
                    </Row>
                    <Row label="Địa điểm" id={`x-l-${i}`}>
                      <Input
                        id={`x-l-${i}`}
                        value={x.location}
                        onChange={(e) => setList("experience", i, { location: e.target.value })}
                      />
                    </Row>
                  </div>
                  <Row label="Mô tả (mỗi dòng một ý)" id={`x-b-${i}`}>
                    <Textarea
                      id={`x-b-${i}`}
                      className="min-h-24"
                      value={toLines(x.bullets)}
                      onChange={(e) => setList("experience", i, { bullets: fromLines(e.target.value) })}
                    />
                  </Row>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-end"
                    onClick={() => remove("experience", i)}
                  >
                    <Icon icon={Delete02Icon} /> Bỏ khỏi CV
                  </Button>
                </div>
              ))}
            </Group>
          ) : null}

          {c.projects.length ? (
            <Group title={c.sectionTitles.projects ?? "Dự án"}>
              {c.projects.map((p, i) => (
                <div key={i} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Row label="Tên dự án" id={`p-n-${i}`}>
                      <Input
                        id={`p-n-${i}`}
                        value={p.name}
                        onChange={(e) => setList("projects", i, { name: e.target.value })}
                      />
                    </Row>
                    <Row label="Vai trò" id={`p-r-${i}`}>
                      <Input
                        id={`p-r-${i}`}
                        value={p.role}
                        onChange={(e) => setList("projects", i, { role: e.target.value })}
                      />
                    </Row>
                  </div>
                  <Row label="Mô tả (mỗi dòng một ý)" id={`p-b-${i}`}>
                    <Textarea
                      id={`p-b-${i}`}
                      value={toLines(p.bullets)}
                      onChange={(e) => setList("projects", i, { bullets: fromLines(e.target.value) })}
                    />
                  </Row>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-end"
                    onClick={() => remove("projects", i)}
                  >
                    <Icon icon={Delete02Icon} /> Bỏ khỏi CV
                  </Button>
                </div>
              ))}
            </Group>
          ) : null}

          {c.education.length ? (
            <Group title={c.sectionTitles.education ?? "Học vấn"}>
              {c.education.map((e, i) => (
                <div key={i} className="grid gap-3 rounded-xl bg-muted/40 p-3 sm:grid-cols-2">
                  <Row label="Trường" id={`ed-s-${i}`}>
                    <Input
                      id={`ed-s-${i}`}
                      value={e.school}
                      onChange={(ev) => setList("education", i, { school: ev.target.value })}
                    />
                  </Row>
                  <Row label="Chuyên ngành" id={`ed-m-${i}`}>
                    <Input
                      id={`ed-m-${i}`}
                      value={e.major}
                      onChange={(ev) => setList("education", i, { major: ev.target.value })}
                    />
                  </Row>
                  <Row label="Bằng cấp" id={`ed-d-${i}`}>
                    <Input
                      id={`ed-d-${i}`}
                      value={e.degree}
                      onChange={(ev) => setList("education", i, { degree: ev.target.value })}
                    />
                  </Row>
                  <Row label="Thời gian" id={`ed-p-${i}`}>
                    <Input
                      id={`ed-p-${i}`}
                      value={e.period}
                      onChange={(ev) => setList("education", i, { period: ev.target.value })}
                    />
                  </Row>
                </div>
              ))}
            </Group>
          ) : null}

          {c.skillGroups.length ? (
            <Group title={c.sectionTitles.skills ?? "Kỹ năng"}>
              {c.skillGroups.map((g, i) => (
                <div
                  key={i}
                  className="grid gap-3 rounded-xl bg-muted/40 p-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
                >
                  <Row label="Nhóm" id={`sg-t-${i}`}>
                    <Input
                      id={`sg-t-${i}`}
                      value={g.title}
                      onChange={(e) => setList("skillGroups", i, { title: e.target.value })}
                    />
                  </Row>
                  <Row label="Kỹ năng (dấu phẩy)" id={`sg-i-${i}`}>
                    <Input
                      id={`sg-i-${i}`}
                      value={g.items.join(", ")}
                      onChange={(e) =>
                        setList("skillGroups", i, {
                          items: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </Row>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Bỏ nhóm kỹ năng"
                    onClick={() => remove("skillGroups", i)}
                  >
                    <Icon icon={Delete02Icon} />
                  </Button>
                </div>
              ))}
            </Group>
          ) : null}

          {c.languages.length ? (
            <Group title={c.sectionTitles.languages ?? "Ngoại ngữ"}>
              {c.languages.map((l, i) => (
                <div key={i} className="grid grid-cols-2 gap-3">
                  <Input
                    aria-label="Ngôn ngữ"
                    value={l.name}
                    onChange={(e) => setList("languages", i, { name: e.target.value })}
                  />
                  <Input
                    aria-label="Trình độ"
                    value={l.level}
                    onChange={(e) => setList("languages", i, { level: e.target.value })}
                  />
                </div>
              ))}
            </Group>
          ) : null}

          {c.certificates.length ? (
            <Group title={c.sectionTitles.certificates ?? "Chứng chỉ"}>
              {c.certificates.map((x, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-[1.5fr_1fr_5rem]">
                  <Input
                    aria-label="Tên chứng chỉ"
                    value={x.name}
                    onChange={(e) => setList("certificates", i, { name: e.target.value })}
                  />
                  <Input
                    aria-label="Đơn vị cấp"
                    value={x.issuer}
                    onChange={(e) => setList("certificates", i, { issuer: e.target.value })}
                  />
                  <Input
                    aria-label="Năm"
                    value={x.year}
                    onChange={(e) => setList("certificates", i, { year: e.target.value })}
                  />
                </div>
              ))}
            </Group>
          ) : null}

          {c.activities.length ? (
            <Group title={c.sectionTitles.activities ?? "Hoạt động"}>
              {c.activities.map((a, i) => (
                <div key={i} className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      aria-label="Tên hoạt động"
                      value={a.name}
                      onChange={(e) => setList("activities", i, { name: e.target.value })}
                    />
                    <Input
                      aria-label="Vai trò"
                      value={a.role}
                      onChange={(e) => setList("activities", i, { role: e.target.value })}
                    />
                  </div>
                  <Textarea
                    aria-label="Mô tả"
                    value={toLines(a.bullets)}
                    onChange={(e) => setList("activities", i, { bullets: fromLines(e.target.value) })}
                  />
                </div>
              ))}
            </Group>
          ) : null}
        </div>
        <SheetFooter className="flex-row justify-end gap-2 border-t">
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)} disabled={pending}>
            Huỷ
          </Button>
          <Button variant="brand" size="lg" onClick={save} disabled={pending}>
            {pending ? "Đang lưu..." : "Lưu chỉnh sửa"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
