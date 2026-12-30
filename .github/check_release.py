"""Standalone release check used by project workflows and the Pages collector."""

import argparse
import datetime
import os
import re
from pathlib import Path

# Each repository publishes the other language alongside its default changelog.
ENGLISH_DEFAULT = {
    "HA-Zeitarchiv",
    "HA-Housekeeper",
    "HA-Enocean-Eltako",
    "HA-TPLink_Switch",
    "HA-Device-Proxy",
}
SECTIONS = {
    "neu": "new",
    "new": "new",
    "geändert": "changed",
    "changed": "changed",
    "behoben": "fixed",
    "korrigiert": "fixed",
    "fixed": "fixed",
    "wichtig": "important",
    "important": "important",
}


def changelog_paths(repo):
    if repo == "HA-Apps":
        return {"de": "zeitarchiv/CHANGELOG.de.md", "en": "zeitarchiv/CHANGELOG.md"}
    prefix = "device_proxy/" if repo == "HA-Device-Proxy" else ""
    default = prefix + "CHANGELOG.md"
    if repo in ENGLISH_DEFAULT:
        return {"de": prefix + "CHANGELOG.de.md", "en": default}
    return {"de": default, "en": prefix + "CHANGELOG.en.md"}


def version_section(markdown, tag):
    version = re.escape(tag.removeprefix("v"))
    matches = re.findall(r"(?ms)^## +v?" + version + r"(?=\s|$)[^\n]*\n(.*?)(?=^## +|\Z)", markdown)
    return matches[0] if len(matches) == 1 else ""


def bullets(markdown):
    """Match complete bullets by section, position and nesting. Never cut a sentence."""
    section = ""
    rows = []
    for line in markdown.splitlines():
        heading = re.fullmatch(r"#{3,4}\s+(.+)|\*\*(.+)\*\*", line.strip())
        if heading:
            label = next(value for value in heading.groups() if value)
            section = SECTIONS.get(label.strip(" ⚠️:").casefold(), "")
            continue
        item = re.match(r"^( *)[-*] +(.+)", line)
        if item:
            rows.append((section, len(item[1]), item[2]))
        elif line.strip() and rows and line.startswith(" "):
            key, depth, text = rows[-1]
            rows[-1] = (key, depth, text + " " + line.strip())
    return rows


def plain(text):
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    return " ".join(text.replace("**", "").replace("`", "").split())


def select_excerpts(body, sections):
    de, en = (bullets(sections[lang]) for lang in ("de", "en"))
    if not de or [(s, d) for s, d, _ in de] != [(s, d) for s, d, _ in en]:
        return None
    source = {plain(row[2]) for row in bullets(body)}
    for index, (left, right) in enumerate(zip(de, en, strict=True)):
        if not left[0]:
            continue
        if index + 1 < len(de) and de[index + 1][1] > left[1]:
            continue
        german, english = plain(left[2]), plain(right[2])
        if german not in source and english not in source:
            continue
        if max(len(german), len(english)) > 320:
            # Only shorten parallel paragraphs at a shared sentence boundary.
            sentences = [re.split(r"(?<=[.!?]) +(?=[A-ZÄÖÜ])", text) for text in (german, english)]
            if len(sentences[0]) != len(sentences[1]) or len(sentences[0]) < 2:
                continue
            # Keep the largest complete shared prefix, including any conditions.
            count = len(sentences[0])
            while count and any(len(" ".join(parts[:count])) > 320 for parts in sentences):
                count -= 1
            german, english = (" ".join(parts[:count]) for parts in sentences)
        if german.casefold() == english.casefold() or re.findall(r"\d+", german) != re.findall(
            r"\d+", english
        ):
            continue
        if any(
            not 45 <= len(text) <= 320
            or re.search(r"[<>]|https?://|\[|\]|\*\*", text)
            or re.match(r"(?i)^(auch|also|dazu|damit|this|that|it|sie|diese[rs]?|es)\b", text)
            for text in (german, english)
        ):
            continue
        if left[1] and index and de[index - 1][1] < left[1]:
            headings = [
                re.match(r"^\*\*(.+?)\*\*", row[2]) for row in (de[index - 1], en[index - 1])
            ]
            labels = [
                heading[1].removeprefix("Panel: ").rstrip(":") if heading else ""
                for heading in headings
            ]
            if (
                all(
                    label and len(label) <= 55 and not re.search(r"[.!?()]", label)
                    for label in labels
                )
                and ":" not in german
                and ":" not in english
            ):
                labels = [label.rstrip(":") for label in labels]
                german = labels[0] + ": " + german
                english = labels[1] + ": " + english
        if max(len(german), len(english)) > 320:
            continue
        return {"de": german, "en": english}
    return None


