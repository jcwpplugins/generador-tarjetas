# Bundled fonts

The app self-hosts the 21 Google Fonts families requested in
`index.html` (Inter, Montserrat, Fredoka, Anton SC, Bowlby One, Bowlby One SC,
Cherry Bomb One, Chicle, Fruktur, Kavoon, Knewave, Londrina Solid, Luckiest Guy,
Rubik Spray Paint, Staatliches, Pacifico, Bellarina, Photograph Signature,
Amarillo, Charline and Crafting) plus Times New Roman as TTF files in `google/`.
Bellarina, Amarillo and Charline ship as OTF (`bellarina-400-normal.otf`,
`amarillo-400-normal.otf`, `charline-400-normal.otf`) because that is the cut
Google Fonts publishes.

Self-hosting is intentional:

- the browser preview uses the same glyphs and metrics that `pdf-lib` embeds in
  the PDF;
- export works offline, without a runtime request to `fonts.googleapis.com`;
- the `@font-face` rules in `src/styles.css` can map each family and weight
  exactly, including the real bold cuts.

The app also keeps the Google Fonts `<link>` from the design brief in
`index.html`; the local files are the source of truth for preview and PDF.

## Variants

Most display families only publish a regular weight. For those, the bold and
italic buttons are disabled in the UI and the PDF embeds the regular cut, so the
preview and the export never disagree. Real bold cuts are available for Inter,
Montserrat, Fredoka, Londrina Solid and Times New Roman; Times New Roman also
ships real italic and bold-italic cuts, and Fruktur includes a real italic.

The four Times New Roman cuts (`times-new-roman-400-normal.ttf`,
`times-new-roman-700-normal.ttf`, `times-new-roman-400-italic.ttf` and
`times-new-roman-700-italic.ttf`) come from the Windows system font set and are
not part of the Google Fonts download script; if you redistribute the app,
check that your Times New Roman licence covers bundling those files.

## Generated PDFs

The name is drawn as vector outlines taken from the same TTF the preview uses, so
no font program is embedded. pdf-lib corrupts the PDF for several families (Anton
SC, Pacifico, Inter) both when embedding the whole font and when subsetting it.
Outlines keep the export identical to the preview for all 22 families, at the cost
of non-selectable text.

## Regenerating

```bash
node scripts/download-google-fonts.mjs
```

The script downloads the TTF cuts from the Google Fonts CSS API. `Kavoon` is the
one exception: the CSS API file produced invalid glyph metrics in `pdf-lib`, so
`kavoon-400-normal.ttf` is taken from the `google/fonts` repository instead.
`bellarina-400-normal.otf`, `amarillo-400-normal.otf`,
`charline-400-normal.otf`, `crafting-400-normal.ttf` and
`photograph-signature-400-normal.ttf` were added by hand and are not produced by
the script; keep them when regenerating.

## Licences

`OFL.txt` contains the licence text and copyright notice for every family. The
majority are licensed under the SIL Open Font License 1.1; Luckiest Guy is
licensed under the Apache License 2.0. Both allow embedding and redistribution in
this application.
