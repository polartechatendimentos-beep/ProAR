"use client";

import {useState} from "react";
import {faqReviewFresh,learnedFaqReply,learningTopics,type LearnedFaq} from "@/lib/proar-attendance-learning";
import {defaultChatCompanyProfile,profileDepartments,profileTones,type ChatCompanyProfile} from "@/lib/chatdesk-company-profile";
import styles from "./workspace.module.css";
import compact from "./ia-admin-compact.module.css";
import {BookOpenCheck} from "lucide-react";
import {commercialPaymentMethods,type CommercialPaymentPolicy} from "@/lib/proar-commercial-payment-policy";
import {BUDGET_PRICE_TABLES,type BudgetPriceTable} from "@/lib/pdv-price-tables";

const toneLabels={direto:"Direto",acolhedor:"Acolhedor",formal:"Formal"};

export function CompanyAttendanceProfile({value,onChange,view="all"}:{value?:ChatCompanyProfile;onChange:(profile:ChatCompanyProfile)=>void;view?:"all"|"profile"|"learning"}){
  const profile=value??defaultChatCompanyProfile();
  const [catalog,setCatalog]=useState(()=>profile.catalog.join("\n"));
  const [simulation,setSimulation]=useState("");
  const [learningSearch,setLearningSearch]=useState(""),[learningCategory,setLearningCategory]=useState("Todas"),[learningStatus,setLearningStatus]=useState("Todas");
  const faqs=profile.learnedFaqs??[];
  const reviewLabel=(row:LearnedFaq)=>!row.enabled?"Pausada":row.reviewRequested?"Revisão ao salvar":faqReviewFresh(row)?"Revisada":"Revisão necessária";
  const normalize=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("pt-BR");
  const visibleFaqs=faqs.filter(row=>(learningCategory==="Todas"||row.topic===learningCategory)&&(learningStatus==="Todas"||reviewLabel(row)===learningStatus)&&(!learningSearch.trim()||normalize(row.question+" "+row.answer).includes(normalize(learningSearch.trim()))));
  const simulated=simulation.trim()?learnedFaqReply(profile.learnedFaqs,simulation,profile.knowledgeGovernance===true):null;
  return <fieldset className={`${styles.replyEditor} ${compact.formCompact}`} aria-label={view==="learning"?"Base de conhecimento":"Perfil de atendimento da empresa"}>
    <legend>{view==="learning"?"Base de conhecimento":"Perfil de atendimento da empresa"}</legend>
    <div hidden={view==="learning"} className={styles.profileWorkSection}>
    <p>Estas informações são utilizadas nas respostas desta empresa. Mantenha os dados do catálogo atualizados, sem cadastrar dados de clientes neste perfil.</p>
    <label><input type="checkbox" checked={profile.welcomeMenu===true} onChange={event=>onChange({...profile,welcomeMenu:event.target.checked})}/> Mostrar menu de boas-vindas no WhatsApp</label>
    <small>Oferece Insumos, Venda, Manutenção, Financeiro e Outros assuntos em novos contatos que começam com uma saudação. Respostas em texto livre continuam funcionando. Requer o assistente geral ativo.</small>
    <details><summary>Leitura de anexos com IA · piloto</summary><label><input type="checkbox" checked={profile.audioTranscriptionEnabled===true} onChange={e=>onChange({...profile,audioTranscriptionEnabled:e.target.checked})}/> Permitir transcrição revisada de áudio</label><label><input type="checkbox" checked={profile.photoLabelEnabled===true} onChange={e=>onChange({...profile,photoLabelEnabled:e.target.checked})}/> Permitir leitura revisada de etiquetas e visores</label><small>Requer liberação do ambiente, chave própria validada e autorização por anexo. A análise não responde, agenda ou grava dados do ERP sozinha.</small></details>
    <label>Tom de voz<select value={profile.tone} onChange={event=>{
      const tone=profileTones.find(item=>item===event.target.value);
      if(tone)onChange({...profile,tone});
    }}>{profileTones.map(tone=><option key={tone} value={tone}>{toneLabels[tone]}</option>)}</select></label>
    <label>Área de atendimento<input value={profile.serviceArea} maxLength={350} placeholder="Ex.: Mirassol, Bálsamo e região" onChange={event=>onChange({...profile,serviceArea:event.target.value})}/></label>
    <label>Serviços autorizados para informar no chat<textarea rows={4} maxLength={1819} value={catalog} placeholder={"Um serviço por linha\nEx.: Higienização de ar-condicionado"} onChange={event=>{
      setCatalog(event.target.value);
      onChange({...profile,catalog:event.target.value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)});
    }}/></label>
    <small>Até 20 serviços. Não inclua preços, garantias ou promessas de prazo nesses nomes.</small>
    <label>Link de avaliação no Google (opcional)<input type="url" inputMode="url" value={profile.googleReviewUrl??""} maxLength={300} placeholder="https://g.page/r/..." onChange={event=>onChange({...profile,googleReviewUrl:event.target.value})}/></label>
    <small>Depois de responder à pesquisa da OS, todo cliente vê um convite opcional para avaliar no Google, qualquer que seja a nota. Copie o link em Perfil da Empresa no Google → Pedir avaliações.</small>
    <details aria-label="Condições comerciais do atendimento">
      <summary>Condições de pagamento por tabela</summary>
      <p>Cadastre somente condições autorizadas. Sem condição ativa, o assistente não oferece parcelamento. O total inclui o acréscimo cadastrado; não registra pagamento.</p>
      {(profile.commercialPaymentPolicies??[]).map((row,index)=>{
        const update=(patch:Partial<CommercialPaymentPolicy>)=>onChange({...profile,commercialPaymentPolicies:(profile.commercialPaymentPolicies??[]).map((item,i)=>i===index?{...item,...patch}:item)});
        return <article key={index} className={styles.routingReview}>
          <label>Tabela<select value={row.table} onChange={e=>update({table:e.target.value as BudgetPriceTable,enabled:false})}>{BUDGET_PRICE_TABLES.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Forma<select value={row.method} onChange={e=>update({method:e.target.value as CommercialPaymentPolicy["method"],installments:1,enabled:false})}>{commercialPaymentMethods.map(m=><option key={m}>{m}</option>)}</select></label>
          <label>Parcelas<input type="number" min={1} max={row.method==="Cartão de crédito"?24:1} value={Number.isFinite(row.installments)?row.installments:""} onChange={e=>update({installments:e.target.valueAsNumber,enabled:false})}/></label>
          <label>Acréscimo sobre a cotação (%)<input type="number" min={0} max={50} step={0.01} value={Number.isFinite(row.adjustmentBps)?row.adjustmentBps/100:""} onChange={e=>update({adjustmentBps:Math.round(e.target.valueAsNumber*100),enabled:false})}/></label>
          <label><input type="checkbox" checked={row.enabled} onChange={e=>update({enabled:e.target.checked})}/> Autorizar esta condição para cotações</label>
          <button type="button" onClick={()=>onChange({...profile,commercialPaymentPolicies:(profile.commercialPaymentPolicies??[]).filter((_,i)=>i!==index)})}>Remover condição</button>
        </article>;
      })}
      <button type="button" disabled={(profile.commercialPaymentPolicies?.length??0)>=30} onClick={()=>onChange({...profile,commercialPaymentPolicies:[...(profile.commercialPaymentPolicies??[]),{table:"Padrão",method:"PIX",installments:1,adjustmentBps:0,enabled:false}]})}>Adicionar condição</button>
      <small>Somente cartão de crédito tem parcelamento neste recurso inicial. Não oferece prazo do boleto ou transferência sem verificação adicional. Salve a configuração para aplicar.</small>
    </details>
    <section aria-label="Encaminhamento técnico por WhatsApp">
      <h3>Responsáveis técnicos</h3><small>Quando a IA encaminhar um caso, os responsáveis poderão receber um aviso com acesso à conversa na Central. As respostas ao cliente continuam no número original.</small>
      {(profile.technicalRecipients??[]).map((row,index)=><article className={styles.routingReview} key={index}>
        <label>Nome<input maxLength={60} value={row.name} onChange={event=>onChange({...profile,technicalRecipients:(profile.technicalRecipients??[]).map((item,i)=>i===index?{...item,name:event.target.value}:item)})}/></label>
        <label>WhatsApp<input type="tel" inputMode="tel" maxLength={25} value={row.phone} placeholder="(17) 99999-0000" onChange={event=>onChange({...profile,technicalRecipients:(profile.technicalRecipients??[]).map((item,i)=>i===index?{...item,phone:event.target.value}:item)})}/></label>
        <button type="button" onClick={()=>{const technicalRecipients=(profile.technicalRecipients??[]).filter((_,i)=>i!==index);onChange({...profile,technicalRecipients,technicalHandoffAlerts:technicalRecipients.length>0&&profile.technicalHandoffAlerts===true});}}>Remover responsável</button>
      </article>)}
      <button type="button" disabled={(profile.technicalRecipients?.length??0)>=8} onClick={()=>onChange({...profile,technicalRecipients:[...(profile.technicalRecipients??[]),{name:"",phone:""}]})}>Adicionar responsável</button>
      <label><input type="checkbox" checked={profile.technicalHandoffAlerts===true} disabled={!profile.technicalRecipients?.length} onChange={event=>onChange({...profile,technicalHandoffAlerts:event.target.checked})}/> Avisar automaticamente todos os responsáveis em um encaminhamento da IA</label>
      <small>Ativação só após salvar a configuração. O aviso não transfere o número do cliente, não confirma envio e não substitui assumir a conversa no ProAR.</small>
    </section>
    </div><section hidden={view==="profile"} className={`${styles.learningReview} ${compact.learningCompact}`} aria-label="Aprendizado revisado" data-compact-learning="">
      <h3>Aprendizado revisado <span className={styles.badge}>{profile.learnedFaqs?.length||0}/50</span></h3>
      <p>Respostas gerais criadas a partir de conversas concluídas e revisadas pela administração. A IA só utiliza uma correspondência exata e não executa operações por estas regras.</p>
      <div className={`${styles.learningSummary} ${compact.inlineStats}`}><span><b>{faqs.length}</b> Cadastradas</span><span><b>{faqs.filter(row=>reviewLabel(row)==="Revisada").length}</b> Revisadas</span><span><b>{faqs.filter(row=>reviewLabel(row)==="Revisão necessária"||reviewLabel(row)==="Revisão ao salvar").length}</b> Para revisão</span><span><b>{faqs.filter(row=>!row.enabled).length}</b> Pausadas</span></div>
      <div className={styles.learningFilters}><label>Buscar resposta<input type="search" aria-label="Buscar resposta" value={learningSearch} onChange={e=>setLearningSearch(e.target.value)} placeholder="Pergunta ou resposta"/></label><label>Categoria<select aria-label="Categoria do aprendizado" value={learningCategory} onChange={e=>setLearningCategory(e.target.value)}>{["Todas",...learningTopics].map(topic=><option key={topic}>{topic}</option>)}</select></label><label>Situação<select aria-label="Situação do aprendizado" value={learningStatus} onChange={e=>setLearningStatus(e.target.value)}>{["Todas","Revisada","Revisão necessária","Revisão ao salvar","Pausada"].map(status=><option key={status}>{status}</option>)}</select></label></div>
      <small role="status">{visibleFaqs.length} de {faqs.length} respostas nesta lista.</small>
      {!faqs.length?<small>Nenhuma resposta revisada. Abra um atendimento concluído, na aba Assistente, e selecione Aprender com esta conversa.</small>:!visibleFaqs.length?<small>Nenhuma resposta corresponde aos filtros.</small>:visibleFaqs.map(row=><article key={row.id} className={`${styles.learningCard} ${compact.learningRow}`} data-learning-state={reviewLabel(row)}>
        <span className={compact.recordAvatar} data-tone={!row.enabled?"warning":reviewLabel(row)==="Revisada"?"success":"purple"} aria-hidden="true"><BookOpenCheck size={17}/></span><div><div className={styles.learningCardStatus}><small>{row.topic}</small><strong>{reviewLabel(row)}</strong></div><strong>{row.question}</strong><p className={compact.previewAnswer}>{row.answer}</p></div>
        <details className={compact.panelDetails}><summary>Revisar resposta</summary>{row.review&&<small>Versão {row.review.version} · {new Date(row.review.reviewedAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})} · {row.review.reviewedBy}</small>}<p>{row.answer}</p><div className={styles.actions}><button type="button" onClick={()=>{if(window.confirm("Conferiu que esta resposta continua correta e sem dados pessoais?"))onChange({...profile,learnedFaqs:profile.learnedFaqs?.map(item=>item.id===row.id?{...item,reviewRequested:true}:item)});}}>Confirmar revisão</button><button type="button" onClick={()=>onChange({...profile,learnedFaqs:profile.learnedFaqs?.map(item=>item.id===row.id?{...item,enabled:!item.enabled}:item)})}>{row.enabled?"Pausar":"Ativar"}</button><button type="button" onClick={()=>onChange({...profile,learnedFaqs:profile.learnedFaqs?.filter(item=>item.id!==row.id)})}>Remover</button></div></details>
      </article>)}
      <label>Simular pergunta da base<input aria-label="Simular pergunta da base" value={simulation} maxLength={140} onChange={e=>setSimulation(e.target.value)} placeholder="Digite uma pergunta geral"/></label>{simulation&&<p role="status">{simulated?"Correspondência exata: "+simulated.reply:"Sem resposta revisada compatível. A IA deve conferir os dados ou encaminhar."}</p>}<small>Simulação local; não altera nem envia mensagens. Revise novamente a cada 90 dias.</small>{!!profile.knowledgeHistory?.length&&<details><summary>Histórico de revisões ({profile.knowledgeHistory.length})</summary>{profile.knowledgeHistory.slice(-10).reverse().map((e,i)=><p key={e.id+":"+e.at+":"+i}>{e.action==="added"?"Adicionada":e.action==="changed"?"Alterada":e.action==="reconfirmed"?"Revalidada":e.action==="paused"?"Pausada":e.action==="enabled"?"Ativada":"Removida"} · v{e.version} · {e.by} · {new Date(e.at).toLocaleString("pt-BR")}</p>)}</details>}
      <small>As mudanças só têm efeito após salvar a configuração.</small>
    </section>
    <div hidden={view==="learning"} role="group" aria-label="Setores para triagem automática">
      <strong>Setores para triagem automática</strong>
      {profileDepartments.map(sector=><label key={sector}><input type="checkbox" checked={profile.departments.includes(sector)} disabled={sector==="Geral"} onChange={event=>onChange({...profile,departments:event.target.checked?[...profile.departments,sector]:profile.departments.filter(item=>item!==sector)})}/>{sector}</label>)}
      <small>Geral recebe os pedidos sem setor ativo. As permissões da equipe não mudam.</small>
    </div>
  </fieldset>;
}
