#!/usr/bin/env python3
"""Validate the static homepage news and changelog data without dependencies."""

import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]


def iso_date(value, field):
    try:
        date.fromisoformat(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{field} must be an ISO date (YYYY-MM-DD)") from error


def main():
    news = json.loads((ROOT / "dist/data/home-news.json").read_text(encoding="utf-8"))
    changelog = json.loads((ROOT / "dist/data/site-changelog.json").read_text(encoding="utf-8"))
    assert news.get("schemaVersion") == 1 and isinstance(news.get("stories"), list)
    iso_date(news.get("lastSuccessfulUpdate"), "lastSuccessfulUpdate")
    story_ids, story_urls = set(), set()
    for index, story in enumerate(news["stories"]):
        prefix = f"stories[{index}]"
        for field in ("id", "headline", "category", "summary"):
            assert isinstance(story.get(field), str) and story[field].strip(), f"{prefix}.{field} is required"
        assert "forever" in story["headline"].lower() or "forever" in story["summary"].lower(), f"{prefix} must identify Forever"
        iso_date(story.get("publishedAt"), f"{prefix}.publishedAt")
        if story.get("updatedAt"):
            iso_date(story["updatedAt"], f"{prefix}.updatedAt")
        source = story.get("source", {})
        url = source.get("url", "")
        parsed = urlparse(url)
        assert parsed.scheme == "https" and parsed.hostname and parsed.hostname.endswith("blizzard.com"), f"{prefix} must link to official Blizzard HTTPS source"
        assert isinstance(source.get("label"), str) and source["label"].strip(), f"{prefix}.source.label is required"
        assert story["id"] not in story_ids, f"duplicate news ID: {story['id']}"
        assert url not in story_urls, f"duplicate news URL: {url}"
        story_ids.add(story["id"])
        story_urls.add(url)
        assert not re.search(r"\bretail\b|\bclassic\b", story["headline"], re.I), f"mixed WoW version in {prefix} headline"
    assert changelog.get("schemaVersion") == 1 and isinstance(changelog.get("entries"), list)
    for index, entry in enumerate(changelog["entries"]):
        prefix = f"entries[{index}]"
        for field in ("category", "title", "description"):
            assert isinstance(entry.get(field), str) and entry[field].strip(), f"{prefix}.{field} is required"
        iso_date(entry.get("date"), f"{prefix}.date")
    print(f"Validated {len(news['stories'])} news stories and {len(changelog['entries'])} changelog entries.")


if __name__ == "__main__":
    main()
