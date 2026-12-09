"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DocScanArt, PasteIcon, SampleIcon, ShieldIcon, UploadIcon } from "./illustrations";
import { activateDraft } from "@/lib/client-store";
import { MIN_CHARS } from "@/lib/types";
import { visitorHeaders } from "@/lib/visitor";
import { Shell } from "./shell";

type Status = { llm: "live" | "mock"; pdf: boolean };

const OTHER_SAMPLES = [
  { id: "fair", label: "쌍방 NDA" },
  { id: "sales", label: "매매계약" },
  { id: "msa", label: "용역계약" },
] as const;

function EmailOptIn() {
  const [email, setEmail] = useState("");
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");

  async function save() {
    setState("saving");
    setMessage("");
    try {
      const response = await fetch("/api/visitor", {
        method: "POST",
        headers: { "content-type": "application/json", ...visitorHeaders() },
        body: JSON.stringify({ email, consent: agree }),
      });
      const body = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setState("error");
        setMessage(body.error?.message ?? "저장하지 못했습니다.");
        return;
      }
      setState("saved");
    } catch {
      setState("error");
      setMessage("저장하지 못했습니다.");
    }
  }

  if (state === "saved") {
    return <p className="mt-6 rounded-[14px] border border-line bg-surface p-4 text-sm">이메일을 저장했습니다. 고맙습니다.</p>;
  }
  const ok = agree && email.includes("@");
  return (
    <section className="mt-6 rounded-[14px] border border-line bg-surface p-4" aria-label="이메일 남기기">
      <p className="text-sm font-semibold">이메일 남기기 (선택)</p>
      <p className="mt-1 text-xs text-muted">새 기능 소식과 사용 의견 요청을 보내 드립니다. 남기지 않아도 모든 기능을 쓸 수 있습니다.</p>
      <div className="mt-3 flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@company.com"
          autoComplete="email"
          className="min-w-0 flex-1 rounded-[8px] border border-line px-3 py-2 text-sm"
        />
        <button type="button" disabled={!ok || state === "saving"} onClick={() => void save()} className="rounded-[8px] bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {state === "saving" ? "저장 중" : "저장"}
        </button>
      </div>
      <label className="mt-2 flex items-start gap-2 text-xs text-muted">
        <input type="checkbox" checked={agree} onChange={(event) => setAgree(event.target.checked)} className="mt-0.5" />
        <span>이메일 주소를 소식 안내 목적으로 수집·이용하는 데 동의합니다. 계약서 원문과 파일명은 이메일과 함께 저장하지 않습니다.</span>
      </label>
      {message ? <p className="mt-2 text-xs text-sig-red">{message}</p> : null}
    </section>
  );
}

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
  const [mode, setMode] = useState<"file" | "paste">("file");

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
      setMode("paste");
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
      <section className="hero-band flex items-center justify-between gap-4 rounded-[16px] border px-6 py-6">
        <div>
          <h1 className="text-[26px] font-bold leading-9 tracking-tight">NDA 서명 전 확인할 조항을 정리합니다</h1>
          <p className="mt-1 text-sm text-muted">조항별 유불리, 협상 우선순위, 수정안 3단계를 한 화면에서 봅니다.</p>
        </div>
        <DocScanArt className="hidden h-24 w-32 shrink-0 sm:block" />
      </section>

      <div className="mt-6 grid gap-2 sm:grid-cols-3" role="group" aria-label="시작 방법">
        <button type="button" disabled={busy} onClick={() => void openSample("toxic")} className="lift flex min-h-[132px] flex-col items-start gap-2 rounded-[14px] border p-4 text-left text-sm disabled:opacity-50 border-accent hero-accent text-white">
          <SampleIcon />
          <span className="text-[15px] font-semibold">샘플로 해 보기</span>
          <span className="mt-1 text-xs opacity-90">가상 NDA로 결과를 바로 봅니다.</span>
        </button>
        <button type="button" disabled={busy} onClick={() => setMode("file")} aria-pressed={mode === "file"} className={`lift flex min-h-[132px] flex-col items-start gap-2 rounded-[14px] border p-4 text-left text-sm disabled:opacity-50 bg-surface ${mode === "file" ? "border-accent" : "border-line"}`}>
          <UploadIcon />
          <span className="text-[15px] font-semibold">파일 올리기</span>
          <span className="mt-1 text-xs text-muted">{formats}</span>
        </button>
        <button type="button" disabled={busy} onClick={() => setMode("paste")} aria-pressed={mode === "paste"} className={`lift flex min-h-[132px] flex-col items-start gap-2 rounded-[14px] border p-4 text-left text-sm disabled:opacity-50 bg-surface ${mode === "paste" ? "border-accent" : "border-line"}`}>
          <PasteIcon />
          <span className="text-[15px] font-semibold">본문 붙여넣기</span>
          <span className="mt-1 text-xs text-muted">최대 12,000자</span>
        </button>
      </div>

      <p className="mt-3 text-sm">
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

      <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_200px]">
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
          className={`rounded-[14px] border bg-surface p-3 ${dragOver ? "border-accent" : "border-line"}`}
        >
          {mode === "file" ? (
            <>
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
            </>
          ) : (
        <label className="block text-sm">
          본문 붙여 넣기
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
          )}
        </div>
        <aside className="hero-soft rounded-[14px] border border-line p-4 text-xs leading-5" aria-label="개인정보 안내">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><ShieldIcon />올리기 전에</p>
          <p className="mt-1">원문과 파일명은 서버에 저장하지 않습니다.</p>
          <p className="mt-1">이메일·전화번호는 지운 뒤 올려 주십시오.</p>
          <p className="mt-1">실제 계약서 대신 가상 문서로 시험해 주십시오.</p>
        </aside>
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
      <EmailOptIn />
    </Shell>
  );
}
