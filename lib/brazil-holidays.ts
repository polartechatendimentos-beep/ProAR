// Item 154: feriados nacionais (fixos e móveis pela Páscoa) para avisar ao agendar.
function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
const shift = (date: Date, delta: number) => { const next = new Date(date); next.setUTCDate(next.getUTCDate() + delta); return next.toISOString().slice(0, 10); };

export function brazilHolidays(year: number): Record<string, string> {
  const e = easter(year);
  return {
    [`${year}-01-01`]: "Confraternização Universal", [shift(e, -48)]: "Carnaval (ponto facultativo)", [shift(e, -47)]: "Carnaval (ponto facultativo)",
    [shift(e, -2)]: "Sexta-feira Santa", [`${year}-04-21`]: "Tiradentes", [`${year}-05-01`]: "Dia do Trabalho", [shift(e, 60)]: "Corpus Christi (ponto facultativo)",
    [`${year}-07-09`]: "Revolução Constitucionalista (SP)", [`${year}-09-07`]: "Independência do Brasil", [`${year}-10-12`]: "Nossa Senhora Aparecida",
    [`${year}-11-02`]: "Finados", [`${year}-11-15`]: "Proclamação da República", [`${year}-11-20`]: "Dia da Consciência Negra", [`${year}-12-25`]: "Natal",
  };
}

export function holidayName(isoDate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  return brazilHolidays(Number(isoDate.slice(0, 4)))[isoDate] ?? null;
}
