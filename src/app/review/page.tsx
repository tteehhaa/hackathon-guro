"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const ReviewView = dynamic(() => import("@/components/review-view"), {
  ssr: false,
  loading: () => <p className="px-4 py-10 text-sm text-neutral-600">결과를 불러오고 있습니다.</p>,
});

function KeyedReview() {
  const doc = useSearchParams().get("doc") ?? "";
  return <ReviewView key={doc || "none"} docId={doc} />;
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<p className="px-4 py-10 text-sm text-neutral-600">결과를 불러오고 있습니다.</p>}>
      <KeyedReview />
    </Suspense>
  );
}
