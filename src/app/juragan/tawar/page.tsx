import { Suspense } from "react";
import { HagglePage } from "@/components/juragan/HagglePage";

export default function TawarPage() {
  // Reads ?place=…&item=…&side=…&qty=… in the browser.
  return (
    <Suspense>
      <HagglePage />
    </Suspense>
  );
}
