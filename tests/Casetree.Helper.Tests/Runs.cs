namespace Casetree.Helper.Tests;

/// <summary>
/// Tests that build and run projects start many processes each. They run one at a time, because several at once
/// used up the memory of a small machine, such as the macOS runner in CI, until everything stopped.
/// Tests that read the samples join them, because a run test can be building the samples at the same time.
/// </summary>
[CollectionDefinition(nameof(Runs))]
public sealed class Runs;
