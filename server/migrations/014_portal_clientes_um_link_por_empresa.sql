-- Um link ativo por empresa: consolida duplicatas e impede novos.

-- 1) Para cada empresa com vários links ativos, mantém o mais recente
--    e move os arquivos dos demais para esse link; desativa os antigos.
DO $$
DECLARE
  r record;
  v_keep uuid;
BEGIN
  FOR r IN
    SELECT empresa_id
    FROM public.portal_clientes_links
    WHERE ativo = true
    GROUP BY empresa_id
    HAVING COUNT(*) > 1
  LOOP
    SELECT id INTO v_keep
    FROM public.portal_clientes_links
    WHERE empresa_id = r.empresa_id AND ativo = true
    ORDER BY created_at DESC
    LIMIT 1;

    UPDATE public.portal_clientes_arquivos a
    SET link_id = v_keep
    WHERE a.link_id IN (
      SELECT id FROM public.portal_clientes_links
      WHERE empresa_id = r.empresa_id AND ativo = true AND id <> v_keep
    );

    UPDATE public.portal_clientes_links
    SET ativo = false
    WHERE empresa_id = r.empresa_id AND ativo = true AND id <> v_keep;
  END LOOP;
END $$;

-- 2) No máximo um link ativo por empresa
CREATE UNIQUE INDEX IF NOT EXISTS portal_clientes_links_empresa_ativo_uidx
  ON public.portal_clientes_links (empresa_id)
  WHERE (ativo = true);
