# It's in the Filling!

Website for **It's in the Filling!**, a San Diego dessert shop: giant stuffed cookies, fudgy brownies and artisanal cheesecakes, baked fresh and sold in drops on [Hotplate](https://www.hotplate.com/itsinthefilling).

It's a static page with in-house ordering: customers build a box, pick pickup or delivery and a time window, and pay by card through Stripe Checkout. No build step and no npm dependencies.

```
index.html          the page
menu.json           what's for sale this drop: items, prices (cents), options, days, windows, delivery fee
api/checkout.js     Vercel serverless function that creates the Stripe Checkout Session
assets/order.css    ordering UI styles (shop, cart drawer, checkout steps)
assets/order.js     ordering UI logic (cart is saved in the browser)
assets/img/         dessert sticker images (transparent WebP)
assets/video/       kitchen reels (H.264 MP4, muted) and their poster frames
assets/favicon.svg
```

## Ordering and payments

1. **Set the menu.** Edit `menu.json`. Prices are in cents (`5500` = $55). Each drop has an `id`, its pickup/delivery `days` with time `windows`, and a delivery `fee`. Set `"open": false` to close ordering. The prices currently in the file are placeholders: copy the real ones from the Hotplate drop before launch.
2. **Turn on card payments.** In Stripe, copy your secret key (Developers → API keys). In Vercel → Project → Settings → Environment Variables, add `STRIPE_SECRET_KEY` with that value, then redeploy. Use a `sk_test_…` key first and pay with Stripe's test card `4242 4242 4242 4242`.
3. **See orders.** Every paid order shows up in the Stripe Dashboard → Payments, with the customer's name, phone, items, pickup or delivery time, address and notes in the payment's metadata. Stripe emails the customer a receipt.

Until `STRIPE_SECRET_KEY` is set, the Pay button shows a preview of the order instead of charging anyone.

The browser never decides the price: `api/checkout.js` re-reads `menu.json`, checks every item, option, quantity limit, day and window, and only then asks Stripe for a checkout page.

## Run it locally

For the page only, serve the folder (the Pay step shows the preview). For the payment function too, use `vercel dev`.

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
- **Order limits:** `maxPerOrder` caps how many of an item one order can include. Stripe doesn't track total stock for a drop, so watch the Dashboard and set `"open": false` when you sell out.
- **Seasonal copy:** the "Our Christmas drop is live!" bubble and the Dec 22–24 pickup note in the order section are dated. Update or remove them after the drop.
- **Images:** the dessert stickers are AI-generated stand-ins based on real menu items. Swap in real product photos (cut out on a transparent background) before launch.
- **Carousels:** the cookie and cheesecake carousels are defined in the `CAROUSELS` object near the bottom of `index.html`.
