import { describe, expect, it } from "vitest";

import { assertSafeTarget } from "./test-db.js";

describe("assertSafeTarget", () => {
  it.each([
    "postgres://u:p@127.0.0.1:5432/izgi_t09_test",
    "postgres://u:p@127.0.0.1:55432/izgi_t09_test",
    "postgresql://localhost/izgi_ci_test",
  ])("kabul eder: %s", (url) => {
    expect(() => assertSafeTarget(url)).not.toThrow();
  });

  it.each([
    "mysql://u:p@127.0.0.1:3306/izgi_t09_test",
    "postgres://u:p@127.0.0.1:5432/izgi_test",
    "postgres://u:p@127.0.0.1:5432/izgi__test",
    "postgres://u:p@127.0.0.1:5432/izgi_t09_test/",
    "postgres://u:p@127.0.0.1:5432/izgi_t09_test?host=evil",
    "postgres://u:p@127.0.0.1:5432/izgi_t09_test#x",
    "postgres://u:p@evil.example/izgi_t09_test",
    "postgres://u:p@127.0.0.1.evil.com/izgi_t09_test",
    "postgres://u:p@127.0.0.1:5432/izgi%5Ft09%5Ftest%2F..",
    "postgres://u:p@127.0.0.1:5432/izgi%E0%A4%A_test",
    "postgres://u:p@127.0.0.1:5432/izgi",
    "not a url",
    " postgres://u:p@localhost:5432/izgi_t31_test",
    "postgres://u:p@localhost:5432/izgi_t31_test ",
    "\tpostgres://u:p@localhost:5432/izgi_t31_test",
    "postgres://u:p@localhost:5432/izgi_t31_test\n",
    "postgres://u:p@local\nhost:5432/izgi_t31_test",
  ])("reddeder: %s", (url) => {
    expect(() => assertSafeTarget(url)).toThrow(/izgi_\*_test/);
  });
});
