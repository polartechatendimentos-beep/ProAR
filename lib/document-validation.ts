export const digitsOnly = (value: unknown) => String(value ?? "").replace(/\D/g, "");

/** Preserves identifying letters and leading zeroes; removes only formatting separators. */
export const normalizeBrazilDocument = (value: unknown) => String(value ?? "").trim().replace(/[.\/\-\s]/g, "").toUpperCase();
export const isAlphanumericCnpj = (value: unknown) => /[A-Z]/.test(normalizeBrazilDocument(value));

export function validCpf(value: unknown) {
  const cpf = normalizeBrazilDocument(value);
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  const calc = (size: number) => {
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += Number(cpf[i]) * (size + 1 - i);
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function validCnpj(value: unknown) {
  const cnpj = normalizeBrazilDocument(value);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false;
  const calc = (base: string) => {
    const weights = base.length === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const total = base.split("").reduce((sum, n, i) => sum + (n.charCodeAt(0) - 48) * weights[i], 0);
    const mod = total % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calc(cnpj.slice(0, 12));
  const d2 = calc(cnpj.slice(0, 12) + d1);
  return cnpj.endsWith(`${d1}${d2}`);
}
