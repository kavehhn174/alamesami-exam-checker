export function statusEmoji(status) {
  switch (status) {
    case 'booked':
      return '✅';
    case 'full':
      return '🔴';
    case 'dry-run':
      return '🧪';
    case 'error':
      return '❌';
    case 'unknown':
      return '❓';
    default:
      return 'ℹ️';
  }
}

export function formatExamResult(result) {
  return `${statusEmoji(result.status)} ${result.courseName} (${result.examDate}): ${result.status} — ${result.details}`;
}

export function formatStatusLine(exam, state) {
  const emoji = statusEmoji(state.status);
  const when = state.lastCheckedAt ?? 'never';
  return `${emoji} ${exam.courseName} (${exam.examDate})\n   📊 ${state.status ?? 'unknown'}\n   🕐 ${when}`;
}
