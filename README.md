# Road to MyIT · Blog

Blog estàtic (HTML, CSS i JavaScript sense dependències) per anar explicant el meu projecte durant el curs.

## Funcionalitats

- Llista d'entrades amb cerca per text i filtre per etiquetes.
- Vista individual de cada entrada.
- Crear, editar i eliminar entrades des del navegador.
- Markdown senzill: títols, negreta, cursiva, codi, enllaços i llistes.
- Exportar i importar les entrades en JSON (`posts.json`).

## Com s'utilitza

1. Obre `index.html` al navegador (o fes servir un servidor local, per exemple `python3 -m http.server`).
2. Crea una entrada amb **+ Nova entrada**.
3. Per guardar una còpia al repositori, fes **Exportar entrades** i desa el fitxer com a `posts.json` a l'arrel del projecte.
4. En un altre navegador o ordinador, fes **Importar entrades** i selecciona aquest fitxer.

Les entrades es guarden al `localStorage` del navegador. Si n'esborres les dades, recupera-les amb el fitxer exportat.

## Estructura

```
blog-roadtomyit/
├── index.html
├── css/
│   └── style.css
├── js/
│   └── app.js
├── posts.json      (opcional: còpia de seguretat de les entrades)
└── README.md
```

## Publicar a GitHub Pages

1. Puja el repositori a GitHub.
2. A **Settings → Pages**, selecciona la branca `main` i l'arrel (`/`).
3. El blog quedarà disponible a `https://<usuari>.github.io/blog-roadtomyit/`.
