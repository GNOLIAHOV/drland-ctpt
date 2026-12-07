/** Payload signed into the access token. */
export interface JwtPayload {
  sub: string; // Admin id
  email: string;
  /** Millisecond epoch when minted; tokens with iatMs < admin.updatedAt are revoked. */
  iatMs?: number;
  iat?: number;
  exp?: number;
}

/** Shape attached to `request.user` after JwtStrategy validation. */
export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
}
