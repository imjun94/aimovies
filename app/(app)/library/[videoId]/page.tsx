import { Suspense } from "react";
import { VideoDetail } from "./VideoDetail";

export default function VideoDetailPage() {
  return (
    <Suspense fallback={null}>
      <VideoDetail />
    </Suspense>
  );
}
