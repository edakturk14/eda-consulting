import json
import subprocess
import struct
import unittest
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VOID_ELEMENTS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}


class Element:
    def __init__(self, tag, attributes, parent=None):
        self.tag = tag
        self.attributes = dict(attributes)
        self.parent = parent
        self.text = ""

    def has_class(self, name):
        return name in self.attributes.get("class", "").split()

    def inside(self, ancestor):
        node = self.parent
        while node:
            if node is ancestor:
                return True
            node = node.parent
        return False


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.elements = []
        self.stack = []
        self.errors = []
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        element = Element(tag, attributes, self.stack[-1] if self.stack else None)
        self.elements.append(element)
        if tag not in VOID_ELEMENTS:
            self.stack.append(element)

    def handle_startendtag(self, tag, attributes):
        self.handle_starttag(tag, attributes)
        if tag not in VOID_ELEMENTS:
            self.handle_endtag(tag)

    def handle_data(self, data):
        for element in self.stack:
            element.text += data

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1].tag != tag:
            self.errors.append(f"Unexpected closing tag: {tag}")
        else:
            self.stack.pop()

    def by_id(self, name):
        return next(e for e in self.elements if e.attributes.get("id") == name)


def webp_dimensions(path):
    data = path.read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError(f"Not a WebP: {path}")
    if data[12:16] == b"VP8X":
        return int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1
    if data[12:16] == b"VP8 ":
        width, height = struct.unpack("<HH", data[26:30])
        return width & 0x3FFF, height & 0x3FFF
    raise ValueError(f"Unexpected WebP encoding: {path}")


class ContentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = {name: Page((ROOT / name / "index.html").read_text()) for name in ("work", "writing")}
        cls.home = Page((ROOT / "index.html").read_text())
        cls.services = Page((ROOT / "work-with-us/index.html").read_text())
        cls.docs = Page((ROOT / "work/docs-readiness/index.html").read_text())
        brief = Page((ROOT / "work/release-brief/index.html").read_text())
        cls.all_pages = [cls.home, cls.services, cls.docs, brief, *cls.pages.values()]
        data = subprocess.check_output(["node", "--input-type=module", "-e", "import {items} from './content/gallery.mjs'; import {services} from './content/services.mjs'; console.log(JSON.stringify({items, services}))"], cwd=ROOT, text=True)
        cls.items = json.loads(data)["items"]
        cls.offers = json.loads(data)["services"]

    def test_balanced_markup_and_unique_ids(self):
        for page in self.all_pages:
            self.assertEqual(page.errors, [])
            self.assertEqual(page.stack, [])
            ids = [e.attributes["id"] for e in page.elements if "id" in e.attributes]
            self.assertEqual(len(ids), len(set(ids)))

            for element in page.elements:
                for attr in ("aria-labelledby", "aria-controls", "aria-describedby", "for"):
                    for target in element.attributes.get(attr, "").split():
                        self.assertIn(target, ids, f"Broken {attr} reference on {element.tag}: {target}")

    def test_about_owns_founder_bio_and_team_logos(self):
        about = self.home.by_id("about")
        self.assertEqual(about.tag, "section")
        self.assertEqual(about.attributes["aria-labelledby"], "about-heading")
        for name, tag, label in [("about-heading", "h2", "About"), ("about-teams-title", "h3", "Worked with")]:
            heading = self.home.by_id(name)
            self.assertTrue(heading.inside(about))
            self.assertEqual((heading.tag, heading.text.strip()), (tag, label))
        self.assertIn("I’m the founder of Push to Prod Studio.", about.text)
        self.assertIn("I’ve led developer documentation, taught technical workshops, built education programs, and helped launch products.", about.text)
        teams = next(e for e in self.home.elements if e.has_class("history-logos"))
        self.assertTrue(teams.inside(about))
        self.assertEqual(teams.attributes["aria-labelledby"], "about-teams-title")
        logos = [e for e in self.home.elements if e.has_class("history-wordmark")]
        self.assertTrue(all(e.tag == "img" and e.inside(teams) for e in logos))
        self.assertEqual([e.attributes["alt"] for e in logos], ["Hyperlane", "BuidlGuidl", "Ethereum Foundation", "World Bank Group", "Cisco"])

    def test_home_disclosures_match_services_content_and_order(self):
        offers = self.home.by_id("how-we-can-help")
        heading = self.home.by_id("help-title")
        self.assertTrue(heading.inside(offers))
        self.assertEqual(heading.text.strip(), "Where we can help.")
        view_all, = [e for e in self.home.elements if e.tag == "a" and e.inside(offers)]
        self.assertEqual(view_all.attributes["href"], "/work-with-us/")
        self.assertEqual(view_all.text.strip(), "View all services")
        cards = [e for e in self.services.elements if e.has_class("service-card")]
        disclosures = [e for e in self.home.elements if e.tag == "details" and e.inside(offers)]
        self.assertEqual([e.attributes["id"] for e in cards], [s["id"] for s in self.offers])
        self.assertEqual([s["id"] for s in self.offers], ["technical-content", "product-communications", "developer-experience", "community-growth"])
        self.assertEqual(len(disclosures), 4)
        for index, (service, disclosure) in enumerate(zip(self.offers, disclosures)):
            summary, = [e for e in self.home.elements if e.tag == "summary" and e.parent is disclosure]
            self.assertEqual(summary.text.strip(), service["homeLabel"])
            self.assertEqual("open" in disclosure.attributes, index == 0)
            paragraphs = [e.text for e in self.home.elements if e.tag == "p" and e.inside(disclosure)]
            self.assertEqual(paragraphs, [service["description"]])
            examples = [e.text for e in self.home.elements if e.tag == "li" and e.inside(disclosure)]
            self.assertEqual(examples, service["examples"])
            markers = [e for e in self.home.elements if e.has_class("plus") and e.inside(summary)]
            self.assertEqual(len(markers), 1)
            self.assertEqual(markers[0].attributes.get("aria-hidden"), "true")

    def test_home_testimonials_link_to_original_quotes(self):
        quotes = [e for e in self.home.elements if e.has_class("quote")]
        self.assertEqual(len(quotes), 3)
        originals = {e.attributes["href"]: e.parent.parent for e in self.services.elements if e.has_class("testimonial-source")}
        sources = [e.attributes["href"] for e in self.home.elements if e.has_class("testimonial-source")]
        self.assertEqual(len(set(sources)), len(quotes))
        archive = {e.attributes["href"] for e in self.pages["writing"].elements if e.has_class("writing-row-title")}
        projects = [e for e in self.home.elements if e.has_class("quote-project")]
        self.assertEqual(len({e.attributes["href"] for e in projects}), len(quotes))
        for quote in quotes:
            project, = [e for e in projects if e.inside(quote)]
            self.assertTrue(project.text.strip())
            self.assertIn(project.attributes["href"], archive)
            source, = [e for e in self.home.elements if e.has_class("testimonial-source") and e.inside(quote)]
            excerpt, = [e for e in self.home.elements if e.tag == "blockquote" and e.inside(quote)]
            self.assertTrue(excerpt.text.startswith("“") and excerpt.text.endswith("”"))
            text = " ".join(excerpt.text[1:-1].split())
            self.assertTrue(text)
            original = originals[source.attributes["href"]]
            quoted, = [e for e in self.home.elements if e.has_class("quoted-tweet") and e.inside(quote)]
            quoted_url, = [e.attributes["href"] for e in self.services.elements
                           if e.inside(original) and e.has_class("testimonial-context")
                           and e.attributes["href"].startswith("https://x.com/edatweets_/status/")]
            self.assertEqual(quoted.attributes["href"], quoted_url)
            quoted_text, = [e for e in self.home.elements if e.inside(quoted) and e.has_class("quoted-text")]
            self.assertTrue(quoted_text.text.strip())
            original_quote, = [e for e in self.services.elements if e.tag == "blockquote" and e.inside(original)]
            self.assertIn(text, " ".join(original_quote.text.split()))
            author, = [e for e in self.services.elements if e.tag == "strong" and e.parent.parent.tag == "figcaption" and e.inside(original)]
            self.assertEqual(source.text.strip(), author.text.strip())

    def test_selected_writing_links_to_distinct_archive_posts(self):
        self.assertEqual(self.home.by_id("home-writing-title").text.strip(), "Read our blog")
        selected = [e.attributes["href"] for e in self.home.elements if e.tag == "a" and e.parent.has_class("home-writing-row")]
        archive = {e.attributes["href"] for e in self.pages["writing"].elements if e.has_class("writing-row-title")}
        work = {e.attributes["href"] for e in self.home.elements if e.has_class("project-image")}
        self.assertEqual(len(selected), 4)
        self.assertEqual(len(set(selected)), 4)
        self.assertTrue(set(selected) <= archive)
        self.assertTrue(set(selected).isdisjoint(work))

    def test_production_enquiry(self):
        form = self.services.by_id("enquiry-form")
        self.assertTrue(form.inside(self.services.by_id("project-enquiry")))
        self.assertEqual((form.attributes["action"], form.attributes["method"].lower()), ("/api/contact", "post"))
        for name in ("name", "email", "company", "service", "timeline", "message"):
            control = self.services.by_id("enquiry-" + name)
            self.assertTrue(control.inside(form))
            self.assertEqual("required" in control.attributes, name not in ("service", "timeline"))
        fallback = next(e for e in self.services.elements if e.has_class("enquiry-fallback"))
        email, = [e for e in self.services.elements if e.tag == "a" and e.inside(fallback)]
        self.assertEqual(email.text.strip(), "hello@pushtoprod.studio")
        self.assertEqual(email.attributes["href"], "mailto:" + email.text.strip())

    def test_docs_readiness_beta(self):
        self.assertEqual(self.docs.by_id("docs-title").text, "Docs Readiness Check")
        self.assertTrue(any(e.has_class("wip") and e.text == "Beta" for e in self.docs.elements))
        self.assertEqual(self.docs.by_id("docs-form").tag, "form")

    def test_all_cards_visible_without_javascript(self):
        for section, page in self.pages.items():
            cards = [e for e in page.elements if e.has_class("card") or e.has_class("writing-row") and e.attributes.get("id", "").startswith("card-")]
            expected = {"card-" + item["id"] for item in self.items if item["section"] == section}
            self.assertEqual({e.attributes["id"] for e in cards}, expected)
            for element in cards:
                while element:
                    self.assertNotIn("hidden", element.attributes)
                    element = element.parent

    def test_writing_order_and_original_destinations(self):
        writing = ["chatgpt-question", "jev", "grok-bot"]
        cards = [e.attributes["id"] for e in self.pages["writing"].elements if e.has_class("card")]
        self.assertEqual(cards, ["card-" + item for item in writing])
        for item in self.items:
            page = self.pages[item["section"]]
            links = {e.attributes.get("href") for e in page.elements if e.tag == "a"}
            for _, url in item.get("links", []):
                self.assertIn(url, links)
            if not item.get("links") and item.get("group") != "community":
                self.assertIn("/" + item["image"], links)

    def test_responsive_images_and_loading_priority(self):
        for section, page in self.pages.items():
            images = [e for e in page.elements if e.tag == "img" and not e.has_class("brand-wordmark")]
            for index, image in enumerate(images):
                a = image.attributes
                self.assertEqual(a["loading"], "eager" if index < 3 else "lazy")
                self.assertTrue(a["alt"])
                if a["src"] in ("/assets/release-brief.svg", "/assets/docs-readiness.svg"):
                    # Tool illustrations scale directly without raster variants.
                    self.assertTrue((ROOT / a["src"].lstrip("/")).is_file())
                    self.assertNotIn("srcset", a)
                    continue
                self.assertIn("100vw", a["sizes"])
                self.assertIn("max-width: 700px", a["sizes"])
                self.assertIn("max-width: 1099px", a["sizes"])
                self.assertTrue(a["sizes"].endswith("331px"))
                default = ROOT / a["src"].lstrip("/")
                self.assertEqual(default.suffix, ".webp")
                self.assertEqual(webp_dimensions(default), (int(a["width"]), int(a["height"])))
                widths = []
                for candidate in a["srcset"].split(","):
                    source, descriptor = candidate.strip().split()
                    width, height = webp_dimensions(ROOT / source.lstrip("/"))
                    self.assertEqual(descriptor, f"{width}w")
                    self.assertLessEqual(width, 1440)
                    self.assertGreater(height, 0)
                    widths.append(width)
                self.assertEqual(widths, sorted(set(widths)))

    def test_jev_diagram_remains_uncropped(self):
        image = next(e for e in self.pages["writing"].elements if e.tag == "img" and "cover-jev-diagram" in e.attributes["src"])
        self.assertEqual(image.attributes.get("style"), "object-fit:contain")

    def test_external_links_keep_security_attributes(self):
        for page in self.all_pages:
            for element in page.elements:
                if element.attributes.get("target") == "_blank":
                    self.assertTrue({"noopener", "noreferrer"}.issubset(element.attributes.get("rel", "").split()))


if __name__ == "__main__":
    unittest.main()
