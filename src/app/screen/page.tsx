"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const ScreenView = dynamic(() => import("@/components/screen-view"), {
  ssr: false,
  loading: () => <p className="px-4 py-10 text-sm text-neutral-600">규칙으로 읽고 있어요.</p>,
});

function KeyedScreen() {
  const doc = useSearchParams().get("doc") ?? "";
  return <ScreenView key={doc || "none"} docId={doc} />;
}

export default function ScreenPage() {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-sm text-neutral-600">규칙으로 읽고 있어요.</p>}>
      <KeyedScreen />
    </Suspense>
  );
}
