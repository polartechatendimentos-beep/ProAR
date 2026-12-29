"use client";

import { useState } from "react";
import {createPortal} from "react-dom";
import {useHeaderToolDock} from "./useHeaderToolDock";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowRight, CircleHelp, X } from "lucide-react";

type Guide = { title: string; intro: string; steps: string[] };

const guides: Record<string, Guide> = {
  dashboard: {
    title: "Por onde começar",
    intro: "Use o painel para escolher a próxima tarefa da operação.",
    steps: ["Confira as pendências prioritárias.", "Abra a OS, atendimento ou agenda indicado.", "Ao terminar, atualize a situação para manter a equipe alinhada."],
  },
  os: {
    title: "Abrir uma ordem de serviço",
    intro: "Registre o pedido do cliente com as informações essenciais.",
    steps: ["Selecione o cliente e o local do atendimento.", "Descreva o relato do cliente com as palavras dele — por exemplo: “o ar-condicionado não está gelando”.", "Informe o equipamento; depois inclua todos os serviços e produtos necessários.", "Defina técnico e horário, confira o resumo e salve a OS."],
  },
  clientes: {
    title: "Cadastrar um cliente",
    intro: "Comece pelos dados que ajudam a identificar e contatar o cliente.",
    steps: ["Informe CPF/CNPJ e nome ou razão social.", "Adicione telefone ou WhatsApp para facilitar o retorno.", "Preencha o CEP para localizar o endereço; confira número e complemento.", "Dados financeiros e observações podem ser completados depois, quando necessários."],
  },
  pdv: {
    title: "Registrar uma venda",
    intro: "O PDV organiza a venda em etapas para você conferir antes de finalizar.",
    steps: ["Busque pelo nome ou código e adicione produtos e serviços ao carrinho.", "Selecione o cliente e confira quantidades e preços.", "Escolha a forma de pagamento e confira o total e o troco.", "Finalize somente depois de revisar os itens."],
  },
  atendimento: {
    title: "Atender uma conversa",
    intro: "Uma fila organizada ajuda o cliente a receber retorno sem perder o histórico.",
    steps: ["Comece pelas conversas prioritárias ou fora do prazo.", "Confira o histórico e identifique quem está responsável.", "Responda pelo canal da conversa e registre a próxima ação.", "Se a conversa exigir acompanhamento, atribua um responsável e um prazo."],
  },
  agenda: {
    title: "Organizar a agenda",
    intro: "Use o período e o técnico para localizar rapidamente os atendimentos.",
    steps: ["Escolha Hoje, Semana ou o período desejado.", "Filtre por técnico ou situação quando a lista estiver extensa.", "Abra o atendimento para conferir cliente, serviço e endereço.", "Atualize o horário, responsável ou situação conforme a programação."],
  },
  orcamento: {
    title: "Montar um orçamento",
    intro: "Monte os itens primeiro e confira as condições antes de enviar.",
    steps: ["Selecione o cliente.", "Adicione os serviços e produtos, com quantidades e valores.", "Revise desconto, validade e condição de pagamento.", "Confira o total e salve ou finalize o orçamento."],
  },
  financeiro: {
    title: "Lançar uma movimentação",
    intro: "Identifique primeiro se o valor será recebido ou pago.",
    steps: ["Escolha Recebimento ou Pagamento.", "Informe valor, vencimento e conta.", "Vincule ao cliente, fornecedor ou documento, se aplicável.", "Revise o lançamento antes de salvar."],
  },
  obras: {
    title: "Acompanhar uma obra",
    intro: "Consulte o resumo da obra antes de abrir os detalhes de cada unidade.",
    steps: ["Escolha a obra e a quadra.", "Confira o status das unidades e localize as pendências.", "Abra a unidade para registrar serviço, material ou atualização.", "Atualize o status após a execução para refletir o avanço da equipe."],
  },
  estoque: {
    title: "Movimentar o estoque",
    intro: "Registre cada entrada ou saída para manter os saldos confiáveis.",
    steps: ["Selecione o produto ou material.", "Escolha Entrada ou Saída e informe a quantidade.", "Indique destino ou origem e descreva o motivo.", "Confira unidade e saldo antes de confirmar."],
  },
  licitacoes: {
    title: "Buscar uma licitação",
    intro: "Defina o recorte da busca e depois refine os resultados.",
    steps: ["Informe região ou raio e período de interesse.", "Escolha fontes e tipos de contratação relevantes.", "Ordene os resultados pelo prazo de encerramento.", "Abra o edital e confira habilitação, documentos e requisitos antes de decidir."],
  },
  pmoc: {
    title: "Organizar um plano PMOC",
    intro: "Um plano completo deixa claro o cliente, os equipamentos e as próximas visitas.",
    steps: ["Selecione o cliente e os equipamentos atendidos.", "Defina periodicidade e próxima visita.", "Informe o responsável técnico e os documentos necessários.", "Confira o calendário e salve o plano."],
  },
};

function getGuide(pathname: string, tab: string): Guide | null {
  if (pathname.startsWith("/atendimento")) return guides.atendimento;
  if (pathname !== "/") return null;
  return guides[tab] ?? guides.dashboard;
}

export function ProarQuickGuide() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const headerDock=useHeaderToolDock("proar-header-guide-dock");
  const guide = getGuide(pathname, searchParams.get("tab") ?? "dashboard");

  if (!guide) return null;

  const trigger=<button type="button" className={headerDock?"header-tool-button proar-context-tool":"proar-quick-guide__trigger"} onClick={()=>setOpen(value=>!value)} aria-label={open?"Fechar guia":"Como fazer?"} title={open?"Fechar guia":"Como fazer?"} aria-expanded={open} aria-controls="proar-quick-guide-panel">{open?<X size={18}/>:<CircleHelp size={19}/>} {!headerDock&&<><span>{open?"Fechar guia":"Como fazer?"}</span>{!open&&<ArrowRight size={15} aria-hidden="true"/>}</>}</button>;
  return (
    <>{headerDock?createPortal(trigger,headerDock):null}<aside className={`proar-quick-guide${headerDock?" proar-quick-guide--docked":""}`} aria-label="Ajuda rápida desta tela">
      {open && (
        <section id="proar-quick-guide-panel" className="proar-quick-guide__panel" aria-labelledby="proar-quick-guide-title">
          <header className="proar-quick-guide__header">
            <div className="proar-quick-guide__heading">
              <span className="proar-quick-guide__icon" aria-hidden="true"><CircleHelp size={19} /></span>
              <div>
                <p>GUIA RÁPIDO</p>
                <h2 id="proar-quick-guide-title">{guide.title}</h2>
              </div>
            </div>
            <button type="button" className="proar-quick-guide__close" onClick={() => setOpen(false)} aria-label="Fechar guia">
              <X size={18} />
            </button>
          </header>
          <p className="proar-quick-guide__intro">{guide.intro}</p>
          <ol>
            {guide.steps.map((step, index) => (
              <li key={step}>
                <span aria-hidden="true">{index + 1}</span>
                <p>{step}</p>
              </li>
            ))}
          </ol>
          <footer>Você pode fechar este guia a qualquer momento.</footer>
        </section>
      )}
      {!headerDock&&trigger}
    </aside></>
  );
}