def app_story(version, documents):
    """Use only the matching, dated Highlights sections in both app changelogs."""
    story = {
        "id": "zeitarchiv-app-" + version.replace(".", "-"),
        "version": version,
        "project": "zeitarchiv",
        "component": "app",
        "path": "projects/zeitarchiv.html",
    }
    dates = set()
    for lang, heading in [("de", "Das Wichtigste"), ("en", "Highlights")]:
        document = documents[lang]
        section = version_section(document, version)
        date = re.search(
            rf"(?m)^## +v?{re.escape(version)} +[-–] +(\d{{4}}-\d{{2}}-\d{{2}}) *$",
            document,
        )
        highlights = re.search(rf"(?ms)^### +{heading} *\n(.*?)(?=^### |\Z)", section)
        if not date or not highlights:
            raise ValueError(f"{lang}: missing dated {heading} section for {version}")
        dates.add(datetime.date.fromisoformat(date[1]))
        bullets = [plain(line[2:]) for line in highlights[1].splitlines() if line.startswith("- ")]
        if not bullets or not 15 <= len(bullets[0]) <= 320:
            raise ValueError(f"{lang}: missing or invalid first highlight for {version}")
        story[lang] = [f"Zeitarchiv App {version}", bullets[0]]
    if len(dates) != 1 or story["de"][1].casefold() == story["en"][1].casefold():
        raise ValueError("App changelog dates or languages do not match")
    story["published"] = dates.pop().isoformat() + "T00:00:00Z"
    return story


def check(repo, version, notes=None):
    if re.fullmatch(r"\d+\.\d+\.\d+-[A-Za-z0-9.-]+", version):
        print("Prerelease: skipped by the public news feed.")
        return
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError(f"Invalid release version: {version}")
    documents = {
        lang: Path(path).read_text(encoding="utf-8") for lang, path in changelog_paths(repo).items()
    }
    if repo == "HA-Apps":
        config = Path("zeitarchiv/config.yaml").read_text()
        match = re.search(r"""(?m)^version:\s*["']?([^\s"']+)""", config)
        if not match or match[1] != version:
            raise ValueError("zeitarchiv/VERSION and config.yaml differ")
        story = app_story(version, documents)
        pair = {lang: story[lang][1] for lang in ("de", "en")}
    else:
        sections = {lang: version_section(doc, version) for lang, doc in documents.items()}
        for lang, section in sections.items():
            if not section:
                raise ValueError(f"{lang}: missing or duplicate section for {version}")
        body = notes if notes is not None else sections["de"] + "\n" + sections["en"]
        pair = select_excerpts(body, sections)
        if not pair:
            raise ValueError(
                "No matching DE/EN excerpt. Check section names, bullet order, "
                "nesting, numbers, length (45–320) and the final GitHub notes."
            )
    for lang, excerpt in pair.items():
        print(f"{lang}: {excerpt}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("version")
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY", "").split("/")[-1])
    parser.add_argument("--notes", type=Path)
    args = parser.parse_args()
    try:
        check(
            args.repo,
            args.version.removeprefix("v"),
            args.notes.read_text() if args.notes else None,
        )
    except (OSError, ValueError) as error:
        parser.error(str(error))
