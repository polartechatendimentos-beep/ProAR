"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { compareProposalSources, disputeDestination, extractSubmissionCheck, proposalTimeLabel, radarDeadlineKey, type SubmissionSource } from "@/lib/tender-submission-check";
import { safeTenderOrigin, tenderPncpLink, type TenderIdentity } from "@/lib/tender-links";
import styles from "./TenderSubmissionCheck.module.css";

type Tender = TenderIdentity & { dataEncerramentoProposta?: string; sourcePortal?: string };
type Kind = SubmissionSource["kind"];
const captions = { edital: "Edital", retificacao: "Retificação" } as const;

export function TenderSubmissionCheck({ tender }: { tender: Tender }) {
  const [files, setFiles] = useState<Partial<Record<Kind, File>>>({});
  const [results, setResults] = useState<Partial<Record<Kind, SubmissionSource>>>({});
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const pncp = tenderPncpLink(tender);
  const origin = safeTenderOrigin(tender.linkSistemaOrigem);
  const portal = disputeDestination(origin);
  const date = radarDeadlineKey(tender.dataEncerramentoProposta);
  // A selected but unread/failed PDF must never yield a "sem divergência" result.
  const unread = (Object.keys(files) as Kind[]).some(kind => !results[kind]);
  const sources = [results.edital, results.retificacao].filter((item): item is SubmissionSource => !!item);
  const review = compareProposalSources(date, portal?.platform || "", sources);
  const match = review.status === "coincidente" && !unread;

  async function read(kind: Kind) {
    const file = files[kind];
    if (!file || progress) return;
    setError("");
    setResults(previous => ({ ...previous, [kind]: undefined }));
    if (!file.name.toLowerCase().endsWith(".pdf") || file.size > 8 * 1024 * 1024 || !file.size) {
      setError(`${captions[kind]}: selecione um PDF de até 8 MB.`);
      return;
    }
    setProgress(`Preparando leitura do ${captions[kind].toLowerCase()}…`);
    let reader: ReturnType<typeof import("@/lib/browser-document-reader").createDocumentReader> | undefined;
    try {
      const { createDocumentReader } = await import("@/lib/browser-document-reader");
      reader = createDocumentReader();
      const { text, extraction } = await reader.read(new File([file], file.name, { type: "application/pdf" }), setProgress);
      if (extraction.source === "unreadable") throw new Error("PDF ilegível");
      const result = { kind, filename: file.name, partial: extraction.partial, facts: extractSubmissionCheck(text) };
      setResults(previous => ({ ...previous, [kind]: result }));
    } catch {
      setError(`${captions[kind]}: não consegui ler este PDF. Consulte o documento original.`);
    } finally {
      try { await reader?.dispose(); } catch { /* A leitura já terminou. */ }
      setProgress("");
    }
  }

  return <section className={styles.panel} aria-label="Checagem antes da proposta">
    <p>Compare o encerramento das propostas. O horário da sessão pode ser diferente. Use somente PDFs oficiais deste processo. A leitura é local.</p>
    <div className={styles.grid}>
      <div><h4>Radar{tender.sourcePortal ? ` · ${tender.sourcePortal}` : ""}</h4>
        <p>{date ? proposalTimeLabel(date) : "Prazo de envio não informado"}{date && /(?:Z|[+-]\d{2}:\d{2})$/i.test(tender.dataEncerramentoProposta || "") ? " (Brasília)" : ""}</p>
        {portal && <p>Plataforma associada: {portal.platform}</p>}
        {origin && <p><a href={origin} target="_blank" rel="noopener noreferrer">Consultar portal de origem</a></p>}
        {pncp && <p><a href={pncp} target="_blank" rel="noopener noreferrer">Consultar edital e anexos no PNCP</a></p>}
      </div>
      {(["edital", "retificacao"] as const).map(kind => {
        const source = results[kind];
        return <div key={kind}>
          <h4>{captions[kind]}{kind === "retificacao" ? " (se houver)" : ""}</h4>
          <div className={styles.actions}>
            <input aria-label={kind === "edital" ? "PDF do edital" : "PDF da retificação"} type="file" accept=".pdf,application/pdf" disabled={!!progress} onChange={event => {
              const file = event.target.files?.[0];
              setFiles(previous => ({ ...previous, [kind]: file }));
              setResults(previous => ({ ...previous, [kind]: undefined }));
              setError("");
            }}/>
            <button type="button" className="outline-btn" disabled={!files[kind] || !!progress} onClick={() => void read(kind)}>Ler {captions[kind].toLowerCase()}</button>
          </div>
          {source && <><p className={styles.file}><b>{source.filename}</b>{source.partial ? " · leitura parcial" : ""}</p>
            {source.facts.deadlines.length ? <ul>{source.facts.deadlines.map((f, i) => <li key={i}>p. {f.page}: <b>{proposalTimeLabel(f.value)}</b>{source.facts.brasilia ? " (Brasília)" : " (fuso não identificado)"}<q>{f.excerpt}</q></li>)}</ul> : <p>Nenhum prazo de envio localizado.</p>}
            {source.facts.platforms.map(f => <p key={f.value}>p. {f.page}: {f.value}<q>{f.excerpt}</q></p>)}
            {!!source.facts.requirements.length && <details><summary>Pontos de habilitação encontrados</summary><ul>{source.facts.requirements.map(f => <li key={f.key}>{f.label} (p. {f.page})<q>{f.excerpt}</q></li>)}</ul></details>}
          </>}
        </div>;
      })}
    </div>
    {progress && <p role="status">{progress}</p>}
    {error && <p role="alert">{error}</p>}
    {review.status === "divergente" ? <p className={styles.warning} role="status"><AlertTriangle size={16} aria-hidden="true"/> Divergência {review.deadline && review.platform ? "de prazo e plataforma" : review.deadline ? "de prazo" : "de plataforma"}. Não trate nenhuma data como confirmada. Abra o processo na origem e confira a versão vigente antes de enviar.</p> :
      <p role="status">{match ? "As datas localizadas coincidem. Confira no portal se há novas retificações." : "Prazo pendente de conferência na origem."}</p>}
    <p className={styles.footer}>A checagem não altera o Radar nem envia propostas. Os resultados ficam nesta tela durante a consulta.</p>
  </section>;
}
