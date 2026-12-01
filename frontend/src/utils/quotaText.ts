export function quotaText(template: string, values: { used: number; limit: number; remaining: number }): string {
  return template
    .replaceAll("{used}", String(values.used))
    .replaceAll("{limit}", String(values.limit))
    .replaceAll("{remaining}", String(values.remaining));
}
