import { BlockList } from "node:net";

const PRIVATE_NETWORKS: Array<[string, number, "ipv4" | "ipv6"]> = [
  ["127.0.0.0", 8, "ipv4"],
  ["10.0.0.0", 8, "ipv4"],
  ["172.16.0.0", 12, "ipv4"],
  ["192.168.0.0", 16, "ipv4"],
  ["::1", 128, "ipv6"],
  ["fc00::", 7, "ipv6"],
];

const privateNetworks = new BlockList();
for (const network of PRIVATE_NETWORKS) privateNetworks.addSubnet(...network);

export function visitorAddress(connection: string, forwardedFor: string | null) {
  const address = connection.replace(/^::ffff:(?=\d+\.)/, "");
  const isProxy = privateNetworks.check(address, address.includes(":") ? "ipv6" : "ipv4");
  const added = forwardedFor?.split(",").at(-1)?.trim();
  return isProxy && added ? added : address;
}
