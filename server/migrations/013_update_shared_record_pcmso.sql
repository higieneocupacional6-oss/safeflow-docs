-- Instala update_shared_record no segcrm (Express) e garante bump de row_version no PCMSO.
-- Sem isso, saves versionados do front falham com 501 ou não detectam edição concorrente.

CREATE OR REPLACE FUNCTION public.update_shared_record(
  _table_name text,
  _record_id uuid,
  _expected_version bigint,
  _patch jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
  v_set text := '';
  v_col record;
  v_expr text;
  v_cast text;
  v_nullish boolean;
BEGIN
  IF COALESCE(app.current_user_id(), auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória' USING ERRCODE = '42501';
  END IF;

  IF _table_name NOT IN (
    'empresas','contratos','setores','funcoes','riscos','documentos',
    'aet_documentos','aep_documentos','pcmso_documentos',
    'tecnicas_amostragem','unidades','equipamentos_ho','equipamentos_ho_registros',
    'epi_epc','pareceres_tecnicos','treinamentos_cadastro','exames_cadastro','responsaveis'
  ) THEN
    RAISE EXCEPTION 'Tabela não permitida';
  END IF;

  IF _patch ?| ARRAY['id','row_version','last_modified_by','created_at','updated_at'] THEN
    RAISE EXCEPTION 'Campos de controle não podem ser alterados';
  END IF;

  FOR v_col IN
    SELECT a.attname AS column_name,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
           a.attnotnull AS not_null,
           t.typcategory AS category
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_type t ON t.oid = a.atttypid
     WHERE n.nspname = 'public'
       AND c.relname = _table_name
       AND a.attnum > 0
       AND NOT a.attisdropped
       AND a.attname IN (SELECT jsonb_object_keys(_patch))
       AND a.attname NOT IN ('id','row_version','last_modified_by','created_at','updated_at')
  LOOP
    v_nullish := jsonb_typeof(_patch -> v_col.column_name) = 'null'
      OR (
        jsonb_typeof(_patch -> v_col.column_name) = 'string'
        AND btrim(_patch ->> v_col.column_name) = ''
        AND v_col.category <> 'S'
      );
    IF v_nullish AND v_col.not_null THEN
      RAISE EXCEPTION 'O campo obrigatório "%" não pode ser nulo', v_col.column_name
        USING ERRCODE = '23502';
    END IF;

    v_cast := regexp_replace(v_col.data_type, '\(.*\)$', '');

    IF v_col.category = 'A' THEN
      v_expr := format(
        '(CASE WHEN jsonb_typeof($3 -> %1$L) = ''null'' THEN NULL WHEN jsonb_typeof($3 -> %1$L) <> ''array'' THEN NULL ELSE COALESCE((SELECT array_agg(value) FROM jsonb_array_elements_text($3 -> %1$L)), ARRAY[]::text[]) END)::%2$s',
        v_col.column_name,
        v_col.data_type
      );
    ELSIF v_col.data_type IN ('jsonb', 'json') THEN
      v_expr := format(
        'CASE WHEN jsonb_typeof($3 -> %1$L) = ''null'' THEN NULL ELSE $3 -> %1$L END',
        v_col.column_name
      );
    ELSIF v_col.category IN ('N', 'B', 'D') OR v_col.data_type = 'uuid' THEN
      v_expr := format(
        'NULLIF($3 ->> %1$L, '''')::%2$s',
        v_col.column_name,
        v_cast
      );
    ELSE
      v_expr := format(
        'CASE WHEN jsonb_typeof($3 -> %1$L) = ''null'' THEN NULL ELSE $3 ->> %1$L END',
        v_col.column_name
      );
    END IF;

    v_set := v_set || CASE WHEN v_set = '' THEN '' ELSE ', ' END || format('%I = %s', v_col.column_name, v_expr);
  END LOOP;

  IF v_set = '' THEN
    RAISE EXCEPTION 'Nenhum campo válido para atualizar';
  END IF;

  -- last_modified_by: o trigger track_shared_change (quando existir) também preenche;
  -- row_version sobe no trigger OU, se não houver trigger, no SET abaixo.
  IF EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = _table_name
      AND t.tgname = 'trg_track_shared_change' AND NOT t.tgisinternal
  ) THEN
    v_set := v_set || ', last_modified_by = COALESCE(app.current_user_id(), auth.uid())';
  ELSE
    v_set := v_set || ', row_version = row_version + 1, last_modified_by = COALESCE(app.current_user_id(), auth.uid())';
  END IF;

  EXECUTE format(
    'UPDATE public.%I SET %s WHERE id = $1 AND row_version = $2 RETURNING to_jsonb(%I.*)',
    _table_name,
    v_set,
    _table_name
  ) INTO v_result USING _record_id, _expected_version, _patch;

  IF v_result IS NULL THEN
    EXECUTE format('SELECT to_jsonb(t.*) FROM public.%I t WHERE id = $1', _table_name)
      INTO v_result USING _record_id;
    RETURN jsonb_build_object('ok', false, 'conflict', true, 'current', v_result);
  END IF;

  RETURN jsonb_build_object('ok', true, 'conflict', false, 'record', v_result);
END;
$$;

REVOKE ALL ON FUNCTION public.update_shared_record(text, uuid, bigint, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_shared_record(text, uuid, bigint, jsonb) TO PUBLIC;

-- Garante row_version no PCMSO (idempotente)
ALTER TABLE public.pcmso_documentos
  ADD COLUMN IF NOT EXISTS row_version bigint NOT NULL DEFAULT 1;
ALTER TABLE public.pcmso_documentos
  ADD COLUMN IF NOT EXISTS last_modified_by uuid;

-- Trigger de auditoria/versionamento nas tabelas compartilhadas principais (idempotente)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'empresas','contratos','setores','funcoes','riscos','documentos',
    'aet_documentos','aep_documentos','pcmso_documentos'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_track_shared_change ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_track_shared_change
         BEFORE INSERT OR UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.track_shared_change()',
      t
    );
  END LOOP;
END $$;
