# Sample tests

`Samples.slnx` contains NUnit, xUnit v2 and xUnit v3 tests that C# test runners often get wrong. Some tests fail or are skipped on purpose.

`expected-tests.json` has one entry for each test result. The tests in `tests/Samples.Tests` compare it with what the frameworks report.

| Field     | Meaning                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| `project` | The project folder                                                                                                   |
| `class`   | The class the test runs in, with its namespace. NUnit adds the fixture's arguments                                   |
| `method`  | The test method                                                                                                      |
| `name`    | The exact name the framework reports                                                                                 |
| `outcome` | `Passed`, `Failed` or `NotExecuted`, which means skipped                                                             |
| `file`    | The file to open, inside the project folder. For an inherited test this is the file of the base class                |
| `line`    | The line to open. It is the attribute for a `TestCase` or `InlineData` case and the test method for every other test |

Two entries can be identical. NUnit allows several cases with the same name.

The rows of `Cart_has_a_name` in the xUnit projects are only known after a run, because xUnit cannot serialize their data.
