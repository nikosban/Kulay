export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    let candidate = name
    for (let suffix = 2; used.has(candidate); suffix++) candidate = `${name}-${suffix}`
    used.add(candidate)
    return candidate
  })
}
