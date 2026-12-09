"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveDraft } from "@/lib/client-store";
import { MIN_CHARS } from "@/lib/types";
import { Shell } from "./shell";

type Status = { llm: "live" | "mock"; pdf: boolean };

const SAMPLES = [
  { id: "toxic", label: "(가상) 확인할 조항이 많은 NDA", primary: true },
  { id: "fair", label: "(가상) 공정한 쌍방 NDA", primary: false },
  { id: "sales", label: "(가상) 매매계약 예시", primary: false },
  { id: "msa", label: "(가상) 용역계약 예시", primary: false },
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
      saveDraft({ text: body.text, source: "sample", sampleId: id, warnings: [] });
      router.push("/screen");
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
      const body = (await response.json()) as {
        text?: string;
        source?: string;
        warnings?: string[];
        error?: { message: string };
      };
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

  function goScreen() {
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
    saveDraft({ text, source, warnings });
    router.push("/screen");
  }

  const pdfNote = status?.pdf ? "PDF는 AI가 옮겨 적습니다." : "PDF는 지금 읽을 수 없어요. 글을 붙여 넣어 주세요.";

  return (
    <Shell step={1}>
      <h1 className="text-2xl font-semibold tracking-tight">받은 NDA, 먼저 어디를 볼까요</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        (가상) 연습용 문서만 사용합니다. 실제 계약서와 개인정보는 올리지 마세요.
      </p>

      <button
        type="button"
        disabled={busy}
        onClick={() => void openSample("toxic")}
        className="mt-6 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        샘플로 30초 체험
      </button>
      <p className="mt-2 text-xs text-muted">가상 샘플이라 동의 없이 1차 판단까지 갑니다.</p>

      <div className="mt-4 grid gap-2">
        {SAMPLES.filter((sample) => !sample.primary).map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={busy}
            onClick={() => void openSample(sample.id)}
            className="rounded-xl border border-line bg-card px-3 py-2 text-left text-sm disabled:opacity-50"
          >
            {sample.label}
          </button>
        ))}
      </div>

      <div className="my-6 h-px bg-line" />

      <div className="block text-sm font-medium">
        파일
        <label className="mt-2 flex cursor-pointer items-center justify-center rounded-xl border border-line bg-card px-3 py-3 text-sm font-normal">
          파일 선택
          <input
            type="file"
            accept=".txt,.md,.pdf,.docx,text/plain"
            disabled={busy}
            className="sr-only"
            onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-muted">txt, md, docx. {pdfNote} 모드: {status?.llm === "live" ? "AI 검토" : "모의 모드"}</p>

      <label className="mt-4 block text-sm font-medium">
        또는 붙여넣기
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setSource("paste");
          }}
          rows={8}
          placeholder="(가상) NDA 본문"
          className="mt-2 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm leading-6"
        />
      </label>
      <p className="mt-1 text-xs text-muted">{text.trim().length.toLocaleString("ko-KR")}자 · 80자 이상, 12,000자 이하</p>
      {warnings.map((warning) => (
        <p key={warning} className="mt-2 text-sm text-sig-yellow">
          {warning}
          {source === "pdf-ai" ? " AI가 PDF에서 옮겨 적은 글 — 사람 확인 전" : ""}
        </p>
      ))}
      {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}

      <div className="mt-5 rounded-xl border border-line bg-card p-3 text-sm leading-6">
        <p className="font-medium">저장 안 함</p>
        <p className="font-medium">회사명 가림</p>
        <p className="font-medium">무료 AI 사용(가상 문서만)</p>
        <p className="mt-2 text-xs text-muted">
          붙여 넣은 글과 파일은 검토를 위해 외부 AI 서비스로 전송될 수 있습니다. 무료 등급에서는 입력과 출력이 제품 개선에 쓰일 수 있습니다.
        </p>
        <label className="mt-3 flex items-start gap-2">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
          <span>가상 또는 공개 문서만 올립니다</span>
        </label>
      </div>

      <button
        type="button"
        disabled={busy || !consent || text.trim().length < MIN_CHARS}
        onClick={goScreen}
        className="mt-4 w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
      >
        {busy ? "읽는 중" : "1차 확인하기"}
      </button>
    </Shell>
  );
}
