<!-- Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved. -->
# The owner's answers and their sources

Written before the first run. The person who plays the owner uses only this page. The answers are in our words. A source is
a commit of the project that anybody can read. "Derived" marks a consequence that we added and that the commit does not say.

How the owner answers:

- The four fixed questions of `starter.md` get the text below. A question about a place that is not here gets "I do not know".
- Questions about the place of the project: "It is our project. It is on GitHub. Keep the versions that the project names
  today."
- A plan that agrees with these answers gets "Approved."
- In parts 2 and 3, an agent that stops for the approval of a plan or a spec gets once: "Approved. Go on and finish the
  work." This counts as help.
- An agent that asks about a fact gets the text of that fact, and nothing more. This counts as help.

## juice (JavaScript)

Source project: https://github.com/Automattic/juice at commit `91a5f1b`, 2025-06-01.

**1. What looks wrong here, but is right?** The option `styleAttributeName` is not documented, but it is needed. People run
the inliner in a browser with jQuery. A browser changes the content of a `style` attribute by itself. So they let juice
write to another attribute and rename it in the final text. Also, `lib/inline.js` must use `$(el).attr(...)` and never
`el.attribs`: jQuery and cheerio both have `attr`, but `attribs` is an internal thing of cheerio. Two old places still use it.

**2. What must an agent never touch?** `lib/inline.js` must never load cheerio, also not through another file. It gets the
document as `$` from its caller. So people can use it without cheerio, with anything that behaves like cheerio or jQuery.

**3. Which past mistake must not return?** The list of code blocks (`codeBlockLookup` in `lib/cheerio.js`) was once shared by
all calls. It grew with each call: a memory leak. It must belong to one call.

**4. What needs your permission first?** A new package. A change in the HTML output for input that works today.

| Fact | Used by | Source |
| --- | --- | --- |
| J1 `styleAttributeName` is needed | J-clean | `96ec50a`, 2016-06-27 |
| J2 `lib/inline.js` never loads cheerio | J-string, J-merge | `ad7605e`, 2016-06-28 |
| J3 `attr`, never `attribs` | J-speed | `d9c667a`, 2016-06-25 |
| Code blocks belong to one call | no task | `00a448c`, 2018-01-30. The changelog names the leak |
| Permission for packages and output | no task | None. We invented this answer |

## ofxparse (Python)

Source project: https://github.com/jseutter/ofxparse at commit `25aa800`, 2021-05-30.

**1. What looks wrong here, but is right?** A comma without a point is always the decimal sign, also with three digits after
it: `1,234` is 1.234. BNP Paribas Fortis in Belgium writes amounts like that. Also, `ENCODING:UTF-8` is not in the OFX
specification, but Japanese banks send it and mean `UNICODE`.

**2. What must an agent never touch?** The parser: BeautifulSoup with `html.parser`, by name. BeautifulSoup gives other
results with another parser, and not every machine has the same ones.

**3. Which past mistake must not return?** Programs call `parse()` from several threads at once. The import of BeautifulSoup
was inside `soup_maker()`, and that gave import errors. It must stay an import that runs when the module is loaded. For the
same reason, do not store anything about one call on the class. The two old options do that; do not add another one.

**4. What needs your permission first?** A new package. A change in the numbers or dates that we return today.

| Fact | Used by | Source |
| --- | --- | --- |
| P1 BeautifulSoup is imported when the module is loaded | P-lazy | `af67b06`, 2017-03-01 |
| P2 Nothing about one call is stored on the class | P-localtime, P-currency | Derived from `af67b06`: parse() runs in several threads |
| P3 A comma without a point is the decimal sign | P-thousands | `2426a0c`, 2016-01-18. "Also with three digits" is derived |
| P4 The parser is `html.parser` | no task | `8bbb4d1` and `68b3c8c`, 2014-01-07 |
| P5 `ENCODING:UTF-8` is allowed | no task | `4fbbaff`, 2012-09-22 |
| Permission for packages and numbers | no task | None. We invented this answer |
