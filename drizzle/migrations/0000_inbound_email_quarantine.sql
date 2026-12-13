CREATE TABLE public.email_quarantine (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 provider_email_id text NOT NULL UNIQUE,
 sender_email text NOT NULL,
 subject text NOT NULL DEFAULT '',
 message text NOT NULL,
 reasons text[] NOT NULL DEFAULT '{}',
 contact_request_id uuid REFERENCES public.contact_requests(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'spam' CHECK (status IN ('spam','restored')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.email_quarantine TO authenticated;
GRANT ALL ON public.email_quarantine TO service_role;
ALTER TABLE public.email_quarantine ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read quarantined emails" ON public.email_quarantine FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins delete quarantined emails" ON public.email_quarantine FOR DELETE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.restore_quarantined_email(email_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item public.email_quarantine; contact_id uuid;
BEGIN
 IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
 SELECT * INTO item FROM public.email_quarantine WHERE id = email_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Email not found'; END IF;
 IF item.status = 'restored' THEN RETURN item.contact_request_id; END IF;
 contact_id := item.contact_request_id;
 IF contact_id IS NULL THEN
  INSERT INTO public.contact_requests(name,email,message,read) VALUES (split_part(item.sender_email,'@',1),item.sender_email,item.subject || E'\n\n' || item.message,false) RETURNING id INTO contact_id;
 ELSE
  INSERT INTO public.contact_replies(contact_request_id,message,sender) VALUES (contact_id,item.message,'prospect');
  UPDATE public.contact_requests SET read=false WHERE id=contact_id;
 END IF;
 UPDATE public.email_quarantine SET status='restored',contact_request_id=contact_id WHERE id=email_id;
 RETURN contact_id;
END; $$;
REVOKE ALL ON FUNCTION public.restore_quarantined_email(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_quarantined_email(uuid) TO authenticated;
CREATE INDEX email_quarantine_status_created_idx ON public.email_quarantine(status,created_at DESC);