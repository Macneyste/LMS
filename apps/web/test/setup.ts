import "@testing-library/jest-dom/vitest";
import * as matchers from "@testing-library/jest-dom/matchers";
import { cleanup } from "@testing-library/react";
import { afterEach, expect } from "vitest";

// Register the matchers on the same vitest instance the tests import. On
// Windows a working directory with a lowercase drive letter makes Node load a
// second copy of vitest for packages in node_modules, and the side-effect
// import above then extends that copy instead.
expect.extend(matchers);

afterEach(() => {
  cleanup();
});
