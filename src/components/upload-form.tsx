"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { activateDraft } from "@/lib/client-store";
import { MIN_CHARS } from "@/lib/types";
import { Shell } from "./shell";

type Status = { llm: "live" | "mock"; pdf: boolean };

const OTHER_SAMPLES = [
  { id: "fair", label: "(가상) 공정한 쌍방 NDA" },
  { id: "sales", label: "(가상) 매매계약 예시" },
  { id: "msa", label: "(가상) 용역계약 예시" },
] as const;

export default function UploadForm() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [text, setText] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [source, setSource] = useState("paste");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    void fetch("/api/status")
      .then((response) => response.json())
      .then((body: Status) => setStatus(body))
      .catch(() => setStatus({ llm: "mock", pdf: false }));
  }, []);

  async function openSample(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/sample?id=${id}`);
      const body = (await response.json()) as { text?: string; error?: { message: string } };
      if (!response.ok || !body.text) {
        setError(body.error?.message ?? "샘플을 불러오지 못했어요.");
        return;
      }
      const doc = await activateDraft({ text: body.text, source: "sample", sampleId: id, warnings: [] });
      router.push(`/screen?doc=${doc}`);
    } catch {
      setError("샘플을 불러오지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError("");
    setWarnings([]);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/extract", { method: "POST", body: form });
      const body = (await response.json()) as { text?: string; source?: string; warnings?: string[]; error?: { message: string } };
      if (!response.ok || !body.text) {
        setError(body.error?.message ?? "파일을 읽지 못했어요. 글을 붙여 넣어 주세요.");
        return;
      }
      setText(body.text);
      setSource(body.source ?? "txt");
      setWarnings(body.warnings ?? []);
    } catch {
      setError("파일을 읽지 못했어요. 글을 붙여 넣어 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function goScreen() {
    if (!consent) {
      setError("가상 또는 공개 문서만 올린다는 동의가 필요해요.");
      return;
    }
    if (text.trim().length < MIN_CHARS) {
      setError("글이 너무 짧아요. 80자 이상 넣어 주세요.");
      return;
    }
    if (text.length > 12000) {
      setError("문서가 너무 길어요(12,000자 이하).");
      return;
    }
    const doc = await activateDraft({ text, source, warnings });
    router.push(`/screen?doc=${doc}`);
  }

  const ready = consent && text.trim().length >= MIN_CHARS && text.length <= 12000;
  const pdfNote = status?.pdf ? "PDF는 AI가 옮겨 적습니다." : "PDF는 지금 읽을 수 없어요. 글을 붙여 넣어 주세요.";

  return (
    <Shell step={1}>
      <h1 className="text-[20px] font-semibold leading-7">받은 NDA, 먼저 어디를 볼까요</h1>
      <p className="mt-2 text-sm leading-[22px] text-muted">
        (가상) 연습용 문서만 사용합니다. 실제 계약서와 개인정보는 올리지 마세요.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => void openSample("toxic")}
        className={`mt-6 w-full rounded-[10px] px-4 py-3 text-sm font-semibold disabled:opacity-50 ${ready ? "border border-line bg-surface" : "bg-accent text-white"}`}
      >
        샘플로 30초 체험
      </button>
      <p className="mt-2 text-xs text-muted">가상 샘플 · 동의 없이 1차 판단까지</p>

      <p className="mt-4 text-sm">
        <span className="text-muted">다른 샘플: </span>
        {OTHER_SAMPLES.map((sample, index) => (
          <span key={sample.id}>
            {index > 0 ? <span className="text-muted"> · </span> : null}
            <button type="button" disabled={busy} className="underline" onClick={() => void openSample(sample.id)}>
              {sample.label}
            </button>
          </span>
        ))}
      </p>

      <p className="my-6 text-center text-xs text-muted">또는 내 문서</p>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          void onFile(event.dataTransfer.files?.[0] ?? null);
        }}
        className={`rounded-[10px] border bg-surface p-3 ${dragOver ? "border-accent" : "border-line"}`}
      >
        <label className="flex cursor-pointer items-center justify-center rounded-[6px] border border-dashed border-line px-3 py-4 text-sm">
          여기에 파일을 끌어다 놓거나 파일 선택
          <input
            type="file"
            accept=".txt,.md,.pdf,.docx,text/plain"
            disabled={busy}
            className="sr-only"
            onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <p className="mt-2 text-xs text-muted">txt, md, docx. {pdfNote} 모드: {status?.llm === "live" ? "AI 검토" : "모의 모드"}</p>
        <label className="mt-3 block text-sm">
          또는 아래에 붙여넣기
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSource("paste");
            }}
            rows={8}
            placeholder="(가상) NDA 본문"
            className="mt-2 w-full rounded-[6px] border border-line px-3 py-2 text-[15px] leading-[26px]"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted">{text.trim().length.toLocaleString("ko-KR")}자 · 80자 이상, 12,000자 이하</p>
      {warnings.map((warning) => (
        <p key={warning} className="mt-2 text-sm">
          {warning}
          {source === "pdf-ai" ? " AI가 PDF에서 옮겨 적은 글 — 사람 확인 전" : ""}
        </p>
      ))}
      {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}

      <p className="mt-5 text-sm">저장 안 함 · 회사명 가림 · 무료 AI 사용(가상 문서만)</p>
      <p className="mt-1 text-xs leading-[18px] text-muted">
        붙여 넣은 글과 파일은 검토를 위해 외부 AI 서비스로 전송될 수 있습니다. 무료 등급에서는 입력과 출력이 제품 개선에 쓰일 수 있습니다.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
        <span>가상 또는 공개 문서만 올립니다</span>
      </label>
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => void goScreen()}
        className={`mt-4 w-full rounded-[10px] px-4 py-3 text-sm font-semibold disabled:opacity-40 ${ready ? "bg-accent text-white" : "border border-line bg-surface"}`}
      >
        {busy ? "읽는 중" : "1차 확인하기"}
      </button>
    </Shell>
  );
}
