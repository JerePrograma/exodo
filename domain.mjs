const DAY = 86_400_000;
export const months = ["Septiembre", "Octubre", "Noviembre", "Diciembre", "Enero"];
export const defaults = {
  baseAmount: 27500,
  interestAmount: 8250,
  frequency: "once",
  dueDates: ["2026-09-25", "2026-10-25", "2026-11-25", "2026-12-25", "2027-01-25"],
  asOf: "2026-11-30",
};

export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const cents = (value) => Math.round(value * 100);
const ars = (value) => value / 100;

export function validMoney(value, allowZero = false) {
  return typeof value === "number" && Number.isFinite(value) && value <= 99_999_999
    && value >= (allowZero ? 0 : 0.01) && Math.abs(cents(value) - value * 100) < 0.000002;
}

export function validSettings(value) {
  return value && validMoney(value.baseAmount) && validMoney(value.interestAmount, true)
    && ["once", "daily", "weekly", "monthly"].includes(value.frequency) && validDate(value.asOf)
    && Array.isArray(value.dueDates) && value.dueDates.length === months.length
    && value.dueDates.every((date, index) => validDate(date) && (!index || date > value.dueDates[index - 1]));
}

function nextMonth(due, offset) {
  const d = new Date(due);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + offset;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay));
}

function chargeDate(due, frequency, cycle) {
  if (cycle && frequency === "once") return Infinity;
  if (frequency === "monthly") return nextMonth(due, cycle) + DAY;
  const interval = frequency === "weekly" ? 7 : 1;
  return Date.parse(due) + (1 + cycle * interval) * DAY;
}

function ledger(base, amountPerCycle, due, asOf, frequency, amounts) {
  let paid = 0;
  let interest = 0;
  let cycle = 0;
  const active = amounts.filter((payment) => payment.date <= asOf).sort((a, b) => a.date.localeCompare(b.date));
  function addCharges(beforeOrOn) {
    if (!amountPerCycle) return;
    while (paid < base + interest && chargeDate(due, frequency, cycle) <= beforeOrOn) {
      interest += amountPerCycle;
      cycle += 1;
    }
  }

  for (const payment of active) {
    // On the first day after due, the charge already applies to a payment of that day.
    addCharges(Date.parse(payment.date));
    paid += cents(payment.amount);
  }
  addCharges(Date.parse(asOf));
  return { confirmed: ars(paid), interest: ars(interest), balance: ars(Math.max(0, base + interest - paid)) };
}

function openingEvidence(student, index) {
  const [first, second] = student.snapshots.map((snapshot) => snapshot[index]);
  const paid = [first, second].filter((cell) => cell?.kind === "paid" && !cell.uncertain && validMoney(cell.amount));
  if (paid.length && paid.every((cell) => cell.amount === paid[0].amount)) {
    return paid.find((cell) => cell.settled) || paid[0];
  }
  if (paid.length) return { kind: "uncertain" };
  if ([first, second].some((cell) => cell?.kind === "paid" || cell?.kind === "uncertain")) return { kind: "uncertain" };
  return second || first;
}

export function installments(student, settings, payments) {
  return months.map((label, index) => {
    const due = settings.dueDates[index];
    const items = payments.filter((payment) => payment.index === index);
    const pending = items.filter((payment) => payment.status === "pending").length;
    const evidence = openingEvidence(student, index);
    const structure = { index, label, due, pending, base: settings.baseAmount };
    if (student.status === "cash") return { ...structure, base: 0, interest: 0, confirmed: 0, balance: 0, status: "paid" };
    if (student.status === "crossed") return { ...structure, interest: 0, confirmed: 0, balance: 0, status: "verify" };

    // A full historical payment keeps its recorded amount when course settings change.
    if (evidence?.kind === "paid" && (evidence.settled || evidence.amount >= defaults.baseAmount)) {
      return { ...structure, base: evidence.amount, interest: 0, confirmed: evidence.amount, balance: 0, status: "paid" };
    }
    const confirmed = items.filter((payment) => payment.status === "confirmed");
    if (evidence?.kind === "paid") confirmed.push({ date: due < settings.asOf ? due : settings.asOf, amount: evidence.amount });
    const uncertain = evidence?.kind === "uncertain"
      || (evidence?.uncertain && evidence.kind !== "note")
      || (due < settings.asOf && (!evidence || evidence.kind === "note"));
    if (!confirmed.length && uncertain) {
      return { ...structure, base: 0, interest: 0, confirmed: 0, balance: 0, status: "verify" };
    }
    const totals = ledger(cents(settings.baseAmount), cents(settings.interestAmount), due, settings.asOf, settings.frequency, confirmed);
    let status = due < settings.asOf ? "overdue" : due === settings.asOf ? "due" : "upcoming";
    if (totals.confirmed > 0) status = "partial";
    if (pending) status = "review";
    if (totals.balance === 0) status = "paid";
    return { ...structure, ...totals, status };
  });
}
