import { describe, expect, test } from "bun:test";
import { visitorAddress } from "../src/visitor-address";

describe("visitor address for the sign-up limit", () => {
  test("ignores an address that a direct visitor makes up", () => {
    expect(visitorAddress("203.0.113.7", "6.6.6.6")).toBe("203.0.113.7");
    expect(visitorAddress("2001:db8::7", "6.6.6.6")).toBe("2001:db8::7");
  });

  test("takes the address that a proxy on the same machine or network adds last", () => {
    for (const proxy of [
      "127.0.0.1",
      "::ffff:172.17.0.1",
      "10.0.0.4",
      "192.168.1.2",
      "::1",
      "fd00::2",
    ]) {
      expect(visitorAddress(proxy, "6.6.6.6, 203.0.113.7")).toBe("203.0.113.7");
    }
  });

  test("does not treat a public address that looks close to a private one as a proxy", () => {
    expect(visitorAddress("172.32.0.1", "6.6.6.6")).toBe("172.32.0.1");
  });

  test("falls back to the connection when the proxy adds nothing", () => {
    expect(visitorAddress("::ffff:172.17.0.1", null)).toBe("172.17.0.1");
  });
});
