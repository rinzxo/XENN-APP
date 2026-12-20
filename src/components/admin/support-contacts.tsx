import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { listSupportContacts, saveSupportContacts } from "@/lib/support.functions";
import { telegramUsername, type SupportContact } from "@/lib/support-rules";
import { PageHeader, Loading, errMsg, Spin } from "./kit";

export function SupportContacts() {
  const list = useServerFn(listSupportContacts);
  const save = useServerFn(saveSupportContacts);
  const [contacts, setContacts] = useState<SupportContact[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    list()
      .then(setContacts)
      .catch((e) => setError(errMsg(e)));
  }, [list]);
  async function submit() {
    if (!contacts) return;
    const validated: SupportContact[] = [];
    for (const contact of contacts) {
      const result = telegramUsername.safeParse(contact.username);
      if (!result.success) {
        toast.error("Masukkan username Telegram yang valid untuk setiap CS.");
        return;
      }
      validated.push({ ...contact, username: result.data });
    }
    setBusy(true);
    try {
      await save({ data: validated });
      setContacts(validated);
      toast.success("Kontak CS Admin tersimpan.");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="CS Admin"
        desc="Kontak Telegram bantuan pelanggan."
        action={
          <Button
            disabled={!contacts || busy}
            onClick={() =>
              setContacts((value) => [
                ...(value ?? []),
                { id: crypto.randomUUID(), username: "", active: true },
              ])
            }
          >
            <Plus />
            Tambah CS
          </Button>
        }
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!contacts && !error ? (
        <Loading />
      ) : contacts?.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada kontak CS Admin.</p>
      ) : (
        <div className="space-y-3">
          {contacts?.map((contact, index) => (
            <div
              key={contact.id}
              className="flex flex-wrap items-end gap-4 rounded-lg border border-border bg-card p-4"
            >
              <div className="min-w-0 flex-1">
                <label className="mb-2 block text-sm font-semibold" htmlFor={`cs-${contact.id}`}>
                  <Send className="mr-2 inline size-4" />
                  CS {index + 1}
                </label>
                <Input
                  id={`cs-${contact.id}`}
                  placeholder="@username atau https://t.me/username"
                  value={contact.username}
                  onChange={(event) =>
                    setContacts(
                      contacts.map((c) =>
                        c.id === contact.id ? { ...c, username: event.target.value } : c,
                      ),
                    )
                  }
                  disabled={busy}
                />
              </div>
              <div className="flex items-center gap-2 pb-2">
                <Switch
                  aria-label={`Aktifkan CS ${index + 1}`}
                  checked={contact.active}
                  disabled={busy}
                  onCheckedChange={(active) =>
                    setContacts(contacts.map((c) => (c.id === contact.id ? { ...c, active } : c)))
                  }
                />
                <span className="text-xs">Aktif</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                title={`Hapus CS ${index + 1}`}
                aria-label={`Hapus CS ${index + 1}`}
                disabled={busy}
                onClick={() => {
                  if (confirm(`Hapus CS ${index + 1}?`))
                    setContacts(contacts.filter((c) => c.id !== contact.id));
                }}
              >
                <Trash2 className="text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
      {contacts && (
        <Button onClick={submit} disabled={busy}>
          {busy ? <Spin /> : <Save />}
          {busy ? "Menyimpan..." : "Simpan CS Admin"}
        </Button>
      )}
    </div>
  );
}
