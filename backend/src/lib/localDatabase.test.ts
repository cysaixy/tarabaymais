import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseHost, isLocalDatabaseUrl } from "./localDatabase";

test("this machine and Docker Compose service names count as local", () => {
  for (const url of [
    "postgresql://u:p@localhost:5432/db",
    "postgresql://u:p@127.0.0.1:5432/db",
    "postgresql://u:p@[::1]:5432/db",
    "postgres://u:p@host.docker.internal:5432/db",
    "postgresql://u:p@db:5432/tarabaymais",
    "postgresql://u:p@api.localhost/db",
  ]) {
    assert.equal(isLocalDatabaseUrl(url), true, url);
  }
});

test("hosted, private-network and unreadable databases are not local", () => {
  for (const url of [
    "postgresql://u:p@aws-0-ap-southeast-1.pooler.example.com:6543/postgres",
    "postgresql://u:p@db.abcdefgh.example.co:5432/postgres",
    "postgresql://u:p@10.0.0.5:5432/db",
    "postgresql://u:p@[fe80::1]:5432/db",
    "not a url",
    "",
    undefined,
  ]) {
    assert.equal(isLocalDatabaseUrl(url), false, String(url));
  }
});

test("the host is read without the password", () => {
  assert.equal(databaseHost("postgresql://user:s3cret@Example.COM:5432/db"), "example.com");
  assert.equal(databaseHost(undefined), null);
});
