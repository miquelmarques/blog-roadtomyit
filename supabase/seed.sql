-- Contingut inicial, migrat de posts.json i about.md. No sobreescriu res que ja existeixi.

insert into public.posts (id, title, date, tags, summary, content, status) values
  ('benvinguda', 'Benvinguts al meu diari', '2026-12-25', array['general'], 'Aquí aniré explicant el projecte, els dubtes i els aprenentatges del curs.', 'Aquest blog és el diari del meu projecte durant el curs. Hi penjaré cada avenç, els problemes que vagi trobant i com els resolc.

## Com funciona

- Les entrades publicades es llegeixen des de `posts.json`.
- Per escriure, ves a l''àrea d''administració i crea, edita o esborra entrades.
- Quan estiguin bé, exporta `posts.json` i puja''l al repositori.

```js
console.log("Road to MyIT, let''s go!");
```
', 'published'),
  ('exemple-1', 'Lorem ipsum dolor sit amet', '2026-12-20', array['docker', 'linux'], 'Consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.', 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

## Duis aute irure dolor

- Reprehenderit in voluptate velit esse cillum dolore.
- Excepteur sint occaecat cupidatat non proident.
- Sunt in culpa qui officia deserunt mollit anim.

Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt. Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet.

```bash
docker run -it --rm ubuntu:24.04 bash
```

Totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.', 'published'),
  ('exemple-2', 'Sed ut perspiciatis unde omnis', '2026-12-11', array['xarxes'], 'Iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam.', 'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.

### Nemo enim ipsam

Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit. Consectetur, adipisci velit, sed quia non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam quaerat voluptatem.

- Ut enim ad minima veniam, quis nostrum exercitationem.
- Quis autem vel eum iure reprehenderit qui in ea voluptate.
- At vero eos et accusamus et iusto odio dignissimos ducimus.

Més referències a [lorem ipsum](https://www.lipsum.com/) per si cal un enllaç d''exemple.', 'published'),
  ('exemple-3', 'Nemo enim ipsam voluptatem', '2026-11-28', array['javascript', 'projecte'], 'Quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores.', 'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt. **Neque porro quisquam** est, qui dolorem ipsum quia dolor sit amet.

Lorem ipsum dolor sit amet, *consectetur adipiscing elit*, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Utilitza `const` per a les variables que no canvien.

```js
const posts = ["lorem", "ipsum", "dolor"];
posts.forEach((p) => console.log(p));
```

Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.', 'published'),
  ('exemple-4', 'At vero eos et accusamus', '2026-11-14', array['general'], 'Et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti.', 'At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias excepturi sint occaecati cupiditate non provident.

## Similique sunt in culpa

Similique sunt in culpa qui officia deserunt mollitia animi, id est laborum et dolorum fuga. Et harum quidem rerum facilis est et expedita distinctio.

- Nam libero tempore, cum soluta nobis est eligendi.
- Optio cumque nihil impedit quo minus id quod maxime placeat.

Temporibus autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet ut et voluptates repudiandae sint et molestiae non recusandae.', 'published')
on conflict (id) do nothing;

insert into public.pages (slug, title, content) values
  ('sobre', 'Sobre mi', 'Hola! Soc **[el teu nom]**, [una frase sobre tu: què estudies o a què et dediques].

## Per què Road to MyIT

[Explica per què fas el curs i què vols aconseguir amb el blog: aprendre, documentar el projecte, compartir-ho…]

## Ara mateix

- **Curs**: [nom del curs i centre]
- **Projecte actual**: [què estàs construint]
- **Interessos**: [tecnologies, temes que t''agraden]

## Contacte

- **GitHub**: [GitHub](https://github.com/miquelmarques)
- **Correu**: [el teu correu, només si vols que sigui públic]
')
on conflict (slug) do nothing;
