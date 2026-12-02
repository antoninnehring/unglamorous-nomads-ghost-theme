# The Unglamorous Nomads: Ghost theme

Custom Ghost theme (`globule-ultimate`) for [unglamorousnomads.com](https://unglamorousnomads.com), an independent French magazine of true travel stories. My partner and I run it from the truck we live in. She writes and edits; I designed the site and wrote this theme.

The site publishes short pieces ("brèves", sorted by mood), essays, guides, books and audio. Readers are anonymous visitors, free members, or paying members ("Explorateurs").

This repository contains the theme only. The site's content, photos, servers and companion services are not here.

## What I designed and built

Everything below is visible in the code.

- **Design tokens and a living style guide.** Colours, type scale, spacing, radii and the four brèves mood palettes live in `assets/css/vars.css`. `design-system.hbs` renders them with the real theme classes, so the style guide cannot drift from the site. Text colours were checked against WCAG AA; the comments in `vars.css` record the contrast ratios behind some choices.
- **Light and dark themes.** Dark mode follows the visitor's local time (20:00 to 07:00) and a toggle overrides it (`themeToggle.js`). The first paint is handled inline in `default.hbs` to avoid a flash.
- **"Printed" look.** Photos are treated as if printed in one ink. `dither.js` (about 950 lines) draws halftone dot edges on the hero, nav, footer, cards and paywall, builds one-ink photo layers, and picks the right image size per slot. Depth effects on feature photos use layered plates.
- **French typography enforced at display.** `frenchSpacing.js` rewrites straight quotes into « guillemets », converts three dots to an ellipsis, and puts a narrow no-break space before `? ! : ;`. It runs on the rendered page, never inside code or forms, so posts keep whatever the editor typed.
- **Article hero logic.** The hero photo fades into the text and stops where the dot fade turns to solid paper, so landscape photos fit the width. The title is auto-fitted to the largest size that fits (`heroTitle.js` plus an inline fit in `post.hbs`). Two internal tags, `#photo-bas` and `#photo-haut`, slide the photo when its subject ends up behind the title.
- **Homepage hero.** Layered parallax (`heroParallax.js`) and a rotating "Des histoires …" line (`heroRotator.js`) that only animate opacity and transform.
- **Ghost editor cards restyled on brand.** Header, callout, signup, button and other cards in `assets/css/ghost/cards.css` and `content.css`. Ghost renders the signup card hidden and waits for Portal to reveal it; the theme forces it visible for logged-out readers so it does not vanish when Portal is slow or blocked.
- **Reader features written from scratch.** Own search over the Content API (`search.js`), "read" marks based on real reading time and scroll depth (`readMarks.js`), a reading list stored locally with optional cross-device sync (`readlist.js`), an in-browser EPUB reader and download (`ereader.js`), 3D books with three.js loaded only where a book is shown (`book3d.js`), PWA install and push opt-in (`pwa.js`, `sw.js`).
- **Landing and welcome pages.** Campaign templates (`custom-campagne.hbs`, `custom-embarquement.hbs`, `custom-bienvenue*.hbs`) that a non-developer can drive from the Ghost editor.
- **Performance and accessibility habits.** Self-hosted variable fonts (no Google request), responsive `srcset`, reduced-motion checks, and a separate bundle for three.js.

## Stack

Ghost 5+ (Handlebars templates), plain CSS split by component (PostCSS with `postcss-import` and `postcss-preset-env`), vanilla JavaScript modules, Rollup for the build, three.js for the book renders. No framework.

## Run it locally

1. Install Ghost locally (`npm i -g ghost-cli`, then `ghost install local`).
2. Clone this repo into `content/themes/globule-ultimate`.
3. In the theme folder: `npm install` then `npm run build` (use `npm run dev` for watch mode). The build writes `assets/built/`, which is not committed.
4. In Ghost Admin, Design, activate `globule-ultimate`.
5. Optional checks: `npm test` runs `gscan`. `npm run zip` makes an uploadable zip.

The theme expects some content conventions of the real site: tags such as `breves`, `essais`, `guides`, `livres`, `podcast`, and a few internal tags starting with `#`. Without them some homepage blocks stay empty.

## Not included

- **Photos.** The homepage hero images (`assets/images/*-print*.avif`), the 404 images (`404-photo.jpg`, `404-figure.webp`) and an explainer photo are personal photographs and were removed. Those templates still reference the files; drop in your own images with the same names to see the full effect.
- **Companion services.** Several features call a small backend that lives outside this repo (`/notifications/api/...`: follows, push subscriptions, Kindle delivery, instant sign-up, reading-list sync). The theme code is here; the services are not.
- **Site settings and keys.** No keys are stored in the theme. The Content API key used by search comes from the one Ghost's Portal already puts on the page.

## Fonts

Plus Jakarta Sans, Oswald and Instrument Serif, all under the SIL Open Font License 1.1, self-hosted as woff2 (latin and latin-ext subsets). If you swap in a paid typeface, add its files to `assets/fonts/` and update `assets/css/fonts.css` and the font tokens in `assets/css/vars.css`.

## Language

The interface and comments are a mix of French (the product's language) and English. Template copy is French by design.

## Licence

MIT for my code, see `LICENSE` (third-party parts are listed there).
