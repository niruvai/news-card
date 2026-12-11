---
name: news-card
description: Turn a news article, link or pasted text into ready-to-post news photo cards (PNG) plus platform captions for Facebook, Instagram, X, Threads and LinkedIn, in any language, in each page's own saved design. Use when the user wants a news card, photo card, breaking-news graphic, quote card, social captions for a news story, or wants to set up or change the design for their news page or channel.
---

# News Card

Turns one news story into:

1. **Photo cards**: PNG images in square, portrait, story or landscape size, in three styles (`standard`, `breaking`, `quote`)
2. **Captions**: one per platform, in the story's language, saved to `captions.md`

Each news page or channel has a saved **profile** with its brand and design. The user is asked about the design once, and every later card uses it automatically.

All commands below run from this skill's folder (`<skill>`).

## Step 0: One-time install

```bash
cd <skill> && npm install
npx playwright install chromium   # skip if Chrome is installed; the renderer falls back to it
```

## Step 1: Which page is this for?

```bash
node scripts/profile.mjs list
```

- **One profile saved:** use it. Say which page you're using in one line.
- **Several saved:** if the user didn't name one, ask which page the card is for (list the names).
- **None saved, or the user names a new page:** run **Setup** below *before* making any card.
- If the user asks to change their design ("make it magazine style", "use a different font", "new logo"), update the profile with `profile.mjs set` and confirm what changed.

## Setup: ask about the design, then save it

Ask these in **at most two short messages**, in the user's language. Offer choices and suggest defaults, so the user can just say "default". Use a choice/question tool if you have one.

**Message 1: brand**
1. Page or channel name, plus any short or English name people use for it (saved as aliases)
2. Logo file (optional)
3. Social handle (optional)
4. Brand colors: main color and highlight color as hex. If the user doesn't know, read them from the logo or suggest a pair.
5. Main language, and the platform they post most on

**Message 2: design.** First render the previews and **show the images** to the user:

```bash
node scripts/preview.mjs themes  --lang <lang> --out themes-preview.png
node scripts/preview.mjs fonts   --lang <lang> --out fonts-preview.png
node scripts/preview.mjs layouts --lang <lang> --theme <their theme> --out layouts-preview.png   # after they pick a theme
```

Then ask:
6. **Theme:** `classic`, `minimal`, `ticker` (TV news), `magazine`, `block`, `cinematic`, `glass`, `neon`
7. **Font:** pick from the font preview, or name any font from fontsource.org (its id, e.g. `hind-siliguri`). The headline and body font can differ.
8. **Layout:** text `start` or `center` · logo in the `footer` or at the `top` · corners `square`, `soft` or `round` · footer bar `on` or `off`
9. **Default card style** (`breaking`, `standard`, `quote`) and sizes (`portrait`, `story`, `square`, `landscape`)
10. **Own design?** "Do you want something none of these show? Describe it or send a sample card you like."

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
