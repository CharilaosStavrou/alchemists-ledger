/** The first of these that was not said lately. When all were, the one that was said longest ago. */
export function fresh<L extends string>(choices: readonly L[], heard: readonly L[]): L {
  const age = (id: L) => {
    const at = heard.lastIndexOf(id)
    return at < 0 ? Infinity : heard.length - at
  }
  return choices.reduce((best, id) => (age(id) > age(best) ? id : best))
}
