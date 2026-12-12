export function formatDate(value: string | null, timeZone = "UTC"): string {
  if (!value) return "Not set";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T12:00:00Z`);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: date.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric",
      timeZone: "UTC",
    }).format(date);
  }
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function actionLabel(value: string): string {
  return value.replaceAll("_", " ");
}

export function confidenceTone(confidence: number, threshold = 0.8): string {
  if (confidence < 0.6) return "danger";
  if (confidence < threshold) return "warning";
  return "success";
}
