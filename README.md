# 📰 news-card

**Paste a news link. Get ready-to-post photo cards and captions in any language.**

An agent skill for Claude Code, Codex, OpenCode and other coding agents. It reads a story, pulls out only the facts the source states, and renders clean news cards plus captions for Facebook, Instagram, X, Threads and LinkedIn.

<p>
  <img src="docs/en-breaking-square.png" width="24%">
  <img src="docs/bn-standard-portrait.png" width="19.5%">
  <img src="docs/ar-quote-square.png" width="24%">
  <img src="docs/hi-breaking-story.png" width="13.5%">
</p>

> English · বাংলা · العربية · हिन्दी · اردو · Español · 中文 · and more. Right-to-left layouts flip automatically.

## Why

Small newsrooms and news pages publish dozens of cards a day by hand in Canva or Photoshop. This skill gets that down to one sentence:

```
> make cards for https://example.com/news/flood-story
```

You get:

- `cards/*.png`: square, portrait (4:5), story (9:16) and landscape (16:9)
- `captions.md`: one caption per platform, in the story's language

## 8 themes, your brand

Each page or channel saves its own profile (brand, theme, font, layout), so every card it makes looks like *its* cards.

<img src="docs/themes.png" width="100%">

No setup up front: paste a link and you get a card right away. Want your own look? Send your logo and the skill reads your brand colors from it, or say "show themes" to pick a theme, font and layout from live previews. It's saved per page, so you only do this once. Run several pages? Each one gets its own profile.

Want something none of the themes show? Describe it or send a sample card. The skill writes custom CSS, or a whole template, just for your page.

## Features

- **Zero setup:** first card right away, language detected from the story
- **Brand colors from your logo:** no hex codes needed
- **Saved page profiles:** brand + design per page/channel (`~/.news-card/profiles`)
- **8 themes:** classic, minimal, ticker (TV news), magazine, block, cinematic, glass, neon
- **Any font** from [fontsource.org](https://fontsource.org), installed automatically, e.g. Hind Siliguri, Baloo Da 2, Cairo, Playfair Display
- **Layout options:** alignment, logo position, corner style, footer on/off
- **Your own design:** custom CSS or a full template per page
- **3 styles:** `breaking`, `standard`, `quote`
- **4 sizes:** 1080×1080, 1080×1350, 1080×1920, 1200×675
- **Any script:** bundled Noto fonts render Bangla, Devanagari, Arabic and Latin correctly, offline
- **Auto-fit headlines** that shrink until they fit and never get cut off
- **Your brand:** logo, colors and handle from one `brand.json`
- **Fact-safe by design:** the skill uses only what the source says, always shows the source on the card, and flags serious unverified claims
- **Auto photo:** grabs the source article's main photo and credits it on the card (`Photo: <site>`), or uses your own photo

## Install

**Claude Code**

```bash
git clone https://github.com/niruvai/news-card
cp -r news-card/skills/news-card ~/.claude/skills/
cd ~/.claude/skills/news-card && npm install && npx playwright install chromium
```

Start a new session and ask: *"make a breaking news card for this link …"*. You get a card immediately. Send your logo any time to switch to your brand.

**Other agents** (Codex, OpenCode, Pi): copy `skills/news-card` into your agent's skills folder and run the same `npm install`.

**Without an agent**, you can call the scripts directly:

```bash
cd skills/news-card
node scripts/preview.mjs themes --lang bn            # see all themes in your language
node scripts/profile.mjs save my-page.json           # save a page profile
node scripts/render.mjs cards.json --profile "My Page"
```

Requires Node 18+.

## Card JSON

```json
{
  "style": "breaking",
  "size": "portrait",
  "lang": "en",
  "kicker": "BREAKING",
  "headline": "Heavy rain floods *three districts*",
  "subhead": "Officials say water levels are still rising",
  "source_url": "https://example.com/news/flood",
  "source": "Source: Reuters",
  "date": "12 Dec 2026"
}
```

Wrap words in `*asterisks*` to highlight them. Full field list: [`skills/news-card/SKILL.md`](skills/news-card/SKILL.md).

## Roadmap

- [ ] More themes, especially regional TV-channel styles (send yours!)
- [ ] More styles: live score, death toll counter, election result, weather alert
- [ ] Carousel (multi-slide) cards
- [ ] Auto-generated alt text
- [ ] Direct posting through Buffer and Meta APIs

PRs welcome: new themes (one CSS block in `templates/card.html`), new styles, and testing in your language.

## About photo rights

News photos are usually owned by the publisher or agency. news-card always credits the source, but a credit is not a license. Check that your use is allowed where you publish, or use your own photo (`"image": "my-photo.jpg"`), or turn auto-download off with `"source_photo": false`.

## License

**Free to use, not for sale.** You can use news-card for free, at home or at work, read and change the code, and share it for free. Bug reports, ideas and pull requests are welcome. Selling news-card, or anything built mainly on it, is not allowed without written permission from the author: that is copyright infringement and may lead to legal action. See [LICENSE](LICENSE) (MIT + Commons Clause).
