import {
  ArrowRight, BarChart3, BriefcaseBusiness, CalendarDays,
  CheckCircle2, ClipboardCheck, Database, FileText, HardHat,
  Headphones, LayoutDashboard, LockKeyhole, MessageCircle, PackageSearch,
  ReceiptText, ShieldCheck, Smartphone, Users, WalletCards, Workflow,
  Zap, ChevronDown, MapPin, TrendingUp, Check,
} from "lucide-react";
import "./site.css";

const trialUrl = "https://teste.proar.online";

const modules = [
  { icon: MessageCircle, title: "Atendimento e CRM", text: "WhatsApp, funil comercial, histórico e acompanhamento de oportunidades em uma central.", tone: "blue" },
  { icon: Users, title: "Clientes e equipamentos", text: "Cadastros, unidades, setores, responsáveis, equipamentos e histórico do cliente.", tone: "cyan" },
  { icon: BriefcaseBusiness, title: "Orçamentos e vendas", text: "Propostas, aprovações, pedidos, conversão em OS e acompanhamento comercial.", tone: "violet" },
  { icon: ClipboardCheck, title: "Ordens de serviço e agenda", text: "Agenda, técnicos, checklist, fotos, assinatura, produtos e serviços executados.", tone: "green" },
  { icon: HardHat, title: "Gestão de obras", text: "Etapas, equipes, medições, evidências, pendências e acompanhamento da execução.", tone: "amber" },
  { icon: PackageSearch, title: "Compras e estoque", text: "Solicitações, compras, reservas, inventário, custos e rastreabilidade de materiais.", tone: "cyan" },
  { icon: WalletCards, title: "Financeiro", text: "Contas a pagar e receber, caixa, vencimentos, conciliação e centros de custo.", tone: "green" },
  { icon: ReceiptText, title: "Fiscal", text: "Central fiscal preparada para NFS-e, NF-e e NFC-e, documentos e validações.", tone: "violet" },
  { icon: BarChart3, title: "Indicadores e auditoria", text: "Painéis de gestão, central de pendências, histórico de alterações e integridade.", tone: "blue" },
  { icon: FileText, title: "Relatórios e PMOC", text: "Laudos, relatórios, planos de manutenção, fotos e documentos com sua identidade.", tone: "amber" },
];

const steps = [
  ["01", "Cadastre sua empresa", "Informe os dados básicos e do responsável pelo ambiente."],
  ["02", "Receba seu ambiente", "O ProAR prepara um endereço exclusivo para a sua empresa."],
  ["03", "Explore por 30 dias", "Conheça os módulos no computador ou celular, com dados de demonstração opcionais."],
  ["04", "Escolha seu plano", "Continue com seu cadastro quando contratar o plano adequado."],
];

const plans = [
  { name: "Essencial", label: "Organize a operação", text: "Atendimento, clientes, OS, produtos e estoque.", features: ["Atendimento e clientes", "Ordens de serviço", "Produtos e estoque"], featured: false },
  { name: "Profissional", label: "Integre toda a empresa", text: "Para quem também precisa de financeiro, fiscal, obras e aprovações.", features: ["Operação e comercial", "Financeiro e fiscal", "Obras e aprovações"], featured: true },
  { name: "Enterprise", label: "Escale sua gestão", text: "Módulos avançados, licitações e configuração comercial personalizada.", features: ["Módulos avançados", "Licitações", "Configuração personalizada"], featured: false },
];

const segments = ["Climatização e HVAC", "Manutenção técnica", "Construção e obras", "Prestadores de serviços", "Comércio e assistência técnica", "Equipes externas"];

const navLinks = [
  ["#funcionalidades", "Funcionalidades"], ["#como-funciona", "Como funciona"],
  ["#planos", "Planos"], ["#seguranca", "Segurança"],
];

function Brand() {
  return <a className="pp-brand" href="#inicio" aria-label="ProAR — início"><span className="pp-brand-mark">P</span><span><strong>ProAR</strong><small>Gestão de Serviços · BY TAV&apos;s</small></span></a>;
}

