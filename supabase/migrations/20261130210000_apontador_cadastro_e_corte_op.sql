-- 1) Cadastro completo de empresas e usuários
-- 2) Corte simples por OP: cliente, quantidade total, etiqueta única do corte
-- 3) Bloqueio: nenhuma operação recebe mais peças do que o cortado

ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS razao_social text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS responsavel text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS telefone text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS cidade text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS uf text;
ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS observacoes text;
ALTER TABLE public.apontador_acessos ADD COLUMN IF NOT EXISTS telefone text;
ALTER TABLE public.apontador_acessos ADD COLUMN IF NOT EXISTS cargo text;

CREATE OR REPLACE FUNCTION public.apontador_empresa_salvar(p_dados jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_id bigint := nullif(p_dados->>'id','')::bigint; v_lim int;
  f_txt text[] := ARRAY['razaoSocial','responsavel','telefone','email','cidade','uf','observacoes'];
BEGIN
  IF NOT public.apontador_dono_plataforma() THEN RAISE EXCEPTION 'Somente a FACSIM gerencia empresas.' USING ERRCODE='42501'; END IF;
  IF p_dados ? 'limite' THEN
    v_lim := nullif(btrim(p_dados->>'limite'),'')::numeric::int;
    IF v_lim IS NOT NULL AND v_lim < 1 THEN RAISE EXCEPTION 'O limite de acessos precisa ser de pelo menos 1.'; END IF;
  END IF;
  IF p_dados ? 'uf' AND length(btrim(coalesce(p_dados->>'uf',''))) NOT IN (0,2) THEN RAISE EXCEPTION 'A UF tem 2 letras (ex.: SP).'; END IF;
  IF v_id IS NULL THEN
    IF length(btrim(coalesce(p_dados->>'nome',''))) = 0 THEN RAISE EXCEPTION 'Informe o nome da empresa.'; END IF;
    INSERT INTO public.empresas (nome, documento, limite_usuarios, razao_social, responsavel, telefone, email, cidade, uf, observacoes)
    VALUES (btrim(p_dados->>'nome'), nullif(btrim(p_dados->>'documento'),''), v_lim,
            nullif(btrim(p_dados->>'razaoSocial'),''), nullif(btrim(p_dados->>'responsavel'),''), nullif(btrim(p_dados->>'telefone'),''),
            nullif(lower(btrim(p_dados->>'email')),''), nullif(btrim(p_dados->>'cidade'),''), nullif(upper(btrim(p_dados->>'uf')),''),
            nullif(btrim(p_dados->>'observacoes'),''))
    RETURNING id INTO v_id;
    PERFORM public.apontador_empresa_semear(v_id);
  ELSE
    IF (SELECT plataforma FROM public.empresas WHERE id=v_id) AND (p_dados->>'ativo')::boolean IS FALSE THEN
      RAISE EXCEPTION 'A empresa da plataforma não pode ser bloqueada.';
    END IF;
    IF v_lim IS NOT NULL AND v_lim < (SELECT count(*) FROM public.apontador_acessos WHERE empresa_id=v_id AND ativo) THEN
      RAISE EXCEPTION 'A empresa já tem % acessos ativos. Bloqueie alguns antes de reduzir o limite para %.', (SELECT count(*) FROM public.apontador_acessos WHERE empresa_id=v_id AND ativo), v_lim;
    END IF;
    UPDATE public.empresas SET nome=coalesce(nullif(btrim(p_dados->>'nome'),''),nome),
           documento=CASE WHEN p_dados ? 'documento' THEN nullif(btrim(p_dados->>'documento'),'') ELSE documento END,
           limite_usuarios=CASE WHEN p_dados ? 'limite' THEN v_lim ELSE limite_usuarios END,
           razao_social=CASE WHEN p_dados ? 'razaoSocial' THEN nullif(btrim(p_dados->>'razaoSocial'),'') ELSE razao_social END,
           responsavel=CASE WHEN p_dados ? 'responsavel' THEN nullif(btrim(p_dados->>'responsavel'),'') ELSE responsavel END,
           telefone=CASE WHEN p_dados ? 'telefone' THEN nullif(btrim(p_dados->>'telefone'),'') ELSE telefone END,
           email=CASE WHEN p_dados ? 'email' THEN nullif(lower(btrim(p_dados->>'email')),'') ELSE email END,
           cidade=CASE WHEN p_dados ? 'cidade' THEN nullif(btrim(p_dados->>'cidade'),'') ELSE cidade END,
           uf=CASE WHEN p_dados ? 'uf' THEN nullif(upper(btrim(p_dados->>'uf')),'') ELSE uf END,
           observacoes=CASE WHEN p_dados ? 'observacoes' THEN nullif(btrim(p_dados->>'observacoes'),'') ELSE observacoes END,
           ativo=coalesce((p_dados->>'ativo')::boolean, ativo)
     WHERE id=v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Empresa não encontrada.'; END IF;
  END IF;
  RETURN jsonb_build_object('ok',true,'id',v_id::text);
END $function$;

-- usuário: + telefone e cargo
DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_acesso_salvar(jsonb)'::regprocedure);
  IF position('cargo' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$     nome = CASE WHEN p_dados ? 'nome' THEN nullif(btrim(p_dados->>'nome'),'') ELSE nome END,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'nome não encontrado em acesso_salvar'; END IF;
  EXECUTE replace(v_def, v_o, v_o || $n$
     telefone = CASE WHEN p_dados ? 'telefone' THEN nullif(btrim(p_dados->>'telefone'),'') ELSE telefone END,
     cargo = CASE WHEN p_dados ? 'cargo' THEN nullif(btrim(p_dados->>'cargo'),'') ELSE cargo END,$n$);
END $mig$;

DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_acessos_listar()'::regprocedure);
  IF position('razaoSocial' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$'plataforma',e.plataforma,'limite',e.limite_usuarios,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'empresa não encontrada em acessos_listar'; END IF;
  v_def := replace(v_def, v_o, v_o || $n$'razaoSocial',e.razao_social,'responsavel',e.responsavel,'telefone',e.telefone,'email',e.email,'cidade',e.cidade,'uf',e.uf,'observacoes',e.observacoes,$n$);
  v_o := $o$jsonb_build_object('email',a.email,'nome',a.nome,'perfil',a.perfil,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'usuario não encontrado em acessos_listar'; END IF;
  v_def := replace(v_def, v_o, v_o || $n$'telefone',a.telefone,'cargo',a.cargo,$n$);
  EXECUTE v_def;
END $mig$;

-- Corte por OP --------------------------------------------------------------------------
ALTER TABLE "APONTADOR DE PRODUÇÃO".cortes ADD COLUMN IF NOT EXISTS cliente text;
CREATE INDEX IF NOT EXISTS cortes_op_idx ON "APONTADOR DE PRODUÇÃO".cortes(empresa_id, upper(btrim(op)));

DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_corte(text,jsonb)'::regprocedure);
  IF position('cliente' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$INSERT INTO "APONTADOR DE PRODUÇÃO".cortes(empresa_id, mes, sequencia, numero, op, produto_id, data_corte, quantidade, observacao, criado_por)
    VALUES (v_emp, v_mes, v_seq, v_num, btrim(p_dados->>'op'), v_prod, v_data, v_total,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'insert cortes não encontrado'; END IF;
  v_def := replace(v_def, v_o, $n$INSERT INTO "APONTADOR DE PRODUÇÃO".cortes(empresa_id, mes, sequencia, numero, op, produto_id, data_corte, quantidade, cliente, observacao, criado_por)
    VALUES (v_emp, v_mes, v_seq, v_num, btrim(p_dados->>'op'), v_prod, v_data, v_total, nullif(btrim(coalesce(p_dados->>'cliente','')),''),$n$);
  -- corte de um volume só: a etiqueta é o próprio número do lote
  v_o := $o$VALUES (v_emp, v_id, v_n, (x #>> '{}')::integer, v_num || '-V' || v_n);$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'insert volumes não encontrado'; END IF;
  v_def := replace(v_def, v_o, $n$VALUES (v_emp, v_id, v_n, (x #>> '{}')::integer, CASE WHEN jsonb_array_length(p_dados->'volumes') = 1 THEN v_num ELSE v_num || '-V' || v_n END);$n$);
  v_o := $o$      op = coalesce(nullif(btrim(coalesce(p_dados->>'op','')),''), op),$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'editar op não encontrado'; END IF;
  v_def := replace(v_def, v_o, v_o || $n$
      cliente = CASE WHEN p_dados ? 'cliente' THEN nullif(btrim(coalesce(p_dados->>'cliente','')),'') ELSE cliente END,$n$);
  -- ao reduzir a quantidade, não pode ficar abaixo do que já foi baixado
  v_o := $o$    RETURN jsonb_build_object('ok', true, 'id', v_id::text);
  END IF;
  IF p_acao = 'excluir' THEN$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'retorno editar não encontrado'; END IF;
  v_def := replace(v_def, v_o, $n$    PERFORM "APONTADOR DE PRODUÇÃO".corte_checar_excesso(v.id, NULL) FROM "APONTADOR DE PRODUÇÃO".corte_volumes v WHERE v.corte_id = v_id;
$n$ || v_o);
  EXECUTE v_def;
END $mig$;

-- Verifica se alguma operação passou do cortado num volume ------------------------------
CREATE OR REPLACE FUNCTION "APONTADOR DE PRODUÇÃO".corte_checar_excesso(p_volume bigint, p_pp bigint)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT l.produto_processo_id pp, sum(lv.quantidade) feito, v.quantidade cortado, c.op, c.numero,
           (SELECT p.nome FROM "APONTADOR DE PRODUÇÃO".produto_processos x JOIN "APONTADOR DE PRODUÇÃO".processos p ON p.id = x.processo_id WHERE x.id = l.produto_processo_id) operacao
      FROM "APONTADOR DE PRODUÇÃO".lancamento_volumes lv
      JOIN "APONTADOR DE PRODUÇÃO"."Lançamentos" l ON l.id = lv.lancamento_id
      JOIN "APONTADOR DE PRODUÇÃO".corte_volumes v ON v.id = lv.volume_id
      JOIN "APONTADOR DE PRODUÇÃO".cortes c ON c.id = v.corte_id
     WHERE lv.volume_id = p_volume AND (p_pp IS NULL OR l.produto_processo_id = p_pp)
     GROUP BY l.produto_processo_id, v.quantidade, c.op, c.numero
  LOOP
    IF r.feito > r.cortado THEN
      RAISE EXCEPTION 'OP % (lote %): a operação % ficaria com % peças, mas o corte tem só %. Não é possível lançar mais do que foi cortado.',
        r.op, r.numero, coalesce(r.operacao,'escolhida'), r.feito, r.cortado USING ERRCODE = 'P0001';
    END IF;
  END LOOP;
END $function$;
REVOKE ALL ON FUNCTION "APONTADOR DE PRODUÇÃO".corte_checar_excesso(bigint, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION "APONTADOR DE PRODUÇÃO".corte_checar_excesso(bigint, bigint) TO authenticated;

CREATE OR REPLACE FUNCTION "APONTADOR DE PRODUÇÃO".lancamento_volumes_limite()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  PERFORM "APONTADOR DE PRODUÇÃO".corte_checar_excesso(NEW.volume_id,
    (SELECT produto_processo_id FROM "APONTADOR DE PRODUÇÃO"."Lançamentos" WHERE id = NEW.lancamento_id));
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS lancamento_volumes_limite ON "APONTADOR DE PRODUÇÃO".lancamento_volumes;
CREATE CONSTRAINT TRIGGER lancamento_volumes_limite AFTER INSERT OR UPDATE ON "APONTADOR DE PRODUÇÃO".lancamento_volumes
  DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION "APONTADOR DE PRODUÇÃO".lancamento_volumes_limite();

-- trocar a operação de um apontamento já vinculado também passa pela checagem
CREATE OR REPLACE FUNCTION "APONTADOR DE PRODUÇÃO".lancamento_troca_operacao_limite()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF NEW.produto_processo_id IS DISTINCT FROM OLD.produto_processo_id THEN
    PERFORM "APONTADOR DE PRODUÇÃO".corte_checar_excesso(lv.volume_id, NEW.produto_processo_id)
       FROM "APONTADOR DE PRODUÇÃO".lancamento_volumes lv WHERE lv.lancamento_id = NEW.id;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS lancamento_troca_operacao_limite ON "APONTADOR DE PRODUÇÃO"."Lançamentos";
CREATE TRIGGER lancamento_troca_operacao_limite AFTER UPDATE OF produto_processo_id ON "APONTADOR DE PRODUÇÃO"."Lançamentos"
  FOR EACH ROW EXECUTE FUNCTION "APONTADOR DE PRODUÇÃO".lancamento_troca_operacao_limite();

-- carga: cliente do corte
DO $mig$
DECLARE v_def text; v_o text;
BEGIN
  v_def := pg_get_functiondef('public.apontador_carregar()'::regprocedure);
  IF position('''cliente'',c.cliente' IN v_def) > 0 THEN RETURN; END IF;
  v_o := $o$jsonb_build_object('id',c.id::text,'numero',c.numero,'op',c.op,'produto',c.produto_id::text,$o$;
  IF position(v_o IN v_def) = 0 THEN RAISE EXCEPTION 'cortes não encontrado em carregar'; END IF;
  EXECUTE replace(v_def, v_o, $n$jsonb_build_object('id',c.id::text,'numero',c.numero,'op',c.op,'cliente',c.cliente,'produto',c.produto_id::text,$n$);
END $mig$;
