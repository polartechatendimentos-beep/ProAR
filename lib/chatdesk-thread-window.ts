export function threadWindow<T>(messages: readonly T[], limit: number, showAll: boolean) {
  const hidden = showAll ? 0 : Math.max(0, messages.length - limit);
  return {hidden, items: messages.slice(hidden)};
}

export function restoredThreadScroll(scrollTop: number, oldTop: number, newTop: number) {
  return Math.max(0, scrollTop + newTop - oldTop);
}

/** Keep the selected message and its immediate context in the rendered history. */
export function conversationWindow<T extends {id: string; direction: string}>(
  messages: readonly T[], limit: number, selectedKey?: string,
) {
  const recentStart = Math.max(0, messages.length - limit);
  const selectedIndex = selectedKey
    ? messages.findIndex(message => message.direction + "-" + message.id === selectedKey)
    : -1;
  const start = selectedIndex < 0 ? recentStart : Math.min(recentStart, Math.max(0, selectedIndex - 1));
  return threadWindow(messages, messages.length - start, false);
}
