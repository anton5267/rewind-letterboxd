const wholeNumberThresholds = Array.from({ length: 10 }, (_, index) => String(index + 1));

export default function CatalogRatingOptions({ value, lang }: { value: string; lang: "uk" | "en" }) {
  const threshold = Number(value);
  const extraThreshold = value.trim() !== "" && threshold >= 0 && threshold <= 10 && !wholeNumberThresholds.includes(value);
  const thresholds = extraThreshold
    ? [...wholeNumberThresholds, value].sort((a, b) => Number(a) - Number(b))
    : wholeNumberThresholds;
  const formatter = new Intl.NumberFormat(lang, { maximumSignificantDigits: 21 });

  return thresholds.map(option => <option key={option} value={option}>{formatter.format(Number(option))}+</option>);
}
