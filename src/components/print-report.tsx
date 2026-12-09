import { shownFields } from "@/lib/review/level";
import { PURPOSE_LABEL, ROLE_LABEL, type Color, type Finding, type Purpose, type ReviewChunk, type Role, type Summary } from "@/lib/types";

const SHORT: Record<Color, string> = { red: "위험", yellow: "주의", green: "양호", review: "판단 보류" };

export function PrintReport({
  text,
  chunks,
  findings,
  role,
  purpose,
  summary,
  rulesVersion,
  promptVersion,
}: {
  text: string;
  chunks: ReviewChunk[];
  findings: Finding[];
  role: Role;
  purpose: Purpose;
  summary: Summary;
  rulesVersion: string;
  promptVersion: string;
}) {
  const dated = new Date().toLocaleDateString("ko-KR");
  const byId = new Map(findings.map((finding) => [finding.clause_id, finding]));
  const first = chunks[0]?.start ?? text.length;
  const blocks: { key: string; body: string; finding?: Finding }[] = [];
  if (first > 0 && text.slice(0, first).trim()) blocks.push({ key: "preamble", body: text.slice(0, first).trim() });
  for (const chunk of chunks) {
    blocks.push({ key: String(chunk.id), body: text.slice(chunk.start, chunk.end), finding: byId.get(chunk.id) });
  }
  return (
    <article className="print-doc">
      <header className="print-head">
        <p className="print-brand">NDA Brief</p>
        <p>
          {dated} · {ROLE_LABEL[role]} · {PURPOSE_LABEL[purpose]}
        </p>
        <p>
          위험 {summary.red} · 주의 {summary.yellow} · 양호 {summary.green} · 판단 보류 {summary.review}
        </p>
      </header>
      {blocks.map((block) => {
        const finding = block.finding;
        const tone = finding?.color;
        const shown = finding ? shownFields(finding) : null;
        const quote = finding?.quote ?? "";
        const at = quote ? block.body.indexOf(quote) : -1;
        return (
          <section key={block.key} className={`print-clause ${tone ? `print-${tone}` : ""}`}>
            {tone ? <p className="print-level">[{SHORT[tone]}]</p> : null}
            <p className="print-body">
              {at >= 0 ? (
                <>
                  {block.body.slice(0, at)}
                  <span className="print-quote">{block.body.slice(at, at + quote.length)}</span>
                  {block.body.slice(at + quote.length)}
                </>
              ) : (
                block.body
              )}
            </p>
            {finding && shown ? (
              <>
                <p className="print-note">조항 요약: {finding.reason}</p>
                {shown.checks.length > 0 ? (
                  <>
                    <p className="print-note">확인할 부분:</p>
                    <ul className="print-checks">
                      {shown.checks.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </>
                ) : null}
                {shown.suggestion ? <p className="print-note">수정 예시: {shown.suggestion}</p> : null}
              </>
            ) : null}
          </section>
        );
      })}
      <footer className="print-foot">
        <p>법률 자문이 아닌 검토 보조 · AI 초안 — 사람 확인 전</p>
        <p>규칙 {rulesVersion} · 프롬프트 {promptVersion}</p>
      </footer>
    </article>
  );
}
