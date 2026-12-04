import validator from 'validator';

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

export function requiredPort(name: string): number {
  const value = requiredEnv(name);
  if (!validator.isPort(value) || Number(value) === 0) {
    throw new Error(`Invalid port in environment variable: ${name}`);
  }
  return Number(value);
}
