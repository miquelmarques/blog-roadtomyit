/**
 * Ports de sortida del context Identitat.
 *
 * @typedef {{ id: string, email: string, role: string | null }} User
 * @typedef {{ accessToken: string, refreshToken: string, expiresIn: number }} Tokens
 *
 * @typedef {object} IdentityProvider
 * @property {(email: string, password: string) => Promise<{ user: User, tokens: Tokens } | null>} signIn  null si les credencials no són bones.
 * @property {(refreshToken: string) => Promise<{ user: User, tokens: Tokens } | null>} refresh            null si ja no és vàlid.
 * @property {(accessToken: string) => Promise<User | null>} getUser                                      null si ja no és vàlid.
 * @property {(accessToken: string) => Promise<void>} signOut
 *
 * @typedef {object} LoginThrottle
 * @property {(client: string) => Promise<boolean>} consume  Compta un intent; false si s'ha superat el límit.
 * @property {(client: string) => Promise<void>} reset
 */
export {};
