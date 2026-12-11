---
name: news-card
description: Turn a news article, link or pasted text into ready-to-post news photo cards (PNG) plus platform captions for Facebook, Instagram, X, Threads and LinkedIn, in any language, in each page's own saved design. Use when the user wants a news card, photo card, breaking-news graphic, quote card, social captions for a news story, or wants to set up or change the design for their news page or channel.
---

# News Card

Turns one news story into:

1. **Photo cards**: PNG images in square, portrait, story or landscape size, in three styles (`standard`, `breaking`, `quote`)
2. **Captions**: one per platform, in the story's language, saved to `captions.md`

Each news page or channel can save a **profile** with its brand and design. **Never make the user answer questions before their first card.** Make the card first with good defaults, then offer to personalize.

All commands below run from this skill's folder (`<skill>`).

## Step 0: One-time install

```bash
cd <skill> && npm install
npx playwright install chromium   # skip if Chrome is installed; the renderer falls back to it
```

## Step 1: Which page is this for? (no questions up front)

```bash
node scripts/profile.mjs list
```

- **The user named a page that has a profile, or only one profile exists:** use it. Say which page in one line.
- **Several profiles and none named:** use the most recently updated one and say so in one line ("Made for Diganta 24, tell me if it's for another page"). Don't stop to ask.
- **No profile yet, or a new page name:** **don't ask anything yet.** Make the card right away with the defaults (`classic` theme, language detected from the story, the page name on the card if the user gave one). After delivering it, add **one short line** in the user's language, for example:
  > Send your page name and logo and I'll make every card in your page's style. Say "show themes" to see other designs.

  Then stop. If the user ignores the offer, don't repeat it in this conversation.

## Personalizing (only when the user asks or answers the offer)

Ask **only for what's missing**, and accept whatever the user gives:

- **Logo only:** save it. The colors are read from the logo automatically, so don't ask for colors.
- **Name and handle:** save them.
- **"Show themes" / "change the design":** render the previews, **show the images**, and let them pick:

```bash
node scripts/preview.mjs themes  --lang <lang> --out themes-preview.png
node scripts/preview.mjs fonts   --lang <lang> --out fonts-preview.png
node scripts/preview.mjs layouts --lang <lang> --theme <theme> --out layouts-preview.png
```

The options: **theme** (`classic`, `minimal`, `ticker`, `magazine`, `block`, `cinematic`, `glass`, `neon`), **font** (from the preview, or any fontsource.org id; headline and body can differ), **layout** (text `start`/`center`, logo `footer`/`top`, corners `square`/`soft`/`round`, footer `on`/`off`), default **style** and **sizes**. Never walk through this list as a questionnaire. Offer the previews and let the user say what they want changed.

After any change, re-render the last card in the new design so the user sees the result right away.

### If the user wants their own design

- **Changes on top of a theme** (different footer, a stripe, a frame, other spacing): write a `custom.css` that overrides the theme. The class names and CSS variables are listed at the top of `templates/card.html`. Pick the closest theme as the base.
- **A fully different layout:** copy `templates/card.html` to `template.html` and change it. Keep the `<!--FONTS-->` and `<!--CARD-->` markers and the `fitText` script.
- If they sent a sample image, match its layout, colors, type weight and spacing, but don't copy another outlet's logo or name.
- Render one test card, show it, and adjust until they're happy. Then save it.

### Save the profile

Write `profile.json` (paths are relative to this file), then save it:

```json
{
  "name": "Diganta 24",
  "aliases": ["দিগন্ত ২৪", "diganta24"],
  "language": "bn",
  "platform": "facebook",
  "brand": { "name": "দিগন্ত ২৪", "logo": "logo.png", "handle": "@diganta24", "primary": "#0b6e4f", "accent": "#ffcc00" },
  "design": {
    "theme": "ticker",
    "font": { "headline": "hind-siliguri", "body": "hind-siliguri" },
    "layout": { "align": "start", "logo": "top", "corners": "square", "footer": "on" },
    "default_style": "breaking",
    "default_sizes": ["portrait", "story"]
  },
  "custom_css": "custom.css"
}
```

Only `name` is required. Leave out `primary`/`accent` when there's a logo: they're read from it.

