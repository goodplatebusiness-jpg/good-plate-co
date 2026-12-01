-- Enforce database-level append-only immutability on WhatsAppConsentEvent
CREATE OR REPLACE FUNCTION public.prevent_whatsapp_consent_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'WhatsAppConsentEvent records are append-only and cannot be %',
    CASE
      WHEN TG_OP = 'UPDATE' THEN 'updated'
      WHEN TG_OP = 'DELETE' THEN 'deleted'
      WHEN TG_OP = 'TRUNCATE' THEN 'truncated'
      ELSE LOWER(TG_OP)
    END
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_whatsapp_consent_event_immutable
BEFORE UPDATE OR DELETE ON public."WhatsAppConsentEvent"
FOR EACH ROW
EXECUTE FUNCTION public.prevent_whatsapp_consent_event_mutation();

CREATE TRIGGER trg_whatsapp_consent_event_no_truncate
BEFORE TRUNCATE ON public."WhatsAppConsentEvent"
FOR EACH STATEMENT
EXECUTE FUNCTION public.prevent_whatsapp_consent_event_mutation();
