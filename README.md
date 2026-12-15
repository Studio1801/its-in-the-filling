# It's in the Filling!

Website for **It's in the Filling!**, a San Diego dessert shop: giant stuffed cookies, fudgy brownies and artisanal cheesecakes, baked fresh and sold in drops on [Hotplate](https://www.hotplate.com/itsinthefilling).

It's a single static page with no build step and no dependencies.

```
index.html          the whole page (styles and a little vanilla JS inline)
assets/img/         dessert sticker images (transparent WebP)
assets/video/       kitchen reels (H.264 MP4, muted) and their poster frames
assets/favicon.svg
```

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
# or
python3 -m http.server 8000
```

## Deploy

Any static host works. On Vercel, import this repo with the framework preset set to **Other** and no build command; the output directory is the repo root.

## Editing notes

- **Colors:** hero pink `#FFB9D3`, berry `#6E0B3E`, hot pink `#E33C8C`/`#EC4899`, cream `#FBE6DF`.
- **Fonts:** Gluten (display) and Grandstander (body), loaded from Google Fonts.
- **Seasonal copy:** the "Our Christmas drop is live!" bubble and the Dec 22–24 pickup note in the order section are dated. Update or remove them after the drop.
- **Images:** the dessert stickers are AI-generated stand-ins based on real menu items. Swap in real product photos (cut out on a transparent background) before launch.
- **Carousels:** the cookie and cheesecake carousels are defined in the `CAROUSELS` object near the bottom of `index.html`.
