import { createPortal } from "react-dom";
import { domain, evidenceCoverage, fmtAmount, stripCites } from "./lib";
import type { Item, Job } from "./lib";

/** A4 print layout used for "Download PDF". Rendered into <body> and only visible when printing. */

const BAR_FUND = "#2a8f66";  // validated: contrast >= 3:1 on white, CVD-safe vs BAR_COMP
const BAR_COMP = "#6b5fd0";

/** "$200M" -> { sym: "$", m: 200 } (value in millions) */
function parseAmt(a?: string | null) {
  const m = (a || "").match(/([$₹])\s?([\d.]+)\s*([KMB])?/);
  if (!m) return null;
  const mult = m[3] === "B" ? 1000 : m[3] === "K" ? 0.001 : 1;
  return { sym: m[1], m: Number(m[2]) * mult };
}

function HBar({ rows, color, unit }: { rows: { label: string; sub?: string; value: number; text: string }[]; color: string; unit: string }) {
  const W = 640, LBL = 190, VAL = 110, ROW = 30, raw = Math.max(...rows.map(r => r.value), 1);
  const H = rows.length * ROW + 24;
  // "nice" axis: step of 1/2/5 x 10^k so ticks read 0, 200, 400... not 0, 166, 333
  const mag = Math.pow(10, Math.floor(Math.log10(raw / 4)));
  const step = [1, 2, 5, 10].map(f => f * mag).find(s => s * 4 >= raw) ?? raw / 4;
  const max = step * Math.ceil(raw / step);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const x = (v: number) => LBL + (v / max) * (W - LBL - VAL);
  return (
    <svg className="pr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bar chart, ${unit}`}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={x(t)} x2={x(t)} y1={0} y2={H - 20} stroke="#e8e8ec" strokeWidth={1} />
          <text x={x(t)} y={H - 6} textAnchor="middle" className="pr-tick">{unit === "$M" ? (t >= 1000 ? `${+(t / 1000).toFixed(1)}B` : `${+t.toFixed(1)}M`) : +t.toFixed(1)}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = i * ROW + 5, w = Math.max(x(r.value) - LBL, 2);
        return (
          <g key={i}>
            <text x={LBL - 10} y={y + 11} textAnchor="end" className="pr-blabel">{r.label}</text>
            {r.sub && <text x={LBL - 10} y={y + 22} textAnchor="end" className="pr-bsub">{r.sub}</text>}
            <rect x={LBL} y={y + 2} width={w} height={18} rx={4} fill={color} />
            <text x={LBL + w + 6} y={y + 15} className="pr-bval">{r.text}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function PrintReport({ job }: { job: Job }) {
  const research = job.agents.research?.output ?? {};
  const comps: any[] = job.agents.competitor?.output?.competitors ?? [];
  const rounds: any[] = job.agents.funding?.output?.rounds ?? [];
  const trends: any[] = job.agents.market?.output?.trends ?? [];
  const r = job.report;
  const v = job.verification ?? {};

  // One global numbering for every cited source, in reading order.
  const order: string[] = [];
  const cite = (urls?: string[]) => {
    const ns = (urls ?? []).map(u => { if (!order.includes(u)) order.push(u); return order.indexOf(u) + 1; });
    return ns.length ? <sup className="pr-cite">[{ns.join(",")}]</sup> : null;
  };

  const amts = rounds.map(x => ({ x, a: parseAmt(fmtAmount(x.amount, x.currency)) })).filter(o => o.a);
  const syms = amts.map(o => o.a!.sym);
  const sym = syms.sort((p, q) => syms.filter(s => s === q).length - syms.filter(s => s === p).length)[0] ?? "$";
  const fundRows = amts.filter(o => o.a!.sym === sym).map(o => ({
    label: o.x.round || "Funding round", sub: o.x.date ?? "undated", value: o.a!.m, text: fmtAmount(o.x.amount, o.x.currency) ?? "",
  }));
  const compRows = comps.map(c => ({ label: c.name, sub: `${c.threat ?? "unrated"} threat`, value: c.mentions ?? 0, text: `${c.mentions ?? 0} sources` }));
  const date = new Date(job.created * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const geo = research.geography ? String(research.geography).split(/[(,]/)[0].trim() : null;

  return createPortal(
    <div className="print-root">
      <header className="pr-top">
        <span className="pr-brand"><img src="/favicon.svg" alt="" />Startup Intel</span>
        <span>Intelligence report · {date}</span>
      </header>

      <section className="pr-cover">
        <h1>{job.startup}</h1>
        {research.description && <p className="pr-tag">{research.description}</p>}
        <div className="pr-chips">
          {research.founded_year && <span>Founded {research.founded_year}</span>}
          {geo && <span>{geo}</span>}
          {job.objective && job.objective !== "general overview" && <span>Focus: {job.objective}</span>}
        </div>
        <div className="pr-kpis">
          <div><b>{comps.length}</b>competitors profiled</div>
          <div><b>{rounds.length}</b>funding rounds</div>
          <div><b>{Object.keys(job.sources ?? {}).length}</b>sources read</div>
          <div><b>{evidenceCoverage(job)}%</b>claims with a source</div>
        </div>
        <div className="pr-summary">
          <h2>Executive summary</h2>
          <p>{stripCites(r?.executive_summary) || research.description || "Not available."}</p>
        </div>
      </section>

      {(research.claims?.length || research.business_model) && (
        <section className="pr-sec">
          <h2>Key facts</h2>
          {research.business_model && <p className="pr-model"><b>Business model.</b> {research.business_model}</p>}
          <ul className="pr-list">{(research.claims ?? []).map((c: Item, i: number) => <li key={i}>{c.text}{cite(c.sources)}</li>)}</ul>
        </section>
      )}

      {trends.length > 0 && (
        <section className="pr-sec">
          <h2>Market signals</h2>
          <table className="pr-table">
            <thead><tr><th style={{ width: "14%" }}>Date</th><th style={{ width: "12%" }}>Type</th><th>Signal</th></tr></thead>
            <tbody>{trends.map((t, i) => (
              <tr key={i}><td>{t.date ?? "—"}</td><td>{t.type === "fact" ? "Fact" : "Estimate"}</td><td>{t.text}{cite(t.sources)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      )}

      {comps.length > 0 && (
        <section className="pr-sec pr-newpage">
          <h2>Competitors</h2>
          <p className="pr-note">Ranked by threat level, then by how many of the retrieved sources mention each company.</p>
          <figure className="pr-fig">
            <figcaption>Prominence: number of sources mentioning each competitor</figcaption>
            <HBar rows={compRows} color={BAR_COMP} unit="sources" />
          </figure>
          {comps.map((c, i) => {
            const facts = [["Market share", c.market_share], ["Users", c.users], ["Pricing", c.pricing], ["Positioning", c.positioning], ["Customers", c.target_customers]]
              .filter(([, val]) => val);
            return (
              <div key={i} className="pr-comp">
                <div className="pr-comp-h"><b>{i + 1}. {c.name}</b><span className={`pr-threat t-${c.threat}`}>{c.threat ?? "unrated"} threat</span></div>
                <p>{c.how_they_compete ?? c.why}{cite(c.sources)}</p>
                {c.edge && <p className="pr-edge"><b>Their edge:</b> {c.edge}</p>}
                {facts.length > 0 && <dl>{facts.map(([k, val]) => <div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}</dl>}
              </div>
            );
          })}
        </section>
      )}

      {rounds.length > 0 && (
        <section className="pr-sec">
          <h2>Funding history</h2>
          {fundRows.length > 1 && (
            <figure className="pr-fig">
              <figcaption>Amount raised per round ({sym === "₹" ? "INR" : "USD"}){fundRows.length < amts.length ? " · rounds in other currencies listed below only" : ""}</figcaption>
              <HBar rows={fundRows} color={BAR_FUND} unit="$M" />
            </figure>
          )}
          <table className="pr-table">
            <thead><tr><th style={{ width: "14%" }}>Date</th><th style={{ width: "20%" }}>Round</th><th style={{ width: "14%" }}>Amount</th><th>Investors</th></tr></thead>
            <tbody>{rounds.map((x, i) => (
              <tr key={i}>
                <td>{x.date ?? "Undated"}{["article_date", "url_date"].includes(x.date_basis) ? " ~" : ""}</td>
                <td>{x.round || "Funding round"}</td>
                <td>{fmtAmount(x.amount, x.currency) ?? "—"}</td>
                <td>{x.investors?.length ? x.investors.join(", ") : "—"}{cite(x.sources)}</td>
              </tr>
            ))}</tbody>
          </table>
          {v.conflicts?.length > 0 && <p className="pr-warn">⚠ Conflicting reports: {v.conflicts.map((c: any) => c.round).join("; ")}. Treat these amounts as uncertain.</p>}
        </section>
      )}

      {r && (r.opportunities.length + r.risks.length + r.recommendations.length) > 0 && (
        <section className="pr-sec">
          <h2>Insights</h2>
          {([["opportunities", "Opportunities", "#2a8f66"], ["risks", "Risks", "#b0375f"], ["recommendations", "Recommendations", "#5b4bc4"]] as const).map(([k, label, col]) =>
            r[k].length > 0 && (
              <div key={k} className="pr-ins" style={{ borderLeftColor: col }}>
                <h3>{label}</h3>
                <ul className="pr-list">{r[k].map((it, n) => <li key={n}>{stripCites(it.text)}{cite(it.sources)}</li>)}</ul>
              </div>
            ))}
        </section>
      )}

      <section className="pr-sec pr-sources">
        <h2>Sources</h2>
        <p className="pr-note">{order.length} sources cited in this report (of {Object.keys(job.sources ?? {}).length} read). Fact-check: {v.unsupported?.length ?? 0} unsourced claims, {v.conflicts?.length ?? 0} conflicts, {job.security?.length ?? 0} prompt injections blocked.</p>
        <ol>{order.map(u => (
          <li key={u}><span>{job.sources?.[u]?.title || domain(u)}</span> <a href={u}>{u}</a></li>
        ))}</ol>
        <p className="pr-end">Generated by Startup Intel from live web sources. Every claim is linked to its source; missing data is left out rather than estimated.</p>
      </section>
    </div>,
    document.body,
  );
}