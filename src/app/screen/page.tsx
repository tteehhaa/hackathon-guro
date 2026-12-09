"use client";

import dynamic from "next/dynamic";

const ScreenView = dynamic(() => import("@/components/screen-view"), {
  ssr: false,
  loading: () => <p className="px-4 py-10 text-sm text-neutral-600">규칙으로 읽고 있어요.</p>,
});

export default function ScreenPage() {
  return <ScreenView />;
}
