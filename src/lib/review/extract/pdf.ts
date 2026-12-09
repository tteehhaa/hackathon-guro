export function pdfMeta(buf: Buffer): { pages: number; encrypted: boolean } {
  const source = buf.toString("latin1");
  return {
    encrypted: /\/Encrypt\b/.test(source),
    pages: source.match(/\/Type\s*\/Page(?!s)/g)?.length ?? 0,
  };
}
