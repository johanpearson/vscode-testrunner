import { expect, it } from "vitest";
import { partsOf } from "./parts.js";

it("offers every part of the tree once", () => {
  const classes = [
    { namespace: "Shop", name: "Orders", methods: ["Ships"] },
    { namespace: "Shop", name: "Outer+Inner", methods: ["Ships"] },
    { namespace: "", name: "Loose", methods: ["Works"] },
  ];
  expect(partsOf([{ path: "/P.csproj", name: "P", classes }])).toEqual([
    { label: "P", description: "project", prefix: "/P.csproj|" },
    { label: "Shop", description: "namespace in P", prefix: "/P.csproj|Shop." },
    { label: "Orders", description: "class in P / Shop", prefix: "/P.csproj|Shop.Orders|" },
    { label: "Outer.Inner", description: "class in P / Shop", prefix: "/P.csproj|Shop.Outer+Inner|" },
    { label: "Loose", description: "class in P", prefix: "/P.csproj|Loose|" },
    { label: "Ships", description: "Orders in P / Shop", prefix: "/P.csproj|Shop.Orders|Ships|" },
    { label: "Ships", description: "Outer.Inner in P / Shop", prefix: "/P.csproj|Shop.Outer+Inner|Ships|" },
    { label: "Works", description: "Loose in P", prefix: "/P.csproj|Loose|Works|" },
  ]);
});
