import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import { OwnerSiteFrame } from "@/components/owner-site-frame";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/tools/cookie-convert-v2")({
  head: () => ({ meta: [
    { title: "Cookie Convert V2 — Tools Xensyisme" },
    { name: "description", content: "Akses layanan Cookie Convert V2 eksternal melalui Tools Xensyisme." },
    { property: "og:title", content: "Cookie Convert V2 — Tools Xensyisme" },
    { property: "og:description", content: "Buka situs layanan tanpa mengirim data akun dari Xensyisme." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CookieConvertV2,
});

function CookieConvertV2() {
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = content.current;
    if (!element || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: element.scrollHeight }, window.location.origin));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
    <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex min-w-0 items-center gap-3"><ArrowRightLeft className="size-6 shrink-0" /><div><h1 className="text-base font-bold">Cookie Convert V2</h1><p className="mt-1 text-xs text-muted-foreground">Convert cookie Netflix ke NFToken</p></div></div>
      <Button variant="ghost" size="icon" aria-label="Tutup Cookie Convert V2" onClick={() => {
        if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
        else window.location.assign("/");
      }}><X /></Button>
    </header>
    <OwnerSiteFrame title="Cookie Convert V2" tab="cookie" />
  </main>;
}