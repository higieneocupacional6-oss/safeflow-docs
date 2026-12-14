-- Alinha exclusão de empresas com insert/update: qualquer usuário autenticado
-- pode excluir (antes só admin — exclusão falhava em silêncio no front).
DROP POLICY IF EXISTS "Admins can delete empresas" ON public.empresas;
DROP POLICY IF EXISTS "Authenticated can delete empresas" ON public.empresas;

CREATE POLICY "Authenticated can delete empresas"
  ON public.empresas
  FOR DELETE
  TO authenticated
  USING (true);
