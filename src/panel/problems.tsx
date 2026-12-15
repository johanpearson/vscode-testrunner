interface ProblemsProps {
  problems: string[];
  where: string;
  open?: boolean;
  showOutput?: () => void;
}

export function Problems({ problems, where, open = false, showOutput }: ProblemsProps) {
  if (problems.length === 0) return null;
  return (
    <details class="problems" open={open}>
      <summary role="status">
        {problems.length === 1 ? "1 problem" : `${problems.length} problems`} {where}
      </summary>
      {problems.map((problem) => (
        <p key={problem}>{problem}</p>
      ))}
      {showOutput && (
        <button class="link" onClick={showOutput}>
          Show output
        </button>
      )}
    </details>
  );
}
