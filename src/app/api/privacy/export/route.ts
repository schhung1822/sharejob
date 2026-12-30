import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readCvTitle } from "@/server/jobapply/title";
import { decrypt, decryptJson, decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { getViewer } from "@/server/auth/session";
import { getProfile } from "@/server/profile/repo";
import { maskIdNumber } from "@/lib/identity-id";
import { avatarKind, googleImageUrl } from "@/lib/avatar";
import { readAvatar } from "@/server/account/avatar";
import { companyImageUrl } from "@/lib/company-page";
import { readContact } from "@/server/employer/repo";
import { audit } from "@/server/audit";
import { createDsr } from "@/server/privacy/dsr";
import { exportSurveys } from "@/server/survey/repo";
import { exportReferralData } from "@/server/collaborator/export";
import { parseOfferStored, parseScreening } from "@/lib/hiring";

export const dynamic = "force-dynamic";

/** Số CCCD đã che (3 chữ số cuối): bản tải về không nên chứa số đầy đủ, vì tệp dễ bị sao chép hay lộ qua phiên bị chiếm. */
function maskedId(enc: string | null): string | null {
  const digits = decryptOptional(enc);
  return digits ? maskIdNumber(digits) : null;
}

/** Tải toàn bộ dữ liệu cá nhân (JSON) - quyền được cung cấp dữ liệu. */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });

  const [
    user,
    profile,
    jobs,
    cvs,
    consents,
    requests,
    messages,
    mcpKeys,
    mcpUsage,
    otpCodes,
    feedbacks,
    acquisition,
    analytics,
    jobInterests,
    employers,
    applications,
    surveys,
    collaboratorIdentity,
    savedJobs,
    referralData,
    talentPool,
  ] = await Promise.all([
    db.user.findUnique({ where: { id: viewer.id }, include: { tags: { include: { tag: true } }, roles: true } }),
    getProfile(viewer.id),
    db.jobDescription.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" } }),
    db.cvDocument.findMany({
      where: { userId: viewer.id },
      include: { template: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.consentRecord.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "asc" } }),
    db.dataSubjectRequest.findMany({ where: { userId: viewer.id }, orderBy: { receivedAt: "desc" } }),
    db.messageLog.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" }, take: 500 }),
    // Không xuất key (keyEnc/keyHash) - chỉ thông tin mô tả.
    db.mcpKey.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: {
        prefix: true,
        name: true,
        status: true,
        statusReason: true,
        statusChangedAt: true,
        createdAt: true,
        expiresAt: true,
        lastUsedAt: true,
        lastClient: true,
        totalCalls: true,
      },
    }),
    // Nhật ký gọi MCP: chỉ metadata (không có nội dung gửi qua MCP); bỏ ipHash (hash một chiều, không đọc được).
    db.mcpUsageLog.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        createdAt: true,
        method: true,
        tool: true,
        client: true,
        status: true,
        errorCode: true,
        key: { select: { prefix: true } },
      },
    }),
    // Mã xác minh: chỉ kênh + địa chỉ đã che + thời điểm (không bao giờ xuất codeHash).
    db.verificationCode.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { channel: true, targetEnc: true, createdAt: true, expiresAt: true, consumedAt: true },
    }),
    db.contentFeedback.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: { message: true, status: true, createdAt: true, cvDocumentId: true },
    }),
    db.acquisition.findUnique({ where: { userId: viewer.id } }),
    // Sự kiện phân tích gắn với tài khoản (chỉ có khi bạn đồng ý cookie Phân tích).
    db.analyticsEvent.findMany({
      where: { userId: viewer.id },
      orderBy: { ts: "desc" },
      take: 5000,
      select: {
        ts: true,
        name: true,
        path: true,
        title: true,
        referrerHost: true,
        channel: true,
        utmSource: true,
        utmMedium: true,
        utmCampaign: true,
        device: true,
        browser: true,
        os: true,
        country: true,
      },
    }),
    // Nhu cầu tìm việc ghi nhận từ Kết nối AI (chỉ thực thể danh mục, không có câu chữ bạn gửi)
    db.jobInterest.findMany({
      where: { userId: viewer.id },
      orderBy: [{ kind: "asc" }, { count: "desc" }],
      select: { kind: true, label: true, count: true, firstSeenAt: true, lastSeenAt: true },
    }),
    // Tin tuyển dụng do bạn đăng
    db.employer.findMany({
      where: { ownerId: viewer.id },
      include: {
        profile: {
          include: { images: { select: { id: true, kind: true, width: true, height: true, createdAt: true } } },
        },
        postings: {
          orderBy: { createdAt: "desc" },
          include: {
            referralJob: { select: { plan: true, feeVnd: true, agreedBy: true, openedAt: true, closedAt: true } },
            referralRequest: {
              select: {
                status: true,
                plan: true,
                agreedFeeVnd: true,
                quotedFeeVnd: true,
                note: true,
                requestedAt: true,
                decidedAt: true,
              },
            },
          },
        },
      },
    }),
    // Hồ sơ ứng tuyển bạn đã nộp qua sharejob.vn (không kèm nội dung PDF - bạn xem lại ở mục Việc đã ứng tuyển)
    db.jobApplication.findMany({
      where: { applicantId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        cvId: true,
        cvTitle: true,
        fromUpload: true,
        applicantNameEnc: true,
        postingTitle: true,
        companyName: true,
        consentHash: true,
        termsVersion: true,
        privacyVersion: true,
        messageEnc: true,
        status: true,
        statusNoteEnc: true,
        interviewAt: true,
        interviewPlaceEnc: true,
        interviewRound: true,
        heldAt: true,
        deliveredAt: true,
        screeningEnc: true,
        rejectReasonEnc: true,
        offerEnc: true,
        statusAt: true,
        firstResponseAt: true,
        staffAlertAt: true,
        viewedAt: true,
        consentAt: true,
        createdAt: true,
        file: { select: { createdAt: true } },
        // Nhật ký doanh nghiệp mở xem / tải CV (chỉ loại và thời điểm, không có danh tính tài khoản doanh nghiệp)
        accesses: { orderBy: { at: "asc" }, select: { kind: true, at: true } },
        posting: { select: { slug: true, title: true, employer: { select: { name: true } } } },
      },
    }),
    // Câu trả lời khảo sát theo vai trò
    exportSurveys(viewer.id),
    db.collaboratorIdentity.findUnique({ where: { userId: viewer.id } }),
    // Việc bạn đã lưu để xem lại sau
    db.savedJob.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      select: {
        createdAt: true,
        posting: { select: { slug: true, title: true, employer: { select: { name: true } } } },
      },
    }),
    exportReferralData(viewer.id),
    // Kho ứng viên: lựa chọn đã lưu và các lần họ tên, liên hệ được xem
    db.talentPoolEntry.findUnique({
      where: { userId: viewer.id },
      select: {
        seeking: true,
        fieldSlugs: true,
        provinceSlugs: true,
        createdAt: true,
        confirmedAt: true,
        expiresAt: true,
        views: { orderBy: { createdAt: "asc" }, select: { createdAt: true } },
      },
    }),
  ]);
  if (!user) return NextResponse.json({ error: "Không tìm thấy tài khoản." }, { status: 404 });
  // Ảnh đại diện tự tải lên của chính người đang tải dữ liệu (quyền nhận bản sao)
  const ownAvatar = await readAvatar(viewer.id);
  const profileLabel = await db.candidateProfile.findUnique({
    where: { userId: viewer.id },
    select: {
      level: true,
      levelSelf: true,
      segment: true,
      segmentSelf: true,
      classifyOff: true,
      yearsExperience: true,
      classifiedAt: true,
    },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    note: "Bản sao dữ liệu cá nhân của bạn tại AI-CV (noti.vn).",
    account: {
      id: user.id,
      email: decryptOptional(user.emailEnc),
      name: decryptOptional(user.nameEnc),
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      avatar: {
        note: "Ảnh đại diện của tài khoản, chỉ hiện với bạn. custom = ảnh bạn tự tải lên (nằm ở ô image dưới dạng data URL, mở được bằng trình duyệt), google = ảnh của tài khoản Google, none = không hiện ảnh. Địa chỉ ảnh Google vẫn được giữ khi bạn dùng ảnh riêng hoặc không dùng ảnh, để bạn bật lại được.",
        using: avatarKind(user),
        googleImageUrl: googleImageUrl(user.imageUrl),
        uploadedAt: user.avatarAt,
        image: ownAvatar ? `data:image/webp;base64,${ownAvatar.data.toString("base64")}` : null,
      },
      marketingEmail: user.marketingEmail,
      marketingZns: user.marketingZns,
      tags: user.tags.map((t) => t.tag.name),
      roles: user.roles.map((r) => ({ role: r.role, since: r.createdAt })),
      activeRole: user.activeRole,
      // Vai trò sharejob.vn đã mở thêm theo yêu cầu của bạn, chờ bạn xác nhận
      grantedRoles: user.grantedRoles,
    },
    collaboratorIdentity: collaboratorIdentity
      ? {
          note: "Họ tên và số CCCD bạn nhập ở bước xác minh danh tính cộng tác viên. Số CCCD chỉ hiện 3 chữ số cuối trong tệp này (tệp tải về dễ bị sao chép); bạn xem số đầy đủ ngay trên trang xác minh danh tính. Hệ thống còn giữ một mã băm một chiều của số này để phát hiện một số dùng cho nhiều tài khoản; mã này mất khi bạn xoá thông tin.",
          fullName: decryptOptional(collaboratorIdentity.fullNameEnc),
          idNumberMasked: maskedId(collaboratorIdentity.idNumberEnc),
          status: collaboratorIdentity.status,
          submittedAt: collaboratorIdentity.submittedAt,
          checkedAt: collaboratorIdentity.checkedAt,
        }
      : null,
    surveys: {
      note: "Câu trả lời khảo sát theo vai trò (câu hỏi và đáp án bằng chữ). Đường dẫn hồ sơ nghề nghiệp được giải mã cho bạn.",
      responses: surveys,
    },
    ...referralData,
    verification: {
      emailVerifiedAt: user.emailVerifiedAt,
      phoneVerifiedAt: user.phoneVerifiedAt,
      verifiedPhone: decryptOptional(user.verifiedPhoneEnc),
    },
    talentPool: talentPool
      ? {
          note: "Bạn đã đồng ý để chuyên viên tuyển dụng của sharejob.vn xem hồ sơ đã lưu và liên hệ khi có việc phù hợp. Hồ sơ trong kho chính là mục hồ sơ ở trên. Các mốc contactViewedAt là những lần họ tên và liên hệ của bạn được xem; lần chỉ đọc phần nghề nghiệp không nằm trong danh sách này.",
          seeking: talentPool.seeking,
          fields: talentPool.fieldSlugs,
          provinces: talentPool.provinceSlugs,
          joinedAt: talentPool.createdAt,
          confirmedAt: talentPool.confirmedAt,
          expiresAt: talentPool.expiresAt,
          contactViewedAt: talentPool.views.map((v) => v.createdAt),
        }
      : null,
    savedJobs: {
      note: "Các việc bạn đã lưu trên sharejob.vn để xem lại sau. Chỉ mình bạn thấy danh sách này.",
      items: savedJobs.map((s) => ({
        job: s.posting.title,
        company: s.posting.employer.name,
        jobSlug: s.posting.slug,
        savedAt: s.createdAt,
      })),
    },
    jobInterest: {
      note: "Ngành, vị trí, công ty, khu vực, cấp bậc bạn đã tra cứu qua Kết nối AI.",
      lastActivityAt: user.jobSeekingAt,
      trackingStoppedAt: user.jobInterestOptOutAt,
      interestMarketing: user.interestMarketing,
      items: jobInterests.map((i) => ({
        kind: i.kind,
        label: i.label,
        count: i.count,
        firstSeenAt: i.firstSeenAt,
        lastSeenAt: i.lastSeenAt,
      })),
    },
    mcpKeys: mcpKeys.map((k) => ({
      prefix: k.prefix,
      name: k.name,
      status: k.status,
      statusReason: k.statusReason,
      createdAt: k.createdAt,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      lastClient: k.lastClient,
      totalCalls: k.totalCalls,
      statusChangedAt: k.statusChangedAt,
    })),
    mcpUsage: mcpUsage.map((u) => ({
      at: u.createdAt,
      key: u.key.prefix,
      method: u.method,
      tool: u.tool,
      client: u.client,
      status: u.status,
      errorCode: u.errorCode,
    })),
    verificationCodes: otpCodes.map((c) => {
      const target = decrypt(c.targetEnc);
      return {
        channel: c.channel === "ZNS" ? "Zalo (SĐT)" : "Email",
        target: c.channel === "ZNS" ? maskPhone(target) : maskEmail(target),
        createdAt: c.createdAt,
        expiresAt: c.expiresAt,
        usedOrCancelledAt: c.consumedAt,
      };
    }),
    profile: profile ? { ...profile, avatar: profile.avatar ? "(ảnh đại diện đã lưu)" : null } : null,
    // Nhãn hệ thống tự ước lượng bằng quy tắc (không AI) từ chức danh và số năm kinh nghiệm trong hồ sơ, hoặc bạn tự chọn
    profileClassification: profileLabel?.classifiedAt
      ? {
          note: "Cấp bậc và nhóm ứng viên được tính bằng quy tắc mỗi lần bạn lưu hồ sơ (hồ sơ lưu từ trước được tính một lần), không gửi cho nhà cung cấp AI. levelChosenByYou / segmentChosenByYou = true nghĩa là bạn tự chọn ở trang Hồ sơ. classificationOff = true nghĩa là bạn đã chọn không phân loại hồ sơ, khi đó không có nhãn nào được lưu.",
          classificationOff: profileLabel.classifyOff,
          level: profileLabel.level,
          levelChosenByYou: profileLabel.levelSelf,
          segment: profileLabel.segment,
          segmentChosenByYou: profileLabel.segmentSelf,
          yearsOfExperience: profileLabel.yearsExperience,
          classifiedAt: profileLabel.classifiedAt,
        }
      : null,
    jobDescriptions: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      text: j.rawText,
      source: j.source,
      createdAt: j.createdAt,
    })),
    cvs: cvs.map((c) => ({
      id: c.id,
      title: c.title,
      status: c.status,
      // Tin tuyển dụng bạn chọn khi tạo CV này (nếu có)
      jobSlug: c.jobSlug,
      template: c.template?.name ?? null,
      createdAt: c.createdAt,
      analysis: c.analysis,
      design: c.design,
      content: decryptJson(c.contentEnc),
      edits: decryptJson(c.overridesEnc),
    })),
    consents: consents.map((c) => ({
      type: c.type,
      granted: c.granted,
      documentVersion: c.documentVersion,
      // Đồng ý cho việc gì (mã hồ sơ, tin, doanh nghiệp...) và mã băm nội dung đã hiển thị
      refId: c.refId,
      contentHash: c.contentHash,
      at: c.createdAt,
      ip: c.ip,
      userAgent: c.userAgent,
    })),
    dataRequests: requests.map((r) => ({
      type: r.type,
      status: r.status,
      receivedAt: r.receivedAt,
      completedAt: r.completedAt,
      note: r.resolutionNote,
    })),
    feedback: feedbacks.map((f) => ({
      message: f.message,
      status: f.status,
      cvId: f.cvDocumentId,
      at: f.createdAt,
    })),
    signupSource: acquisition
      ? {
          channel: acquisition.channel,
          utmSource: acquisition.utmSource,
          utmMedium: acquisition.utmMedium,
          utmCampaign: acquisition.utmCampaign,
          utmTerm: acquisition.utmTerm,
          utmContent: acquisition.utmContent,
          clickIdType: acquisition.clickIdType,
          referrerHost: acquisition.referrerHost,
          landingPath: acquisition.landingPath,
          firstSeenAt: acquisition.firstSeenAt,
          countedForPartner: acquisition.partnerConsentSlug,
        }
      : null,
    analyticsEvents: analytics,
    // Hồ sơ xác minh doanh nghiệp bạn đã gửi (người liên hệ và địa chỉ trụ sở đã giải mã). Không có bản ghi quản trị viên
    // nội bộ nào ngoài trạng thái, cách xác minh và lời nhắn gửi bạn.
    employerVerification: employers.map((e) => {
      const contact = readContact(e.contactEnc);
      return {
        company: e.name,
        status: e.verifyStatus,
        submittedAt: e.submittedAt,
        reviewedAt: e.reviewedAt,
        verifiedAt: e.verifiedAt,
        verifyMethod: e.verifyMethod,
        noteFromSharejob: e.verifyNote,
        businessType: e.businessType,
        taxCode: e.taxCode,
        legalName: e.legalName,
        // Hộ kinh doanh: số CCCD của chủ hộ nếu còn đang lưu chờ đối chiếu (chỉ 3 chữ số cuối); sau khi xử lý chỉ còn dấu vết
        // đối chiếu và mã băm một chiều (không đọc ngược được số) dùng để phát hiện một số dùng cho nhiều hồ sơ
        householdIdNumberMasked: maskedId(e.idNumberEnc),
        householdIdHashHeld: e.idHash !== null,
        householdIdExpiresAt: e.idExpiresAt,
        householdIdSubmittedAt: e.idSubmittedAt,
        householdIdCheckedAt: e.idCheckedAt,
        headquartersAddress: decryptOptional(e.hqAddressEnc),
        website: e.website,
        field: e.fieldSlug,
        size: e.sizeBand,
        province: e.provinceSlug,
        contactPerson: contact,
      };
    }),
    // Trang giới thiệu công ty: bản đang soạn, bản đang hiển thị và danh sách ảnh (mở ảnh bằng đường dẫn khi đã đăng nhập)
    companyPages: employers.flatMap((e) =>
      e.profile
        ? [
            {
              company: e.name,
              page: `/cong-ty/${e.slug}`,
              status: e.profile.status,
              draft: e.profile.draft,
              published: e.profile.live,
              publishedAt: e.profile.liveAt,
              savedAt: e.profile.savedAt,
              submittedAt: e.profile.submittedAt,
              noteFromSharejob: e.profile.reviewNote,
              images: e.profile.images.map((i) => ({ ...i, url: companyImageUrl(i.id) })),
            },
          ]
        : [],
    ),
    jobPostings: employers.flatMap((e) =>
      e.postings.map(({ applyEmailEnc, employerId: _e, reviewedById: _r, createdByAdminId, ...p }) => ({
        company: e.name,
        companyTaxCode: e.taxCode,
        companyLegalName: e.legalName,
        companyVerifiedAt: e.verifiedAt,
        postedByAdminOnYourRequest: createdByAdminId !== null,
        ...p,
        applyEmail: decryptOptional(applyEmailEnc),
      })),
    ),
    jobApplications: {
      note: "Hồ sơ bạn đã nộp qua sharejob.vn. Bản PDF của CV đã gửi không nằm trong tệp này - bạn xem lại ở mục Việc đã ứng tuyển.",
      items: applications.map((a) => ({
        id: a.id,
        // Tên tin và công ty tại lúc bạn đồng ý chia sẻ
        job: a.postingTitle || a.posting.title,
        company: a.companyName || a.posting.employer.name,
        jobSlug: a.posting.slug,
        // Hồ sơ đã rút: tên CV và mã CV đã bị xoá cùng bản PDF
        cvId: a.cvId,
        cvTitle: readCvTitle(a.cvTitle, a.fromUpload) || null,
        // true = bạn nộp bằng tệp PDF tải lên; khi đó cvTitle là tên tệp
        fromUpload: a.fromUpload,
        // Họ tên trên CV, lưu riêng để doanh nghiệp nhận ra hồ sơ trong danh sách (xoá khi rút hồ sơ)
        nameShownToEmployer: decryptOptional(a.applicantNameEnc),
        message: decryptOptional(a.messageEnc),
        status: a.status,
        employerNote: decryptOptional(a.statusNoteEnc),
        interviewRound: a.interviewRound,
        interviewAt: a.interviewAt,
        interviewPlace: decryptOptional(a.interviewPlaceEnc),
        screeningAnswers: parseScreening(decryptOptional(a.screeningEnc)),
        rejectReason: decryptOptional(a.rejectReasonEnc),
        offer: parseOfferStored(decryptOptional(a.offerEnc)),
        appliedAt: a.createdAt,
        // Hồ sơ qua kênh Tuyển hộ có thể chờ sharejob.vn duyệt trước khi tới nhà tuyển dụng
        waitingForReviewSince: a.heldAt,
        deliveredToEmployerAt: a.deliveredAt,
        statusAt: a.statusAt,
        firstRespondedByEmployerAt: a.firstResponseAt,
        staffAlertedAt: a.staffAlertAt,
        viewedByEmployerAt: a.viewedAt,
        employerAccessLog: a.accesses.map((x) => ({ action: x.kind === "DOWNLOAD" ? "tải CV" : "xem CV", at: x.at })),
        consentGivenAt: a.consentAt,
        consentTextHash: a.consentHash || null,
        termsVersion: a.termsVersion,
        privacyVersion: a.privacyVersion,
        cvCopyStoredSince: a.file?.createdAt ?? null,
      })),
    },
    messages: messages.map((m) => ({
      channel: m.channel,
      purpose: m.purpose,
      template: m.templateKey,
      status: m.status,
      at: m.createdAt,
    })),
  };

  await createDsr(viewer.id, "EXPORT", "Tải dữ liệu trong ứng dụng", { completed: true, notify: false });
  await audit({ actorId: viewer.id, action: "privacy.export", targetType: "user", targetId: viewer.id });

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="du-lieu-ai-cv-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
