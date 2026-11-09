"use client";

import * as React from "react";
import { toast } from "sonner";
import { Copy01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { useConnect } from "./connect-client";
import { fillUrl } from "./key-view";

type Snippet = { label: string; code: string };
type Guide = { id: string; label: string; steps: React.ReactNode[]; snippets: Snippet[] };

const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold">{children}</strong>;

function buildGuides(siteName: string): Guide[] {
  return [
    {
      id: "claude",
      label: "Claude",
      steps: [
        <>
          Mở claude.ai hoặc Claude Desktop, vào <B>Settings › Connectors</B>.
        </>,
        <>
          Bấm <B>Add custom connector</B>, đặt tên &ldquo;{siteName}&rdquo;.
        </>,
        <>Dán URL kết nối vào ô URL rồi bấm Add.</>,
        <>Trong khung chat, bật connector {siteName} ở nút công cụ rồi bắt đầu hỏi.</>,
      ],
      snippets: [{ label: "URL kết nối", code: "<URL>" }],
    },
    {
      id: "chatgpt",
      label: "ChatGPT",
      steps: [
        <>
          Vào <B>Settings › Apps & Connectors › Advanced</B>, bật <B>Developer mode</B>.
        </>,
        <>
          Quay lại <B>Apps & Connectors</B>, bấm <B>Create</B>.
        </>,
        <>
          Đặt tên &ldquo;{siteName}&rdquo;, dán URL kết nối, mục Authentication chọn <B>No authentication</B>.
        </>,
        <>Xác nhận tin cậy ứng dụng rồi bấm Create.</>,
      ],
      snippets: [{ label: "URL kết nối", code: "<URL>" }],
    },
    {
      id: "gemini",
      label: "Gemini CLI",
      steps: [
        <>
          Mở file <code className="font-mono text-xs">~/.gemini/settings.json</code> (tạo mới nếu chưa có).
        </>,
        <>Thêm khối mcpServers dưới đây rồi lưu file.</>,
        <>
          Khởi động lại Gemini CLI, gõ <code className="font-mono text-xs">/mcp</code> để kiểm tra kết nối.
        </>,
      ],
      snippets: [
        {
          label: "~/.gemini/settings.json",
          code: `{
  "mcpServers": {
    "ai-cv": {
      "httpUrl": "<URL>"
    }
  }
}`,
        },
      ],
    },
    {
      id: "claude-code",
      label: "Claude Code",
      steps: [
        <>Chạy lệnh dưới đây trong terminal.</>,
        <>
          Mở Claude Code, gõ <code className="font-mono text-xs">/mcp</code> để kiểm tra kết nối.
        </>,
      ],
      snippets: [{ label: "Terminal", code: `claude mcp add --transport http ai-cv "<URL>"` }],
    },
    {
      id: "cursor",
      label: "Cursor / VS Code",
      steps: [
        <>
          Cursor: mở <code className="font-mono text-xs">~/.cursor/mcp.json</code> (hoặc Settings › MCP › Add new MCP
          server) và thêm khối đầu tiên.
        </>,
        <>
          VS Code: tạo file <code className="font-mono text-xs">.vscode/mcp.json</code> trong dự án với khối thứ hai.
        </>,
        <>Lưu file rồi bật máy chủ ai-cv trong danh sách MCP.</>,
      ],
      snippets: [
        {
          label: "Cursor · mcp.json",
          code: `{
  "mcpServers": {
    "ai-cv": {
      "url": "<URL>"
    }
  }
}`,
        },
        {
          label: "VS Code · .vscode/mcp.json",
          code: `{
  "servers": {
    "ai-cv": {
      "type": "http",
      "url": "<URL>"
    }
  }
}`,
        },
      ],
    },
  ];
}

function CodeBlock({ snippet, url }: { snippet: Snippet; url: string | null }) {
  const { primaryKeyId, ensureUrl, copyText } = useConnect();
  const [busy, setBusy] = React.useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{snippet.label}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={async () => {
            let real = url;
            if (!real && primaryKeyId) {
              setBusy(true);
              real = await ensureUrl(primaryKeyId);
              setBusy(false);
              if (!real) return;
            }
            const ok = await copyText(fillUrl(snippet.code, real));
            if (ok && !real) toast.info("Bạn thay phần <URL kết nối của bạn> bằng URL thật sau khi tạo khoá.");
          }}
        >
          <Icon icon={Copy01Icon} /> Sao chép
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-muted px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre">
        {fillUrl(snippet.code, url)}
      </pre>
    </div>
  );
}

export function ConnectGuide({ siteName }: { siteName: string }) {
  const { primaryKeyId, urls } = useConnect();
  const guides = React.useMemo(() => buildGuides(siteName), [siteName]);
  const [tab, setTab] = React.useState(guides[0].id);
  const guide = guides.find((g) => g.id === tab) ?? guides[0];
  const url = primaryKeyId ? (urls[primaryKeyId] ?? null) : null;

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label="Ứng dụng AI"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1"
      >
        {guides.map((g) => (
          <button
            key={g.id}
            type="button"
            role="tab"
            id={`guide-tab-${g.id}`}
            aria-selected={tab === g.id}
            aria-controls="guide-panel"
            onClick={() => setTab(g.id)}
            className={cn(
              "rounded-4xl px-4 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              tab === g.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div id="guide-panel" role="tabpanel" aria-labelledby={`guide-tab-${guide.id}`} className="flex flex-col gap-4">
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm marker:text-muted-foreground">
          {guide.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        {guide.snippets.map((s) => (
          <CodeBlock key={s.label} snippet={s} url={url} />
        ))}
        {!url ? (
          <p className="text-xs text-muted-foreground">
            {primaryKeyId
              ? "Bấm Sao chép để điền sẵn URL kết nối thật của bạn."
              : "Tạo khoá MCP ở bước 3 để có URL kết nối."}
          </p>
        ) : null}
      </div>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Icon icon={InformationCircleIcon} size={14} className="mt-px" />
        Tên menu có thể khác một chút tuỳ phiên bản ứng dụng.
      </p>
    </div>
  );
}
