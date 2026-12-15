# Casetree

A VS Code extension that finds and runs the C# tests in your solution. The list is read directly from the source code.

Casetree is in early development. This version lists and runs NUnit tests on VSTest.

## Requirements

- VS Code 1.100 or later
- The .NET 10 SDK or later. Your test projects can target .NET 8 or later.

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

Casetree builds the projects before it runs them. A run that you start during another run waits for its turn.

## Privacy

Casetree collects no usage data. It does not read, build or run anything in a workspace that you have not trusted.