function DashboardDemo() {
  return (
    <figure className="pp-demo" aria-label="Exemplo ilustrativo de painel gerencial do ProAR">
      <div className="pp-demo-top"><span><i/><i/><i/></span><b>proar.online</b><span className="pp-demo-tag">Demonstração</span></div>
      <div className="pp-demo-app">
        <div className="pp-demo-rail" aria-hidden="true">
          <span className="pp-demo-logo">P</span>
          {[LayoutDashboard, MessageCircle, CalendarDays, ClipboardCheck, WalletCards, PackageSearch].map((Icon, i)=><span key={i} className={i===0?"pp-rail-active":""}><Icon size={17}/></span>)}
        </div>
        <div className="pp-demo-content">
          <div className="pp-demo-heading"><div><small>VISÃO DA OPERAÇÃO</small><h2>Painel gerencial</h2></div><span><i/> Hoje</span></div>
          <div className="pp-metrics">
            {[
              {title:"OS abertas", value:"38", extra:"8 para hoje", Icon:ClipboardCheck, tone:"blue"},
              {title:"Orçamentos", value:"24", extra:"Em negociação", Icon:BriefcaseBusiness, tone:"violet"},
              {title:"A receber", value:"R$ 42,8 mil", extra:"6 vencimentos", Icon:WalletCards, tone:"green"},
              {title:"Obras", value:"12", extra:"74% de execução", Icon:HardHat, tone:"amber"},
            ].map(({title,value,extra,Icon,tone})=><div className="pp-metric" key={title}><span className={`pp-metric-icon pp-tone-${tone}`}><Icon size={14}/></span><small>{title}</small><strong>{value}</strong><span>{extra}</span></div>)}
          </div>
          <div className="pp-demo-lower">
            <div className="pp-chart">
              <div><b>Serviços da semana</b><TrendingUp size={15}/></div>
              <div className="pp-chart-bars" aria-hidden="true">{[42,65,50,82,72,93,58].map((h,i)=><span key={i}><i style={{height:`${h}%`}}/><small>{["S","T","Q","Q","S","S","D"][i]}</small></span>)}</div>
            </div>
            <div className="pp-demo-agenda">
              <b>Próximos serviços</b>
              {[["09:00","Manutenção preventiva"],["10:30","Instalação"],["13:00","Higienização"]].map(([time,title])=><div key={time}><span>{time}</span><strong>{title}</strong></div>)}
            </div>
          </div>
        </div>
      </div>
      <figcaption>Interface ilustrativa · indicadores fictícios</figcaption>
    </figure>
  );
}

