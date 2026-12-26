import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type { ApiReport } from "../../api/client";
import { downloadReportCsv, printReport } from "../../lib/report";
import type { ChatMessage } from "../../lib/conversation";
import { formatMessageTime } from "../../lib/messageTime";
import { isUnbreakableCell, parseMessageBlocks, splitUnbreakable } from "../../lib/markdownTables";

/**
 * El modelo marca énfasis con **negrita**. Se renderiza solo eso (como nodos de
 * React, nunca como HTML) y se respetan los saltos de línea de las listas;
 * cualquier otro markdown se muestra tal cual.
 * Con `cell`, además, los montos, cantidades y fechas no se parten en dos líneas.
 */
function RichText({ text, cell = false }: { text: string; cell?: boolean }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  const content = (part: string) => (cell ? splitUnbreakable(part).map((piece, i) => (piece.keep ? <span key={i} className="keep">{piece.text}</span> : piece.text)) : part);
  return <span style={{ whiteSpace: "pre-wrap" }}>{parts.map((part, i) => (i % 2 === 1 ? <strong key={i}>{content(part)}</strong> : <Fragment key={i}>{content(part)}</Fragment>))}</span>;
}

/**
 * Contenedor de una tabla que no cabe: se desliza de lado y muestra un borde
 * degradado y un aviso mientras quede contenido por ver.
 */
function ScrollTable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ overflow: false, left: false, right: false });

  function measure() {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = { overflow: max > 1, left: el.scrollLeft > 1, right: max - el.scrollLeft > 1 };
    setEdges((current) => (current.overflow === next.overflow && current.left === next.left && current.right === next.right ? current : next));
  }

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="msg-table-block">
      <div className={`msg-table-frame${edges.left ? " more-left" : ""}${edges.right ? " more-right" : ""}`}>
        <div className="msg-table-wrap" ref={ref} onScroll={measure} {...(edges.overflow ? { tabIndex: 0, role: "region", "aria-label": "Tabla, desliza para ver más columnas" } : {})}>{children}</div>
      </div>
      {edges.overflow && <div className="msg-table-hint" aria-hidden="true">Desliza para ver más ↔</div>}
    </div>
  );
}

/** Texto con negrita y tablas markdown; las tablas se arman con nodos de React. */
function RichBlocks({ text }: { text: string }) {
  const blocks = parseMessageBlocks(text);
  if (!blocks.some((block) => block.type === "table")) return <RichText text={text} />;
  return (
    <>
      {blocks.map((block, i) =>
        block.type === "text" ? (
          <div key={i}><RichText text={block.text} /></div>
        ) : (
          <ScrollTable key={i}>
            <table className="msg-table">
              <thead><tr>{block.header.map((cell, c) => <th key={c} style={{ textAlign: block.align[c] }}><RichText text={cell} /></th>)}</tr></thead>
              <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c} className={isUnbreakableCell(cell) ? "nowrap" : cell.length > 14 ? "long" : undefined} style={{ textAlign: block.align[c] }}><RichText text={cell} cell /></td>)}</tr>)}</tbody>
            </table>
          </ScrollTable>
        ),
      )}
    </>
  );
}

function ReportMessage({ answer, report, businessName, saved }: { answer: string; report: ApiReport; businessName: string; saved: boolean }) {
  return (
    <>
      <div><RichBlocks text={answer} /></div>
      <div className="report-actions" style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        <button className="chip" onClick={() => printReport(report, answer, businessName)}>Ver / guardar PDF</button>
        <button className="chip" onClick={() => downloadReportCsv(report)}>Descargar CSV</button>
      </div>
      {saved && <div style={{ fontSize: "calc(11px * var(--afs, 1))", opacity: 0.7, marginTop: 6 }}>Guardado en la sección Reportes por 30 días.</div>}
    </>
  );
}

/** Avatar, burbuja y, debajo de ella, la fecha del mensaje (si la tiene). */
export function ChatMessageRow({ message, businessName }: { message: ChatMessage; businessName: string }) {
  const time = formatMessageTime(message.sentAt);
  return (
    <div className={`msg ${message.role}`}>
      <div className="msg-avatar">{message.role === "ai" ? "IA" : "Tú"}</div>
      <div className="msg-body">
        <div className="msg-bubble"><ChatMessageContent message={message} businessName={businessName} /></div>
        {time && <time className="msg-time" dateTime={message.sentAt}>{time}</time>}
      </div>
    </div>
  );
}

function ChatMessageContent({ message, businessName }: { message: ChatMessage; businessName: string }) {
  if (message.role === "user") return <>{message.text}</>;
  if (message.report) return <ReportMessage answer={message.text} report={message.report} businessName={businessName} saved={Boolean(message.reportId)} />;
  return <RichBlocks text={message.text} />;
}
