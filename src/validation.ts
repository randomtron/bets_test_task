import validator from 'validator';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isDecimal(value: unknown): value is string {
  return typeof value === 'string'
    && validator.isNumeric(value.charAt(0), { no_symbols: true })
    && validator.isDecimal(value);
}
