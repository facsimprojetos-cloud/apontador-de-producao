-- Valor que o cliente paga por peça, gravado no lote (padrão vem do cadastro do cliente).
-- O faturamento é calculado na tela: cada operação apontada vale a fração do tempo dela no produto.
ALTER TABLE "APONTADOR DE PRODUÇÃO".cortes ADD COLUMN IF NOT EXISTS valor_peca numeric(12,4) CHECK (valor_peca IS NULL OR valor_peca >= 0);

-- lotes antigos herdam o valor do cliente
UPDATE "APONTADOR DE PRODUÇÃO".cortes c SET valor_peca = k.valor_peca
  FROM "APONTADOR DE PRODUÇÃO".clientes k WHERE c.cliente_id = k.id AND c.valor_peca IS NULL AND k.valor_peca IS NOT NULL;

DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_corte(text,jsonb)'::regprocedure);
  IF position('valor_peca' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$quantidade, cliente_id, prazo_entrega, nota, cliente, observacao, criado_por)$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'colunas do insert não encontradas'; END IF;
  v_def := replace(v_def, v_o, $n$quantidade, cliente_id, prazo_entrega, nota, valor_peca, cliente, observacao, criado_por)$n$);
  v_o := $o$nullif(p_dados->>'prazo','')::date, nullif(btrim(coalesce(p_dados->>'nota','')),''),$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'valores do insert não encontrados'; END IF;
  v_def := replace(v_def, v_o, v_o || $n$
            coalesce(nullif(replace(btrim(coalesce(p_dados->>'valorPeca','')),',','.'),'')::numeric,
                     (SELECT k.valor_peca FROM "APONTADOR DE PRODUÇÃO".clientes k WHERE k.id = nullif(p_dados->>'clienteId','')::bigint AND k.empresa_id = v_emp)),$n$);
  EXECUTE v_def;
END $mig$;

DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_cliente(text,jsonb)'::regprocedure);
  IF position('valorPeca'' THEN UPDATE' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$    IF p_dados ? 'nota' THEN$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'lote/nota não encontrado'; END IF;
  v_def := replace(v_def, v_o, $n$    IF p_dados ? 'valorPeca' THEN
      IF nullif(replace(btrim(coalesce(p_dados->>'valorPeca','')),',','.'),'')::numeric < 0 THEN RAISE EXCEPTION 'O valor por peça não pode ser negativo.'; END IF;
      UPDATE "APONTADOR DE PRODUÇÃO".cortes SET valor_peca = nullif(replace(btrim(coalesce(p_dados->>'valorPeca','')),',','.'),'')::numeric WHERE id = v_id;
    END IF;
$n$ || v_o);
  EXECUTE v_def;
END $mig$;

DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_carregar()'::regprocedure);
  IF position('''valorPeca'',c.valor_peca' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$'nota',c.nota,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'nota do lote não encontrada em carregar'; END IF;
  EXECUTE replace(v_def, v_o, $n$'nota',c.nota,'valorPeca',c.valor_peca,$n$);
END $mig$;
