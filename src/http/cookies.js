/* El prefix __Host- obliga el navegador a exigir Secure, Path=/ i cap Domain. */
const ACCESS = '__Host-rtm_access';
const REFRESH = '__Host-rtm_refresh';
const ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const WEEK = 7 * 24 * 60 * 60;

export function readTokens(request) {
  const jar = new Map();
  for (const pair of (request.headers.get('Cookie') ?? '').split(';')) {
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  const token = (name) => {
    const value = jar.get(name);
    return value && /^[\w.~+/=-]+$/.test(value) ? value : null;
  };
  return { accessToken: token(ACCESS), refreshToken: token(REFRESH) };
}

export const sessionCookies = ({ accessToken, refreshToken, expiresIn }) => [
  `${ACCESS}=${accessToken}; Max-Age=${Number(expiresIn) || 3600}; ${ATTRIBUTES}`,
  `${REFRESH}=${refreshToken}; Max-Age=${WEEK}; ${ATTRIBUTES}`,
];

export const clearedCookies = () => [ACCESS, REFRESH].map((name) => `${name}=; Max-Age=0; ${ATTRIBUTES}`);
