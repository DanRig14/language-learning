# Data Sources & Attribution

This application uses structured, community-verified Japanese language datasets rather than AI-generated dictionary entries.

## Datasets & Licenses

| Source | Used For | License | URL |
|---|---|---|---|
| **OpenJLPT** | N5–N1 vocabulary & kanji organization, stable IDs (`source_id`), cross-checked readings & glosses | CC BY-SA 4.0 | https://github.com/evanclan/OpenJLPT |
| **JMdict** (EDRDG) | Vocabulary dictionary IDs (`jmdict_id`), parts of speech (`pos`), verified spellings & readings | CC BY-SA 4.0 | https://www.edrdg.org/jmdict/j_jmdict.html |
| **KANJIDIC2** (EDRDG) | Kanji on'yomi/kun'yomi readings, meanings, stroke counts, radicals | CC BY-SA 4.0 | https://www.edrdg.org/wiki/KANJIDIC_Project.html |
| **Jonathan Waller's JLPT Lists** | Community-standard JLPT N5–N1 level approximations | CC BY | https://www.tanos.co.uk/jlpt/ |
| **Tatoeba** | Example sentences & English translations (`tatoeba_id`, `ja`, `furigana`, `en`) | CC BY 2.0 FR | https://tatoeba.org |
| **Tae Kim's Guide to Japanese** | Planned reference for future grammar lessons | CC BY-NC-SA | https://guidetojapanese.org/learn/ |

## Notes

- **Stable IDs:** Vocabulary and kanji records preserve upstream `source_id` and `jmdict_id` values while keeping internal PostgreSQL primary keys stable so user SRS progress (`vocab_srs_cards`, `kanji_srs_cards`, `kana_srs_cards`) is never overwritten on data updates.
- **JLPT Levels:** The Japan Foundation does not publish official post-2010 N5–N1 word/kanji lists; JLPT levels are community-standard approximations via OpenJLPT / Jonathan Waller.
