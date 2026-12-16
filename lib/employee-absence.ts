// Item 348: férias, atestados, folgas e cursos que tiram o técnico da agenda.
export type EmployeeAbsence = { id: string; kind: "Férias" | "Atestado" | "Folga" | "Curso" | "Outro"; from: string; to: string; note?: string };
type R = Record<string, unknown>;
const plain = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function absenceOn(employee: R | undefined, isoDate: string): EmployeeAbsence | null {
  if (!employee || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const list = Array.isArray(employee.employeeAbsences) ? employee.employeeAbsences as EmployeeAbsence[] : [];
  return list.find(item => item.from <= isoDate && isoDate <= (item.to || item.from)) ?? null;
}

export function technicianAbsence(employees: R[], techName: string, isoDate: string) {
  const employee = employees.find(item => plain(item.name) === plain(techName));
  const absence = absenceOn(employee, isoDate);
  return absence ? `${String(employee?.name)} está de ${absence.kind.toLowerCase()} de ${absence.from.split("-").reverse().join("/")} a ${(absence.to || absence.from).split("-").reverse().join("/")}.` : null;
}

export function validAbsence(item: Partial<EmployeeAbsence>): string | null {
  if (!item.from || !/^\d{4}-\d{2}-\d{2}$/.test(item.from)) return "Informe a data de início.";
  if (item.to && (!/^\d{4}-\d{2}-\d{2}$/.test(item.to) || item.to < item.from)) return "A data final deve ser igual ou depois do início.";
  return null;
}
