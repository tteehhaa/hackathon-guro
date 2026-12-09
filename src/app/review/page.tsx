"use client";

import dynamic from "next/dynamic";

const ReviewView = dynamic(() => import("@/components/review-view"), {
  ssr: false,
  loading: () => <p className="px-4 py-10 text-sm text-neutral-600">결과를 열고 있어요.</p>,
});

export default function ReviewPage() {
  return <ReviewView />;
}