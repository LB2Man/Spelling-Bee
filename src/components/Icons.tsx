const designs: Record<string, string> = {
  Abjuration: 'M12 2 21 6v6c0 5-5 8-9 10-4-2-9-5-9-10V6z M12 5 6 8v4q0 4 6 7 6-3 6-7V8z M12 7v9m-3-5h6',
  Conjuration:
    'M19 14c2-5-2-10-7-10S3 9 5 14m4 3C4 6 19 4 16 14q-2 5-5 1-2-3 2-4 M3 16Q-1 21 12 21t9-5 M12 1v4m8 2h3M2 7h2M7 18q5 2 10 0',
  Divination:
    'M1 12q11-14 22 0-11 14-22 0Z M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0 M12 2v2m-7 0 1 2m13-2-1 2m-6 14v2m-7-2 1-2m13 2-1-2 M12 11v2',
  Enchantment:
    'M12 21C10 18 2 14 2 8q1-7 10-2 9-5 10 2c0 6-8 10-10 13Z M12 6v-4m0 5 1.5 4 3.5 1-3.5 1-1.5 4-1.5-4L7 12l3.5-1z',
  Evocation:
    'M12 1 14 9 20 4 16 10 23 12 16 14 20 20 14 16 12 23 10 16 4 20 8 14 1 12 8 10 4 4 10 9Z M12 10v4m-2-2h4',
  Illusion:
    'M2 4q6 3 12-2l-1 10q-4 8-9 0Zm4 5 2 1m2-1 1-1M7 13q2 1 3-1 M16 7q2 2 6 2l-2 9q-5 7-10-1m5-6 1 1m2 1 2-1m-6 5q2-2 3 0',
  Necromancy:
    'M8 20v-3l-4-2Q0 5 12 2q12 3 8 13l-4 2v3l-4 2Zm3-2v3m2-3v3m-6-11 3 1-1 2Q6 14 7 10Zm10 0-3 1 1 2q3 1 2-3Zm-5 4v1M4 4 2 2m18 2 2-2',
  Transmutation: 'M12 1 22 18H2ZM12 23 2 6h20z M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
}
export function School({ name, size = 21 }: { name: string; size?: number }) {
  return (
    <svg
      className={'schoolIcon school' + name}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.55}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <title>{name}</title>
      <path d={designs[name]} />
    </svg>
  )
}
export function Artwork() {
  return (
    <div className="art" aria-hidden="true">
      <div className="hive" />
      <div className="bookArt" />

    </div>
  )
}
