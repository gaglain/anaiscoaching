import { useEffect, useState } from "react";
import { ShieldAlert, RotateCcw, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

type QuarantinedEmail = Tables<"email_quarantine">;

export function EmailQuarantine({ onRestored }: { onRestored: () => void }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [emails, setEmails] = useState<QuarantinedEmail[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<QuarantinedEmail | null>(null);

  const loadCount = async () => {
    const { count: total } = await supabase.from("email_quarantine").select("id", { count: "exact", head: true }).eq("status", "spam");
    setCount(total || 0);
  };
  const load = async () => {
    setLoading(true);
    setFailed(false);
    const { data, error } = await supabase.from("email_quarantine").select("*").eq("status", "spam").order("created_at", { ascending: false });
    if (error) setFailed(true);
    else setEmails(data || []);
    setLoading(false);
    await loadCount();
  };
  useEffect(() => { void loadCount(); }, []);
  useEffect(() => { if (open) void load(); }, [open]);

  const restore = async (email: QuarantinedEmail) => {
    setBusy(email.id);
    const { error } = await supabase.rpc("restore_quarantined_email", { email_id: email.id });
    if (error) toast({ title: "Restauration impossible", description: "Veuillez réessayer.", variant: "destructive" });
    else {
      toast({ title: "Email restauré", description: "Le message est disponible dans les demandes de contact." });
      onRestored();
      await load();
    }
    setBusy(null);
  };
  const remove = async () => {
    if (!deleting) return;
    setBusy(deleting.id);
    const { error } = await supabase.from("email_quarantine").delete().eq("id", deleting.id).eq("status", "spam");
    if (error) toast({ title: "Suppression impossible", variant: "destructive" });
    else await load();
    setBusy(null);
    setDeleting(null);
  };
  const search = query.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const visible = emails.filter(email => `${email.sender_email} ${email.subject} ${email.message}`.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(search));

  return <>
    <Button variant="outline" onClick={() => setOpen(true)} className="shrink-0" aria-label={`Indésirables (${count})`}>
      <ShieldAlert className="h-4 w-4 sm:mr-2" />
      <span className="hidden sm:inline">Indésirables</span>
      {count > 0 && <Badge variant="secondary" className="ml-2">{count}</Badge>}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Emails indésirables</DialogTitle>
          <DialogDescription>Emails suspects isolés, sans notification. Vérifiez-les avant de les restaurer.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Rechercher dans les indésirables" placeholder="Rechercher un expéditeur ou un email…" value={query} onChange={e => setQuery(e.target.value)} />
        {loading ? <Loader2 className="h-5 w-5 animate-spin mx-auto" aria-label="Chargement" /> : failed ? <div className="space-y-2"><p className="text-sm text-destructive">Impossible de charger les emails.</p><Button variant="outline" onClick={() => void load()}>Réessayer</Button></div> : visible.length === 0 ? <p className="text-sm text-muted-foreground py-6 text-center">{query ? "Aucun résultat." : "Aucun email indésirable."}</p> : <div className="space-y-3">
          {visible.map(email => <article key={email.id} className="rounded-md border border-border p-3 space-y-2 min-w-0">
            <h3 className="font-medium break-words">{email.subject || "Sans objet"}</h3>
            <p className="text-xs text-muted-foreground break-all">{email.sender_email} · {new Date(email.created_at).toLocaleString("fr-FR")}</p>
            <ul className="text-xs text-destructive list-disc pl-4">{email.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
            <p className="text-sm whitespace-pre-wrap break-words max-h-48 overflow-y-auto">{email.message}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void restore(email)}><RotateCcw className="h-4 w-4 mr-2" />Ce n’est pas un spam</Button>
              <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setDeleting(email)}><Trash2 className="h-4 w-4 mr-2" />Supprimer</Button>
            </div>
          </article>)}
        </div>}
      </DialogContent>
    </Dialog>
    <AlertDialog open={deleting !== null} onOpenChange={isOpen => { if (!isOpen) setDeleting(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Supprimer cet email ?</AlertDialogTitle><AlertDialogDescription>Cette suppression est définitive.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={() => void remove()}>Supprimer</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}