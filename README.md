# Casetree

A VS Code extension that finds and runs the C# tests in your solution. The list is read directly from the source code.

Casetree is in early development. This version lists, runs and debugs NUnit tests on VSTest.

## Requirements

- VS Code 1.100 or later
- The .NET 10 SDK or later. Your test projects can target .NET 8 or later.
- Microsoft's C# extension, only to debug tests. C# Dev Kit is not needed.

## Build and install

You need Node 24.

```sh
npm ci
npm run package
code --install-extension casetree-0.1.0.vsix
```

Then open a folder with NUnit tests and select the Casetree icon in the sidebar.

## Run tests

- The buttons at the top run all tests, rerun failed tests, repeat the last run, or stop.
- Point at a class or a test to see its run button. Right-click a class to run its namespace or project.
- Double-click a class or a test, or select it and press Enter, to open its source. Select a class's arrow to collapse or expand it.
- **Casetree: Run Tests...** in the Command Palette lists every project, namespace, class and test.
- In a C# file, **Run** above a class or a test runs it. A test that several classes inherit runs in each of them.
- **Casetree: Run Test at Cursor** runs the test that the cursor is in, or its class when the cursor is between tests. **Casetree: Show Test in Panel** selects it in the panel.

In a C# file, an icon beside each class, test and test case shows its last result. Hover over the name to see the result and how long it took. A failed test shows its message at the line that failed. After you edit a file, its icons are dimmed and its messages hidden until the tests run again.

Casetree builds the projects before it runs them. A run that you start during another run waits for its turn.

## Debug tests

- Point at a class or a test to see its debug button, beside the run button.
- **Casetree: Debug Tests...** in the Command Palette lists every project, namespace, class and test.
- In a C# file, **Debug** above a class or a test debugs it. **Casetree: Debug Test at Cursor** debugs the test that the cursor is in.

Casetree attaches Microsoft's C# debugger to each test process before its first test, so breakpoints in tests and in your own code are hit. Projects are debugged one at a time, and a project with several target frameworks only on its newest. Stopping the debugger stops the run.

The debugger also stops at every failed assertion, because the test framework catches the exception in its own code. To turn that off, clear **User-Unhandled Exceptions** under **Breakpoints** in the Run and Debug view.

## Privacy

Casetree collects no usage data. It does not read, build or run anything in a workspace that you have not trusted.
