import { describe, expect, it } from "vitest";
import type { TestLocation } from "../shared/messages.js";
import { type Edit, Locations } from "./locations.js";

const file = "c:\\shop\\Tests.cs";
const key = "a.csproj|Shop.Tests|Works|";

function located(edits: Edit[], editedFile = file) {
  const locations = new Locations();
  locations.replace("a.csproj", [{ className: "Shop.Tests", method: "Works", file, line: 5, character: 4 }]);
  locations.edit(editedFile, edits);
  const { line, character } = locations.get(key) ?? {};
  return [line, character];
}

const at = (line: number, character: number) => ({ line, character });
const edit = (from: [number, number], to: [number, number], text: string): Edit => ({
  range: { start: at(...from), end: at(...to) },
  text,
});

describe("Locations", () => {
  it.each<[string, Edit[], number[]]>([
    ["a line added above", [edit([2, 10], [2, 10], "\n    x")], [6, 4]],
    ["a Windows line added above", [edit([2, 0], [2, 0], "x\r\n")], [6, 4]],
    ["a line removed above", [edit([2, 0], [3, 0], "")], [4, 4]],
    ["a line break typed before it", [edit([5, 0], [5, 0], "\n")], [6, 4]],
    ["text typed before it on its line", [edit([5, 4], [5, 4], "async ")], [5, 10]],
    ["a line joined to the one above", [edit([4, 7], [5, 0], "")], [4, 11]],
    ["text typed after it", [edit([5, 20], [5, 20], "x")], [5, 4]],
    ["a line added below", [edit([7, 0], [7, 0], "\n")], [5, 4]],
    ["its own line replaced", [edit([4, 0], [6, 0], "")], [4, 0]],
    ["two edits above, in any order", [edit([1, 0], [1, 0], "\n"), edit([3, 0], [3, 0], "\n\n")], [8, 4]],
  ])("follows %s", (_, edits, expected) => {
    expect(located(edits)).toEqual(expected);
  });

  it.each([
    ["another file", "c:\\shop\\Other.cs", [5, 4]],
    ["the same file with another drive letter case", "C:\\shop\\Tests.cs", [6, 4]],
  ])("follows an edit of %s", (_, editedFile, expected) => {
    expect(located([edit([0, 0], [0, 0], "\n")], editedFile)).toEqual(expected);
  });

  it("locates a class and forgets the locations of a replaced project", () => {
    const locations = new Locations();
    locations.replace("a.csproj", [{ className: "Shop.Tests", file, line: 2, character: 13 }]);
    const found = locations.get("a.csproj|Shop.Tests|");
    locations.replace("a.csproj", []);
    expect([found, locations.get("a.csproj|Shop.Tests|")]).toEqual([{ file, line: 2, character: 13 }, undefined]);
  });

  it.each([
    ["an inline case at its attribute", `${key}|Works(1)|`, at(3, 4)],
    ["a case without a place of its own at its method", `${key}|Works(2)|`, at(5, 4)],
    ["a class at its declaration", "a.csproj|Shop.Tests|", at(1, 0)],
    ["nothing outside its project", "b.csproj|Shop.Tests|Works|", undefined],
  ])("finds %s", (_, wanted, expected) => {
    const locations = new Locations();
    locations.replace("a.csproj", [
      { className: "Shop.Tests", file, line: 1, character: 0 },
      { className: "Shop.Tests", method: "Works", file, line: 5, character: 4 },
      { className: "Shop.Tests", method: "Works", case: { name: "Works(1)" }, file, line: 3, character: 4 },
    ]);
    expect(locations.get(wanted)).toEqual(expected && { file, ...expected });
  });

  describe("data sources", () => {
    const fed = "a.csproj|Shop.Tests|Fed|";
    const withSources = () => {
      const locations = new Locations();
      locations.replace("a.csproj", [
        { className: "Shop.Tests", file, line: 1, character: 0 },
        { className: "Shop.Tests", dataSource: true, file, line: 10, character: 4 },
        { className: "Shop.Tests", method: "Fed", dataSource: true, file, line: 20, character: 4 },
        { className: "Shop.Tests", method: "Fed", case: { name: "x" }, dataSource: true, file, line: 21, character: 8 },
      ]);
      return locations;
    };

    it.each([
      ["a case written out in it", `${fed}|x|`, at(21, 8)],
      ["the method's for a case that is not", `${fed}|y|`, at(20, 4)],
      ["the class's for a method without one", "a.csproj|Shop.Tests|Works|", at(10, 4)],
      ["nothing outside its project", "b.csproj|Shop.Tests|Fed|", undefined],
    ])("finds %s", (_, wanted, expected) => {
      expect(withSources().dataSource(wanted)).toEqual(expected && { file, ...expected });
    });

    it("keeps them apart from the places of the tests, lists their keys and moves them with edits", () => {
      const locations = withSources();
      locations.edit(file, [edit([0, 0], [0, 0], "\n")]);
      expect([locations.get(`${fed}|x|`), locations.dataSourceKeys(), locations.dataSource(fed)]).toEqual([
        { file, ...at(2, 0) },
        ["a.csproj|Shop.Tests|", fed, `${fed}|x|`],
        { file, ...at(21, 4) },
      ]);
    });

    it("lists the cases written out in them as places that show a status, but not their declarations", () => {
      expect(withSources().marked(file)).toEqual([
        { ...at(1, 0), keys: ["a.csproj|Shop.Tests|"] },
        { ...at(21, 8), keys: [`${fed}|x|`] },
      ]);
    });
  });
  describe("declarations", () => {
    const part = "c:\\shop\\Tests.Part.cs";
    const span = (from: [number, number], to: [number, number], inFile = file) => ({
      file: inFile,
      start: at(...from),
      end: at(...to),
    });
    const declared = (
      className: string,
      method: string | undefined,
      name: [number, number],
      ...extents: ReturnType<typeof span>[]
    ): TestLocation => ({
      className,
      ...(method === undefined ? {} : { method }),
      file,
      ...at(...name),
      extents,
    });
    const works = span([4, 4], [6, 5]);
    const withDeclarations = () => {
      const locations = new Locations();
      locations.replace("a.csproj", [
        declared("Shop.Tests", undefined, [1, 13], span([0, 0], [20, 1]), span([0, 0], [3, 1], part)),
        declared("Shop.Tests", "Works", [5, 16], works),
        { className: "Shop.Tests", method: "Works", case: { name: "Works(1)" }, file, line: 4, character: 5 },
        { className: "Shop.Tests", method: "Fed", case: { name: "x" }, dataSource: true, file, line: 7, character: 8 },
        declared("Shop.Tests+Inner", undefined, [10, 17], span([9, 4], [15, 5])),
        declared("Shop.Tests+Inner", "Deep", [12, 20], span([11, 8], [13, 9])),
        declared("Shop.Other", "Works", [5, 16], works),
      ]);
      return locations;
    };
    const tests = "a.csproj|Shop.Tests|";
    const worksKeys = [`${tests}Works|`, "a.csproj|Shop.Other|Works|"];

    it.each([
      ["an inline case from anywhere on its line", file, at(4, 0), [`${tests}Works||Works(1)|`]],
      ["a case written out in a data source from its line", file, at(7, 30), [`${tests}Fed||x|`]],
      ["a method from its body, with every class that inherits it", file, at(6, 0), worksKeys],
      ["a class between its methods", file, at(8, 0), [tests]],
      ["the innermost method of a nested class", file, at(12, 25), ["a.csproj|Shop.Tests+Inner|Deep|"]],
      ["a nested class outside its methods", file, at(14, 0), ["a.csproj|Shop.Tests+Inner|"]],
      ["a class from a part in another file", part, at(2, 0), [tests]],
      ["nothing after the class", file, at(25, 0), []],
    ])("finds %s", (_, inFile, position, expected) => {
      expect(withDeclarations().at(inFile, position)).toEqual(expected);
    });

    it("lists the class and method names of a file with the keys declared there", () => {
      expect(withDeclarations().places(file)).toEqual([
        { ...at(1, 13), keys: [tests] },
        { ...at(5, 16), keys: worksKeys },
        { ...at(10, 17), keys: ["a.csproj|Shop.Tests+Inner|"] },
        { ...at(12, 20), keys: ["a.csproj|Shop.Tests+Inner|Deep|"] },
      ]);
    });

    it("lists the places of a file that show a status, inline cases included", () => {
      expect(
        withDeclarations()
          .marked(file)
          .map(({ line, keys }) => [line, ...keys]),
      ).toEqual([
        [1, tests],
        [5, ...worksKeys],
        [4, `${tests}Works||Works(1)|`],
        [10, "a.csproj|Shop.Tests+Inner|"],
        [12, "a.csproj|Shop.Tests+Inner|Deep|"],
        [7, `${tests}Fed||x|`],
      ]);
    });

    it("moves declarations with edits", () => {
      const locations = withDeclarations();
      locations.edit(file, [edit([0, 0], [0, 0], "\n")]);
      expect([locations.at(file, at(7, 0)), locations.at(file, at(4, 4))]).toEqual([worksKeys, [tests]]);
    });
  });
});
