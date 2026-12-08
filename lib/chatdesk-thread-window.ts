export function threadWindow<T>(messages: readonly T[], limit: number, showAll: boolean) {
  const hidden = showAll ? 0 : Math.max(0, messages.length - limit);
  return {hidden, items: messages.slice(hidden)};
}

export function restoredThreadScroll(scrollTop: number, oldTop: number, newTop: number) {
  return Math.max(0, scrollTop + newTop - oldTop);
}
