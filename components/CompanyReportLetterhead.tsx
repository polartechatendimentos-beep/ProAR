"use client";

import { reportCompanyProfile, type ReportCompanyProfile } from "@/lib/report-company-profile";

export function CompanyReportLetterhead({ company }: { company: ReportCompanyProfile }) {
  const { name: companyName, logo, initials, address, registrations, contacts } = reportCompanyProfile(company);
  return <>
    <style jsx global>{`
      .proar-company-letterhead { display: none; }
      @page { size: A4; margin: 14mm 13mm 14mm; }
      @media print {
        html, body { background: #fff !important; color: #17365a !important; }
        body { margin: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .app-shell { display: block !important; min-height: 0 !important; height: auto !important; background: #fff !important; }
        .proar-company-letterhead {
          display: flex !important; align-items: center; justify-content: flex-start; gap: 4mm;
          width: 100%; min-height: 25mm; box-sizing: border-box; padding: 0 0 5mm; margin: 0 0 7mm;
          border-bottom: 0.7pt solid #d9e2ee; color: #17365a !important; background: #fff !important;
          page-break-inside: avoid; break-inside: avoid;
        }
        .proar-company-letterhead-logo { display: flex; align-items: center; justify-content: flex-start; flex: 0 0 32mm; width: 32mm; padding-right: 4mm; border-right: 0.7pt solid #d9e2ee; min-width: 0; }
        .proar-company-letterhead-logo img { display: block; max-width: 28mm; max-height: 23mm; object-fit: contain; object-position: left center; }
        .proar-company-letterhead-fallback { color: #17365a !important; font-size: 15pt; font-weight: 800; line-height: 1.1; }
        .proar-company-letterhead-data { display: grid; flex: 1; justify-items: start; gap: 1.2mm; min-width: 0; text-align: left; color: #17365a !important; font-family: Arial, sans-serif; }
        .proar-company-letterhead-data strong { color: #17365a !important; font-size: 9.5pt; font-weight: 800; line-height: 1.2; }
        .proar-company-letterhead-data small { color: #36516e !important; font-size: 7.2pt; line-height: 1.25; overflow-wrap: anywhere; }
        .proar-company-letterhead-badge { border-radius: 2mm; padding: 4mm; background: #112846 !important; color: #fff !important; border-bottom: 1.3pt solid #26b0da; font: 700 9pt Arial, sans-serif; }
        .app-shell:has(.proar-company-letterhead):not(:has([role="dialog"])):not(:has(.print-service-order)) > .main .page-content :is(.reports-page,.financial-module,.management-module,.os-list-panel),
        .app-shell:has(.proar-company-letterhead):not(:has([role="dialog"])):not(:has(.print-service-order)) > .main .page-content :is(.reports-page,.financial-module,.management-module,.os-list-panel) *,
        .app-shell .proar-company-letterhead, .app-shell .proar-company-letterhead * { visibility: visible !important; }
        .proar-skip-link, [data-testid="proar-sidebar"], .topbar, .connectivity-banner,
        .app-shell > .main > footer, .app-shell > .main > .sync-progress,
        .app-shell > .main > .database-contingency, .appearance-control, .appearance-launcher,
        .toast-container, [role="status"].sync-progress { display: none !important; }
        .print-order-header { display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 8mm !important; padding: 0 0 5mm !important; margin: 0 0 7mm !important; border-bottom: 1.2pt solid #35bce7 !important; background: #fff !important; color: #17365a !important; }
        .print-order-header img { display: block !important; max-width: 48mm !important; max-height: 23mm !important; object-fit: contain !important; object-position: left center !important; }
        .print-order-header > div { flex: 1 !important; text-align: right !important; color: #17365a !important; }
        .print-order-header > div span, .print-order-header > div h1, .print-order-header > div p { color: #17365a !important; }
        .app-shell > .main { display: block !important; width: 100% !important; min-width: 0 !important; max-width: none !important; margin: 0 !important; padding: 0 !important; background: #fff !important; color: #17365a !important; box-shadow: none !important; }
        .app-shell > .main > header { display: none !important; }
        .app-shell > .main > footer { display: none !important; }
        .app-shell:has([role="dialog"]) > .main { display: none !important; }
        .app-shell * { box-shadow: none !important; text-shadow: none !important; }
        .app-shell button, .app-shell .no-print, .app-shell [data-print-hidden="true"] { display: none !important; }
        .app-shell table { width: 100% !important; border-collapse: collapse !important; }
        .app-shell tr, .app-shell article, .app-shell figure { break-inside: avoid; page-break-inside: avoid; }
        .app-shell input, .app-shell select, .app-shell textarea { border-color: #a8bbcd !important; color: #17365a !important; background: #fff !important; }
      }
    `}</style>
    <header className="proar-company-letterhead" aria-label={`Papel timbrado de ${companyName}`}>
      <div className="proar-company-letterhead-logo">
        {logo ? <img src={logo} alt={company.tradeName?.trim() || companyName} /> : <span className="proar-company-letterhead-fallback">{initials}</span>}
      </div>
      <div className="proar-company-letterhead-data">
        <strong>{companyName}</strong>
        {registrations && <small>{registrations}</small>}
        {address && <small>Endereço: {address}</small>}
        {contacts && <small>Contato: {contacts}</small>}
      </div>
      <span className="proar-company-letterhead-badge">RELATÓRIO</span>
    </header>
  </>;
}