export default function ProARInstitutionalSite() {
  return (
    <main className="proar-public">
      <header className="pp-header"><div className="pp-container pp-nav">
        <Brand/>
        <nav className="pp-desktop-nav" aria-label="Navegação principal">{navLinks.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav>
        <a className="pp-btn pp-nav-cta" href={trialUrl}>Teste grátis <ArrowRight size={17}/></a>
        <details className="pp-mobile-nav"><summary aria-label="Abrir menu">Menu <ChevronDown size={16}/></summary><nav aria-label="Navegação móvel">{navLinks.map(([href,label])=><a key={href} href={href}>{label}</a>)}</nav></details>
      </div></header>

      <section id="inicio" className="pp-hero">
        <div className="pp-container pp-hero-grid">
          <div className="pp-hero-copy">
            <div className="pp-kicker"><Zap size={15}/> Gestão inteligente para empresas de serviços</div>
            <h1>Da primeira oportunidade ao <em>resultado.</em></h1>
            <p>Atendimento, orçamentos, ordens de serviço, equipes, estoque e financeiro conectados em uma única plataforma.</p>
            <div className="pp-actions">
              <a className="pp-btn" href={trialUrl}>Criar teste grátis por 30 dias <ArrowRight size={19}/></a>
              <a className="pp-btn pp-btn-outline" href="#funcionalidades">Explorar o sistema</a>
            </div>
            <div className="pp-trust"><span><CheckCircle2 size={16}/> Ambiente exclusivo</span><span><CheckCircle2 size={16}/> Web e celular</span><span><CheckCircle2 size={16}/> Instalação como aplicativo</span></div>
          </div>
          <DashboardDemo/>
        </div>
      </section>

      <section className="pp-band" aria-label="Diferenciais do sistema"><div className="pp-container pp-band-grid">
        <div><CalendarDays/><span><strong>30 dias</strong><small>Teste gratuito</small></span></div>
        <div><Workflow/><span><strong>360°</strong><small>Visão integrada</small></span></div>
        <div><ShieldCheck/><span><strong>Multiempresa</strong><small>Ambientes isolados</small></span></div>
        <div><Smartphone/><span><strong>Multidispositivo</strong><small>Escritório e campo</small></span></div>
      </div></section>

      <section id="funcionalidades" className="pp-section pp-container">
        <div className="pp-section-head"><span className="pp-label">Portfólio ProAR</span><h2>Uma plataforma. <em>Toda a sua operação.</em></h2><p>Do primeiro atendimento ao resultado financeiro, acompanhe os processos da sua empresa sem espalhar informações entre ferramentas.</p></div>
        <div className="pp-module-grid">{modules.map(({icon:Icon,title,text,tone})=><article className="pp-module" key={title}><span className={`pp-icon pp-tone-${tone}`}><Icon size={23}/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
        <div className="pp-flow"><div><span className="pp-label">Fluxo integrado</span><h3>Da venda à execução.</h3></div><ol>{["Atendimento","Orçamento","OS e agenda","Execução","Financeiro"].map((s,i)=><li key={s}><span>{i+1}</span>{s}</li>)}</ol></div>
      </section>

      <section id="beneficios" className="pp-field">
        <div className="pp-container pp-field-grid">
          <div>
            <div className="pp-kicker"><Smartphone size={15}/> Gestão em movimento</div>
            <h2>O escritório e a equipe de campo no <em>mesmo sistema.</em></h2>
            <p>Acompanhe a rotina, organize a agenda, registre evidências e mantenha a gestão próxima da operação.</p>
            <ul className="pp-checks">{["Acesso no computador, tablet e celular","Instalação como aplicativo quando suportada","Ordens, fotos e assinaturas","Central de pendências e automações","Permissões por perfil e histórico das alterações"].map(item=><li key={item}><CheckCircle2 size={19}/>{item}</li>)}</ul>
          </div>
          <figure className="pp-phone-demo" aria-label="Exemplo ilustrativo de aplicativo móvel">
            <div className="pp-phone"><div className="pp-phone-top"><span>09:41</span><span>ProAR</span><span>●</span></div><div className="pp-phone-head"><small>Boa tarde, equipe</small><h3>Agenda de hoje</h3><span><MapPin size={13}/> Equipe técnica</span></div><div className="pp-phone-summary"><strong>3</strong><div><b>Serviços agendados</b><small>Exemplo de agenda</small></div><CalendarDays size={22}/></div>
              {[["09:00","Manutenção preventiva","Agendada"],["10:30","Instalação","Em andamento"],["13:00","Higienização","Agendada"]].map(([time,title,status],i)=><div key={time} className="pp-phone-item"><small>{time}</small><strong>{title}</strong><span className={i===1?"pp-phone-active":""}>{status}</span></div>)}
              <div className="pp-phone-nav" aria-hidden="true"><LayoutDashboard/><CalendarDays/><ClipboardCheck/><Users/></div>
            </div><figcaption>Visual ilustrativo do ProAR Mobile</figcaption>
          </figure>
        </div>
      </section>

      <section className="pp-section pp-container">
        <div className="pp-section-head"><span className="pp-label">Para quem é o ProAR</span><h2>Feito para empresas que vivem de serviços.</h2></div>
        <div className="pp-segments">{segments.map(s=><span key={s}><CheckCircle2 size={18}/>{s}</span>)}</div>
      </section>

      <section id="como-funciona" className="pp-light-section">
        <div className="pp-section pp-container">
          <div className="pp-section-head"><span className="pp-label">Teste sem complicação</span><h2>Comece em quatro etapas.</h2><p>Experimente por 30 dias antes de definir o plano ideal para seu negócio.</p></div>
          <div className="pp-steps">{steps.map(([n,title,text])=><article key={n}><span>{n}</span><h3>{title}</h3><p>{text}</p></article>)}</div>
          <div className="pp-centered"><a className="pp-btn" href={trialUrl}>Cadastrar minha empresa <ArrowRight size={18}/></a><small>O período de teste é controlado pelo servidor e vinculado à empresa.</small></div>
        </div>
      </section>

      <section id="seguranca" className="pp-section pp-container pp-security">
        <div><span className="pp-label">Arquitetura multiempresa</span><h2>Seu ProAR. <em>Seu ambiente.</em></h2><p>Identidade, endereço e configurações próprias, com resolução de banco separada por empresa e controle de acesso por perfil.</p><div className="pp-domain"><LockKeyhole size={19}/><span>suaempresa.proar.online</span></div></div>
        <div className="pp-security-list">
          {[[Database,"Dados isolados","Estrutura preparada para separar os dados de cada empresa."],[LockKeyhole,"Perfis e permissões","Acesso de acordo com a função do usuário."],[Workflow,"Auditoria e integridade","Histórico de alterações e verificações do sistema."]].map(([Icon,title,description])=>{const SecurityIcon=Icon as typeof Database;return <div key={String(title)}><span><SecurityIcon size={23}/></span><div><h3>{String(title)}</h3><p>{String(description)}</p></div></div>})}
        </div>
      </section>

      <section id="planos" className="pp-light-section">
        <div className="pp-section pp-container"><div className="pp-section-head"><span className="pp-label">Planos ProAR</span><h2>O plano certo para cada fase.</h2><p>Conheça a plataforma no teste gratuito e defina as condições comerciais com a equipe.</p></div>
        <div className="pp-plans">{plans.map(plan=><article key={plan.name} className={plan.featured?"pp-plan pp-plan-featured":"pp-plan"}>{plan.featured&&<span className="pp-recommend">Mais completo para operação</span>}<span className="pp-plan-label">{plan.label}</span><h3>{plan.name}</h3><p>{plan.text}</p><ul>{plan.features.map(f=><li key={f}><Check size={17}/>{f}</li>)}</ul><a className={`pp-btn ${plan.featured?"":"pp-btn-plan"}`} href={trialUrl}>Testar por 30 dias <ArrowRight size={17}/></a></article>)}</div>
        <div className="pp-support"><Headphones size={25}/><div><strong>Implantação e suporte ProAR</strong><p>A equipe orienta a ativação, configuração do ambiente e continuidade após o período de teste.</p></div></div></div>
      </section>

      <section className="pp-final"><div className="pp-container"><span className="pp-kicker"><Zap size={16}/> Comece agora</span><h2>Sua gestão merece estar <em>conectada.</em></h2><p>Cadastre sua empresa e descubra o ProAR na prática por 30 dias.</p><a className="pp-btn" href={trialUrl}>Criar meu teste gratuito de 30 dias <ArrowRight size={19}/></a></div></section>

      <footer className="pp-footer"><div className="pp-container"><div className="pp-footer-row"><Brand/><nav aria-label="Links legais"><a href="/termos">Termos de Uso</a><a href="/privacidade">Privacidade</a><a href={trialUrl}>Teste de 30 dias</a></nav></div><p>© 2027 TAV&apos;s · ProAR Gestão de Serviços. Todos os direitos reservados.</p></div></footer>
    </main>
  );
}
