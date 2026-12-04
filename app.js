/* FACSIM Apontador — interface conectada ao Supabase Auth e funções RPC protegidas por RLS. */
(() => {
'use strict';
const NAMES = {corte:'Lotes recebidos',tv:'Painel para TV',bonificacao:'Bonificação',lancamentos:'Apontamentos',funcionarios:'Funcionários',estrutura:'Estrutura da fábrica',produtos:'Produtos e operações',niveis:'Níveis e tempos',config:'Configurações',acessos:'Gestão de acessos',importar:'Importar planilha'};
/* Sub-abas exibidas no cabeçalho de cada página. */
const SUBS = {
 lancamentos:[['novo','Apontar'],['historico','Histórico'],['ausencias','Ausências'],['horarios','Horários e jornada']],
 bonificacao:[['mes','Fechamento do mês'],['faltas','Faltas'],['salarios','Salários'],['regras','Regras']],
 produtos:[['produtos','Produtos'],['operacoes','Operações'],['tempos','Tempos por produto'],['defeitos','Defeitos de qualidade']],
 estrutura:[['setores','Setores e grupos'],['maquinas','Máquinas'],['funcoes','Funções']],
 niveis:[['tempos','Por funcionário'],['niveis','Níveis']],
 corte:[['lotes','Lotes'],['clientes','Clientes'],['faturamento','Faturamento']]
};
const sub = {corte:'lotes',acessos:'usuarios',bonificacao:'mes',produtos:'produtos',lancamentos:'novo',estrutura:'setores',niveis:'tempos'};
const $ = s => document.querySelector(s);
const byId = (collection,id) => (data[collection]||[]).find(x=>String(x.id)===String(id));
const esc = value => String(value??'').replace(/[&<>"']/g, s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const fNum = (n,d=0)=> Number(n||0).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const fDate = s => s ? String(s).slice(0,10).split('-').reverse().join('/') : '—';
const initials = s=>String(s||'').split(/\s+/).filter(Boolean).slice(0,2).map(t=>t[0]).join('').toUpperCase();
const first = s=>String(s||'').split(' ')[0];
const toMin = t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return (h||0)*60+(m||0)};
const minutesBetween=(a,b)=>{let n=toMin(b)-toMin(a); if(n<=0)n+=1440;return n};
const overlaps=(a1,a2,b1,b2)=>{const A1=toMin(a1),B1=toMin(b1);let A2=toMin(a2),B2=toMin(b2);if(A2<=A1)A2+=1440;if(B2<=B1)B2+=1440;return A1<B2&&B1<A2};
const hourLabel=(i,f)=>`${String(i).slice(0,5)}–${String(f).slice(0,5)}`;
const todayLocal=()=>{const d=new Date(),offset=d.getTimezoneOffset();return new Date(d.getTime()-offset*60000).toISOString().slice(0,10)};
const emptyFilters=()=>({inicio:'',fim:'',funcionario:'',produto:'',processo:'',setor:'',grupo:''});
function filteredRows(opts){
 return (data.lancamentos||[]).filter(l=>
  (!opts.inicio||String(l.data)>=opts.inicio)&&(!opts.fim||String(l.data)<=opts.fim)&&
  (!opts.funcionario||l.funcionario===opts.funcionario)&&(!opts.produto||l.produto===opts.produto)&&
  (!opts.processo||l.processo===opts.processo)&&(!opts.setor||l.setor===opts.setor)&&(!opts.grupo||l.grupo===opts.grupo));
}
/* Peças prontas: usa a classificação gravada no momento do apontamento (histórico preservado). */
const isFinished=(l)=>l.finalSnapshot===true;
const timeItem=(funcionario,produto,processo)=>data.tempos.find(t=>t.funcionario===funcionario&&t.produto===produto&&t.processo===processo);
const routeItem=(produto,processo)=>data.roteiro.find(r=>r.produto===produto&&r.processo===processo&&r.ativo!==false);
const empOps=f=>(f?.operacoes||[]).map(id=>data.roteiro.find(r=>r.id===id)).filter(Boolean);
const timeFor=(fid,rid)=>data.tempos.find(t=>t.funcionario===fid&&t.roteiro===rid);
const opLabel=r=>`${byId('produtos',r.produto)?.nome||'Produto'} · ${byId('processos',r.processo)?.nome||'Operação'}`;
const nivelNome=id=>byId('niveis',id)?.nome||('Nível '+id);
const routeOf=produto=>data.roteiro.filter(r=>r.produto===produto&&r.ativo!==false).sort((a,b)=>(a.etapa||0)-(b.etapa||0));
function getTime(funcionario,produto,processo){const t=timeItem(funcionario,produto,processo),r=routeItem(produto,processo);if(!r)return null;return {segundos:Number(t?.segundos??r.tempo),nivel:t?.nivel??null,fonte:t?'individual':'padrão',vinculo:t?.id??null}}
const EMPTY=()=>({setores:[],grupos:[],maquinas:[],funcoes:[],funcionarios:[],produtos:[],processos:[],roteiro:[],niveis:[],tempos:[],horarios:[],jornada:[],ausencias:[],lancamentos:[],defeitos:[],qualidade:[]});
let data=EMPTY();
let authenticated=false;
let authorizedEmail='';
const $main=$('#content');let page=(window.location?.hash==='#tv'?'tv':'lancamentos'), search='', filters=emptyFilters();
let filtersOpen=false,nivFunc='',rotProd='';
const canEdit=()=>data.perfil!=='leitor';
function sums(rows){const realizado=rows.reduce((a,r)=>a+(Number(r.realizado)||0),0),meta=rows.reduce((a,r)=>a+(Number(r.metaSnapshot)||0),0);return {realizado,meta,eff:meta?realizado*100/meta:null,total:rows.length}}
function pct(value){return value==null?'—':fNum(value,2)+'%'}
function effPill(value){return `<span class="pill ${value==null?'grey':value>=100?'green':value>=85?'amber':'grey'}">${pct(value)}</span>`}
function title(text,subtitle,right=''){return `<div class="page-head"><div><div class="eyebrow">FACSIM • CHÃO DE FÁBRICA</div><h1 class="page-title">${esc(text)}</h1><p class="page-subtitle">${esc(subtitle)}</p></div>${right?`<div class="toolbar">${right}</div>`:''}</div>`}
function subtabs(){const list=SUBS[page];if(!list)return '';return `<nav class="subtabs" role="tablist" aria-label="Seções de ${esc(NAMES[page])}">${list.map(([k,l])=>`<button type="button" role="tab" class="subtab ${sub[page]===k?'active':''}" data-sub="${k}" aria-selected="${sub[page]===k}">${l}</button>`).join('')}</nav>`}
const cadBtn=(t,r)=>'<span class="cad-actions">'+(r.ativo===false?'<span class="pill grey">Inativo</span> <button type="button" class="text-btn" data-edit data-action="cad-reativar" data-tipo="'+esc(t)+'" data-id="'+esc(r.id)+'">Reativar</button>':(t==='route'?'':'<button type="button" class="text-btn" data-edit data-action="cad-editar" data-tipo="'+esc(t)+'" data-id="'+esc(r.id)+'">Editar</button> ' )+'<button type="button" class="text-btn danger-btn" data-edit data-action="cad-excluir" data-tipo="'+esc(t)+'" data-id="'+esc(r.id)+'">Excluir</button>')+'</span>';
const cadAtivos=arr=>(arr||[]).filter(r=>r.ativo!==false);
/* Desativados ficam escondidos; o botão "Mostrar desativados" traz de volta (no fim da lista, esmaecidos) para reativar. */
let verInativos=false;
const mostra=arr=>{const a=arr||[];return verInativos?[...a].sort((x,y)=>(x.ativo===false)-(y.ativo===false)):cadAtivos(a);};
const offCls=r=>r&&r.ativo===false?' is-off':'';
function inativosBar(arr,rotulo='cadastro(s) desativado(s)'){const n=(arr||[]).filter(r=>r.ativo===false).length;if(!n)return '';return '<div class="inativos-bar"><span>'+n+' '+rotulo+(verInativos?'':' escondido(s)')+'</span><button type="button" class="text-btn" data-action="toggle-inativos">'+(verInativos?'Esconder desativados':'Mostrar desativados')+'</button></div>';}
/* Ordem dos funcionários nas listas: posição definida primeiro, o resto em ordem alfabética */
const ordFunc=(a,b)=>(a.ordem??1e9)-(b.ordem??1e9)||String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR');
function ordenarFuncionarios(d){if(Array.isArray(d?.funcionarios))d.funcionarios.sort(ordFunc);}
function ordemModal(){
 const lst=activeEmployees();
 const item=(f,i)=>`<li class="ord-item" draggable="true" data-id="${esc(f.id)}"><span class="ord-handle" aria-hidden="true">⠿</span><span class="ord-pos">${i+1}</span><span class="ord-nome"><b>${esc(f.nome)}</b><small>${esc([f.matricula,byId('setores',f.setor)?.nome,byId('grupos',f.grupo)?.nome].filter(Boolean).join(' · ')||'—')}</small></span><span class="ord-btns"><button type="button" class="icon-btn-sm" data-ord="up" aria-label="Subir ${esc(f.nome)}">▲</button><button type="button" class="icon-btn-sm" data-ord="down" aria-label="Descer ${esc(f.nome)}">▼</button></span></li>`;
 showModal('Ordem dos funcionários','Arraste ou use as setas. É a ordem da lista de seleção no apontamento e nas demais telas.',
  `<div class="ord-tools"><span class="muted-small">${lst.length} funcionário(s) ativo(s)</span><span><button type="button" class="text-btn" data-ord="az">Ordenar de A a Z</button><button type="button" class="text-btn" data-ord="setor">Agrupar por setor e grupo</button></span></div><ol class="ord-list" id="ordList">${lst.map(item).join('')}</ol>`,
  'Salvar ordem','ordem_func');
}
function ordRenumerar(){document.querySelectorAll('#ordList .ord-item').forEach((li,i)=>{li.querySelector('.ord-pos').textContent=i+1})}
function ordClick(btn){
 const list=$('#ordList');if(!list)return;const k=btn.dataset.ord;
 if(k==='up'||k==='down'){const li=btn.closest('.ord-item');
  if(k==='up'&&li.previousElementSibling)list.insertBefore(li,li.previousElementSibling);
  if(k==='down'&&li.nextElementSibling)list.insertBefore(li.nextElementSibling,li);
  li.classList.add('ord-moved');setTimeout(()=>li.classList.remove('ord-moved'),400);btn.focus();}
 else{const nome=li=>byId('funcionarios',li.dataset.id)?.nome||'',chave=li=>{const f=byId('funcionarios',li.dataset.id);return (byId('setores',f?.setor)?.nome||'~')+'|'+(byId('grupos',f?.grupo)?.nome||'~')};
  [...list.children].sort((a,b)=>(k==='setor'?chave(a).localeCompare(chave(b),'pt-BR'):0)||nome(a).localeCompare(nome(b),'pt-BR')).forEach(li=>list.appendChild(li));}
 ordRenumerar();
}
let ordDrag=null;
document.addEventListener('dragstart',ev=>{const li=ev.target.closest?.('.ord-item');if(!li)return;ordDrag=li;li.classList.add('dragging');ev.dataTransfer.effectAllowed='move';try{ev.dataTransfer.setData('text/plain',li.dataset.id)}catch(_){}});
document.addEventListener('dragover',ev=>{if(!ordDrag)return;const over=ev.target.closest?.('.ord-item');if(!over||over===ordDrag)return;ev.preventDefault();const r=over.getBoundingClientRect();over.parentNode.insertBefore(ordDrag,ev.clientY<r.top+r.height/2?over:over.nextSibling);});
document.addEventListener('drop',ev=>{if(ordDrag)ev.preventDefault()});
document.addEventListener('dragend',()=>{if(!ordDrag)return;ordDrag.classList.remove('dragging');ordDrag=null;ordRenumerar();});
const btnNew=(what,label)=>`<button class="btn btn-primary" data-action="${what}" data-edit>＋ ${label}</button>`;
const td=(label,content,cls='')=>`<td data-label="${esc(label)}"${cls?` class="${cls}"`:''}>${content}</td>`;
function pageMarkup(){switch(page){case 'tv':return window.GUT_TV?window.GUT_TV.template(data):'<p>Painel de TV indisponível. Recarregue a página.</p>';case 'lancamentos':return lancamentos();case 'funcionarios':return funcionarios();case 'estrutura':return estrutura();case 'produtos':return produtos();case 'niveis':return niveis();case 'config':return config();case 'bonificacao':return bonificacao();case 'acessos':return acessos();case 'importar':return importar();case 'corte':return cortePagina();default:return lancamentos()}}

function renderLogin(message=''){
 window.GUT_TV?.stop();document.body.classList.remove('tv-page');
 authenticated=false;
 $('#breadcrumb').textContent='Acesso';
 $main.innerHTML = '<div class="login-layout"><section class="card login-card">' +
 '<div class="fx-brand fx-login"><img class="fx-mark" src="facsim-mark.svg" alt="" /><span class="fx-word"><b>FACSIM</b><small>APONTADOR DE PRODUÇÃO</small></span></div>' +
 '<h1 class="page-title">Acesse o sistema</h1>' +
 '<p class="page-subtitle">Entre com o e-mail e a senha fornecidos pelo administrador da sua empresa.</p>' +
 (message ? '<div class="login-error" role="alert">'+esc(message)+'</div>' : '') +
 '<form id="loginForm" class="login-form">' +
 '<div class="field"><label for="loginEmail">E-mail</label><input class="input" id="loginEmail" name="email" type="email" autocomplete="username" required /></div>' +
 '<div class="field"><label for="loginPassword">Senha</label><input class="input" id="loginPassword" name="password" type="password" autocomplete="current-password" required /></div>' +
 '<button type="submit" class="btn btn-primary">Entrar com segurança</button>' +
 '</form><p class="login-help">Primeiro acesso? Um administrador precisa criar seu usuário em <strong>Supabase → Authentication → Users</strong> e autorizá-lo neste aplicativo.</p></section></div>';
}
/* ---------- sessão única por login ---------- */
let pingTimer=null;
function dispositivo(){const u=navigator.userAgent||'';const so=/Windows/.test(u)?'Windows':/Android/.test(u)?'Android':/iPhone|iPad/.test(u)?'iPhone/iPad':/Mac OS/.test(u)?'Mac':/Linux/.test(u)?'Linux':'Outro';const nav=/Edg\//.test(u)?'Edge':/OPR\//.test(u)?'Opera':/Chrome\//.test(u)?'Chrome':/Firefox\//.test(u)?'Firefox':/Safari\//.test(u)?'Safari':'Navegador';return so+' · '+nav;}
const semFuncao=e=>/could not find the function|function .* does not exist|PGRST202/i.test(e?.message||'');
async function garantirSessao(){
 let r;
 try{r=await window.GUT_API.sessaoIniciar(dispositivo());}
 catch(e){if(semFuncao(e))return true;throw e;}
 if(r&&r.ok===false){try{await window.GUT_API.logout()}catch(_){}authenticated=false;renderLogin(r.mensagem||'Este acesso já está sendo utilizado em outro dispositivo.');return false;}
 clearInterval(pingTimer);
 pingTimer=setInterval(async()=>{if(!authenticated)return;try{const ok=await window.GUT_API.sessaoPing();if(ok===false)derrubado();}catch(e){/* falha de rede: tenta de novo no próximo minuto */}},60000);
 return true;
}
async function derrubado(){
 clearInterval(pingTimer);pingTimer=null;
 try{await window.GUT_API.logout()}catch(_){}
 authenticated=false;authorizedEmail='';bonusData=null;accData=null;data=EMPTY();
 renderLogin('Seu acesso foi encerrado: este login foi liberado pelo administrador ou está em uso em outro dispositivo.');
}
async function loadData(){
 if(!window.GUT_API)throw Error(window.GUT_API_ERROR||'Não foi possível carregar a biblioteca de autenticação.');
 const response=await window.GUT_API.load();
 if(!response||!Array.isArray(response.lancamentos)||!Array.isArray(response.produtos))throw Error('O Supabase retornou dados incompletos.');
 data={...EMPTY(),...response};ordenarFuncionarios(data);
 authenticated=true;
 render();
}
async function boot(){
 if(!window.GUT_API){renderLogin(window.GUT_API_ERROR||'Falha no carregamento do Supabase.');return}
 try{
  const session=await window.GUT_API.session();
  if(session){authorizedEmail=session.user?.email||'';if(await garantirSessao())await loadData()}
  else renderLogin();
 }catch(err){renderLogin('Não foi possível abrir o banco: '+(err.message||String(err)))}
}
async function handleLogin(ev){
 ev.preventDefault();
 const form=ev.target,button=form.querySelector('button[type="submit"]');
 if(button){button.disabled=true;button.textContent='Validando acesso...'}
 try{
  const email=String(new FormData(form).get('email')||'').trim();
  const password=String(new FormData(form).get('password')||'');
  const session=await window.GUT_API.login(email,password);
  authorizedEmail=session.user?.email||email;
  if(!(await garantirSessao()))return;
  await loadData();
  toast('Conectado ao Supabase. Dados atualizados.');
 }catch(err){renderLogin(err.message||'Não foi possível autenticar. Confira as credenciais e autorização.')}
}
async function logout(){
 clearInterval(pingTimer);pingTimer=null;
 try{if(window.GUT_API)await window.GUT_API.sessaoEncerrar()}catch(_){}
 try{if(window.GUT_API)await window.GUT_API.logout()}catch(_){}
 accData=null;
 authenticated=false;authorizedEmail='';bonusData=null;rulesDraft=null;rulesDirty=false;
 data=EMPTY();
 renderLogin();
 toast('Sessão encerrada.');
}

function render(){
 if(!authenticated){renderLogin();return;}
 window.GUT_TV?.stop();
 document.body.classList.toggle('tv-page',page==='tv');
 document.body.classList.toggle('read-only',!canEdit());
 document.body.classList.toggle('is-admin',data.perfil==='admin');
 document.body.classList.toggle('usa-corte',!!data.usaCorte);
 $main.innerHTML=pageMarkup();
 $('#breadcrumb').textContent=NAMES[page]||'Apontamentos';
 const bc=$('#bcEmpresa');if(bc)bc.textContent=data.empresa?.nome||'FACSIM';
 document.body.classList.toggle('is-dono',!!data.donoPlataforma);
 visitBar();
 document.querySelectorAll('[data-page]').forEach(btn=>btn.classList.toggle('active',btn.dataset.page===page));
 $('#footerDate').textContent='• '+new Date().getFullYear();
 if(page==='lancamentos'&&sub.lancamentos==='novo')afterEntryRender();
 if(page==='tv'&&window.GUT_TV){
   window.GUT_TV.start({
     reload:()=>window.GUT_API.load(),
     onUpdate:incoming=>{data={...EMPTY(),...incoming};},
     onBack:()=>{if(window.location?.hash==='#tv')window.location.hash='';page='lancamentos';render();}
   });
 }
}
function goTo(p,s){page=p;if(s)sub[p]=s;if(window.location){if(p==='tv')window.location.hash='tv';else if(window.location.hash==='#tv')window.location.hash='';}render();window.scrollTo?.(0,0)}


/* ===================== EDITAR / EXCLUIR APONTAMENTO ===================== */
const btnLanc=id=>canEdit()?`<span class="lanc-actions"><button type="button" class="text-btn" data-action="lanc-editar" data-id="${esc(id)}">Editar</button><button type="button" class="text-btn danger-btn" data-action="lanc-excluir" data-id="${esc(id)}">Excluir</button></span>`:'';
function lancRotOpts(prod,sel,atual){
 const lst=routeOf(prod);const extra=atual&&!lst.some(r=>r.id===atual)&&byId('roteiro',atual)?.produto===prod?[byId('roteiro',atual)]:[];
 return [...lst,...extra].map(r=>`<option value="${esc(r.id)}" ${String(r.id)===String(sel)?'selected':''}>${esc(r.etapa?r.etapa+'. ':'')}${esc(byId('processos',r.processo)?.nome||'Operação')}</option>`).join('')||'<option value="">Produto sem operações</option>';
}
function editarApontamento(id){
 const l=(data.lancamentos||[]).find(x=>String(x.id)===String(id));if(!l){toast('Apontamento não encontrado. Atualize a página.');return;}
 const tipo=l.tipo||'producao',cons=tipo!=='producao';
 const funcs=activeEmployees().some(f=>f.id===l.funcionario)?activeEmployees():[byId('funcionarios',l.funcionario),...activeEmployees()].filter(Boolean);
 const prods=cadAtivos(data.produtos).some(p=>p.id===l.produto)?cadAtivos(data.produtos):[byId('produtos',l.produto),...cadAtivos(data.produtos)].filter(Boolean);
 const opt=(lst,sel)=>lst.map(x=>`<option value="${esc(x.id)}" ${x.id===sel?'selected':''}>${esc(x.nome)}</option>`).join('');
 const body=`<div class="form-grid"><input type="hidden" name="id" value="${esc(l.id)}"><input type="hidden" name="roteiroAtual" value="${esc(l.roteiro)}">
  <div class="field"><label for="leData">Data</label><input class="input" type="date" id="leData" name="data" value="${esc(String(l.data).slice(0,10))}" required></div>
  <div class="field"><label for="leFunc">${cons?'Quem consertou':'Funcionário'}</label><select class="select" id="leFunc" name="funcionario" required>${opt(funcs,l.funcionario)}</select></div>
  <div class="field"><label for="leProd">Produto</label><select class="select" id="leProd" required>${opt(prods,l.produto)}</select></div>
  <div class="field"><label for="leRot">${cons?'Operação consertada':'Operação'}</label><select class="select" id="leRot" name="roteiro" required>${lancRotOpts(l.produto,l.roteiro,l.roteiro)}</select></div>
  <div class="field"><label for="leIni">Início</label><input class="input" type="time" id="leIni" name="inicio" value="${esc(l.inicio)}" required></div>
  <div class="field"><label for="leFim">Fim</label><input class="input" type="time" id="leFim" name="fim" value="${esc(l.fim)}" required></div>
  ${cons?`<div class="field full"><label>De quem é a peça?</label><div class="aus-tipos">
    <label class="aus-tipo lanc-radio"><input type="radio" name="tipo" value="conserto_proprio" ${tipo==='conserto_proprio'?'checked':''}><b>Dele mesmo</b><small>0 peças, baixa a eficiência dele</small></label>
    <label class="aus-tipo lanc-radio"><input type="radio" name="tipo" value="conserto_outro" ${tipo==='conserto_outro'?'checked':''}><b>De outra pessoa</b><small>o tempo sai da conta dele</small></label></div></div>
   <div class="field"><label for="leDe">Peça de quem <span class="muted-small">(opcional)</span></label><select class="select" id="leDe" name="consertoDe"><option value="">Não sei / não informar</option>${opt(activeEmployees(),l.consertoDe||'')}</select></div>
   <div class="field"><label for="lePc">Peças consertadas <span class="muted-small">(opcional)</span></label><input class="input" type="number" min="0" step="1" inputmode="numeric" id="lePc" name="pecasConsertadas" value="${l.pecasConsertadas??''}"></div>`
  :`<input type="hidden" name="tipo" value="producao"><div class="field"><label for="leReal">Peças realizadas</label><input class="input" type="number" min="0" step="1" inputmode="numeric" id="leReal" name="realizado" value="${esc(l.realizado)}" required></div>`}
  <p class="muted-small full lanc-nota">Ao salvar, o tempo padrão, a meta e a eficiência são recalculados para os novos dados.${ehInspecao(l)?' A inspeção de qualidade deste apontamento é mantida.':''}</p></div>`;
 showModal(cons?'Editar conserto':'Editar apontamento',`${esc(byId('funcionarios',l.funcionario)?.nome||'')} · ${esc(fDate(l.data))} · ${esc(l.inicio)}–${esc(l.fim)}`,body,'Salvar alterações','edit_lanc');
}
let lancBusy=false;
async function excluirApontamento(id){
 const l=(data.lancamentos||[]).find(x=>String(x.id)===String(id));if(!l||lancBusy)return;
 const quem=byId('funcionarios',l.funcionario)?.nome||'funcionário',op=byId('processos',l.processo)?.nome||'',cons=ehConserto(l);
 const msg=`Excluir ${cons?'o conserto':'o apontamento'} de ${quem}?\n\n${fDate(l.data)} · ${l.inicio}–${l.fim} · ${op}${cons?'':' · '+fNum(l.realizado)+' peças'}`+(ehInspecao(l)?'\n\nA inspeção de qualidade ligada a ele também será apagada.':'')+'\n\nNão dá para desfazer.';
 if(!confirmar(msg))return;
 lancBusy=true;
 try{await window.GUT_API.lancamento('excluir',{id:String(id)});await loadData();toast('Apontamento excluído.');}
 catch(e){toast('Não foi possível excluir: '+(e.message||String(e)));}
 finally{lancBusy=false;}
}
function tableApontamentos(rows){return `<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Data</th><th>Funcionário</th><th>Setor / Grupo</th><th>Produto / Processo</th><th>Período</th><th>Meta</th><th>Realizado</th><th>Eficiência</th>${canEdit()?'<th></th>':''}</tr></thead><tbody>${rows.length?rows.map(l=>{const person=byId('funcionarios',l.funcionario),product=byId('produtos',l.produto),proc=byId('processos',l.processo),eff=l.metaSnapshot?l.realizado*100/l.metaSnapshot:null;return `<tr>${td('Data',esc(fDate(l.data)))}${td('Funcionário',esc(person?.nome||l.funcionario),'strong card-title')}${td('Setor / Grupo',`<strong>${esc(l.setorNomeHistorico||byId('setores',l.setor)?.nome||'—')}</strong><small class="cell-sub">${esc(l.grupoNomeHistorico||byId('grupos',l.grupo)?.nome||'Sem grupo')}</small>`)}${td('Produto / Processo',`<b>${esc(product?.nome||l.produto)}</b><small class="cell-sub">${esc(proc?.nome||l.processo)}${isFinished(l)?' · <span class="final-flag">FINAL</span>':''}</small>${qualBadge(l)}${loteBadge(l)}`,'card-wide')}${td('Período',`${esc(l.inicio)}–${esc(l.fim)}`,'num')}${td('Meta',fNum(l.metaSnapshot),'num')}${td('Realizado',fNum(l.realizado),'strong num')}${td('Eficiência',effPill(eff),'num')}${canEdit()?td('Ações',btnLanc(l.id),'lanc-cell'):''}</tr>`}).join(''):`<tr><td colspan="9" class="empty-row">Nenhum lançamento no filtro selecionado.</td></tr>`}</tbody></table></div>`}
function selectOpts(collection,sel='',all=false,label='Todos'){const ar=data[collection]||[];return `${all?`<option value="">${label}</option>`:''}${ar.map(o=>`<option value="${esc(o.id)}" ${String(o.id)===String(sel)?'selected':''}>${esc(o.nome)}</option>`).join('')}`}

/* ===================== GESTÃO DE ACESSOS ===================== */
let accData=null,accLoading=false,accErr='',accEmpresa='',accBusy=false;
const PERFIL_TXT={admin:'Administrador',editor:'Editor',leitor:'Leitor'};
const PERFIL_DESC={admin:'Tudo, inclusive bonificação, salários e usuários da empresa',editor:'Cadastra e aponta produção',leitor:'Só visualiza'};
async function loadAcessos(force){
 if(accLoading||(accData&&!force))return;
 accLoading=true;accErr='';
 try{accData=await window.GUT_API.acessos();if(!accEmpresa||!accData.empresas.some(e=>e.id===accEmpresa))accEmpresa=accData.minhaEmpresa||accData.empresas[0]?.id||'';}
 catch(e){accErr=e.message||String(e);}
 accLoading=false;if(page==='acessos')render();
}
const accAtivos=e=>Number(e.ativos??(e.usuarios||[]).filter(u=>u.ativo).length);
const accCheio=e=>!!e.limite&&accAtivos(e)>=Number(e.limite);
const accUsoTxt=e=>e.limite?`<b>${fNum(accAtivos(e))}</b> de <b>${fNum(e.limite)}</b> acessos ativos em uso`:`<b>${fNum(accAtivos(e))}</b> acesso(s) ativo(s) · sem limite definido`;
function senhaForte(){const c='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';let s='';const r=new Uint32Array(10);(window.crypto||{}).getRandomValues?.(r);for(let i=0;i<10;i++)s+=c[(r[i]||Math.floor(Math.random()*1e9))%c.length];return s+'!'+(r[0]%90+10)}
function acessos(){
 const head=title('Gestão de acessos',data.donoPlataforma&&!data.visitando?'Empresas, usuários e perfis de acesso ao sistema.':'Usuários e perfis de acesso da empresa.');
 if(data.perfil!=='admin'&&!data.donoPlataforma)return head+'<div class="notice">Somente administradores gerenciam acessos.</div>';
 if(!accData){loadAcessos();return head+`<div class="card"><p class="muted">${accErr?esc(accErr):'Carregando acessos…'}</p>${accErr?'<button class="btn" data-action="acc-recarregar">Tentar de novo</button>':''}</div>`;}
 // dentro da empresa de um cliente, a FACSIM vê só o que o administrador dele vê
 const fora=!!(data.visitando&&data.donoPlataforma),dono=accData.dono&&!fora,alvo=String(data.empresa?.id||accData.minhaEmpresa||''),emps=(accData.empresas||[]).filter(e=>!fora||String(e.id)===alvo);
 const s=dono?(sub.acessos||'usuarios'):'usuarios';
 const tabs=dono?`<nav class="subtabs" role="tablist" aria-label="Seções de acessos">${[['usuarios','Usuários'],['empresas','Empresas']].map(([k,l])=>`<button type="button" role="tab" class="subtab ${s===k?'active':''}" data-sub="${k}" aria-selected="${s===k}">${l}</button>`).join('')}</nav>`:'';
 return head+tabs+(s==='empresas'?accEmpresasView(emps):accUsuariosView(emps,dono));
}
let accBusca='';
const soDig=x=>String(x||'').replace(/\D/g,'');
function fmtDoc(d){const n=soDig(d);if(n.length===14)return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5');if(n.length===11)return n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');return String(d||'');}
function fmtFone(t){const n=soDig(t);if(n.length===11)return n.replace(/^(\d{2})(\d{5})(\d{4})$/,'($1) $2-$3');if(n.length===10)return n.replace(/^(\d{2})(\d{4})(\d{4})$/,'($1) $2-$3');return String(t||'');}
/* nome de pessoa: TUDO MAIÚSCULO ou minúsculo vira “Nome Próprio” só na tela */
function nomeGente(n){const t=String(n||'').trim();if(!t||(t!==t.toUpperCase()&&t!==t.toLowerCase()))return t;
 return t.toLowerCase().split(/\s+/).map((w,i)=>i&&/^(de|da|do|das|dos|e)$/.test(w)?w:w.charAt(0).toUpperCase()+w.slice(1)).join(' ');}
const iniciais=n=>String(n||'?').trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
const accFiltra=(txt)=>{const b=accBusca.trim().toLowerCase();return !b||String(txt||'').toLowerCase().includes(b);};
function accEmpresasView(emps){
 const L=emps.filter(e=>accFiltra([e.nome,e.razaoSocial,e.documento,e.responsavel,e.cidade,e.email].join(' ')));
 const card=e=>{const minha=e.id===accData.minhaEmpresa,contato=[e.responsavel?esc(nomeGente(e.responsavel)):'',e.telefone?esc(fmtFone(e.telefone)):'',e.email?esc(e.email):''].filter(Boolean);
  return `<article class="card acc-row ${e.ativo?'':'is-off'}">
  <div class="acc-row-main"><span class="acc-ava emp" aria-hidden="true">${esc(iniciais(e.nome))}</span><div class="acc-row-id">
   <h3>${minha?esc(e.nome):`<button type="button" class="acc-emp-link" data-action="acc-entrar" data-id="${esc(e.id)}" title="Entrar nesta empresa">${esc(e.nome)}</button>`}</h3>
   <p>${[e.razaoSocial?esc(e.razaoSocial):'',e.documento?'CNPJ '+esc(fmtDoc(e.documento)):''].filter(Boolean).join(' · ')||'<span class="acc-vazio">Razão social e CNPJ não informados</span>'}</p>
   <div class="acc-tags">${e.plataforma?'<span class="pill blue">plataforma</span>':''}${minha?'<span class="pill grey">sua empresa</span>':''}<span class="acc-status ${e.ativo?'on':'off'}">${e.ativo?'Ativa':'Bloqueada'}</span></div></div></div>
  <dl class="acc-facts"><div><dt>Contato</dt><dd>${contato.length?contato.join('<br>'):'<span class="acc-vazio">—</span>'}</dd></div>
   <div><dt>Cidade</dt><dd>${e.cidade?esc(e.cidade)+(e.uf?' / '+esc(e.uf):''):'<span class="acc-vazio">—</span>'}</dd></div>
   <div><dt>Acessos</dt><dd class="${accCheio(e)?'acc-cheio':''}"><b>${fNum(accAtivos(e))}</b>${e.limite?' de '+fNum(e.limite):' · sem limite'}</dd></div>
   <div><dt>Uso</dt><dd class="nw">${fNum(e.funcionarios)} funcionários<br>${fNum(e.lancamentos)} apontamentos</dd></div></dl>
  <div class="acc-actions">${minha?'':`<button class="btn btn-sm btn-primary" data-action="acc-entrar" data-id="${esc(e.id)}">Entrar</button>`}<button class="btn btn-sm" data-action="acc-renomear" data-id="${esc(e.id)}">Editar cadastro</button><button class="btn btn-sm" data-action="acc-ver-usuarios" data-id="${esc(e.id)}">Usuários</button>
   ${e.plataforma||minha?'':`<button class="btn btn-sm ${e.ativo?'btn-danger-soft':''}" data-action="acc-empresa-ativo" data-id="${esc(e.id)}" data-on="${e.ativo?'0':'1'}">${e.ativo?'Bloquear':'Reativar'}</button>`}</div></article>`;};
 return `<div class="acc-bar"><input class="input acc-busca" id="accBusca" type="search" placeholder="Buscar empresa, CNPJ, cidade ou contato" value="${esc(accBusca)}" aria-label="Buscar empresa">
  <span class="muted-small">${fNum(emps.length)} empresa(s) · ${fNum(emps.filter(e=>e.ativo).length)} ativa(s)</span><button type="button" class="btn btn-primary" data-action="acc-empresa-nova">＋ Nova empresa</button></div>
  <section class="acc-rows">${L.length?L.map(card).join(''):'<div class="card placeholder"><p>Nenhuma empresa encontrada.</p></div>'}</section>`;
}
function accEmpresaModal(e){
 const v=k=>esc(e?.[k]??'');
 showModal(e?'Editar empresa':'Nova empresa',e?esc(e.nome):'A empresa nasce zerada, só com as regras padrão. Depois cadastre o administrador dela em Usuários.',
 `${e?`<input type="hidden" name="id" value="${v('id')}">`:''}
 <fieldset class="acc-fs"><legend>Identificação</legend><div class="form-grid">
  <div class="field"><label for="aeNome">Nome fantasia</label><input class="input" id="aeNome" name="nome" required maxlength="120" value="${v('nome')}" autocomplete="off"></div>
  <div class="field"><label for="aeDoc">CNPJ</label><input class="input" id="aeDoc" name="documento" maxlength="18" inputmode="numeric" value="${esc(fmtDoc(e?.documento))}" placeholder="00.000.000/0000-00" data-mask="doc"></div>
  <div class="field full"><label for="aeRazao">Razão social</label><input class="input" id="aeRazao" name="razaoSocial" maxlength="160" value="${v('razaoSocial')}"></div></div></fieldset>
 <fieldset class="acc-fs"><legend>Contato</legend><div class="form-grid">
  <div class="field"><label for="aeResp">Responsável</label><input class="input" id="aeResp" name="responsavel" maxlength="80" value="${v('responsavel')}"></div>
  <div class="field"><label for="aeFone">Telefone / WhatsApp</label><input class="input" id="aeFone" name="telefone" maxlength="16" inputmode="tel" value="${esc(fmtFone(e?.telefone))}" placeholder="(00) 00000-0000" data-mask="fone"></div>
  <div class="field"><label for="aeMail">E-mail</label><input class="input" id="aeMail" name="email" type="email" maxlength="120" value="${v('email')}"></div>
  <div class="field acc-cid"><div><label for="aeCid">Cidade</label><input class="input" id="aeCid" name="cidade" maxlength="80" value="${v('cidade')}"></div><div><label for="aeUf">UF</label><input class="input" id="aeUf" name="uf" maxlength="2" value="${v('uf')}" style="text-transform:uppercase"></div></div></div></fieldset>
 <fieldset class="acc-fs"><legend>Acesso ao sistema</legend><div class="form-grid">
  <div class="field"><label for="aeLim">Limite de acessos ativos</label><input class="input" id="aeLim" name="limite" type="number" min="1" step="1" inputmode="numeric" placeholder="Sem limite" value="${e?.limite?esc(e.limite):''}"><small class="muted-small">${e?'Em uso hoje: '+fNum(accAtivos(e))+'. ':''}Em branco = sem limite.</small></div>
  <div class="field full"><label for="aeObs">Observações</label><textarea class="input" id="aeObs" name="observacoes" rows="2" maxlength="500">${v('observacoes')}</textarea></div></div></fieldset>`,
 e?'Salvar cadastro':'Criar empresa','acc_empresa','modal-wide');
}
/* ===== FACSIM dentro de uma empresa cliente ===== */
function visitBar(){
 let bar=$('#visitBar');const on=!!(data.visitando&&data.donoPlataforma);
 let discreto=false;try{discreto=sessionStorage.getItem('gut-visita-discreta')==='1'}catch(_){}
 document.body.classList.toggle('visitando',on&&!discreto);
 let fab=$('#visitFab');
 if(!on||!discreto)fab?.remove();
 if(on&&discreto){bar?.remove();if(!fab){fab=document.createElement('button');fab.type='button';fab.id='visitFab';fab.className='visit-fab';fab.dataset.action='visita-mostrar';document.body.appendChild(fab);}
  fab.title='Modo apresentação ligado. Clique para mostrar o aviso e o botão de voltar.';fab.setAttribute('aria-label',fab.title);fab.textContent='↩';return;}
 if(!on){bar?.remove();return;}
 if(!bar){bar=document.createElement('div');bar.id='visitBar';bar.className='visit-bar';bar.setAttribute('role','status');$('.topbar')?.after(bar);}
 bar.innerHTML=`<span class="visit-dot" aria-hidden="true"></span><span>Você está dentro da empresa <b>${esc(data.empresa?.nome||'')}</b> com acesso completo. Tudo o que fizer aqui grava nesta empresa.</span><button type="button" class="btn btn-sm visit-hide" data-action="visita-ocultar" title="Esconde este aviso para gravar vídeo ou mostrar a tela ao cliente">Modo apresentação</button><button type="button" class="btn btn-sm visit-back" data-action="voltar-empresa">↩ Voltar para ${esc(data.empresaPropria?.nome||'FACSIM')}</button>`;
}
async function trocarEmpresa(id,nome){
 try{const r=await window.GUT_API.visitarEmpresa(id||null);accData=null;page='lancamentos';sub.acessos='usuarios';
  await loadData();window.scrollTo?.(0,0);
  toast(r?.visitando?'Agora você está dentro da '+(r.empresa||nome||'empresa')+'.':'De volta para '+(r?.empresa||'FACSIM')+'.');}
 catch(e){toast('Não foi possível trocar de empresa: '+(e.message||String(e)));}
}
function accUsuariosView(emps,dono){
 const emp=emps.find(e=>e.id===accEmpresa)||emps[0];if(!emp)return '<div class="notice">Nenhuma empresa encontrada.</div>';
 const eu=String(authorizedEmail||'').toLowerCase();
 const U=emp.usuarios.filter(u=>accFiltra([u.nome,u.email,u.cargo,u.telefone].join(' ')));
 const rows=U.map(u=>{const me=u.email===eu,nm=nomeGente(u.nome)||u.email.split('@')[0];
  return `<article class="acc-user ${u.ativo?'':'row-off'}"><div class="acc-row-main"><span class="acc-ava" aria-hidden="true">${esc(iniciais(nm))}</span><div class="acc-row-id">
   <h4>${esc(nm)}${me?' <span class="pill grey">você</span>':''}${u.dono?' <span class="pill blue">dono da plataforma</span>':''}</h4>
   <p>${u.cargo?esc(u.cargo)+' · ':''}${esc(u.email)}${u.telefone?' · '+esc(fmtFone(u.telefone)):''}</p>
   ${u.online?`<small class="acc-online">● conectado agora${u.dispositivo?' · '+esc(u.dispositivo):''}</small>`:''}</div></div>
  <div class="acc-u-perfil"><select class="select acc-perfil" data-email="${esc(u.email)}" ${me||u.dono?'disabled':''} aria-label="Perfil de ${esc(nm)}">${Object.entries(PERFIL_TXT).map(([k,l])=>`<option value="${k}" ${u.perfil===k?'selected':''}>${l}</option>`).join('')}</select></div>
  <div class="acc-u-sit"><span class="acc-status ${u.ativo?'on':'off'}">${u.ativo?'Ativo':'Bloqueado'}</span></div>
  <div class="acc-row-actions"><button class="btn btn-sm" data-action="acc-usuario-editar" data-email="${esc(u.email)}">Editar</button>${u.dono&&!me?'':`<button class="btn btn-sm" data-action="acc-senha" data-email="${esc(u.email)}">Senha</button>`}${u.online&&!me?`<button class="btn btn-sm" data-action="acc-liberar" data-email="${esc(u.email)}" title="Derruba a sessão em uso para a pessoa poder entrar em outra máquina">Liberar sessão</button>`:''}${me||u.dono?'':`<button class="btn btn-sm ${u.ativo?'btn-danger-soft':''}" data-action="acc-usuario-ativo" data-email="${esc(u.email)}" data-on="${u.ativo?'0':'1'}" ${!u.ativo&&accCheio(emp)?'disabled title="Limite de acessos atingido"':''}>${u.ativo?'Bloquear':'Reativar'}</button>`}</div></article>`}).join('');
 return `<div class="acc-bar">${dono?`<label class="acc-emp-pick"><span>Empresa</span><select class="select" id="accEmpSel">${emps.map(e=>`<option value="${esc(e.id)}" ${e.id===emp.id?'selected':''}>${esc(e.nome)}${e.ativo?'':' (bloqueada)'}</option>`).join('')}</select></label>`:''}
  <input class="input acc-busca" id="accBusca" type="search" placeholder="Buscar nome, e-mail ou cargo" value="${esc(accBusca)}" aria-label="Buscar usuário">
  <span class="acc-uso ${accCheio(emp)?'acc-cheio':''}">${accUsoTxt(emp)}</span>
  <button type="button" class="btn btn-primary" data-action="acc-usuario-novo" data-empresa="${esc(emp.id)}" ${accCheio(emp)?'disabled title="Limite de acessos atingido"':''}>＋ Novo usuário</button></div>
  ${accCheio(emp)?`<div class="notice">Limite de acessos atingido. ${dono?'Aumente o limite em Empresas → Editar cadastro, ou bloqueie':'Bloqueie'} um usuário para liberar uma vaga${dono?'':', ou peça à FACSIM para ampliar o limite'}.</div>`:''}
  <section class="card acc-users-card"><div class="acc-head"><h3 class="card-title">Usuários de ${esc(emp.nome)}</h3><span class="muted-small">${fNum(emp.usuarios.length)} cadastrado(s)</span></div>
  ${emp.usuarios.length?(U.length?`<div class="acc-users">${rows}</div>`:'<p class="muted">Nenhum usuário com essa busca.</p>'):'<p class="muted">Nenhum usuário ainda. Clique em “Novo usuário” para cadastrar o primeiro administrador.</p>'}
  <p class="acc-note muted-small"><b>Perfis:</b> ${Object.entries(PERFIL_TXT).map(([k,l])=>`${l} — ${PERFIL_DESC[k].toLowerCase()}`).join(' · ')}. Cada login funciona em um dispositivo por vez.</p></section>`;
}
function accUsuarioModal(empId,u){
 const emp=(accData.empresas||[]).find(e=>e.id===empId);
 showModal(u?'Editar usuário':'Novo usuário',u?esc(u.email):'em '+esc(emp?.nome||''),
 `${u?`<input type="hidden" name="email" value="${esc(u.email)}">`:`<input type="hidden" name="empresa" value="${esc(empId)}">`}
 <div class="form-grid"><div class="field"><label for="auNome">Nome completo</label><input class="input" id="auNome" name="nome" maxlength="80" required value="${esc(u?nomeGente(u.nome):'')}" autocomplete="off"></div>
 <div class="field"><label for="auCargo">Cargo / função</label><input class="input" id="auCargo" name="cargo" maxlength="60" value="${esc(u?.cargo||'')}" placeholder="Ex.: Supervisora de produção"></div>
 ${u?'':`<div class="field"><label for="auMail">E-mail de login</label><input class="input" id="auMail" name="email" type="email" required autocomplete="off"></div>`}
 <div class="field"><label for="auFone">Telefone / WhatsApp</label><input class="input" id="auFone" name="telefone" maxlength="16" inputmode="tel" value="${esc(fmtFone(u?.telefone))}" placeholder="(00) 00000-0000" data-mask="fone"></div>
 ${u?'':`<div class="field"><label for="auPerfil">Perfil</label><select class="select" id="auPerfil" name="perfil">${Object.entries(PERFIL_TXT).map(([k,l])=>`<option value="${k}" ${k==='editor'?'selected':''}>${l} — ${PERFIL_DESC[k]}</option>`).join('')}</select></div>
 <div class="field full"><label for="accSenha">Senha inicial</label><div class="acc-pass"><input class="input" id="accSenha" name="senha" type="text" minlength="8" required autocomplete="new-password" value="${senhaForte()}"><button type="button" class="btn btn-sm" data-action="acc-gerar-senha">Gerar outra</button></div><small class="muted-small">Mínimo de 8 caracteres. Passe a senha para a pessoa por um canal seguro.</small></div>`}</div>`,
 u?'Salvar':'Criar login',u?'acc_user_editar':'acc_user_novo');
}
async function accRun(fn,msg){
 if(accBusy)return;accBusy=true;
 try{const r=await fn();toast(r?.aviso||msg);await loadAcessos(true);}
 catch(e){toast(e.message||String(e));}
 finally{accBusy=false;if(page==='acessos')render();}
}
function accCriarUsuario(form){
 const fd=new FormData(form),v=k=>String(fd.get(k)||'').trim();
 if(v('senha').length<8){toast('A senha precisa ter pelo menos 8 caracteres.');return;}
 const payload={acao:'criar',empresa:v('empresa'),nome:v('nome'),email:v('email').toLowerCase(),perfil:v('perfil'),senha:v('senha')};
 accRun(()=>window.GUT_API.acessoFn(payload),'Login criado. Passe o e-mail e a senha inicial para '+(payload.nome||payload.email)+'.');
}
function accCriarEmpresa(form){
 const fd=new FormData(form),nome=String(fd.get('nome')||'').trim();if(!nome)return;
 accRun(async()=>{const r=await window.GUT_API.empresaSave({nome,documento:String(fd.get('documento')||'').trim(),limite:String(fd.get('limite')||'').trim()});accEmpresa=r.id;sub.acessos='usuarios';return r;},'Empresa '+nome+' criada. Agora cadastre o administrador dela.');
}
function accClick(action,el){
 switch(action){
  case 'focar-vinculo':{const f=$('#linkProc');if(f){f.scrollIntoView({behavior:'smooth',block:'center'});f.focus();}return true;}
  case 'imp-baixar-dados':impBaixar(true);return true;
  case 'imp-baixar-modelo':impBaixar(false);return true;
  case 'imp-gravar':impGravar();return true;
  case 'acc-recarregar':accData=null;accErr='';loadAcessos(true);render();return true;
  case 'acc-gerar-senha':{const i=$('#accSenha');if(i)i.value=senhaForte();return true;}
  case 'voltar-empresa':try{sessionStorage.removeItem('gut-visita-discreta')}catch(_){}trocarEmpresa(null);return true;
  case 'visita-ocultar':try{sessionStorage.setItem('gut-visita-discreta','1')}catch(_){}visitBar();toast('Modo apresentação: o aviso sumiu. Para voltar, use o botão ↩ no canto inferior direito.');return true;
  case 'visita-mostrar':try{sessionStorage.removeItem('gut-visita-discreta')}catch(_){}visitBar();return true;
  case 'acc-entrar':{const e=accData.empresas.find(x=>x.id===el.dataset.id);trocarEmpresa(el.dataset.id,e?.nome);return true;}
  case 'acc-ver-usuarios':accEmpresa=el.dataset.id;sub.acessos='usuarios';render();return true;
  case 'acc-empresa-ativo':{const on=el.dataset.on==='1',e=accData.empresas.find(x=>x.id===el.dataset.id);
   if(!on&&!confirmar(`Bloquear o acesso de ${e?.nome}? Os usuários dela deixam de entrar, mas nenhum dado é apagado.`))return true;
   accRun(()=>window.GUT_API.empresaSave({id:el.dataset.id,ativo:on}),on?'Empresa reativada.':'Acesso da empresa bloqueado.');return true;}
  case 'acc-renomear':accEmpresaModal(accData.empresas.find(x=>x.id===el.dataset.id));return true;
  case 'acc-empresa-nova':accEmpresaModal(null);return true;
  case 'acc-usuario-novo':accUsuarioModal(el.dataset.empresa,null);return true;
  case 'acc-usuario-editar':{let u=null,eid='';(accData.empresas||[]).forEach(e=>(e.usuarios||[]).forEach(x=>{if(x.email===el.dataset.email){u=x;eid=e.id;}}));if(u)accUsuarioModal(eid,u);return true;}
  case 'acc-usuario-ativo':{const on=el.dataset.on==='1';
   if(!on&&!confirmar(`Bloquear ${el.dataset.email}? A pessoa não consegue mais entrar até ser reativada.`))return true;
   accRun(()=>window.GUT_API.acessoSave({email:el.dataset.email,ativo:on}),on?'Usuário reativado.':'Usuário bloqueado.');return true;}
  case 'acc-liberar':
   if(!confirmar(`Liberar a sessão de ${el.dataset.email}? Quem estiver usando esse login será desconectado em até 1 minuto.`))return true;
   accRun(()=>window.GUT_API.acessoSave({email:el.dataset.email,liberarSessao:true}),'Sessão liberada. A pessoa já pode entrar em outro dispositivo.');return true;
  case 'acc-senha':
   showModal('Trocar senha',esc(el.dataset.email),`<input type="hidden" name="email" value="${esc(el.dataset.email)}"><div class="field"><label for="accNova">Nova senha</label><input class="input" id="accNova" name="senha" type="text" minlength="8" required autocomplete="new-password" value="${senhaForte()}"></div><p class="muted-small">A senha antiga deixa de valer na hora. Passe a nova por um canal seguro.</p>`,'Trocar senha','acc_senha');return true;
 }
 return false;
}
function confirmar(msg){try{return window.confirm(msg)}catch(_){return true}}

/* ===================== IMPORTAR PLANILHA ===================== */
let impState={arquivo:'',dados:null,previa:null,resultado:null,busy:false,erro:''};
const IMP_ABAS=[
 {aba:'Setores',chave:'setores',cols:[['setor','Setor']],larg:[30]},
 {aba:'Grupos',chave:'grupos',cols:[['setor','Setor'],['grupo','Grupo'],['codigo','Código']],larg:[26,26,14]},
 {aba:'Operações',chave:'operacoes',cols:[['operacao','Operação'],['codigo','Código']],larg:[34,14]},
 {aba:'Produtos',chave:'produtos',cols:[['produto','Produto'],['codigo','Código']],larg:[40,14]},
 {aba:'Roteiro',chave:'roteiro',cols:[['produto','Produto (nome ou código)'],['etapa','Etapa'],['operacao','Operação (nome ou código)'],['tempo','Tempo padrão (segundos)'],['final','Operação final (Sim/Não)']],larg:[34,8,32,22,22]},
 {aba:'Funcionários',chave:'funcionarios',cols:[['nome','Nome'],['matricula','Matrícula'],['setor','Setor'],['grupo','Grupo'],['admissao','Admissão (dd/mm/aaaa)']],larg:[34,14,24,24,20]},
 {aba:'Operações por funcionário',chave:'habilidades',cols:[['funcionario','Funcionário (nome ou matrícula)'],['produto','Produto (nome ou código)'],['operacao','Operação (nome ou código)']],larg:[34,34,32]}
];
const IMP_ROTULO={setores:'setores',grupos:'grupos',operacoes:'operações',produtos:'produtos',roteiro:'etapas de roteiro',finais:'operações finais',funcionarios:'funcionários',habilidades:'operações por funcionário'};
function impLinhasAtuais(chave){
 const nm=(c,id)=>byId(c,id)?.nome||'';
 switch(chave){
  case 'setores':return (data.setores||[]).map(s=>[s.nome]);
  case 'grupos':return (data.grupos||[]).map(g=>[nm('setores',g.setor),g.nome,g.codigo||'']);
  case 'operacoes':return (data.processos||[]).map(p=>[p.nome,p.codigo||'']);
  case 'produtos':return (data.produtos||[]).map(p=>[p.nome,p.codigo||'']);
  case 'roteiro':return (data.roteiro||[]).map(r=>[nm('produtos',r.produto),Number(r.etapa)||'',nm('processos',r.processo),Number(r.tempo)||'',r.final?'Sim':'']);
  case 'funcionarios':return (data.funcionarios||[]).map(f=>[f.nome,f.matricula||'',nm('setores',f.setor),nm('grupos',f.grupo),f.admissao?fDate(f.admissao):'']);
  case 'habilidades':{const out=[];(data.funcionarios||[]).forEach(f=>(f.operacoes||[]).forEach(rid=>{const r=byId('roteiro',rid);if(r)out.push([f.matricula||f.nome,nm('produtos',r.produto),nm('processos',r.processo)]);}));return out;}
 }
 return [];
}
function impBaixar(comDados){
 if(!window.GUT_XLSX){toast('Gerador de planilha não carregou. Recarregue a página.');return;}
 const exemplo={setores:[['Costura'],['Acabamento']],grupos:[['Costura','Célula 1','C1']],operacoes:[['Fechar ombro','OP01'],['Embalar','OP09']],produtos:[['Camiseta básica','CAM01']],
  roteiro:[['Camiseta básica',1,'Fechar ombro',40,''],['Camiseta básica',2,'Embalar',25,'Sim']],funcionarios:[['Maria da Silva','001','Costura','Célula 1','10/03/2025']],habilidades:[['001','Camiseta básica','Fechar ombro']]};
 const inst=[['Como preencher'],
  ['1. Preencha as abas na ordem: Setores, Grupos, Operações, Produtos, Roteiro, Funcionários, Operações por funcionário.'],
  ['2. Não mude os nomes das abas nem a primeira linha (cabeçalho). Uma informação por linha.'],
  ['3. Roteiro: cada linha é uma etapa do produto, com o tempo padrão em segundos por peça. Marque "Sim" na última operação (peça pronta).'],
  ['4. Funcionários: a matrícula é opcional, mas evita confusão entre nomes iguais.'],
  ['5. Operações por funcionário: diga o que cada pessoa sabe fazer. Isso alimenta os tempos individuais e as sugestões do painel de gargalos.'],
  ['6. A importação só ACRESCENTA o que ainda não existe. Nada já cadastrado é alterado ou apagado.'],
  ['7. Antes de gravar, o sistema mostra uma prévia com o que será criado e os avisos por linha.'],
  [''],[comDados?'Esta planilha já vem com os cadastros atuais da empresa '+(data.empresa?.nome||'')+'. Acrescente as linhas novas e importe de volta.':'Modelo em branco com exemplos. Apague os exemplos antes de importar.']];
 const sheets=[{name:'Instruções',rows:inst,widths:[120],freeze:false},...IMP_ABAS.map(a=>({name:a.aba,widths:a.larg,rows:[a.cols.map(c=>c[1]),...(comDados?impLinhasAtuais(a.chave):exemplo[a.chave])]}))];
 const blob=window.GUT_XLSX.write(sheets),url=URL.createObjectURL(blob),a=document.createElement('a');
 const nome=(data.empresa?.nome||'empresa').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9]+/g,'-').toLowerCase();
 a.href=url;a.download=comDados?`cadastros-${nome}-${new Date().toISOString().slice(0,10)}.xlsx`:'modelo-cadastro-facsim.xlsx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 toast(comDados?'Planilha com os cadastros atuais baixada.':'Modelo em branco baixado.');
}
const impNorm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function impValor(v,campo){
 if(v===null||v===undefined)return '';
 if(campo==='admissao'){
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return d.toISOString().slice(0,10);}
  const m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(String(v).trim());if(m){const y=m[3].length===2?'20'+m[3]:m[3];return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;}
  return /^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10):'';
 }
 if(typeof v==='number')return String(+v.toFixed(4));
 return String(v).trim();
}
async function impLerArquivo(file){
 impState={arquivo:file.name,dados:null,previa:null,resultado:null,busy:true,erro:''};render();
 try{
  if(!/\.xlsx$/i.test(file.name))throw new Error('Envie o arquivo no formato .xlsx (no Excel: Salvar como → Pasta de Trabalho do Excel).');
  if(file.size>8*1024*1024)throw new Error('Arquivo muito grande (máximo 8 MB).');
  const abas=await window.GUT_XLSX.read(await file.arrayBuffer());
  const porNome={};Object.keys(abas).forEach(k=>porNome[impNorm(k)]=abas[k]);
  const dados={},faltando=[];
  for(const a of IMP_ABAS){
   const rows=porNome[impNorm(a.aba)];if(!rows){faltando.push(a.aba);dados[a.chave]=[];continue;}
   const head=(rows[0]||[]).map(impNorm);
   const idx=a.cols.map(([k,l])=>{const want=impNorm(l),short=impNorm(l.split('(')[0]);let i=head.indexOf(want);if(i<0)i=head.findIndex(h=>h&&h.startsWith(short));return i;});
   dados[a.chave]=rows.slice(1).map((r,i)=>{const o={linha:i+2};a.cols.forEach(([k],j)=>{o[k]=idx[j]>=0?impValor(r[idx[j]],k):'';});return o;})
    .filter(o=>a.cols.some(([k])=>o[k]!==''));
  }
  if(IMP_ABAS.every(a=>!dados[a.chave].length))throw new Error('Não encontrei dados nas abas do modelo. Use a planilha baixada aqui, sem renomear as abas.');
  impState.dados=dados;impState.faltando=faltando;
  impState.previa=await window.GUT_API.importar({...dados,simular:true});
 }catch(e){impState.erro=e.message||String(e);}
 impState.busy=false;render();
}
async function impGravar(){
 if(!impState.dados||impState.busy)return;
 impState.busy=true;render();
 try{impState.resultado=await window.GUT_API.importar(impState.dados);impState.previa=null;await loadData();toast('Importação concluída.');}
 catch(e){impState.erro=e.message||String(e);}
 impState.busy=false;render();
}
function impResumo(r,titulo){
 const c=r.contagem||{},chaves=Object.keys(IMP_ROTULO),novos=chaves.filter(k=>c[k]),exist=chaves.filter(k=>c[k+'_existentes']);
 return `<section class="card imp-card"><h3 class="card-title">${titulo}</h3>
  ${novos.length?`<div class="imp-nums">${novos.map(k=>`<div><b>${fNum(c[k])}</b><span>${IMP_ROTULO[k]}</span></div>`).join('')}</div>`:'<p class="muted">Nada novo para cadastrar.</p>'}
  ${exist.length?`<p class="muted-small">Já existiam e foram mantidos como estão: ${exist.map(k=>fNum(c[k+'_existentes'])+' '+IMP_ROTULO[k]).join(' · ')}.</p>`:''}
  ${(r.avisos||[]).length?`<div class="imp-avisos"><b>${fNum(r.avisos.length)} aviso(s) — essas linhas ${r.simulado?'não serão':'não foram'} importadas:</b><ul>${r.avisos.slice(0,60).map(a=>`<li>${esc(a)}</li>`).join('')}</ul>${r.avisos.length>60?'<small>…e mais '+(r.avisos.length-60)+'.</small>':''}</div>`:''}</section>`;
}
function importar(){
 const head=title('Importar planilha','Cadastro em massa para começar a usar o sistema: estrutura, operações, produtos, roteiros e funcionários.');
 if(data.perfil!=='admin')return head+'<div class="notice">Somente administradores importam planilhas.</div>';
 const s=impState;
 return head+`<div class="imp-steps">
  <section class="card imp-card"><span class="imp-n">1</span><h3 class="card-title">Baixe a planilha</h3><p class="muted-small">Use a planilha com os cadastros atuais para acrescentar linhas, ou o modelo em branco com exemplos.</p>
   <div class="imp-btns"><button class="btn btn-primary" data-action="imp-baixar-dados">Planilha com os dados atuais</button><button class="btn" data-action="imp-baixar-modelo">Modelo em branco</button></div></section>
  <section class="card imp-card"><span class="imp-n">2</span><h3 class="card-title">Preencha e envie</h3><p class="muted-small">Abas: ${IMP_ABAS.map(a=>esc(a.aba)).join(', ')}. Formato .xlsx.</p>
   <label class="imp-drop ${s.busy?'is-busy':''}" for="impFile"><input type="file" id="impFile" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ${s.busy?'disabled':''}><b>${s.busy?'Processando…':s.arquivo?esc(s.arquivo):'Escolher arquivo .xlsx'}</b><small>${s.arquivo&&!s.busy?'Clique para escolher outro':'ou arraste para cá'}</small></label></section>
  <section class="card imp-card"><span class="imp-n">3</span><h3 class="card-title">Confira e grave</h3><p class="muted-small">A prévia mostra o que será criado. Só acrescenta o que falta: nada existente é alterado ou apagado.</p>
   <button class="btn btn-primary" data-action="imp-gravar" ${s.previa&&!s.busy?'':'disabled'}>Gravar no sistema</button></section></div>
  ${s.erro?`<div class="login-error" role="alert">${esc(s.erro)}</div>`:''}
  ${s.faltando?.length&&s.previa?`<div class="notice">Abas não encontradas no arquivo (ignoradas): ${s.faltando.map(esc).join(', ')}.</div>`:''}
  ${s.previa?impResumo(s.previa,'Prévia da importação'):''}
  ${s.resultado?impResumo(s.resultado,'Importação concluída'):''}`;
}

/* ===================== QUALIDADE ===================== */
let abrirQualidadeDepois=null;
const temDefsProduto=()=>Array.isArray(data.defeitosProduto); // só aparece depois que o banco tiver a tabela
const defsProduto=pid=>(data.defeitosProduto||[]).filter(x=>String(x.produto)===String(pid)).map(x=>String(x.defeito));
const ehInspecao=l=>!!byId('roteiro',l?.roteiro)?.qualidade;
const qualDe=id=>(data.qualidade||[]).find(q=>String(q.lancamento)===String(id));
const qualDefTot=q=>q?((q.defeitos||[]).reduce((n,d)=>n+Number(d.quantidade||0),0)||Number(q.defeituosas||0)):0;
const ehConserto=l=>l&&(l.tipo==='conserto_proprio'||l.tipo==='conserto_outro');
function consBadge(l){
 if(l.tipo==='conserto_outro'){const d=byId('funcionarios',l.consertoDe);return `<span class="c-badge outro" title="Tempo fora da eficiência de quem consertou">🔧 Conserto de ${esc(first(d?.nome)||'outra pessoa')}${l.pecasConsertadas!=null?' · '+fNum(l.pecasConsertadas)+' pç':''}</span>`;}
 return `<span class="c-badge" title="Tempo com meta e 0 peças: entra na eficiência">🔧 Conserto próprio${l.pecasConsertadas!=null?' · '+fNum(l.pecasConsertadas)+' pç':''}</span>`;
}
function qualBadge(l){
 if(ehConserto(l))return consBadge(l);
 if(!ehInspecao(l))return '';
 const q=qualDe(l.id);
 if(q){const d=Number(q.defeituosas??qualDefTot(q))||0;return `<button type="button" class="q-badge ${d?'warn':'ok'}" data-action="qual-abrir" data-id="${esc(l.id)}" title="Ver ou editar a inspeção de qualidade">✓ Qualidade${d?' · '+fNum(d)+' c/ defeito':' · sem defeito'}</button>`;}
 return `<button type="button" class="q-badge" data-edit data-action="qual-abrir" data-id="${esc(l.id)}" title="Registrar a inspeção de qualidade deste apontamento">＋ Qualidade</button>`;
}
function qualAbrir(lancId,novo){
 const l=(data.lancamentos||[]).find(x=>String(x.id)===String(lancId));if(!l)return;
 const q=qualDe(lancId)||{},porDef={};(q.defeitos||[]).forEach(d=>porDef[d.defeito]=d.quantidade);
 const lista=defsProduto(l.produto),temLista=lista.length>0;
 const defs=(data.defeitos||[]).filter(d=>d.ativo!==false||porDef[d.id]);
 const doProd=d=>!temLista||lista.includes(String(d.id))||porDef[d.id];
 const n=(name,label,val,help)=>`<div class="field"><label for="q_${name}">${label}</label><input class="input" type="number" min="0" step="1" inputmode="numeric" id="q_${name}" name="${name}" value="${val??''}" placeholder="—">${help?`<small class="muted-small">${help}</small>`:''}</div>`;
 const body=`<input type="hidden" name="lancamento" value="${esc(l.id)}">
  <p class="q-intro">${novo?'<b>Apontamento gravado.</b> ':''}Nenhum campo é obrigatório. Se não der tempo agora, clique em <b>Pular</b> e registre depois pelo Histórico.</p>
  <div class="q-grid">${n('inspecionadas','Peças inspecionadas',q.inspecionadas??(novo?l.realizado:''),'Apontadas: '+fNum(l.realizado))}${n('defeituosas','Peças com defeito',q.defeituosas,'')}${n('retrabalho','Retrabalho',q.retrabalho,'voltaram para conserto')}${n('refugo','Refugo / perda',q.refugo,'não têm conserto')}</div>
  <h4 class="q-sub">Tipos de defeito encontrados</h4>
  ${defs.length?`<div class="q-defs${temLista?' q-filtrado':''}" id="qDefs">${defs.map(d=>`<label class="q-def${doProd(d)?'':' q-extra'}"><span>${esc(d.nome)}</span><input class="input" type="number" min="0" step="1" inputmode="numeric" name="def_${esc(d.id)}" value="${porDef[d.id]??''}" placeholder="0" aria-label="Quantidade de ${esc(d.nome)}"></label>`).join('')}</div>`:'<div class="q-defs" id="qDefs"></div><p class="muted-small">Nenhum defeito cadastrado ainda.</p>'}
  <div class="q-def-tools">${temLista&&defs.some(d=>!doProd(d))?'<button type="button" class="text-btn" data-action="qual-todos">Mostrar todos os defeitos</button>':''}
   <span class="q-add" data-edit><input class="input" id="qNovoDef" maxlength="80" placeholder="Outro defeito…" aria-label="Nome do novo defeito"><button type="button" class="btn btn-sm" data-action="qual-novo-def" data-produto="${esc(l.produto)}">＋ Adicionar à lista</button></span></div>
  <div class="field"><label for="q_obs">Observação</label><textarea class="input" id="q_obs" name="observacao" rows="2" maxlength="500">${esc(q.observacao||'')}</textarea></div>
  ${q.id?`<button type="button" class="text-btn danger" data-action="qual-excluir" data-id="${esc(l.id)}">Excluir esta inspeção</button>`:''}`;
 showModal('Inspeção de qualidade',`${esc(byId('processos',l.processo)?.nome||'')} · ${esc(byId('produtos',l.produto)?.nome||'')} · ${esc(first(byId('funcionarios',l.funcionario)?.nome||''))} · ${esc(fDate(l.data))} ${esc(l.inicio)}–${esc(l.fim)}`,body,'Salvar inspeção','qualidade','modal-wide');
 const cancel=$('#modal .modal-footer [data-action="fechar-modal"]');if(cancel)cancel.textContent=novo?'Pular':'Cancelar';
}
async function qualSalvar(form){
 const fd=new FormData(form),v=k=>String(fd.get(k)??'').trim();
 const defeitos=(data.defeitos||[]).map(d=>({defeito:d.id,quantidade:v('def_'+d.id)})).filter(d=>d.quantidade!==''&&Number(d.quantidade)>0);
 let def=v('defeituosas');
 if(def===''&&defeitos.length)def=String(defeitos.reduce((n,d)=>n+Number(d.quantidade),0));
 await window.GUT_API.qualidade('registro',{lancamento:v('lancamento'),inspecionadas:v('inspecionadas'),defeituosas:def,retrabalho:v('retrabalho'),refugo:v('refugo'),observacao:v('observacao'),defeitos});
}
/* cadastro de defeitos (Produtos e operações → Defeitos) */
function defeitosLista(){
 const ds=[...(data.defeitos||[])].sort((a,b)=>(b.ativo!==false)-(a.ativo!==false)||a.nome.localeCompare(b.nome));
 const uso={};(data.qualidade||[]).forEach(q=>(q.defeitos||[]).forEach(d=>uso[d.defeito]=(uso[d.defeito]||0)+Number(d.quantidade||0)));
 return `<section class="card"><div class="section-head"><div><h3 class="section-title">Defeitos de qualidade</h3><p class="section-sub">Lista geral do formulário de inspeção. Para deixar só os defeitos característicos de um produto, use <b>🔍 Qualidade</b> no cartão do produto. Desativar tira o defeito do formulário sem apagar o histórico.</p></div></div>
 <form id="defeitoForm" class="link-form q-def-form" data-edit><div class="field"><label for="defNome">Novo defeito</label><input class="input" id="defNome" name="nome" maxlength="80" required placeholder="ex.: Costura solta"></div><button class="btn btn-primary" type="submit">＋ Adicionar</button></form>
 <div class="table-wrap"><table class="table table-cards"><thead><tr><th>Defeito</th><th>Produtos com este defeito na lista</th><th>Peças registradas</th><th>Situação</th><th></th></tr></thead><tbody>${ds.length?ds.map(d=>`<tr class="${d.ativo===false?'row-off':''}">${td('Defeito',esc(d.nome),'strong card-title')}${td('Produtos',(()=>{const ps=(data.defeitosProduto||[]).filter(x=>String(x.defeito)===String(d.id)).map(x=>byId('produtos',x.produto)?.nome).filter(Boolean);return ps.length?ps.map(n=>'<span class="pill grey">'+esc(n)+'</span>').join(' '):'<span class="muted-small">todos (lista geral)</span>';})())}${td('Peças registradas',fNum(uso[d.id]||0),'num')}${td('Situação',d.ativo===false?'<span class="pill">Inativo</span>':'<span class="pill green">Ativo</span>')}${td('Ação',`<button class="text-btn" data-edit data-action="def-renomear" data-id="${esc(d.id)}">Renomear</button> <button class="text-btn" data-edit data-action="def-ativo" data-id="${esc(d.id)}">${d.ativo===false?'Reativar':'Desativar'}</button>`,'num')}</tr>`).join(''):'<tr><td colspan="5" class="empty-row">Nenhum defeito cadastrado.</td></tr>'}</tbody></table></div></section>`;
}
async function qualRun(fn,msg){try{await fn();await loadData();toast(msg);}catch(e){toast('Não foi possível salvar: '+(e.message||String(e)));}}
function qualPontos(prodId){
 const p=byId('produtos',prodId),rot=routeOf(prodId);
 if(!rot.length){toast('Vincule as operações ao produto primeiro (Operações e tempos).');return;}
 const body=`<input type="hidden" name="produto" value="${esc(prodId)}"><p class="q-intro">Marque em quais operações <b>deste produto</b> o apontamento abre o formulário de qualidade. Pode ser a última (revisão, embalagem) ou qualquer uma no meio, como o travete. Cada produto tem a sua marcação.</p>
  <div class="q-pontos">${rot.map(r=>`<label class="q-ponto"><input type="checkbox" name="r_${esc(r.id)}" ${r.qualidade?'checked':''}><span><b>${esc(r.etapa||'')}. ${esc(byId('processos',r.processo)?.nome||'')}</b>${r.final?' <span class="final-flag">FINAL</span>':''}</span></label>`).join('')}</div>
  ${temDefsProduto()?`<h4 class="q-sub">Defeitos característicos deste produto</h4>
  <p class="muted-small" style="margin:0 0 8px">Marque os defeitos que aparecem no formulário deste produto. Sem nenhum marcado, aparecem todos os defeitos ativos.</p>
  <div class="q-defs q-defs-check" id="qDefsCheck">${(data.defeitos||[]).filter(d=>d.ativo!==false).map(d=>`<label class="q-ponto"><input type="checkbox" name="d_${esc(d.id)}" ${defsProduto(prodId).includes(String(d.id))?'checked':''}><span>${esc(d.nome)}</span></label>`).join('')}</div>
  <div class="q-def-tools"><span class="q-add"><input class="input" id="qNovoDef" maxlength="80" placeholder="Novo defeito…" aria-label="Nome do novo defeito"><button type="button" class="btn btn-sm" data-action="qual-novo-def" data-produto="${esc(prodId)}" data-qmodo="check">＋ Criar defeito</button></span></div>`:''}`;
 showModal('Qualidade do produto',esc(p?.nome||''),body,'Salvar','qual_pontos','modal-wide');
}
async function qualPontosSalvar(form){
 const fd=new FormData(form),rot=routeOf(String(fd.get('produto')));
 const mud=rot.filter(r=>!!fd.get('r_'+r.id)!==!!r.qualidade);
 for(const r of mud)await window.GUT_API.qualidade('inspecao',{roteiro:r.id,ativo:!!fd.get('r_'+r.id)});
 const pid=String(fd.get('produto')),antes=defsProduto(pid).sort().join(','),marcados=(data.defeitos||[]).filter(d=>fd.get('d_'+d.id)).map(d=>String(d.id));
 if(temDefsProduto()&&marcados.sort().join(',')!==antes){await window.GUT_API.qualidade('produto_defeitos',{produto:pid,defeitos:marcados});return mud.length+1;}
 return mud.length;
}
function qualClick(name,el){
 const id=el?.dataset?.id;
 switch(name){
  case 'qual-abrir':qualAbrir(id,false);return true;
  case 'qual-pontos':qualPontos(id);return true;
  case 'qual-todos':{const g=$('#qDefs');if(g)g.classList.remove('q-filtrado');el.remove();return true;}
  case 'qual-novo-def':{const inp=$('#qNovoDef'),nome=String(inp?.value||'').trim();if(!nome){inp?.focus();return true;}
   const exist=(data.defeitos||[]).find(d=>d.nome.trim().toLowerCase()===nome.toLowerCase());
   (async()=>{try{
    let did=exist?.id;
    if(!did){const r=await window.GUT_API.qualidade('defeito',{nome});did=String(r.id);data.defeitos=[...(data.defeitos||[]),{id:did,nome,ativo:true}];}
    else if(exist.ativo===false){await window.GUT_API.qualidade('defeito',{id:did,ativo:true});exist.ativo=true;}
    const pid=el.dataset.produto,lista=defsProduto(pid);
    if(el.dataset.qmodo==='check'){const g=$('#qDefsCheck');if(g&&!g.querySelector(`[name="d_${did}"]`))g.insertAdjacentHTML('beforeend',`<label class="q-ponto"><input type="checkbox" name="d_${esc(did)}" checked><span>${esc(nome)}</span></label>`);else g?.querySelector(`[name="d_${did}"]`)?.click();}
    else{
     if(lista.length&&!lista.includes(String(did))){await window.GUT_API.qualidade('produto_defeitos',{produto:pid,defeitos:[...lista,String(did)]});data.defeitosProduto=[...(data.defeitosProduto||[]),{produto:String(pid),defeito:String(did)}];}
     const g=$('#qDefs');const ja=g?.querySelector(`[name="def_${did}"]`);
     if(ja){ja.closest('.q-def').classList.remove('q-extra');ja.focus();}
     else if(g){g.insertAdjacentHTML('beforeend',`<label class="q-def"><span>${esc(nome)}</span><input class="input" type="number" min="0" step="1" inputmode="numeric" name="def_${esc(did)}" placeholder="0" aria-label="Quantidade de ${esc(nome)}"></label>`);g.querySelector(`[name="def_${did}"]`).focus();}
    }
    inp.value='';toast('Defeito “'+nome+'” adicionado'+(lista.length||el.dataset.qmodo==='check'?' a este produto.':'.'));
   }catch(e){toast('Não foi possível adicionar: '+(e.message||String(e)));}})();
   return true;}
  case 'qual-excluir':if(!confirmar('Excluir a inspeção de qualidade deste apontamento? O apontamento continua.'))return true;closeModal();qualRun(()=>window.GUT_API.qualidade('registro_excluir',{lancamento:id}),'Inspeção excluída.');return true;
  case 'qual-inspecao':{const r=byId('roteiro',id);qualRun(()=>window.GUT_API.qualidade('inspecao',{roteiro:id,ativo:!r?.qualidade}),r?.qualidade?'Operação deixou de ser ponto de inspeção.':'Operação marcada como ponto de inspeção de qualidade.');return true;}
  case 'def-ativo':{const d=byId('defeitos',id);qualRun(()=>window.GUT_API.qualidade('defeito',{id,ativo:d?.ativo===false}),d?.ativo===false?'Defeito reativado.':'Defeito desativado (o histórico continua).');return true;}
  case 'def-renomear':{const d=byId('defeitos',id);showModal('Renomear defeito',esc(d?.nome||''),`<input type="hidden" name="id" value="${esc(id)}"><div class="field"><label for="defRen">Nome</label><input class="input" id="defRen" name="nome" required maxlength="80" value="${esc(d?.nome||'')}"></div>`,'Salvar','defeito_ren');return true;}
 }
 return false;
}

/* ===================== APONTAMENTOS ===================== */
function lancamentos(){
 const head=title('Apontamentos','Registre produção e ausências e consulte o histórico.')+subtabs();
 if(sub.lancamentos==='historico')return head+historico();
 if(sub.lancamentos==='ausencias')return head+ausenciasLista();
 if(sub.lancamentos==='horarios')return head+horariosJornada();
 return head+apontar();
}
function historico(){
 const rows=filteredRows(filters).sort((a,b)=>(b.data+b.fim+String(b.id).padStart(10,'0')).localeCompare(a.data+a.fim+String(a.id).padStart(10,'0')));
 const total=sums(rows);
 const active=Object.values(filters).filter(Boolean).length;
 return '<div class="card controls-panel"><details class="filter-box" id="filterBox"'+(filtersOpen?' open':'')+'><summary>Filtros'+(active?' <span class="pill blue">'+active+' ativo(s)</span>':'')+'</summary><div class="filters">'+
 '<label class="inline-date">De <input class="input" aria-label="Data inicial" type="date" id="filterInicio" value="'+esc(filters.inicio)+'"></label>'+
 '<label class="inline-date">Até <input class="input" aria-label="Data final" type="date" id="filterFim" value="'+esc(filters.fim)+'"></label>'+
 '<select class="select" id="filterFuncionario" aria-label="Filtrar funcionário">'+selectOpts('funcionarios',filters.funcionario,true,'Todos os funcionários')+'</select>'+
 '<select class="select" id="filterProduto" aria-label="Filtrar produto">'+selectOpts('produtos',filters.produto,true,'Todos os produtos')+'</select>'+
 '<select class="select" id="filterProcesso" aria-label="Filtrar operação">'+selectOpts('processos',filters.processo,true,'Todas as operações')+'</select>'+
 '<select class="select" id="filterSetor" aria-label="Filtrar setor">'+selectOpts('setores',filters.setor,true,'Todos os setores')+'</select>'+
 '<select class="select" id="filterGrupo" aria-label="Filtrar grupo"><option value="">Todos os grupos</option>'+(data.grupos||[]).filter(g=>!filters.setor||g.setor===filters.setor).map(g=>'<option value="'+esc(g.id)+'" '+(g.id===filters.grupo?'selected':'')+'>'+esc(g.nome)+'</option>').join('')+'</select>'+
 '<button class="btn btn-ghost" data-action="limpar-filtros">Limpar filtros</button></div></details>'+
 '<button class="btn btn-sm" data-action="exportar-csv">⇩ CSV</button>'+
 '<div class="stats-row"><span><b>'+total.total+'</b> registros</span><span><b>'+fNum(total.realizado)+'</b> peças</span><span><b>'+pct(total.eff)+'</b> eficiência</span><span><b>'+fNum(rows.filter(isFinished).reduce((n,l)=>n+Number(l.realizado||0),0))+'</b> prontas</span></div></div>'+
 '<section class="card">'+tableApontamentos(rows)+'<div class="pagination">'+rows.length+' registro(s) • meta histórica preservada</div></section>';
}

/* --- Apontamento: produção, ausência e ausência coletiva --- */
const novoEntry=(d)=>({volumes:[],bipeAtivo:false,modo:'producao',data:d||todayLocal(),funcionario:'',produto:'',roteiro:'',slot:'',inicio:'',fim:'',custom:false,realizado:'',
 ausTipo:'falta',ausMotivoId:'',ausAbonar:false,ausOutro:false,ausInicio:'',ausFim:'',motivo:'',colSetor:'',colInicio:'',colFim:'',consTipo:'proprio',consDe:'',consPecas:''});
const modoProd=m=>m==='producao'||m==='conserto';
let entry=novoEntry();
function resetEntry(){const bipe=!!entry.bipeAtivo,vols=(entry.volumes||[]).length===1?entry.volumes:[],prod=entry.produto;entry=novoEntry(entry.data);entry.bipeAtivo=bipe;if(bipe&&vols.length){entry.volumes=[{id:vols[0].id,q:''}];entry.produto=prod;}lastPreview=null;}
let lastPreview=null,previewSeq=0,previewTimer=null;
const activeSlots=()=>(data.horarios||[]).filter(h=>h.ativo!==false).sort((a,b)=>toMin(a.inicio)-toMin(b.inicio));
const activeEmployees=()=>data.funcionarios.filter(f=>f.ativo!==false);
const dayEntries=()=>(data.lancamentos||[]).filter(l=>l.funcionario===entry.funcionario&&String(l.data)===entry.data).sort((a,b)=>toMin(a.inicio)-toMin(b.inicio));
const dayAbsences=(func,d)=>(data.ausencias||[]).filter(a=>a.funcionario===func&&String(a.data)===d).sort((a,b)=>toMin(a.inicio)-toMin(b.inicio));
const slotDone=s=>entry.funcionario&&(dayEntries().some(l=>overlaps(l.inicio,l.fim,s.inicio,s.fim))||dayAbsences(entry.funcionario,entry.data).some(a=>overlaps(a.inicio,a.fim,s.inicio,s.fim)));
const DIAS=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const dowOf=d=>new Date(String(d)+'T12:00:00').getDay();
const jornadaDo=d=>(data.jornada||[]).find(j=>Number(j.dia)===dowOf(d));
const hhmm=min=>{min=Math.round(Number(min)||0);return Math.floor(min/60)+'h'+String(min%60).padStart(2,'0')};
function minutosAusencia(ini,fim,d){
 if(!ini||!fim||toMin(fim)<=toMin(ini))return 0;
 let m=toMin(fim)-toMin(ini);const j=jornadaDo(d);
 if(j&&j.ativo&&j.intervaloInicio&&j.intervaloFim)m-=Math.max(0,Math.min(toMin(fim),toMin(j.intervaloFim))-Math.max(toMin(ini),toMin(j.intervaloInicio)));
 return Math.max(0,m);
}
function nextFreeSlot(){const list=activeSlots();return list.find(s=>!slotDone(s))||null}
/* Horário sugerido: hoje, a última faixa já encerrada (ex.: após 9h → 08–09).
   Se ela já foi apontada para o funcionário, sugere a faixa encerrada mais recente ainda pendente. */
function defaultSlot(){
 const list=activeSlots();if(!list.length)return null;
 if(entry.data!==todayLocal())return entry.data<todayLocal()?(nextFreeSlot()||list[0]):list[0];
 const now=new Date(),nowMin=now.getHours()*60+now.getMinutes();
 const ended=list.filter(s=>toMin(s.fim)>toMin(s.inicio)&&toMin(s.fim)<=nowMin);
 if(!ended.length)return list[0];
 const pend=ended.filter(s=>!slotDone(s));
 return pend.length?pend[pend.length-1]:ended[ended.length-1];
}
function ensureEntryDefaults(){
 if(entry.funcionario&&!activeEmployees().some(f=>f.id===entry.funcionario))entry.funcionario='';
 if(entry.produto&&!byId('produtos',entry.produto))entry.produto='';
 if(entry.roteiro&&!routeOf(entry.produto).some(r=>r.id===entry.roteiro))entry.roteiro='';
 if(!entry.custom){
  if(!activeSlots().some(s=>s.id===entry.slot))entry.slot=defaultSlot()?.id||'';
  const s=byId('horarios',entry.slot);
  if(s){entry.inicio=s.inicio;entry.fim=s.fim}else{entry.custom=true}
 }
}
function routeOptions(){
 if(!entry.produto)return '<option value="">Escolha o produto primeiro</option>';
 const rot=routeOf(entry.produto);if(!rot.length)return '<option value="">Produto sem operações no roteiro</option>';
 const mine=new Set(byId('funcionarios',entry.funcionario)?.operacoes||[]);
 const opt=r=>`<option value="${esc(r.id)}" ${r.id===entry.roteiro?'selected':''}>${esc(r.etapa||'—')}. ${esc(byId('processos',r.processo)?.nome||r.processo)}${r.final?' (final)':''}</option>`;
 const a=rot.filter(r=>mine.has(r.id)),b=rot.filter(r=>!mine.has(r.id));
 return '<option value="">Selecione a operação</option>'+(!a.length?rot.map(opt).join(''):
  `<optgroup label="Operações do funcionário">${a.map(opt).join('')}</optgroup>`+(b.length?`<optgroup label="Outras operações">${b.map(opt).join('')}</optgroup>`:''));
}
function slotChips(){
 const slots=activeSlots();
 return slots.map(s=>{const done=slotDone(s),on=!entry.custom&&entry.slot===s.id;return `<button type="button" class="slot-chip${on?' active':''}${done?' done':''}" data-slot="${esc(s.id)}" aria-pressed="${on}" title="${done?'Já existe apontamento ou ausência neste horário':'Horário livre'}">${hourLabel(s.inicio,s.fim)}${done?' <span aria-hidden="true">✓</span>':''}</button>`}).join('')+
 `<button type="button" class="slot-chip slot-custom${entry.custom?' active':''}" data-slot="custom" aria-pressed="${entry.custom}">✎ Outro horário</button>`;
}
const AUS_LABEL={falta:'Falta',parcial:'Ausência',coletiva:'Ausência coletiva',desvio:'Desvio de função'};
/* Motivos de ausência cadastrados (por tipo) e abono */
const motivosDe=tipo=>(data.motivosAusencia||[]).filter(m=>m.ativo!==false&&(m.aplica==='todos'||m.aplica===tipo||(tipo==='coletiva'&&m.aplica==='parcial')));
const AUS_EFEITO={
 falta:a=>a?'Abonada: não conta no desconto de faltas da bonificação nem na eficiência da empresa.':'Conta no desconto de faltas da bonificação e como tempo parado na eficiência da empresa.',
 parcial:a=>a?'Abonada: o tempo não pesa na eficiência da empresa.':'O tempo entra como parado na eficiência da empresa.',
 desvio:a=>a?'Abonado: o tempo não pesa na eficiência da empresa.':'O tempo entra como não produtivo na eficiência da empresa e aparece separado nos relatórios.',
 coletiva:a=>a?'Abonada para todos: não pesa na eficiência da empresa.':'Entra como parado na eficiência da empresa.'};
let motivosAberto=false;
document.addEventListener('toggle',e=>{if(e.target.id==='motivosCard')motivosAberto=e.target.open;},true);
async function ausExtra(name,el){
 try{let r,msg;
  if(name==='aus-abonar'){r=await window.GUT_API.ausenciaExtra('abonar',{id:el.dataset.id||'',lote:el.dataset.lote||'',abonada:el.dataset.v==='1'});msg=el.dataset.v==='1'?'Abonada.':'Abono retirado.';}
  else if(name==='falta-abonar'){r=await window.GUT_API.ausenciaExtra('falta_abonar',{id:el.dataset.id,abonada:el.dataset.v==='1'});msg=el.dataset.v==='1'?'Falta abonada: não desconta na bonificação.':'Abono retirado.';}
  else if(name==='motivo-add'){const n=$('#mNome')?.value.trim();if(!n){toast('Digite o nome do motivo.');return;}r=await window.GUT_API.ausenciaExtra('motivo_salvar',{nome:n,aplica:$('#mAplica')?.value,abonar:!!$('#mAbonar')?.checked});msg='Motivo adicionado.';}
  else if(name==='motivos-sugeridos'){r=await window.GUT_API.ausenciaExtra('motivos_sugeridos',{});msg=r?.afetados?`${r.afetados} motivo(s) sugerido(s) adicionados.`:'Os motivos sugeridos já estão cadastrados.';}
  else if(name==='motivo-excluir'){const m=(data.motivosAusencia||[]).find(x=>x.id===el.dataset.id);if(!confirmar(`Excluir o motivo “${m?.nome||''}”?`))return;r=await window.GUT_API.ausenciaExtra('motivo_excluir',{id:el.dataset.id});msg=r?.acao==='inativado'?'O motivo já foi usado: foi desativado e some da lista.':'Motivo excluído.';}
  if(name==='falta-abonar')await loadBonus(true);
  await loadData();toast(msg);
 }catch(e){toast('Não foi possível salvar: '+(e.message||String(e)));}
}
function motivoCampo(tipo){
 const ms=motivosDe(tipo),outro=entry.ausOutro||!ms.length;
 const ph=tipo==='falta'?'Ex.: atestado, falta sem aviso':tipo==='desvio'?'Ex.: setup de máquina, organizando o setor':tipo==='coletiva'?'Ex.: café, reunião, falta de energia':'Ex.: chegou atrasado, consulta médica';
 return `<div class="field"><label for="ausMotivoSel">Motivo${ms.length?'':' (opcional)'}</label>${ms.length?`<select class="select" id="ausMotivoSel"><option value="">Selecione o motivo</option>${ms.map(m=>`<option value="${esc(m.id)}" ${m.id===entry.ausMotivoId?'selected':''}>${esc(m.nome)}${m.abonar?' · abona':''}</option>`).join('')}<option value="__outro" ${entry.ausOutro?'selected':''}>Outro (escrever)…</option></select>`:''}
  ${outro?`<input class="input${ms.length?' aus-outro':''}" id="ausMotivo" value="${esc(entry.motivo)}" placeholder="${ph}">`:''}</div>`;
}
function abonoCampo(tipo){return `<label class="switch-row aus-abono"><input type="checkbox" id="ausAbonar" ${entry.ausAbonar?'checked':''}> <span><b>${tipo==='desvio'?'Abonar este desvio':tipo==='falta'?'Abonar esta falta':'Abonar esta ausência'}</b><small id="ausEfeito">${esc(AUS_EFEITO[tipo](entry.ausAbonar))}</small></span></label>`;}
function motivosCard(){
 const ms=(data.motivosAusencia||[]).filter(m=>m.ativo!==false);
 const tipoTxt={falta:'Falta',parcial:'Ausência parcial',desvio:'Desvio de função',todos:'Todos'};
 return `<details class="card cad-grade" id="motivosCard"${ms.length&&!motivosAberto?'':' open'}><summary><span><b>Motivos de ausência</b><small>${ms.length} motivo(s) cadastrado(s) · usados em Apontar → Ausência</small></span><span class="muted-small">abrir</span></summary>
 <div class="cad-grade-body aus-motivos-body"><div>
  ${['falta','parcial','desvio','todos'].map(t=>{const l=ms.filter(m=>m.aplica===t);return l.length?`<h4>${tipoTxt[t]}</h4><div class="tag-edit">${l.map(m=>`<span class="tag-chip">${esc(m.nome)}${m.abonar?'<small>abona</small>':''}${canEdit()?`<button type="button" data-action="motivo-excluir" data-id="${esc(m.id)}" aria-label="Excluir motivo ${esc(m.nome)}">×</button>`:''}</span>`).join('')}</div>`:''}).join('')||'<p class="muted-small">Nenhum motivo ainda. Use os sugeridos ou cadastre os da empresa.</p>'}
 </div>${canEdit()?`<div><h4>Novo motivo</h4><div class="tag-add motivo-add"><input class="input" id="mNome" placeholder="Ex.: Chegou atrasado" autocomplete="off">
  <select class="select" id="mAplica"><option value="parcial">Ausência parcial</option><option value="falta">Falta</option><option value="desvio">Desvio de função</option><option value="todos">Todos</option></select>
  <label class="chk"><input type="checkbox" id="mAbonar"> abona</label><button type="button" class="btn" data-action="motivo-add">Adicionar</button></div>
  <button type="button" class="text-btn" data-action="motivos-sugeridos">+ Adicionar motivos sugeridos</button><small class="muted-small"> (atraso, consulta, atestado, setup de máquina, sem serviço, organização do setor…)</small></div>`:''}
 </div></details>`;
}
function dayList(){
 if(entry.modo==='coletiva'){
  const lotes={};(data.ausencias||[]).filter(a=>a.tipo==='coletiva'&&String(a.data)===entry.data).forEach(a=>{(lotes[a.lote]=lotes[a.lote]||{...a,n:0}).n++});
  const L=Object.values(lotes).sort((a,b)=>toMin(a.inicio)-toMin(b.inicio));
  return `<div class="section-head"><div><h3 class="section-title">Ausências coletivas · ${esc(fDate(entry.data))}</h3><p class="section-sub">${L.length} lançamento(s) neste dia</p></div></div>`+
  (L.length?`<div class="day-list">${L.map(a=>`<div class="day-row aus-row"><span class="day-hour">${esc(a.inicio)}–${esc(a.fim)}</span><span class="day-op">${esc(a.motivo||'Ausência coletiva')}<small>${a.n} funcionário(s) · ${hhmm(a.minutos)} cada</small></span><span></span><button type="button" class="text-btn danger-btn" data-edit data-action="aus-excluir-lote" data-id="${esc(a.lote)}">Excluir</button></div>`).join('')}</div>`:'<p class="muted-small day-empty">Nenhuma ausência coletiva nesta data.</p>');
 }
 if(!entry.funcionario)return '<p class="muted-small day-empty day-hint">Escolha um funcionário para ver os apontamentos e ausências dele no dia.</p>';
 const rows=dayEntries(),aus=dayAbsences(entry.funcionario,entry.data);const person=byId('funcionarios',entry.funcionario);const t=sums(rows);
 const minAus=aus.reduce((n,a)=>n+Number(a.minutos||0),0);
 const itens=[...rows.map(l=>({k:'p',ini:l.inicio,l})),...aus.map(a=>({k:'a',ini:a.inicio,a}))].sort((x,y)=>toMin(x.ini)-toMin(y.ini));
 return `<div class="section-head"><div><h3 class="section-title">${esc(first(person?.nome)||'Funcionário')} · ${esc(fDate(entry.data))}</h3><p class="section-sub">${rows.length} apontamento(s) · ${fNum(t.realizado)} peças · ${pct(t.eff)}${minAus?' · ausente '+hhmm(minAus):''}</p></div></div>`+
 (itens.length?`<div class="day-list">${itens.map(it=>{
  if(it.k==='a'){const a=it.a;return `<div class="day-row aus-row"><span class="day-hour">${esc(a.inicio)}–${esc(a.fim)}</span><span class="day-op">${esc(AUS_LABEL[a.tipo]||'Ausência')}${a.motivo&&a.motivo!==AUS_LABEL[a.tipo]?' · '+esc(a.motivo):''}<small>${hhmm(a.minutos)} ${a.tipo==='desvio'?'fora da produção':'sem produção'}${a.abonada?' · abonada':a.tipo==='falta'?' · entrou nas faltas da bonificação':''}</small></span><span></span>${a.tipo==='coletiva'?'<span class="pill grey">coletiva</span>':`<button type="button" class="text-btn danger-btn" data-edit data-action="aus-excluir" data-id="${esc(a.id)}">Excluir</button>`}</div>`}
  const l=it.l,eff=l.metaSnapshot?l.realizado*100/l.metaSnapshot:null;return `<div class="day-row"><span class="day-hour">${esc(l.inicio)}–${esc(l.fim)}</span><span class="day-op">${esc(byId('processos',l.processo)?.nome||'—')}<small>${esc(byId('produtos',l.produto)?.nome||'')}</small>${qualBadge(l)}${loteBadge(l)}</span><span class="day-qty">${fNum(l.realizado)}<small>/ ${fNum(l.metaSnapshot)}</small></span>${effPill(eff)}${btnLanc(l.id)}</div>`}).join('')}</div>`
 :'<p class="muted-small day-empty">Nenhum apontamento deste funcionário nesta data.</p>');
}
function funcOptions(){return '<option value="">Selecione o funcionário</option>'+activeEmployees().map(f=>`<option value="${esc(f.id)}" ${f.id===entry.funcionario?'selected':''}>${esc(f.nome)}</option>`).join('')}
function jornadaTxt(d){
 const j=jornadaDo(d);
 if(!j||!j.ativo)return `<div class="aus-info warn">⚠ ${esc(DIAS[dowOf(d)])} não tem jornada ativa. Ajuste em <b>Horários e jornada</b>.</div>`;
 return `<div class="aus-info">Turno de ${esc(DIAS[dowOf(d)].toLowerCase())}: <b>${esc(j.entrada)}–${esc(j.saida)}</b>${j.intervaloInicio?` · intervalo ${esc(j.intervaloInicio)}–${esc(j.intervaloFim)}`:''} · <b>${hhmm(j.minutos)}</b> de jornada.<br><small>A falta também é registrada em Bonificação → Faltas.</small></div>`;
}
function apontar(){
 if(!canEdit())return '<div class="notice">Seu perfil é somente leitura. Consulte a aba Histórico.</div>';
 if(!activeEmployees().length)return '<div class="notice">Cadastre funcionários antes de apontar.</div>';
 ensureEntryDefaults();
 const modo=entry.modo;
 const tabs=`<div class="modo-tabs" role="tablist">${[['producao','▤ Produção'],['conserto','🔧 Conserto'],['ausencia','⏸ Ausência'],['coletiva','👥 Ausência coletiva']].map(([k,l])=>`<button type="button" role="tab" class="modo-tab${modo===k?' active':''}" data-modo="${k}" aria-selected="${modo===k}">${l}</button>`).join('')}</div>`;
 const dataField=`<div class="field"><label for="entryData">Data</label><input class="input" type="date" id="entryData" value="${esc(entry.data)}" required></div>`;
 const funcField=`<div class="field"><label for="entryFuncionario">Funcionário</label><select class="select" id="entryFuncionario" required>${funcOptions()}</select></div>`;
 let body='';
 if(modo==='conserto'){
  const outros=activeEmployees().filter(f=>f.id!==entry.funcionario);
  if(!data.produtos.length)body='<div class="notice">Cadastre produtos com operações antes de apontar conserto.</div>';
  else body=`<div class="entry-grid">${dataField}${funcField.replace('>Funcionário<','>Quem está consertando<')}
  <div class="field"><label for="entryProduto">Produto</label><select class="select" id="entryProduto" required><option value="">Selecione o produto</option>${cadAtivos(data.produtos).map(p=>`<option value="${esc(p.id)}" ${p.id===entry.produto?'selected':''}>${esc(p.nome)}</option>`).join('')}</select></div>
  <div class="field"><label for="entryRoteiro">Operação consertada</label><select class="select" id="entryRoteiro" required ${entry.produto?'':'disabled'}>${routeOptions()}</select></div>
 </div>
 <div class="field"><label>De quem é a peça?</label><div class="aus-tipos">
  <button type="button" class="aus-tipo${entry.consTipo==='proprio'?' active':''}" data-constipo="proprio"><b>Dele mesmo</b><small>o tempo conta com 0 peças e baixa a eficiência dele</small></button>
  <button type="button" class="aus-tipo${entry.consTipo==='outro'?' active':''}" data-constipo="outro"><b>De outra pessoa</b><small>o tempo sai da conta dele e o ritmo fica preservado</small></button></div></div>
 ${entry.consTipo==='outro'?`<div class="field cons-de"><label for="consDe">Peça de quem <span class="muted-small">(opcional)</span></label><select class="select" id="consDe"><option value="">Não sei / não informar</option>${outros.map(f=>`<option value="${esc(f.id)}" ${f.id===entry.consDe?'selected':''}>${esc(f.nome)}</option>`).join('')}</select></div>`:''}
 <div class="field"><label>Horário do conserto</label><div class="slot-chips" id="slotChips">${slotChips()}</div>
  <div class="custom-time${entry.custom?'':' hidden'}" id="customTime">
   <label class="inline-date">Início <input class="input" type="time" id="entryInicio" value="${esc(entry.inicio)}"></label>
   <label class="inline-date">Fim <input class="input" type="time" id="entryFim" value="${esc(entry.fim)}"></label>
   <small class="muted-small">Informe exatamente o tempo gasto no conserto.</small>
  </div></div>
 <div class="entry-bottom">
  <div class="field qty-field"><label for="consPecas">Peças consertadas <span class="muted-small">(opcional)</span></label><input class="input qty-input" type="number" inputmode="numeric" min="0" step="1" id="consPecas" value="${esc(entry.consPecas)}" placeholder="—"></div>
  <div class="entry-preview" id="entryPreview"></div>
  <button type="submit" class="btn btn-primary entry-submit">Registrar conserto</button>
 </div>`;
 }else if(modo==='producao'){
  if(!data.produtos.length)body='<div class="notice">Cadastre produtos com operações antes de apontar produção.</div>';
  else body=`${bipeBar()}<div class="entry-grid">${dataField}${funcField}
  <div class="field"><label for="entryProduto">Produto</label><select class="select" id="entryProduto" required><option value="">Selecione o produto</option>${cadAtivos(data.produtos).map(p=>`<option value="${esc(p.id)}" ${p.id===entry.produto?'selected':''}>${esc(p.nome)}</option>`).join('')}</select></div>
  <div class="field"><label for="entryRoteiro">Operação</label><select class="select" id="entryRoteiro" required ${entry.produto?'':'disabled'}>${routeOptions()}</select></div>
 </div>
 <div class="field"><label>Horário</label><div class="slot-chips" id="slotChips">${slotChips()}</div>
  <div class="custom-time${entry.custom?'':' hidden'}" id="customTime">
   <label class="inline-date">Início <input class="input" type="time" id="entryInicio" value="${esc(entry.inicio)}"></label>
   <label class="inline-date">Fim <input class="input" type="time" id="entryFim" value="${esc(entry.fim)}"></label>
   <small class="muted-small">Use para períodos quebrados ou duas operações na mesma hora.</small>
  </div></div>
 <div class="entry-bottom">
  <div class="field qty-field"><label for="entryRealizado">Peças realizadas</label><input class="input qty-input" type="number" inputmode="numeric" min="0" step="1" id="entryRealizado" value="${esc(entry.realizado)}" placeholder="0" required ${(entry.volumes||[]).length>1?'readonly title="Soma das peças dos volumes bipados"':''}></div>
  <div class="entry-preview" id="entryPreview"></div>
  <button type="submit" class="btn btn-primary entry-submit">Registrar apontamento</button>
 </div>`;
 }else if(modo==='ausencia'){
  const min=minutosAusencia(entry.ausInicio,entry.ausFim,entry.data);
  body=`<div class="entry-grid aus-grid">${dataField}${funcField}</div>
 <div class="field"><label>Tipo de ausência</label><div class="aus-tipos">
  <button type="button" class="aus-tipo${entry.ausTipo==='falta'?' active':''}" data-austipo="falta"><b>Falta</b><small>dia inteiro — usa o turno do dia</small></button>
  <button type="button" class="aus-tipo${entry.ausTipo==='parcial'?' active':''}" data-austipo="parcial"><b>Ausência parcial</b><small>saiu cedo, chegou tarde, consulta…</small></button>
  <button type="button" class="aus-tipo${entry.ausTipo==='desvio'?' active':''}" data-austipo="desvio"><b>Desvio de função</b><small>setup, sem serviço, organizando o setor…</small></button></div></div>
 ${entry.ausTipo==='falta'?jornadaTxt(entry.data):`<div class="custom-time"><label class="inline-date">Início <input class="input" type="time" id="ausInicio" value="${esc(entry.ausInicio)}" required></label><label class="inline-date">Fim <input class="input" type="time" id="ausFim" value="${esc(entry.ausFim)}" required></label><small class="muted-small" id="ausMin">${min?hhmm(min)+(entry.ausTipo==='desvio'?' fora da produção':' de ausência')+' (sem contar o intervalo)':entry.ausTipo==='desvio'?'Informe o horário em que a pessoa ficou fora da produção.':'Informe o horário em que a pessoa não trabalhou.'}</small></div>`}
 <div class="entry-bottom aus-bottom">${motivoCampo(entry.ausTipo)}
 <button type="submit" class="btn btn-primary entry-submit">${entry.ausTipo==='falta'?'Registrar falta':entry.ausTipo==='desvio'?'Registrar desvio':'Registrar ausência'}</button></div>
 ${abonoCampo(entry.ausTipo)}
 <p class="muted-small aus-nota">${entry.ausTipo==='desvio'?'O desvio não altera a eficiência do funcionário: o tempo sai da conta dele, como se trabalhasse menos horas. Se ele estiver fazendo uma operação do roteiro (ex.: setup cadastrado como operação), aponte em Produção.':'A ausência não altera a eficiência do funcionário.'}</p>`;
 }else{
  const alvo=activeEmployees().filter(f=>!entry.colSetor||f.setor===entry.colSetor).filter(f=>!dayAbsences(f.id,entry.data).some(a=>a.tipo==='falta')).length;
  const min=minutosAusencia(entry.colInicio,entry.colFim,entry.data);
  body=`<div class="entry-grid">${dataField}
  <div class="field"><label for="colInicio">Início</label><input class="input" type="time" id="colInicio" value="${esc(entry.colInicio)}" required></div>
  <div class="field"><label for="colFim">Fim</label><input class="input" type="time" id="colFim" value="${esc(entry.colFim)}" required></div>
  <div class="field"><label for="colSetor">Para quem</label><select class="select" id="colSetor"><option value="">Todos os funcionários</option>${cadAtivos(data.setores).map(s=>`<option value="${esc(s.id)}" ${s.id===entry.colSetor?'selected':''}>Setor ${esc(s.nome)}</option>`).join('')}</select></div></div>
 <div class="entry-bottom aus-bottom">${motivoCampo('coletiva')}
 <button type="submit" class="btn btn-primary entry-submit" id="colSubmit">Lançar para ${alvo} funcionário(s)</button></div>
 ${abonoCampo('coletiva')}
 <p class="muted-small aus-nota" id="colInfo">${min?hhmm(min)+' para cada um. ':''}Não altera a eficiência de ninguém; entra só na eficiência da empresa. Quem tem falta no dia fica de fora.</p>`;
 }
 return `<section class="card entry-card">${tabs}<form id="entryForm" class="entry-form" autocomplete="off">${body}</form></section>
 <section class="card" id="entryDay">${dayList()}</section>`;
}
function refreshEntry(opts={}){
 ensureEntryDefaults();
 const chips=$('#slotChips');if(chips)chips.innerHTML=slotChips();
 const ct=$('#customTime');if(ct&&modoProd(entry.modo))ct.classList.toggle('hidden',!entry.custom);
 if(opts.route){const r=$('#entryRoteiro');if(r){r.innerHTML=routeOptions();r.disabled=!entry.produto;}}
 if(opts.times||!entry.custom){const i=$('#entryInicio'),f=$('#entryFim');if(i)i.value=entry.inicio;if(f)f.value=entry.fim;}
 const day=$('#entryDay');if(day)day.innerHTML=dayList();
 if(modoProd(entry.modo))schedulePreview();
}
function localPreview(){
 const r=byId('roteiro',entry.roteiro);if(!r)return null;
 const t=getTime(entry.funcionario,entry.produto,r.processo);
 const min=entry.inicio&&entry.fim?minutesBetween(entry.inicio,entry.fim):null;
 return {ok:true,segundos:t?.segundos,fonte:t?.fonte,nivel:t?.nivel,minutos:min,meta:min&&min<=720&&t?.segundos?Math.round(min*60/t.segundos):null,final:r.final,estimado:true};
}
function paintPreview(){
 const el=$('#entryPreview');if(!el)return;
 const p=lastPreview;
 if(entry.modo==='conserto'){
  const min=p?.minutos,outro=entry.consTipo==='outro';
  el.innerHTML=`<div><strong>Tempo do conserto</strong><b>${min?hhmm(min):'—'}</b><small>${min?fNum(min)+' min':'Verifique o horário'}</small></div>`+
  (outro?`<div><strong>Meta</strong><b>0</b><small>tempo fora da conta</small></div><div><strong>Eficiência dele</strong><b class="ok">Mantida</b><small>como se trabalhasse ${min?hhmm(min):''} a menos</small></div>`
        :`<div><strong>Meta</strong><b>${p?.meta!=null?fNum(p.meta):'—'}</b><small>peças que deixou de fazer</small></div><div><strong>Eficiência</strong><b class="low">0%</b><small>neste período</small></div>`);
  return;
 }
 const raw=String($('#entryRealizado')?.value??'').trim(),done=Number(raw);
 const meta=p?.meta,eff=meta&&raw!==''?done*100/meta:null;
 el.innerHTML=`<div><strong>Tempo</strong><b>${p?.segundos?fNum(p.segundos,1)+' s':'—'}</b><small>${p?.fonte?(p.fonte==='individual'?'Individual':'Padrão')+(p.nivel?' · nível '+esc(p.nivel):''):'Escolha a operação'}</small></div>`+
 `<div><strong>Meta</strong><b>${meta!=null?fNum(meta):'—'}</b><small>${p?.minutos?fNum(p.minutos)+' min':'Verifique o horário'}</small>${canEdit()&&entry.funcionario&&entry.roteiro?'<button type="button" class="meta-edit" data-action="ajustar-meta">✎ Ajustar meta</button>':''}</div>`+
 `<div><strong>Eficiência</strong><b class="${eff==null?'':eff>=100?'ok':eff>=85?'mid':'low'}">${pct(eff)}</b><small>${p?.final?'Operação final ✓':'&nbsp;'}</small></div>`;
}
function schedulePreview(){
 lastPreview=localPreview();paintPreview();
 clearTimeout(previewTimer);
 if(!window.GUT_API?.preview||!entry.roteiro||!entry.inicio||!entry.fim)return;
 previewTimer=setTimeout(async()=>{
  const seq=++previewSeq;
  try{const r=await window.GUT_API.preview({data:entry.data,funcionario:entry.funcionario,produto:entry.produto,roteiro:entry.roteiro,inicio:entry.inicio,fim:entry.fim});
   if(seq===previewSeq&&r?.ok){lastPreview=r;paintPreview();}}catch(_){/* mantém a estimativa local */}
 },250);
}
function afterEntryRender(){if(modoProd(entry.modo))schedulePreview()}
async function submitEntry(ev){
 ev.preventDefault();
 const form=ev.target,button=form.querySelector('[type="submit"]');
 const label0=button?.textContent;
 try{
  let msg;
  if(entry.modo==='producao'){
   const route=byId('roteiro',entry.roteiro);
   entry.realizado=String($('#entryRealizado')?.value||'').trim();
   if(!entry.funcionario)throw Error('Escolha o funcionário.');
   if(!entry.produto)throw Error('Escolha o produto.');
   if(!route)throw Error('Escolha a operação.');
   if(!entry.inicio||!entry.fim)throw Error('Escolha um horário ou informe início e fim.');
   const min=minutesBetween(entry.inicio,entry.fim);
   if(min<=0||min>720)throw Error('O período deve ser maior que zero e não superar 12 horas.');
   const total=Number(entry.realizado);
   if(entry.realizado===''||!Number.isInteger(total)||total<0)throw Error('Peças realizadas devem ser um número inteiro (0 ou mais).');
   const volsEnv=entry.bipeAtivo&&(entry.volumes||[]).length?entry.volumes.map(x=>({id:x.id,quantidade:entry.volumes.length===1?total:(Number(x.q)||0)})):null;
   if(volsEnv){const idx=volumeIndex();volsEnv.forEach(x=>{const it=idx.get(String(x.id));if(!it)return;const feito=feitoVolRot(x.id,route.id),cabe=Math.max(0,it.v.quantidade-feito);
    if(x.quantidade>cabe)throw Error(`OP ${it.c.op}: ${byId('processos',route.processo)?.nome||'esta operação'} já tem ${fNum(feito)} de ${fNum(it.v.quantidade)} peças do lote. ${cabe?'Só cabem mais '+fNum(cabe)+'.':'A operação já está completa.'}`);});}
   if(button){button.disabled=true;button.textContent='Gravando...'}
   const resEntry=await window.GUT_API.save('entry',{data:entry.data,funcionario:entry.funcionario,produto:entry.produto,processo:route.processo,roteiro:route.id,inicio:entry.inicio,fim:entry.fim,realizado:total,...(volsEnv?{volumes:volsEnv}:{})});
   if(route.qualidade&&resEntry?.id)abrirQualidadeDepois=resEntry.id;
   msg=`Apontamento registrado: ${first(byId('funcionarios',entry.funcionario)?.nome)} · ${hourLabel(entry.inicio,entry.fim)} · ${fNum(total)} peças.`;
  }else if(entry.modo==='conserto'){
   const route=byId('roteiro',entry.roteiro);
   entry.consPecas=String($('#consPecas')?.value||'').trim();
   if(!entry.funcionario)throw Error('Escolha quem está consertando.');
   if(!entry.produto)throw Error('Escolha o produto.');
   if(!route)throw Error('Escolha a operação consertada.');
   if(!entry.inicio||!entry.fim)throw Error('Escolha um horário ou informe início e fim.');
   const min=minutesBetween(entry.inicio,entry.fim);
   if(min<=0||min>720)throw Error('O período deve ser maior que zero e não superar 12 horas.');
   const pc=entry.consPecas===''?'':Number(entry.consPecas);
   if(pc!==''&&(!Number.isInteger(pc)||pc<0))throw Error('Peças consertadas devem ser um número inteiro.');
   if(button){button.disabled=true;button.textContent='Gravando...'}
   await window.GUT_API.save('entry',{data:entry.data,funcionario:entry.funcionario,produto:entry.produto,processo:route.processo,roteiro:route.id,inicio:entry.inicio,fim:entry.fim,realizado:0,
    tipo:entry.consTipo==='outro'?'conserto_outro':'conserto_proprio',consertoDe:entry.consTipo==='outro'?entry.consDe:'',pecasConsertadas:pc});
   const quem=first(byId('funcionarios',entry.funcionario)?.nome);
   msg=entry.consTipo==='outro'?`Conserto registrado: ${quem} consertou peça ${entry.consDe?'de '+first(byId('funcionarios',entry.consDe)?.nome):'de outra pessoa'} (${hhmm(min)}). Esse tempo não conta contra ${quem}.`
     :`Conserto próprio registrado: ${quem} · ${hhmm(min)} com 0 peças.`;
   const keep={modo:'conserto',consTipo:entry.consTipo};resetEntry();Object.assign(entry,keep);
  }else if(entry.modo==='ausencia'){
   entry.motivo=String($('#ausMotivo')?.value||'').trim();
   const extra={motivoId:entry.ausOutro?'':entry.ausMotivoId,abonada:!!entry.ausAbonar};
   if(motivosDe(entry.ausTipo).length&&!extra.motivoId&&!entry.motivo)throw Error('Escolha o motivo (ou “Outro” e escreva).');
   if(!entry.funcionario)throw Error('Escolha o funcionário.');
   const nome=first(byId('funcionarios',entry.funcionario)?.nome);
   if(entry.ausTipo==='falta'){
    const j=jornadaDo(entry.data);if(!j||!j.ativo)throw Error('Este dia da semana não tem jornada ativa. Ajuste em Horários e jornada.');
    if(button){button.disabled=true;button.textContent='Gravando...'}
    await window.GUT_API.ausencia('falta',{funcionario:entry.funcionario,data:entry.data,motivo:entry.motivo,...extra});
    msg=extra.abonada?`Falta abonada registrada: ${nome} · ${fDate(entry.data)}. Não conta no desconto da bonificação.`:`Falta registrada: ${nome} · ${fDate(entry.data)} (${hhmm(j.minutos)}). Também entrou nas faltas da bonificação.`;
   }else{
    if(!entry.ausInicio||!entry.ausFim||toMin(entry.ausFim)<=toMin(entry.ausInicio))throw Error('Informe início e fim da ausência (fim maior que início).');
    if(button){button.disabled=true;button.textContent='Gravando...'}
    await window.GUT_API.ausencia(entry.ausTipo==='desvio'?'desvio':'parcial',{funcionario:entry.funcionario,data:entry.data,inicio:entry.ausInicio,fim:entry.ausFim,motivo:entry.motivo,...extra});
    msg=`${entry.ausTipo==='desvio'?'Desvio de função'+(extra.abonada?' abonado':'')+' registrado':'Ausência'+(extra.abonada?' abonada':'')+' registrada'}: ${nome} · ${hourLabel(entry.ausInicio,entry.ausFim)}.`;
   }
  }else{
   entry.motivo=String($('#ausMotivo')?.value||'').trim();
   const extraC={motivoId:entry.ausOutro?'':entry.ausMotivoId,abonada:!!entry.ausAbonar};
   if(!entry.colInicio||!entry.colFim||toMin(entry.colFim)<=toMin(entry.colInicio))throw Error('Informe início e fim da ausência coletiva (fim maior que início).');
   if(button){button.disabled=true;button.textContent='Gravando...'}
   const r=await window.GUT_API.ausencia('coletiva',{data:entry.data,inicio:entry.colInicio,fim:entry.colFim,motivo:entry.motivo,setor:entry.colSetor,...extraC});
   msg=`Ausência coletiva lançada para ${fNum(r?.afetados||0)} funcionário(s): ${hourLabel(entry.colInicio,entry.colFim)}.`;
  }
  if(entry.modo!=='conserto')resetEntry();
  await loadData();
  toast(msg);
  if(abrirQualidadeDepois){const lid=abrirQualidadeDepois;abrirQualidadeDepois=null;qualAbrir(lid,true);}
 }catch(err){
  toast('Não foi possível salvar: '+(err.message||String(err)));
  if(button&&button.isConnected){button.disabled=false;button.textContent=label0||'Registrar'}
 }
}
async function excluirAusencia(payload,msg){
 try{await window.GUT_API.ausencia('excluir',payload);await loadData();toast(msg)}
 catch(err){toast('Não foi possível excluir: '+(err.message||String(err)))}
}

/* --- Lista de ausências --- */
let ausMes=todayLocal().slice(0,7);
function ausenciasLista(){
 const A=(data.ausencias||[]).filter(a=>String(a.data).slice(0,7)===ausMes);
 const lotes={},ind=[];
 A.forEach(a=>{if(a.tipo==='coletiva'){(lotes[a.lote]=lotes[a.lote]||{...a,n:0,total:0}).n++;lotes[a.lote].total+=Number(a.minutos||0);}else ind.push(a)});
 const linhas=[...Object.values(lotes).map(a=>({...a,col:true})),...ind].sort((a,b)=>(String(b.data)+b.inicio).localeCompare(String(a.data)+a.inicio));
 const soma=t=>A.filter(a=>a.tipo===t).reduce((n,a)=>n+Number(a.minutos||0),0);
 return `<div class="card controls-panel"><label class="inline-date">Mês <input type="month" class="input" id="ausMes" value="${esc(ausMes)}"></label>
 <div class="stats-row"><span><b>${A.filter(a=>a.tipo==='falta').length}</b> falta(s) · ${hhmm(soma('falta'))}</span><span><b>${A.filter(a=>a.tipo==='parcial').length}</b> parcial(is) · ${hhmm(soma('parcial'))}</span><span><b>${A.filter(a=>a.tipo==='desvio').length}</b> desvio(s) · ${hhmm(soma('desvio'))}</span><span><b>${Object.keys(lotes).length}</b> coletiva(s) · ${hhmm(soma('coletiva'))} somadas</span><span><b>${hhmm(A.filter(a=>a.abonada).reduce((n,a)=>n+Number(a.minutos||0),0))}</b> abonado</span></div></div>
 ${motivosCard()}
 <section class="card"><div class="table-wrap"><table class="table table-cards"><thead><tr><th>Quem</th><th>Data</th><th>Tipo</th><th>Horário</th><th>Tempo</th><th>Motivo</th><th></th></tr></thead><tbody>
 ${linhas.length?linhas.map(a=>'<tr>'+td('Quem',a.col?'<b>'+a.n+' funcionário(s)</b>':esc(byId('funcionarios',a.funcionario)?.nome||'—'),'strong card-title')+td('Data',esc(fDate(a.data)),'num')+
  td('Tipo','<span class="pill '+(a.tipo==='falta'?'red-pill':a.tipo==='coletiva'?'blue':a.tipo==='desvio'?'violet':'amber')+'">'+esc(AUS_LABEL[a.tipo])+'</span>'+(a.abonada?' <span class="pill green">abonada</span>':''),'num')+td('Horário',esc(a.inicio)+'–'+esc(a.fim),'num')+
  td('Tempo',hhmm(a.minutos)+(a.col?' cada':''),'num')+td('Motivo',esc(a.motivo||'—'))+
  td('Ação',`<span class="lanc-actions"><button type="button" class="text-btn" data-edit data-action="aus-abonar" data-${a.col?'lote':'id'}="${esc(a.col?a.lote:a.id)}" data-v="${a.abonada?'0':'1'}">${a.abonada?'Tirar abono':'Abonar'}</button><button type="button" class="text-btn danger-btn" data-edit data-action="${a.col?'aus-excluir-lote':'aus-excluir'}" data-id="${esc(a.col?a.lote:a.id)}">Excluir</button></span>`,'num')+'</tr>').join('')
  :'<tr><td colspan="7" class="empty-row">Nenhuma ausência neste mês. Lance em Apontar → Ausência.</td></tr>'}
 </tbody></table></div></section>`;
}

/* --- Horários fixos e jornada --- */
let jornadaDraft=null;
function jornadaRows(){
 if(!jornadaDraft)jornadaDraft=[1,2,3,4,5,6,0].map(d=>{const j=(data.jornada||[]).find(x=>Number(x.dia)===d)||{dia:d,ativo:false,entrada:'07:00',saida:'17:00'};return {dia:d,ativo:!!j.ativo,entrada:j.entrada||'',saida:j.saida||'',intervaloInicio:j.intervaloInicio||'',intervaloFim:j.intervaloFim||''}});
 return jornadaDraft;
}
const jornadaMin=j=>{if(!j.ativo||!j.entrada||!j.saida||toMin(j.saida)<=toMin(j.entrada))return 0;let m=toMin(j.saida)-toMin(j.entrada);if(j.intervaloInicio&&j.intervaloFim&&toMin(j.intervaloFim)>toMin(j.intervaloInicio))m-=toMin(j.intervaloFim)-toMin(j.intervaloInicio);return Math.max(0,m)};
function horariosJornada(){
 const J=jornadaRows(),semana=J.reduce((n,j)=>n+jornadaMin(j),0);
 const list=(data.horarios||[]).slice().sort((a,b)=>toMin(a.inicio)-toMin(b.inicio));
 return `<section class="card"><div class="section-head"><div><h3 class="section-title">Jornada por dia da semana</h3><p class="section-sub">Usada para lançar falta de dia inteiro. Total da semana: <b id="jornadaSemana">${hhmm(semana)}</b></p></div><button type="button" class="btn btn-primary btn-sm" data-edit data-action="jornada-salvar">Salvar jornada</button></div>
 <div class="jornada-grid"><div class="jornada-head"><span>Dia</span><span>Entrada</span><span>Saída</span><span>Intervalo</span><span>Total</span></div>
 ${J.map(j=>`<div class="jornada-row${j.ativo?'':' off'}" data-jrow="${j.dia}"><label class="jornada-dia"><input type="checkbox" data-jd="${j.dia}" data-k="ativo" ${j.ativo?'checked':''}> ${DIAS[j.dia]}</label>
  <input class="input" type="time" data-jd="${j.dia}" data-k="entrada" value="${esc(j.entrada)}"><input class="input" type="time" data-jd="${j.dia}" data-k="saida" value="${esc(j.saida)}">
  <span class="jornada-int"><input class="input" type="time" data-jd="${j.dia}" data-k="intervaloInicio" value="${esc(j.intervaloInicio)}"><i>–</i><input class="input" type="time" data-jd="${j.dia}" data-k="intervaloFim" value="${esc(j.intervaloFim)}"></span>
  <b id="jt-${j.dia}">${j.ativo?hhmm(jornadaMin(j)):'folga'}</b></div>`).join('')}</div></section>
 <section class="card"><div class="section-head"><div><h3 class="section-title">Horários fixos de apontamento</h3><p class="section-sub">Aparecem como atalhos na aba Apontar. Inative os que não usa.</p></div></div>
 <div class="slot-admin">${list.length?list.map(h=>`<div class="slot-row${h.ativo===false?' off':''}"><b>${hourLabel(h.inicio,h.fim)}</b><span class="pill ${h.ativo===false?'grey':'green'}">${h.ativo===false?'Inativo':'Ativo'}</span>${cadBtn('slot',h)}</div>`).join(''):'<p class="muted-small">Nenhum horário cadastrado.</p>'}</div>
 <form id="slotForm" class="slot-form" data-edit><label class="inline-date">Início <input class="input" type="time" name="inicio" required></label><label class="inline-date">Fim <input class="input" type="time" name="fim" required></label><button class="btn btn-primary" type="submit">＋ Adicionar horário</button></form></section>`;
}
function jornadaInput(t){
 if(t.dataset.jd===undefined)return false;
 const j=jornadaRows().find(x=>String(x.dia)===t.dataset.jd);if(!j)return true;
 j[t.dataset.k]=t.type==='checkbox'?t.checked:t.value;
 const el=document.getElementById('jt-'+j.dia);if(el)el.textContent=j.ativo?hhmm(jornadaMin(j)):'folga';
 const row=document.querySelector(`[data-jrow="${j.dia}"]`);if(row)row.classList.toggle('off',!j.ativo);
 const s=document.getElementById('jornadaSemana');if(s)s.textContent=hhmm(jornadaRows().reduce((n,x)=>n+jornadaMin(x),0));
 return true;
}
async function saveJornada(){
 const J=jornadaRows();
 try{
  for(const j of J){if(!j.ativo)continue;const n=DIAS[j.dia];
   if(!j.entrada||!j.saida||toMin(j.saida)<=toMin(j.entrada))throw Error(n+': a saída deve ser depois da entrada.');
   if(!!j.intervaloInicio!==!!j.intervaloFim)throw Error(n+': informe início e fim do intervalo, ou deixe os dois vazios.');
   if(j.intervaloInicio&&(toMin(j.intervaloFim)<=toMin(j.intervaloInicio)||toMin(j.intervaloInicio)<toMin(j.entrada)||toMin(j.intervaloFim)>toMin(j.saida)))throw Error(n+': o intervalo deve ficar dentro do expediente.');}
  await window.GUT_API.ausencia('jornada',{dias:J.map(j=>({dia:j.dia,ativo:j.ativo,entrada:j.entrada||'07:00',saida:j.saida||'17:00',intervaloInicio:j.ativo?j.intervaloInicio:'',intervaloFim:j.ativo?j.intervaloFim:''}))});
  jornadaDraft=null;await loadData();toast('Jornada salva.');
 }catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}
async function submitSlot(ev){
 ev.preventDefault();
 const fd=new FormData(ev.target),inicio=String(fd.get('inicio')||''),fim=String(fd.get('fim')||'');
 try{
  if(!inicio||!fim||inicio===fim)throw Error('Informe início e fim diferentes.');
  await window.GUT_API.save('slot',{inicio,fim});
  await loadData();toast('Horário '+hourLabel(inicio,fim)+' salvo.');
 }catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}
async function toggleSlot(id,ativo){
 try{await window.GUT_API.save('slot_toggle',{id,ativo:ativo==='true'});await loadData();toast('Horário atualizado.')}
 catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}

/* ===================== FUNCIONÁRIOS ===================== */
function funcionarios(){
 const items=mostra(data.funcionarios).filter(f=>!search||[f.nome,f.matricula,byId('setores',f.setor)?.nome,byId('grupos',f.grupo)?.nome].join(' ').toLowerCase().includes(search.toLowerCase()));
 return title('Funcionários','Cadastre o funcionário e marque as operações que ele executa.','<button class="btn" data-action="ordem-funcionarios" data-edit>↕ Ordem na lista</button>'+btnNew('novo-funcionario','Cadastrar funcionário'))+
 '<div class="card controls-panel"><input id="employeeSearch" class="input search" placeholder="⌕ Buscar nome, matrícula, setor ou grupo..." aria-label="Buscar funcionário" value="'+esc(search)+'" /><div class="stats-row"><span><b>'+cadAtivos(data.funcionarios).length+'</b> funcionários</span><span><b>'+cadAtivos(data.setores).length+'</b> setores</span><span><b>'+cadAtivos(data.grupos).length+'</b> grupos</span></div></div>'+
 inativosBar(data.funcionarios,'funcionário(s) desativado(s)')+'<div class="data-grid">'+items.map(f=>
   '<article class="card employee-card'+offCls(f)+'"><div class="employee-top"><div class="employee-avatar">'+esc(initials(f.nome))+'</div><div style="flex:1"><div class="employee-name">'+esc(f.nome)+'</div><div class="employee-code">'+(f.matricula?'Matrícula '+esc(f.matricula):'Sem matrícula')+'</div></div>'+effPill(sums(data.lancamentos.filter(l=>l.funcionario===f.id)).eff)+'</div>'+
   ((f.setor||f.grupo)?'<div class="employee-info"><span>Setor / grupo</span><strong>'+esc(byId('setores',f.setor)?.nome||'Sem setor')+(f.grupo?' · '+esc(byId('grupos',f.grupo)?.nome||''):'')+'</strong></div>':'')+
   ((f.maquinas||[]).length?'<div><div class="eyebrow" style="color:#8998a8;letter-spacing:.7px;margin-bottom:8px">MÁQUINAS</div><div class="taglist">'+f.maquinas.map(id=>'<span class="tag">'+esc(byId('maquinas',id)?.nome||id)+'</span>').join('')+'</div></div>':'')+
   '<div><div class="eyebrow" style="color:#8998a8;letter-spacing:.7px;margin-bottom:8px">OPERAÇÕES QUE EXECUTA</div><div class="taglist">'+(empOps(f).length?empOps(f).map(r=>'<span class="tag">'+esc(opLabel(r))+'</span>').join(''):'<span class="tag">Nenhuma operação marcada</span>')+'</div></div>'+
   '<div class="employee-bottom">'+(f.ativo===false?'<span></span>':'<span class="pill green"><span class="badge-dot"></span>Ativo</span>')+'<div class="card-actions">'+cadBtn('employee',f)+'<button class="text-btn" data-action="ver-funcionario" data-id="'+esc(f.id)+'">Ver desempenho →</button></div></div></article>'
 ).join('')+'</div>';
}

/* ===================== ESTRUTURA ===================== */
function estrutura(){
 const sectors=mostra(data.setores),groups=mostra(data.grupos),machines=mostra(data.maquinas);
 const tb={setores:btnNew('novo-setor','Novo setor')+btnNew('novo-grupo','Novo grupo'),maquinas:btnNew('nova-maquina','Nova máquina'),funcoes:btnNew('nova-funcao','Nova função')}[sub.estrutura];
 const head=title('Estrutura da fábrica','Organize setores, grupos de produção, máquinas e equipes para o BI.',tb)+subtabs();
 if(sub.estrutura==='maquinas')return head+'<section class="card"><div class="section-head"><div><h3 class="section-title">Máquinas cadastradas</h3><p class="section-sub">'+cadAtivos(machines).length+' equipamento(s) disponíveis para atribuir aos funcionários.</p></div></div>'+
 '<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Código</th><th>Máquina</th><th>Tipo</th><th>Setor de referência</th><th>Operadores habilitados</th><th>Ações</th></tr></thead><tbody>'+
 (machines.length?machines.map(m=>'<tr class="'+offCls(m)+'">'+td('Máquina',esc(m.nome),'strong card-title')+td('Código',esc(m.codigo||'—'))+td('Tipo',esc(m.tipo||'—'))+td('Setor',esc(byId('setores',m.setor)?.nome||'Sem setor específico'))+td('Operadores',String(data.funcionarios.filter(f=>(f.maquinas||[]).includes(m.id)).length))+td('Ações',cadBtn('machine',m))+'</tr>').join(''):'<tr><td colspan="6" class="empty-row">Nenhuma máquina cadastrada.</td></tr>')+
 '</tbody></table></div></section>'+inativosBar(data.maquinas,'máquina(s) desativada(s)');
 if(sub.estrutura==='funcoes')return head+'<section class="card card-pad"><h3 class="section-title">Funções e competências</h3><p class="section-sub" style="margin-bottom:14px">Habilidades disponíveis para seleção no cadastro dos funcionários.</p>'+
 '<div class="notice" style="margin-bottom:14px"><b>Função não é operação.</b> Função é a competência da pessoa (ex.: costureira, revisora). As <b>operações</b> com tempo por peça ficam em <b>Produtos e operações → Tempos por produto</b>, e lá também dá para transformar uma função destas em operação.</div>'+
 '<div class="group-stack">'+(mostra(data.funcoes).map(f=>'<div class="group-line'+offCls(f)+'"><b>'+esc(f.nome)+'</b>'+cadBtn('function',f)+'</div>').join('')||'<span class="muted-small">Nenhuma função cadastrada.</span>')+'</div>'+inativosBar(data.funcoes,'função(ões) desativada(s)')+'</section>';
 return head+'<div class="notice hide-mobile"><strong>Hierarquia:</strong> cada funcionário tem um setor principal e pode integrar um grupo desse setor. Os lançamentos preservam o setor e grupo do momento da produção, mesmo após transferências.</div>'+
 inativosBar([...(data.setores||[]),...(data.grupos||[])],'setor(es)/grupo(s) desativado(s)')+'<div class="data-grid">'+(sectors.length?sectors.map(sec=>{
   const own=groups.filter(g=>g.setor===sec.id);
   const team=data.funcionarios.filter(f=>f.setor===sec.id);
   return '<article class="card structure-card'+offCls(sec)+'"><div class="eyebrow">SETOR PRODUTIVO</div><h3>'+esc(sec.nome)+'</h3>'+
    '<p class="muted-small">'+team.length+' funcionários · '+cadAtivos(own).length+' grupos</p>'+cadBtn('sector',sec)+
    '<div class="group-stack">'+(own.length?own.map(g=>'<div class="group-line'+offCls(g)+'"><div><b>'+esc(g.nome)+'</b><small>'+esc(g.codigo||'Grupo de produção')+'</small></div><span class="pill blue">'+data.funcionarios.filter(f=>f.grupo===g.id).length+' pessoas</span>'+cadBtn('group',g)+'</div>').join(''):'<div class="muted-small">Nenhum grupo cadastrado neste setor.</div>')+'</div>'+
    '<button class="btn" data-edit data-action="novo-grupo" data-id="'+esc(sec.id)+'" style="width:100%;margin-top:15px">＋ Criar grupo neste setor</button></article>';
 }).join(''):'<article class="card placeholder">Nenhum setor cadastrado. Comece em “Novo setor”.</article>')+'</div>';
}
/* ===================== PRODUTOS ===================== */
function produtos(){
 const tb={produtos:btnNew('novo-produto','Novo produto'),operacoes:btnNew('novo-processo','Nova operação'),tempos:btnNew('focar-vinculo','Vincular operação ao produto'),defeitos:''}[sub.produtos];
 const head=title('Produtos e operações','Cadastre produtos e operações e vincule cada operação ao produto com seu tempo padrão.',tb)+subtabs();
 if(sub.produtos==='operacoes')return head+operacoesLista();
 if(sub.produtos==='tempos')return head+temposPorProduto();
 if(sub.produtos==='defeitos')return head+defeitosLista();
 return head+inativosBar(data.produtos,'produto(s) desativado(s)')+(mostra(data.produtos).length?'<div class="data-grid">'+mostra(data.produtos).map(p=>{
  const rot=routeOf(p.id),final=rot.find(r=>r.final===true),total=rot.reduce((n,r)=>n+Number(r.tempo||0),0);
  return '<article class="card product-card'+offCls(p)+'"><div class="taglist" style="margin-bottom:10px">'+(p.codigo?'<span class="pill blue">'+esc(p.codigo)+'</span>':'')+'<span class="pill grey">'+rot.length+' operações</span>'+(rot.length?'<span class="pill grey">'+fNum(total/60,1)+' min/peça</span>':'')+'</div>'+
   '<h3>'+esc(p.nome)+'</h3><p>'+esc(p.descricao||'')+'</p>'+
   '<div class="product-final-status '+(final?'is-set':'')+'"><span>✓ PEÇAS PRONTAS</span><strong>'+(final?esc(byId('processos',final.processo)?.nome||''):'Operação final não definida')+'</strong></div>'+
   (()=>{const q=rot.filter(r=>r.qualidade);return '<div class="product-final-status q-status '+(q.length?'is-set':'')+'"><span>🔍 QUALIDADE</span><strong>'+(q.length?q.map(r=>esc(byId('processos',r.processo)?.nome||'')).join(', '):'Sem ponto de inspeção')+'</strong>'+(()=>{const n=defsProduto(p.id).length;return n?'<small>'+n+' defeito(s) característico(s)</small>':''})()+'</div>';})()+
   '<div class="product-actions"><button class="btn btn-primary" data-action="ver-tempos" data-id="'+esc(p.id)+'">Operações e tempos →</button><button class="btn" data-edit data-action="marcar-final" data-id="'+esc(p.id)+'">✓ Operação final</button><button class="btn" data-edit data-action="qual-pontos" data-id="'+esc(p.id)+'">🔍 Qualidade</button></div><div class="cad-foot">'+cadBtn('product',p)+'</div></article>';
 }).join('')+'</div>':'<div class="card placeholder"><h3>Nenhum produto cadastrado</h3><p>Comece em “Novo produto”.</p></div>');
}
function operacoesLista(){
 const procs=mostra(data.processos);
 return '<section class="card"><div class="section-head"><div><h3 class="section-title">Operações cadastradas</h3><p class="section-sub">'+cadAtivos(procs).length+' operação(ões). Uma operação pode ser usada em vários produtos.</p></div></div>'+
 '<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Operação</th><th>Código</th><th>Usada em</th><th>Ações</th></tr></thead><tbody>'+
 (procs.length?procs.map(o=>{const uses=data.roteiro.filter(r=>r.processo===o.id&&r.ativo!==false);return '<tr class="'+offCls(o)+'">'+td('Operação',esc(o.nome),'strong card-title')+td('Código',esc(o.codigo||'—'))+td('Usada em',uses.length?uses.map(r=>esc(byId('produtos',r.produto)?.nome||'')).join(', '):'<span class="muted-small">Nenhum produto</span>')+td('Ações',cadBtn('process',o))+'</tr>'}).join('')
  :'<tr><td colspan="4" class="empty-row">Nenhuma operação cadastrada. Use “Nova operação”.</td></tr>')+'</tbody></table></div></section>'+inativosBar(data.processos,'operação(ões) desativada(s)');
}
function temposPorProduto(){
 if(!cadAtivos(data.produtos).length)return '<div class="card placeholder"><h3>Cadastre um produto primeiro</h3><p>Depois volte aqui para vincular as operações e os tempos.</p></div>';
 if(!cadAtivos(data.produtos).some(x=>x.id===rotProd))rotProd=cadAtivos(data.produtos)[0].id;
 const p=byId('produtos',rotProd),todosRot=(data.roteiro||[]).filter(r=>r.produto===p.id),rot=mostra(todosRot).sort((a,b)=>(a.ativo===false)-(b.ativo===false)||(a.etapa||0)-(b.etapa||0)),used=new Set(cadAtivos(rot).map(r=>r.processo)),free=cadAtivos(data.processos).filter(o=>!used.has(o.id));
 const total=rot.filter(r=>r.ativo!==false).reduce((n,r)=>n+Number(r.tempo||0),0);
 return '<div class="card controls-panel"><label class="inline-date rot-pick">Produto <select class="select" id="rotProduto">'+cadAtivos(data.produtos).map(x=>'<option value="'+esc(x.id)+'" '+(x.id===p.id?'selected':'')+'>'+esc(x.nome)+'</option>').join('')+'</select></label>'+
 '<div class="stats-row"><span><b>'+cadAtivos(rot).length+'</b> operações</span><span><b>'+fNum(total,1)+' s</b> por peça ('+fNum(total/60,1)+' min)</span></div></div>'+
 '<section class="card"><div class="section-head"><div><h3 class="section-title">'+esc(p.nome)+' — operações e tempo padrão</h3><p class="section-sub">O tempo padrão vale para todos os funcionários até você definir um tempo individual em Níveis e tempos.</p></div><button class="btn btn-sm" data-edit data-action="marcar-final" data-id="'+esc(p.id)+'">✓ Operação final</button></div>'+
 linkFormHtml(p,free)+
 '<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Operação</th><th>Tempo padrão</th><th>Peças/hora</th><th>Funcionários</th><th>Inspeção de qualidade</th><th></th></tr></thead><tbody>'+
 (rot.length?rot.map(r=>'<tr class="'+offCls(r)+'">'+td('Operação',esc(r.etapa||'—')+'. '+esc(byId('processos',r.processo)?.nome||'')+(r.final?' <span class="final-flag">FINAL</span>':''),'strong card-title')+td('Tempo padrão',fNum(r.tempo,1)+' s','strong num')+td('Peças/hora',fNum(3600/r.tempo,1),'num')+td('Funcionários',String(data.funcionarios.filter(f=>(f.operacoes||[]).includes(r.id)).length),'num')+td('Inspeção de qualidade','<button class="q-toggle'+(r.qualidade?' on':'')+'" data-edit data-action="qual-inspecao" data-id="'+esc(r.id)+'" aria-pressed="'+(!!r.qualidade)+'" title="Ao apontar esta operação, abre o formulário de qualidade">'+(r.qualidade?'✓ Ponto de inspeção':'Não inspeciona')+'</button>')+td('Ação','<button class="text-btn" data-edit data-action="editar-tempo-padrao" data-id="'+esc(r.id)+'">Alterar tempo</button> '+cadBtn('route',r),'num')+'</tr>').join('')
  :'<tr><td colspan="6" class="empty-row">Nenhuma operação vinculada a este produto.</td></tr>')+'</tbody></table></div>'+
 inativosBar(todosRot,'operação(ões) removida(s) do roteiro')+'</section>';
}
function linkFormHtml(p,free){
 // funções da Estrutura que ainda não existem como operação também aparecem: escolher uma cria a operação com o mesmo nome
 const nomesOp=new Set((data.processos||[]).map(o=>String(o.nome||'').trim().toLowerCase()));
 const funcs=cadAtivos(data.funcoes).filter(f=>!nomesOp.has(String(f.nome||'').trim().toLowerCase()));
 const opts=(free.length?'<optgroup label="Operações cadastradas">'+free.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.nome)+(o.codigo?' ('+esc(o.codigo)+')':'')+'</option>').join('')+'</optgroup>':'')+
  (funcs.length?'<optgroup label="Funções da Estrutura (vira operação)">'+funcs.map(f=>'<option value="f:'+esc(f.id)+'">'+esc(f.nome)+'</option>').join('')+'</optgroup>':'')+
  '<option value="novo">＋ Nova operação (digitar o nome)…</option>';
 return '<form id="linkForm" class="link-form" data-edit><input type="hidden" name="produto" value="'+esc(p.id)+'">'+
  '<div class="field"><label for="linkProc">Operação</label><select class="select" id="linkProc" name="processo" required>'+(free.length||funcs.length?'':'<option value="" disabled selected>Nenhuma operação cadastrada ainda</option>')+opts+'</select></div>'+
  '<div class="field link-novo" hidden><label for="linkNovoNome">Nome da nova operação</label><input class="input" id="linkNovoNome" name="novoNome" maxlength="120" placeholder="ex.: Unir ombro"></div>'+
  '<div class="field"><label for="linkTempo">Tempo padrão (segundos por peça)</label><input class="input" type="number" id="linkTempo" name="tempo" min="0.001" step="0.001" required placeholder="ex.: 45"></div>'+
  '<button class="btn btn-primary" type="submit">＋ Vincular ao produto</button></form>';
}
async function submitLink(ev){
 ev.preventDefault();
 const fd=new FormData(ev.target),produto=String(fd.get('produto')||''),processo=String(fd.get('processo')||''),tempo=Number(fd.get('tempo'));
 try{
  if(!produto||!processo||!(tempo>0))throw Error('Escolha a operação e informe um tempo positivo.');
  let proc=processo;
  if(processo==='novo'||processo.startsWith('f:')){
   const fun=processo.startsWith('f:')?byId('funcoes',processo.slice(2)):null;
   const nome=fun?fun.nome:String(fd.get('novoNome')||'').trim();
   if(!nome)throw Error('Digite o nome da nova operação.');
   const existente=(data.processos||[]).find(o=>String(o.nome).trim().toLowerCase()===nome.toLowerCase());
   proc=existente?existente.id:(await window.GUT_API.save('process',{nome,funcao:fun?fun.id:''})).id;
  }
  await window.GUT_API.save('linkprocess',{produto,processo:proc,tempo});
  rotProd=produto;await loadData();toast('Operação vinculada ao produto.');
 }catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}

/* ===================== NÍVEIS ===================== */
function niveis(){
 const head=title('Níveis e tempos','Tempo e nível de cada funcionário em cada operação que executa, com histórico preservado.')+subtabs();
 if(sub.niveis==='niveis'){
  const adm=data.perfil==='admin';if(adm&&!bonusData&&!bonusLoading&&!bonusErr)loadBonus();
  const NS={};(bonusData?.niveisSalario||[]).forEach(x=>NS[x.nivel]=x.salario);
  const salBox=n=>!adm?'':!bonusData?'<div class="level-sal muted-small">'+(bonusErr?esc(bonusErr):'Carregando salário…')+'</div>':
   `<div class="level-sal"><label for="nsal-${esc(n.id)}">Salário básico do nível</label><div class="level-sal-row"><input class="input" type="number" min="0" step="0.01" inputmode="decimal" id="nsal-${esc(n.id)}" value="${NS[n.id]!=null?esc(NS[n.id]):''}" placeholder="0,00"><button class="btn btn-sm btn-primary" data-action="salvar-nivel-salario" data-id="${esc(n.id)}">Salvar</button></div><small>${NS[n.id]!=null?'Atual: '+brl(NS[n.id]):'Sem salário definido'}</small></div>`;
  return head+`<div class="level-cards">${data.niveis.map(n=>`<div class="card level-card"><div class="level-number">${esc(n.ordem||n.id)}</div><h3>${esc(n.nome)}</h3><p>${esc(n.descricao)}</p>${salBox(n)}</div>`).join('')}</div>`+
  (adm?'<div class="notice">O salário básico do nível é uma sugestão: em <b>Bonificação → Salários</b>, ao escolher o nível do funcionário o salário vem preenchido e pode ser ajustado antes de salvar. Mudar o valor aqui não altera salários já gravados.</div>':'')+`
<div class="notice"><strong>Metodologia:</strong> ao revisar o tempo ou o nível, os apontamentos anteriores continuam usando a meta histórica. Apontamentos com data retroativa usam o tempo que valia naquela data e hora.</div>`;}
 const all=activeEmployees(),emps=all.filter(f=>!nivFunc||f.id===nivFunc);
 const totalOps=all.reduce((n,f)=>n+empOps(f).length,0);
 const filtro=`<div class="card controls-panel"><select class="select" id="nivFuncionario" aria-label="Filtrar funcionário"><option value="">Todos os funcionários</option>${all.map(f=>`<option value="${esc(f.id)}" ${f.id===nivFunc?'selected':''}>${esc(f.nome)}</option>`).join('')}</select><div class="stats-row"><span><b>${totalOps}</b> operações vinculadas</span><span><b>${data.tempos.length}</b> com tempo individual</span></div></div>`;
 return head+filtro+'<div class="op-people">'+emps.map(f=>{
  const ops=empOps(f).sort((a,b)=>opLabel(a).localeCompare(opLabel(b))||(a.etapa-b.etapa));
  const rows=ops.map(r=>{const t=timeFor(f.id,r.id),seg=Number(t?.segundos??r.tempo);
   return `<div class="op-row"><div class="op-name"><b>${esc(byId('processos',r.processo)?.nome||'Operação')}</b><small>${esc(byId('produtos',r.produto)?.nome||'')} · etapa ${esc(r.etapa||'—')}</small></div>`+
   `<div class="op-time"><b>${fNum(seg,1)} s</b><small>${t?'individual':'padrão'} · ${fNum(3600/seg,1)} pç/h</small></div>`+
   `<span class="pill ${t?.nivel?'blue':'grey'}">${t?.nivel?esc(nivelNome(t.nivel)):'Sem nível'}</span>`+
   `<button class="btn btn-sm" data-edit data-action="revisar-op" data-func="${esc(f.id)}" data-rot="${esc(r.id)}">Revisar</button></div>`}).join('');
  return `<section class="card op-person"><div class="op-head"><div class="employee-avatar">${esc(initials(f.nome))}</div><div class="op-who"><b>${esc(f.nome)}</b><small>${esc(byId('setores',f.setor)?.nome||'Sem setor')} · ${ops.length} operação(ões)</small></div><button class="text-btn" data-edit data-action="editar-funcionario" data-id="${esc(f.id)}">Editar operações</button></div>`+
  (rows||'<p class="muted-small op-empty">Nenhuma operação marcada. Use “Editar operações” para escolher o que este funcionário faz.</p>')+'</section>';
 }).join('')+'</div>';
}
function reviseOp(fid,rid,origem){
 const f=byId('funcionarios',fid),r=byId('roteiro',rid);
 if(!f||!r){toast('Operação não encontrada.');return;}
 const t=timeFor(fid,rid),seg=t?.segundos??r.tempo,doLanc=origem==='apontar';
 const metaH=seg>0?Math.round(3600/seg*10)/10:'';
 showModal(doLanc?'Ajustar meta individual':'Tempo individual e nível',esc(f.nome)+' · '+esc(opLabel(r)),
 `<div class="form-grid"><input type="hidden" name="funcionario" value="${esc(fid)}"><input type="hidden" name="produto" value="${esc(r.produto)}"><input type="hidden" name="processo" value="${esc(r.processo)}"><input type="hidden" name="roteiro" value="${esc(rid)}"><input type="hidden" name="origem" value="${esc(origem||'')}">`+
 `<div class="field"><label for="revMetaH">Meta por hora (peças)</label><input class="input" type="number" inputmode="decimal" min="0.1" step="0.1" id="revMetaH" value="${esc(metaH)}"><small class="muted-small">Padrão da operação: ${fNum(3600/r.tempo,1)} pç/h</small></div>`+
 inputField('segundos','Tempo individual (segundos/peça)','number',seg,'min="0.001" step="0.001"')+
 '<div class="field"><label for="nivel">Nível <small>(opcional — pode definir depois)</small></label><select class="select" id="nivel" name="nivel"><option value="">Sem nível definido</option>'+data.niveis.map(n=>'<option value="'+esc(n.id)+'" '+(String(t?.nivel??'')===String(n.id)?'selected':'')+'>'+esc(n.nome)+'</option>').join('')+'</select></div>'+
 `<div class="field full"><label for="motivo">Motivo da revisão</label><input class="input" name="motivo" id="motivo" value="${doLanc?'Ajuste da meta no lançamento':'Meta individual'}" required></div></div>`+
 `<div class="modal-tip" style="margin-top:14px">Tempo padrão do roteiro: ${fNum(r.tempo,1)} s. ${t?'Atual: '+fNum(t.segundos,1)+' s'+(t.nivel?', '+esc(nivelNome(t.nivel)):', sem nível')+' (desde '+esc(fDate(t.alteradoEm))+').':'Hoje usa o tempo padrão.'} A revisão vale para os apontamentos com data de hoje em diante, em qualquer horário do dia. Apontamentos já registrados mantêm a meta com que foram gravados.</div>`,
 'Salvar nova versão','time');
}
function config(){return title('Configurações','Integração com Supabase, segurança e sincronização.')+
 '<div class="notice"><b>Conectado ao Supabase:</b> cadastros e apontamentos são gravados no banco de dados, não no armazenamento local. Contas sem autorização não podem ler ou modificar os registros.</div>'+
 '<section class="card config-block"><h3>Ambiente conectado</h3><div class="config-grid">'+
 '<div class="config-fact"><span>Projeto</span><b>PROJETOS</b></div>'+
 '<div class="config-fact"><span>Schema de produção</span><b>APONTADOR DE PRODUÇÃO</b></div>'+
 '<div class="config-fact"><span>Usuário</span><b>'+esc(authorizedEmail||'Autenticado')+'</b></div>'+
 '<div class="config-fact"><span>Perfil</span><b>'+esc(data.perfil||'—')+'</b></div></div>'+
 '<div class="separator"></div><p>Use o botão abaixo para sincronizar todos os cadastros e apontamentos.</p>'+
 '<button class="btn btn-primary" data-action="sincronizar">↻ Atualizar dados do Supabase</button></section>'+
 '<section class="card config-block"><h3>Lotes recebidos</h3><p>Cadastre os clientes que mandam corte para a facção, lance cada lote recebido com prazo de entrega, imprima a etiqueta e bipe no apontamento para acompanhar o % pronto.</p>'+
 (data.perfil==='admin'?'<label class="switch-row"><input type="checkbox" data-action="cfg-corte-toggle" '+(data.usaCorte?'checked':'')+'> <span><b>Usar lotes recebidos</b><small>'+(data.usaCorte?'Ligado: menu “Lotes recebidos” e bipe no apontamento.':'Desligado.')+'</small></span></label>':'<p class="muted-small">'+(data.usaCorte?'Ligado nesta empresa.':'Desligado nesta empresa. Peça a um administrador para ligar.')+'</p>')+'</section>';
}

/* ===================== BONIFICAÇÃO ===================== */
let bonusMes=todayLocal().slice(0,7),bonusData=null,bonusLoading=false,bonusErr='',bonusErrMes='',rulesDraft=null,rulesDirty=false;
let exemplo={salario:2000,ef:90,efCol:90,faltas:0,funcionario:''};
const brl=n=>n==null||n===''?'—':Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const pctTxt=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const mesLabel=m=>{const [y,mm]=String(m||'').split('-');const n=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][Number(mm)-1];return n?n+' de '+y:m};
function bonusPctFor(ef,faixas){if(ef==null)return 0;const e=Math.floor(Number(ef));let p=0;for(const f of faixas)if(Number(f.min)<=e)p=Number(f.pct);return p}
function lossFor(n,regras){let p=0;for(const r of regras)if(Number(r.min)<=n)p=Number(r.perda);return p}
async function loadBonus(force){
 if(bonusLoading)return;
 if(!force&&bonusData&&bonusData.mes===bonusMes)return;
 bonusLoading=true;bonusErr='';
 try{bonusData=await window.GUT_API.bonus(bonusMes+'-01');if(!rulesDirty)rulesDraft=null;bonusErrMes='';}
 catch(e){bonusErr=e.message||String(e);bonusErrMes=bonusMes;}
 finally{bonusLoading=false;}
 if(page==='bonificacao'||page==='niveis')render();
}
function bonificacao(){
 const mesInput=`<label class="inline-date">Mês <input type="month" class="input" id="bonusMes" value="${esc(bonusMes)}"></label>`;
 const right=sub.bonificacao==='mes'?mesInput+'<button class="btn" data-action="bonus-csv">⇩ CSV</button>':sub.bonificacao==='regras'?'':mesInput;
 const head=title('Bonificação','Prêmio mensal por eficiência sobre o salário base, com desconto por faltas.',right)+subtabs();
 if(data.perfil!=='admin')return head+'<div class="notice">A bonificação é visível apenas para administradores.</div>';
 if(!bonusData||bonusData.mes!==bonusMes){
  if(bonusErrMes===bonusMes)return head+`<div class="notice">Não foi possível carregar a bonificação: ${esc(bonusErr)} <button class="text-btn" data-action="bonus-recarregar">Tentar novamente</button></div>`;
  loadBonus();return head+'<div class="card placeholder"><p>Calculando bonificação de '+esc(mesLabel(bonusMes))+'…</p></div>';
 }
 if(sub.bonificacao==='faltas')return head+bonusFaltas();
 if(sub.bonificacao==='salarios')return head+bonusSalarios();
 if(sub.bonificacao==='regras')return head+bonusRegras();
 return head+bonusMesView();
}
function bonusMesView(){
 const L=bonusData.linhas||[],com=L.filter(l=>l.meta>0),colAtiva=bonusData.config?.coletivaAtiva!==false,colBase=bonusData.config?.coletivaBase||'fabrica',colFab=colBase==='final'?bonusData.coletivas?.final:bonusData.coletivas?.fabrica,emp=bonusData.empresa||{};
 const soma=k=>L.reduce((n,l)=>n+Number(l[k]||0),0);
 const semSal=L.filter(l=>l.salario==null&&l.meta>0).length,brindes=L.filter(l=>l.brinde).length,crono=L.filter(l=>l.cronoanalise).length;
 const tr=l=>{const alerts=[];
  if(l.brinde)alerts.push('<span class="pill green">🎁 Brinde</span>');
  if(l.cronoanalise)alerts.push('<span class="pill amber">⏱ Cronoanálise + avaliar nível</span>');
  else if(l.mesesAcima100>0&&l.eficiencia>100)alerts.push('<span class="pill grey">'+l.mesesAcima100+'/3 meses acima de 100%</span>');
  if(l.salario==null&&l.meta>0)alerts.push('<span class="pill red-pill">Sem salário</span>');
  return '<tr>'+td('Funcionário',esc(l.nome),'strong card-title')+
  td('Eficiência',l.meta>0?effPill(l.eficiencia):'<span class="muted-small">sem apontamentos</span>','num')+
  td('Bônus',pctTxt(l.percentualBonus),'num')+td('Salário base',brl(l.salario),'num')+
  td('Bônus individual',brl(l.bonusBruto),'num')+
  (colAtiva?td('Coletiva',l.meta>0&&l.eficienciaColetiva!=null?pctTxt(+Number(l.eficienciaColetiva).toFixed(1))+' → '+pctTxt(l.percentualColetivo)+'<small class="cell-sub">'+brl(l.bonusColetivoBruto)+'</small>':'—','num'):'')+
  td('Faltas',l.faltas?(l.faltas+' (−'+pctTxt(l.perdaPercentual)+')'):'0','num')+
  td('Ausências',l.minutosAusencia?hhmm(l.minutosAusencia):'—','num')+
  td('Prêmio',brl(l.bonus),'strong num')+td('Total a receber',brl(l.total),'strong num')+
  td('Alertas',alerts.join(' ')||'—','card-wide')+'</tr>'};
 return `<div class="grid-kpis bonus-kpis">
 <article class="card kpi"><div class="kpi-top"><span>Prêmios do mês</span><span class="kpi-icon">R$</span></div><div class="kpi-value">${brl(soma('bonus'))}</div><div class="kpi-foot">${com.length} funcionário(s) com apontamentos</div></article>
 <article class="card kpi"><div class="kpi-top"><span>Folha (salário + prêmio)</span><span class="kpi-icon">Σ</span></div><div class="kpi-value">${brl(L.reduce((n,l)=>n+Number(l.total||0),0))}</div><div class="kpi-foot">${semSal?'<strong style="color:#b43e43">'+semSal+' sem salário cadastrado</strong>':'Todos com salário cadastrado'}</div></article>
 <article class="card kpi"><div class="kpi-top"><span>Brindes (acima de 100%)</span><span class="kpi-icon">🎁</span></div><div class="kpi-value">${brindes}</div><div class="kpi-foot">${crono} alerta(s) de cronoanálise</div></article>
 <article class="card kpi kpi-empresa"><div class="kpi-top"><span>Eficiência da empresa</span><span class="kpi-icon">🏭</span></div><div class="kpi-value">${emp.eficienciaEmpresa!=null?pctTxt(+Number(emp.eficienciaEmpresa).toFixed(1)):'—'}</div><div class="kpi-foot">Considera ${hhmm(emp.minutosAusencia||0)} de ausências${emp.minutosAusenciaColetiva?' ('+hhmm(emp.minutosAusenciaColetiva)+' coletivas)':''}</div></article>
 <article class="card kpi"><div class="kpi-top"><span>Eficiência coletiva (${colBase==='final'?'peças prontas':'fábrica'})</span><span class="kpi-icon">👥</span></div><div class="kpi-value">${colFab!=null?pctTxt(+Number(colFab).toFixed(1)):'—'}</div><div class="kpi-foot">${colAtiva?'Meta coletiva ativa · base '+esc({final:'peças prontas',fabrica:'fábrica',setor:'setor',grupo:'grupo'}[colBase]):'Meta coletiva desativada'}</div></article>
 <article class="card kpi"><div class="kpi-top"><span>Faltas no mês</span><span class="kpi-icon">✕</span></div><div class="kpi-value">${(bonusData.faltas||[]).filter(f=>!f.abonada).length}</div><div class="kpi-foot">${L.filter(l=>l.faltas).length} funcionário(s) com desconto</div></article>
 </div>
 <section class="card"><div class="section-head"><div><h3 class="section-title">Fechamento de ${esc(mesLabel(bonusMes))}</h3><p class="section-sub">Eficiência do mês = peças realizadas ÷ meta (tempo individual), só no tempo trabalhado — ausências não reduzem a eficiência do funcionário. Faixa pela eficiência arredondada para baixo.</p></div></div>
 <div class="table-wrap sticky-table"><table class="table table-cards"><thead><tr><th>Funcionário</th><th>Eficiência</th><th>Bônus</th><th>Salário base</th><th>Bônus individual</th>${colAtiva?'<th>Meta coletiva</th>':''}<th>Faltas</th><th>Ausências</th><th>Prêmio</th><th>Total a receber</th><th>Alertas</th></tr></thead><tbody>${L.length?L.map(tr).join(''):'<tr><td colspan="11" class="empty-row">Nenhum funcionário.</td></tr>'}</tbody></table></div></section>`;
}
function bonusFaltas(){
 const F=bonusData.faltas||[],ini=bonusMes+'-01',hoje=todayLocal(),def=hoje.slice(0,7)===bonusMes?hoje:ini;
 const porFunc={};F.filter(f=>!f.abonada).forEach(f=>porFunc[f.funcionario]=(porFunc[f.funcionario]||0)+1);
 return `<section class="card"><form id="faltaForm" class="falta-form"><b>Registrar falta</b>
 <select class="select" name="funcionario" required>${activeEmployees().map(f=>`<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('')}</select>
 <label class="inline-date">Data <input class="input" type="date" name="data" value="${esc(def)}" required></label>
 <input class="input" name="observacao" placeholder="Observação (opcional)">
 <button class="btn btn-primary" type="submit">＋ Registrar</button></form></section>
 <section class="card"><div class="section-head"><div><h3 class="section-title">Faltas de ${esc(mesLabel(bonusMes))}</h3><p class="section-sub">${F.filter(f=>!f.abonada).length} falta(s)${F.some(f=>f.abonada)?` e ${F.filter(f=>f.abonada).length} abonada(s), que não descontam`:''}. O desconto segue a regra cadastrada em Regras.</p></div></div>
 <div class="table-wrap"><table class="table table-cards"><thead><tr><th>Funcionário</th><th>Data</th><th>No mês</th><th>Observação</th><th></th></tr></thead><tbody>
 ${F.length?F.map(f=>'<tr>'+td('Funcionário',esc(byId('funcionarios',f.funcionario)?.nome||'—'),'strong card-title')+td('Data',esc(fDate(f.data)),'num')+td('No mês',f.abonada?'<span class="pill green">abonada</span>':(porFunc[f.funcionario]||0)+' falta(s)','num')+td('Observação',esc(f.observacao||'—'))+td('Ação',`<span class="lanc-actions"><button class="text-btn" data-action="falta-abonar" data-id="${esc(f.id)}" data-v="${f.abonada?'0':'1'}">${f.abonada?'Tirar abono':'Abonar'}</button><button class="text-btn danger-btn" data-action="falta-excluir" data-id="${esc(f.id)}">Excluir</button></span>`,'num')+'</tr>').join(''):'<tr><td colspan="5" class="empty-row">Nenhuma falta registrada neste mês.</td></tr>'}
 </tbody></table></div></section>`;
}
function bonusSalarios(){
 const S={};(bonusData.salarios||[]).forEach(s=>S[s.funcionario]=s);
 const NS={};(bonusData.niveisSalario||[]).forEach(x=>NS[x.nivel]=x.salario);
 return `<div class="notice">O salário salvo aqui vale a partir de <b>${esc(mesLabel(bonusMes))}</b> (mês selecionado acima). Os meses anteriores mantêm o valor que tinham.</div>
 <section class="card"><div class="table-wrap"><table class="table table-cards"><thead><tr><th>Funcionário</th><th>Salário base vigente</th><th>Desde</th><th>Nível</th><th>Novo salário</th><th></th></tr></thead><tbody>
 ${activeEmployees().map(f=>{const s=S[f.id];return '<tr>'+td('Funcionário',esc(f.nome),'strong card-title')+td('Salário vigente',brl(s?.salario),'num')+td('Desde',s?esc(fDate(s.desde).slice(3)):'—','num')+
  td('Nível',`<select class="select sal-nivel" id="snv-${esc(f.id)}" data-func="${esc(f.id)}"><option value="">Sem nível</option>${data.niveis.map(n=>`<option value="${esc(n.id)}" ${String(s?.nivel??'')===String(n.id)?'selected':''}>${esc(n.nome)}${NS[n.id]!=null?' · '+brl(NS[n.id]):''}</option>`).join('')}</select>`)+
  td('Novo salário',`<input class="input sal-input" type="number" min="0" step="0.01" inputmode="decimal" id="sal-${esc(f.id)}" value="${s?esc(s.salario):''}" placeholder="0,00">`)+
  td('Ação',`<button class="btn btn-sm btn-primary" data-action="salvar-salario" data-id="${esc(f.id)}">Salvar</button>`,'num')+'</tr>'}).join('')}
 </tbody></table></div></section>`;
}
/* --- Regras: layout no estilo da tabela de bonificação progressiva --- */
function draft(){
 if(!rulesDraft){
  const cp=a=>(a||[]).map(f=>({min:Number(f.min),pct:Number(f.pct)}));
  const cfg=bonusData.config||{};
  rulesDraft={faixas:cp(bonusData.faixas),faixasColetiva:cp(bonusData.faixasColetiva),
   faltas:(bonusData.regrasFaltas||[]).map(r=>({min:Number(r.min),perda:Number(r.perda)})),
   config:{coletivaAtiva:cfg.coletivaAtiva!==false,coletivaBase:cfg.coletivaBase||'fabrica',coletivaDescontaFaltas:cfg.coletivaDescontaFaltas!==false}};
 }
 return rulesDraft;
}
const sortedBy=kind=>(draft()[kind]||[]).slice().sort((a,b)=>a.min-b.min);
function sortedFaixas(){return sortedBy('faixas')}
const BASES={final:'das peças prontas (operação final)',fabrica:'da fábrica toda',setor:'do setor do funcionário',grupo:'do grupo do funcionário'};
function regraTexto(fx){
 if(!fx.length)return null;
 const steps=fx.slice(1).map((f,i)=>+(f.pct-fx[i].pct).toFixed(3)),linear=steps.length&&steps.every(s=>s===steps[0])&&fx.slice(1).every((f,i)=>f.min-fx[i].min===1);
 return {first:fx[0],last:fx[fx.length-1],linear,step:steps[0]};
}
function comoFunciona(){
 const fx=sortedFaixas(),r=regraTexto(fx);if(!r)return '<li>Nenhuma faixa cadastrada.</li>';
 const ex=fx.find(f=>f.min===90)||fx[Math.floor(fx.length/2)],d=draft(),rc=regraTexto(sortedBy('faixasColetiva'));
 return `<li>A bonificação é calculada sobre o salário base.</li>`+
 (r.linear?`<li>A partir de ${r.first.min}% de eficiência começa em ${pctTxt(r.first.pct)}; a cada 1% a mais, aumenta ${fNum(r.step,r.step%1?1:0)} ponto percentual.</li>`:`<li>Abaixo de ${r.first.min}% de eficiência não há bonificação.</li>`)+
 `<li>Exemplo: ao atingir ${ex.min}% de eficiência, o colaborador recebe ${pctTxt(ex.pct)} de bonificação sobre o salário base.</li>`+
 `<li>${r.last.min}% ou mais de eficiência = ${pctTxt(r.last.pct)} (teto).</li>`+
 (d.config.coletivaAtiva&&rc?`<li>Meta coletiva: soma-se de ${pctTxt(rc.first.pct)} a ${pctTxt(rc.last.pct)} conforme a eficiência ${BASES[d.config.coletivaBase]}.</li>`:'');
}
function exemploCalc(){
 const d=draft(),sal=Number(exemplo.salario||0),nf=Math.max(0,Math.floor(Number(exemplo.faltas||0)));
 const pct=bonusPctFor(exemplo.ef,sortedBy('faixas')),pctC=d.config.coletivaAtiva?bonusPctFor(exemplo.efCol,sortedBy('faixasColetiva')):0;
 const perda=lossFor(nf,d.faltas.slice().sort((a,b)=>a.min-b.min));
 const brutoI=sal*pct/100,brutoC=sal*pctC/100;
 const bonus=brutoI*(1-perda/100),bonusC=brutoC*(1-(d.config.coletivaDescontaFaltas?perda:0)/100);
 return {pct,pctC,sal,nf,perda,brutoI,brutoC,bonus,bonusC,desconto:(brutoI-bonus)+(brutoC-bonusC)};
}
function exemploHtml(){
 const d=draft(),c=exemploCalc();
 const linha=(bonusData?.linhas||[]).find(l=>l.funcionario===exemplo.funcionario);
 return `<div class="bn-ex-row bn-ex-func"><span>Funcionário</span><select class="select" id="exFuncionario"><option value="">Simulação livre</option>${activeEmployees().map(f=>`<option value="${esc(f.id)}" ${f.id===exemplo.funcionario?'selected':''}>${esc(f.nome)}</option>`).join('')}</select></div>
 ${exemplo.funcionario?`<p class="bn-ex-note">${linha?.salario==null?'⚠ Sem salário cadastrado — cadastre na aba Salários. ':''}Eficiência real de ${esc(mesLabel(bonusMes))}: ${linha?.meta>0?pctTxt(+Number(linha.eficiencia).toFixed(2)):'sem apontamentos'}.</p>`:''}
 <div class="bn-ex-row"><span>Salário base</span><i></i><input class="bn-ex-input" type="text" inputmode="decimal" id="exSalario" value="${esc(String(exemplo.salario).replace('.',','))}"></div>
 <div class="bn-ex-row"><span>Eficiência alcançada</span><i></i><input class="bn-ex-input" type="text" inputmode="decimal" id="exEf" value="${esc(String(exemplo.ef).replace('.',','))}"><em>%</em></div>
 <div class="bn-ex-row"><span>Bonificação correspondente</span><i></i><b id="exPct">${pctTxt(c.pct)}</b></div>
 <div class="bn-ex-row"><span>Valor da bonificação</span><i></i><b id="exBonus">${brl(c.bonus)}</b></div>
 ${d.config.coletivaAtiva?`<div class="bn-ex-sep">META COLETIVA</div>
 <div class="bn-ex-row"><span>Eficiência coletiva</span><i></i><input class="bn-ex-input" type="text" inputmode="decimal" id="exEfCol" value="${esc(String(exemplo.efCol).replace('.',','))}"><em>%</em></div>
 <div class="bn-ex-row"><span>Bonificação coletiva</span><i></i><b id="exPctC">${pctTxt(c.pctC)}</b></div>
 <div class="bn-ex-row"><span>Valor coletivo</span><i></i><b id="exBonusC">${brl(c.bonusC)}</b></div>`:''}
 <div class="bn-ex-sep bn-ex-sep-red">FALTAS</div>
 <div class="bn-ex-row"><span>Faltas no mês</span><i></i><input class="bn-ex-input" type="text" inputmode="numeric" id="exFaltas" value="${esc(exemplo.faltas)}"></div>
 <div class="bn-ex-row"><span>Desconto</span><i></i><b id="exDesc" class="${c.desconto>0?'bn-neg':''}">${exFaltasTxt(c)}</b></div>
 <div class="bn-ex-total"><span>TOTAL A RECEBER</span><div><b id="exTotal">${brl(c.sal+c.bonus+c.bonusC)}</b><small id="exConta">${exConta(c)}</small></div></div>`;
}
const exConta=c=>'('+brl(c.sal)+' + '+brl(c.bonus)+(draft().config.coletivaAtiva?' + '+brl(c.bonusC):'')+(c.desconto>0?' · já com −'+brl(c.desconto)+' de faltas':'')+')';
const exFaltasTxt=c=>c.nf?('Perde '+pctTxt(c.perda)+' do prêmio'+(draft().config.coletivaAtiva&&!draft().config.coletivaDescontaFaltas?' individual':'')+' → −'+brl(c.desconto)):'Sem desconto';
function bannerTxt(){
 const fx=sortedFaixas(),last=fx[fx.length-1],d=draft(),fc=sortedBy('faixasColetiva'),lc=fc[fc.length-1];
 return (last?`${last.min}% OU MAIS DE EFICIÊNCIA = ${pctTxt(last.pct)} DE BONIFICAÇÃO SOBRE O SALÁRIO BASE`:'')+(d.config.coletivaAtiva&&lc?` · META COLETIVA ATÉ +${pctTxt(lc.pct)}`:'');
}
function refreshRulesDerived(){
 const c=exemploCalc();
 const set=(id,v)=>{const el=document.getElementById(id);if(el)el.innerHTML=v};
 set('exPct',pctTxt(c.pct));set('exBonus',brl(c.bonus));set('exPctC',pctTxt(c.pctC));set('exBonusC',brl(c.bonusC));
 set('exTotal',brl(c.sal+c.bonus+c.bonusC));set('exConta',exConta(c));
 set('exDesc',exFaltasTxt(c));const de=document.getElementById('exDesc');if(de)de.classList.toggle('bn-neg',c.desconto>0);
 set('bnHow',comoFunciona());set('bnBanner',bannerTxt());
 const bar=document.getElementById('bnSaveBar');if(bar)bar.classList.toggle('dirty',rulesDirty);
}
function bnTable(kind,labelEf,labelPct){
 const d=draft(),fx=sortedBy(kind),last=fx[fx.length-1];
 return `<div class="bn-table-wrap"><div class="bn-table" style="--cols:${fx.length||1}">
  <div class="bn-col bn-col-label"><div class="bn-cell bn-label bn-label-ef">${labelEf}</div><div class="bn-cell bn-label bn-label-pct">${labelPct}</div></div>
  ${fx.map((f,i)=>`<div class="bn-col"><div class="bn-cell bn-ef"><input aria-label="Eficiência da coluna ${i+1}" data-tab="${kind}" data-i="${d[kind].indexOf(f)}" data-k="min" type="text" inputmode="numeric" value="${esc(f.min)}">${i===fx.length-1?'<small>OU MAIS</small>':''}</div><div class="bn-cell bn-pct"><input aria-label="Bonificação para ${esc(f.min)}%" data-tab="${kind}" data-i="${d[kind].indexOf(f)}" data-k="pct" type="text" inputmode="decimal" value="${esc(String(f.pct).replace('.',','))}"><span>%</span></div></div>`).join('')||'<div class="bn-col"><div class="bn-cell bn-ef">—</div><div class="bn-cell bn-pct">sem faixas</div></div>'}
 </div></div>
 <div class="bn-tools"><span>Gerar tabela:</span> começa em <input id="gen-${kind}-ini" type="number" value="${esc(fx[0]?.min??81)}" min="0">% com <input id="gen-${kind}-p0" type="text" inputmode="decimal" value="${esc(String(fx[0]?.pct??0.5).replace('.',','))}">%, somando <input id="gen-${kind}-st" type="text" inputmode="decimal" value="0,5"> ponto a cada 1%, até <input id="gen-${kind}-fim" type="number" value="${esc(last?.min??100)}">% <button type="button" class="bn-mini" data-action="tab-gerar" data-kind="${kind}">Gerar</button>
  <span class="bn-tools-sep"></span><button type="button" class="bn-mini" data-action="tab-add" data-kind="${kind}">＋ Coluna</button><button type="button" class="bn-mini" data-action="tab-del" data-kind="${kind}">− Última coluna</button></div>`;
}
function bonusRegras(){
 const d=draft(),fl=d.faltas.slice().sort((a,b)=>a.min-b.min),cfg=d.config,col=bonusData.coletivas||{};
 const efAtual=(cfg.coletivaBase==='fabrica'||cfg.coletivaBase==='final')?(col[cfg.coletivaBase]!=null?pctTxt(+Number(col[cfg.coletivaBase]).toFixed(1)):'sem apontamentos'):'varia por '+(cfg.coletivaBase==='setor'?'setor':'grupo');
 const ico='<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="3"/><rect x="13" y="27" width="5" height="9" fill="currentColor"/><rect x="21" y="22" width="5" height="14" fill="currentColor"/><rect x="29" y="17" width="5" height="19" fill="currentColor"/><path d="M12 24 L22 15 L27 19 L36 11" fill="none" stroke="currentColor" stroke-width="3"/><path d="M31 11 h5 v5" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
 return `<div class="bn-sheet">
 <header class="bn-hero"><div class="bn-hero-ico">${ico}</div><div><h2>TABELA DE <span>BONIFICAÇÃO PROGRESSIVA</span></h2><p>Mais desempenho, mais resultado, mais reconhecimento!</p></div></header>
 <div class="bn-section-title"><b>META INDIVIDUAL</b><small>eficiência do próprio funcionário no mês</small></div>
 ${bnTable('faixas','EFICIÊNCIA<br>(%)','BONIFICAÇÃO SOBRE O SALÁRIO<br>(SALÁRIO BASE)')}
 <div class="bn-section-title bn-section-col"><b>META COLETIVA</b><small>eficiência ${esc(BASES[cfg.coletivaBase])} · ${esc(mesLabel(bonusMes))}: ${esc(efAtual)}</small>
  <label class="bn-switch"><input type="checkbox" id="cfgColAtiva" ${cfg.coletivaAtiva?'checked':''}> Pagar meta coletiva</label>
  <label class="bn-switch">Base <select id="cfgColBase">${Object.entries({final:'Peças prontas (operação final)',fabrica:'Fábrica toda',setor:'Setor do funcionário',grupo:'Grupo do funcionário'}).map(([k,v])=>`<option value="${k}" ${cfg.coletivaBase===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label class="bn-switch"><input type="checkbox" id="cfgColFaltas" ${cfg.coletivaDescontaFaltas?'checked':''}> Faltas descontam também</label></div>
 <div class="${cfg.coletivaAtiva?'':'bn-off'}">${bnTable('faixasColetiva','EFICIÊNCIA<br>COLETIVA (%)','BONIFICAÇÃO<br>COLETIVA')}</div>
 <div class="bn-cards">
  <section class="bn-card"><h3 class="bn-card-h navy"><span>☑</span> COMO FUNCIONA?</h3><ul class="bn-how" id="bnHow">${comoFunciona()}</ul></section>
  <section class="bn-card bn-motto"><div class="bn-target">◎</div><p>DESEMPENHO<br>QUE GERA VALOR.<br><b>RESULTADO QUE<br>TRANSFORMA.</b><br>E RECONHECIMENTO<br><b>QUE MOTIVA!</b></p></section>
  <section class="bn-card"><h3 class="bn-card-h red"><span>▦</span> EXEMPLO PRÁTICO</h3><div class="bn-ex">${exemploHtml()}</div></section>
  <section class="bn-card"><h3 class="bn-card-h red"><span>▦</span> DESCONTO POR FALTAS</h3>
   <div class="bn-faltas">${fl.map(r=>`<div class="bn-fl-row"><div><input aria-label="Quantidade de faltas" data-fl="${d.faltas.indexOf(r)}" data-k="min" type="text" inputmode="numeric" value="${esc(r.min)}"> ${r===fl[fl.length-1]?'falta(s) ou mais':(r.min===1?'falta':'faltas')}</div><div>Perde <input aria-label="Percentual perdido" data-fl="${d.faltas.indexOf(r)}" data-k="perda" type="text" inputmode="decimal" value="${esc(String(r.perda).replace('.',','))}">% do prêmio${Number(r.perda)>=100?' <small>(sem bonificação)</small>':''}</div></div>`).join('')||'<p class="muted-small" style="padding:12px">Sem desconto por faltas.</p>'}</div>
   <div class="bn-fl-tools"><button type="button" class="bn-mini" data-action="fl-add">＋ Linha</button><button type="button" class="bn-mini" data-action="fl-del">− Última</button></div></section>
 </div>
 <div class="bn-banner"><span class="bn-star">★</span><b id="bnBanner">${bannerTxt()}</b></div>
 <section class="bn-rules"><h3><span>🏆</span> REGRAS DE EVOLUÇÃO E RECONHECIMENTO</h3><ol>
  <li>Ao atingir 3 meses consecutivos acima de 100% de eficiência, o colaborador passará por uma nova cronoanálise. <em>O sistema sinaliza no Fechamento do mês.</em></li>
  <li>Após a cronoanálise, o padrão de eficiência será readequado, retornando à faixa de 80% a 100%, conforme o novo tempo padrão definido. <em>Revise em Níveis e tempos.</em></li>
  <li>Toda vez que ultrapassar 100% de eficiência, o colaborador receberá um brinde especial da empresa, em comemoração ao resultado acima de 100%. <em>Marcado como 🎁 no fechamento.</em></li>
  <li>Após a nova cronoanálise, o colaborador será avaliado para progressão de nível. A empresa terá 5 níveis profissionais, definidos conforme as competências de cada colaborador.</li>
 </ol></section>
 <div class="bn-save${rulesDirty?' dirty':''}" id="bnSaveBar"><span>Alterações não salvas nas regras</span><button type="button" class="btn" data-action="regras-descartar">Descartar</button><button type="button" class="btn btn-primary" data-action="regras-salvar">Salvar regras</button></div>
 </div>`;
}
const num=v=>{const t=String(v??'').trim().replace(/\./g,'').replace(',','.');return t===''?NaN:Number(String(v).includes(',')?t:String(v).trim())};
function rulesInput(t){
 const d=draft();
 if(t.dataset.tab){const f=d[t.dataset.tab]?.[Number(t.dataset.i)];if(f){f[t.dataset.k]=num(t.value);rulesDirty=true;}}
 else if(t.dataset.fl!==undefined){const r=d.faltas[Number(t.dataset.fl)];if(r){r[t.dataset.k]=num(t.value);rulesDirty=true;}}
 else if(t.id==='exSalario')exemplo.salario=num(t.value)||0;
 else if(t.id==='exEf')exemplo.ef=num(t.value)||0;
 else if(t.id==='exEfCol')exemplo.efCol=num(t.value)||0;
 else if(t.id==='exFaltas')exemplo.faltas=Math.max(0,Math.floor(num(t.value)||0));
 else return false;
 refreshRulesDerived();return true;
}
function rulesConfig(t){
 const c=draft().config;
 if(t.id==='cfgColAtiva')c.coletivaAtiva=t.checked;
 else if(t.id==='cfgColBase')c.coletivaBase=t.value;
 else if(t.id==='cfgColFaltas')c.coletivaDescontaFaltas=t.checked;
 else return false;
 rulesDirty=true;render();return true;
}
function rulesAction(name,kind){
 const d=draft();
 if(name.startsWith('tab-')){
  const fx=sortedBy(kind);
  if(name==='tab-add'){const l=fx[fx.length-1];d[kind].push({min:l?l.min+1:81,pct:l?+(l.pct+0.5).toFixed(2):0.5});}
  else if(name==='tab-del'){if(fx.length)d[kind].splice(d[kind].indexOf(fx[fx.length-1]),1);}
  else if(name==='tab-gerar'){const g=s=>document.getElementById('gen-'+kind+'-'+s)?.value;
   const ini=Math.round(Number(g('ini'))),fim=Math.round(Number(g('fim'))),p0=num(g('p0')),st=num(g('st'));
   if(!(fim>=ini)||fim-ini>200||!(p0>=0)||!(st>=0)){toast('Confira os valores para gerar a tabela.');return;}
   d[kind]=[];for(let e=ini;e<=fim;e++)d[kind].push({min:e,pct:+(p0+(e-ini)*st).toFixed(2)});}
 }
 else if(name==='fl-add'){const fl=d.faltas.slice().sort((a,b)=>a.min-b.min),l=fl[fl.length-1];d.faltas.push({min:l?l.min+1:1,perda:l?Math.min(100,l.perda+25):10});}
 else if(name==='fl-del'){const fl=d.faltas.slice().sort((a,b)=>a.min-b.min);if(fl.length)d.faltas.splice(d.faltas.indexOf(fl[fl.length-1]),1);}
 rulesDirty=true;render();
}
async function saveRules(){
 const d=draft(),fx=sortedBy('faixas'),fc=sortedBy('faixasColetiva'),fl=d.faltas.slice().sort((a,b)=>a.min-b.min);
 try{
  for(const [nome,t] of [['individual',fx],['coletiva',fc]]){
   if(t.some(f=>!Number.isInteger(f.min)||f.min<0||!(f.pct>=0)))throw Error('Tabela '+nome+': cada coluna precisa de eficiência inteira e bonificação válida.');
   if(new Set(t.map(f=>f.min)).size!==t.length)throw Error('Tabela '+nome+': há eficiências repetidas.');
  }
  if(fl.some(r=>!Number.isInteger(r.min)||r.min<1||!(r.perda>=0&&r.perda<=100)))throw Error('Faltas: quantidade a partir de 1 e perda entre 0% e 100%.');
  if(new Set(fl.map(r=>r.min)).size!==fl.length)throw Error('Há quantidades de faltas repetidas.');
  await window.GUT_API.bonusSave('regras',{faixas:fx,faixasColetiva:fc,faltas:fl,config:d.config});
  rulesDirty=false;rulesDraft=null;await loadBonus(true);toast('Regras de bonificação salvas.');
 }catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}
async function bonusSaveAndReload(tipo,dados,msg){
 try{await window.GUT_API.bonusSave(tipo,dados);await loadBonus(true);toast(msg)}catch(err){toast('Não foi possível salvar: '+(err.message||String(err)))}
}
function bonusCsv(){
 const L=bonusData?.linhas||[];
 const rows=[['Mês','Funcionário','Matrícula','Realizado','Meta','Eficiência (%)','Faixa (%)','Bônus (%)','Salário base','Bônus individual','Eficiência coletiva (%)','Bônus coletivo (%)','Bônus coletivo','Faltas','Perda (%)','Desconto','Prêmio','Total a receber','Brinde','Cronoanálise'],
  ...L.map(l=>[bonusMes,l.nome,l.matricula||'',l.realizado,l.meta,l.eficiencia??'',l.eficienciaFaixa??'',l.percentualBonus,l.salario??'',l.bonusBruto,l.eficienciaColetiva??'',l.percentualColetivo??0,l.bonusColetivoBruto??0,l.faltas,l.perdaPercentual,l.desconto,l.bonus,l.total??'',l.brinde?'Sim':'Não',l.cronoanalise?'Sim':'Não'])];
 const s='﻿'+rows.map(r=>r.map(x=>'"'+(typeof x==='number'?String(x).replace('.',','):String(x??'')).replace(/"/g,'""')+'"').join(';')).join('\r\n');
 const blob=new Blob([s],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='gut-bonificacao-'+bonusMes+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV da bonificação exportado.');
}

/* ===================== MODAIS DE CADASTRO ===================== */
function selectField(name,label,arr,sel,required=true){return `<div class="field"><label for="${name}">${label}</label><select class="select" id="${name}" name="${name}" ${required?'required':''}>${!required?'<option value="">Selecione...</option>':''}${arr.map(x=>`<option value="${esc(x.id)}" ${String(sel)===String(x.id)?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></div>`}
const inputField=(name,label,type='text',val='',extra='')=>`<div class="field"><label for="${name}">${label}</label><input class="input" type="${type}" name="${name}" id="${name}" value="${esc(val)}" ${extra} required></div>`;
function showModal(head,subtitle,body,submit='Salvar',modalType='generic',size=''){ $('#overlay').classList.remove('hidden');$('#modal').classList.remove('hidden');$('#overlay').setAttribute('aria-hidden','false');$('#modal').innerHTML=`<div class="modal ${size}"><div class="modal-top"><div><h2>${head}</h2><p>${subtitle}</p></div><button class="icon-button" data-action="fechar-modal" aria-label="Fechar">×</button></div><form id="modalForm" data-type="${esc(modalType)}" data-submit-label="${esc(submit)}"><div class="modal-body">${body}</div><div class="modal-footer"><button type="button" class="btn" data-action="fechar-modal">Cancelar</button><button type="submit" class="btn btn-primary">${submit}</button></div></form></div>`;$('#modal').querySelector('input,select,button')?.focus() }
function closeModal(){if(typeof camParar==='function')camParar();$('#overlay').classList.add('hidden');$('#modal').classList.add('hidden');$('#overlay').setAttribute('aria-hidden','true');$('#modal').innerHTML=''}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast._timer);toast._timer=setTimeout(()=>t.classList.remove('show'),3600)}

function employeeGroupOptions(setor,sel=''){
 return '<option value="">Sem grupo específico</option>'+
 (data.grupos||[]).filter(g=>g.ativo!==false&&g.setor===setor).map(g=>
  '<option value="'+esc(g.id)+'" '+(String(g.id)===String(sel)?'selected':'')+'>'+esc(g.nome)+'</option>').join('');
}
function updateEmployeeGroups(){
 const select=$('#employeeGrupo'),sector=$('#setor');
 if(!select||!sector)return;
 const prev=select.value;
 select.innerHTML=employeeGroupOptions(sector.value,prev);
}
function optionalInput(name,label,value='',placeholder=''){
 return '<div class="field"><label for="'+esc(name)+'">'+esc(label)+'</label><input class="input" type="text" name="'+esc(name)+'" id="'+esc(name)+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'"></div>';
}
function newEmployee(id){
 const f=id?byId('funcionarios',id):null;
 if(id&&!f){toast('Funcionário não encontrado.');return;}
 const has=new Set(f?.operacoes||[]),setor=f?.setor||'';
 const prods=cadAtivos(data.produtos).filter(p=>routeOf(p.id).length);
 const body='<div class="emp-layout"><div class="emp-basic">'+
 inputField('nome','Nome do funcionário','text',f?.nome||'','autocomplete="off"')+
 optionalInput('matricula','Matrícula (opcional)',f?.matricula||'')+
 '<details class="opt-box"><summary>Estrutura da fábrica <small>(opcional'+(f?.setor?' · '+esc(byId('setores',f.setor)?.nome||''):'')+')</small></summary>'+
 '<div class="field"><label for="setor">Setor</label><select class="select" id="setor" name="setor"><option value="">Sem setor</option>'+cadAtivos(data.setores).map(x=>'<option value="'+esc(x.id)+'" '+(x.id===setor?'selected':'')+'>'+esc(x.nome)+'</option>').join('')+'</select></div>'+
 '<div class="field"><label for="employeeGrupo">Grupo</label><select id="employeeGrupo" name="grupo" class="select">'+employeeGroupOptions(setor,f?.grupo||'')+'</select></div>'+
 '<div class="field"><label>Máquinas</label><div class="checkbox-grid">'+(data.maquinas.length?cadAtivos(data.maquinas).map(m=>'<label class="checkbox-line"><input type="checkbox" name="maquinas" value="'+esc(m.id)+'" '+((f?.maquinas||[]).includes(m.id)?'checked':'')+'> '+esc(m.nome)+'</label>').join(''):'<p class="muted-small">Nenhuma máquina cadastrada.</p>')+'</div></div>'+
 '<div class="field"><label>Funções</label><div class="checkbox-grid">'+(data.funcoes.length?cadAtivos(data.funcoes).map(fn=>'<label class="checkbox-line"><input type="checkbox" name="funcoes" value="'+esc(fn.id)+'" '+((f?.funcoes||[]).includes(fn.id)?'checked':'')+'> '+esc(fn.nome)+'</label>').join(''):'<p class="muted-small">Nenhuma função cadastrada.</p>')+'</div></div>'+
 '</details></div>'+
 '<div class="emp-ops"><div class="emp-ops-head"><div><b>Operações que executa</b><small id="opsCount">'+has.size+' selecionada(s)</small></div><input class="input" id="opsSearch" placeholder="⌕ Filtrar produto ou operação" autocomplete="off"></div>'+
 (prods.length?'<div class="op-check">'+prods.map(p=>{const rot=routeOf(p.id),sel=rot.filter(r=>has.has(r.id)).length;
  return '<details class="op-group" data-prod="'+esc(p.id)+'"><summary class="op-group-head"><span class="op-toggle" aria-hidden="true"></span><b>'+esc(p.nome)+'</b><span class="pill '+(sel?'green':'grey')+'" data-count>'+sel+' de '+rot.length+'</span></summary><div class="op-body"><div class="op-body-tools"><button type="button" class="text-btn" data-opall="'+esc(p.id)+'">'+(sel===rot.length?'Desmarcar todas':'Marcar todas')+'</button></div><div class="op-items">'+
  rot.map(r=>'<label class="op-item" data-text="'+esc((p.nome+' '+(byId('processos',r.processo)?.nome||'')).toLowerCase())+'"><input type="checkbox" name="operacoes" value="'+esc(r.id)+'" '+(has.has(r.id)?'checked':'')+'><span>'+esc(r.etapa||'—')+'. '+esc(byId('processos',r.processo)?.nome||r.processo)+'</span><small>'+fNum(r.tempo,1)+' s</small></label>').join('')+'</div></div></details>';}).join('')+'</div>'
  :'<p class="notice">Nenhum produto com operações. Cadastre em Produtos e operações → Tempos por produto.</p>')+
 '</div></div>'+(f?'<input type="hidden" name="id" value="'+esc(f.id)+'">':'');
 showModal(f?'Editar funcionário':'Cadastrar funcionário','Marque as operações que ele executa. Em Níveis e tempos cada uma começa com o tempo padrão do produto.',body,f?'Salvar alterações':'Cadastrar funcionário',f?'employee_update':'employee','modal-wide');
}
function updateOpsCounters(){
 const form=$('#modalForm');if(!form)return;
 form.querySelectorAll('.op-group').forEach(g=>{const boxes=[...g.querySelectorAll('input[name=operacoes]')],n=boxes.filter(b=>b.checked).length;
  const pill=g.querySelector('[data-count]');pill.textContent=n+' de '+boxes.length;pill.className='pill '+(n?'green':'grey');
  const btn=g.querySelector('[data-opall]');if(btn)btn.textContent=n===boxes.length?'Desmarcar todas':'Marcar todas';});
 const c=$('#opsCount');if(c)c.textContent=form.querySelectorAll('input[name=operacoes]:checked').length+' selecionada(s)';
}
function newSector(){
 const body='<div class="form-grid">'+inputField('nome','Nome do setor')+optionalInput('descricao','Descrição (opcional)','', 'Ex.: Montagem, Inicialização, Finalização')+'</div>';
 showModal('Cadastrar setor','Os setores organizam a produção e os grupos no BI.',body,'Salvar setor','sector');
}
function newGroup(sectorId){
 if(!data.setores.length){newSector();return}
 const body='<div class="form-grid">'+selectField('setor','Setor do grupo',cadAtivos(data.setores),sectorId||data.setores[0]?.id)+
 inputField('nome','Nome do grupo')+optionalInput('codigo','Código (opcional)','', 'Ex.: MONT-01')+
 optionalInput('descricao','Descrição (opcional)')+'</div>';
 showModal('Cadastrar grupo de produção','Ex.: Setor Montagem → Grupo Montagem 1.',body,'Salvar grupo','group');
}
function newMachine(){
 const body='<div class="form-grid">'+inputField('nome','Nome da máquina')+
 optionalInput('codigo','Código da máquina (opcional)','', 'Ex.: RET-01')+
 optionalInput('tipo','Tipo da máquina (opcional)','', 'Ex.: Reta, Overloque, Galoneira')+
 selectField('setor','Setor de referência (opcional)',cadAtivos(data.setores),'',false)+
 optionalInput('descricao','Observações (opcional)')+'</div>';
 showModal('Cadastrar máquina','Depois você poderá selecionar esta máquina nos cadastros de funcionários.',body,'Salvar máquina','machine');
}
function newFunction(){
 const body='<div class="form-grid">'+inputField('nome','Nome da função')+optionalInput('descricao','Descrição (opcional)')+'</div>';
 showModal('Cadastrar função','A função ficará disponível como competência no cadastro de funcionários.',body,'Salvar função','function');
}
function setFinalOperation(productId){
 const prod=byId('produtos',productId);
 if(!prod){toast('Produto não encontrado.');return;}
 const rot=routeOf(productId);
 if(!rot.length){toast('Cadastre primeiro uma operação para este produto.');return;}
 const options='<option value="">Nenhuma operação final</option>'+rot.map(r=>'<option value="'+esc(r.id)+'" '+(r.final===true?'selected':'')+'>Etapa '+esc(r.etapa||'—')+' — '+esc(byId('processos',r.processo)?.nome||r.processo)+'</option>').join('');
 const qtd=data.lancamentos.filter(l=>l.produto===productId).length;
 const body='<div class="form-grid"><input type="hidden" name="produto" value="'+esc(productId)+'"><div class="field full"><label for="finalRoteiro">Última operação do produto</label><select id="finalRoteiro" class="select" name="roteiro">'+options+'</select></div>'+
 '<div class="field full"><label class="checkbox-line"><input type="checkbox" name="retroativo"> Aplicar também aos '+qtd+' apontamento(s) já registrados deste produto</label></div>'+
 '<div class="field full"><p class="modal-tip">Peças prontas = peças realizadas nos apontamentos da operação final. Sem marcar a opção acima, a mudança vale apenas para os próximos apontamentos e o histórico fica preservado.</p></div></div>';
 showModal('Definir operação final',esc(prod.nome)+' · Escolha qual operação conclui a peça.',body,'Salvar operação final','final_operation');
}
function newProduct(){showModal('Novo produto','Depois, em Tempos por produto, vincule as operações e o tempo de cada uma.',`<div class="form-grid">${inputField('nome','Nome do produto')}${optionalInput('codigo','Código (opcional)')}<div class="field full"><label for="descricao">Descrição</label><textarea class="input" name="descricao" id="descricao" rows="3" style="min-height:80px"></textarea></div></div>`,'Salvar produto','product')}
function newProcess(){showModal('Nova operação','A operação pode ser usada em vários produtos, cada um com seu tempo.',`<div class="form-grid">${inputField('nome','Nome da operação')}${optionalInput('codigo','Código (opcional)')}${data.funcoes.length?selectField('funcao','Função relacionada (opcional)',cadAtivos(data.funcoes),'',false):''}</div>`,'Salvar operação','process')}

const CAD_MAP={sector:['setores','Setor'],group:['grupos','Grupo'],machine:['maquinas','Máquina'],function:['funcoes','Função'],product:['produtos','Produto'],process:['processos','Operação']};
function cadastroEditar(tipo,id){
 if(tipo==='employee'){newEmployee(id);return;}
 if(tipo==='route'){editRouteTime(id);return;}
 if(tipo==='slot'){const h=byId('horarios',id);if(!h)return;showModal('Editar horário','Altere a faixa de horário sem apagar lançamentos.', '<input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="cad_tipo" value="slot"><div class="form-grid">'+inputField('inicio','Início','time',h.inicio)+inputField('fim','Fim','time',h.fim)+'</div>','Salvar alterações','cadastro_edit');return;}
 const conf=CAD_MAP[tipo],r=conf?byId(conf[0],id):null;
 if(!r){toast('Cadastro não encontrado.');return;}
 const f=[inputField('nome','Nome','text',r.nome)];
 if(['group','machine','product','process'].includes(tipo))f.push(optionalInput('codigo','Código (opcional)',r.codigo||''));
 if(['sector','group','machine','function','product'].includes(tipo))f.push(optionalInput('descricao','Descrição (opcional)',r.descricao||''));
 if(tipo==='machine')f.push(optionalInput('tipo','Tipo (opcional)',r.tipo||''));
 if(['group','machine'].includes(tipo))f.push(selectField('setor','Setor',cadAtivos(data.setores),r.setor,tipo==='group'));
 if(tipo==='process')f.push(selectField('funcao','Função (opcional)',cadAtivos(data.funcoes),r.funcao,false));
 showModal('Editar '+conf[1].toLowerCase(),'Corrija o cadastro sem alterar seu identificador.','<input type="hidden" name="id" value="'+esc(id)+'"><input type="hidden" name="cad_tipo" value="'+esc(tipo)+'"><div class="form-grid">'+f.join('')+'</div>','Salvar alterações','cadastro_edit');
}
async function cadastroGerenciar(tipo,id,acao){
 const conf=CAD_MAP[tipo]||({employee:['funcionarios','Funcionário'],route:['roteiro','Operação do roteiro'],slot:['horarios','Horário']}[tipo]);
 const r=conf?byId(conf[0],id):null;if(!r){toast('Cadastro não encontrado.');return;}
 if(acao==='excluir'&&!confirmar('Excluir '+(r.nome?'“'+r.nome+'”':(tipo==='route'?'esta operação do roteiro':tipo==='slot'?'o horário '+hourLabel(r.inicio,r.fim):'este cadastro'))+'?\n\nEle sai das listas e dos formulários. Os apontamentos já feitos continuam no histórico e nos indicadores. Se precisar, use “Mostrar desativados” para reativar.'))return;
 try{await window.GUT_API.cadastro(tipo,acao,{id});await loadData();toast(acao==='excluir'?'Excluído. O histórico foi mantido.':'Cadastro reativado.');}
 catch(e){toast('Não foi possível alterar: '+(e.message||String(e)));}
}

function editRouteTime(id){const r=byId('roteiro',id);if(!r){toast('Operação não encontrada.');return;}showModal('Alterar tempo padrão',esc(opLabel(r)),`<div class="form-grid"><input type="hidden" name="id" value="${esc(id)}">${inputField('tempo','Tempo padrão (segundos/peça)','number',r.tempo,'min="0.001" step="0.001"')}</div><p class="modal-tip" style="margin-top:14px">Vale para os próximos apontamentos de quem não tem tempo individual. Apontamentos já registrados mantêm o tempo que usaram.</p>`,'Salvar tempo','route_update')}
function linkProcess(id){const p=byId('produtos',id);showModal('Vincular operação',`Produto: ${esc(p?.nome||id)}`,`<div class="form-grid"><input type="hidden" name="produto" value="${esc(id)}">${selectField('processo','Operação',cadAtivos(data.processos),data.processos[0]?.id)}${inputField('tempo','Tempo padrão (segundos/peça)','number',60,'min="0.001" step="0.001"')}</div>`,'Vincular operação','linkprocess')}
async function handleSubmit(ev){
 ev.preventDefault();
 if(!authenticated){renderLogin();return}
 const form=ev.target,formType=form.dataset.type,fd=new FormData(form);
 const v=k=>String(fd.get(k)||'').trim();
 const button=form.querySelector('[type="submit"]');
 if(formType==='qual_pontos'){
  if(button){button.disabled=true;button.textContent='Gravando...'}
  try{const n=await qualPontosSalvar(form);closeModal();await loadData();toast(n?'Qualidade do produto atualizada.':'Nada mudou.');}
  catch(e){toast('Não foi possível salvar: '+(e.message||String(e)));if(button){button.disabled=false;button.textContent='Salvar pontos'}}
  return;
 }
 if(formType==='qualidade'||formType==='defeito_ren'){
  if(button){button.disabled=true;button.textContent='Gravando...'}
  try{if(formType==='qualidade'){await qualSalvar(form);closeModal();await loadData();toast('Inspeção de qualidade registrada.');}
   else{await window.GUT_API.qualidade('defeito',{id:v('id'),nome:v('nome')});closeModal();await loadData();toast('Defeito renomeado.');}}
  catch(e){toast('Não foi possível salvar: '+(e.message||String(e)));if(button){button.disabled=false;button.textContent=form.dataset.submitLabel||'Salvar'}}
  return;
 }
 if(String(formType).startsWith('corte_')){await corteSubmit(form,formType,button);return;}
 if(formType==='cam_fechar'){camParar();closeModal();return;}
 if(formType==='edit_lanc'){
   const fd=new FormData(form),payload={};fd.forEach((v,k)=>{payload[k]=String(v).trim()});
   try{
    if(!payload.roteiro)throw Error('Escolha a operação.');
    const min=minutesBetween(payload.inicio,payload.fim);if(!(min>0&&min<=720))throw Error('O período deve ser maior que zero e de no máximo 12 horas.');
    if(payload.tipo==='producao'&&!/^\d+$/.test(payload.realizado||''))throw Error('Informe as peças realizadas (número inteiro).');
    if(payload.consertoDe&&payload.consertoDe===payload.funcionario)throw Error('A peça não pode ser de quem consertou.');
    delete payload.roteiroAtual;
    if(button){button.disabled=true;button.textContent='Gravando...';}
    const r=await window.GUT_API.lancamento('editar',payload);closeModal();await loadData();
    toast(payload.tipo==='producao'?`Apontamento atualizado: ${fNum(r?.realizado)} de ${fNum(r?.meta)} peças${r?.eficiencia!=null?' · '+fNum(Number(r.eficiencia))+'%':''}.`:'Conserto atualizado.');
   }catch(e){toast('Não foi possível salvar: '+(e.message||String(e)));if(button){button.disabled=false;button.textContent='Salvar alterações';}}
   return;
 }
 if(formType==='ordem_func'){
   const ids=[...document.querySelectorAll('#ordList .ord-item')].map(li=>li.dataset.id);
   if(button){button.disabled=true;button.textContent='Gravando...';}
   try{await window.GUT_API.ordemFuncionarios(ids);await loadData();closeModal();toast('Ordem dos funcionários salva.');}
   catch(e){toast('Não foi possível salvar a ordem: '+(e.message||String(e)));if(button){button.disabled=false;button.textContent='Salvar ordem';}}
   return;
 }
 if(formType==='cadastro_edit'){
   const tipo=v('cad_tipo'),payload={id:v('id'),nome:v('nome')};
   if(tipo==='slot'){payload.inicio=v('inicio');payload.fim=v('fim');delete payload.nome;}
   for(const k of ['codigo','descricao','tipo','setor','funcao'])if(fd.has(k))payload[k]=v(k);
   if(button){button.disabled=true;button.textContent='Gravando...';}
   try{await window.GUT_API.cadastro(tipo,'editar',payload);await loadData();closeModal();toast('Cadastro atualizado.');}
   catch(e){toast('Não foi possível editar: '+(e.message||String(e)));}
   finally{if(button&&button.isConnected){button.disabled=false;button.textContent='Salvar alterações';}}
   return;
  }
  {const col={sector:'setores',group:'grupos',machine:'maquinas',function:'funcoes',product:'produtos',process:'processos'}[formType];
   if(col&&v('nome')){const nm=v('nome').toLowerCase(),morto=(data[col]||[]).find(x=>x.ativo===false&&String(x.nome||'').trim().toLowerCase()===nm&&(formType!=='group'||x.setor===v('setor')));
    if(morto){toast('“'+morto.nome+'” já existe e está desativado. Clique em “Mostrar desativados” e use Reativar.');return;}}}
  if(formType==='acc_empresa'||formType==='acc_senha'||formType==='acc_user_novo'||formType==='acc_user_editar'){
  if(formType==='acc_empresa'){if(!v('nome')){toast('Informe o nome da empresa.');return;}
   const uf=v('uf');if(uf&&uf.length!==2){toast('A UF tem 2 letras (ex.: SP).');return;}
   const p={nome:v('nome'),documento:soDig(v('documento'))||v('documento'),razaoSocial:v('razaoSocial'),responsavel:v('responsavel'),telefone:soDig(v('telefone')),email:v('email').toLowerCase(),cidade:v('cidade'),uf:uf.toUpperCase(),observacoes:v('observacoes'),limite:v('limite')};
   const novo=!v('id');if(!novo)p.id=v('id');closeModal();
   accRun(async()=>{const r=await window.GUT_API.empresaSave(p);if(novo){accEmpresa=r.id;sub.acessos='usuarios';}return r;},novo?'Empresa '+p.nome+' criada. Agora cadastre o administrador dela.':'Cadastro da empresa atualizado.');return;}
  if(formType==='acc_user_novo'){if(v('senha').length<8){toast('A senha precisa ter pelo menos 8 caracteres.');return;}
   const p={acao:'criar',empresa:v('empresa'),nome:v('nome'),email:v('email').toLowerCase(),perfil:v('perfil'),senha:v('senha')},extra={email:p.email,cargo:v('cargo'),telefone:soDig(v('telefone'))};closeModal();
   accRun(async()=>{const r=await window.GUT_API.acessoFn(p);if(extra.cargo||extra.telefone)await window.GUT_API.acessoSave(extra);return r;},'Login criado. Passe o e-mail e a senha inicial para '+(p.nome||p.email)+'.');return;}
  if(formType==='acc_user_editar'){const p={email:v('email'),nome:v('nome'),cargo:v('cargo'),telefone:soDig(v('telefone'))};closeModal();accRun(()=>window.GUT_API.acessoSave(p),'Usuário atualizado.');return;}
  closeModal();
  if(false){}
  else{if(v('senha').length<8){toast('A senha precisa ter pelo menos 8 caracteres.');return;}accRun(()=>window.GUT_API.acessoFn({acao:'senha',email:v('email'),senha:v('senha')}),'Senha trocada. Passe a nova senha para a pessoa.');}
  return;
 }
 if(button){button.disabled=true;button.textContent='Gravando no Supabase...'}
 try{
   let payload,msg='Registro salvo com sucesso no Supabase.';
   if(formType==='employee'||formType==='employee_update'){
     if(!v('nome'))throw Error('Informe o nome do funcionário.');
     if(v('grupo') && byId('grupos',v('grupo'))?.setor!==v('setor'))throw Error('O grupo deve pertencer ao setor escolhido.');
     payload={id:v('id'),nome:v('nome'),matricula:v('matricula'),setor:v('setor'),grupo:v('grupo'),
        maquinas:fd.getAll('maquinas'),funcoes:fd.getAll('funcoes'),operacoes:fd.getAll('operacoes')};
     page='funcionarios';
   }else if(formType==='sector'){
     if(!v('nome'))throw Error('Informe o nome do setor.');
     payload={nome:v('nome'),descricao:v('descricao')};page='estrutura';sub.estrutura='setores';
   }else if(formType==='group'){
     if(!v('nome')||!v('setor'))throw Error('Selecione um setor e informe o nome do grupo.');
     payload={nome:v('nome'),codigo:v('codigo'),descricao:v('descricao'),setor:v('setor')};page='estrutura';sub.estrutura='setores';
   }else if(formType==='machine'){
     if(!v('nome'))throw Error('Informe o nome da máquina.');
     payload={nome:v('nome'),codigo:v('codigo'),tipo:v('tipo'),setor:v('setor'),descricao:v('descricao')};page='estrutura';sub.estrutura='maquinas';
   }else if(formType==='function'){
     if(!v('nome'))throw Error('Informe o nome da função.');
     payload={nome:v('nome'),descricao:v('descricao')};page='estrutura';sub.estrutura='funcoes';
   }else if(formType==='final_operation'){
     if(!v('produto'))throw Error('Escolha um produto.');
     if(v('roteiro')&&!data.roteiro.some(r=>r.id===v('roteiro')&&r.produto===v('produto')))throw Error('A operação selecionada não pertence ao produto.');
     payload={produto:v('produto'),roteiro:v('roteiro'),retroativo:fd.get('retroativo')==='on'};
     page='produtos';
   }else if(formType==='product'){
     if(!v('nome'))throw Error('Informe o nome do produto.');
     payload={codigo:v('codigo'),nome:v('nome'),descricao:v('descricao')};
     page='produtos';sub.produtos='produtos';
   }else if(formType==='process'){
     if(!v('nome'))throw Error('Informe o nome da operação.');
     payload={codigo:v('codigo'),nome:v('nome'),funcao:v('funcao')};
     page='produtos';if(sub.produtos==='produtos')sub.produtos='operacoes';
   }else if(formType==='linkprocess'){
     if(!v('produto')||!v('processo')||!(Number(v('tempo'))>0))throw Error('Informe um produto, a operação e o tempo padrão positivo.');
     payload={produto:v('produto'),processo:v('processo'),tempo:Number(v('tempo'))};
     page='produtos';sub.produtos='tempos';rotProd=v('produto');
   }else if(formType==='route_update'){
     if(!(Number(v('tempo'))>0))throw Error('O tempo padrão deve ser positivo.');
     payload={id:v('id'),tempo:Number(v('tempo'))};page='produtos';sub.produtos='tempos';
   }else if(formType==='time'){
     if(v('roteiro')?!byId('roteiro',v('roteiro')):!routeItem(v('produto'),v('processo')))throw Error('Essa operação não faz parte do roteiro deste produto.');
     if(!(Number(v('segundos'))>0))throw Error('O tempo deve ser positivo.');
     payload={funcionario:v('funcionario'),produto:v('produto'),processo:v('processo'),
       nivel:v('nivel'),segundos:Number(v('segundos')),motivo:v('motivo'),roteiro:v('roteiro')};
     if(v('origem')==='apontar')msg='Meta individual ajustada: '+fNum(3600/payload.segundos,1)+' peças/hora.';
     else{page='niveis';sub.niveis='tempos';}
   }else throw Error('Tipo de cadastro não reconhecido.');
   const res=await window.GUT_API.save(formType,payload);
   if(formType==='final_operation'&&payload.retroativo)msg='Operação final salva. '+fNum(res?.afetados||0)+' apontamento(s) reclassificado(s).';
   await loadData();
   closeModal();
   render();
   toast(msg);
 }catch(err){
   toast('Não foi possível salvar: '+(err.message||String(err)));
 }finally{
   if(button && button.isConnected){button.disabled=false;button.textContent=form.dataset.submitLabel||'Salvar'}
 }
}
function exportCsv(){const rows=[['Data','Funcionário','Setor','Grupo','Produto','Operação','Início','Fim','Minutos','Tempo por peça (s)','Meta (peças)','Realizado (peças)','Eficiência (%)','Operação final'],...filteredRows(filters).map(l=>[l.data,byId('funcionarios',l.funcionario)?.nome||l.funcionario,l.setorNomeHistorico||byId('setores',l.setor)?.nome||'',l.grupoNomeHistorico||byId('grupos',l.grupo)?.nome||'',byId('produtos',l.produto)?.nome||l.produto,byId('processos',l.processo)?.nome||l.processo,l.inicio,l.fim,minutesBetween(l.inicio,l.fim),l.tempoSnapshot,l.metaSnapshot,l.realizado,l.metaSnapshot?(100*l.realizado/l.metaSnapshot).toFixed(2):'',isFinished(l)?'Sim':'Não'])];const s='﻿'+rows.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const blob=new Blob([s],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='gut-apontamentos-supabase.csv';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('CSV dos apontamentos exportado.')}
function action(name,el){
 const id=el?.dataset?.id;
 if(name==='sair'){logout();return}
 if(!authenticated){renderLogin();return}
 switch(name){
 case 'novo-apontamento':goTo('lancamentos','novo');break;
 case 'ver-historico':goTo('lancamentos','historico');break;
 case 'cad-editar':cadastroEditar(el.dataset.tipo,id);break;
  case 'cad-excluir':cadastroGerenciar(el.dataset.tipo,id,'excluir');break;
  case 'cad-reativar':cadastroGerenciar(el.dataset.tipo,id,'reativar');break;
  case 'toggle-inativos':verInativos=!verInativos;render();break;
  case 'novo-funcionario':newEmployee();break;
  case 'ordem-funcionarios':ordemModal();break;
  case 'aus-abonar':case 'falta-abonar':case 'motivo-add':case 'motivos-sugeridos':case 'motivo-excluir':ausExtra(name,el);break;
  case 'lanc-editar':editarApontamento(id);break;
  case 'lanc-excluir':excluirApontamento(id);break;
 case 'editar-funcionario':newEmployee(id);break;
 case 'novo-setor':newSector();break;
 case 'novo-grupo':newGroup(id);break;
 case 'nova-maquina':newMachine();break;
 case 'nova-funcao':newFunction();break;
 case 'novo-produto':newProduct();break;
 case 'marcar-final':setFinalOperation(id);break;
 case 'novo-processo':newProcess();break;
 case 'vincular-processo':linkProcess(id);break;
 case 'editar-tempo-padrao':editRouteTime(id);break;
 case 'ver-tempos':rotProd=id;sub.produtos='tempos';render();break;
 case 'revisar-op':reviseOp(el.dataset.func,el.dataset.rot);break;
  case 'ajustar-meta':if(canEdit()&&entry.funcionario&&entry.roteiro)reviseOp(entry.funcionario,entry.roteiro,'apontar');break;
 case 'toggle-slot':toggleSlot(id,el.dataset.ativo);break;
 case 'ver-funcionario':filters={...emptyFilters(),funcionario:id};filtersOpen=true;goTo('lancamentos','historico');break;
 case 'limpar-filtros':filters=emptyFilters();render();break;
 case 'exportar-csv':exportCsv();break;
 case 'sincronizar':loadData().then(()=>toast('Dados atualizados do Supabase.')).catch(e=>toast(e.message));break;
 case 'fechar-modal':closeModal();break;
 case 'bonus-csv':bonusCsv();break;
 case 'jornada-salvar':saveJornada();break;
 case 'aus-excluir':case 'aus-excluir-lote':if(el.dataset.confirm!=='1'){el.dataset.confirm='1';el.textContent='Confirmar exclusão';setTimeout(()=>{if(el.isConnected){el.dataset.confirm='';el.textContent='Excluir'}},4000);break;}
  excluirAusencia(name==='aus-excluir'?{id}:{lote:id},name==='aus-excluir'?'Ausência excluída.':'Ausência coletiva excluída para todos.');break;
 case 'bonus-recarregar':bonusErrMes='';loadBonus(true);render();break;
 case 'tab-add':case 'tab-del':case 'tab-gerar':case 'fl-add':case 'fl-del':rulesAction(name,el.dataset.kind);break;
 case 'regras-salvar':saveRules();break;
 case 'regras-descartar':rulesDraft=null;rulesDirty=false;render();break;
 case 'salvar-nivel-salario':{const v=$('#nsal-'+id)?.value;if(v!==''&&!(Number(v)>=0)){toast('Informe um salário válido.');break;}bonusSaveAndReload('nivel_salario',{nivel:id,salario:v===''?null:Number(v)},v===''?'Salário do nível removido.':'Salário básico do nível salvo.');break;}
 case 'salvar-salario':{const v=$('#sal-'+id)?.value;if(v===''||!(Number(v)>=0)){toast('Informe um salário válido.');break;}bonusSaveAndReload('salario',{funcionario:id,salario:Number(v),desde:bonusMes+'-01',nivel:$('#snv-'+id)?.value||null},'Salário salvo a partir de '+mesLabel(bonusMes)+'.');break;}
 case 'falta-excluir':if(el.dataset.confirm!=='1'){el.dataset.confirm='1';el.textContent='Confirmar exclusão';setTimeout(()=>{if(el.isConnected){el.dataset.confirm='';el.textContent='Excluir'}},4000);break;}bonusSaveAndReload('falta_excluir',{id},'Falta excluída.');break;
 default:if(!corteAcao(name,el)&&!accClick(name,el))qualClick(name,el);break;
 }
}
document.addEventListener('click',ev=>{
 const nav=ev.target.closest('[data-page]'),act=ev.target.closest('[data-action]'),tab=ev.target.closest('[data-sub]'),slot=ev.target.closest('[data-slot]');
 if(nav){if(!authenticated){renderLogin();return;}search='';goTo(nav.dataset.page);$('#sidebar').classList.remove('open');return}
 if(tab){sub[page]=tab.dataset.sub;render();return}
 const modoBtn=ev.target.closest('[data-modo]');
 if(modoBtn){const keep=entry.data;resetEntry();entry.data=keep;entry.modo=modoBtn.dataset.modo;render();return}
 const tipoBtn=ev.target.closest('[data-austipo]');
 if(tipoBtn){if(entry.ausTipo!==tipoBtn.dataset.austipo){entry.ausMotivoId='';entry.ausOutro=false;entry.ausAbonar=false;}entry.ausTipo=tipoBtn.dataset.austipo;entry.motivo=String($('#ausMotivo')?.value||entry.motivo);render();return}
 const ordBtn=ev.target.closest('[data-ord]');
 if(ordBtn){ordClick(ordBtn);return}
 const ctBtn=ev.target.closest('[data-constipo]');
 if(ctBtn){entry.consTipo=ctBtn.dataset.constipo;entry.consPecas=String($('#consPecas')?.value??entry.consPecas);render();return}
 const opall=ev.target.closest('[data-opall]');
 if(opall){const g=opall.closest('.op-group'),boxes=[...g.querySelectorAll('input[name=operacoes]')],all=boxes.every(b=>b.checked);boxes.forEach(b=>b.checked=!all);updateOpsCounters();return}
 if(slot){
  if(slot.dataset.slot==='custom'){entry.custom=true;}
  else{entry.custom=false;entry.slot=slot.dataset.slot;}
  refreshEntry({times:true});
  if(entry.custom)$('#entryInicio')?.focus();else $('#entryRealizado')?.focus();
  return;
 }
 if(act)action(act.dataset.action,act);
});
document.addEventListener('toggle',ev=>{if(ev.target?.id==='filterBox')filtersOpen=ev.target.open},true);
document.addEventListener('change',ev=>{const t=ev.target;
 if(t.id==='linkProc'){const box=document.querySelector('.link-novo');if(box){box.hidden=t.value!=='novo';const i=box.querySelector('input');i.required=t.value==='novo';if(t.value==='novo')i.focus();}return;}
 if(t.id==='impFile'&&t.files?.[0]){impLerArquivo(t.files[0]);return;}
 if(t.id==='accEmpSel'){accEmpresa=t.value;render();return;}
 if(t.dataset?.mask==='doc'){t.value=fmtDoc(t.value);} if(t.dataset?.mask==='fone'){t.value=fmtFone(t.value);}
 if(t.classList?.contains('acc-perfil')){accRun(()=>window.GUT_API.acessoSave({email:t.dataset.email,perfil:t.value}),'Perfil alterado para '+PERFIL_TXT[t.value]+'.');return;}
 if(t.classList?.contains('sal-nivel')){const ns=(bonusData?.niveisSalario||[]).find(x=>String(x.nivel)===t.value);const inp=$('#sal-'+t.dataset.func);if(ns&&inp){inp.value=ns.salario;inp.classList.add('flash');setTimeout(()=>inp.classList.remove('flash'),700);}return;}
 if(t.id==='filterInicio'||t.id==='dashInicio'){filters.inicio=t.value;render();}
 if(t.id==='filterFim'||t.id==='dashFim'){filters.fim=t.value;render();}
 if(t.id==='filterFuncionario')filters.funcionario=t.value,render();
 if(t.id==='filterProduto')filters.produto=t.value,render();
 if(t.id==='filterProcesso')filters.processo=t.value,render();
 if(t.id==='filterSetor'){filters.setor=t.value;filters.grupo='';render();}
 if(t.id==='filterGrupo')filters.grupo=t.value,render();
 if(t.id==='entryData'){entry.data=t.value||todayLocal();if(!entry.custom)entry.slot='';if(modoProd(entry.modo))refreshEntry();else render();}
 if(t.id==='consDe'){entry.consDe=t.value;}
 if(t.id==='ausMotivoSel'){entry.motivo=String($('#ausMotivo')?.value||'');if(t.value==='__outro'){entry.ausOutro=true;entry.ausMotivoId='';}else{entry.ausOutro=false;entry.ausMotivoId=t.value;const m=(data.motivosAusencia||[]).find(x=>x.id===t.value);entry.ausAbonar=!!m?.abonar;}render();setTimeout(()=>$('#ausMotivo')?.focus(),0);return;}
 if(t.id==='ausAbonar'){entry.ausAbonar=t.checked;const e=$('#ausEfeito');if(e)e.textContent=AUS_EFEITO[entry.modo==='coletiva'?'coletiva':entry.ausTipo](entry.ausAbonar);return;}
 if(t.id==='leProd'){const r=$('#leRot'),atual=$('#modalForm [name=roteiroAtual]')?.value;if(r)r.innerHTML=lancRotOpts(t.value,'',atual);}
 if(t.id==='entryFuncionario'){entry.funcionario=t.value;if(!entry.custom)entry.slot='';entry.roteiro='';if(entry.consDe===t.value)entry.consDe='';if(entry.modo==='producao')refreshEntry({route:true});else{entry.consPecas=String($('#consPecas')?.value??entry.consPecas);render();}}
 if(t.id==='colSetor'){entry.colSetor=t.value;render();}
 if(t.id==='ausMes'&&t.value){ausMes=t.value;render();}
 if(jornadaInput(t))return;
 if(t.id==='entryProduto'){if((entry.volumes||[]).length){entry.volumes=[];entry.realizado='';toast('Os volumes bipados foram retirados porque o produto mudou.');}entry.produto=t.value;entry.roteiro='';if(entry.bipeAtivo)render();else refreshEntry({route:true});}
 if(t.id==='entryRoteiro'){entry.roteiro=t.value;if((entry.volumes||[]).length)render();else refreshEntry();}
 if(t.id==='entryInicio'||t.id==='entryFim'){entry[t.id==='entryInicio'?'inicio':'fim']=t.value;refreshEntry();}
 if(t.id==='nivFuncionario'){nivFunc=t.value;render();}
 if(t.id==='rotProduto'){rotProd=t.value;render();}
 if(page==='bonificacao'&&rulesConfig(t))return;
 if(t.id==='exFuncionario'){exemplo.funcionario=t.value;const l=(bonusData?.linhas||[]).find(x=>x.funcionario===t.value);if(l){exemplo.salario=l.salario??0;exemplo.ef=l.meta>0?+Number(l.eficiencia).toFixed(2):0;if(l.eficienciaColetiva!=null)exemplo.efCol=+Number(l.eficienciaColetiva).toFixed(2);exemplo.faltas=l.faltas||0;}render();}
 if(t.id==='bonusMes'&&t.value){bonusMes=t.value;loadBonus(true);render();}
 if(t.name==='operacoes')updateOpsCounters();
 if(t.id==='setor'&&$('#employeeGrupo'))updateEmployeeGroups();
});
document.addEventListener('input',ev=>{
 if(ev.target.id==='accBusca'){accBusca=ev.target.value;const pos=ev.target.selectionStart;render();const el=$('#accBusca');if(el){el.focus();el.setSelectionRange(pos,pos)}return;}
 if(ev.target.id==='employeeSearch'){search=ev.target.value;const pos=ev.target.selectionStart;render();const el=$('#employeeSearch');el.focus();el.setSelectionRange(pos,pos)}
 if(ev.target.id==='entryRealizado'){entry.realizado=ev.target.value;paintPreview();if((entry.volumes||[]).length===1){const box=document.querySelector('.bipe-box');if(box){const tmp=document.createElement('div');tmp.innerHTML=bipeBar();try{box.replaceWith(tmp.firstElementChild);}catch(_){}}}}
 if(ev.target.id==='revMetaH'){const n=Number(ev.target.value),s=$('#modal input[name="segundos"]');if(s&&n>0)s.value=Math.round(3600/n*1000)/1000;}
 if(ev.target.closest?.('#modal')&&ev.target.name==='segundos'){const n=Number(ev.target.value),m=$('#revMetaH');if(m&&n>0)m.value=Math.round(3600/n*10)/10;}
 if(ev.target.id==='consPecas')entry.consPecas=ev.target.value;
 if(['ausInicio','ausFim','colInicio','colFim'].includes(ev.target.id)){entry[ev.target.id]=ev.target.value;
   const m=$('#ausMin');if(m){const n=minutosAusencia(entry.ausInicio,entry.ausFim,entry.data);m.textContent=n?hhmm(n)+' de ausência (sem contar o intervalo)':'Informe o horário em que a pessoa não trabalhou.';}
   const c=$('#colInfo');if(c){const n=minutosAusencia(entry.colInicio,entry.colFim,entry.data);c.textContent=(n?hhmm(n)+' para cada um. ':'')+'Não altera a eficiência de ninguém; entra só na eficiência da empresa. Quem tem falta no dia fica de fora.';}}
 if(ev.target.id==='ausMotivo')entry.motivo=ev.target.value;
 if(ev.target.dataset?.jd!==undefined&&ev.target.type!=='checkbox')jornadaInput(ev.target);
 if(page==='bonificacao'&&sub.bonificacao==='regras'&&rulesInput(ev.target))return;
 if(ev.target.id==='opsSearch'){const q=ev.target.value.trim().toLowerCase();document.querySelectorAll('#modalForm .op-group').forEach(g=>{let any=false;g.querySelectorAll('.op-item').forEach(it=>{const ok=!q||it.dataset.text.includes(q);it.classList.toggle('hidden',!ok);any=any||ok});g.classList.toggle('hidden',!any);if(q)g.open=any;})}
});
document.addEventListener('submit',ev=>{const id=ev.target.getAttribute('id');if(id==='defeitoForm'){ev.preventDefault();const nome=String(new FormData(ev.target).get('nome')||'').trim();if(nome)qualRun(()=>window.GUT_API.qualidade('defeito',{nome}),'Defeito “'+nome+'” cadastrado.');return;}
 if(id==='accUserForm'||id==='accEmpresaForm'){ev.preventDefault();if(id==='accUserForm')accCriarUsuario(ev.target);else accCriarEmpresa(ev.target);return;} /* getAttribute: um campo chamado "id" sobrescreve form.id */if(id==='modalForm')handleSubmit(ev);else if(id==='loginForm')handleLogin(ev);else if(id==='entryForm')submitEntry(ev);else if(id==='slotForm')submitSlot(ev);else if(id==='linkForm')submitLink(ev);else if(id==='faltaForm'){ev.preventDefault();const fd=new FormData(ev.target);bonusSaveAndReload('falta',{funcionario:fd.get('funcionario'),data:fd.get('data'),observacao:fd.get('observacao')},'Falta registrada.');}});
window.addEventListener?.('hashchange',()=>{const target=window.location?.hash==='#tv'?'tv':'lancamentos';if(target==='tv'&&page!=='tv'){page='tv';render();}else if(target==='lancamentos'&&page==='tv'){page='lancamentos';render();}});
$('#overlay').addEventListener('click',closeModal);
document.addEventListener('dragover',ev=>{const z=ev.target.closest?.('.imp-drop');if(z){ev.preventDefault();z.classList.add('is-over');}});
document.addEventListener('dragleave',ev=>{ev.target.closest?.('.imp-drop')?.classList.remove('is-over');});
document.addEventListener('drop',ev=>{const z=ev.target.closest?.('.imp-drop');if(!z)return;ev.preventDefault();z.classList.remove('is-over');const f=ev.dataTransfer?.files?.[0];if(f&&!impState.busy)impLerArquivo(f);});
$('#openMenu').addEventListener('click',()=>$('#sidebar').classList.add('open'));
/* menu lateral recolhível (computador): lembra a escolha neste navegador */
function setNavCollapsed(on){document.body.classList.toggle('nav-collapsed',on);const b=$('#toggleSidebar');if(b){b.textContent=on?'»':'«';const t=on?'Expandir menu':'Recolher menu';b.title=t;b.setAttribute('aria-label',t);}try{localStorage.setItem('gut_nav_collapsed',on?'1':'0')}catch(_){}}
document.querySelectorAll('.sidebar .nav-link').forEach(b=>{if(!b.title)b.title=b.textContent.replace(/^\S+\s*/,'').trim()});
$('#toggleSidebar').addEventListener('click',()=>setNavCollapsed(!document.body.classList.contains('nav-collapsed')));
try{if(localStorage.getItem('gut_nav_collapsed')==='1')setNavCollapsed(true)}catch(_){}
$('#closeMenu').addEventListener('click',()=>$('#sidebar').classList.remove('open'));
document.addEventListener('keydown',ev=>{if(ev.key==='Escape')closeModal()});
/* =====================================================================
   CORTE E LOTES — lote do mês (NN-MM-AA) dividido em volumes com QR.
   Usa os globais do app (data, entry, esc, byId, fNum, fDate, toast...).
   Carregado antes do app.js; as funções só rodam depois que tudo carregou.
   ===================================================================== */
let corteForm = { op: '', cliente: '', produto: '', data: '', total: '', porVol: '', vols: [], obs: '' };
let corteFiltro = 'abertos', corteBusca = '';
const JSQR_LIB = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';

/* ---------- dados ---------- */
const usaCorte = () => !!data.usaCorte;
const cortesLista = () => data.cortes || [];
function volumeIndex() {
  const m = new Map();
  cortesLista().forEach(c => (c.volumes || []).forEach(v => m.set(String(v.id), { v, c })));
  return m;
}
const normCod = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '').replace(/^.*[\/|:]/, '');
function acharVolume(codigo, rotId) {
  const k = normCod(codigo);
  for (const c of cortesLista()) for (const v of (c.volumes || [])) if (String(v.codigo).toUpperCase() === k) return { v, c };
  // digitou a OP: pega o corte dessa OP que ainda tem saldo (o mais antigo primeiro)
  const op = String(codigo || '').trim().toUpperCase();
  const cs = cortesLista().filter(c => String(c.op || '').trim().toUpperCase() === op).sort((a, b) => String(a.data).localeCompare(String(b.data)) || Number(a.id) - Number(b.id));
  for (const c of cs) for (const v of (c.volumes || [])) if (!rotId || feitoVolRot(v.id, rotId) < v.quantidade) return { v, c };
  return cs.length && (cs[0].volumes || [])[0] ? { v: cs[0].volumes[0], c: cs[0] } : null;
}
const corteUnico = c => (c.volumes || []).length <= 1;
const pctCorte = (c, r) => r.prontas == null || !c.quantidade ? 0 : Math.min(100, Math.round(r.prontas * 100 / c.quantidade));
/* baixa: quanto de cada volume já passou em cada operação (roteiro) */
function baixas() {
  const lanc = new Map((data.lancamentos || []).map(l => [String(l.id), l]));
  const porVolRot = new Map(), porLanc = new Map();
  (data.loteMov || []).forEach(m => {
    const l = lanc.get(String(m.l)); if (!l) return;
    const k = m.v + '|' + l.roteiro;
    porVolRot.set(k, (porVolRot.get(k) || 0) + Number(m.q || 0));
    if (!porLanc.has(String(m.l))) porLanc.set(String(m.l), []);
    porLanc.get(String(m.l)).push(m);
  });
  return { porVolRot, porLanc };
}
let _bx = null, _bxKey = '';
function bx() { const k = (data.loteMov || []).length + ':' + (data.lancamentos || []).length; if (!_bx || k !== _bxKey) { _bx = baixas(); _bxKey = k; } return _bx; }
const feitoVolRot = (volId, rotId) => bx().porVolRot.get(volId + '|' + rotId) || 0;
function rotaCorte(c) {
  const ativos = routeOf(c.produto);
  // operações que já têm baixa mas saíram do roteiro continuam aparecendo
  const extra = (data.roteiro || []).filter(r => r.produto === c.produto && r.ativo === false && (c.volumes || []).some(v => feitoVolRot(v.id, r.id) > 0));
  return [...ativos, ...extra].sort((a, b) => (a.etapa || 0) - (b.etapa || 0));
}
const rotFinal = c => rotaCorte(c).find(r => r.final) || null;
function resumoCorte(c) {
  const rota = rotaCorte(c), fin = rotFinal(c);
  const ops = rota.map(r => {
    const feito = (c.volumes || []).reduce((s, v) => s + feitoVolRot(v.id, r.id), 0);
    const exc = (c.volumes || []).some(v => feitoVolRot(v.id, r.id) > v.quantidade);
    return { r, feito, falta: Math.max(0, c.quantidade - feito), excesso: Math.max(0, feito - c.quantidade), volExcedido: exc };
  });
  const algum = ops.some(o => o.feito > 0);
  const opFin = fin ? ops.find(o => o.r.id === fin.id) : null;
  const prontas = opFin ? opFin.feito : null;
  let status = 'novo', rotulo = 'Não iniciado';
  if (ops.some(o => o.excesso > 0 || o.volExcedido)) { status = 'excesso'; rotulo = 'Passou do cortado'; }
  else if (opFin && opFin.feito >= c.quantidade) { status = 'ok'; rotulo = 'Finalizado'; }
  else if (algum) { status = 'andamento'; rotulo = 'Em produção'; }
  if (status === 'excesso' && opFin && opFin.feito >= c.quantidade) rotulo = 'Finalizado com excesso';
  return { ops, fin, prontas, status, rotulo, aberto: !(opFin && opFin.feito >= c.quantidade) };
}
/* ---------- faturamento: cada operação vale a fração do tempo dela no produto ---------- */
const tempoRota = prod => routeOf(prod).reduce((s, r) => s + Number(r.tempo || 0), 0);
const pesoOp = (prod, r) => { const t = tempoRota(prod); return t && r.ativo !== false ? Number(r.tempo || 0) / t : 0; };
const valorOp = (c, r) => Number(c.valorPeca || 0) * pesoOp(c.produto, r);
function fatLote(c, r) {
  const v = Number(c.valorPeca || 0); r = r || resumoCorte(c);
  if (!v) return { valor: 0, total: 0, fat: 0, pct: 0 };
  const fat = r.ops.reduce((s, o) => s + Math.min(o.feito, c.quantidade) * valorOp(c, o.r), 0), total = v * c.quantidade;
  return { valor: v, total, fat, pct: total ? Math.min(100, Math.round(fat * 100 / total)) : 0 };
}
function fatMovs() { // cada baixa apontada com a data e o valor que gerou
  const lanc = new Map((data.lancamentos || []).map(l => [String(l.id), l])), idx = volumeIndex(), out = [];
  (data.loteMov || []).forEach(m => {
    const l = lanc.get(String(m.l)), it = idx.get(String(m.v)); if (!l || !it || !it.c.valorPeca) return;
    const rot = byId('roteiro', l.roteiro); if (!rot) return;
    const valor = Number(m.q || 0) * valorOp(it.c, rot); if (!valor) return;
    out.push({ data: String(l.data).slice(0, 10), c: it.c, rot, q: Number(m.q || 0), valor });
  });
  return out;
}
function proximoLote(dataStr) {
  const d = (dataStr || todayLocal()).slice(0, 10), mm = d.slice(5, 7), yy = d.slice(2, 4);
  const seq = cortesLista().filter(c => String(c.data).slice(0, 7) === d.slice(0, 7))
    .reduce((m, c) => Math.max(m, parseInt(String(c.numero).slice(0, String(c.numero).indexOf('-')), 10) || 0), 0) + 1;
  return String(seq).padStart(2, '0') + '-' + mm + '-' + yy;
}
function dividirVolumes(total, por) {
  total = parseInt(total, 10); por = parseInt(por, 10);
  if (!(total > 0)) return [];
  if (!(por > 0) || por >= total) return [total];
  const n = Math.min(500, Math.ceil(total / por)), out = [];
  for (let i = 0; i < n; i++) out.push(i < n - 1 ? por : total - por * (n - 1));
  return out;
}

/* ---------- cor e grade (opcional por empresa) ---------- */
const usaGrade = () => false; // corte é por OP e quantidade total (grade/volumes não servem para o apontamento de hora em hora)
const coresAtivas = () => (data.cores || []).filter(x => x.ativo !== false);
const tamAtivos = () => (data.tamanhos || []).filter(x => x.ativo !== false).sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || String(a.nome).localeCompare(String(b.nome)));
const corNome = id => (data.cores || []).find(x => String(x.id) === String(id))?.nome || '';
const tamNome = id => (data.tamanhos || []).find(x => String(x.id) === String(id))?.nome || '';
const volItem = (c, v) => (c.itens || []).find(i => String(i.id) === String(v.item)) || null;
const volDesc = (c, v) => { const i = volItem(c, v); return i ? `${corNome(i.cor)} · ${tamNome(i.tamanho)}` : ''; };
const subNum = (c, v) => { const i = volItem(c, v); return i ? `${c.numero}.${i.seq}` : c.numero; };
function gradeInit() {
  if (!corteForm.cores || !corteForm.cores.length) corteForm.cores = [{ cor: '', folhas: '' }];
  if (!corteForm.tams || !corteForm.tams.length) corteForm.tams = tamAtivos().map(t => ({ tam: t.id, riscos: '' }));
  if (!corteForm.tams.length) corteForm.tams = [{ tam: '', riscos: '' }];
}
function gradeItens() {
  const out = [];
  (corteForm.cores || []).forEach(c => {
    const f = parseInt(c.folhas, 10); if (!c.cor || !(f > 0)) return;
    (corteForm.tams || []).forEach(t => { const r = parseInt(t.riscos, 10); if (!t.tam || !(r > 0)) return; out.push({ cor: c.cor, tamanho: t.tam, folhas: f, riscos: r, quantidade: f * r }); });
  });
  return out;
}
function gradePreview() {
  const itens = gradeItens(), por = parseInt(corteForm.porVol, 10);
  const cores = (corteForm.cores || []).filter(c => c.cor && parseInt(c.folhas, 10) > 0), tams = (corteForm.tams || []).filter(t => t.tam && parseInt(t.riscos, 10) > 0);
  if (!cores.length || !tams.length) return '<p class="muted-small grade-vazio">Escolha ao menos uma cor com folhas e um tamanho com riscos para ver a grade.</p>';
  const total = itens.reduce((s, i) => s + i.quantidade, 0), nVol = itens.reduce((s, i) => s + dividirVolumes(i.quantidade, por).length, 0);
  return `<div class="table-wrap"><table class="table grade-tab"><thead><tr><th>Cor \\ Tamanho</th>${tams.map(t => `<th>${esc(tamNome(t.tam))}<small>×${esc(t.riscos)}</small></th>`).join('')}<th>Total</th></tr></thead><tbody>
    ${cores.map(c => { const f = parseInt(c.folhas, 10); return `<tr><td><b>${esc(corNome(c.cor))}</b><small>${fNum(f)} folhas</small></td>${tams.map(t => `<td>${fNum(f * parseInt(t.riscos, 10))}</td>`).join('')}<td><b>${fNum(tams.reduce((s, t) => s + f * parseInt(t.riscos, 10), 0))}</b></td></tr>`; }).join('')}
    <tr class="grade-tot"><td>Total</td>${tams.map(t => `<td>${fNum(cores.reduce((s, c) => s + parseInt(c.folhas, 10) * parseInt(t.riscos, 10), 0))}</td>`).join('')}<td><b>${fNum(total)}</b></td></tr></tbody></table></div>
    <p class="grade-resumo"><b>${itens.length}</b> sublote(s) cor/tamanho · <b>${fNum(total)}</b> peças · <b>${nVol}</b> volume(s)${por > 0 ? ` de até ${fNum(por)} peças` : ' (1 por sublote)'}</p>`;
}
function gradeBuilder() {
  gradeInit();
  const optCor = sel => `<option value="">Cor</option>${coresAtivas().map(c => `<option value="${esc(c.id)}" ${String(c.id) === String(sel) ? 'selected' : ''}>${esc(c.nome)}${c.codigo ? ' (' + esc(c.codigo) + ')' : ''}</option>`).join('')}`;
  const optTam = sel => `<option value="">Tamanho</option>${tamAtivos().map(t => `<option value="${esc(t.id)}" ${String(t.id) === String(sel) ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}`;
  const semCad = !coresAtivas().length || !tamAtivos().length;
  return `<div class="grade-box">${semCad ? '<p class="notice">Cadastre as cores e os tamanhos em <b>Cores e tamanhos</b>, logo abaixo, para montar a grade.</p>' : ''}
   <div class="grade-cols">
    <div class="grade-side"><h4>Cores e folhas</h4>${corteForm.cores.map((c, i) => `<div class="grade-row"><select class="select" data-gcor="${i}" aria-label="Cor ${i + 1}">${optCor(c.cor)}</select><input class="input" type="number" min="1" step="1" inputmode="numeric" data-gfolhas="${i}" value="${esc(c.folhas)}" placeholder="Folhas" aria-label="Folhas da cor ${i + 1}"><button type="button" class="bipe-x" data-action="grade-rem" data-k="cores" data-i="${i}" aria-label="Tirar cor">×</button></div>`).join('')}
     <button type="button" class="text-btn" data-action="grade-add" data-k="cores">+ Cor</button></div>
    <div class="grade-side"><h4>Tamanhos e riscos</h4>${corteForm.tams.map((t, i) => `<div class="grade-row"><select class="select" data-gtam="${i}" aria-label="Tamanho ${i + 1}">${optTam(t.tam)}</select><input class="input" type="number" min="1" step="1" inputmode="numeric" data-griscos="${i}" value="${esc(t.riscos)}" placeholder="Riscos" aria-label="Riscos do tamanho ${i + 1}"><button type="button" class="bipe-x" data-action="grade-rem" data-k="tams" data-i="${i}" aria-label="Tirar tamanho">×</button></div>`).join('')}
     <button type="button" class="text-btn" data-action="grade-add" data-k="tams">+ Tamanho</button><small class="muted-small">Tamanho sem riscos fica fora deste corte.</small></div>
   </div>
   <div class="grade-preview" id="gradePreview">${gradePreview()}</div></div>`;
}
function cadastroGrade() {
  if (!usaGrade()) return '';
  const cores = coresAtivas(), tams = tamAtivos();
  return `<details class="card cad-grade"${!cores.length || !tams.length ? ' open' : ''}><summary><span><b>Cores e tamanhos</b><small>${cores.length} cor(es) · ${tams.length} tamanho(s)</small></span><span class="muted-small">abrir</span></summary>
   <div class="cad-grade-body">
    <div><h4>Cores</h4><div class="tag-edit">${cores.map(c => `<span class="tag-chip">${esc(c.nome)}${c.codigo ? `<small>${esc(c.codigo)}</small>` : ''}${canEdit() ? `<button type="button" data-action="cor-excluir" data-id="${esc(c.id)}" aria-label="Excluir cor ${esc(c.nome)}">×</button>` : ''}</span>`).join('') || '<span class="muted-small">Nenhuma cor.</span>'}</div>
     ${canEdit() ? `<div class="tag-add"><input class="input" id="gNovaCor" placeholder="Nova cor (ex.: AZUL)" autocomplete="off"><input class="input" id="gNovoCod" placeholder="Código (opcional)" autocomplete="off"><button type="button" class="btn" data-action="cor-add">Adicionar</button></div>` : ''}</div>
    <div><h4>Tamanhos <small class="muted-small">na ordem da grade</small></h4><div class="tag-edit">${tams.map((t, i) => `<span class="tag-chip">${canEdit() && i > 0 ? `<button type="button" data-action="tam-mover" data-id="${esc(t.id)}" data-dir="-1" aria-label="Mover ${esc(t.nome)} para a esquerda">‹</button>` : ''}${esc(t.nome)}${canEdit() && i < tams.length - 1 ? `<button type="button" data-action="tam-mover" data-id="${esc(t.id)}" data-dir="1" aria-label="Mover ${esc(t.nome)} para a direita">›</button>` : ''}${canEdit() ? `<button type="button" data-action="tam-excluir" data-id="${esc(t.id)}" aria-label="Excluir tamanho ${esc(t.nome)}">×</button>` : ''}</span>`).join('') || '<span class="muted-small">Nenhum tamanho.</span>'}</div>
     ${canEdit() ? `<div class="tag-add"><input class="input" id="gNovoTam" placeholder="Novo tamanho (ex.: GG)" autocomplete="off"><button type="button" class="btn" data-action="tam-add">Adicionar</button></div>` : ''}</div>
   </div></details>`;
}
async function gradeCadastro(acao, dados, msg) {
  try { const r = await window.GUT_API.corte(acao, dados); await loadData(); toast(r?.acao === 'inativado' ? 'Já usado em cortes: foi desativado e some das listas.' : msg); }
  catch (e) { toast('Não foi possível salvar: ' + (e.message || String(e))); }
}

/* ---------- página Corte ---------- */
/* ---------- clientes da facção e prazo de entrega ---------- */
let loteCli = '';
const clientesLista = () => data.clientes || [];
const clientesAtivos = () => clientesLista().filter(k => k.ativo !== false);
const clienteDe = c => clientesLista().find(k => String(k.id) === String(c.clienteId));
const nomeCliente = c => clienteDe(c)?.nome || c.cliente || '';
function somaDias(d, n) { const x = new Date(String(d).slice(0, 10) + 'T12:00:00'); x.setDate(x.getDate() + Number(n || 0)); return x.toISOString().slice(0, 10); }
function difDias(a, b) { return Math.round((new Date(String(a).slice(0, 10) + 'T12:00:00') - new Date(String(b).slice(0, 10) + 'T12:00:00')) / 864e5); }
function prazoInfo(c, r) {
  r = r || resumoCorte(c); const pct = pctCorte(c, r);
  if (c.entregue) return { cls: 'ent', txt: 'Entregue', sub: fDate(c.entregue) + (c.prazo ? (difDias(c.entregue, c.prazo) > 0 ? ` · ${difDias(c.entregue, c.prazo)} dia(s) depois do prazo` : ' · no prazo') : ''), ordem: 9e9 };
  if (!c.prazo) return { cls: 'sem', txt: 'Sem prazo', sub: pct >= 100 ? 'pronto para entregar' : '', ordem: 8e9 };
  const d = difDias(c.prazo, todayLocal()), pronto = r.fin && pct >= 100;
  if (pronto) return { cls: 'ok', txt: 'Pronto para entregar', sub: 'prazo ' + fDate(c.prazo), ordem: d };
  if (d < 0) return { cls: 'atr', txt: `Atrasado ${-d} dia${d === -1 ? '' : 's'}`, sub: 'prazo ' + fDate(c.prazo), ordem: d };
  if (d === 0) return { cls: 'hoje', txt: 'Entrega hoje', sub: `${pct}% pronto`, ordem: d };
  return { cls: d <= 3 ? 'risco' : 'ok', txt: `Faltam ${d} dia${d === 1 ? '' : 's'}`, sub: 'entrega ' + fDate(c.prazo), ordem: d };
}
function clienteStats(k) {
  const ls = cortesLista().filter(c => String(c.clienteId) === String(k.id));
  const abertos = ls.filter(c => !c.entregue), hoje = todayLocal(), ini = somaDias(hoje, -27);
  const rec4 = ls.filter(c => String(c.data).slice(0, 10) >= ini).reduce((s, c) => s + Number(c.quantidade || 0), 0);
  const emAberto = abertos.reduce((s, c) => { const r = resumoCorte(c); return s + Math.max(0, c.quantidade - (r.prontas || 0)); }, 0);
  const atras = abertos.filter(c => c.prazo && difDias(c.prazo, hoje) < 0 && !(resumoCorte(c).fin && pctCorte(c, resumoCorte(c)) >= 100)).length;
  const ent = ls.filter(c => c.entregue && c.prazo), noPrazo = ent.filter(c => difDias(c.entregue, c.prazo) <= 0).length;
  const prox = abertos.filter(c => c.prazo).sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)))[0];
  const aFaturar = abertos.reduce((s, c) => { const f = fatLote(c); return s + Math.max(0, f.total - f.fat); }, 0);
  return { aFaturar, total: ls.length, abertos: abertos.length, emAberto, atras, semana: Math.round(rec4 / 4), pontual: ent.length ? Math.round(noPrazo * 100 / ent.length) : null, prox };
}
function clienteModal(k) {
  const v = x => esc(k?.[x] ?? '');
  showModal(k ? 'Editar cliente' : 'Novo cliente', k ? esc(k.nome) : 'Empresa que manda o corte para a facção costurar.',
  `${k ? `<input type="hidden" name="id" value="${v('id')}">` : ''}
  <fieldset class="acc-fs"><legend>Identificação</legend><div class="form-grid">
   <div class="field"><label for="ckNome">Nome do cliente</label><input class="input" id="ckNome" name="nome" required maxlength="120" value="${v('nome')}" autocomplete="off" placeholder="Ex.: Malharia Bela Moda"></div>
   <div class="field"><label for="ckDoc">CNPJ</label><input class="input" id="ckDoc" name="documento" maxlength="18" inputmode="numeric" value="${esc(fmtDoc(k?.documento))}" data-mask="doc" placeholder="00.000.000/0000-00"></div>
   <div class="field full"><label for="ckRaz">Razão social</label><input class="input" id="ckRaz" name="razaoSocial" maxlength="160" value="${v('razaoSocial')}"></div></div></fieldset>
  <fieldset class="acc-fs"><legend>Combinado com o cliente</legend><div class="form-grid">
   <div class="field"><label for="ckPrazo">Prazo de entrega padrão</label><div class="input-suf"><input class="input" id="ckPrazo" name="prazoDias" type="number" min="1" max="365" step="1" inputmode="numeric" value="${v('prazoDias')}" placeholder="Ex.: 10"><span>dias</span></div><small class="muted-small">Conta a partir do recebimento. Preenche o prazo do lote sozinho.</small></div>
   <div class="field"><label for="ckSem">Média que manda por semana</label><div class="input-suf"><input class="input" id="ckSem" name="pecasSemana" type="number" min="0" step="1" inputmode="numeric" value="${v('pecasSemana')}" placeholder="Ex.: 2000"><span>peças</span></div><small class="muted-small">Ajuda a planejar a capacidade da fábrica.</small></div>
   <div class="field"><label for="ckVal">Valor pago por peça</label><div class="input-suf pre"><span>R$</span><input class="input" id="ckVal" name="valorPeca" inputmode="decimal" value="${k?.valorPeca != null ? esc(String(k.valorPeca).replace('.', ',')) : ''}" placeholder="0,00"></div><small class="muted-small">Opcional. Usado para estimar o faturamento em aberto.</small></div></div></fieldset>
  <fieldset class="acc-fs"><legend>Contato</legend><div class="form-grid">
   <div class="field"><label for="ckCont">Pessoa de contato</label><input class="input" id="ckCont" name="contato" maxlength="80" value="${v('contato')}"></div>
   <div class="field"><label for="ckFone">Telefone / WhatsApp</label><input class="input" id="ckFone" name="telefone" maxlength="16" inputmode="tel" value="${esc(fmtFone(k?.telefone))}" data-mask="fone" placeholder="(00) 00000-0000"></div>
   <div class="field"><label for="ckMail">E-mail</label><input class="input" id="ckMail" name="email" type="email" maxlength="120" value="${v('email')}"></div>
   <div class="field acc-cid"><div><label for="ckCid">Cidade</label><input class="input" id="ckCid" name="cidade" maxlength="80" value="${v('cidade')}"></div><div><label for="ckUf">UF</label><input class="input" id="ckUf" name="uf" maxlength="2" value="${v('uf')}" style="text-transform:uppercase"></div></div>
   <div class="field full"><label for="ckObs">Observações</label><textarea class="input" id="ckObs" name="observacoes" rows="2" maxlength="500" placeholder="Ex.: exige revisão 100%, retira na sexta">${v('observacoes')}</textarea></div></div></fieldset>`,
  k ? 'Salvar cliente' : 'Cadastrar cliente', 'corte_cliente', 'modal-wide');
}
let fatMes = '';
function faturamentoAba() {
  if (!fatMes) fatMes = todayLocal().slice(0, 7);
  const movs = fatMovs(), mes = movs.filter(m => m.data.slice(0, 7) === fatMes), tot = mes.reduce((s, m) => s + m.valor, 0);
  const abertos = cortesLista().filter(c => !c.entregue), semValor = abertos.filter(c => !c.valorPeca);
  const aFat = abertos.reduce((s, c) => { const f = fatLote(c); return s + Math.max(0, f.total - f.fat); }, 0);
  const agrupa = key => { const m = new Map(); mes.forEach(x => { const k = key(x); const o = m.get(k) || { valor: 0, q: 0, pecas: 0 }; o.valor += x.valor; o.pecas += x.valor / Number(x.c.valorPeca || 1); m.set(k, o); }); return [...m.entries()].sort((a, b) => b[1].valor - a[1].valor); };
  const porCli = agrupa(x => nomeCliente(x.c) || 'Sem cliente'), porProd = agrupa(x => byId('produtos', x.c.produto)?.nome || '—');
  const dias = agrupa(x => x.data).sort((a, b) => a[0].localeCompare(b[0])), maxDia = Math.max(1, ...dias.map(d => d[1].valor));
  const [y, mm] = fatMes.split('-').map(Number), diasUteis = (() => { let n = 0; for (let d = 1; d <= new Date(y, mm, 0).getDate(); d++) { const w = new Date(y, mm - 1, d).getDay(); if (w && w < 6) n++; } return n; })();
  const desp = Number(((data.despesas || []).find(d => d.mes === fatMes) || {}).valor || 0), pctBE = desp ? Math.round(tot * 100 / desp) : 0;
  const beCard = `<section class="card be-card"><div class="be-head"><div><h3 class="card-title">Ponto de equilíbrio do mês</h3><p class="muted-small">Despesa fixa total do mês (salários, aluguel, energia, impostos…). O faturamento precisa cobrir esse valor; o painel da TV mostra a linha subindo até bater nele.</p></div>
    ${data.perfil === 'admin' ? `<form class="be-form" data-type="despesa_mes" id="beForm" novalidate><label class="sr-only" for="beValor">Despesa fixa do mês</label><div class="input-suf pre"><span>R$</span><input class="input" id="beValor" name="valor" inputmode="decimal" value="${desp ? esc(moedaInput(desp)) : ''}" placeholder="0,00"></div><button type="submit" class="btn btn-primary">Salvar despesa</button></form>` : `<b>${desp ? brl(desp) : 'Não informada'}</b>`}</div>
    ${desp ? `<div class="be-prog"><span class="bar"><i class="${tot >= desp ? 'ok' : ''}" style="width:${Math.min(100, pctBE)}%"></i></span><small><b>${pctBE}%</b> · ${brl(tot)} de ${brl(desp)} ${tot >= desp ? `— equilíbrio atingido, ${brl(tot - desp)} acima da despesa` : `— faltam ${brl(desp - tot)}`}</small></div>` : '<p class="muted-small">Informe a despesa para ver quanto falta para o equilíbrio.</p>'}</section>`;
  const tabela = (tit, rows, col) => `<section class="card fat-card"><h3 class="card-title">${tit}</h3>${rows.length ? `<div class="table-wrap"><table class="table fat-table"><thead><tr><th>${col}</th><th class="num">Peças prontas*</th><th class="num">Faturado</th><th class="num">%</th></tr></thead><tbody>${rows.map(([k, o]) => `<tr><td>${esc(k)}</td><td class="num">${fNum(Math.round(o.pecas))}</td><td class="num"><b>${brl(o.valor)}</b></td><td class="num">${tot ? Math.round(o.valor * 100 / tot) : 0}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted-small">Nada faturado neste mês.</p>'}</section>`;
  return `<div class="acc-bar"><label class="acc-emp-pick"><span>Mês</span><input class="input" type="month" id="fatMes" value="${esc(fatMes)}"></label>
    <span class="muted-small">Cada operação apontada no lote vale a fração do tempo dela no produto. Ex.: operação com 25% do tempo de uma peça de R$ 10,00 fatura R$ 2,50 por peça.</span></div>
   <div class="lote-kpis">
    <div class="kpi"><span class="kpi-label">Faturado no mês</span><div class="kpi-value kpi-money">${brl(tot)}</div><span class="kpi-sub">${fNum(new Set(mes.map(m => m.c.id)).size)} lote(s) trabalhados</span></div>
    <div class="kpi"><span class="kpi-label">Média por dia útil</span><div class="kpi-value kpi-money">${brl(dias.length ? tot / dias.length : 0)}</div><span class="kpi-sub">${dias.length} dia(s) com produção · ${diasUteis} úteis no mês</span></div>
    <div class="kpi"><span class="kpi-label">A faturar em aberto</span><div class="kpi-value kpi-money">${brl(aFat)}</div><span class="kpi-sub">${fNum(abertos.length)} lote(s) não entregues</span></div>
    <div class="kpi ${semValor.length ? 'kpi-warn' : ''}"><span class="kpi-label">Lotes sem valor</span><div class="kpi-value">${fNum(semValor.length)}</div><span class="kpi-sub">${semValor.length ? 'informe o valor para entrar no faturamento' : 'todos os lotes em aberto têm valor'}</span></div></div>
   ${beCard}
   ${dias.length ? `<section class="card fat-card"><h3 class="card-title">Faturamento por dia</h3><div class="fat-dias">${dias.map(([d, o]) => `<div class="fat-dia" title="${esc(fDate(d))}: ${esc(brl(o.valor))}"><span class="fat-bar" style="height:${Math.max(4, Math.round(o.valor * 100 / maxDia))}%"></span><small>${esc(d.slice(8, 10))}</small></div>`).join('')}</div></section>` : ''}
   <div class="fat-grid">${tabela('Por cliente', porCli, 'Cliente')}${tabela('Por produto', porProd, 'Produto')}</div>
   <p class="muted-small">* Peças prontas equivalentes: o faturado dividido pelo valor da peça. Só entram apontamentos vinculados a um lote (bipe ou OP digitada) e lotes com valor informado.</p>`;
}
function clientesAba() {
  const ks = clientesAtivos();
  const cards = ks.map(k => {
    const st = clienteStats(k), cap = k.pecasSemana ? Math.round(st.semana * 100 / k.pecasSemana) : null;
    return `<article class="card acc-row cli-row"><div class="acc-row-main"><span class="acc-ava emp" aria-hidden="true">${esc(iniciais(k.nome))}</span><div class="acc-row-id">
      <h3>${esc(k.nome)}</h3><p>${[k.razaoSocial ? esc(k.razaoSocial) : '', k.documento ? 'CNPJ ' + esc(fmtDoc(k.documento)) : ''].filter(Boolean).join(' · ') || [k.contato ? esc(nomeGente(k.contato)) : '', k.telefone ? esc(fmtFone(k.telefone)) : ''].filter(Boolean).join(' · ') || '<span class="acc-vazio">Sem dados de contato</span>'}</p>
      <div class="acc-tags">${k.cidade ? `<span class="pill grey">${esc(k.cidade)}${k.uf ? '/' + esc(k.uf) : ''}</span>` : ''}${st.atras ? `<span class="pill red-pill">${st.atras} atrasado(s)</span>` : ''}${k.observacoes ? `<span class="pill grey" title="${esc(k.observacoes)}">obs.</span>` : ''}</div></div></div>
     <dl class="acc-facts cli-facts">
      <div><dt>Prazo padrão</dt><dd>${k.prazoDias ? `<b>${k.prazoDias}</b> dias` : '<span class="acc-vazio">—</span>'}</dd></div>
      <div><dt>Por semana</dt><dd>${k.pecasSemana ? `combinado <b>${fNum(k.pecasSemana)}</b><br>` : ''}mandou <b>${fNum(st.semana)}</b>${cap != null ? ` <small class="${cap < 80 ? 'warn-text' : ''}">(${cap}%)</small>` : ''}<br><small class="muted-small">média das últimas 4 semanas</small></dd></div>
      <div><dt>Em aberto</dt><dd><b>${fNum(st.abertos)}</b> lote(s)<br>${fNum(st.emAberto)} peças a fazer${st.aFaturar ? `<br><small class="muted-small">${brl(st.aFaturar)} a faturar</small>` : ''}</dd></div>
      <div><dt>Entregas</dt><dd>${st.prox ? `próxima <b>${fDate(st.prox.prazo)}</b><br>` : ''}${st.pontual != null ? `${st.pontual}% no prazo` : '<span class="acc-vazio">nenhuma entregue</span>'}</dd></div></dl>
     <div class="acc-actions">${canEdit() ? `<button class="btn btn-sm btn-primary" data-action="cli-novo-lote" data-id="${esc(k.id)}">＋ Receber lote</button><button class="btn btn-sm" data-action="cli-editar" data-id="${esc(k.id)}">Editar</button>` : ''}<button class="btn btn-sm" data-action="cli-ver-lotes" data-id="${esc(k.id)}">Ver lotes (${st.total})</button>${canEdit() ? `<button class="btn btn-sm btn-danger-soft" data-action="cli-excluir" data-id="${esc(k.id)}">Excluir</button>` : ''}</div></article>`;
  }).join('');
  return `<div class="acc-bar"><span class="muted-small">${fNum(ks.length)} cliente(s) cadastrado(s)</span>${canEdit() ? '<button type="button" class="btn btn-primary" data-action="cli-novo">＋ Novo cliente</button>' : ''}</div>
   <section class="acc-rows">${cards || `<div class="card placeholder"><h3>Nenhum cliente cadastrado</h3><p>Cadastre as empresas que mandam corte para a facção: prazo de entrega combinado, média de peças por semana e contato.</p>${canEdit() ? '<button class="btn btn-primary" data-action="cli-novo">＋ Cadastrar o primeiro cliente</button>' : ''}</div>`}</section>`;
}
function cortePagina() {
  if (!usaCorte()) return title('Lotes recebidos', 'Cortes que os clientes mandam para a facção costurar.') +
    `<div class="card placeholder"><h3>Os lotes estão desligados nesta empresa</h3><p>Um administrador pode ligar em <b>Configurações → Usar lotes recebidos</b>.</p>${data.perfil === 'admin' ? '<button class="btn btn-primary" data-action="cfg-corte" data-on="1">Ligar agora</button>' : ''}</div>`;
  if (!corteForm.data) corteForm.data = todayLocal();
  const cab = title('Lotes recebidos', 'Cortes que os clientes mandam para costurar: prazo de entrega, % pronto e etiqueta para bipar no apontamento.') + subtabs();
  if (sub.corte === 'clientes') return cab + clientesAba();
  if (sub.corte === 'faturamento') return cab + faturamentoAba();
  const prods = cadAtivos(data.produtos), kcli = clientesLista().find(k => String(k.id) === String(corteForm.clienteId));
  const opIgual = corteForm.op ? cortesLista().filter(c => String(c.op).trim().toUpperCase() === String(corteForm.op).trim().toUpperCase()) : [];
  const novo = !canEdit() ? '' : `<section class="card corte-novo">
   <div class="section-head"><div><h3 class="section-title">Receber lote</h3><p class="section-sub">Gera o lote <b class="lote-prox">${esc(proximoLote(corteForm.data))}</b> e a etiqueta para bipar no apontamento.</p></div></div>
   <form id="corteForm" data-type="corte_novo" class="corte-form" novalidate>
    <div class="corte-grid corte-grid-op">
     <div class="field"><label for="cCliSel">Cliente</label><select class="select" id="cCliSel" name="clienteId"><option value="">${clientesAtivos().length ? 'Selecione o cliente' : 'Nenhum cliente cadastrado'}</option>${clientesAtivos().map(k => `<option value="${esc(k.id)}" ${String(k.id) === String(corteForm.clienteId) ? 'selected' : ''}>${esc(k.nome)}</option>`).join('')}<option value="__novo">＋ Cadastrar novo cliente…</option></select></div>
     <div class="field"><label for="cOp">OP / pedido do cliente</label><input class="input" id="cOp" name="op" value="${esc(corteForm.op)}" placeholder="Ex.: 4587" required autocomplete="off"></div>
     <div class="field"><label for="cProd">Produto</label><select class="select" id="cProd" name="produto" required><option value="">Selecione o produto</option>${prods.map(p => `<option value="${esc(p.id)}" ${p.id === corteForm.produto ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div>
     <div class="field"><label for="cTotal">Peças recebidas</label><input class="input" type="number" min="1" step="1" inputmode="numeric" id="cTotal" name="total" value="${esc(corteForm.total)}" placeholder="0" required></div>
     <div class="field"><label for="cData">Recebido em</label><input class="input" type="date" id="cData" name="data" value="${esc(corteForm.data)}" required></div>
     <div class="field"><label for="cPrazo">Prazo de entrega</label><input class="input" type="date" id="cPrazo" name="prazo" value="${esc(corteForm.prazo || '')}" min="${esc(corteForm.data)}"><small class="muted-small">${kcli?.prazoDias ? `Padrão do cliente: ${kcli.prazoDias} dias${corteForm.prazo ? ` · ${difDias(corteForm.prazo, corteForm.data)} dias a partir do recebimento` : ''}` : corteForm.prazo ? `${difDias(corteForm.prazo, corteForm.data)} dias a partir do recebimento` : 'Data combinada com o cliente.'}</small></div>
     <div class="field"><label for="cValor">Valor por peça</label><div class="input-suf pre"><span>R$</span><input class="input" id="cValor" name="valorPeca" inputmode="decimal" value="${esc(corteForm.valor || '')}" placeholder="0,00" autocomplete="off"></div><small class="muted-small" id="cValorTot">${valorTxt()}</small></div>
     <div class="field"><label for="cNota">Nota fiscal / romaneio <span class="muted-small">(opcional)</span></label><input class="input" id="cNota" name="nota" value="${esc(corteForm.nota || '')}" autocomplete="off"></div>
     <div class="field"><label for="cObs">Observação <span class="muted-small">(opcional)</span></label><input class="input" id="cObs" name="observacao" value="${esc(corteForm.obs || '')}" autocomplete="off"></div>
    </div>
    ${opIgual.length ? `<p class="corte-aviso">A OP <b>${esc(corteForm.op)}</b> já tem ${opIgual.length} lote(s): ${opIgual.map(c => `lote ${esc(c.numero)} (${fNum(c.quantidade)} pç)`).join(', ')}. Se for o mesmo lote, use <b>Editar</b> em vez de lançar de novo.</p>` : ''}
    <div class="corte-actions"><button type="submit" class="btn btn-primary">Receber lote e gerar etiqueta</button></div>
   </form></section>`;
  const b = corteBusca.trim().toLowerCase(), hoje = todayLocal();
  const todas = cortesLista().map(c => { const r = resumoCorte(c); return { c, r, p: prazoInfo(c, r), pct: pctCorte(c, r) }; });
  const passa = (x, k) => k === 'todos' || (k === 'abertos' ? !x.c.entregue : k === 'prontos' ? !x.c.entregue && x.r.fin && x.pct >= 100 : k === 'atrasados' ? !x.c.entregue && x.p.cls === 'atr' : !!x.c.entregue);
  const base = todas.filter(x => !loteCli || String(x.c.clienteId) === String(loteCli));
  const linhas = base.filter(x => passa(x, corteFiltro))
    .filter(x => !b || [x.c.numero, x.c.op, nomeCliente(x.c), x.c.nota, byId('produtos', x.c.produto)?.nome].some(t => String(t || '').toLowerCase().includes(b)))
    .sort((a, b2) => corteFiltro === 'fechados' ? String(b2.c.entregue).localeCompare(String(a.c.entregue)) : a.p.ordem - b2.p.ordem || String(a.c.data).localeCompare(String(b2.c.data)));
  const ab = base.filter(x => !x.c.entregue);
  const kpi = `<div class="lote-kpis">
    <div class="kpi"><span class="kpi-label">Lotes em aberto</span><div class="kpi-value">${fNum(ab.length)}</div><span class="kpi-sub">${fNum(ab.reduce((s, x) => s + Number(x.c.quantidade || 0), 0))} peças recebidas</span></div>
    <div class="kpi"><span class="kpi-label">Peças a fazer</span><div class="kpi-value">${fNum(ab.reduce((s, x) => s + Math.max(0, x.c.quantidade - (x.r.prontas || 0)), 0))}</div><span class="kpi-sub">até a operação final</span></div>
    <div class="kpi"><span class="kpi-label">Faturado no mês</span><div class="kpi-value kpi-money">${brl(fatMovs().filter(m => m.data.slice(0, 7) === hoje.slice(0, 7) && (!loteCli || String(m.c.clienteId) === String(loteCli))).reduce((s, m) => s + m.valor, 0))}</div><span class="kpi-sub">${brl(ab.reduce((s, x) => { const f = fatLote(x.c, x.r); return s + Math.max(0, f.total - f.fat); }, 0))} a faturar em aberto</span></div>
    <div class="kpi ${ab.some(x => x.p.cls === 'atr') ? 'kpi-bad' : ''}"><span class="kpi-label">Atrasados</span><div class="kpi-value">${fNum(ab.filter(x => x.p.cls === 'atr').length)}</div><span class="kpi-sub">passaram do prazo</span></div>
    <div class="kpi"><span class="kpi-label">Entregas em 7 dias</span><div class="kpi-value">${fNum(ab.filter(x => x.c.prazo && difDias(x.c.prazo, hoje) >= 0 && difDias(x.c.prazo, hoje) <= 7).length)}</div><span class="kpi-sub">${fNum(ab.filter(x => x.r.fin && x.pct >= 100).length)} pronto(s) para entregar</span></div></div>`;
  const lista = `<section class="card"><div class="section-head"><div><h3 class="section-title">Lotes</h3><p class="section-sub">% pronto = peças que já passaram pela operação final do roteiro (ex.: embalagem). Em aberto até você marcar como entregue.</p></div>
    <div class="lote-tools"><div class="seg">${[['abertos', 'Em aberto'], ['atrasados', 'Atrasados'], ['prontos', 'Prontos'], ['fechados', 'Entregues'], ['todos', 'Todos']].map(([k, l]) => `<button type="button" class="seg-btn${corteFiltro === k ? ' on' : ''}" data-action="corte-filtro" data-k="${k}">${l} <small>${base.filter(x => passa(x, k)).length}</small></button>`).join('')}</div>
    ${clientesAtivos().length ? `<select class="select lote-cli" id="loteCli" aria-label="Filtrar por cliente"><option value="">Todos os clientes</option>${clientesLista().map(k => `<option value="${esc(k.id)}" ${String(k.id) === String(loteCli) ? 'selected' : ''}>${esc(k.nome)}</option>`).join('')}</select>` : ''}
    <input class="input lote-busca" id="loteBusca" type="search" placeholder="Buscar OP, cliente, lote ou nota" value="${esc(corteBusca)}"></div></div>
   <div class="table-wrap"><table class="table table-cards lote-table"><thead><tr><th>OP / lote</th><th>Cliente</th><th>Produto</th><th>Peças</th><th>Pronto / faturado</th><th>Entrega</th><th></th></tr></thead><tbody>
   ${linhas.length ? linhas.map(({ c, r, p, pct }) => `<tr class="${p.cls === 'atr' ? 'row-atr' : ''}">${td('OP / lote', `<button type="button" class="lote-num" data-action="corte-ver" data-id="${esc(c.id)}">${esc(c.op)}</button><small class="cell-sub">lote ${esc(c.numero)}${c.nota ? ' · ' + (/^\s*(nf|romaneio|rom)/i.test(c.nota) ? '' : 'NF ') + esc(c.nota) : ''}</small>`, 'strong card-title')}${td('Cliente', nomeCliente(c) ? esc(nomeCliente(c)) : '<span class="muted-small">—</span>')}${td('Produto', esc(byId('produtos', c.produto)?.nome || '—'))}
      ${td('Peças', `<b>${fNum(c.quantidade)}</b><small class="cell-sub">recebido ${esc(fDate(c.data))}</small>`)}
      ${td('Pronto / faturado', (r.fin ? `<div class="lote-prog"><span class="bar"><i class="${r.status}" style="width:${pct}%"></i></span><small><b>${pct}%</b> pronto · ${fNum(r.prontas)} de ${fNum(c.quantidade)}</small></div>` : '<small class="muted-small">Produto sem operação final</small>') + (() => { const f = fatLote(c, r); return f.valor ? `<small class="cell-sub lote-fat"><b>${brl(f.fat)}</b> de ${brl(f.total)} faturado</small>` : (canEdit() ? `<button type="button" class="text-btn cell-sub" data-action="corte-editar" data-id="${esc(c.id)}">informar valor por peça</button>` : ''); })())}
      ${td('Entrega', `<span class="prazo-st ${p.cls}">${esc(p.txt)}</span>${p.sub ? `<small class="cell-sub">${esc(p.sub)}</small>` : ''}`)}
      ${td('Ações', `<span class="lanc-actions"><button type="button" class="text-btn" data-action="corte-ver" data-id="${esc(c.id)}">Ver</button><button type="button" class="text-btn" data-action="corte-imprimir" data-id="${esc(c.id)}">Etiqueta</button>${canEdit() && !c.entregue ? `<button type="button" class="text-btn" data-action="lote-entregar" data-id="${esc(c.id)}">Entregar</button>` : ''}</span>`)}</tr>`).join('') : `<tr><td colspan="7" class="empty-row">${cortesLista().length ? 'Nenhum lote neste filtro.' : 'Nenhum lote recebido ainda.'}</td></tr>`}
   </tbody></table></div></section>`;
  return cab + kpi + novo + lista;
}
/* ---------- detalhe do lote (baixa) ---------- */
function corteDetalhe(id) {
  const c = cortesLista().find(x => String(x.id) === String(id)); if (!c) return;
  const r = resumoCorte(c), rota = rotaCorte(c);
  const opsHtml = r.ops.length ? `<div class="baixa-ops">${r.ops.map(o => {
      const pct = Math.min(100, o.feito * 100 / c.quantidade), st = o.excesso > 0 || o.volExcedido ? 'excesso' : o.feito >= c.quantidade ? 'ok' : o.feito > 0 ? 'andamento' : 'novo';
      return `<div class="baixa-op${o.r.final ? ' final' : ''}"><div class="baixa-op-top"><b>${esc(o.r.etapa || '')}. ${esc(byId('processos', o.r.processo)?.nome || 'Operação')}</b>${o.r.final ? '<span class="final-flag">FINAL</span>' : ''}${o.r.ativo === false ? '<span class="muted-small">fora do roteiro</span>' : ''}
        <span class="baixa-num">${fNum(o.feito)} / ${fNum(c.quantidade)}</span></div>
        ${c.valorPeca && o.r.ativo !== false ? `<small class="baixa-val">${(Math.round(pesoOp(c.produto, o.r) * 1000) / 10).toLocaleString('pt-BR')}% do tempo · ${brl(valorOp(c, o.r))}/peça · faturado <b>${brl(Math.min(o.feito, c.quantidade) * valorOp(c, o.r))}</b></small>` : ''}
        <span class="bar"><i class="${st}" style="width:${pct}%"></i></span>
        <small class="baixa-msg ${st}">${o.excesso > 0 ? `${fNum(o.excesso)} peça(s) a mais que o cortado` : o.volExcedido ? 'Algum volume passou da quantidade da etiqueta' : o.falta > 0 ? (o.feito ? `${Math.round(o.feito * 100 / c.quantidade)}% · faltam ${fNum(o.falta)}` : 'não iniciada') : 'completa'}</small></div>`;
    }).join('')}</div>` : '<p class="muted-small">O produto não tem operações no roteiro.</p>';
  const mat = `<div class="table-wrap"><table class="table vol-matriz"><thead><tr><th>Volume</th><th>Peças</th>${rota.map(o => `<th title="${esc(byId('processos', o.processo)?.nome || '')}">${esc(o.etapa || '')}${o.final ? '★' : ''}</th>`).join('')}</tr></thead><tbody>
    ${(c.volumes || []).map(v => `<tr><td><b>V${v.numero}</b>${volItem(c, v) ? ` <span class="vm-desc">${esc(volDesc(c, v))}</span>` : ''} <small class="muted-small">${esc(v.codigo)}</small></td><td>${fNum(v.quantidade)}</td>${rota.map(o => { const f = feitoVolRot(v.id, o.id); const st = f > v.quantidade ? 'excesso' : f >= v.quantidade ? 'ok' : f > 0 ? 'andamento' : 'novo'; return `<td class="vm ${st}">${f ? fNum(f) : '·'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div><p class="muted-small vm-leg"><span class="vm ok">completo</span> <span class="vm andamento">parcial</span> <span class="vm excesso">passou</span> · ★ operação final · as colunas são as etapas do roteiro</p>`;
  const body = `<div class="lote-head"><div><span class="muted-small">OP</span><b class="lote-big">${esc(c.op)}</b></div><div><span class="muted-small">Cliente</span><b>${esc(nomeCliente(c) || '—')}</b></div><div><span class="muted-small">Produto</span><b>${esc(byId('produtos', c.produto)?.nome || '—')}</b></div><div><span class="muted-small">Peças</span><b>${fNum(c.quantidade)}</b></div><div><span class="muted-small">Pronto</span><b>${r.fin ? pctCorte(c, r) + '%' : '—'}</b></div><div><span class="muted-small">Faturado</span><b>${c.valorPeca ? brl(fatLote(c, r).fat) : '—'}</b>${c.valorPeca ? `<small class="muted-small">de ${brl(fatLote(c, r).total)} · ${brl(c.valorPeca)}/pç</small>` : ''}</div><div><span class="muted-small">Entrega</span><span class="prazo-st ${prazoInfo(c, r).cls}">${esc(prazoInfo(c, r).txt)}</span></div></div>
    <p class="muted-small lote-meta">Recebido em ${fDate(c.data)}${c.prazo ? ' · prazo ' + fDate(c.prazo) : ''}${c.nota ? ' · NF/romaneio ' + esc(c.nota) : ''}${c.entregue ? ' · entregue em ' + fDate(c.entregue) : ''}${c.observacao ? ' · ' + esc(c.observacao) : ''}</p>
    <h4 class="baixa-tit">Andamento por operação</h4>${opsHtml}${gradeBaixa(c)}${corteUnico(c) ? '' : `<h4 class="baixa-tit">Por volume</h4>${mat}`}
    <div class="lote-foot"><button type="button" class="btn" data-action="corte-imprimir" data-id="${esc(c.id)}">🖨 Imprimir etiqueta</button>${canEdit() ? `${c.entregue ? `<button type="button" class="btn" data-action="lote-desentregar" data-id="${esc(c.id)}">Desfazer entrega</button>` : `<button type="button" class="btn btn-primary" data-action="lote-entregar" data-id="${esc(c.id)}">✓ Marcar como entregue</button>`}<button type="button" class="btn" data-action="corte-editar" data-id="${esc(c.id)}">Editar lote</button><button type="button" class="btn danger-outline" data-action="corte-excluir" data-id="${esc(c.id)}">Excluir lote</button>` : ''}</div>`;
  showModal('OP ' + c.op, `Lote ${esc(c.numero)}${nomeCliente(c) ? ' · ' + esc(nomeCliente(c)) : ''}`, body, 'Fechar', 'corte_ver', 'modal-wide');
  const sb = document.querySelector('#modalForm [type=submit]'); if (sb) sb.dataset.fechar = '1';
}
function gradeBaixa(c) {
  if (!(c.itens || []).length) return '';
  const fin = rotFinal(c), cores = [...new Set(c.itens.map(i => i.cor))], tams = [...new Set(c.itens.map(i => i.tamanho))];
  const ordT = id => (data.tamanhos || []).find(t => String(t.id) === String(id))?.ordem || 0;
  tams.sort((a, b) => ordT(a) - ordT(b));
  const cel = (cor, tam) => {
    const it = c.itens.find(i => i.cor === cor && i.tamanho === tam); if (!it) return '<td class="vm">—</td>';
    const vols = (c.volumes || []).filter(v => String(v.item) === String(it.id));
    const pr = fin ? vols.reduce((s, v) => s + feitoVolRot(v.id, fin.id), 0) : 0;
    const st = pr > it.quantidade ? 'excesso' : pr >= it.quantidade ? 'ok' : pr > 0 ? 'andamento' : 'novo';
    return `<td class="vm ${st}" title="Sublote ${esc(c.numero)}.${it.seq}">${fNum(pr)}<small>/${fNum(it.quantidade)}</small></td>`;
  };
  return `<h4 class="baixa-tit">Prontas por cor e tamanho ${fin ? '<small class="muted-small">(operação final)</small>' : ''}</h4><div class="table-wrap"><table class="table vol-matriz grade-baixa"><thead><tr><th>Cor</th>${tams.map(t => `<th>${esc(tamNome(t))}</th>`).join('')}</tr></thead><tbody>
    ${cores.map(cor => `<tr><td><b>${esc(corNome(cor))}</b></td>${tams.map(t => cel(cor, t)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function corteEditar(id) {
  const c = cortesLista().find(x => String(x.id) === String(id)); if (!c) return;
  const body = `<div class="form-grid"><input type="hidden" name="id" value="${esc(c.id)}">
    <div class="field"><label for="ceOp">OP</label><input class="input" id="ceOp" name="op" value="${esc(c.op)}" required></div>
    <div class="field"><label for="ceCli">Cliente</label><select class="select" id="ceCli" name="clienteId"><option value="">Sem cliente</option>${clientesLista().filter(k => k.ativo !== false || String(k.id) === String(c.clienteId)).map(k => `<option value="${esc(k.id)}" ${String(k.id) === String(c.clienteId) ? 'selected' : ''}>${esc(k.nome)}</option>`).join('')}</select></div>
    <div class="field"><label for="cePrazo">Prazo de entrega</label><input class="input" type="date" id="cePrazo" name="prazo" value="${esc(String(c.prazo || '').slice(0, 10))}"></div>
    <div class="field"><label for="ceNota">Nota fiscal / romaneio</label><input class="input" id="ceNota" name="nota" value="${esc(c.nota || '')}"></div>
    <div class="field"><label for="ceValor">Valor por peça</label><div class="input-suf pre"><span>R$</span><input class="input" id="ceValor" name="valorPeca" inputmode="decimal" value="${esc(moedaInput(c.valorPeca))}" placeholder="0,00"></div><small class="muted-small">Mudar o valor recalcula todo o faturamento deste lote.</small></div>
    <div class="field full"><label for="ceObs">Observação <span class="muted-small">(opcional)</span></label><input class="input" id="ceObs" name="observacao" value="${esc(c.observacao || '')}"></div>
    ${corteUnico(c) && (c.volumes || [])[0] ? `<div class="field"><label for="ceQ">Peças recebidas</label><input class="input" id="ceQ" type="number" min="1" step="1" inputmode="numeric" name="vol_${esc(c.volumes[0].id)}" value="${esc(c.volumes[0].quantidade)}"><small class="muted-small">Não pode ficar abaixo do que já foi lançado em alguma operação.</small></div>` : `<div class="field full"><label>Peças por volume</label><div class="vol-chips">${(c.volumes || []).map(v => `<label class="vol-chip" title="${esc(volDesc(c, v))}"><span>V${v.numero}${volItem(c, v) ? ' · ' + esc(tamNome(volItem(c, v).tamanho)) : ''}</span><input type="number" min="1" step="1" inputmode="numeric" name="vol_${esc(v.id)}" value="${esc(v.quantidade)}"></label>`).join('')}</div>
    <small class="muted-small">Se mudar as quantidades, reimprima as etiquetas.</small></div>`}</div>`;
  showModal('Editar lote · OP ' + c.op, esc(byId('produtos', c.produto)?.nome || ''), body, 'Salvar alterações', 'corte_editar');
}
async function corteExcluir(id) {
  const c = cortesLista().find(x => String(x.id) === String(id)); if (!c) return;
  if (!confirmar(`Excluir o lote ${c.numero} (OP ${c.op}, ${fNum(c.quantidade)} peças)?\n\nAs etiquetas impressas deixam de funcionar. Não dá para desfazer.`)) return;
  try { await window.GUT_API.corte('excluir', { id: String(id) }); closeModal(); await loadData(); toast('Lote ' + c.numero + ' excluído.'); }
  catch (e) { toast('Não foi possível excluir: ' + (e.message || String(e))); }
}
async function corteSubmit(form, type, button) {
  try {
    if (type === 'corte_novo' && usaGrade()) {
      const op = String(form.op.value || '').trim(), prod = form.produto.value, por = parseInt(form.porVol.value, 10);
      if (!op) throw Error('Informe a OP.');
      if (!prod) throw Error('Escolha o produto.');
      const cs = (corteForm.cores || []).filter(c => c.cor), ts = (corteForm.tams || []).filter(t => t.tam);
      if (new Set(cs.map(c => c.cor)).size !== cs.length) throw Error('Há uma cor repetida na grade.');
      if (new Set(ts.map(t => t.tam)).size !== ts.length) throw Error('Há um tamanho repetido na grade.');
      const itens = gradeItens();
      if (!itens.length) throw Error('Monte a grade: ao menos uma cor com folhas e um tamanho com riscos.');
      const total = itens.reduce((s, i) => s + i.quantidade, 0);
      if (button) { button.disabled = true; button.textContent = 'Gerando...'; }
      const r = await window.GUT_API.corte('criar', { op, produto: prod, data: form.data.value, itens: itens.map(i => ({ ...i, volumes: por > 0 ? dividirVolumes(i.quantidade, por) : [] })) });
      corteForm = { op: '', produto: prod, data: form.data.value, total: '', porVol: form.porVol.value, vols: [], cores: [], tams: [] };
      await loadData();
      toast(`Lote ${r?.numero} gerado: ${r?.sublotes} sublote(s), ${r?.volumes} volume(s), ${fNum(r?.quantidade ?? total)} peças.`);
      if (r?.id && confirmar(`Lote ${r.numero} gerado. Imprimir as ${r.volumes} etiqueta(s) agora?`)) corteImprimir(r.id);
    } else if (type === 'corte_novo') {
      const op = String(form.op.value || '').trim(), prod = form.produto.value, total = parseInt(form.total.value, 10), clienteId = form.clienteId.value === '__novo' ? '' : form.clienteId.value, prazo = form.prazo.value;
      if (!clienteId && clientesAtivos().length) throw Error('Escolha o cliente que mandou o lote.');
      if (!op) throw Error('Informe a OP ou o pedido do cliente.');
      if (!prod) throw Error('Escolha o produto.');
      if (!(total > 0)) throw Error('Informe as peças recebidas.');
      if (prazo && prazo < form.data.value) throw Error('O prazo de entrega não pode ser antes do recebimento.');
      const valorPeca = numBR(form.valorPeca.value);
      if (form.valorPeca.value.trim() && !(valorPeca >= 0)) throw Error('Valor por peça inválido. Use, por exemplo, 10,50.');
      const igual = cortesLista().filter(c => String(c.op).trim().toUpperCase() === op.toUpperCase());
      if (igual.length && !confirmar(`A OP ${op} já tem lote lançado (${igual.map(c => 'lote ' + c.numero).join(', ')}). Lançar outro lote para a mesma OP?`)) return;
      if (button) { button.disabled = true; button.textContent = 'Gerando...'; }
      const r = await window.GUT_API.corte('criar', { op, clienteId, prazo, valorPeca: Number.isFinite(valorPeca) ? String(valorPeca) : '', nota: String(form.nota.value || '').trim(), produto: prod, data: form.data.value, observacao: String(form.observacao.value || '').trim(), volumes: [total] });
      corteForm = { op: '', clienteId: '', produto: '', data: form.data.value, total: '', prazo: '', nota: '', valor: '', porVol: '', vols: [], obs: '' };
      await loadData();
      toast(`Lote ${r?.numero} recebido: OP ${op}, ${fNum(r?.quantidade)} peças.`);
      if (r?.id && confirmar(`Lote ${r.numero} (OP ${op}) gerado. Imprimir a etiqueta agora?`)) corteImprimir(r.id);
    } else if (type === 'corte_editar') {
      const fd = new FormData(form), vols = [];
      fd.forEach((v, k) => { if (k.startsWith('vol_')) vols.push({ id: k.slice(4), quantidade: parseInt(v, 10) }); });
      if (vols.some(v => !(v.quantidade > 0))) throw Error('Cada volume precisa ter pelo menos 1 peça.');
      if (button) { button.disabled = true; button.textContent = 'Gravando...'; }
      await window.GUT_API.corte('editar', { id: fd.get('id'), op: fd.get('op'), observacao: fd.get('observacao'), volumes: vols });
      const vp = numBR(fd.get('valorPeca')); if (String(fd.get('valorPeca') || '').trim() && !(vp >= 0)) throw Error('Valor por peça inválido. Use, por exemplo, 10,50.');
      await window.GUT_API.cliente('lote', { id: fd.get('id'), clienteId: fd.get('clienteId') || '', prazo: fd.get('prazo') || '', nota: fd.get('nota') || '', valorPeca: Number.isFinite(vp) ? String(vp) : '' });
      closeModal(); await loadData(); toast('Lote atualizado.');
    } else if (type === 'corte_cliente') {
      const fd = new FormData(form), g = k => String(fd.get(k) || '').trim();
      if (!g('nome')) throw Error('Informe o nome do cliente.');
      if (g('uf') && g('uf').length !== 2) throw Error('A UF tem 2 letras (ex.: SP).');
      if (button) { button.disabled = true; button.textContent = 'Gravando...'; }
      const novo = !g('id');
      const r = await window.GUT_API.cliente('salvar', { id: g('id'), nome: g('nome'), razaoSocial: g('razaoSocial'), documento: soDig(g('documento')) || g('documento'), contato: g('contato'), telefone: soDig(g('telefone')), email: g('email').toLowerCase(), cidade: g('cidade'), uf: g('uf').toUpperCase(), prazoDias: g('prazoDias'), pecasSemana: g('pecasSemana'), valorPeca: g('valorPeca').replace(/\./g, '').replace(',', '.'), observacoes: g('observacoes') });
      closeModal(); await loadData();
      if (novo && cliVoltarLote) { cliVoltarLote = false; sub.corte = 'lotes'; corteForm.clienteId = r?.id || ''; aplicarPrazoPadrao(); render(); }
      toast(novo ? `Cliente ${g('nome')} cadastrado.` : 'Cliente atualizado.');
    } else if (type === 'despesa_mes') {
      const raw = String(form.valor.value || '').trim(), v = raw ? numBR(raw) : '';
      if (raw && !(v >= 0)) throw Error('Valor inválido. Use, por exemplo, 45.000,00.');
      if (button) { button.disabled = true; button.textContent = 'Salvando...'; }
      await window.GUT_API.despesa(fatMes, raw ? String(v) : '');
      await loadData(); toast(raw ? `Despesa de ${fatMes.slice(5, 7)}/${fatMes.slice(0, 4)} salva: ${brl(v)}.` : 'Despesa do mês removida.');
    } else if (type === 'corte_ver') { closeModal(); }
  } catch (e) { toast('Não foi possível gravar: ' + (e.message || String(e))); if (button) { button.disabled = false; button.textContent = type === 'corte_novo' ? 'Receber lote e gerar etiqueta' : type === 'corte_cliente' ? 'Salvar cliente' : type === 'despesa_mes' ? 'Salvar despesa' : 'Salvar alterações'; } }
}

/* ---------- etiquetas para imprimir ---------- */
function corteImprimir(id) {
  const c = cortesLista().find(x => String(x.id) === String(id)); if (!c) { toast('Lote não encontrado. Atualize a página.'); return; }
  const w = window.open('', '_blank');
  if (!w) { toast('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.'); return; }
  const prod = byId('produtos', c.produto)?.nome || '', emp = data.empresa?.nome || '', n = (c.volumes || []).length;
  const un = corteUnico(c);
  const tickets = (c.volumes || []).map(v => `<article class="tk${volItem(c, v) ? ' tk-grade' : ''}${un ? ' tk-un' : ''}"><header><span>${esc(emp)}</span><span>${c.prazo ? 'Entrega ' + esc(fDate(c.prazo)) : 'Recebido ' + esc(fDate(c.data))}</span></header>
    <div class="tk-body"><div class="tk-info">${un ? `<small>OP</small><b class="tk-lote">${esc(c.op)}</b>${nomeCliente(c) ? `<div class="tk-cli">${esc(nomeCliente(c))}</div>` : ''}<div class="tk-vol">LOTE <b>${esc(c.numero)}</b></div>` : `<small>LOTE</small><b class="tk-lote">${esc(c.numero)}</b>${volItem(c, v) ? `<div class="tk-sub">SUBLOTE ${esc(subNum(c, v))}</div>` : ''}<div class="tk-vol">VOLUME <b>${v.numero}</b> / ${n}</div>`}
      <dl><dt>Produto</dt><dd>${esc(prod)}</dd>${volItem(c, v) ? `<dt>Cor/Tam.</dt><dd class="tk-ct">${esc(corNome(volItem(c, v).cor))} · <b>${esc(tamNome(volItem(c, v).tamanho))}</b></dd>` : ''}${un ? '' : `<dt>OP</dt><dd>${esc(c.op)}</dd>${c.cliente ? `<dt>Cliente</dt><dd>${esc(c.cliente)}</dd>` : ''}`}<dt>Peças</dt><dd class="tk-q">${fNum(v.quantidade)}</dd></dl></div>
      <div class="tk-qr"><div class="qr">${window.GUTQR ? window.GUTQR.svg(v.codigo) : ''}</div><code>${esc(v.codigo)}</code></div></div></article><!--tk-->`).join('');
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Etiqueta OP ${esc(c.op)} · lote ${esc(c.numero)}</title>
  <style>
   @page{size:A4;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111}
   .bar{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 14px;background:#f3f5f7;border-bottom:1px solid #d9dee4;font-size:13px}
   .bar button{font:inherit;font-weight:700;padding:8px 16px;border-radius:8px;border:0;background:#0f7a59;color:#fff;cursor:pointer}
   .grid{display:grid;grid-template-columns:1fr 1fr;gap:0;padding:6mm;break-after:page}.grid:last-child{break-after:auto}
   .tk{border:1.5px dashed #888;padding:4mm 5mm;height:62mm;display:flex;flex-direction:column;break-inside:avoid;margin:-.75px}
   .tk header{display:flex;justify-content:space-between;font-size:9pt;color:#555;border-bottom:1px solid #ccc;padding-bottom:1.5mm;margin-bottom:2mm}
   .tk-body{display:flex;gap:4mm;flex:1;align-items:center}.tk-info{flex:1;min-width:0}
   .tk-info small{font-size:8pt;letter-spacing:1px;color:#555}.tk-lote{display:block;font-size:24pt;line-height:1;margin:.5mm 0 1.5mm;letter-spacing:.5px}
   .tk-sub{font-size:8.5pt;font-weight:700;margin:-.5mm 0 1mm;letter-spacing:.3px}.tk-ct b{font-size:12pt}
   .tk-grade .tk-lote{font-size:20pt}.tk-grade .tk-vol{margin-bottom:1.2mm}.tk-grade dl{font-size:9pt;gap:.3mm 2mm}.tk-grade dd{-webkit-line-clamp:1}.tk-grade .tk-q{font-size:12pt}
   .tk-vol{display:inline-block;background:#111;color:#fff;padding:1mm 2.5mm;border-radius:2mm;font-size:10pt;margin-bottom:2mm}.tk-vol b{font-size:13pt}
   dl{display:grid;grid-template-columns:auto 1fr;gap:.6mm 2.5mm;margin:0;font-size:10pt}dt{color:#555}dd{margin:0;font-weight:700;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.15}.tk-q{font-size:14pt}
   .tk-qr{display:flex;flex-direction:column;align-items:center;gap:1mm}.qr{width:34mm;height:34mm}.qr img,.qr svg{width:100%;height:100%;image-rendering:pixelated}
   code{font-size:8pt}
   .tk-un .tk-lote{font-size:28pt}.tk-cli{font-size:12pt;font-weight:700;margin:-.5mm 0 1.5mm;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
   @media print{.bar{display:none}.grid{padding:0}}
  </style></head><body><div class="bar"><span>OP <b>${esc(c.op)}</b> · lote ${esc(c.numero)} · ${n} etiqueta(s) · recorte na linha tracejada</span><button onclick="print()">Imprimir</button></div>
  <main>${(() => { const arr = tickets.split('<!--tk-->').filter(Boolean), pg = []; for (let i = 0; i < arr.length; i += 8) pg.push('<section class="grid">' + arr.slice(i, i + 8).join('') + '</section>'); return pg.join(''); })()}</main>
  <script>window.addEventListener('load',function(){setTimeout(function(){print()},250)});<\/script></body></html>`);
  w.document.close();
}

/* ---------- bipe no apontamento ---------- */
function bipeBar() {
  if (!usaCorte() || entry.modo !== 'producao') return '';
  if (!entry.bipeAtivo) return `<div class="bipe-box"><div class="bipe-row"><b>Apontamento manual</b><button type="button" class="btn" data-action="bipe-ativar">▦ Bipar lote / OP</button></div><small class="muted-small">O vínculo com o lote é opcional. Preencha os campos normalmente ou bipe a etiqueta do lote.</small></div>`;
  const vols = entry.volumes || [], idx = volumeIndex();
  const chips = vols.map((x, i) => {
    const it = idx.get(String(x.id)); if (!it) return '';
    const feito = entry.roteiro ? feitoVolRot(x.id, entry.roteiro) : 0, depois = feito + (Number(vols.length > 1 ? x.q : entry.realizado) || 0);
    const cabe = Math.max(0, it.v.quantidade - feito), un = corteUnico(it.c);
    const aviso = entry.roteiro && depois > it.v.quantidade ? `<small class="bipe-warn">${cabe ? `só cabem mais ${fNum(cabe)} nesta operação — não será aceito acima disso` : 'esta operação já está completa no lote'}</small>` :
      entry.roteiro ? `<small class="bipe-info">${fNum(feito)} de ${fNum(it.v.quantidade)} já lançadas nesta operação · faltam ${fNum(cabe)}${it.c.valorPeca && byId('roteiro', entry.roteiro) ? ` · vale ${brl(valorOp(it.c, byId('roteiro', entry.roteiro)))}/peça` : ''}</small>` : '<small class="bipe-info">Escolha a operação para ver o saldo.</small>';
    const r = resumoCorte(it.c), pct = pctCorte(it.c, r);
    return `<div class="bipe-chip${aviso.includes('bipe-warn') ? ' warn' : ''}"><div><b>OP ${esc(it.c.op)}${nomeCliente(it.c) ? ' · ' + esc(nomeCliente(it.c)) : ''}</b><small>Lote ${esc(un ? it.c.numero : subNum(it.c, it.v) + ' · V' + it.v.numero)} · ${fNum(it.v.quantidade)} peças${r.fin ? ` · ${pct}% pronto` : ''}${it.c.prazo && !it.c.entregue ? ` · entrega ${esc(fDate(it.c.prazo))}` : ''}</small>${aviso}</div>
      ${vols.length > 1 ? `<label>Peças <input type="number" min="0" step="1" inputmode="numeric" data-bipeq="${i}" value="${esc(x.q)}"></label>` : ''}
      <button type="button" class="bipe-x" data-action="bipe-remover" data-i="${i}" aria-label="Tirar volume V${it.v.numero}">×</button></div>`;
  }).join('');
  return `<div class="bipe-box"><div class="bipe-row"><label for="bipeInput" class="bipe-label">▦ Bipar lote</label>
    <input class="input bipe-input" id="bipeInput" placeholder="Bipe a etiqueta ou digite a OP" autocomplete="off" enterkeyhint="go">
    <button type="button" class="btn" data-action="bipe-confirmar">Adicionar</button><button type="button" class="btn" data-action="bipe-camera">📷 Câmera</button><button type="button" class="btn" data-action="bipe-manual">Manual</button></div>
    ${vols.length ? `<div class="bipe-list">${chips}</div>${vols.length > 1 ? '<small class="muted-small">As peças somam no campo “Peças realizadas”.</small>' : ''}` : '<small class="muted-small">Bipando a etiqueta ou digitando a OP, o produto e o saldo do lote já entram no apontamento. O sistema não aceita mais peças do que o lote tem.</small>'}</div>`;
}
function bipeSomar() {
  if ((entry.volumes || []).length < 2) return; // um corte só: as peças são as do campo “Peças realizadas”
  const total = entry.volumes.reduce((s, x) => s + (Number(x.q) || 0), 0);
  entry.realizado = String(total);
  const inp = $('#entryRealizado'); if (inp) inp.value = entry.realizado;
}
function bipeProcessar(codigo) {
  if (!String(codigo || '').trim()) return;
  const it = acharVolume(codigo, entry.roteiro);
  if (!it) { toast('Não achei lote com a OP ou etiqueta ' + String(codigo).trim() + '. Confira se o lote foi recebido nesta empresa.'); bipeFoco(); return; }
  entry.volumes = entry.volumes || [];
  if (entry.volumes.some(x => String(x.id) === String(it.v.id))) { toast(`A OP ${it.c.op} já está neste apontamento.`); bipeFoco(); return; }
  if (entry.volumes.length && entry.produto && entry.produto !== it.c.produto) { toast('Este lote é de outro produto. Registre um apontamento separado.'); bipeFoco(); return; }
  if (entry.produto !== it.c.produto) { entry.produto = it.c.produto; entry.roteiro = ''; }
  const feito = entry.roteiro ? feitoVolRot(it.v.id, entry.roteiro) : 0;
  entry.volumes.push({ id: String(it.v.id), q: entry.volumes.length ? Math.max(0, it.v.quantidade - feito) : '' });
  bipeSomar();
  render();
  toast(`OP ${it.c.op}${nomeCliente(it.c) ? ' · ' + nomeCliente(it.c) : ''} — ${byId('produtos', it.c.produto)?.nome || ''}, ${fNum(it.v.quantidade)} peças${entry.roteiro ? '' : '. Escolha a operação.'}`);
  bipeFoco();
}
function bipeFoco() { const b = $('#bipeInput'); if (b && matchMedia('(pointer:fine)').matches) b.focus(); }

/* câmera: BarcodeDetector quando houver; senão jsQR (carregado na hora) */
let camStream = null, camLoop = 0;
function carregarScript(src) { return new Promise((ok, erro) => { if ([...document.scripts].some(s => s.src === src)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(Error('sem internet para carregar o leitor')); document.head.appendChild(s); }); }
async function bipeCamera() {
  if (!navigator.mediaDevices?.getUserMedia) { toast('Este navegador não libera a câmera. Use o leitor ou digite o código.'); return; }
  showModal('Ler etiqueta', 'Aponte a câmera para o QR Code do volume.', '<div class="cam-box"><video id="camVideo" playsinline muted></video><div class="cam-mira"></div></div><p class="muted-small" id="camMsg">Abrindo a câmera…</p>', 'Fechar', 'cam_fechar');
  const sb = document.querySelector('#modalForm [type=submit]'); if (sb) sb.dataset.fechar = '1';
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const vid = $('#camVideo'); if (!vid) { camParar(); return; }
    vid.srcObject = camStream; await vid.play();
    let det = null;
    if ('BarcodeDetector' in window) { try { det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (_) { det = null; } }
    if (!det) await carregarScript(JSQR_LIB);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    $('#camMsg').textContent = 'Procurando o QR Code…';
    const passo = async () => {
      if (!camStream || !$('#camVideo')) return;
      let txt = null;
      try {
        if (det) { const r = await det.detect(vid); txt = r[0]?.rawValue || null; }
        else if (vid.videoWidth) { cv.width = vid.videoWidth; cv.height = vid.videoHeight; ctx.drawImage(vid, 0, 0); const img = ctx.getImageData(0, 0, cv.width, cv.height); txt = window.jsQR(img.data, cv.width, cv.height)?.data || null; }
      } catch (_) { }
      if (txt) { navigator.vibrate?.(80); camParar(); closeModal(); bipeProcessar(txt); return; }
      camLoop = requestAnimationFrame(passo);
    };
    passo();
  } catch (e) { const m = $('#camMsg'); if (m) m.textContent = 'Não foi possível abrir a câmera: ' + (e.message || e) + '. Use o leitor ou digite o código.'; camParar(); }
}
function camParar() { cancelAnimationFrame(camLoop); if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } }

/* selo no histórico e na lista do dia */
function loteBadge(l) {
  const ms = bx().porLanc.get(String(l.id)); if (!ms || !ms.length) return '';
  const idx = volumeIndex();
  const txt = ms.map(m => { const it = idx.get(String(m.v)); return it ? `${subNum(it.c, it.v)} V${it.v.numero}` : ''; }).filter(Boolean);
  return txt.length ? `<span class="l-badge" title="Volumes bipados">▦ ${esc(txt.length > 2 ? txt.slice(0, 2).join(', ') + ` +${txt.length - 2}` : txt.join(', '))}</span>` : '';
}

/* ---------- eventos ---------- */
document.addEventListener('paste', ev => {
  if (ev.target?.id !== 'bipeInput') return;
  const txt = ev.clipboardData?.getData('text') || '';
  if (!txt.trim()) return;
  ev.preventDefault(); ev.target.value = ''; bipeProcessar(txt);
});
document.addEventListener('keydown', ev => {
  if (ev.target?.id === 'bipeInput' && (ev.key === 'Enter' || ev.key === 'Tab') && ev.target.value.trim()) { ev.preventDefault(); const v = ev.target.value; ev.target.value = ''; bipeProcessar(v); }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.dataset?.bipeq != null) { const x = (entry.volumes || [])[+t.dataset.bipeq]; if (x) { x.q = t.value; bipeSomar(); if (typeof paintPreview === 'function') paintPreview(); } }
  if (t.dataset?.volq != null) { const vols = corteForm.vols.length ? corteForm.vols : dividirVolumes(corteForm.total, corteForm.porVol); vols[+t.dataset.volq] = t.value; corteForm.vols = vols; const h = document.querySelector('.vol-preview-head span'); if (h) { const s = vols.reduce((a, q) => a + (Number(q) || 0), 0); h.innerHTML = fNum(s) + ' peças' + (corteForm.total && s !== Number(corteForm.total) ? ` <em class="warn-text">(diferente das ${fNum(Number(corteForm.total))} cortadas)</em>` : ''); } }
  if (t.id === 'loteBusca') { corteBusca = t.value; const pos = t.selectionStart; render(); const n = $('#loteBusca'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) { } } }
  if (t.closest?.('#corteForm')) { const k = { cOp: 'op', cTotal: 'total', cObs: 'obs', cNota: 'nota', cValor: 'valor' }[t.id]; if (k) corteForm[k] = t.value; if (t.id === 'cValor') corteForm.valorManual = !!t.value; if (t.id === 'cValor' || t.id === 'cTotal') { const e = $('#cValorTot'); if (e) e.textContent = valorTxt(); } }
  if (t.dataset?.gfolhas != null) corteForm.cores[+t.dataset.gfolhas].folhas = t.value;
  if (t.dataset?.griscos != null) corteForm.tams[+t.dataset.griscos].riscos = t.value;
  if (t.dataset?.gfolhas != null || t.dataset?.griscos != null || t.id === 'cPor') { if (t.id === 'cPor') corteForm.porVol = t.value; const gp = $('#gradePreview'); if (gp) gp.innerHTML = gradePreview(); }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset?.bipeq != null) { const box = document.querySelector('.bipe-box'); if (box) { const tmp = document.createElement('div'); tmp.innerHTML = bipeBar(); try { box.replaceWith(tmp.firstElementChild); } catch (_) { } } return; }
  if (t.id === 'loteCli') { loteCli = t.value; render(); return; }
  if (t.id === 'fatMes') { fatMes = t.value || todayLocal().slice(0, 7); render(); return; }
  if (!t.closest?.('#corteForm')) return;
  if (t.id === 'cCliSel') { if (t.value === '__novo') { t.value = corteForm.clienteId || ''; cliVoltarLote = true; clienteModal(null); return; } corteForm.clienteId = t.value; aplicarPrazoPadrao(true); render(); return; }
  if (t.id === 'cPrazo') { corteForm.prazo = t.value; corteForm.prazoManual = !!t.value; render(); return; }
  if (t.id === 'cProd') corteForm.produto = t.value;
  if (t.dataset?.gcor != null) { corteForm.cores[+t.dataset.gcor].cor = t.value; const gp = $('#gradePreview'); if (gp) gp.innerHTML = gradePreview(); return; }
  if (t.dataset?.gtam != null) { corteForm.tams[+t.dataset.gtam].tam = t.value; const gp = $('#gradePreview'); if (gp) gp.innerHTML = gradePreview(); return; }
  if (t.id === 'cPor' && usaGrade()) { corteForm.porVol = t.value; return; }
  if (t.id === 'cData') { corteForm.data = t.value; aplicarPrazoPadrao(); render(); }
  if (t.id === 'cTotal') corteForm.total = t.value;
  if (t.id === 'cOp') { // OP que já existe: puxa cliente e produto do corte anterior
    corteForm.op = t.value; const ant = cortesLista().find(c => String(c.op).trim().toUpperCase() === t.value.trim().toUpperCase());
    if (ant) { if (!corteForm.clienteId && ant.clienteId) { corteForm.clienteId = ant.clienteId; aplicarPrazoPadrao(); } if (!corteForm.produto) corteForm.produto = ant.produto; }
    render(); setTimeout(() => $('#cProd')?.focus(), 0); }
});
document.addEventListener('submit', ev => {
  const f = ev.target; if (f?.id !== 'corteForm' && f?.id !== 'beForm') return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  corteSubmit(f, f.id === 'beForm' ? 'despesa_mes' : 'corte_novo', f.querySelector('[type=submit]'));
}, true);
let cliVoltarLote = false;
const numBR = x => { const t = String(x ?? '').trim(); if (!t) return NaN; return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); };
const moedaInput = n => n == null || n === '' ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
function valorTxt() {
  const v = numBR(corteForm.valor), q = parseInt(corteForm.total, 10), k = clientesLista().find(x => String(x.id) === String(corteForm.clienteId));
  if (!(v > 0)) return k ? 'Sem valor no cadastro do cliente. Informe para acompanhar o faturamento.' : 'O que o cliente paga por peça pronta.';
  return q > 0 ? `Lote vale ${brl(v * q)}` + (corteForm.produto && !tempoRota(corteForm.produto) ? ' · o produto não tem tempos no roteiro' : '') : 'O que o cliente paga por peça pronta.';
}
function aplicarPrazoPadrao(forcar) {
  const k = clientesLista().find(x => String(x.id) === String(corteForm.clienteId));
  if (forcar) corteForm.prazoManual = false;
  if (!corteForm.prazoManual) corteForm.prazo = k?.prazoDias ? somaDias(corteForm.data || todayLocal(), k.prazoDias) : (forcar ? '' : corteForm.prazo);
  if (forcar && !corteForm.valorManual) corteForm.valor = k?.valorPeca != null ? moedaInput(k.valorPeca) : '';
}
async function loteEntrega(id, data) {
  const c = cortesLista().find(x => String(x.id) === String(id)); if (!c) return;
  if (data) { const r = resumoCorte(c), pct = pctCorte(c, r);
    if (!confirmar(`Marcar o lote ${c.numero} (OP ${c.op}${nomeCliente(c) ? ', ' + nomeCliente(c) : ''}) como entregue hoje?${r.fin && pct < 100 ? `\n\nAtenção: só ${pct}% está pronto na operação final.` : ''}`)) return; }
  try { await window.GUT_API.cliente('lote', { id: String(id), entregue: data || '' }); closeModal(); await loadData(); toast(data ? `Lote ${c.numero} entregue.` : 'Entrega desfeita: o lote voltou para em aberto.'); }
  catch (e) { toast('Não foi possível gravar: ' + (e.message || String(e))); }
}
function corteAcao(name, el) {
  switch (name) {
    case 'lote-entregar': loteEntrega(el.dataset.id, todayLocal()); return true;
    case 'lote-desentregar': loteEntrega(el.dataset.id, ''); return true;
    case 'cli-novo': cliVoltarLote = false; clienteModal(null); return true;
    case 'cli-editar': clienteModal(clientesLista().find(k => String(k.id) === String(el.dataset.id))); return true;
    case 'cli-ver-lotes': loteCli = el.dataset.id; corteFiltro = 'todos'; sub.corte = 'lotes'; render(); return true;
    case 'cli-novo-lote': corteForm.clienteId = el.dataset.id; aplicarPrazoPadrao(true); sub.corte = 'lotes'; render(); setTimeout(() => { $('#cOp')?.focus(); $('#corteForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 0); return true;
    case 'cli-excluir': (async () => { const k = clientesLista().find(x => String(x.id) === String(el.dataset.id)); if (!k || !confirmar(`Excluir o cliente ${k.nome}?\n\nSe ele já tem lotes, fica só desativado e os lotes continuam com o nome dele.`)) return;
      try { const r = await window.GUT_API.cliente('excluir', { id: k.id }); await loadData(); toast(r?.acao === 'inativado' ? 'Cliente desativado (tem lotes no histórico).' : 'Cliente excluído.'); } catch (e) { toast('Não foi possível excluir: ' + (e.message || String(e))); } })(); return true;
    case 'corte-ver': corteDetalhe(el.dataset.id); return true;
    case 'corte-imprimir': corteImprimir(el.dataset.id); return true;
    case 'corte-editar': corteEditar(el.dataset.id); return true;
    case 'corte-excluir': corteExcluir(el.dataset.id); return true;
    case 'corte-filtro': corteFiltro = el.dataset.k; render(); return true;
    case 'bipe-ativar': entry.bipeAtivo=true; render(); bipeFoco(); return true;
    case 'bipe-manual': if ((entry.volumes||[]).length && !window.confirm('Retirar os volumes deste apontamento e continuar manualmente?')) return true; if ((entry.volumes||[]).length) entry.realizado=''; entry.volumes=[]; entry.bipeAtivo=false; render(); return true;
    case 'bipe-confirmar': { const b=$('#bipeInput'); if(b && b.value.trim()){const v=b.value;b.value='';bipeProcessar(v);} return true; }
    case 'bipe-camera': bipeCamera(); return true;
    case 'bipe-remover': (entry.volumes || []).splice(+el.dataset.i, 1); bipeSomar(); if (!(entry.volumes || []).length) entry.realizado = ''; render(); return true;
    case 'grade-add': corteForm.op = $('#cOp')?.value ?? corteForm.op; corteForm[el.dataset.k].push(el.dataset.k === 'cores' ? { cor: '', folhas: '' } : { tam: '', riscos: '' }); render(); return true;
    case 'grade-rem': corteForm.op = $('#cOp')?.value ?? corteForm.op; corteForm[el.dataset.k].splice(+el.dataset.i, 1); render(); return true;
    case 'cor-add': { const n = $('#gNovaCor')?.value.trim(); if (!n) { toast('Digite o nome da cor.'); return true; } gradeCadastro('cor_salvar', { nome: n.toUpperCase(), codigo: $('#gNovoCod')?.value.trim() }, 'Cor adicionada.'); return true; }
    case 'tam-add': { const n = $('#gNovoTam')?.value.trim(); if (!n) { toast('Digite o tamanho.'); return true; } corteForm.tams = []; gradeCadastro('tam_salvar', { nome: n.toUpperCase() }, 'Tamanho adicionado.'); return true; }
    case 'cor-excluir': { const c = (data.cores || []).find(x => String(x.id) === el.dataset.id); if (c && confirmar(`Excluir a cor ${c.nome}?`)) gradeCadastro('cor_excluir', { id: el.dataset.id }, 'Cor excluída.'); return true; }
    case 'tam-excluir': { const t = (data.tamanhos || []).find(x => String(x.id) === el.dataset.id); if (t && confirmar(`Excluir o tamanho ${t.nome}?`)) { corteForm.tams = []; gradeCadastro('tam_excluir', { id: el.dataset.id }, 'Tamanho excluído.'); } return true; }
    case 'tam-mover': {
      const lst = tamAtivos(), i = lst.findIndex(t => String(t.id) === el.dataset.id), j = i + Number(el.dataset.dir);
      if (i < 0 || j < 0 || j >= lst.length) return true;
      const a = lst[i], b = lst[j];
      (async () => { try { await window.GUT_API.corte('tam_salvar', { id: a.id, nome: a.nome, ordem: j + 1 }); await window.GUT_API.corte('tam_salvar', { id: b.id, nome: b.nome, ordem: i + 1 });
        for (let k = 0; k < lst.length; k++) if (k !== i && k !== j && lst[k].ordem !== k + 1) await window.GUT_API.corte('tam_salvar', { id: lst[k].id, nome: lst[k].nome, ordem: k + 1 });
        corteForm.tams = []; await loadData(); } catch (e) { toast('Não foi possível mover: ' + (e.message || String(e))); } })();
      return true;
    }
    case 'cfg-grade-toggle': (async () => { try { await window.GUT_API.corte('config', { corteGrade: el.checked }); corteForm.cores = []; corteForm.tams = []; await loadData(); toast(el.checked ? 'Corte com cor e grade liberado.' : 'Corte com cor e grade desligado. O corte volta a ser simples.'); } catch (e) { toast('Não foi possível alterar: ' + (e.message || String(e))); } })(); return true;
    case 'cfg-corte-toggle': el.dataset.on = el.checked ? '1' : '0';
    case 'cfg-corte': (async () => { try { await window.GUT_API.corte('config', { usaCorte: el.dataset.on === '1' }); await loadData(); toast(el.dataset.on === '1' ? 'Lotes ligados. O menu “Lotes recebidos” e o bipe no apontamento já estão disponíveis.' : 'Lotes desligados.'); } catch (e) { toast('Não foi possível alterar: ' + (e.message || String(e))); } })(); return true;
  }
  return false;
}

boot();
})();
