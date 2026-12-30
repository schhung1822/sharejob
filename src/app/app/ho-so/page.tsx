import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { isCandidateSegment, isCareerLevel } from "@/lib/cv-classify";
import { loadCvImportGate } from "@/server/cv/import-gate";
import { getProfile } from "@/server/profile/repo";
import { ProfileForm, type ProfileFormValue } from "./profile-form";

export const metadata = { title: "Hồ sơ" };
export const dynamic = "force-dynamic";

function safeReturn(v: string | undefined) {
  return v && v.startsWith("/app/") && !v.startsWith("//") ? v : null;
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ "lan-dau"?: string; "tra-ve"?: string }>;
}) {
  const viewer = await requireUser();
  const sp = await searchParams;
  const [profile, fields, skills, gate, label] = await Promise.all([
    getProfile(viewer.id),
    db.fieldCategory.findMany({
      where: { OR: [{ status: "ACTIVE" }, { status: "PENDING", suggestedBy: viewer.id }] },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, status: true },
    }),
    db.skillCatalog.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { name: true } }),
    loadCvImportGate(),
    // Nhãn phân loại đọc riêng (không gộp vào hồ sơ dùng để tạo CV: nhãn không phải dữ kiện của CV)
    db.candidateProfile.findUnique({
      where: { userId: viewer.id },
      select: {
        level: true,
        levelSelf: true,
        segment: true,
        segmentSelf: true,
        classifyOff: true,
        yearsExperience: true,
      },
    }),
  ]);
  const initial: ProfileFormValue = profile
    ? {
        fullName: profile.fullName,
        workEmail: profile.workEmail,
        phone: profile.phone,
        city: profile.city,
        birthYear: profile.birthYear ? String(profile.birthYear) : "",
        targetTitle: profile.targetTitle,
        fieldIds: profile.fieldIds,
        links: profile.links,
        education: profile.education.map((e) => ({
          ...e,
          startYear: e.startYear ? String(e.startYear) : "",
          endYear: e.endYear ? String(e.endYear) : "",
        })),
        experience: profile.experience.map((e) => ({
          ...e,
          bulletsText: e.bullets.join("\n"),
          skillsText: e.skills.join(", "),
        })),
        projects: profile.projects.map((p) => ({
          ...p,
          bulletsText: p.bullets.join("\n"),
          skillsText: p.skills.join(", "),
        })),
        skills: profile.skills.map((s) => s.name),
        languages: profile.languages,
        certificates: profile.certificates.map((c) => ({ ...c, year: c.year ? String(c.year) : "" })),
        activities: profile.activities.map((a) => ({ ...a, bulletsText: a.bullets.join("\n") })),
      }
    : {
        fullName: viewer.name ?? "",
        workEmail: viewer.email,
        phone: "",
        city: "",
        birthYear: "",
        targetTitle: "",
        fieldIds: [],
        links: { linkedin: "", portfolio: "", github: "" },
        education: [
          { schoolId: null, schoolName: "", major: "", degree: "", startYear: "", endYear: "", gpa: "", honors: "" },
        ],
        experience: [],
        projects: [],
        skills: [],
        languages: [],
        certificates: [],
        activities: [],
      };
  return (
    <ProfileForm
      initial={initial}
      initialAvatar={profile?.avatar ?? null}
      fields={fields.map((f) => ({ id: f.id, name: f.name, pending: f.status === "PENDING" }))}
      skillSuggestions={skills.map((s) => s.name)}
      firstTime={!profile?.isComplete || sp["lan-dau"] === "1"}
      returnTo={safeReturn(sp["tra-ve"])}
      updatedAt={profile?.updatedAt.toISOString() ?? null}
      completeness={profile?.completeness ?? 0}
      cvImport={gate.open ? { images: gate.images } : null}
      classification={
        gate.classify
          ? {
              level: isCareerLevel(label?.level) ? label.level : null,
              levelSelf: label?.levelSelf ?? false,
              segment: isCandidateSegment(label?.segment) ? label.segment : null,
              segmentSelf: label?.segmentSelf ?? false,
              off: label?.classifyOff ?? false,
              years: label?.yearsExperience ?? 0,
            }
          : null
      }
    />
  );
}
