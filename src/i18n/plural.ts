// Plural forms. Polish has three: "1 piosenka", "2 piosenki", "5 piosenek" (and
// "22 piosenki", but "12 piosenek"); English has two: "1 song", "5 songs".
export function plPlural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n)
  if (a === 1) return one
  const last = a % 10
  const teen = a % 100 >= 12 && a % 100 <= 14
  return last >= 2 && last <= 4 && !teen ? few : many
}

export const enPlural = (n: number, one: string, other: string) =>
  Math.abs(n) === 1 ? one : other
