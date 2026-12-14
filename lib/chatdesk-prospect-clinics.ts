export const clinicSegments = ["Clínicas médicas", "Clínicas odontológicas"] as const;
export type ClinicSegment = (typeof clinicSegments)[number];
export const clinicCampaignCity = "Mirassol - SP";
export const clinicCampaignRadius = 25;
export const clinicCampaignService = "PMOC e manutenção preventiva";
export const clinicCampaignName = (segment: ClinicSegment) => segment + " · Preventiva e PMOC";
export const clinicCampaignDraft = `Olá, tudo bem? 👋

Somos da PolarTech Ar Condicionado, especialistas em soluções de climatização para clínicas médicas, odontológicas e estabelecimentos de saúde.

Sabemos que a qualidade do ar e o conforto dos pacientes são fundamentais para o funcionamento da sua clínica.

Conheça nossos serviços:

✅ Manutenção preventiva e corretiva;
✅ Higienização profissional;
✅ Elaboração e execução de PMOC;
✅ Contratos de manutenção periódica;
✅ Instalação de ar-condicionado;
✅ Relatórios técnicos dos serviços realizados.

Benefícios para sua clínica:

🔹 Melhoria da qualidade do ar;
🔹 Redução de falhas nos equipamentos;
🔹 Maior eficiência energética;
🔹 Aumento da vida útil dos equipamentos;
🔹 Mais conforto para pacientes e profissionais;
🔹 Auxílio no atendimento às exigências sanitárias aplicáveis.

Podemos elaborar uma proposta personalizada para sua clínica?

📲 WhatsApp: (17) 2122-2806
🌐 polartechsolucoes.com.br
📍 Mirassol, São José do Rio Preto e região.

PolarTech — Soluções em Climatização`;

export function clinicCampaignEnabled(companyId: string) {
  return companyId === "polartech-principal";
}
