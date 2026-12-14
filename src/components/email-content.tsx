import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { prepareEmail } from "@/lib/email-links";

export function EmailContent({ html }: { html: string }) {
  const [content, setContent] = useState<ReturnType<typeof prepareEmail> | null>(null);
  useEffect(() => { setContent(prepareEmail(html)); }, [html]);
  if (!content) return <p className="text-xs text-muted-foreground">Memuat isi email...</p>;
  return <>
    <iframe title="Isi email" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
      srcDoc={content.html} className="h-[480px] w-full rounded-md border border-input bg-card" />
    {content.links.length > 0 && <div aria-label="Tautan email" className="space-y-2">
      <p className="text-xs text-muted-foreground">Buka tautan di browser atau aplikasi tujuan:</p>
      {content.links.map(({ url, label }) => <Button key={url} variant="outline" className="h-auto w-full justify-start whitespace-normal py-3 text-left" asChild>
        <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><ExternalLink className="shrink-0" />{label}</a>
      </Button>)}
    </div>}
  </>;
}