"use client";
import { refrigerantUsage, requestHeatmap, reworkReport } from "@/lib/service-quality";

type R = Record<string, unknown>;
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function ServiceQualityPanel({ orders, today }: { orders: R[]; today: string }) {
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - 180 * 86_400_000).toISOString().slice(0, 10);
  const rework = reworkReport(orders, since);
  const gas = refrigerantUsage(orders, since);
  const heat = requestHeatmap(orders, since);
  const totalDone = rework.byTech.reduce((s, r) => s + r.done, 0), totalRework = rework.cases.length;
  return <details className="service-quality">
    <summary><b>Qualidade e uso (últimos 6 meses)</b> <small>{totalDone ? `Retrabalho ${Math.round(totalRework / totalDone * 100)}% (${totalRework} de ${totalDone})` : "Sem OS concluídas"}</small></summary>
    <div className="service-quality-grid">
      <section><h4>Retrabalho por técnico</h4><p className="hint">OS concluída que teve retorno, garantia ou corretiva do mesmo cliente em até 30 dias.</p>{rework.byTech.length ? <table><thead><tr><th>TÉCNICO</th><th>CONCLUÍDAS</th><th>RETRABALHO</th></tr></thead><tbody>{rework.byTech.slice(0, 10).map(row => <tr key={row.name}><td>{row.name}</td><td>{row.done}</td><td>{row.rework} ({row.rate}%)</td></tr>)}</tbody></table> : <p>Sem dados.</p>}</section>
      <section><h4>Retrabalho por tipo de serviço</h4>{rework.byType.length ? <table><thead><tr><th>TIPO</th><th>CONCLUÍDAS</th><th>RETRABALHO</th></tr></thead><tbody>{rework.byType.slice(0, 10).map(row => <tr key={row.name}><td>{row.name}</td><td>{row.done}</td><td>{row.rework} ({row.rate}%)</td></tr>)}</tbody></table> : <p>Sem dados.</p>}{rework.cases.length > 0 && <small>Casos: {rework.cases.slice(0, 8).map(c => `${c.orderId} → ${c.followUpId} (${c.days} d)`).join(" • ")}</small>}</section>
      <section><h4>Gás refrigerante usado</h4>{gas.length ? <ul>{gas.map(row => <li key={row.month}><b>{row.month.split("-").reverse().join("/")}</b> {row.items.map(item => `${item.gas}: ${item.quantity.toLocaleString("pt-BR")}`).join(" • ")}</li>)}</ul> : <p>Nenhum gás lançado nos materiais das OS concluídas.</p>}<p className="hint">Soma a quantidade lançada nos materiais da OS (na unidade do cadastro).</p></section>
      <section><h4>Quando os chamados chegam</h4>{heat.total ? <table className="heatmap"><thead><tr><th></th>{heat.bands.map(b => <th key={b}>{b}</th>)}</tr></thead><tbody>{heat.grid.map((row, d) => <tr key={d}><th>{WEEKDAYS[d]}</th>{row.map((value, b) => <td key={b} style={{ background: value ? `rgba(96,165,250,${0.15 + 0.75 * value / heat.max})` : undefined }}>{value || ""}</td>)}</tr>)}</tbody></table> : <p>Sem horário de abertura registrado.</p>}<p className="hint">{heat.total} OS abertas, pelo horário de cadastro.</p></section>
    </div>
  </details>;
}
