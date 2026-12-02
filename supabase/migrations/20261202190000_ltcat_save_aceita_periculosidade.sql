-- O wizard de Periculosidade grava via save_ltcat_documento_v2 / import_ficha,
-- mas as RPCs só aceitavam ltcat|insalubridade e rejeitavam o salvamento.

DO $$
DECLARE
  src text;
  sig regprocedure;
BEGIN
  FOR sig IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('save_ltcat_documento_v2', 'import_ficha_tecnica_resultados', 'sync_ltcat_avaliacoes')
  LOOP
    src := pg_get_functiondef(sig);
    IF src LIKE '%''periculosidade''%' THEN
      CONTINUE;
    END IF;
    IF src LIKE '%NOT IN (''ltcat'', ''insalubridade'')%' THEN
      src := replace(
        src,
        'NOT IN (''ltcat'', ''insalubridade'')',
        'NOT IN (''ltcat'', ''insalubridade'', ''periculosidade'')'
      );
      EXECUTE src;
    END IF;
  END LOOP;
END $$;
