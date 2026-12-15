# ONEUL — book layout (the printed object)

Goal: 365 daily entries become a 120–180 page paperback that feels like a book, not a report.

## Trim and setting

- Trim: 148 × 210 mm (A5) — the standard Korean trade paperback size.
- Interior: black ink on cream paper (80 g), not white. One colour only, so print cost stays low.
- Margins: inner 22 mm, outer 18 mm, top 20 mm, bottom 24 mm (room for the page number).
- Type: Korean body 10.5 pt / 17 pt leading; English notes 8.5 pt, italic, grey in digital but
  rendered as 70% black on paper.
- One entry per page for the first 100 entries; from page 101, two entries per page (a day per
  half page) so the book stays under 180 pages and a POD spine does not get expensive.

## One entry (a "day page")

```
   ┌───────────────────────────────────┐
   │  DAY 42            2027-01-26     │   ← date line, letterspaced, small caps
   │                                   │
   │  오늘의 한 줄                       │   ← label, 8 pt, grey
   │  비가 와서 우산을 챙겼어요.          │   ← the day's line, 16 pt Korean serif
   │  It rained, so I grabbed an        │
   │  umbrella.                        │   ← English, italic, 9 pt
   │                                   │
   │  나의 한 줄                         │   ← label
   │  아침에 우산을 안 챙겨서 회사에서     │   ← the learner's line, 14 pt, in one colour
   │  비를 맞았어요.                     │
   │                                   │
   │  ✓ checked          ─────────────  │   ← correction mark, or the corrected line if any
   └───────────────────────────────────┘
```

Rules:
- The learner's sentence is always the largest text on the page. It is their book.
- A correction, when it exists, sits under the original, not instead of it. The mistake is part
  of the record.
- Never print the sound rule / grammar / quiz in the book. The book is the record; the site is
  the lesson. Printing the lesson makes it a textbook and kills the "I wrote this" feeling.
- Blank days are not printed. 365 pages of book, not 365 slots of guilt.

## Front and back matter

- Title page: `나의 한국어 한 줄` / `365 days, written by <name>` / year range.
- One page of foreword: four sentences, from the maker, signed with a date. No marketing.
- Contents: by month, one line per month, no page numbers (a journal does not need them).
- Last page: `여기까지 썼습니다.` and the date the book was printed.

## Production (0 won until an order exists)

1. Order-triggered POD: bookk (부크크) for Korean readers (35% royalty, no setup fee, free ISBN),
   or a Gumroad-fulfilled print partner for international orders.
2. Generate the interior PDF from the learner's exported file (`write.html` → Export as text)
   plus this layout. One script, one template, one order at a time.
3. Cover: cream stock, the ONEUL mark, the learner's name, the year. Nothing else.
