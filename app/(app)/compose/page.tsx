import { Suspense } from "react";
import { Composer } from "./Composer";

export default function ComposePage() {
  return (
    <Suspense fallback={null}>
      <Composer />
    </Suspense>
  );
}
