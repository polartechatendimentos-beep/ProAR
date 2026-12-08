type Timed = { at: string };
type Message = Timed & { direction: string };

export function chronologicalMessages<T extends Timed>(messages: readonly T[]): T[] {
  const timestamp = (message: T) => {
    const time = Date.parse(message.at);
    return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
  };
  return [...messages].sort((a, b) => timestamp(a) - timestamp(b));
}

export function isDelayedInbound(messages: readonly Message[], at: string): boolean {
  const time = Date.parse(at);
  return messages.some(message => message.direction === "in" && Date.parse(message.at) > time);
}

export function insertObservedMessage<T extends Message>(messages: readonly T[], message: T): T[] {
  const index = messages.findIndex(item => item.direction === message.direction && Date.parse(item.at) > Date.parse(message.at));
  return index < 0 ? [...messages, message] : [...messages.slice(0,index), message, ...messages.slice(index)];
}
