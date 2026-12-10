import { Suspense } from "react";
import { PostDetail } from "./PostDetail";

export default function PostDetailPage() {
  return (
    <Suspense fallback={null}>
      <PostDetail />
    </Suspense>
  );
}
