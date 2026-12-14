export function Problems({ problems }: { problems: string[] }) {
  if (problems.length === 0) return null;
  return (
    <details class="problems">
      <summary role="status">
        {problems.length === 1 ? "1 problem" : `${problems.length} problems`} while reading the projects
      </summary>
      {problems.map((problem) => (
        <p key={problem}>{problem}</p>
      ))}
    </details>
  );
}
