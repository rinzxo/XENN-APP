import { useEffect, useRef, useState } from "react";
import { MousePointerClick, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SUNTIK_ORIGIN } from "@/lib/suntik-xen";

/*
 * Shows only one feature of the owner's site inside Xensyisme. The site is cross-origin, so it is laid out at a
 * fixed width, scaled to fit, and cropped: the site's header and tab bar stay hidden. Its hue is shifted so its red
 * accent reads as Xensyisme mint. Every feature starts cropped. A tap inside the same frame expands the feature
 * without reloading it; cross-origin popup dismissal remains controlled by the owner's site.
 */
const SITE_W = 380;
const TAB_TOP = 86, TAB_H = 48, CONTENT_TOP = 146, FRAME_H = 980;
const TABS = { auto: { left: 12, label: "Auto Generator" }, cookie: { left: 131, label: "Cookie Converter" }, smm: { left: 249, label: "SMM Gratis" } } as const;
const TAB_W = 119;

export function OwnerSiteFrame({ title, tab }: { title: string; tab: keyof typeof TABS }) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(SITE_W);
  const [ready, setReady] = useState(false);
  const [key, setKey] = useState(0);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || SITE_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Focus changes on pointer-down; keep the target stationary until the tap finishes.
    const onBlur = () => { timer = setTimeout(() => { if (document.activeElement === frame.current) setReady(true); }, 250); };
    window.addEventListener("blur", onBlur);
    return () => { window.removeEventListener("blur", onBlur); clearTimeout(timer); };
  }, [ready, key]);

  const scale = Math.min(1.2, width / SITE_W);
  const t = TABS[tab];
  const viewport = ready
    ? { w: SITE_W, h: FRAME_H - CONTENT_TOP - 40, x: 0, y: CONTENT_TOP }
    : tab === "auto"
    ? { w: SITE_W, h: 155, x: 0, y: CONTENT_TOP }
    : { w: TAB_W, h: TAB_H, x: t.left, y: TAB_TOP };

  return (
    <section ref={wrap} className="w-full" aria-label={title}>
      {!ready && <div className="mb-3 flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs leading-5">
        <MousePointerClick className="size-4 shrink-0 text-primary" /><span>{tab === "auto" ? "Ketuk sekali area di bawah untuk membuka tampilan penuh." : <>Ketuk tombol <b>{t.label}</b> sekali untuk membuka tampilan penuh.</>}</span>
      </div>}
      <div className={ready ? "overflow-hidden rounded-xl border border-border bg-background" : "mx-auto overflow-hidden rounded-xl ring-2 ring-primary/60"}
        style={{ width: viewport.w * scale, height: viewport.h * scale, position: "relative" }}>
        <iframe
          key={key}
          ref={frame}
          title={title}
          src={`${SUNTIK_ORIGIN}/`}
          scrolling={ready ? "yes" : "no"}
          style={{ position: "absolute", left: -viewport.x * scale, top: -viewport.y * scale, width: SITE_W, height: FRAME_H, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0, filter: "hue-rotate(163deg) saturate(0.85)", background: "transparent" }}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          allow="clipboard-write"
          referrerPolicy="no-referrer"
        />
      </div>
      {ready && <Button variant="ghost" size="sm" className="mt-2 w-full text-xs text-muted-foreground" onClick={() => { setReady(false); setKey((k) => k + 1); }}>
        <RotateCcw />Muat ulang {t.label}
      </Button>}
      <aside className="mt-4 space-y-2 rounded-lg border border-border p-3">
        <p className="text-xs leading-5 text-muted-foreground">Jika tampilan atau verifikasi situs asal gagal, coba buka di tab terpisah. Pesanan belum dinyatakan berhasil; jangan kirim ulang jika statusnya belum jelas.</p>
        <Button asChild variant="outline" className="w-full"><a href={SUNTIK_ORIGIN} target="_blank" rel="noopener noreferrer">Buka {title === "Suntik Xen" ? "Suntik" : title} di situs asal</a></Button>
      </aside>
    </section>
  );
}
