# Road to MyIT · Blog

Blog estàtic (HTML, CSS i JavaScript sense dependències) per anar explicant el meu projecte durant el curs.

## Pàgines

- **`index.html`**: lector públic. Mostra les entrades publicades de `posts.json`, amb cerca i filtre per etiquetes.
- **`admin.html`**: administració. Crea, edita i esborra entrades. No té protecció pròpia: cal protegir-la al servidor.

## Com s'utilitza

1. Obre `admin.html` (o fes servir un servidor local, per exemple `python3 -m http.server`).
2. Crea, edita o esborra entrades. Els canvis es guarden al navegador.
3. Quan estiguin bé, fes **Exportar posts.json** i substitueix el `posts.json` del repositori.
4. Fes commit i push: els lectors veuran els canvis a `index.html`.

Per portar la còpia de treball a un altre navegador, fes **Exportar** i després **Importar**. **Restablir des de posts.json** descarta els canvis locals i torna al contingut publicat.

## Protegir l'administració amb nginx

`admin.html` s'ha de protegir al servidor perquè el navegador no pot amagar res de forma segura. Exemple amb Basic Auth (cal HTTPS):

```bash
sudo apt install apache2-utils
sudo htpasswd -c /etc/nginx/.htpasswd-blog elteunom
sudo chown root:www-data /etc/nginx/.htpasswd-blog
sudo chmod 640 /etc/nginx/.htpasswd-blog
```

```nginx
location = /admin.html {
    auth_basic "Administració";
    auth_basic_user_file /etc/nginx/.htpasswd-blog;
}
```

El fitxer `.htpasswd` no ha d'estar al repositori.

## Estructura

```
blog-roadtomyit/
├── index.html      (lector públic)
├── admin.html      (administració)
├── css/
│   └── style.css
├── js/
│   ├── app.js      (lògica de les dues pàgines)
│   └── markdown.js (utilitats i Markdown lleuger)
├── posts.json      (contingut publicat)
└── README.md
```

## Publicar a GitHub Pages

GitHub Pages no pot aplicar Basic Auth, així que `admin.html` quedaria públic en aquest cas. Per protegir-lo, cal un servidor propi amb nginx.

1. Puja el repositori a GitHub.
2. A **Settings → Pages**, selecciona la branca `main` i l'arrel (`/`).
3. El blog quedarà disponible a `https://<usuari>.github.io/blog-roadtomyit/`.
