// One portable Markdown file for a pack that may leave the editor. Rewrite
// local links, retaining every entry and the upstream license text verbatim.
export function portableCredits(notice: string, license: string, thirdParty: string) {
  const body = notice.trimEnd().replaceAll('](NOTICE.md#credits)','](#credits)')
    .replaceAll('](LICENSE)','](#mit-license)')
    .replaceAll('](THIRD_PARTY_NOTICES.md)','](#third-party-notices)')
    .replaceAll('](.hapa/credit.json)',
      '](https://github.com/calderwong/hapa-nobody/blob/codex/identity-reference-studio/.hapa/credit.json)');
  return body + '\n\n## MIT license\n\n' + license.trimEnd() + '\n\n' + thirdParty.trimEnd() + '\n';
}
