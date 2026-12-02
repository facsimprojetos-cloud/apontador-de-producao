-- Despesa total do mês (ponto de equilíbrio do faturamento no painel da TV)
CREATE TABLE IF NOT EXISTS "APONTADOR DE PRODUÇÃO".despesas_mensais (
  empresa_id bigint NOT NULL REFERENCES public.empresas(id) DEFAULT public.apontador_empresa_atual(),
  mes date NOT NULL CHECK (mes = date_trunc('month', mes)::date),
  valor numeric(14,2) NOT NULL CHECK (valor >= 0),
  observacao text,
  atualizado_por text,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, mes)
);
ALTER TABLE "APONTADOR DE PRODUÇÃO".despesas_mensais ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "APONTADOR DE PRODUÇÃO".despesas_mensais FROM anon, authenticated;
GRANT SELECT ON "APONTADOR DE PRODUÇÃO".despesas_mensais TO authenticated;
DROP POLICY IF EXISTS empresa_isolamento ON "APONTADOR DE PRODUÇÃO".despesas_mensais;
CREATE POLICY empresa_isolamento ON "APONTADOR DE PRODUÇÃO".despesas_mensais AS RESTRICTIVE FOR ALL TO authenticated
  USING (empresa_id = (SELECT public.apontador_empresa_atual())) WITH CHECK (empresa_id = (SELECT public.apontador_empresa_atual()));
DROP POLICY IF EXISTS apontador_ler ON "APONTADOR DE PRODUÇÃO".despesas_mensais;
CREATE POLICY apontador_ler ON "APONTADOR DE PRODUÇÃO".despesas_mensais FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.apontador_acessos a WHERE a.ativo AND a.email = lower((SELECT auth.jwt()->>'email'))));

-- só administrador grava; valor vazio apaga o mês
CREATE OR REPLACE FUNCTION public.apontador_despesa_salvar(p_mes text, p_valor text, p_obs text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_emp bigint := public.apontador_empresa_atual(); v_mes date; v_val numeric;
BEGIN
  IF v_emp IS NULL THEN RAISE EXCEPTION 'Sessão inválida. Entre novamente.' USING ERRCODE='42501'; END IF;
  IF NOT public.apontador_eh_admin() AND NOT public.apontador_dono_plataforma() THEN
    RAISE EXCEPTION 'Somente administradores informam a despesa do mês.' USING ERRCODE='42501';
  END IF;
  v_mes := date_trunc('month', (left(btrim(p_mes), 7) || '-01')::date)::date;
  v_val := nullif(replace(btrim(coalesce(p_valor,'')), ',', '.'), '')::numeric;
  IF v_val IS NULL THEN
    DELETE FROM "APONTADOR DE PRODUÇÃO".despesas_mensais WHERE empresa_id = v_emp AND mes = v_mes;
    RETURN jsonb_build_object('ok', true, 'acao', 'removido');
  END IF;
  IF v_val < 0 THEN RAISE EXCEPTION 'A despesa não pode ser negativa.'; END IF;
  INSERT INTO "APONTADOR DE PRODUÇÃO".despesas_mensais(empresa_id, mes, valor, observacao, atualizado_por)
  VALUES (v_emp, v_mes, v_val, nullif(btrim(coalesce(p_obs,'')),''), lower((SELECT auth.jwt()->>'email')))
  ON CONFLICT (empresa_id, mes) DO UPDATE SET valor = EXCLUDED.valor, observacao = EXCLUDED.observacao,
     atualizado_por = EXCLUDED.atualizado_por, atualizado_em = now();
  RETURN jsonb_build_object('ok', true, 'mes', v_mes, 'valor', v_val);
END $function$;
REVOKE ALL ON FUNCTION public.apontador_despesa_salvar(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apontador_despesa_salvar(text, text, text) TO authenticated;

-- carga: despesas dos meses
DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_carregar()'::regprocedure);
  IF position('''despesas''' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$'clientes',(SELECT$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'segmento clientes não encontrado'; END IF;
  EXECUTE replace(v_def, v_o, $n$'despesas',(SELECT coalesce(jsonb_agg(jsonb_build_object('mes',to_char(d.mes,'YYYY-MM'),'valor',d.valor,'observacao',d.observacao) ORDER BY d.mes),'[]'::jsonb)
       FROM "APONTADOR DE PRODUÇÃO".despesas_mensais d),
    $n$ || v_o);
END $mig$;
