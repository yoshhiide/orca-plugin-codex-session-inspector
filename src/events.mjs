/** Merge corresponding raw and completed messages once while preserving their place in the timeline. */
export function mergeEvents(existing, incoming) {
  const result = [...existing];
  for (const event of incoming) {
    let paired = -1;
    if (event.kind === "message" && event.body) {
      for (
        let i = result.length - 1;
        i >= Math.max(0, result.length - 6);
        i--
      ) {
        const previous = result[i];
        if (
          previous.kind !== "message" ||
          previous.paired ||
          Boolean(previous.legacy) === Boolean(event.legacy) ||
          previous.actor !== event.actor ||
          previous.body !== event.body
        )
          continue;
        const sameId =
          previous.recordId &&
          event.recordId &&
          previous.recordId === event.recordId;
        const a = Date.parse(previous.time);
        const b = Date.parse(event.time);
        const closeInTime =
          Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 5000;
        if (sameId || closeInTime) {
          paired = i;
          break;
        }
      }
    }
    if (paired < 0) result.push(event);
    else
      result[paired] = {
        ...(event.legacy ? result[paired] : event),
        paired: true,
      };
  }
  return result;
}
