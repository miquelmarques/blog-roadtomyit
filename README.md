# Road to MyIT · Blog

Blog per anar explicant el meu projecte durant el curs. El contingut viu a Supabase i se serveix amb una API REST que corre en un Worker de Cloudflare. El frontend és HTML, CSS i JavaScript sense dependències.

- **`/`**: lector públic, amb cerca i filtre per etiquetes.
- **`/admin`**: administració amb login propi. Crea, edita i esborra entrades (esborrany o publicada) i edita «Sobre mi».

## Posada en marxa

### 1. Base de dades

Al projecte `blog-roadtomyit` de Supabase, obre **SQL Editor** i executa en aquest ordre:

1. `supabase/migrations/20261227162144_blog.sql` (taules, permisos i RLS)
2. `supabase/seed.sql` (les entrades i la pàgina «Sobre mi» que hi havia fins ara)

### 2. Usuari administrador

1. A **Authentication → Users → Add user**, crea el teu usuari amb una contrasenya llarga i única.
2. Dona-li el rol des del SQL Editor:

   ```sql
   update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"role": "admin"}'
    where email = 'el-teu-correu';
   ```

3. A la configuració d'**Authentication**, desactiva el registre de nous usuaris. El blog no el necessita.

### 3. En local

Cal Node 22 o superior.

```bash
npm install
cp .dev.vars.example .dev.vars   # i omple'l amb les claus de Supabase
npm run dev
npm test
```

### 4. Cloudflare Workers

El projecte és un Worker que es diu `blog`, connectat al repositori. A **Settings → Builds**: comanda de compilació buida i comanda de desplegament `npx wrangler deploy`.

A **Settings → Variables and Secrets** (les d'execució, no les de *Build*), afegeix com a **Secret**:

| Nom | Valor |
| --- | --- |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | clau `sb_publishable_…` |
| `SUPABASE_SECRET_KEY` | clau `sb_secret_…`. Només la fa servir el límit d'intents de login. |

GitHub Pages o un nginx amb fitxers estàtics no serveixen: no poden executar l'API.

## API REST

| Mètode | Ruta | Accés | |
| --- | --- | --- | --- |
| GET | `/api/posts` | públic | Entrades publicades |
| GET | `/api/posts/:id` | públic | Una entrada publicada |
| POST | `/api/admin/posts` | admin | Crea una entrada |
| PUT | `/api/admin/posts/:id` | admin | Substitueix una entrada |
| DELETE | `/api/admin/posts/:id` | admin | Esborra una entrada |
| GET | `/api/admin/posts` | admin | Totes, amb esborranys |
| GET | `/api/admin/posts/:id` | admin | Una entrada, també si és esborrany |
| GET | `/api/pages/:slug` | públic | Una pàgina (`sobre`) |
| GET | `/api/admin/pages/:slug` | admin | Una pàgina, sense memòria cau |
| PUT | `/api/admin/pages/:slug` | admin | Edita una pàgina |
| POST | `/api/session` | públic | Login: `{ email, password }` |
| GET | `/api/session` | admin | Sessió actual |
| DELETE | `/api/session` | públic | Logout |

Una entrada té `title`, `date` (`AAAA-MM-DD`), `tags`, `summary`, `content` i `status` (`draft` o `published`). Els errors arriben com a `{ "error": "missatge" }`. Les escriptures exigeixen la capçalera `Origin` del mateix lloc.

## Arquitectura

Hexagonal amb DDD i dos contextos: **blog** i **identity**. Les dependències van sempre cap al domini.

```
public/                 frontend (l'únic que es publica)
src/
├── worker.js           entrada de Cloudflare
├── container.js        composició: connecta ports i adaptadors
├── http/               adaptador d'entrada (rutes, cookies, errors → codis HTTP)
├── blog/
│   ├── domain/         Post, Page i els ports dels repositoris
│   ├── application/    ReadBlog (públic) i ManageBlog (exigeix administrador)
│   └── infrastructure/ repositoris sobre la Data API de Supabase
├── identity/
│   ├── domain/         AdminSession i els ports
│   ├── application/    ManageSession (login, renovació, logout)
│   └── infrastructure/ Supabase Auth i límit d'intents
└── shared/             errors, validació de text i client HTTP
supabase/               migració i contingut inicial
tests/
```

## Seguretat

- Els tokens van en cookies `HttpOnly`, `Secure`, `SameSite=Strict`. El JavaScript de la pàgina no els veu.
- Cada petició privada valida la sessió contra Supabase Auth i exigeix `app_metadata.role = 'admin'`.
- L'RLS repeteix la comprovació a la base de dades: encara que l'API fallés, ningú més pot escriure ni veure esborranys.
- 10 intents de login per xarxa cada 15 minuts, comptats a la base de dades.
- L'API admet 300 peticions per minut i xarxa; login i administració, 30.
- Les lectures públiques es guarden 60 segons a la memòria cau de Cloudflare. Un canvi pot trigar això a veure's a tot arreu.
