# Homepage news maintenance

Blizzard’s [official news listing](https://worldofwarcraft.blizzard.com/en-us/News?page=1) mixes WoW products, and I could not confirm a documented public machine-readable feed dedicated to WoW: Forever. A [community reverse-engineered endpoint](https://vildravn.eu/posts/wow-forever-news-api/) has been described, but it is undocumented and is not treated as a dependable or permitted automation contract here. The homepage therefore uses a manually curated local file; no scheduled refresh is configured.

## Updating `dist/data/home-news.json`

1. Review Blizzard’s official WoW: Forever news pages and confirm that each article is specifically about Forever. Do not copy general World of Warcraft news that concerns Retail, Classic, or another version.
2. Read the article itself before writing a short factual summary. Do not infer patch details from a headline. Keep the summary concise and link directly to the Blizzard article.
3. Add a stable `id` (prefer the Blizzard article ID), ISO `publishedAt`, and ISO `updatedAt` when an update date is known. Keep those dates distinct when they differ.
4. Set a clear category and add `affectedClass` only when the source explicitly names one.
5. Deduplicate by article ID and canonical URL, sort newest first, and update `lastSuccessfulUpdate` to the date the source list was last reviewed. The homepage shows at most five entries; the local news archive can show the full curated list.
6. Run `python3 tools/validate_home_data.py` and the relevant Node tests before publishing the edit.

The website changelog is maintained separately in `dist/data/site-changelog.json`. Add only changes that are implemented and visible in the public site. Do not include internal issue details, private repository information, or unpublished plans.
