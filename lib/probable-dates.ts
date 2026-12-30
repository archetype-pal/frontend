const labelKey = (label: string) => label.split(/\s+/).filter(Boolean).join(' ').toLowerCase();

export function showsOldProbableDate(
  text: string | null | undefined,
  labels: readonly string[]
): boolean {
  const key = labelKey(text ?? '');
  return key !== '' && !labels.some((label) => labelKey(label) === key);
}
