export const extractLinkedIssueNumbers = (value: string) => {
  const matches = value.match(/#(\d+)/g) ?? [];

  return [...new Set(matches.map((match) => Number(match.slice(1))).filter(Boolean))];
};