```bash
node scripts/profile.mjs save profile.json
```

Profiles live in `~/.news-card/profiles/<page>/` (the logo and CSS are copied there). They persist across sessions and projects.

Change one setting later:

```bash
node scripts/profile.mjs set "Diganta 24" design.theme magazine
node scripts/profile.mjs set "Diganta 24" brand.logo new-logo.png
node scripts/profile.mjs show "Diganta 24"
```

## Step 2: Get the story and check it

- If given a URL, fetch it. If given text, use the text.
- Use only what the source says: who, what, where, when, numbers, and who said it.
- **Never invent or round facts, numbers, quotes or names.** If something isn't in the source, leave it out.
- If the source is a single unverified social post, or the claim is serious (a death, an arrest, an accusation), tell the user before making the card and suggest they confirm it with a second source.
- Quote cards use the speaker's exact words, translated faithfully when needed. Say in your reply when a quote is translated.

## Step 3: Photo

By default the card uses the source article's own main photo. Put the article link in `source_url` and the renderer downloads it (og:image, then the first large image) and adds a `Photo: <site name>` credit. If the user gives their own photo, use that instead. With no usable photo, the card uses a clean generated background. `"source_photo": false` turns auto-download off.

## Step 4: Write the card text

- **Headline:** 6–14 words, active voice, the single most important fact. Wrap 1–3 key words in `*asterisks*` to highlight them.
- **Kicker:** 1–2 words (`BREAKING`, `WORLD`, or the local equivalent such as `ব্রেকিং`, `খেলা`, `عاجل`).
- **Subhead:** optional, up to 18 words, adding one new fact. Don't repeat the headline.
- **Source:** always include it, e.g. `Source: Reuters` / `সূত্র: প্রথম আলো`.
- **Date:** in the card's language and local format.
- No clickbait, no ALL CAPS sentences, no emoji in the headline.

## Step 5: Render

Write a cards JSON with one card per size from the profile's `default_sizes`. Style, language, theme, font and brand come from the profile automatically.

```json
[
  { "size": "portrait", "kicker": "ব্রেকিং", "headline": "ভারী বৃষ্টিতে *তিন জেলা* প্লাবিত",
    "subhead": "নদীর পানি এখনও বাড়ছে", "source_url": "https://…", "source": "সূত্র: …",
    "date": "১২ ডিসেম্বর ২০২৬", "out": "cards/flood-portrait.png" },
  { "size": "story", "kicker": "ব্রেকিং", "headline": "ভারী বৃষ্টিতে *তিন জেলা* প্লাবিত",
    "source_url": "https://…", "source": "সূত্র: …", "out": "cards/flood-story.png" }
]
```

```bash
node scripts/render.mjs cards.json --profile "Diganta 24"
```

Per-card overrides: `style`, `theme`, `font`, `design.layout`, `brand`, `image`, `photo_credit`, `lang`, `custom_css`.

| Field | Values |
|---|---|
| `style` | `standard`, `breaking`, `quote` (quote uses `quote`, `speaker`, `speaker_role`, `speaker_image`) |
| `size` | `square` 1080×1080, `portrait` 1080×1350, `story` 1080×1920, `landscape` 1200×675 |
| `source_url` | the article link; its main photo is downloaded and credited |
| `image` | local path or URL; `"source"` forces the article photo |

If the output says `overflow: true`, shorten the headline or subhead and render again.

## Step 6: Look before delivering

Open each PNG and check it: text is readable, nothing is cut off, the highlight is on the right words, the source and photo credit are visible, and the photo matches the story (not an ad or a logo).

## Step 7: Captions

Write `captions.md` in the card's language. Put the profile's main platform first.

- **Facebook:** 2–4 sentences with the key facts, the source, and 2–3 hashtags
- **Instagram:** a hook line, 2–3 sentences, then 5–10 relevant hashtags
- **X:** 280 characters or fewer, including the source
- **Threads:** 1–2 conversational sentences
- **LinkedIn:** only for business, tech or policy stories; 3–5 sentences

Same fact rules as the card.

## Output

Give the user the PNG files and `captions.md`. Say in one line which size goes where (portrait → Facebook/Instagram feed, story → Stories/Reels).
