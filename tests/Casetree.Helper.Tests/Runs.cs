namespace Casetree.Helper.Tests;

/// <summary>
/// Tests that build and run projects start many processes each. They run one at a time, because several at once
/// used up the memory of a small machine, such as the macOS runner in CI, until everything stopped.
/// </summary>
[CollectionDefinition(nameof(Runs))]
public sealed class Runs;
