import { getCopy } from "../i18n/translate";
import type { Locale } from "../i18n/locale";

export const baseCategories = ["Logement", "Alimentation", "Transport", "Santé", "Études", "Laverie", "Loisirs", "Autres"];
export const periods = { day: "Jour", week: "Semaine", month: "Mois", year: "Année" } as const;
export type Period = keyof typeof periods;
export type PurchaseOrigin = { merchant?: string; url?: string; quantity: string; price: "published" | "estimate"; cents: number };
export type Operation = {
  id: string; label: string; category: string; date: string; cents: number; type: "income" | "expense";
  planned: boolean; aidId?: string; purchase?: PurchaseOrigin;
};
export type Envelope = { month: string; category: string; cents: number };
export type MoneyDraft = { label: string; category: string; date: string; amount: string; type: Operation["type"]; planned: boolean; aidId?: string; purchase?: PurchaseOrigin };

export function purchasePriceLabel(price: PurchaseOrigin["price"]) {
  return price === "published" ? "Prix publié" : "Estimation";
}

export function moneyCents(input: string) {
  const text = input.trim().replace(",", ".");
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
const euros = {
  fr: new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }),
  en: new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }),
};
export const money = (cents: number, locale: "fr" | "en" = "fr") => euros[locale].format(cents / 100);
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const today = () => iso(new Date());
export function validDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  return /^(?:19|20|21)\d{2}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+date) && iso(date) === value;
}

export function windowFor(period: Period, reference: string) {
  const start = new Date((validDate(reference) ? reference : today()) + "T00:00:00Z");
  if (period === "year") start.setUTCMonth(0, 1);
  if (period === "month") start.setUTCDate(1);
  if (period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const end = new Date(start);
  if (period === "year") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else if (period === "month") end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + (period === "week" ? 7 : 1));
  return { start: iso(start), end: iso(end) };
}

export function totals(operations: Operation[]) {
  return operations.reduce((out, operation) => {
    if (operation.type === "income") {
      if (operation.planned) out.plannedIncome += operation.cents;
      else out.income += operation.cents;
    } else if (operation.planned) out.plannedExpense += operation.cents;
    else out.expense += operation.cents;
    return out;
  }, { income: 0, expense: 0, plannedIncome: 0, plannedExpense: 0 });
}

export function chartSeries(period: Period, start: string, end: string, operations: Operation[], locale = "fr-FR") {
  const cursor = new Date(start + "T00:00:00Z");
  const series = [];
  const formatter = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...(period === "year" ? { month: "short" } : { day: "numeric", month: "short" }) });
  while (iso(cursor) < end) {
    const key = iso(cursor).slice(0, period === "year" ? 7 : 10);
    series.push({ key, label: formatter.format(cursor), ...totals(operations.filter(({ date }) => date.startsWith(key))) });
    if (period === "year") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return series;
}

const csvField = (field: string) => {
  const safe = /^[\s\u0000-\u001f]*[=+@\-]|^[\t\r\n]/u.test(field) ? "'" + field : field;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export function budgetCsv(operations: Operation[], envelopes: Envelope[], locale: Locale = "fr") {
  const t = getCopy(locale);
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", locale === "fr" ? "," : ".");
  const rows = [
    ["Type", "Date ou mois", "Libellé", "Catégorie", "Statut", "Montant (EUR)", "Enseigne", "Source", "Quantité", "Origine du prix", "Montant proposé (EUR)"].map((column) => t(column)),
    ...operations.map((entry) => [t(entry.type === "income" ? "Entrée" : "Dépense"), entry.date, entry.label, baseCategories.includes(entry.category) ? t(entry.category) : entry.category,
      t(entry.planned ? "Prévue" : "Enregistrée"), amount(entry.cents), entry.purchase?.merchant ?? "", entry.purchase?.url ?? "",
      entry.purchase?.quantity ?? "", entry.purchase ? t(purchasePriceLabel(entry.purchase.price)) : "",
      entry.purchase ? amount(entry.purchase.cents) : ""]),
    ...envelopes.map((entry) => [t("Enveloppe"), entry.month, entry.category, entry.category, t("Plafond"), amount(entry.cents), "", "", "", "", ""]),
  ];
  return "\ufeff" + rows.map((row) => row.map(csvField).join(";")).join("\r\n") + "\r\n";
}
