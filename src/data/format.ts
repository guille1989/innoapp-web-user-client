/**
 * Formatea un monto o cantidad. Sin moneda configurada no pone símbolo
 * (multi-tenant: no adivinamos país). Con currency/locale del profile, usa
 * Intl currency. El locale por defecto sigue siendo es-AR para miles.
 */

export type AmountFormatOptions = {
  currency?: string;
  locale?: string;
};

let configured: AmountFormatOptions = {};

/** Aplica la ficha del negocio (GET /me.profile) a todos los montos de la UI. */
export function configureAmountFormat(opts: AmountFormatOptions = {}): void {
  configured = {
    ...(opts.currency ? { currency: opts.currency } : {}),
    ...(opts.locale ? { locale: opts.locale } : {}),
  };
}

/** Moneda y locale de la ficha, para formatos propios (etiquetas compactas de las gráficas). */
export function amountFormat(): AmountFormatOptions {
  return configured;
}

export function fmtAmount(n: number, opts?: AmountFormatOptions): string {
  const currency = opts?.currency ?? configured.currency;
  const locale = opts?.locale ?? configured.locale ?? "es-AR";
  if (currency) {
    try {
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(Math.round(n));
    } catch {
      // currency/locale inválidos: cae al formato sin símbolo
    }
  }
  return fmtCount(n, { locale });
}

/** Conteos y cantidades: mismo redondeo y separador de miles que los montos, nunca con moneda. */
export function fmtCount(n: number, opts?: Pick<AmountFormatOptions, "locale">): string {
  return Math.round(n).toLocaleString(opts?.locale ?? configured.locale ?? "es-AR");
}
