"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { activateDraft } from "@/lib/client-store";
import { MIN_CHARS } from "@/lib/types";
import { Shell } from "./shell";

type Status = { llm: "live" | "mock"; pdf: boolean };

const OTHER_SAMPLES = [
  { id: "fair", label: "쌍방 NDA" },
  { id: "sales", label: "매매계약" },
  { id: "msa", label: "용역계약" },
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
        setError(body.error?.message ?? "샘플을 불러오지 못했습니다. 다시 시도해 주십시오.");
        return;
      }
      const doc = await activateDraft({ text: body.text, source: "sample", sampleId: id, warnings: [] });
      router.push(`/screen?doc=${doc}`);
    } catch {
      setError("샘플을 불러오지 못했습니다. 다시 시도해 주십시오.");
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
        setError(body.error?.message ?? "파일을 읽지 못했습니다. 본문을 붙여 넣어 주십시오.");
        return;
      }
      setText(body.text);
      setSource(body.source ?? "txt");
      setWarnings(body.warnings ?? []);
    } catch {
      setError("파일을 읽지 못했습니다. 본문을 붙여 넣어 주십시오.");
    } finally {
      setBusy(false);
    }
  }

  async function goScreen() {
    if (!consent) {
      setError("문서 확인 항목에 동의해 주십시오.");
      return;
    }
    if (text.trim().length < MIN_CHARS) {
      setError("본문은 80자 이상 입력해 주십시오.");
      return;
    }
    if (text.length > 12000) {
      setError("본문은 12,000자 이하로 입력해 주십시오.");
      return;
    }
    const doc = await activateDraft({ text, source, warnings });
    router.push(`/screen?doc=${doc}`);
  }

  const ready = consent && text.trim().length >= MIN_CHARS && text.length <= 12000;
  const formats = status?.pdf ? "txt, md, docx, pdf" : "txt, md, docx";

  return (
    <Shell step={1}>
      <h1 className="text-[20px] font-semibold leading-7">NDA 서명 전 확인할 조항을 정리합니다</h1>

      <button
        type="button"
        disabled={busy}
        onClick={() => void openSample("toxic")}
        className={`mt-6 w-full rounded-[10px] px-4 py-3 text-sm font-semibold disabled:opacity-50 ${ready ? "border border-line bg-surface" : "bg-accent text-white"}`}
      >
        샘플 NDA로 시작
      </button>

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

      <p className="my-6 text-center text-xs text-muted">또는 문서 업로드</p>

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
          파일을 끌어다 놓거나 선택해 주십시오
          <input
            type="file"
            accept=".txt,.md,.pdf,.docx,text/plain"
            disabled={busy}
            className="sr-only"
            onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <p className="mt-2 text-xs text-muted">지원 형식: {formats}</p>
        <label className="mt-3 block text-sm">
          또는 본문 붙여 넣기
          <textarea
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSource("paste");
            }}
            rows={8}
            placeholder="NDA 본문"
            className="mt-2 w-full rounded-[6px] border border-line px-3 py-2 text-[15px] leading-[26px]"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted">{text.trim().length.toLocaleString("ko-KR")} / 12,000자</p>
      {warnings.map((warning) => (
        <p key={warning} className="mt-2 text-sm">
          {warning}
        </p>
      ))}
      {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}

      <p className="mt-5 text-xs leading-[18px] text-muted">
        입력한 본문과 파일은 검토를 위해 외부 서비스로 전송되며, 서비스 개선에 활용될 수 있습니다.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
        <span>실제 계약서나 개인정보가 포함되지 않은 문서임을 확인합니다</span>
      </label>
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => void goScreen()}
        className={`mt-4 w-full rounded-[10px] px-4 py-3 text-sm font-semibold disabled:opacity-40 ${ready ? "bg-accent text-white" : "border border-line bg-surface"}`}
      >
        {busy ? "확인 중" : "1차 검토 시작"}
      </button>
    </Shell>
  );
}
