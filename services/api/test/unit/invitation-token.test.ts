import { describe, expect, it } from "vitest";
import { newId } from "@tartean/domain";
import { decodeInvitationToken, encodeInvitationToken, generateSecret, hashSecret, secretMatches } from "../../src/auth/invitation-token.js";

describe("token de invitación", () => {
  it("codifica y decodifica sin perder datos", () => {
    const t = { tenantId: newId("ten"), invitationId: newId("inv"), secret: generateSecret() };
    expect(decodeInvitationToken(encodeInvitationToken(t))).toEqual(t);
  });

  it("genera secretos distintos de 256 bits", () => {
    const a = generateSecret();
    expect(a).toHaveLength(43);
    expect(a).not.toBe(generateSecret());
  });

  it.each(["", "abc", Buffer.from("ten_1.inv_2.x").toString("base64url"), "%%%"])("rechaza tokens mal formados (%s)", (t) => {
    expect(decodeInvitationToken(t)).toBeUndefined();
  });

  it("compara el secreto con su hash", () => {
    const s = generateSecret();
    expect(secretMatches(s, hashSecret(s))).toBe(true);
    expect(secretMatches(generateSecret(), hashSecret(s))).toBe(false);
  });
});
