export function Problems({ problems, where, open = false }: { problems: string[]; where: string; open?: boolean }) {
  if (problems.length === 0) return null;
  return (
    <details class="problems" open={open}>
      <summary role="status">
        {problems.length === 1 ? "1 problem" : `${problems.length} problems`} {where}
      </summary>
      {problems.map((problem) => (
        <p key={problem}>{problem}</p>
      ))}
    </details>
  );
}
