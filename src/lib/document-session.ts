/** A different document id must drop the previous screening and review pointers. */
export function shouldResetDocument(previousId: string | null, nextId: string) {
  return previousId !== nextId;
}
