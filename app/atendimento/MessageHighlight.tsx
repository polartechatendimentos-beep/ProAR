import { Fragment } from "react";

export function MessageHighlight({text, ranges}: {text: string; ranges?: [number, number][]}) {
  if (!ranges?.length) return <>{text}</>;
  return <>{ranges.map(([start, end], index) => (
    <Fragment key={start}>
      {text.slice(index ? ranges[index - 1][1] : 0, start)}
      <mark>{text.slice(start, end)}</mark>
    </Fragment>
  ))}{text.slice(ranges[ranges.length - 1][1])}</>;
}
